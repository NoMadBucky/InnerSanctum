import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { closeSync, lstatSync, mkdirSync, openSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// This directory is private to the identity service. It is neither a group
// roster nor a source of PDS credentials. Never import the lab's family.json.
export const file = join(homedir(), 'Library/Application Support/InnerSanctum/Family Nest/accounts.sqlite')
export const people = Object.freeze(['barry', 'natalie', 'evan', 'alex'])
const lifetime = 12 * 60 * 60
const digest = token => createHash('sha256').update(token).digest('hex')
const profile = 'account, person, did, expires'

function emailAddress(value) {
  // Match the exact mailbox, including dots and tags. No Gmail alias folding.
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.+-]+@[A-Za-z0-9.-]+\.[A-Za-z]+$/.test(value)) return null
  return value.toLowerCase()
}

function googleEmail(claims) {
  const email = emailAddress(claims.email)
  if (!email || claims.email_verified !== true || typeof claims.sub !== 'string' ||
      !/^[\x21-\x7e]{1,255}$/.test(claims.sub)) return null
  // A non-Gmail address verified long ago on a consumer Google account
  // isn't proof of current ownership. Require a hosted Google account.
  if (!email.endsWith('@gmail.com') && !(typeof claims.hd === 'string' && claims.hd.length)) return null
  return email
}

function checkDid(value) {
  if (typeof value !== 'string' || !/^did:plc:[a-z2-7]{24}$/.test(value)) throw new Error('Expected a PLC DID')
  return value
}

export function checkPrivate(path, directory) {
  const stat = lstatSync(path)
  if (!(directory ? stat.isDirectory() : stat.isFile()) || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw new Error('Expected an owner-only directory or file')
  }
}

export function initialize(path, roster) {
  if (Object.keys(roster).length !== people.length) throw new Error('Expected exactly four reservations')
  const rows = people.map(person => {
    const email = emailAddress(roster[person]?.email)
    if (!email) throw new Error('Missing or invalid reservation')
    const did = roster[person].did
    return [randomUUID(), person, email, did == null ? null : checkDid(did)]
  })
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  checkPrivate(dirname(path), true)
  closeSync(openSync(path, 'wx', 0o600))
  const db = new DatabaseSync(path)
  try {
    db.exec(`BEGIN;
      CREATE TABLE member (
        account TEXT PRIMARY KEY, person TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL,
        did TEXT UNIQUE, google_sub TEXT UNIQUE, enabled INTEGER NOT NULL DEFAULT 1,
        session_hash TEXT UNIQUE, expires INTEGER
      ) STRICT;`)
    const add = db.prepare('INSERT INTO member (account, person, email, did) VALUES (?, ?, ?, ?)')
    for (const row of rows) add.run(...row)
    db.exec('COMMIT')
  } catch (error) {
    db.close()
    unlinkSync(path)
    throw error
  }
  db.close()
}

export function openDirectory(path) {
  checkPrivate(dirname(path), true)
  checkPrivate(path, false)
  const db = new DatabaseSync(path)
  const reservations = db.prepare('SELECT person FROM member').all()
  if (reservations.length !== people.length || !people.every(id => reservations.some(r => r.person === id))) {
    db.close()
    throw new Error('Restore the complete family directory')
  }
  // Only the first successful login may pin a subject. SQLite serializes
  // competing claims and the UNIQUE constraint prevents sharing a subject.
  const claim = db.prepare(`UPDATE OR IGNORE member
    SET google_sub = ?, session_hash = ?, expires = ?
    WHERE email = ? AND enabled = 1 AND (google_sub IS NULL OR google_sub = ?)
    RETURNING ${profile}`)
  const find = db.prepare(`SELECT ${profile} FROM member
    WHERE session_hash = ? AND enabled = 1 AND expires > ?`)
  const forget = db.prepare('UPDATE member SET session_hash = NULL, expires = NULL WHERE session_hash = ?')
  // A trip sign-in can pin a subject, but cannot issue or replace an iPhone session.
  const pin = db.prepare(`UPDATE OR IGNORE member SET google_sub = ?
    WHERE email = ? AND enabled = 1 AND (google_sub IS NULL OR google_sub = ?)
    RETURNING account`)
  const webMember = db.prepare('SELECT person FROM member WHERE account = ? AND enabled = 1 AND google_sub IS NOT NULL')
  const roster = db.prepare('SELECT person, email FROM member ORDER BY person')
  return {
    matchesRoster(expected) {
      return digest(JSON.stringify(roster.all().map(({ person, email }) => [person, email]))) === expected
    },
    webSignIn(claims) {
      const email = googleEmail(claims)
      return email && pin.get(claims.sub, email, claims.sub)?.account
    },
    webMember: account => webMember.get(account)?.person,
    signIn(claims, now) {
      const email = googleEmail(claims)
      if (!email) return null
      const token = randomBytes(32).toString('base64url')
      const account = claim.get(claims.sub, digest(token), now + lifetime, email, claims.sub)
      return account ? { ...account, token } : null
    },
    session: (token, now) => find.get(digest(token), now),
    sessionActive: (hash, now) => Boolean(find.get(hash, now)),
    signOut: token => forget.run(digest(token)),
    // Local operator only, after confirming the person's public DID. The
    // app cannot nominate or replace an identity, including during recovery.
    assign(person, did) {
      const result = db.prepare('UPDATE member SET did = ? WHERE person = ? AND did IS NULL')
        .run(checkDid(did), person)
      if (result.changes !== 1) throw new Error('No unassigned reservation')
    },
    disable(person) {
      const result = db.prepare('UPDATE member SET enabled = 0, session_hash = NULL, expires = NULL WHERE person = ?')
        .run(person)
      if (result.changes !== 1) throw new Error('Unknown reservation')
    },
    close: () => db.close(),
  }
}
