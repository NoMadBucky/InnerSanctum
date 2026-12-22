import { randomBytes, timingSafeEqual } from 'node:crypto'
import { lstatSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server'

const timeout = 120_000

export class Denied extends Error {}

export class Passkeys {
  #pending = new Map()
  #setup

  constructor(directory, origin) {
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const stat = lstatSync(directory)
    if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
      throw new Error('The workspace state directory must be private to the current user (0700).')
    }
    this.origin = origin
    this.rpID = new URL(origin).hostname
    this.db = new DatabaseSync(join(directory, 'owner.sqlite'))
    this.db.exec(`CREATE TABLE IF NOT EXISTS owner (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      id TEXT NOT NULL, handle TEXT NOT NULL, publicKey BLOB NOT NULL, counter INTEGER NOT NULL
    ) STRICT`)

    // The web server never serves this file. Only the Mac account can initiate
    // enrollment. Restarting invalidates the previous file and all challenges.
    this.launcher = join(directory, 'Setup.html')
    if (!this.enrolled) {
      this.#setup = randomBytes(32).toString('base64url')
      const url = `${origin}/#setup=${this.#setup}`
      const temporary = join(directory, `.setup-${randomBytes(12).toString('hex')}`)
      writeFileSync(temporary, `<!doctype html><meta charset="utf-8">
        <title>Inner Sanctum</title><meta name="referrer" content="no-referrer">
        <script>location.replace(${JSON.stringify(url)})</script>
        <a href="${url}">Set up Inner Sanctum</a>`, { flag: 'wx', mode: 0o600 })
      renameSync(temporary, this.launcher)
    } else {
      rmSync(this.launcher, { force: true })
    }
  }

  get enrolled() {
    return !!this.db.prepare('SELECT 1 FROM owner').get()
  }

  async begin(action, setup) {
    const owner = this.db.prepare('SELECT id FROM owner').get()
    let options
    if (action === 'register' && !owner && this.#setup && typeof setup === 'string'
        && Buffer.byteLength(setup) === this.#setup.length
        && timingSafeEqual(Buffer.from(setup), Buffer.from(this.#setup))) {
      options = await generateRegistrationOptions({
        rpID: this.rpID, rpName: 'Inner Sanctum', userName: 'Inner Sanctum owner',
        timeout, authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      })
    } else if (action === 'unlock' && owner) {
      options = await generateAuthenticationOptions({
        rpID: this.rpID, timeout, userVerification: 'required', allowCredentials: [{ id: owner.id }],
      })
    } else {
      throw new Denied()
    }
    const now = Date.now()
    for (const [key, entry] of this.#pending) {
      if (entry.expires <= now) this.#pending.delete(key)
    }
    if (this.#pending.size >= 32) this.#pending.delete(this.#pending.keys().next().value)
    this.#pending.set(options.challenge, { action, handle: options.user?.id, expires: now + timeout })
    return options
  }

  async finish(challenge, response, requiredAction) {
    const entry = this.#pending.get(challenge)
    this.#pending.delete(challenge)
    if (!entry || entry.expires <= Date.now() || (requiredAction && entry.action !== requiredAction)) throw new Denied()
    const expected = {
      response, expectedChallenge: challenge, expectedRPID: this.rpID,
      expectedOrigin: this.origin, requireUserVerification: true,
    }
    if (entry.action === 'register') {
      const result = await verifyRegistrationResponse(expected).catch(() => null)
      if (!result?.verified || entry.expires <= Date.now()) throw new Denied()
      const { id, publicKey, counter } = result.registrationInfo.credential
      const inserted = this.db.prepare('INSERT OR IGNORE INTO owner VALUES (1, ?, ?, ?, ?)')
        .run(id, entry.handle, publicKey, counter)
      if (!inserted.changes) throw new Denied()
      this.#setup = undefined
      this.#pending.clear()
      rmSync(this.launcher, { force: true })
      // Registration never releases workspace data. Require a signed assertion.
      return 'registered'
    }

    const owner = this.db.prepare('SELECT * FROM owner').get()
    if (!owner || response?.id !== owner.id) throw new Denied()
    const handle = response.response?.userHandle
    if (handle != null && handle !== owner.handle) throw new Denied()
    const result = await verifyAuthenticationResponse({
      ...expected, credential: { id: owner.id, publicKey: owner.publicKey, counter: owner.counter },
    }).catch(() => null)
    if (!result?.verified || entry.expires <= Date.now()) throw new Denied()
    const updated = this.db.prepare('UPDATE owner SET counter = ? WHERE id = ? AND counter = ?')
      .run(result.authenticationInfo.newCounter, owner.id, owner.counter)
    if (!updated.changes) throw new Denied()
    return 'unlocked'
  }
}
