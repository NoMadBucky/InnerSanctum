import { day, field, Problem } from './store.mjs'
import { checkStorage } from './budgets.mjs'

const missing = () => new Problem('This Sonic mail exchange is unavailable.', 404)
export function checkChannel(channel) {
  if (typeof channel !== 'string' || !/^[a-f0-9]{32}$/.test(channel)) throw missing()
  return channel
}
export function publicPoint(value) {
  if (typeof value !== 'string' || !/^sk1:B[A-Za-z0-9+/]{86}=$/.test(value)) throw missing()
  return value
}
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export const noteLimits = { bytes: 1_000_000, perSender: 8, total: 100_000_000 }

// The server knows the participants, a random channel ID, sizes and expiry.
// A confirmed pair uses a separate set of keys stored only by those browsers.
export class Mailboxes {
  constructor(store) {
    this.store = store
    this.db = store.db
    this.db.exec(`
      CREATE ${store.temp} TABLE IF NOT EXISTS meeting_points (
        host TEXT PRIMARY KEY REFERENCES meetings(host) ON DELETE CASCADE,
        inviterKey TEXT NOT NULL, visitorKey TEXT, channel TEXT
      );
      CREATE ${store.temp} TABLE IF NOT EXISTS sonic_consents (
        fingerprint TEXT PRIMARY KEY REFERENCES mail_keys(fingerprint) ON DELETE CASCADE, channel TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sonic_pairs (
        a TEXT NOT NULL REFERENCES admissions, b TEXT NOT NULL REFERENCES admissions,
        channel TEXT NOT NULL UNIQUE, CHECK(a<b), PRIMARY KEY(a,b)
      );
      CREATE TABLE IF NOT EXISTS sonic_notes (
        id TEXT PRIMARY KEY, channel TEXT NOT NULL REFERENCES sonic_pairs(channel) ON DELETE CASCADE,
        sender TEXT NOT NULL REFERENCES admissions, recipient TEXT NOT NULL REFERENCES admissions,
        expires INTEGER NOT NULL, packet BLOB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sonic_expiry ON sonic_notes(expires);
      CREATE INDEX IF NOT EXISTS sonic_channel ON sonic_notes(channel);
      CREATE INDEX IF NOT EXISTS sonic_sender ON sonic_notes(sender);
    `)
  }

  create(person, peer, channel) {
    const pair = [person, peer].sort()
    if (!this.store.known(person, peer) || !this.db.prepare(
      'INSERT OR IGNORE INTO sonic_pairs VALUES (?,?,?)',
    ).run(...pair, checkChannel(channel)).changes) throw missing()
  }

  enable(person, peer, fingerprint, channel) {
    checkChannel(channel)
    const pair = [person, peer].sort()
    if (this.db.prepare('SELECT 1 FROM sonic_pairs WHERE a=? AND b=?').get(...pair)) throw missing()
    // Called only after both authenticated browsers matched the live QR keys.
    this.db.prepare('INSERT OR REPLACE INTO sonic_consents VALUES (?,?)').run(fingerprint, channel)
    const other = this.db.prepare(`SELECT 1 FROM mail_keys k JOIN sonic_consents c ON k.matched=c.fingerprint
      WHERE k.fingerprint=? AND c.channel=?`).get(fingerprint, channel)
    if (other) this.create(person, peer, channel)
  }

  forget(person, peer) {
    this.db.prepare('DELETE FROM sonic_pairs WHERE a=? AND b=?').run(...[person, peer].sort())
  }

  prune() {
    this.db.prepare('DELETE FROM sonic_notes WHERE expires<=?').run(Date.now())
  }

  count(person) {
    return this.db.prepare('SELECT count(*) AS n FROM sonic_notes WHERE recipient=? AND expires>?').get(person, Date.now()).n
  }

  list(person) {
    const pairs = this.db.prepare(`SELECT channel,CASE WHEN a=? THEN b ELSE a END AS peer
      FROM sonic_pairs WHERE a=? OR b=?`).all(person, person, person)
    const notes = this.db.prepare(`SELECT id,expires,sender FROM sonic_notes
      WHERE channel=? AND expires>? ORDER BY expires DESC`)
    return pairs.filter(p => this.store.known(person, p.peer))
      .map(p => ({ ...p, notes: notes.all(p.channel, Date.now()) }))
  }

  read(person, id) {
    const item = this.db.prepare(`SELECT n.packet,n.sender FROM sonic_notes n JOIN sonic_pairs p USING(channel)
      WHERE n.id=? AND n.recipient=? AND n.expires>? AND p.a=min(n.sender,?) AND p.b=max(n.sender,?)`)
      .get(id, person, Date.now(), person, person)
    if (!item || !this.store.known(person, item.sender)) throw missing()
    return item.packet
  }

  // Runs inside the same transaction as the relationship and quota checks.
  action(person, action, data) {
    const peer = field(data.peer, 36)
    const channel = field(data.channel, 32)
    if (!this.store.known(person, peer) || !this.db.prepare(
      'SELECT 1 FROM sonic_pairs WHERE a=? AND b=? AND channel=?',
    ).get(...[person, peer].sort(), channel)) throw missing()
    if (action === 'unpair-notes') {
      this.forget(person, peer)
      this.store.endMail(person, peer)
      return
    }
    const id = field(data.id, 36)
    if (!idPattern.test(id)) throw missing()
    if (action === 'collect-note') {
      // A GET can be interrupted. Only acknowledge after the recipient has
      // verified and committed the packet locally. Retrying a lost response
      // is harmless, including if the sender has since reused the UUID.
      if (!Number.isSafeInteger(data.expires)) throw missing()
      const removed = this.db.prepare(`DELETE FROM sonic_notes
        WHERE recipient=? AND sender=? AND channel=? AND id=? AND expires=?`)
        .run(person, peer, channel, id, data.expires)
      if (!removed.changes && this.db.prepare('SELECT 1 FROM sonic_notes WHERE channel=? AND id=?')
        .get(channel, id)) throw missing()
      return
    }
    if (action === 'delete-note') {
      if (!this.db.prepare('DELETE FROM sonic_notes WHERE id=? AND channel=?').run(id, channel).changes) throw missing()
      return
    }
    if (action !== 'send-note' || typeof data.packet !== 'string' || data.packet.length > 1_333_336) throw missing()
    const packet = Buffer.from(data.packet, 'base64')
    if (packet.length < 30 || packet.length > noteLimits.bytes || packet.toString('base64') !== data.packet) {
      throw new Problem('Invalid message or file too large.', 413)
    }
    this.prune()
    const { sent, total } = this.db.prepare(`SELECT count(*) FILTER (WHERE sender=?) AS sent,
      coalesce(sum(length(packet)),0) AS total FROM sonic_notes`).get(person)
    if (sent >= noteLimits.perSender || total + packet.length > noteLimits.total) {
      throw new Problem('Mail storage is full. Withdraw a message or wait for pickup or expiry.', 413)
    }
    checkStorage(this.store, person, packet.length)
    const saved = this.db.prepare('INSERT OR IGNORE INTO sonic_notes VALUES (?,?,?,?,?,?)')
      .run(id, channel, person, peer, Date.now() + 7 * day, packet)
    if (!saved.changes) throw new Problem('That note was already sent.', 409)
  }
}
