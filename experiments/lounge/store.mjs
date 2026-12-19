import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { isValidDid } from '@atproto/syntax'
import { heart, note, pin, plan, reply, rsvp } from './spaces.mjs'
import { seed } from './starter.mjs'

export const secret = () => randomBytes(32).toString('base64url')
export const digest = token => createHash('sha256').update(token).digest('hex')
const now = () => new Date().toISOString()
export const day = 86_400_000

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export function field(value, length, required = true) {
  if (typeof value !== 'string' || value.length > length || (required && !value.trim())) {
    throw new Problem(`Enter ${required ? '1 to' : 'up to'} ${length} characters.`)
  }
  return value.trim()
}

export function roomFields({ name, icon }) {
  if (!['sofa', 'coffee', 'moon', 'book', 'sun', 'music'].includes(icon)) {
    throw new Problem('Choose a lounge icon.')
  }
  return [field(name, 36), icon]
}

export function jpeg(input) {
  if (!input) return
  if (typeof input !== 'string' || !input.startsWith('data:image/jpeg;base64,/9j/')) {
    throw new Problem('Choose a photo or draw a note.')
  }
  const bytes = Buffer.from(input.slice(23), 'base64')
  if (bytes.length > 1_000_000 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
    throw new Problem('Choose a smaller image (under 1 MB).')
  }
  return bytes
}

export function postData(data) {
  const bytes = jpeg(data.image)
  const drawing = data.drawing === true
  const text = field(data.text, 2000, !bytes)
  if (drawing && !bytes) throw new Problem('Draw on the canvas first.')
  const place = field(data.place ?? '', 80, false)
  return { bytes, fields: { text, drawing, ...(place && { place }) } }
}

export function planData(data) {
  const starts = Date.parse(data.startsAt)
  if (!Number.isFinite(starts) || starts <= Date.now()) throw new Problem('Choose a time in the future.')
  return {
    name: field(data.name, 60), details: field(data.details, 500, false), startsAt: new Date(starts).toISOString(),
  }
}

// The Space writer set is unordered; children can precede their parent and
// a deleted parent can leave replies in other authors' repositories. Only
// project known fields, never extra properties supplied by another client.
export function project(entries, owner) {
  const notes = new Map()
  const plans = new Map()
  for (const { id, author, value, image, saved } of entries) {
    const { $type, createdAt, text, drawing, place, name, details, startsAt } = value
    const base = { id, author, $type, createdAt }
    if ($type === note.$type) {
      notes.set(id, { ...base, text, drawing, place, image, saved: !!saved, replies: [], hearts: [], pinned: false })
    } else if ($type === plan.$type) {
      plans.set(id, { ...base, name, details, startsAt, going: [] })
    }
  }
  for (const { id, target, author, value } of entries) {
    const post = notes.get(target)
    const event = plans.get(target)
    switch (value.$type) {
      case reply.$type:
        post?.replies.push({ id, author, text: value.text, createdAt: value.createdAt })
        break
      case heart.$type:
        if (post && !post.hearts.includes(author.id)) post.hearts.push(author.id)
        break
      case pin.$type:
        if (post && author.id === owner) post.pinned = true
        break
      case rsvp.$type:
        if (event && !event.going.some(p => p.id === author.id)) event.going.push(author)
        break
    }
  }
  const byTime = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
  for (const post of notes.values()) post.replies.sort(byTime)
  return {
    notes: [...notes.values()].sort((a, b) => byTime(b, a)),
    plans: [...plans.values()].filter(p => Date.parse(p.startsAt) > Date.now())
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  }
}

export class Store {
  constructor(file) {
    // A Durable Object supplies its own synchronous SQLite connection. Only
    // the Node process opens a file or uses SQLite's TEMP schema.
    this.db = typeof file === 'string' ? new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file) : file
    this.temp = this.db.transactionSync ? '' : 'TEMP'
    if (this.temp) this.db.exec('PRAGMA foreign_keys = ON')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT
      );
      CREATE TABLE IF NOT EXISTS identities (
        did TEXT PRIMARY KEY, person TEXT UNIQUE NOT NULL REFERENCES people
      );
      CREATE TABLE IF NOT EXISTS sessions (
        hash TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people, name TEXT NOT NULL,
        icon TEXT NOT NULL, starter INTEGER NOT NULL, spaceUri TEXT UNIQUE
      );
      CREATE TABLE IF NOT EXISTS members (
        room TEXT REFERENCES rooms, person TEXT REFERENCES people, seen TEXT NOT NULL,
        PRIMARY KEY (room, person)
      );
      CREATE TABLE IF NOT EXISTS invites (
        room TEXT PRIMARY KEY REFERENCES rooms, hash TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS records (
        id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms,
        author TEXT NOT NULL REFERENCES people, value TEXT NOT NULL,
        target TEXT REFERENCES records ON DELETE CASCADE, sampleImage TEXT
      );
      CREATE INDEX IF NOT EXISTS roomRecords ON records(room);
      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY REFERENCES records ON DELETE CASCADE, bytes BLOB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS saved (
        person TEXT REFERENCES people, note TEXT REFERENCES records ON DELETE CASCADE,
        PRIMARY KEY(person, note)
      );
      CREATE TABLE IF NOT EXISTS spaceSaved (
        room TEXT, person TEXT, note TEXT NOT NULL,
        PRIMARY KEY(room, person, note),
        FOREIGN KEY(room,person) REFERENCES members(room,person) ON DELETE CASCADE
      );
    `)
  }

  transaction(fn) {
    if (this.db.transactionSync) return this.db.transactionSync(fn)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  person(name, avatar = null) {
    const id = randomUUID()
    this.db.prepare('INSERT INTO people VALUES (?,?,?)').run(id, name, avatar)
    return id
  }

  guest(starter) {
    const id = this.person(starter ? 'Alex Morgan' : 'Guest', starter ? 'alex' : null)
    if (starter) seed(this, id, day)
    return id
  }

  session(person) {
    const token = secret()
    this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
    this.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), person, Date.now() + 30 * day)
    return token
  }

  who(token) {
    return this.db.prepare('SELECT person FROM sessions WHERE hash=? AND expires>?')
      .get(digest(token), Date.now())?.person
  }

  // Called only after OAuth validation, never from a client-provided DID.
  identify(person, did, mode) {
    if (!isValidDid(did)) throw new Problem('Invalid identity.')
    const match = this.db.prepare('SELECT person FROM identities WHERE did=?').get(did)
    if (mode === 'return') {
      if (!match) throw new Problem('No profile linked to this account.')
      return match.person
    }
    if (mode !== 'link' || match || this.db.prepare('SELECT did FROM identities WHERE person=?').get(person)) {
      throw new Problem('This profile or Atmosphere account is already linked.', 409)
    }
    this.db.prepare('INSERT INTO identities VALUES (?,?)').run(did, person)
    return person
  }

  room(owner, fields, starter = false, skey = randomUUID(), spaceUri = null) {
    this.db.prepare('INSERT INTO rooms (id,owner,name,icon,starter,spaceUri) VALUES (?,?,?,?,?,?)')
      .run(skey, owner, ...roomFields(fields), Number(starter), spaceUri)
    this.addMember(skey, owner)
    return skey
  }

  addMember(room, person, seen = now()) {
    this.db.prepare('INSERT INTO members VALUES (?,?,?)').run(room, person, seen)
  }

  write(room, author, schema, fields, { target = null, sampleImage = null, bytes } = {}) {
    const id = randomUUID()
    const value = schema.parse(schema.$build({
      createdAt: now(), ...fields, ...(target && { subject: `urn:uuid:${target}` }),
    }))
    const encoded = JSON.stringify(value)
    this.checkWrite?.(room, author, Buffer.byteLength(encoded), bytes?.length ?? 0)
    this.db.prepare('INSERT INTO records VALUES (?,?,?,?,?,?)')
      .run(id, room, author, encoded, target, sampleImage)
    if (bytes) this.db.prepare('INSERT INTO images VALUES (?,?)').run(id, bytes)
    return id
  }

  home(person) {
    const me = this.db.prepare(`SELECT p.*, i.did FROM people p LEFT JOIN identities i ON p.id=i.person
      WHERE p.id=?`).get(person)
    const rooms = this.db.prepare(`SELECT r.*, m.seen FROM rooms r JOIN members m ON r.id=m.room
      WHERE m.person=? AND r.spaceUri IS NULL ORDER BY m.rowid`).all(person)
    for (const room of rooms) {
      room.members = this.db.prepare(`SELECT p.* FROM members m JOIN people p ON p.id=m.person
        WHERE m.room=? ORDER BY m.rowid`).all(room.id)
      if (room.owner === person) {
        room.pending = !!this.db.prepare('SELECT 1 FROM invites WHERE room=? AND expires>?').get(room.id, Date.now())
      }
      const entries = this.db.prepare(`SELECT r.id,r.value,r.target,p.id AS author,p.name,p.avatar,
        r.sampleImage, i.id IS NOT NULL AS image, s.note IS NOT NULL AS saved
        FROM records r JOIN people p ON p.id=r.author
        LEFT JOIN images i ON r.id=i.id LEFT JOIN saved s ON r.id=s.note AND s.person=?
        WHERE r.room=? ORDER BY r.rowid`).all(person, room.id)
      Object.assign(room, project(entries.map(e => ({
        id: e.id, target: e.target, saved: e.saved, value: JSON.parse(e.value),
        author: { id: e.author, name: e.name, avatar: e.avatar },
        image: e.image ? `/api/images/${e.id}` : e.sampleImage,
      })), room.owner))
    }
    return { me, rooms }
  }

  image(person, id) {
    return this.db.prepare(`SELECT i.bytes FROM images i JOIN records r ON i.id=r.id
      JOIN members m ON r.room=m.room JOIN rooms l ON l.id=r.room
      WHERE m.person=? AND r.id=? AND l.spaceUri IS NULL`).get(person, id)?.bytes
  }

  action(person, action, data) {
    if (action === 'profile') {
      this.db.prepare('UPDATE people SET name=?, avatar=NULL WHERE id=?').run(field(data.name, 40), person)
      return
    }
    if (action === 'create') {
      if (data.displayName) this.action(person, 'profile', { name: data.displayName })
      return { selected: this.room(person, data) }
    }
    if (action === 'join') {
      const token = digest(field(data.token, 64))
      const invite = this.db.prepare(`SELECT room FROM invites JOIN rooms ON rooms.id=invites.room
        WHERE hash=? AND expires>? AND spaceUri IS NULL`).get(token, Date.now())
      if (!invite) throw new Problem('This invitation has expired or was already used.', 404)
      if (this.db.prepare('SELECT 1 FROM members WHERE room=? AND person=?').get(invite.room, person)) {
        throw new Problem('You already belong to this lounge.')
      }
      if (data.name) this.action(person, 'profile', data)
      this.addMember(invite.room, person)
      this.db.prepare('DELETE FROM invites WHERE hash=?').run(token)
      return { selected: invite.room }
    }

    const id = field(data.room, 36)
    const room = this.db.prepare(`SELECT r.* FROM rooms r JOIN members m ON m.room=r.id
      WHERE r.id=? AND m.person=? AND r.spaceUri IS NULL`).get(id, person)
    if (!room) throw new Problem('This lounge is unavailable.', 404)
    const owner = room.owner === person
    if (['edit', 'invite', 'revoke', 'remove', 'pin'].includes(action) && !owner) {
      throw new Problem('Only the host can do that.', 403)
    }
    switch (action) {
      case 'edit':
        this.db.prepare('UPDATE rooms SET name=?, icon=? WHERE id=?').run(...roomFields(data), id)
        return
      case 'invite': {
        const token = secret()
        this.db.prepare('INSERT OR REPLACE INTO invites VALUES (?,?,?)').run(id, digest(token), Date.now() + day)
        return { token }
      }
      case 'revoke':
        this.db.prepare('DELETE FROM invites WHERE room=?').run(id)
        return
      case 'leave':
      case 'remove': {
        const member = action === 'leave' ? person : field(data.member, 36)
        if (member === room.owner) throw new Problem('The host must stay in the lounge.')
        this.db.prepare('DELETE FROM members WHERE room=? AND person=?').run(id, member)
        this.db.prepare('DELETE FROM saved WHERE person=? AND note IN (SELECT id FROM records WHERE room=?)').run(member, id)
        if (action === 'remove') this.db.prepare('DELETE FROM invites WHERE room=?').run(id)
        return
      }
      case 'seen':
        this.db.prepare('UPDATE members SET seen=? WHERE room=? AND person=?').run(now(), id, person)
        return
      case 'post': {
        const { fields, bytes } = postData(data)
        this.write(id, person, note, fields, { bytes })
        return
      }
      case 'plan': {
        const target = this.write(id, person, plan, planData(data))
        this.write(id, person, rsvp, {}, { target })
        return
      }
    }

    const target = field(data.target, 36)
    const item = this.db.prepare('SELECT author,value FROM records WHERE id=? AND room=?').get(target, id)
    const expected = ['rsvp', 'cancel'].includes(action) ? plan : note
    if (!item || !expected.$isTypeOf(JSON.parse(item.value))) throw new Problem('That item is unavailable.', 404)
    if (action === 'delete' || action === 'cancel') {
      if (item.author !== person) throw new Problem('Only the author can do that.', 403)
      this.db.prepare('DELETE FROM records WHERE id=?').run(target)
    } else if (action === 'reply') {
      this.write(id, person, reply, { text: field(data.text, 1000) }, { target })
    } else if (action === 'save') {
      const removed = this.db.prepare('DELETE FROM saved WHERE person=? AND note=?').run(person, target)
      if (!removed.changes) this.db.prepare('INSERT INTO saved VALUES (?,?)').run(person, target)
    } else if (['heart', 'pin', 'rsvp'].includes(action)) {
      const schema = { heart, pin, rsvp }[action]
      const removed = this.db.prepare(`DELETE FROM records WHERE room=? AND author=? AND target=?
        AND json_extract(value, '$.$type')=?`).run(id, person, target, schema.$type)
      if (!removed.changes) this.write(id, person, schema, {}, { target })
    } else {
      throw new Problem('Unknown action.', 404)
    }
  }
}
