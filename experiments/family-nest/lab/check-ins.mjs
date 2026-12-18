import { l } from '@atproto/lex-schema'
import { confirmWriter, LabError, uuid, validBytes } from './validation.mjs'

const expiry = l.string({ format: 'datetime' })
const request = l.record('any', 'com.example.family.locationRequest', l.object({
  to: l.string({ format: 'did' }), publicKey: l.string({ maxLength: 44 }), expiresAt: expiry,
}))
const reply = l.record('any', 'com.example.family.locationReply', l.object({
  requestCid: l.string({ format: 'cid' }), expiresAt: expiry,
  // No box means declined. Only the requester holds the ephemeral private key.
  box: l.optional(l.string({ maxLength: 1024 })),
}))
export const checkInSchema = l.space('literal:checkins', 'com.example.family.checkin', [request, reply])
const lifetime = 15 * 60_000

export function checkInStore(space, seats, now = Date.now) {
  const writers = new Map(Array.from(seats.values(), seat => [seat.did, seat]))

  async function snapshot(viewer) {
    const requests = []
    const replies = new Map()
    for await (const item of viewer.reader(checkInSchema, space).allRecords()) {
      const author = writers.get(item.repo)
      if (!author || !item.valid) continue
      const { record, rkey: id, collection } = item
      const expires = Date.parse(record.expiresAt)
      if (expires <= now()) {
        // Any lab read can sweep the expired pair from the two authors' PDSes.
        await author.personal('com.atproto.space.deleteRecord', { space, repo: author.did, collection, rkey: id })
        continue
      }
      if (expires > now() + lifetime) continue
      if (collection === request.$type) {
        const target = writers.get(record.to)
        if (!target || target === author || (target !== viewer && author !== viewer)) continue
        if (!validBytes(record.publicKey, 32, 32)) continue
        requests.push({
          id, cid: item.cid.toString(), from: author.id, to: target.id, publicKey: record.publicKey,
          expiresAt: record.expiresAt,
        })
      } else if (collection === reply.$type) {
        replies.set(`${author.id}:${id}`, record)
      }
    }
    for (const entry of requests) {
      const response = replies.get(`${entry.to}:${entry.id}`)
      if (response?.requestCid !== entry.cid || response.expiresAt !== entry.expiresAt) continue
      entry.status = response.box ? 'shared' : 'declined'
      if (entry.from === viewer.id) entry.box = response.box
    }
    return requests.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
  }

  async function save(author, input) {
    if (!uuid(input?.id)) {
      throw new LabError(400, 'Invalid request ID.')
    }
    const current = await snapshot(author)
    let record
    if (input.action === 'request') {
      const recipient = seats.get(input.to)
      if (!recipient || recipient === author || !validBytes(input.publicKey, 32, 32)) {
        throw new LabError(400, 'Choose another family member and a valid reply key.')
      }
      if (current.some(item => item.from === author.id && item.to === input.to && !item.status)) {
        throw new LabError(409, 'You already have a pending request for this person.')
      }
      const expiresAt = new Date(now() + lifetime).toISOString().replace(/\.\d{3}Z$/, 'Z')
      record = request.$build({ to: recipient.did, publicKey: input.publicKey, expiresAt })
    } else {
      const pending = current.find(item => item.id === input.id && item.cid === input.cid && item.to === author.id)
      if (!pending || pending.status || Date.parse(pending.expiresAt) <= now()) {
        throw new LabError(409, 'This request is no longer open. Refresh to see the latest check-ins.')
      }
      if (input.action !== 'decline' && !(input.action === 'share' && validBytes(input.box, 49, 768))) {
        throw new LabError(400, 'Expected a decline or one encrypted check-in.')
      }
      record = reply.$build({
        requestCid: pending.cid, expiresAt: pending.expiresAt, ...(input.action === 'share' && { box: input.box }),
      })
    }
    // One deterministic reply key in the target's own repository. Concurrent
    // replies cannot replace an earlier check-in or change a decline.
    await author.personal('com.atproto.space.createRecord', {
      space, repo: author.did, collection: record.$type, rkey: input.id, record,
    })
    await confirmWriter(author.reader(checkInSchema, space), author.did)
  }
  return { snapshot, save }
}
