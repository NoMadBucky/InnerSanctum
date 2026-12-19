import { randomUUID } from 'node:crypto'
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { digest, field, Problem } from './store.mjs'
import { username } from './personal.mjs'

const timeout = 120_000
const invalid = () => new Problem('Couldn’t verify that passkey. Try again or sign in with Atmosphere.', 403)
const userID = person => Buffer.from(person, 'utf8')

// Credentials belong to a Subkey person, including after an optional DID
// link or username change. Enrollment creates a login, not a membership.
export class Passkeys {
  constructor(store, site) {
    this.store = store
    this.db = store.db
    this.origin = site.origin
    this.rpID = site.hostname
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS passkeys (
        id TEXT PRIMARY KEY, ref TEXT UNIQUE NOT NULL, person TEXT NOT NULL REFERENCES people,
        rp TEXT NOT NULL, publicKey BLOB NOT NULL, counter INTEGER NOT NULL,
        name TEXT NOT NULL, created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS person_keys ON passkeys(person, rp);
      CREATE ${store.temp} TABLE IF NOT EXISTS verified_sessions (session TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE ${store.temp} TABLE IF NOT EXISTS challenges (
        session TEXT PRIMARY KEY, purpose TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL, username TEXT
      );
    `)
  }

  verified(token) {
    this.db.prepare('DELETE FROM verified_sessions WHERE expires<=?').run(Date.now())
    this.db.prepare('INSERT OR REPLACE INTO verified_sessions VALUES (?,?)').run(digest(token), Date.now() + 600_000)
  }

  member(person) {
    const account = this.store.account(person)
    if (!account?.username) throw invalid()
    return account
  }

  list({ person, token }) {
    this.member(person)
    const fresh = !!this.db.prepare('SELECT 1 FROM verified_sessions WHERE session=? AND expires>?')
      .get(digest(token), Date.now())
    const keys = this.db.prepare(`SELECT ref,name,created FROM passkeys
      WHERE person=? AND rp=? ORDER BY created`).all(person, this.rpID)
    return { fresh, keys }
  }

  manager(req) {
    if (!this.list(req).fresh) throw new Problem('Sign in again to manage credentials.', 403)
    return this.store.account(req.person)
  }

  async begin(req, purpose) {
    const { person, token } = req
    const rpID = this.rpID
    let options, handle = null
    if (purpose === 'register' || purpose === 'enroll') {
      let account
      if (purpose === 'enroll') {
        if (this.store.account(person)) throw invalid()
        handle = username(req.body.username)
        if (this.db.prepare('SELECT 1 FROM accounts WHERE username=?').get(handle)) {
          throw new Problem('That Subkey username is taken.', 409)
        }
        account = { username: handle, name: handle }
      } else account = this.manager(req)
      const excludeCredentials = this.db.prepare('SELECT id FROM passkeys WHERE person=? AND rp=?').all(person, rpID)
      if (excludeCredentials.length >= 10) throw new Problem('Remove an old passkey before adding another.')
      options = await generateRegistrationOptions({
        rpID, rpName: 'Subkey', userID: userID(person), userName: `@${account.username}`,
        userDisplayName: account.name, timeout, excludeCredentials,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      })
    } else if (purpose === 'signin' && !this.store.account(person)) {
      // Discoverable credentials avoid publishing an account or credential list.
      options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout })
    } else throw invalid()
    this.db.prepare('DELETE FROM challenges WHERE expires<=?').run(Date.now())
    this.db.prepare('INSERT OR REPLACE INTO challenges VALUES (?,?,?,?,?)')
      .run(digest(token), purpose, options.challenge, Date.now() + timeout, handle)
    return options
  }

  async finish(req, purpose) {
    const { token, person, body } = req
    const attempt = this.db.prepare('DELETE FROM challenges WHERE session=? AND purpose=? RETURNING *')
      .get(digest(token), purpose)
    if (!attempt || attempt.expires <= Date.now()) throw invalid()
    const response = body.credential
    const options = {
      response, expectedChallenge: attempt.challenge, expectedOrigin: this.origin,
      expectedRPID: this.rpID, requireUserVerification: true,
    }
    const current = () => {
      if (attempt.expires <= Date.now() || this.store.who(token) !== person) throw invalid()
    }
    if (purpose === 'register' || purpose === 'enroll') {
      const name = purpose === 'enroll' ? 'First passkey' : field(body.name, 50)
      const result = await verifyRegistrationResponse(options).catch(() => null)
      if (!result?.verified) throw invalid()
      current()
      const { id, publicKey, counter } = result.registrationInfo.credential
      this.store.transaction(() => {
        if (purpose === 'enroll') {
          if (this.store.account(person)) throw invalid()
          this.store.name(person, attempt.username)
        } else this.manager(req)
        if (this.list(req).keys.length >= 10 || !this.db.prepare(
          'INSERT OR IGNORE INTO passkeys VALUES (?,?,?,?,?,?,?,?)',
        ).run(id, randomUUID(), person, this.rpID, publicKey, counter, name, Date.now()).changes) throw invalid()
      })
      return purpose === 'enroll' ? person : undefined
    }
    if (purpose !== 'signin' || typeof response?.id !== 'string' || this.store.account(person)) throw invalid()
    const key = this.db.prepare('SELECT * FROM passkeys WHERE id=? AND rp=?').get(response.id, this.rpID)
    if (!key || response.response?.userHandle !== userID(key.person).toString('base64url')) throw invalid()
    const result = await verifyAuthenticationResponse({
      ...options, credential: { id: key.id, publicKey: key.publicKey, counter: key.counter },
    }).catch(() => null)
    if (!result?.verified) throw invalid()
    current()
    this.member(key.person)
    // Recheck the exact credential and counter after async verification.
    const updated = this.db.prepare('UPDATE passkeys SET counter=? WHERE ref=? AND counter=?')
      .run(result.authenticationInfo.newCounter, key.ref, key.counter)
    if (!updated.changes) throw invalid()
    return key.person
  }

  remove(req) {
    const { did } = this.manager(req)
    this.store.transaction(() => {
      if (!did && this.list(req).keys.length <= 1) throw new Problem('Keep a passkey or link Atmosphere first.')
      const removed = this.db.prepare('DELETE FROM passkeys WHERE ref=? AND person=? AND rp=?')
        .run(field(req.body.ref, 36), req.person, this.rpID)
      if (!removed.changes) throw invalid()
      this.db.prepare('DELETE FROM sessions WHERE person=? AND hash<>?').run(req.person, digest(req.token))
    })
  }
}
