import { l } from '@atproto/lex-schema'
import { confirmWriter, LabError, uuid, validBytes } from './validation.mjs'

const maxBlob = 1_000_000 + 28 // AES-GCM nonce and tag
const device = l.string({ minLength: 36, maxLength: 36 })
const envelope = l.object({
  to: l.string({ format: 'did' }), receiver: device, preKey: l.boolean(), ciphertext: l.string({ maxLength: 8192 }),
})
const mail = l.record('any', 'com.example.family.delivery', l.object({
  sender: device, createdAt: l.string({ format: 'datetime' }), envelopes: l.array(envelope, { maxLength: 3 }),
  file: l.optional(l.blob({ accept: ['application/octet-stream'], maxSize: maxBlob })),
}))
export const mailSchema = l.space('literal:mail', 'com.example.family.mail', [mail])

export function mailStore(space, seats, group) {
  const writers = new Map(Array.from(seats.values(), seat => [seat.did, seat.id]))
  const dids = Object.fromEntries(Array.from(seats, ([id, member]) => [id, member.did]))

  async function snapshot(viewer) {
    const messages = []
    for await (const item of viewer.reader(mailSchema, space).allRecords()) {
      if (!item.valid || item.collection !== mail.$type || !writers.has(item.repo) || !uuid(item.rkey)) continue
      const { sender, createdAt, envelopes } = item.record
      const entry = envelopes.find(e => e.to === viewer.did)
      if (!entry) continue
      const { receiver, preKey, ciphertext } = entry
      messages.push({ id: item.rkey, from: writers.get(item.repo), sender, receiver, preKey, ciphertext, createdAt })
    }
    messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    return { group, dids, messages }
  }

  async function save(author, input) {
    if (!uuid(input?.id) || input.group !== group || !uuid(input.sender) || !Array.isArray(input.envelopes) ||
        input.envelopes.length !== seats.size - 1 || new Set(input.envelopes.map(e => e?.to)).size !== seats.size - 1) {
      throw new LabError(400, 'Expected a delivery for each other member.')
    }
    const envelopes = input.envelopes.map(entry => {
      const target = seats.get(entry?.to)
      if (!target || target === author || !uuid(entry.receiver) || typeof entry.preKey !== 'boolean' ||
          !validBytes(entry.ciphertext, 32, 6144)) throw new LabError(400, 'Invalid encrypted delivery.')
      return { to: target.did, receiver: entry.receiver, preKey: entry.preKey, ciphertext: entry.ciphertext }
    })
    const delivery = { sender: input.sender, createdAt: new Date().toISOString(), envelopes }
    if (input.file !== undefined) {
      if (!validBytes(input.file, 29, maxBlob)) throw new LabError(400, 'Invalid encrypted file or file too large.')
      delivery.file = (await author.uploadBlob(Buffer.from(input.file, 'base64'))).blob
    }
    await author.personal('com.atproto.space.createRecord', {
      space, repo: author.did, collection: mail.$type, rkey: input.id, record: mail.$build(delivery),
    })
    await confirmWriter(author.reader(mailSchema, space), author.did)
  }

  async function download(viewer, from, id) {
    const repo = seats.get(from)?.did
    if (!repo || !uuid(id)) throw new LabError(404, 'Unknown delivery.')
    const reader = viewer.reader(mailSchema, space)
    for await (const item of reader.allRecords()) {
      if (!item.valid || item.repo !== repo || item.collection !== mail.$type || item.rkey !== id) continue
      const { file, envelopes } = item.record
      if (!file || (viewer.did !== repo && !envelopes.some(e => e.to === viewer.did))) break
      // SpaceReader fetches with a fresh grant and verifies the bytes against the raw CID.
      const { body } = await reader.getBlob({ repo, cid: file.ref })
      return { file: Buffer.from(body).toString('base64') }
    }
    throw new LabError(404, 'This file is unavailable.')
  }

  return { snapshot, save, download }
}
