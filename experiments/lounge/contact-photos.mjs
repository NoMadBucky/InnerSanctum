import { randomUUID } from 'node:crypto'
import { Client } from '@atproto/lex-client'
import { cidForRawBytes, getBlobCid, getBlobMime, getBlobSize } from '@atproto/lex-data'
import { personalspace, PersonalspacePolicyManager, SpaceClient, SpaceManager } from '@atproto/lex-space'
import { addressBook, contact } from './spaces.mjs'
import { digest, field, jpeg, Problem } from './store.mjs'

const missing = () => new Problem('Contact photo unavailable.', 404)
const options = { policies: [PersonalspacePolicyManager] }

async function vault(agent, create = false) {
  const uri = addressBook.spaceRefFor(agent.did, 'self').toString()
  try {
    await SpaceManager.open(agent, uri, options)
  } catch (err) {
    if (!create || err.error !== 'SpaceNotFound') throw err
    const space = await SpaceClient.createSpace(agent, addressBook, { policy: personalspace.policy.$build({}) })
    if (space.uri !== uri) throw missing()
    await SpaceManager.open(agent, uri, options)
  }
  return SpaceClient.openSpace(addressBook, uri, { agent })
}

async function verify(blob, bytes) {
  if (getBlobMime(blob) !== 'image/jpeg' || bytes.length > 1_000_000 || bytes.length !== getBlobSize(blob) ||
      String(await cidForRawBytes(bytes)) !== String(getBlobCid(blob))) throw missing()
}

export class ContactPhotos {
  pending = new Map()
  preview = new Map()

  constructor(store) {
    this.store = store
    // A confirmed Earshot is sufficient, even before a Crew invitation.
    // Requests are directional. Moving into a crew never resets a refusal.
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS contact_photos (
        host TEXT REFERENCES admissions, visitor TEXT REFERENCES admissions,
        subject TEXT NOT NULL, saved TEXT, PRIMARY KEY(host, visitor)
      );
      CREATE ${store.temp} VIEW IF NOT EXISTS photo_peers AS
        SELECT e.person AS host,e.peer AS visitor,c.subject,c.saved
        FROM (SELECT person,peer FROM edges UNION ALL SELECT a,b FROM encounters
          UNION ALL SELECT b,a FROM encounters) e
        JOIN identities i ON i.person=e.person
        JOIN admissions h ON h.person=e.person JOIN admissions v ON v.person=e.peer
        LEFT JOIN contact_photos c ON c.host=e.person AND c.visitor=e.peer;
    `)
  }

  pair(host, visitor) {
    return this.store.db.prepare('SELECT * FROM photo_peers WHERE host=? AND visitor=?').get(host, visitor)
  }

  remove(person, peer) {
    for (const [host, visitor] of [[person, peer], [peer, person]]) {
      this.store.db.prepare('DELETE FROM contact_photos WHERE host=? AND visitor=?').run(host, visitor)
      this.preview.delete(`${host}:${visitor}`)
      const request = this.pending.get(host)
      if (request?.visitor === visitor) this.discard(request)
    }
  }

  discard(request) {
    clearTimeout(request.timer)
    this.pending.delete(request.host)
    this.pending.delete(request.visitor)
  }

  active(person) {
    const item = this.pending.get(person)
    if (!item) return
    if (item.until > Date.now() && this.pair(item.host, item.visitor)?.subject === item.subject) return item
    this.discard(item)
  }

  home(person) {
    const rows = this.store.db.prepare('SELECT * FROM photo_peers WHERE host=?').all(person)
    const item = this.active(person)
    const photos = {
      invitees: rows.filter(p => !p.subject).map(p => p.visitor),
      saved: rows.filter(p => p.saved).map(p => p.visitor),
    }
    if (item) {
      const mine = item.host === person
      photos.request = {
        id: item.id, step: item.step, mine, peer: this.store.introduction(mine ? item.visitor : item.host),
        withDid: !mine && item.subject.startsWith('did:'),
      }
    }
    return photos
  }

  action(person, action, data) {
    if (action === 'photo-ask') {
      const visitor = field(data.peer, 36)
      const pair = this.pair(person, visitor)
      if (!pair || pair.subject || this.active(person) || this.active(visitor)) throw missing()
      // A passkey-only subject needs no public identity. Keep the identifier
      // they approve fixed even if they link an Atmosphere account later.
      const subject = this.store.account(visitor).did ?? `urn:uuid:${randomUUID()}`
      this.store.db.prepare('INSERT INTO contact_photos(host,visitor,subject) VALUES (?,?,?)').run(person, visitor, subject)
      const request = { id: randomUUID(), host: person, visitor, subject, step: 'ask', until: Date.now() + 300_000 }
      request.timer = setTimeout(() => this.discard(request), 300_000)
      request.timer.unref?.()
      this.pending.set(person, request)
      this.pending.set(visitor, request)
      return
    }
    const item = this.active(person)
    if (!item || item.id !== data.id || item.step === 'saving') throw missing()
    const mine = item.host === person
    if (action === 'photo-cancel') this.discard(item)
    else if (action === 'photo-allow' && !mine && item.step === 'ask') item.step = 'capture'
    else if (action === 'photo-review' && mine && item.step === 'capture' && data.image) {
      item.bytes = jpeg(data.image)
      item.step = 'review'
    } else if (action === 'photo-approve' && !mine && item.step === 'review' && item.reviewed) item.step = 'approved'
    else throw missing()
  }

  review(person, id) {
    const item = this.active(person)
    if (item?.id !== id || !item.bytes) throw missing()
    if (person === item.visitor) item.reviewed = true
    return item.bytes
  }

  check({ person, token, agent }, visitor) {
    const pair = this.pair(person, visitor)
    if (!pair?.subject || this.store.who(token) !== person ||
        (!this.store.seats && (!agent || this.store.account(person)?.did !== agent.did))) throw missing()
    return pair
  }

  async save(actor, id) {
    const item = this.active(actor.person)
    if (!item || item.id !== id || item.host !== actor.person || item.step !== 'approved') throw missing()
    const { host, visitor, bytes } = item
    const { subject } = this.check(actor, visitor)
    const check = () => {
      if (this.active(host) !== item || this.check(actor, visitor).subject !== subject) throw missing()
    }
    item.step = 'saving'
    try {
      if (this.store.seats) this.preview.set(`${host}:${visitor}`, bytes)
      else {
        const space = await vault(actor.agent, true)
        check()
        const { body: { blob } } = await new Client(actor.agent).uploadBlob(bytes, { encoding: 'image/jpeg' })
        await verify(blob, bytes)
        await SpaceManager.open(actor.agent, space.uri, options)
        check()
        await space.put(contact.$build({ subject, image: blob, createdAt: new Date().toISOString() }), { rkey: digest(subject) })
      }
      check()
      this.store.db.prepare('UPDATE contact_photos SET saved=? WHERE host=? AND visitor=?').run(digest(bytes), host, visitor)
      this.discard(item)
    } catch {
      item.step = 'approved'
      throw new Problem('Couldn’t save to your personal Space. Check PDS support and authorization.', 502)
    }
  }

  async read(actor, visitor) {
    const { subject, saved } = this.check(actor, visitor)
    if (!saved) throw missing()
    if (this.store.seats) return this.preview.get(`${actor.person}:${visitor}`)
    try {
      const space = await vault(actor.agent)
      const { value } = await space.get(contact.$type, { rkey: digest(subject) })
      if (value.subject !== subject || getBlobSize(value.image) > 1_000_000) throw missing()
      const { body } = await space.getBlob({ repo: actor.agent.did, cid: getBlobCid(value.image) })
      await verify(value.image, body)
      if (digest(body) !== saved || this.check(actor, visitor).saved !== saved) throw missing()
      return Buffer.from(body)
    } catch { throw missing() }
  }
}
