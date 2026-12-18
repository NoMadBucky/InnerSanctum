import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { initialize, openDirectory } from './directory.mjs'
import { identityService } from './service.mjs'

const client = '123-test.apps.googleusercontent.com'
const issuer = 'https://accounts.google.com'
const did = `did:plc:${'a'.repeat(24)}`
const roster = {
  barry: { email: 'first@school.test', did }, natalie: { email: 'second@gmail.com' },
  evan: { email: 'third@gmail.com' }, alex: { email: 'fourth@gmail.com' },
}
const { privateKey, publicKey } = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'offline' }] })

async function setup(t, calendar) {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'nest-identity-'))
  const path = join(dir, 'accounts.sqlite')
  initialize(path, roster)
  assert.throws(() => initialize(path, roster))
  let db, server, time = Date.now()
  async function stop() {
    if (server) {
      server.close()
      await once(server, 'close')
      db.close()
    }
  }
  async function start() {
    db = openDirectory(path)
    server = identityService(db, client, keys, () => time, calendar)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  t.after(async () => {
    await stop()
    rmSync(dir, { recursive: true })
  })
  await start()

  async function post(route, body = {}, status = 200, token) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/v1/${route}`, {
      method: 'POST', headers: {
        'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    })
    assert.equal(response.status, status)
    assert.match(response.headers.get('cache-control'), /no-store/)
    const data = await response.json()
    if (status !== 200) assert.deepEqual(data, {})
    return data
  }

  async function proof(changes = {}, key = privateKey) {
    const { attempt, nonce } = await post('google/begin')
    const now = Math.floor(time / 1000)
    const idToken = await new SignJWT({
      iss: issuer, aud: client, azp: client, sub: 'first-user', email: 'FIRST@school.test',
      email_verified: true, hd: 'school.test', nonce, iat: now, exp: now + 3600, ...changes,
    }).setProtectedHeader({ alg: 'RS256', kid: 'offline' }).sign(key)
    return { attempt, idToken }
  }
  return {
    post, proof, db: () => db, advance: seconds => { time += seconds * 1000 },
    restart: async () => { await stop(); await start() },
    signIn: async (claims, status) => post('google/finish', await proof(claims), status),
  }
}

test('a new phone recovers exactly the original profile after a service restart', async t => {
  const s = await setup(t)
  const proof = await s.proof()
  const first = await s.post('google/finish', proof)
  assert.equal(first.person, 'barry')
  assert.equal(first.did, did)
  assert.ok(first.account && first.token && !first.email && !first.sub)
  await s.post('google/finish', proof, 403)
  await s.restart()
  const current = await s.post('session', {}, 200, first.token)
  assert.equal(current.account, first.account)
  assert.equal(current.token, undefined)
  await s.signIn({ sub: 'reassigned-mailbox' }, 403)
  await s.signIn({ email: roster.alex.email }, 403)
  const recovered = await s.signIn({ iss: 'accounts.google.com' })
  assert.equal(recovered.account, first.account)
  assert.equal(recovered.did, did)
  assert.notEqual(recovered.token, first.token)
  await s.post('session', {}, 401, first.token)
  await s.post('sign-out', {}, 200, recovered.token)
  await s.post('session', {}, 401, recovered.token)
})

test('reservations stay distinct; clients cannot choose a DID, email, role or seat', async t => {
  const s = await setup(t)
  await s.post('session', {}, 401)
  await s.post('google/finish', { email: roster.barry.email, did }, 400)
  await s.post('google/finish', { ...await s.proof(), person: 'alex', did, admin: true }, 400)
  const accounts = new Set()
  for (const person of ['natalie', 'evan', 'alex']) {
    const session = await s.signIn({ email: roster[person].email, sub: person, hd: undefined })
    assert.equal(session.person, person)
    assert.equal(session.did, null)
    accounts.add(session.account)
  }
  assert.equal(accounts.size, 3)
  assert.throws(() => s.db().assign('natalie', did))
  const assigned = `did:plc:${'b'.repeat(24)}`
  s.db().assign('natalie', assigned)
  assert.throws(() => s.db().assign('natalie', `did:plc:${'c'.repeat(24)}`))
  const claims = { email: roster.natalie.email, sub: 'natalie', hd: undefined }
  const restored = await s.signIn(claims)
  assert.equal(restored.did, assigned)
  assert.ok(accounts.has(restored.account))
  s.db().disable('natalie')
  await s.post('session', {}, 401, restored.token)
  await s.signIn(claims, 403)
})

test('only a fresh, correctly signed, verified and allowlisted Google identity works', async t => {
  const s = await setup(t)
  for (const claims of [
    { iss: 'https://example.org' }, { azp: 'another-client' }, { aud: 'another-client' },
    { aud: [client, 'other'] }, { sub: '' }, { exp: 1 }, { iat: 1 }, { exp: undefined },
    { email_verified: false }, { email_verified: 'true' }, { hd: undefined },
    { email: 'unknown@school.test' }, { email: 'first+alias@school.test' },
    { email: 'sec.ond@gmail.com' }, { nonce: 'unexpected' },
  ]) await s.signIn(claims, 403)
  const forged = await s.proof({}, (await generateKeyPair('RS256')).privateKey)
  await s.post('google/finish', forged, 403)
  const one = await s.proof(), two = await s.proof()
  await s.post('google/finish', { ...one, idToken: two.idToken }, 403)
  await s.post('google/finish', one, 403)
  s.advance(301)
  await s.post('google/finish', two, 403)
  const session = await s.signIn({})
  s.advance(12 * 3600)
  await s.post('session', {}, 401, session.token)
})

test('only active family sessions can read the agenda, including at delivery time', async t => {
  let reads = 0
  const expected = { events: [], incomplete: false }
  const s = await setup(t, async zone => {
    reads++
    if (zone === 'Europe/London') throw new Error('private diagnostic')
    if (zone === 'America/New_York') s.db().disable('barry')
    return expected
  })
  const input = { zone: 'America/Chicago' }
  await s.post('calendar', input, 401)
  await s.post('calendar', input, 401, 'x'.repeat(43))
  const { token } = await s.signIn({})
  await s.post('calendar', { ...input, url: 'https://example.org' }, 400, token)
  await s.post('calendar', { zone: '../../etc' }, 400, token)
  assert.equal(reads, 0)
  assert.deepEqual(await s.post('calendar', input, 200, token), expected)
  await s.post('calendar', { zone: 'Europe/London' }, 503, token)
  await s.post('calendar', { zone: 'America/New_York' }, 401, token)
  await s.post('calendar', input, 401, token)
  assert.equal(reads, 3)
  const next = await s.signIn({ email: roster.alex.email, sub: 'other', hd: undefined })
  await s.post('calendar', input, 200, next.token)
  s.advance(12 * 3600)
  await s.post('calendar', input, 401, next.token)
  assert.equal(reads, 4)
})
