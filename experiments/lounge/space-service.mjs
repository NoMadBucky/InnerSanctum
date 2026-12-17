import { randomUUID } from 'node:crypto'
import { Client } from '@atproto/lex-client'
import { getBlobCid, getBlobMime, getBlobSize } from '@atproto/lex-data'
import { MemberspacePolicyManager, SpaceClient, SpaceManager } from '@atproto/lex-space'
import { heart, lounge, note, pin, plan, reply, rsvp, spaceOptions } from './spaces.mjs'
import { digest, field, planData, postData, Problem, project, roomFields } from './store.mjs'

// Each read starts with a new credential provider. In particular, checking
// only the user's own repo is insufficient: a removed writer may still own it.
export function spaceNetwork(fetch) {
  return {
    create: (agent, key) => SpaceClient.createSpace(agent, lounge, spaceOptions(key), { fetch }),
    open: (agent, uri) => SpaceClient.openSpace(lounge, uri, { agent, fetch }),
    manage: (agent, uri) => SpaceManager.open(agent, uri, { policies: [MemberspacePolicyManager] }),
    async upload(agent, bytes) {
      const { body } = await new Client(agent).uploadBlob(bytes, { encoding: 'image/jpeg' })
      return body.blob
    },
  }
}

const missing = () => new Problem('This Space is unavailable.', 404)
const now = () => new Date().toISOString()

// A small pilot on one Lounge server. SQLite holds the directory, not a
// replica. In particular, membership here is necessary but never sufficient.
export class SpaceService {
  constructor(store, network) {
    this.store = store
    this.db = store.db
    this.network = network
  }

  directory(person) {
    return this.db.prepare(`SELECT r.*, m.seen FROM rooms r JOIN members m ON m.room=r.id
      WHERE m.person=? AND r.spaceUri IS NOT NULL ORDER BY m.rowid`).all(person)
  }

  members(room) {
    return this.db.prepare(`SELECT p.*, i.did FROM members m JOIN people p ON p.id=m.person
      JOIN identities i ON i.person=p.id WHERE m.room=? ORDER BY m.rowid`).all(room.id)
  }

  check(actor, room) {
    if (this.store.who(actor.token) !== actor.person ||
        !this.db.prepare(`SELECT 1 FROM members m JOIN identities i ON i.person=m.person
          WHERE m.room=? AND m.person=? AND i.did=?`).get(room.id, actor.person, actor.agent.did)) {
      throw missing()
    }
  }

  async snapshot(actor, room) {
    this.check(actor, room)
    const space = this.network.open(actor.agent, room.spaceUri)
    const members = this.members(room)
    const people = new Map(members.map(p => [p.did, p]))
    if (people.get(space.ref.spaceDid)?.id !== room.owner || space.ref.skey !== room.id) throw missing()
    const saved = new Set(this.db.prepare('SELECT note FROM spaceSaved WHERE room=? AND person=?')
      .all(room.id, actor.person).map(row => row.note))
    const entries = new Map()
    // allRecords verifies each writer repo, including the authority's writer
    // list. Do not display a partial snapshot or trust a record's author field.
    for await (const item of space.allRecords({ signal: AbortSignal.timeout(20_000) })) {
      if (!item.valid) continue
      const { repo, collection, rkey, record } = item
      const uri = space.ref.recordUri(repo, collection, rkey).toString()
      const id = digest(uri)
      const author = people.get(repo) ?? { id: repo, name: repo, avatar: null }
      const target = typeof record.subject === 'string' ? digest(record.subject) : null
      entries.set(id, {
        id, uri, repo, rkey, author, target, value: record, saved: saved.has(id),
        image: note.$isTypeOf(record) && record.image ? `/api/spaces/${room.id}/images/${id}` : null,
      })
    }
    this.check(actor, room)
    return { space, entries, members }
  }

  async home(actor) {
    const rooms = []
    let unavailable = 0
    for (const room of this.directory(actor.person)) {
      try {
        const { members, entries } = await this.snapshot(actor, room)
        rooms.push({ ...room, members, ...project([...entries.values()], room.owner) })
      } catch {
        // A missing grant, expired token or inaccessible PDS must never fall
        // back to local contents. Retry from scratch on the next refresh.
        unavailable++
      }
    }
    return { rooms, unavailable }
  }

  async image(actor, id, target) {
    const room = this.directory(actor.person).find(r => r.id === id)
    if (!room) throw missing()
    const { space, entries } = await this.snapshot(actor, room)
    const entry = entries.get(target)
    if (!entry?.image) throw missing()
    const blob = entry.value.image
    if (getBlobMime(blob) !== 'image/jpeg' || getBlobSize(blob) > 1_000_000) throw missing()
    const { body } = await space.getBlob({ repo: entry.repo, cid: getBlobCid(blob) })
    this.check(actor, room)
    if (body.byteLength !== getBlobSize(blob)) throw missing()
    return body
  }

  async create(actor, data) {
    roomFields(data)
    const displayName = data.displayName ? field(data.displayName, 40) : null
    const key = randomUUID()
    const uri = lounge.spaceRefFor(actor.agent.did, key).toString()
    const space = await this.network.create(actor.agent, key)
    if (space.uri !== uri) throw missing()
    this.store.transaction(() => {
      if (displayName) this.store.action(actor.person, 'profile', { name: displayName })
      this.store.room(actor.person, data, false, key, uri)
    })
    return { selected: key }
  }

  async membership(actor, room, action, data) {
    const manager = await this.network.manage(actor.agent, room.spaceUri)
    this.check(actor, room)
    if (action === 'grant') {
      const did = field(data.did, 2048)
      const user = this.db.prepare('SELECT person FROM identities WHERE did=?').get(did)
      if (!user || did === actor.agent.did) throw new Problem('Use the DID of another profile linked on this Lounge server.')
      await manager.putMembers([{ did, read: true, write: true }])
      this.db.prepare('INSERT OR IGNORE INTO members VALUES (?,?,?)').run(room.id, user.person, now())
    } else {
      const member = this.members(room).find(p => p.id === data.member)
      if (!member || member.id === room.owner) throw missing()
      await manager.removeMembers([member.did])
      this.db.prepare('DELETE FROM members WHERE room=? AND person=?').run(room.id, member.id)
    }
  }

  async action(actor, room, action, data) {
    const host = room.owner === actor.person
    this.check(actor, room)
    if (['grant', 'remove', 'edit', 'pin'].includes(action) && !host) {
      throw new Problem('Only the host can do that.', 403)
    }
    if (action === 'grant' || action === 'remove') return this.membership(actor, room, action, data)
    if (['leave', 'invite', 'revoke'].includes(action)) throw new Problem('The host manages Space membership by DID.', 403)
    const { entries, space } = await this.snapshot(actor, room)
    const createdAt = now()
    if (action === 'seen') {
      this.db.prepare('UPDATE members SET seen=? WHERE room=? AND person=?').run(createdAt, room.id, actor.person)
      return
    }
    if (action === 'edit') {
      this.db.prepare('UPDATE rooms SET name=?, icon=? WHERE id=?').run(...roomFields(data), room.id)
      return
    }
    if (action === 'post') {
      const { bytes, fields } = postData(data)
      if (bytes) fields.image = await this.network.upload(actor.agent, bytes)
      this.check(actor, room)
      await space.create(note.$build({ ...fields, createdAt }))
      return
    }
    if (action === 'plan') {
      const rkey = randomUUID()
      const subject = space.ref.recordUri(actor.agent.did, plan.$type, rkey).toString()
      await space.applyWrites(op => [
        op.create(plan.$build({ ...planData(data), createdAt }), { rkey }),
        op.create(rsvp.$build({ subject, createdAt }), { rkey: digest(subject) }),
      ])
      return
    }
    const target = entries.get(data.target)
    const expected = ['cancel', 'rsvp'].includes(action) ? plan : note
    if (!target || !expected.$isTypeOf(target.value)) throw missing()
    const subject = target.uri
    if (action === 'delete' || action === 'cancel') {
      if (target.repo !== actor.agent.did) throw new Problem('Only the author can do that.', 403)
      await space.delete(expected.$type, { rkey: target.rkey })
    } else if (action === 'reply') {
      await space.create(reply.$build({ subject, text: field(data.text, 1000), createdAt }))
    } else if (['heart', 'pin', 'rsvp'].includes(action)) {
      const schema = { heart, pin, rsvp }[action]
      // A deterministic key is scoped to this author and collection.
      const rkey = target.id
      const uri = space.ref.recordUri(actor.agent.did, schema.$type, rkey).toString()
      if (entries.has(digest(uri))) await space.delete(schema.$type, { rkey })
      else await space.put(schema.$build({ subject, createdAt }), { rkey })
    } else if (action === 'save') {
      const args = [room.id, actor.person, target.id]
      if (target.saved) this.db.prepare('DELETE FROM spaceSaved WHERE room=? AND person=? AND note=?').run(...args)
      else this.db.prepare('INSERT OR IGNORE INTO spaceSaved VALUES (?,?,?)').run(...args)
    } else {
      throw new Problem('Unknown Space action.', 404)
    }
  }
}
