import { createPublicKey, randomBytes, verify } from 'node:crypto'
import { Denied } from './passkeys.mjs'

function publicKey(bytes) {
  try {
    const key = createPublicKey({ key: bytes, format: 'der', type: 'spki' })
    if (key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails.namedCurve === 'prime256v1') return key
  } catch { /* Malformed public keys never authorize a browser. */ }
  throw new Denied()
}

// A browser can register its public key only alongside a fresh passkey
// assertion. Every subsequent visit must prove possession again. Never
// persist a reusable access token or send cookies to other ports on the Mac.
export class TrustedBrowsers {
  #pending = new Map()

  constructor({ db, origin }) {
    this.db = db
    this.origin = origin
    this.enabled = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='browsers'").get()
  }

  remember(record) {
    const { id, publicKey: encoded } = record
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)
        || typeof encoded !== 'string' || encoded.length > 160) throw new Denied()
    const bytes = Buffer.from(encoded, 'base64')
    publicKey(bytes)
    if (!this.enabled) {
      this.db.exec(`CREATE TABLE IF NOT EXISTS browsers (
        origin TEXT NOT NULL, id TEXT NOT NULL, ownerID TEXT NOT NULL,
        publicKey BLOB NOT NULL, PRIMARY KEY(origin, id)
      ) STRICT`)
      this.enabled = true
    }
    const inserted = this.db.prepare(`INSERT OR IGNORE INTO browsers
      SELECT ?, ?, id, ? FROM owner WHERE (SELECT count(*) FROM browsers) < 64`)
      .run(this.origin, id, bytes)
    if (!inserted.changes) throw new Denied()
    return id
  }

  #lookup(id) {
    if (!this.enabled || typeof id !== 'string') throw new Denied()
    const row = this.db.prepare(`SELECT publicKey FROM browsers
      WHERE origin = ? AND id = ? AND ownerID = (SELECT id FROM owner)`).get(this.origin, id)
    if (!row) throw new Denied()
    return row.publicKey
  }

  begin(id) {
    this.#lookup(id)
    const challenge = `Inner Sanctum\n${this.origin}\n${id}\n${randomBytes(32).toString('base64url')}`
    if (this.#pending.size >= 64) this.#pending.delete(this.#pending.keys().next().value)
    this.#pending.set(challenge, { id, expires: Date.now() + 60_000 })
    return { challenge }
  }

  finish({ challenge, signature }) {
    const entry = this.#pending.get(challenge)
    this.#pending.delete(challenge)
    if (!entry || entry.expires <= Date.now() || typeof signature !== 'string') throw new Denied()
    const key = publicKey(this.#lookup(entry.id))
    const bytes = Buffer.from(signature, 'base64')
    if (bytes.length !== 64 || !verify('sha256', Buffer.from(challenge),
      { key, dsaEncoding: 'ieee-p1363' }, bytes)) throw new Denied()
    return entry.id
  }

  forget(id) {
    if (!this.enabled) return
    if (id) this.db.prepare('DELETE FROM browsers WHERE origin = ? AND id = ?').run(this.origin, id)
    else this.db.exec('DELETE FROM browsers')
    for (const [challenge, entry] of this.#pending) {
      if (!id || entry.id === id) this.#pending.delete(challenge)
    }
  }
}
