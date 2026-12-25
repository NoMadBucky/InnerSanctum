import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { conditionsReader, waveCells } from './conditions.mjs'
import { initialize, openDirectory } from './directory.mjs'
import { identityService } from './service.mjs'
import { lastTravelDay, openTrip } from './trip.mjs'
import { dayEntries, islandIdeas, nextEvent, planClock, scheduleEntries, tripDay } from '../site/itinerary.js'
import { shoreForecast } from '../site/guide.js'
import { between, camera, flightPath, homePlacement, localLabels, nearestSpot, shoreView } from '../site/atlas.js'
import { distanceField, swellTrain } from '../site/ocean.js'
import { landscapeFrame, mapFrame, reliefSize } from '../site/terrain.js'
import { zoomAt } from '../site/map-zoom.js'
import { familyFix } from '../site/family-map.js'
import { beachWave, modelWave } from '../site/waves.js'
import { districtPeriod, forecastSummary, islandLight, observedSky } from '../site/sky.js'
import { cloudImage, cloudVolume } from '../site/clouds.js'
import { waveField } from '../site/wave-chart.js'
import { wildlifePlacement } from '../site/wildlife.js'
import { bestLine, surfCourse, surfRide } from '../site/surf-game.js'
import { storyDecks } from '../site/games.js'

const origin = 'https://familynest.lounge.fyi'
const web = { client_id: 'web-test.apps.googleusercontent.com', client_secret: 'offline',
  redirect_uris: [`${origin}/blonien/callback`] }
const ios = 'ios-test.apps.googleusercontent.com'
const roster = { alex: 'a@gmail.com', barry: 'b@school.test', evan: 'c@gmail.com', natalie: 'd@gmail.com' }
const rosterDigest = createHash('sha256').update(JSON.stringify(Object.entries(roster))).digest('hex')
const trip = {
  family: 'Example', destination: 'Visit', zone: 'America/New_York', start: '2031-03-01', end: '2031-03-02',
  airports: { AAA: { zone: 'America/New_York' }, BBB: { zone: 'America/Chicago' } },
  flights: { confirmation: 'EXAMPLE', journeys: [{ legs: [
    { from: 'AAA', to: 'BBB', departs: '2031-03-02T23:30:00-05:00', arrives: '2031-03-03T01:00:00-06:00' },
  ] }] },
  guide: {},
}
const initial = { day: '', time: '', kind: 'Pending', title: 'Example', place: '', confirmation: '', notes: '' }
const { privateKey, publicKey } = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'offline' }] })

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nest-trip-'))
  const file = join(dir, 'members.sqlite')
  initialize(file, Object.fromEntries(Object.entries(roster).map(([person, email]) => [person, { email }])))
  const db = openDirectory(file)
  const write = (name, content) => writeFileSync(join(dir, name), JSON.stringify(content), { mode: 0o600 })
  write('web-client.json', { web })
  write('trip.json', { trip, rosterDigest, initialPlans: [initial] })
  let server, app, base, time = Date.now(), claims, verifier, duringWeather
  const options = { keys, clock: () => time, weather: async () => { duringWeather?.(); return {} },
    async exchange(params) {
      assert.equal(params.client_id, web.client_id)
      assert.equal(params.redirect_uri, web.redirect_uris[0])
      assert.equal(createHash('sha256').update(params.code_verifier).digest('base64url'), verifier)
      return new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'offline' }).sign(privateKey)
    },
  }
  function start() {
    app = openTrip(dir, db, ios, options)
    server = identityService(db, ios, keys, options.clock, undefined, app).listen(0, '127.0.0.1')
    return once(server, 'listening').then(() => { base = `http://127.0.0.1:${server.address().port}` })
  }
  async function stop() {
    server.close()
    await once(server, 'close')
    app.close()
  }
  t.after(async () => { await stop(); db.close(); rmSync(dir, { recursive: true }) })
  await start()
  async function post(path, cookie = '', input = {}, status = 200, headers = {}) {
    const response = await fetch(`${base}/blonien/${path}`, {
      method: 'POST', headers: { origin, cookie, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(input),
    })
    assert.equal(response.status, status)
    assert.match(response.headers.get('cache-control'), /no-store/)
    if (status === 200 && path === 'passes') {
      assert.equal(response.headers.get('content-type'), 'application/pdf')
      assert.match(response.headers.get('content-disposition'), /^attachment; filename="trip-passes.pdf"$/)
      return Buffer.from(await response.arrayBuffer())
    }
    if (status === 200 && path === 'album' && input.action === 'get') {
      assert.match(response.headers.get('content-type'), /^(image\/jpeg|video\/mp4)$/)
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
      const media = Buffer.from(await response.arrayBuffer())
      assert.equal(response.headers.get('x-photo-location'), media.includes('Exif\0\0') ? 'included' : null)
      return media
    }
    const value = await response.json()
    if (status !== 200) assert.deepEqual(value, {})
    for (const secret of [...Object.values(roster), rosterDigest, web.client_secret, 'google_sub']) {
      assert.equal(JSON.stringify(value).includes(secret), false)
    }
    return { value, cookies: response.headers.getSetCookie() }
  }
  async function nativeTrip(headers, status, input = {}, path = 'trip') {
    const response = await fetch(`${base}/v1/${path}`, { method: 'POST',
      headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(input) })
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const value = await response.json()
    if (status !== 200) assert.deepEqual(value, {})
    return value
  }
  async function begin(person, overrides = {}) {
    const { value, cookies } = await post('login')
    const url = new URL(value.url)
    assert.equal(url.origin, 'https://accounts.google.com')
    assert.equal(url.searchParams.get('scope'), 'openid email')
    assert.match(cookies[0], /Secure; HttpOnly; SameSite=Lax/)
    verifier = url.searchParams.get('code_challenge')
    const now = Math.floor(time / 1000)
    claims = { email: roster[person], hd: person === 'barry' ? 'school.test' : undefined,
      sub: `${person}-user`, iss: 'https://accounts.google.com', aud: web.client_id,
      nonce: url.searchParams.get('nonce'), iat: now, exp: now + 300, email_verified: true, ...overrides }
    return { cookie: cookies[0].split(';')[0], state: url.searchParams.get('state') }
  }
  async function finish({ cookie, state }, success) {
    const res = await fetch(`${base}/blonien/callback?code=example&state=${state}`, {
      headers: { cookie }, redirect: 'manual',
    })
    assert.equal(res.status, 303)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.equal(res.headers.get('location'), success ? '/blonien' : '/blonien#denied')
    const cookies = res.headers.getSetCookie()
    assert.equal(cookies.length, success ? 2 : 1)
    if (success) {
      assert.match(cookies[1], /^__Host-nest-trip=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict/)
      return cookies[1].split(';')[0]
    }
  }
  return { db, begin, finish, post, nativeTrip, dir, write, advance: seconds => { time += seconds * 1000 },
    login: async person => finish(await begin(person), true),
    restart: async () => { await stop(); await start() },
    duringWeather: fn => { duringWeather = fn },
    now: () => Math.floor(time / 1000),
  }
}

test('private configuration must match the exact reservations, web client and airport times', async t => {
  const s = await setup(t)
  assert.equal(lastTravelDay(trip), '2031-03-03')
  assert.throws(() => lastTravelDay({ ...trip, airports: { ...trip.airports, BBB: { zone: 'UTC' } } }))
  assert.throws(() => openTrip(s.dir, s.db, web.client_id))
  s.write('trip.json', { trip, rosterDigest: 'not-this-family' })
  assert.throws(() => openTrip(s.dir, s.db, ios), /reservations/)
  chmodSync(join(s.dir, 'trip.json'), 0o644)
  assert.throws(() => openTrip(s.dir, s.db, ios), /owner-only/)
})

test('browser access requires a bound, fresh web login and preserves the native session', async t => {
  const s = await setup(t)
  const phone = s.db.signIn({ email: roster.barry, email_verified: true, hd: 'school.test', sub: 'barry-user' }, s.now())
  await s.post('session', '', {}, 401, { authorization: `Bearer ${phone.token}` })
  await s.post('login', '', {}, 403, { origin: 'https://example.com' })
  await s.post('session', '', { me: 'barry' }, 401)
  for (const overrides of [{ aud: ios }, { email: 'other@gmail.com' }, { sub: 'reassigned' },
    { email_verified: false }, { nonce: 'bad' }, { hd: undefined }, { email: 'b+alias@school.test' }]) {
    await s.finish(await s.begin('barry', overrides), false)
  }
  const attempt = await s.begin('barry')
  await s.finish({ ...attempt, cookie: '' }, false)
  await s.finish({ ...attempt, state: 'other' }, false)
  const cookie = await s.finish(attempt, true)
  await s.finish(attempt, false)
  const result = (await s.post('session', cookie)).value
  assert.equal(result.me, 'barry')
  assert.deepEqual(result.members.filter(m => m.role === 'admin'), [{ person: 'barry', role: 'admin' }])
  assert.equal(result.through, '2031-03-03')
  await s.post('logout', cookie)
  await s.post('session', cookie, {}, 401)
  assert.equal(s.db.session(phone.token, s.now()).person, 'barry')
  const expired = await s.begin('alex')
  s.advance(301)
  await s.finish(expired, false)
  const first = await s.login('alex'), second = await s.login('alex')
  await s.post('session', first, {}, 401)
  s.advance(12 * 3600)
  await s.post('session', second, {}, 401)
})

test('a stale tab cannot apply drafts, share or sign out under a replacement cookie', async t => {
  const s = await setup(t)
  const previous = await s.login('alex')
  const { viewId, plans } = (await s.post('session', previous)).value
  assert.ok(viewId && !previous.includes(viewId))
  await s.post('session', '', { viewId }, 401)
  const owner = await s.login('barry')
  for (const [route, fields] of [
    ['session', {}], ['save', { ...plans[0], title: 'Discard this draft' }],
    ['delete', { id: plans[0].id, version: plans[0].version }],
    ['chat', { text: 'Discard this draft', nonce: crypto.randomUUID(), parent: 0 }],
    ['check-in', { message: 'Discard this draft', hours: 1 }],
    ['locations', { action: 'request' }], ['album', { action: 'list', as: 'barry', before: 0 }],
    ['logout', {}],
  ]) {
    await s.post(route, owner, { ...fields, viewId }, 401)
  }
  const current = (await s.post('session', owner)).value
  assert.deepEqual(current.plans, plans)
  assert.notEqual(current.viewId, viewId)
  assert.equal((await s.post('session', owner, { viewId: current.viewId })).value.me, 'barry')
  const replacement = await s.login('alex')
  await s.post('session', replacement, { viewId }, 401)
  assert.equal((await s.post('session', replacement)).value.unread, 0)
})

test('all four members can add and change plans and reservations; only the admin deletes', async t => {
  const s = await setup(t)
  const owner = await s.login('barry')
  const { plans } = (await s.post('session', owner)).value
  const entry = { ...plans[0], title: 'Meeting', kind: 'Meetup', day: '2031-03-02', time: '09:15' }
  await s.post('save', '', entry, 401)
  await s.post('save', owner, entry, 403, { origin: 'null' })
  let version = 1
  for (const name of ['alex', 'evan', 'natalie']) {
    const member = await s.login(name)
    await s.post('save', member, { ...entry, role: 'admin' }, 400)
    const result = (await s.post('save', member, { ...entry, version, notes: name })).value
    assert.equal(result.me, name)
    assert.equal(result.plans[0].version, ++version)
    assert.equal(result.plans[0].notes, name)
    await s.post('delete', member, { id: entry.id, version }, 403)
    const saved = (await s.post('save', member, { ...entry, id: 0, version: 0, kind: 'Reservation' })).value
    const reservation = saved.plans.at(-1)
    await s.post('save', member, { ...reservation, confirmation: 'sample' })
    await s.post('delete', owner, { id: reservation.id, version: 2 })
  }
  for (const invalid of [{ time: '25:10' }, { day: '2031-03-04' }, { day: '' }, { title: '  ' },
    { kind: 'Other' }, { me: 'alex' }, { confirmation: 'extra' }]) {
    await s.post('save', owner, { ...entry, ...invalid }, 400)
  }
  await s.post('save', owner, entry, 409)
  await s.post('save', owner, { ...entry, version })
  await s.post('delete', owner, { id: entry.id, version: 1 }, 409)
  await s.restart()
  await s.post('session', owner, {}, 401)
  const current = await s.login('barry')
  assert.deepEqual((await s.post('session', current)).value.plans, [{ ...entry, version: version + 1 }])
  await s.post('delete', current, { id: entry.id, version: version + 1 })
  await s.restart()
  const active = await s.login('barry')
  assert.deepEqual((await s.post('session', active)).value.plans, [])
  const added = await s.post('save', active, { ...initial, id: 0, version: 0, kind: 'Reservation', confirmation: 'sample' })
  assert.equal(added.value.plans.length, 1)
})

test('native chat and plans require a current phone, its trip and no browser credentials', async t => {
  const s = await setup(t)
  const cookie = await s.login('alex')
  const claims = { email: roster.alex, email_verified: true, sub: 'alex-user' }
  const phone = s.db.signIn(claims, s.now())
  const auth = { authorization: `Bearer ${phone.token}` }
  const { tripID, person, role } = await s.nativeTrip(auth, 200)
  assert.equal(role, 'member')
  assert.equal(person, 'alex')
  assert.match(tripID, /^[a-f0-9-]{36}$/)
  for (const path of ['plans', 'chat']) {
    const input = path === 'chat' ? { tripID, before: 0 } : { tripID }
    await s.nativeTrip({}, 401, input, path)
    await s.nativeTrip({ cookie }, 401, input, path)
    await s.nativeTrip({ ...auth, cookie }, 401, input, path)
    await s.nativeTrip({ ...auth, origin }, 403, input, path)
    await s.nativeTrip(auth, 409, { ...input, tripID: crypto.randomUUID() }, path)
    await s.nativeTrip(auth, 400, { ...input, person: 'evan' }, path)
    await s.nativeTrip(auth, 200, input, path)
  }
  await s.nativeTrip(auth, 409, { tripID: 'other', action: 'list', as: 'alex', before: 0 }, 'album')
  await s.nativeTrip(auth, 200, { tripID, action: 'list', as: 'alex', before: 0 }, 'album')
  const second = { authorization: `Bearer ${s.db.signIn(claims, s.now()).token}` }
  await s.nativeTrip(auth, 401, { tripID }, 'plans')
  await s.nativeTrip(auth, 401, { tripID, before: 0 }, 'chat')
  await s.nativeTrip(second, 200, { tripID }, 'plans')
  s.db.disable('alex')
  await s.nativeTrip(second, 401, { tripID }, 'plans')
  await s.nativeTrip(second, 401, { tripID, before: 0 }, 'chat')
})

test('offline itinerary changes commit once, survive restart and cannot overwrite another member', async t => {
  const s = await setup(t)
  const auth = name => ({ authorization: `Bearer ${s.db.signIn({
    email: roster[name], email_verified: true, hd: 'school.test', sub: `${name}-user`,
  }, s.now()).token}` })
  let member = auth('alex')
  const admin = auth('barry')
  const { tripID, documentRevision } = await s.nativeTrip(member, 200)
  assert.match(documentRevision, /^[\w-]{43}$/)
  const send = (input, status = 200, headers = member) => s.nativeTrip(headers, status, { tripID, ...input }, 'plans')
  const plan = { ...initial, id: 0, version: 0, title: 'Meeting', day: trip.start, time: '10:30', kind: 'Meetup' }
  const create = { plan, nonce: crypto.randomUUID() }
  await send({ plan }, 400)
  await send({ ...create, plan: { ...plan, day: '2031-02-29' } }, 400)
  await send({ ...create, plan: { ...plan, flight: 'EXAMPLE' } }, 400)
  const result = await send(create)
  assert.deepEqual(result, { tripID, documentRevision, nonce: create.nonce, plans: [
    { ...initial, id: 1, version: 1 }, { ...plan, id: 2, version: 1 },
  ], syncedAt: s.now() })
  await s.restart()
  member = auth('alex')
  assert.deepEqual(await send({ ...create, plan: Object.fromEntries(Object.entries(plan).reverse()) }), result)
  await send({ ...create, plan: { ...plan, title: 'Changed' } }, 409)
  const edit = { plan: { ...result.plans[1], title: 'Updated' }, nonce: crypto.randomUUID() }
  const changed = await send(edit)
  assert.equal(changed.plans[1].version, 2)
  assert.deepEqual(await send(edit), changed)
  await send({ ...edit, nonce: crypto.randomUUID() }, 409)
  const cookie = await s.login('evan')
  const shared = (await s.post('session', cookie)).value
  assert.deepEqual(shared.plans, changed.plans)
  const revised = (await s.post('save', cookie, { ...changed.plans[1], title: 'New family time' })).value
  assert.deepEqual((await send(edit)).plans, revised.plans)
  await send({ plan: changed.plans[1], nonce: crypto.randomUUID() }, 409)
  const deletion = { nonce: crypto.randomUUID(), delete: { id: 2, version: 3 } }
  await send(deletion, 403)
  await send({ ...deletion, delete: { id: 2, version: 2 } }, 409, admin)
  assert.equal((await send(deletion, 200, admin)).plans.length, 1)
  await send(deletion, 200, admin)
  assert.equal((await send(create)).plans.length, 1)
  assert.equal((await send(create, 200, admin)).plans.length, 2)
  s.advance(43200)
  await send(create, 401)
})

test('native and browser chat use the same room; only the sending phone gets retry identifiers', async t => {
  const s = await setup(t)
  const auth = name => ({ authorization: `Bearer ${s.db.signIn({
    email: roster[name], email_verified: true, sub: `${name}-user`,
  }, s.now()).token}` })
  const a = auth('alex'), b = auth('evan')
  const { tripID } = await s.nativeTrip(a, 200)
  const send = (headers, input, status = 200) => s.nativeTrip(headers, status, { tripID, ...input }, 'chat')
  const message = { text: 'Meet at the bus?', parent: 0, nonce: crypto.randomUUID() }
  const { id } = await send(a, message)
  await s.restart()
  assert.deepEqual(await send(a, message), { id })
  await send(a, { ...message, text: 'Changed' }, 409)
  assert.equal((await send(a, { before: 0 })).messages[0].nonce, message.nonce)
  const other = await send(b, { before: 0 })
  assert.equal(other.unread, 1)
  assert.equal(other.messages[0].nonce, undefined)
  assert.equal(other.messages[0].person, 'alex')
  const poll = { before: 0, known: other.revision }
  assert.deepEqual(await send(b, poll), { unchanged: true, unread: 1 })
  await send(b, { ...poll, known: [] }, 400)
  await send(b, { ...poll, before: id }, 400)
  assert.equal((await send(b, { seen: id })).unread, 0)
  assert.deepEqual(await send(b, poll), { unchanged: true, unread: 0 })
  const cookie = await s.login('evan')
  const web = (await s.post('chat', cookie, { before: 0 })).value
  assert.equal(web.messages.length, 1)
  assert.equal(web.messages[0].text, message.text)
  assert.equal(web.messages[0].nonce, undefined)
  assert.equal(web.revision, undefined)
  await s.post('chat', cookie, poll, 400)
  await s.post('chat', cookie, { id, reaction: '✅', active: true })
  const reacted = await send(b, poll)
  assert.notEqual(reacted.revision, other.revision)
  assert.equal(reacted.messages[0].reactions.length, 1)
  await s.post('chat', cookie, { parent: id, nonce: crypto.randomUUID(), text: 'Yes!' })
  const latest = await send(a, { before: 0, known: reacted.revision })
  const reply = latest.messages[1]
  assert.equal(reply.originalText, message.text)
  assert.equal(reply.person, 'evan')
  await send(b, { remove: id }, 403)
  await send(a, { remove: id })
  const erased = await send(b, { before: 0, known: latest.revision })
  assert.equal(erased.messages[1].originalText, '')
  await send(a, message, 409)
  await s.restart()
  assert.equal((await send(b, { before: 0, known: erased.revision })).messages.length, 2)
})

test('the album checks membership, client, payload size and file type before accepting media', async t => {
  const s = await setup(t)
  const alex = await s.login('alex')
  const list = { action: 'list', as: 'alex', before: 0 }
  await s.post('album', '', list, 401)
  await s.post('album', alex, list, 403, { origin: 'null' })
  await s.nativeTrip({ cookie: alex }, 401, list, 'album')
  await s.post('album', alex, { ...list, as: 'barry' }, 409)
  assert.deepEqual((await s.post('album', alex, list)).value, { more: false, items: [] })
  const part = { as: 'alex', action: 'part', kind: 'photo', id: crypto.randomUUID(), offset: 0, size: 3, data: 'AAAA' }
  await s.post('album', alex, { ...part, id: '../example' }, 400)
  await s.post('album', alex, { ...part, size: 32 * 1024 * 1024 + 1 }, 413)
  await s.post('album', alex, { ...part, data: '////!' }, 400)
  await s.post('album', alex, { ...part, filename: 'example.jpg' }, 400)
  await s.post('album', alex, { ...part, offset: 1 }, 400)
  if (encoder) await s.post('album', alex, part, 415)
  assert.equal(existsSync(join(s.dir, 'album')), false)
})

const encoder = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find(existsSync)
const probe = encoder?.replace(/ffmpeg$/, 'ffprobe')
test('only a trip-bound native photo may opt into a GPS tag on the final upload part',
  { skip: !encoder && 'Requires FFmpeg' }, async t => {
    const s = await setup(t)
    const member = await s.login('alex')
    const phone = s.db.signIn({ email: roster.evan, email_verified: true, sub: 'evan-user' }, s.now())
    const auth = { authorization: `Bearer ${phone.token}` }
    const { tripID } = await s.nativeTrip(auth, 200)
    const ios = (input, status = 200) => s.nativeTrip(auth, status, { as: 'evan', tripID, ...input }, 'album')
    const bytes = execFileSync(encoder, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x240',
      '-frames:v', '1', '-f', 'mjpeg', 'pipe:1'])
    const cameraGPS = { latitude: -21.987654, longitude: 159.456789, altitude: -14.75 }
    const part = { action: 'part', id: crypto.randomUUID(), kind: 'photo', offset: 0,
      size: bytes.length, data: bytes.toString('base64'), cameraGPS }
    const get = id => s.post('album', member, { action: 'get', as: 'alex', id })
    await s.post('album', member, { ...part, as: 'alex' }, 400)
    await ios({ ...part, tripID: undefined }, 400)
    await ios({ ...part, tripID: crypto.randomUUID() }, 409)
    await ios({ ...part, kind: 'video' }, 400)
    for (const value of [null, [], {}, 'GPS', { ...cameraGPS, altitude: null }, { ...cameraGPS, altitude: 100001 },
      { ...cameraGPS, latitude: '22' }, { ...cameraGPS, longitude: 181 }, { ...cameraGPS, latitude: -91 },
      { ...cameraGPS, altitude: -12001 }, { ...cameraGPS, extra: 'private' }]) {
      await ios({ ...part, cameraGPS: value }, 400)
    }
    const chunk = 512 * 1024
    const first = { ...part, size: chunk + 1, data: Buffer.concat([bytes], chunk).toString('base64') }
    await ios(first, 400)
    assert.deepEqual(await ios({ ...first, cameraGPS: undefined }), { next: chunk })
    const last = { ...first, offset: chunk, data: 'AA==' }
    assert.deepEqual(await ios(last), { next: chunk + 1 })
    const shared = await get(part.id)
    assert.equal(shared.toString('ascii', 6, 12), 'Exif\0\0')
    const tiff = shared.subarray(12)
    assert.equal(tiff.readUInt16LE(10), 0x8825)
    const directory = tiff.readUInt32LE(18)
    assert.equal(tiff.readUInt16LE(directory), 7)
    const value = key => tiff.readUInt32LE(directory + 2 + 12 * key + 8)
    const rational = at => tiff.readUInt32LE(at) / tiff.readUInt32LE(at + 4)
    const degrees = at => rational(at) + rational(at + 8) / 60 + rational(at + 16) / 3600
    assert.equal(String.fromCharCode(value(1), value(3)), 'SE')
    assert.ok(Math.abs(degrees(value(2)) + cameraGPS.latitude) < 1e-8)
    assert.ok(Math.abs(degrees(value(4)) - cameraGPS.longitude) < 1e-8)
    assert.equal(value(5), 1)
    assert.equal(rational(value(6)), -cameraGPS.altitude)
    // Tagging never applies to caches, the map, or a later ordinary upload
    // of the very same tagged JPEG (for example, via the web file picker).
    const list = await ios({ action: 'list', before: 0 })
    assert.ok(!Buffer.from(list.items[0].thumbnail, 'base64').includes('Exif\0\0'))
    assert.ok(!JSON.stringify(list).includes('latitude'))
    assert.deepEqual((await s.nativeTrip(auth, 200, { action: 'list' }, 'locations')).pins, [])
    const ordinary = { ...part, as: 'alex', id: crypto.randomUUID(), size: shared.length,
      data: shared.toString('base64'), cameraGPS: undefined }
    await s.post('album', member, ordinary)
    assert.ok(!(await get(ordinary.id)).includes('Exif\0\0'))
    await ios({ ...last, cameraGPS: { latitude: 0, longitude: 0 } })
    assert.deepEqual(await get(part.id), shared)
    await s.restart()
    const again = await s.login('alex')
    assert.deepEqual(await s.post('album', again, { action: 'get', as: 'alex', id: part.id }), shared)
    await ios({ action: 'remove', id: part.id })
    await ios(last, 404)
  })

test('family photos and movies are re-encoded, private, retryable and excluded from saved trips',
  { skip: (!probe || !existsSync(probe)) && 'Requires FFmpeg and FFprobe' }, async t => {
    const s = await setup(t)
    const a = await s.login('alex'), n = await s.login('natalie')
    const phone = s.db.signIn({ email: roster.evan, email_verified: true, sub: 'evan-user' }, s.now())
    const auth = { authorization: `Bearer ${phone.token}` }
    const ios = (input, status = 200) => s.nativeTrip(auth, status, { ...input, as: 'evan' }, 'album')
    const list = { action: 'list', before: 0 }
    await s.nativeTrip({ ...auth, origin }, 403, list, 'album')
    await s.nativeTrip({ ...auth, cookie: n }, 401, list, 'album')
    const root = join(s.dir, 'album')
    const chunk = 512 * 1024
    const marker = 'Fictional camera and location'
    const movie = execFileSync(encoder, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=duration=4:size=848x480',
      '-metadata', `title=${marker}`, '-metadata', 'location=+22.1234-159.4567/', '-c:v', 'libx264', '-crf', '16',
      '-movflags', 'empty_moov+frag_keyframe', '-f', 'mp4', 'pipe:1'], { maxBuffer: 8 * chunk })
    // MP4 can store coordinates as binary numbers in a loci box.
    const tags = bytes => {
      const path = join(s.dir, 'fixture.mp4')
      writeFileSync(path, bytes, { mode: 0o600 })
      return execFileSync(probe, ['-v', 'error', '-show_entries', 'format_tags:stream_tags', path]).toString()
    }
    const original = tags(movie)
    assert.ok(movie.length > chunk && original.includes(marker) && original.includes('159.4567'))
    const id = crypto.randomUUID()
    const { tripID } = await s.nativeTrip(auth, 200)
    const resume = { tripID, action: 'resume', kind: 'video', id, size: movie.length }
    assert.deepEqual(await ios(resume), { next: 0 })
    await ios({ ...resume, size: 0 }, 400)
    await ios({ ...resume, size: 32 * 1024 * 1024 + 1 }, 400)
    await ios({ ...resume, offset: 1 }, 400)
    await s.post('album', a, { ...resume, as: 'alex' }, 400)
    const part = offset => ({ action: 'part', id, kind: 'video', offset, size: movie.length,
      data: movie.subarray(offset, offset + chunk).toString('base64') })
    await ios(part(chunk), 409)
    assert.equal((await ios(part(0))).next, chunk)
    assert.deepEqual(await ios(resume), { next: chunk })
    assert.deepEqual(await ios({ ...resume, id: crypto.randomUUID() }), { next: 0 })
    assert.deepEqual(readdirSync(root), [])
    const other = await s.login('evan')
    await s.post('album', other, { ...part(chunk), as: 'evan' }, 409)
    s.advance(121)
    assert.deepEqual(await ios(resume), { next: 0 })
    await ios(part(chunk), 409)
    for (let i = 0; i < movie.length; i += chunk) {
      assert.equal((await ios(part(i))).next, Math.min(i + chunk, movie.length))
    }
    assert.equal((await ios(part(0))).next, movie.length)
    assert.deepEqual(await ios(resume), { next: movie.length })
    assert.deepEqual(await ios({ ...list, tripID, known: [id] }), { unchanged: true, more: false })
    await ios({ ...list, tripID, known: Array(13).fill(id) }, 400)
    await ios({ ...list, tripID, known: ['bad-id'] }, 400)
    const copy = await s.post('album', a, { action: 'get', id, as: 'alex' })
    assert.equal(copy.toString('ascii', 4, 8), 'ftyp')
    const shared = tags(copy)
    assert.ok(!shared.includes(marker) && !/location|159\.4567/i.test(shared))
    assert.equal(statSync(join(root, id, 'share.mp4')).mode & 0o777, 0o600)
    assert.equal(statSync(root).mode & 0o777, 0o700)
    assert.equal((await ios(list)).items[0].removable, true)
    await s.post('album', a, { action: 'remove', as: 'alex', id }, 403)
    const photo = execFileSync(encoder, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=500x300',
      '-frames:v', '1', '-f', 'mjpeg', 'pipe:1'])
    const bytes = Buffer.concat([photo, Buffer.from(marker)])
    const share = { action: 'part', as: 'natalie', id: crypto.randomUUID(), kind: 'photo', size: bytes.length,
      offset: 0, data: bytes.toString('base64') }
    await s.post('album', n, share)
    const jpeg = await s.post('album', a, { action: 'get', id: share.id, as: 'alex' })
    assert.equal(jpeg.readUInt16BE(), 0xffd8)
    assert.ok(!jpeg.includes(marker))
    assert.ok(!JSON.stringify(await s.nativeTrip(auth, 200)).includes(share.id))
    assert.ok(!JSON.stringify((await s.post('session', a)).value).includes(share.id))
    assert.deepEqual((await s.post('chat', n, { before: 0 })).value.messages, [])
    const plans = new DatabaseSync(join(s.dir, 'plans.sqlite'))
    const quota = plans.prepare('UPDATE family_media SET bytes=? WHERE id=?')
    const used = plans.prepare('SELECT bytes FROM family_media WHERE id=?').get(id).bytes
    try {
      quota.run(2 ** 31, id)
      await s.post('album', n, { ...share, id: crypto.randomUUID() }, 507)
      quota.run(used, id)
      await s.post('album', n, { ...share, id: crypto.randomUUID(), data: '/9j/', size: 3 }, 415)
    } finally { plans.close() }
    // Simulate interruption either side of the database commit.
    renameSync(join(root, share.id), join(root, `stage-${share.id}`))
    mkdirSync(join(root, `stage-${crypto.randomUUID()}`), { mode: 0o700 })
    mkdtempSync(join(root, 'work-'))
    await s.restart()
    assert.deepEqual(readdirSync(root).sort(), [id, share.id].sort())
    const items = (await ios(list)).items
    assert.deepEqual((await ios({ ...list, tripID, known: [id] })).items, items)
    assert.deepEqual(items.map(x => [x.id, x.removable]), [[share.id, false], [id, true]])
    assert.equal((await ios({ ...list, before: items[0].seq })).items.length, 1)
    assert.ok(items.every(x => Buffer.from(x.thumbnail, 'base64').readUInt16BE() === 0xffd8))
    await ios({ action: 'remove', id: share.id }, 403)
    await ios({ action: 'remove', id })
    await ios(resume, 404)
    s.db.signOut(phone.token)
    await ios(list, 401)
    const b = await s.login('barry')
    await s.post('album', b, { action: 'get', as: 'barry', id }, 404)
    await s.post('album', b, { action: 'remove', as: 'barry', id: share.id })
    await s.restart()
    const retry = await s.login('natalie')
    await s.post('album', retry, share, 404)
    assert.deepEqual((await s.post('album', retry, { ...list, as: 'natalie' })).value.items, [])
    assert.deepEqual(readdirSync(root), [])
  })

test('pins are rounded on device, session-bound, revocable, transient and shared between native and web', async t => {
  const s = await setup(t)
  const a = await s.login('alex'), b = await s.login('barry')
  const phone = s.db.signIn({ email: roster.evan, email_verified: true, sub: 'evan-user' }, s.now())
  const auth = { authorization: `Bearer ${phone.token}` }
  const ios = (input, status = 200) => s.nativeTrip(auth, status, input, 'locations')
  const web = async (cookie, input, status) => (await s.post('locations', cookie, input, status)).value
  const list = { action: 'list' }
  const position = { coords: { latitude: 22.123456, longitude: -159.432198, accuracy: 9 }, timestamp: 20000 }
  const fix = familyFix(position, 20000)
  assert.deepEqual(fix, { lat: 22.123, lon: -159.432, accuracy: 100 })
  assert.equal(familyFix(position, 40000), undefined)
  assert.equal(familyFix({ ...position, coords: { ...position.coords, latitude: 40 } }, 20000), undefined)
  await web('', list, 401)
  await s.nativeTrip({ cookie: a }, 401, list, 'locations')
  await s.nativeTrip({ ...auth, cookie: a }, 401, list, 'locations')
  await s.nativeTrip({ ...auth, cookie: a }, 401)
  await s.nativeTrip({ ...auth, origin }, 403, list, 'locations')
  await s.post('locations', a, list, 403, { origin: 'null' })
  await web(b, { action: 'start', as: 'alex' }, 409)
  const grant = await web(a, { action: 'start', as: 'alex' })
  assert.equal(grant.until, s.now() + 3600)
  const update = { action: 'update', token: grant.token, ...fix, at: s.now() }
  await web(b, update, 409)
  await ios(update, 409)
  for (const changes of [{ person: 'barry' }, { lat: 22.12345 }, { lon: 0 }, { at: s.now() - 31 },
    { at: s.now() + 6 }, { accuracy: 2 }, { accuracy: 5001 }, { lat: null }]) await web(a, { ...update, ...changes }, 400)
  await web(a, update)
  await web(a, update, 400)
  const result = await ios(list)
  assert.deepEqual(result.pins, [{ ...fix, person: 'alex', at: s.now(), expires: s.now() + 120, once: false }])
  assert.ok(!JSON.stringify(result).includes(grant.token))
  assert.equal((await s.post('session', b)).value.pins, undefined)
  assert.equal((await s.nativeTrip(auth, 200)).pins, undefined)
  s.advance(120)
  assert.deepEqual((await ios(list)).pins, [])
  assert.equal((await ios(list)).sharingUntil, undefined)
  assert.equal((await web(a, list)).sharingUntil, grant.until)
  await web(a, { ...update, at: s.now() })
  await web(a, { action: 'stop', token: grant.token })
  assert.equal((await web(a, list)).sharingUntil, undefined)
  await web(a, { ...update, at: s.now() }, 409)
  assert.deepEqual((await ios(list)).pins, [])
  const native = await ios({ action: 'start', as: 'evan' })
  await ios({ ...update, token: native.token, at: s.now() })
  assert.equal((await web(a, list)).pins[0].person, 'evan')
  s.db.signOut(phone.token)
  await ios(list, 401)
  assert.deepEqual((await web(b, list)).pins, [])
  const second = await web(a, { action: 'start', as: 'alex' })
  const replacement = s.db.signIn({ email: roster.alex, email_verified: true, sub: 'alex-user' }, s.now())
  const next = (input, status = 200) => s.nativeTrip({ authorization: `Bearer ${replacement.token}` }, status, input, 'locations')
  const mobile = await next({ action: 'start', as: 'alex' })
  await web(a, { ...update, token: second.token, at: s.now() }, 409)
  await web(a, { action: 'stop', token: second.token }, 409)
  await next({ ...update, token: mobile.token, at: s.now() })
  await web(a, { action: 'clear', as: 'alex' })
  await next({ ...update, token: mobile.token, at: s.now() }, 409)
  const renewed = await web(a, { action: 'start', as: 'alex' })
  s.advance(3590)
  await web(a, { ...update, token: renewed.token, at: s.now() })
  assert.equal((await web(b, list)).pins[0].expires, renewed.until)
  s.advance(10)
  await web(a, { ...update, token: renewed.token, at: s.now() }, 409)
  const third = await web(a, { action: 'start', as: 'alex' })
  await web(a, { ...update, token: third.token, at: s.now() })
  s.db.disable('alex')
  assert.deepEqual((await web(b, list)).pins, [])
})

test('a check request survives reconnect, prompts everyone once and accepts text without a pin', async t => {
  const s = await setup(t)
  const a = await s.login('alex'), b = await s.login('barry')
  const phone = s.db.signIn({ email: roster.evan, email_verified: true, sub: 'evan-user' }, s.now())
  const ios = (input, status = 200) => s.nativeTrip({ authorization: `Bearer ${phone.token}` }, status, input, 'locations')
  const { checkRequest: { id, answers }, pins } = await ios({ action: 'request' })
  assert.deepEqual([answers, pins], [[], []])
  await s.post('locations', b, { action: 'request' }, 409)
  await s.post('locations', b, { action: 'close', id }, 403)
  assert.equal((await s.post('session', b)).value.checkRequest.id, id)
  await s.post('locations', b, { action: 'answer', as: 'alex', id, message: 'Wrong profile' }, 409)
  assert.match((await s.post('chat', b, { before: 0 })).value.messages[0].text, /check in/)
  await s.post('check-in', b, { message: 'At the pier', hours: 1 })
  const once = { action: 'once', id, as: 'alex', lat: 22.123, lon: -159.431, accuracy: 200, at: s.now() }
  await s.post('locations', a, { ...once, id: 'expired' }, 409)
  await s.post('locations', a, once)
  await s.post('locations', a, once, 409)
  const reply = await ios({ action: 'answer', id, message: 'I’m okay' })
  assert.equal(reply.pins.length, 1)
  assert.equal(reply.pins[0].once, true)
  assert.deepEqual(reply.checkRequest.answers.map(r => r.person).sort(), ['alex', 'barry', 'evan'])
  await s.restart()
  const online = await ios({ action: 'list' })
  assert.equal(online.pins.length, 0)
  assert.equal(online.checkRequest.answers.length, 3)
  assert.equal(online.checkins.length, 2)
  s.advance(14400)
  assert.equal((await ios({ action: 'list' })).checkRequest, undefined)
  await ios({ action: 'answer', id, message: 'Late' }, 409)
})

test('trip chat binds messages, reactions and read position to the signed-in person', async t => {
  const s = await setup(t)
  const a = await s.login('alex'), b = await s.login('barry'), c = await s.login('evan')
  const room = { before: 0 }
  const say = { text: 'Meet at the pier?', parent: 0, nonce: 'example-000000001' }
  const post = async (cookie, input, status) => (await s.post('chat', cookie, input, status)).value
  await post('', room, 401)
  await s.post('chat', b, say, 403, { origin: 'https://example.com' })
  for (const bad of [{ ...say, person: 'barry' }, { ...say, text: '\t' }, { ...say, text: 'x'.repeat(2001) },
    { ...say, nonce: 'short' }, { ...say, parent: -1 }, { seen: -1 }, { before: 1.2 }, { ...room, person: 'evan' }]) {
    await post(a, bad, 400)
  }
  await post(a, { ...say, parent: 101 }, 409)
  const { id } = await post(a, say)
  assert.deepEqual(await post(a, say), { id })
  await post(a, { ...say, text: 'Changed' }, 409)
  assert.equal((await post(a, room)).unread, 0)
  const session = (await s.post('session', b)).value
  assert.equal(session.unread, 1)
  assert.ok(!JSON.stringify(session).includes(say.text))
  assert.equal((await post(b, { seen: id + 50 })).unread, 1)
  assert.equal((await post(b, { seen: id })).unread, 0)
  assert.equal((await post(c, room)).unread, 1)
  const vote = { id, reaction: '👍', active: true }
  await post(a, { ...vote, reaction: 'unknown' }, 400)
  await post(a, { ...vote, person: 'evan' }, 400)
  await post(a, vote)
  await post(b, vote)
  await post(b, vote)
  assert.equal((await post(c, room)).messages[0].reactions.length, 2)
  await post(a, { ...vote, active: false })
  const reply = await post(b, { ...say, text: 'Yes!', parent: id })
  const result = await post(c, room)
  assert.equal(result.messages.length, 2)
  assert.equal(result.messages[0].person, 'alex')
  assert.deepEqual(result.messages[0].reactions, [{ message: id, symbol: '👍', person: 'barry' }])
  assert.equal(result.messages[1].originalText, say.text)
  assert.equal(result.messages[1].originalAuthor, 'alex')
  assert.equal(result.messages[1].person, 'barry')
  assert.equal(result.messages[1].nonce, undefined)
  assert.equal(result.latest, reply.id)
  await post(b, { remove: id }, 403)
  await s.restart()
  await post(a, room, 401)
  const active = await s.login('alex')
  assert.equal((await post(await s.login('barry'), room)).unread, 0)
  assert.equal((await post(active, room)).unread, 1)
  await post(active, { remove: id })
  const erased = await post(active, room)
  assert.equal(erased.messages[0].text, '')
  assert.deepEqual(erased.messages[0].reactions, [])
  assert.equal(erased.messages[1].originalText, '')
  assert.ok(!JSON.stringify(erased).includes(say.text))
  await post(active, vote, 409)
  await post(active, { ...say, nonce: 'another-example-1', parent: id }, 409)
  s.db.disable('alex')
  await post(active, room, 401)
  await post(active, say, 401)
})

test('chat history uses stable pages and read markers only advance', async t => {
  const s = await setup(t)
  const a = await s.login('natalie'), b = await s.login('evan')
  const send = i => s.post('chat', a, { text: `Message ${i}`, parent: 0, nonce: `history-page-test-${i}` })
  for (let i = 1; i <= 43; i++) await send(i)
  const latest = (await s.post('chat', b, { before: 0 })).value
  assert.equal(latest.older, true)
  assert.equal(latest.messages.length, 40)
  assert.equal(latest.unread, 43)
  await send(44)
  const first = (await s.post('chat', b, { before: latest.messages[0].id })).value
  assert.equal(first.older, false)
  assert.deepEqual(first.messages.map(m => m.id), [1, 2, 3])
  await s.post('chat', b, { seen: latest.latest })
  assert.equal((await s.post('chat', b, { seen: 2 })).value.unread, 1)
  await s.post('logout', b)
  await s.post('chat', b, { before: 0 }, 401)
})

test('download requires a matching registration, approved private file and active membership', async t => {
  const s = await setup(t)
  const bytes = Buffer.from('%PDF-1.4\nsample ticket')
  const path = join(s.dir, 'passes.pdf')
  writeFileSync(path, bytes, { mode: 0o600 })
  const passBook = { planId: 1, confirmation: 'TICKET', day: trip.end,
    sha256: createHash('sha256').update(bytes).digest('hex') }
  const dayZones = { [trip.end]: { label: 'Home', zone: 'America/Chicago' } }
  s.write('trip.json', { trip: { ...trip, dayZones }, rosterDigest, passBook })
  await s.restart()
  await s.post('passes', '', { id: 1 }, 401)
  const member = await s.login('evan')
  await s.post('passes', member, { id: 1 }, 404)
  const reservation = { ...initial, id: 1, version: 1, day: trip.end, kind: 'Reservation', confirmation: 'TICKET' }
  const result = (await s.post('save', member, reservation)).value
  assert.equal(result.passPlanId, 1)
  assert.ok(!JSON.stringify(result).includes(passBook.sha256))
  await s.post('passes', member, { id: 1, file: 'other' }, 400)
  await s.post('passes', member, { id: 2 }, 404)
  assert.deepEqual(await s.post('passes', member, { id: 1 }), bytes)
  const phone = s.db.signIn({ email: roster.evan, email_verified: true, sub: 'evan-user' }, s.now())
  const auth = { authorization: `Bearer ${phone.token}` }
  await s.nativeTrip({ cookie: member }, 401)
  await s.nativeTrip({ ...auth, origin }, 403)
  await s.nativeTrip(auth, 400, { person: 'alex' })
  const view = await s.nativeTrip(auth, 200)
  assert.equal(view.account, phone.account)
  assert.equal(view.expires, phone.expires)
  assert.equal(view.syncedAt, s.now())
  assert.deepEqual(view.dayZones, dayZones)
  assert.deepEqual(view.plans, result.plans)
  assert.equal(view.passes.id, reservation.id)
  assert.deepEqual(Buffer.from(view.passes.pdf, 'base64'), bytes)
  for (const key of ['members', 'guide', 'terrain', 'chat', 'messages', 'rosterDigest', 'token']) {
    assert.ok(!Object.hasOwn(view, key))
  }
  chmodSync(path, 0o644)
  await s.post('passes', member, { id: 1 }, 404)
  chmodSync(path, 0o600)
  writeFileSync(path, '%PDF-1.4\nunapproved')
  await s.post('passes', member, { id: 1 }, 404)
  await s.nativeTrip(auth, 503)
  await s.restart()
  await s.nativeTrip(auth, 503)
  writeFileSync(path, bytes)
  await s.restart()
  const active = await s.login('evan')
  assert.equal((await s.nativeTrip(auth, 200)).passes.id, 1)
  const updated = await s.post('save', active, { ...reservation, version: 2, day: trip.start })
  assert.equal(updated.value.passPlanId, undefined)
  assert.equal((await s.nativeTrip(auth, 200)).passes, undefined)
  await s.post('passes', active, { id: 1 }, 404)
  s.db.disable('evan')
  await s.nativeTrip(auth, 401)
  await s.post('passes', active, { id: 1 }, 401)
})

test('lightweight refresh notices replacement passes and flight changes on the same trip', async t => {
  const s = await setup(t)
  const phone = s.db.signIn({ email: roster.alex, email_verified: true, sub: 'alex-user' }, s.now())
  const auth = { authorization: `Bearer ${phone.token}` }
  const cookie = await s.login('alex')
  await s.post('save', cookie, { ...initial, id: 1, version: 1, day: trip.end, kind: 'Reservation', confirmation: 'TICKET' })
  const { tripID } = await s.nativeTrip(auth, 200)
  async function replace(label, schedule = trip.flights) {
    const bytes = Buffer.from(`%PDF-1.4\n${label}`)
    const passBook = { planId: 1, day: trip.end, confirmation: 'TICKET',
      sha256: createHash('sha256').update(bytes).digest('hex') }
    writeFileSync(join(s.dir, 'passes.pdf'), bytes, { mode: 0o600 })
    s.write('trip.json', { rosterDigest, trip: { ...trip, flights: schedule }, passBook })
    await s.restart()
    const poll = await s.nativeTrip(auth, 200, { tripID }, 'plans')
    assert.equal(poll.passPlanId, 1)
    assert.equal(poll.passes, undefined)
    assert.equal(poll.flights, undefined)
    assert.ok(!JSON.stringify(poll).includes(passBook.sha256))
    const full = await s.nativeTrip(auth, 200)
    assert.equal(full.documentRevision, poll.documentRevision)
    assert.equal(full.passes.pdf, bytes.toString('base64'))
    assert.deepEqual(full.flights, schedule)
    return poll.documentRevision
  }
  const original = await replace('First')
  assert.equal(await replace('First'), original)
  const updated = await replace('New codes')
  assert.notEqual(updated, original)
  const flights = { ...trip.flights, confirmation: 'UPDATED' }
  assert.notEqual(await replace('New codes', flights), updated)
})

test('itinerary orders local plans around flights and follows overnight trips and connections', () => {
  const checkout = { id: 1, day: trip.end, kind: 'Plan', time: '10:00' }
  const later = { ...checkout, id: 2, time: '23:45' }
  const data = { trip, plans: [later, { ...checkout, id: 3, time: '' }, checkout,
    { ...checkout, id: 4, kind: 'Pending', time: '09:00' }] }
  const at = instant => nextEvent(data, Date.parse(instant))
  assert.deepEqual(dayEntries(data, trip.end, true).map(e => e.key), ['plan-4', 'plan-1', 'journey-0', 'plan-2', 'plan-3'])
  assert.equal(dayEntries(data, '2031-03-03', false)[0].key, 'journey-0')
  assert.deepEqual(dayEntries(data, '2031-03-03', true), [])
  assert.equal(at('2031-03-02T14:00Z').plan, checkout)
  assert.equal(at('2031-03-02T15:01Z').zone, 'America/New_York')
  assert.equal(at('2031-03-03T05:00Z').airborne, true)
  assert.equal(at('2031-03-03T05:00Z').zone, 'America/Chicago')
  assert.equal(at('2031-03-03T07:01Z'), undefined)
})

test('travel days use the local city for deadlines, day selection and overnight arrival order', () => {
  const home = { label: 'Home', zone: 'America/Chicago' }
  const island = { label: 'Island', zone: 'Pacific/Honolulu' }
  const leg = { from: 'BBB', to: 'AAA', departs: '2031-03-02T21:00:00-10:00', arrives: '2031-03-03T11:15:00-06:00' }
  const visit = { ...trip, zone: island.zone, region: island.label, airports: { AAA: home, BBB: island },
    dayZones: { '2031-03-01': home, '2031-03-03': home }, flights: { journeys: [
      { legs: [{ from: 'AAA', to: 'BBB', departs: '2031-03-02T06:00:00-06:00', arrives: '2031-03-02T13:00:00-10:00' }] },
      { legs: [leg] },
    ] } }
  const parking = { id: 1, day: '2031-03-01', kind: 'Reservation', time: '21:00' }
  const checkout = { id: 2, day: '2031-03-02', kind: 'Plan', time: '17:00' }
  const exit = { id: 3, day: '2031-03-03', kind: 'Plan', time: '12:35' }
  const data = { trip: visit, plans: [exit, checkout, parking] }
  const at = instant => nextEvent(data, Date.parse(instant))
  const day = instant => tripDay({ trip: visit, now: Date.parse(instant) / 1000 })
  assert.equal(planClock(visit, exit.day), home)
  assert.deepEqual(planClock(visit, checkout.day), island)
  assert.equal(day('2031-03-02T06:05Z'), checkout.day)
  assert.equal(day('2031-03-03T06:05Z'), checkout.day)
  assert.equal(day('2031-03-03T17:16Z'), exit.day)
  assert.equal(at('2031-03-02T03:00:59Z').plan, parking)
  assert.equal(at('2031-03-02T03:01Z').key, 'journey-0')
  assert.equal(at('2031-03-03T02:50Z').plan, checkout)
  assert.equal(at('2031-03-03T17:14Z').airborne, true)
  assert.equal(at('2031-03-03T17:16Z').plan, exit)
  assert.equal(at('2031-03-03T18:36Z'), undefined)
  assert.deepEqual(dayEntries(data, exit.day, false).map(e => e.key), ['journey-1', 'plan-3'])
  assert.deepEqual(dayEntries(data, exit.day, true).map(e => e.key), ['plan-3'])
  assert.deepEqual(scheduleEntries(data, checkout.day).map(e => e.plan || (e.arrival ? e.leg.to : e.leg.from)),
    ['AAA', 'BBB', checkout, 'BBB'])
  assert.deepEqual(scheduleEntries(data, exit.day).map(e => e.plan || e.leg), [leg, exit])
  assert.equal(scheduleEntries(data, exit.day)[0].arrival, true)
})

test('schedule orders connections by instant, includes untimed entries last and leaves undated bookings out', () => {
  const day = '2031-03-02'
  const legs = [
    { departs: `${day}T09:30:00-05:00`, arrives: `${day}T11:00:00-06:00` },
    { departs: `${day}T11:45:00-06:00`, arrives: `${day}T12:10:00-08:00` },
  ]
  const plans = [{ id: 1, day, time: '' }, { id: 2, day: '', kind: 'Reservation' }, { id: 3, day, time: '10:00' }]
  const data = { trip: { zone: 'Pacific/Honolulu', flights: { journeys: [{ legs }] } }, plans }
  const rows = scheduleEntries(data, day)
  assert.deepEqual(rows.map(e => e.plan?.id || [legs.indexOf(e.leg), e.arrival]),
    [[0, false], [0, true], [1, false], 3, [1, true], 1])
  assert.deepEqual(scheduleEntries(data, '2031-03-01'), [])
  assert.deepEqual(plans.map(p => p.id), [1, 2, 3])
})

test('an overnight connection follows the airport date and jumps to the correct flight', () => {
  const legs = [
    { from: 'AAA', to: 'BBB', departs: '2031-03-02T16:30:00-10:00', arrives: '2031-03-03T01:10:00-06:00' },
    { from: 'BBB', to: 'CCC', departs: '2031-03-03T02:45:00-06:00', arrives: '2031-03-03T05:00:00-05:00' },
  ]
  const visit = { zone: 'Pacific/Honolulu', airports: {
    AAA: { zone: 'Pacific/Honolulu' }, BBB: { zone: 'America/Chicago' }, CCC: { zone: 'America/New_York' },
  }, flights: { journeys: [{ legs }] } }
  const data = { trip: visit, plans: [] }
  for (const [time, index, airborne] of [['06:30', 0, true], ['07:10', 1, false], ['07:35', 1, false], ['09:00', 1, true]]) {
    const now = Date.parse(`2031-03-03T${time}Z`)
    const event = nextEvent(data, now)
    assert.equal(event.day, '2031-03-03')
    assert.equal(event.airborne, airborne)
    assert.equal(event.legIndex, index)
    assert.equal(event.leg, legs[index])
    assert.ok(dayEntries(data, event.day, false).some(row => row.key === event.key))
    if (!airborne) assert.equal(tripDay({ trip: visit, now: now / 1000 }), event.day)
  }
  assert.equal(nextEvent(data, Date.parse('2031-03-03T10:00Z')), undefined)
})

test('check-ins belong to the signed-in member; expiry, clearing and revocation are enforced', async t => {
  const s = await setup(t)
  const a = await s.login('alex'), b = await s.login('barry')
  const input = { message: 'Meeting at noon', hours: 1 }
  await s.post('check-in', a, { ...input, person: 'barry' }, 400)
  await s.post('check-in', a, input, 403, { origin: 'null' })
  await s.post('check-in', a, input)
  const updates = async () => (await s.post('session', b)).value.members.filter(m => m.checkIn)
  assert.equal((await updates())[0].person, 'alex')
  await s.post('check-in', a, { ...input, message: '' })
  assert.deepEqual(await updates(), [])
  await s.post('check-in', a, input)
  s.advance(3600)
  assert.deepEqual(await updates(), [])
  await s.post('conditions', '', {}, 401)
  s.duringWeather(() => s.db.disable('alex'))
  await s.post('conditions', a, {}, 401)
  await s.post('session', a, {}, 401)
  await s.finish(await s.begin('alex'), false)
})

test('relief is a separate member-only read, including after revocation', async t => {
  const s = await setup(t)
  const terrain = { w: 1, h: 2, data: 'test-grid', streets: 'M1,1 2,2' }
  const guide = { map: { relief: true, areas: [] } }
  s.write('trip.json', { trip: { ...trip, guide }, rosterDigest, terrain })
  await s.restart()
  await s.post('terrain', '', {}, 401)
  const cookie = await s.login('evan')
  const { value } = await s.post('session', cookie)
  assert.deepEqual(value.trip.guide, guide)
  assert.ok(!JSON.stringify(value).includes('test-grid'))
  await s.post('terrain', cookie, { path: 'extra' }, 400)
  assert.deepEqual((await s.post('terrain', cookie)).value, terrain)
  s.db.disable('evan')
  await s.post('terrain', cookie, {}, 401)
})

test('Kauaʻi lighting follows the current instant; district forecasts honor local nights and gaps', () => {
  const at = hhmm => Date.parse(`2026-12-21T${hhmm}:00-10:00`)
  assert.equal(islandLight(at('06:00')), 'Night')
  assert.equal(islandLight(at('07:00')), 'Dawn')
  assert.equal(islandLight(at('12:00')), 'Day')
  assert.equal(islandLight(at('18:00')), 'Dusk')
  assert.equal(islandLight(at('22:00')), 'Night')
  const detailedForecast = 'Mostly cloudy. Highs 80 to 89 near the shore to around 69 above 3000 feet. Chance of rain near 100 percent.'
  const forecast = { issued: '2026-12-21T03:30:00-10:00', periods: [
    { name: 'Today', detailedForecast }, { name: 'Tonight', detailedForecast: 'Mostly clear. Lows around 61.' },
  ] }
  assert.equal(districtPeriod(forecast, at('04:30')), undefined)
  const day = districtPeriod(forecast, at('08:00'))
  assert.equal(day.detailedForecast, detailedForecast)
  assert.equal(day.temperature, 'High 80–89°F near the shore')
  assert.ok(day.wet && day.clouds && day.rain === 'near 100%')
  assert.equal(districtPeriod(forecast, at('18:30')).temperature, 'Low ~61°F')
  assert.equal(districtPeriod(forecast, at('21:30')), undefined)
  assert.equal(districtPeriod(forecast, at('02:00')), undefined)
  const evening = { ...forecast, issued: '2026-12-21T17:00:00-10:00' }
  assert.equal(districtPeriod(evening, at('23:00') + 7200000).name, 'Tonight')
  assert.equal(districtPeriod(evening, at('23:00') + 28800000), undefined)
  assert.ok(forecastSummary('Overcast.').clouds)
  assert.equal(forecastSummary('Partly cloudy. Chance of rain 0 percent.').wet, false)
  assert.equal(forecastSummary('Sunny. No showers.').wet, false)
  assert.ok(forecastSummary('Occasional showers.').wet)
})

test('early NWS updates leave the next outlook readable without painting it as current weather', () => {
  const at = hhmm => Date.parse(`2026-12-21T${hhmm}:00-10:00`)
  const report = { issued: '2026-12-21T14:59:00-10:00', periods: [
    { name: 'Tonight', detailedForecast: 'Partly cloudy. Lows 58 to 70. Chance of rain 20 percent.' },
    { name: 'Tuesday', detailedForecast: 'Mostly sunny. Highs around 80.' },
  ] }
  const next = { next: true }
  assert.equal(districtPeriod(report, at('15:10')), undefined)
  assert.equal(districtPeriod(report, at('15:10'), next).rain, '20%')
  assert.equal(districtPeriod(report, at('18:00')).name, 'Tonight')
  assert.equal(districtPeriod(report, at('23:59'), next).name, 'Tuesday')
  assert.equal(districtPeriod(report, at('14:58'), next), undefined)
  assert.equal(districtPeriod(report, at('14:59') + 18 * 3600000, next), undefined)
  const morning = { issued: '2026-12-21T03:30:00-10:00', periods: [
    { name: 'Today', detailedForecast: 'Showers.' }, ...report.periods,
  ] }
  assert.equal(districtPeriod(morning, at('04:00')), undefined)
  assert.equal(districtPeriod(morning, at('04:00'), next).name, 'Today')
})

test('volumetric clouds rotate with the island and relight without changing their silhouette', () => {
  const sun = { east: 1, south: .5 }
  const cloud = cloudVolume(29, sun, false)
  const render = (yaw, tilt, light = 'Day', bank = cloud) => {
    const pixels = new Uint8ClampedArray(104 * 104 * 4)
    cloudImage(bank, camera(yaw, tilt, 1, 248, 244), light, pixels)
    return pixels
  }
  const alpha = image => image.filter((_, i) => i % 4 === 3)
  const day = render(0, 54), night = render(0, 54, 'Night')
  assert.ok(alpha(day).includes(0) && alpha(day).some(a => a > 200))
  assert.notDeepEqual(day, night)
  assert.deepEqual(alpha(day), alpha(night))
  assert.notDeepEqual(alpha(day), alpha(render(90, 54)))
  assert.notDeepEqual(alpha(day), alpha(render(0, 0)))
  assert.deepEqual(day, render(0, 54, 'Day', cloudVolume(29, sun, false)))
})

test('observed skies expire independently, preserve reported clouds and never infer rain from an hourly total', async () => {
  const now = Date.parse('2026-12-21T09:00:00-10:00')
  const at = new Date(now - 60_000).toISOString()
  const report = await conditionsReader(async path => {
    if (!path.startsWith('stations/')) throw Error()
    const id = path.split('/')[1]
    const base = { station: `https://api.weather.gov/stations/${id}`, timestamp: at,
      temperature: { value: 25.56, unitCode: 'wmoUnit:degC', qualityControl: 'S' } }
    const data = {
      PHLI: { temperature: { ...base.temperature, qualityControl: 'Z' }, textDescription: 'Mostly Cloudy',
        precipitationLastHour: { value: 2 }, cloudLayers: [{ amount: 'FEW' }, { amount: 'BKN' }] },
      PHBK: { textDescription: 'Light Rain', cloudLayers: [{ amount: 'OVC' }] },
      '044HI': { timestamp: new Date(now - 90 * 60_000).toISOString() },
      HLIH1: { textDescription: '' },
    }
    return { properties: { ...base, ...data[id] } }
  }, () => now)()
  const { PHLI, PHBK, HLIH1 } = report.skyReports
  assert.equal(report.skyReports['044HI'], undefined)
  assert.equal(PHLI.cover, 'BKN')
  assert.equal(PHLI.fahrenheit, undefined)
  assert.deepEqual(observedSky(PHLI, now).sky, { clouds: true, wet: false, breaks: false })
  assert.equal(observedSky(HLIH1, now).sky, undefined)
  assert.equal(observedSky(HLIH1, now).degrees, '78°F')
  assert.equal(observedSky(PHBK, now).sky.wet, true)
  assert.equal(observedSky(PHBK, now + 89 * 60_000), undefined)
  assert.equal(observedSky(PHBK, now - 120_000), undefined)
})

test('only the four fixed NWS stations can contribute, with independent unit and time checks', async () => {
  const now = Date.parse('2026-12-21T09:00:00-10:00')
  const paths = []
  const { skyReports } = await conditionsReader(async path => {
    if (!path.startsWith('stations/')) throw Error()
    paths.push(path)
    const id = path.split('/')[1]
    return { properties: {
      station: `https://api.weather.gov/stations/${id === 'PHLI' ? 'PHBK' : id}`,
      timestamp: new Date(now + (id === '044HI' ? 1000 : 0)).toISOString(),
      temperature: { value: 21, unitCode: 'wmoUnit:degF', qualityControl: 'V' },
      cloudLayers: id === 'HLIH1' ? [] : [{ amount: 'OVC' }],
    } }
  }, () => now)()
  assert.deepEqual(paths.sort(), ['044HI', 'HLIH1', 'PHBK', 'PHLI'].map(id => `stations/${id}/observations/latest`))
  assert.deepEqual(Object.keys(skyReports), ['PHBK'])
  assert.equal(skyReports.PHBK.fahrenheit, undefined)
  assert.equal(observedSky(skyReports.PHBK, now).text, 'Overcast')
})

test('NWS districts expire independently and the North summary stays compatible', async () => {
  const now = Date.parse('2026-12-21T09:00:00-10:00')
  const read = conditionsReader(async path => {
    if (!path.startsWith('zones/')) throw Error('offline')
    const zone = path.split('/')[2]
    if (zone === 'HIZ030') throw Error('East offline')
    const updated = new Date(now - (zone === 'HIZ031' ? 19 : 3) * 3600000).toISOString()
    return { properties: { updated, zone: `https://api.weather.gov/zones/forecast/${zone}`,
      periods: Array.from({ length: 16 }, () => ({ name: 'Today', detailedForecast: 'Mostly cloudy.' })) } }
  }, () => now)
  const { districts, weather } = await read()
  assert.deepEqual(Object.keys(districts).sort(), ['HIZ003', 'HIZ004', 'HIZ029'])
  assert.equal(districts.HIZ004.periods.length, 14)
  assert.deepEqual(weather.periods, districts.HIZ029.periods.slice(0, 2))
})

test('wave charts preserve zeroes, missing water, travel bearings and full precision pin values', async () => {
  const at = '2031-01-01T08:00:00Z'
  const read = conditionsReader(async path => {
    if (!path.startsWith('swan?')) throw Error('offline')
    return { table: {
      columnNames: 'time,depth,latitude,longitude,shgt,pper,pdir'.split(','),
      columnUnits: 'UTC,m,degrees_north,degrees_east,meters,second,degrees'.split(','),
      rows: [[at, 0, 22.345, -159.95, 0, 8, 0], [at, 0, 22, -159.5, 1.234, 12.34, 90.1],
        [at, 0, 22, -159.505, null, 9, 0], [at, 0, 21.74, -159.205, 3, 12.5, 180],
        [at, 0, 22.001, -159.505, 1, 12, 0], [at, 0, 22, -159.51, 2, 0, 180]],
    } }
  }, () => Date.parse(at), new Set(['4400:-31900']))
  const { swell } = await read()
  assert.equal(swell.cells['4400:-31900'].metres, 1.234)
  const field = waveField(swell.seaV1)
  assert.equal(field.samples.filter(Boolean).length, 3)
  assert.equal(field.sample(-51.1, 11.82).feet, 0)
  assert.equal(field.sample(-60, 11.82), undefined)
  const point = field.sample(.38 * 730, .36 * 788)
  assert.equal(point.feet, 1.23 / .3048)
  assert.deepEqual([point.seconds, point.from, point.dx], [12.3, 90, -1])
  assert.equal(field.sample(point.x - 3.65, point.y), undefined)
  assert.equal(field.samples.at(-1).dy, -1)
  assert.equal(waveField(swell.seaV1.slice(1)), undefined)
  assert.equal(waveField('!'.repeat(swell.seaV1.length)), undefined)
  assert.equal(waveField('A'.repeat(swell.seaV1.length)), undefined)
  assert.equal(waveField('////' + swell.seaV1.slice(4)), undefined)
})

test('hunt respects habitat, settled zoom and occupied screen space', () => {
  const sea = { elevation: () => 0 }
  const place = (zoom, blocked = []) => wildlifePlacement({ ...camera(0, 0, zoom, 221, 96), frame: mapFrame },
    sea, 560, 465, blocked, false)
  assert.equal(place(2), undefined)
  assert.equal(place(18).animal.id, 'kohola')
  assert.equal(place(18, [{ left: 240, right: 320, top: 190, bottom: 270 }]), undefined)
})

test('every story has three choices and the untimed surf puzzle scores only valid moves', () => {
  assert.deepEqual(storyDecks.map(d => d.cards.length), [4, 4, 4, 4])
  for (const [question, choices, hint, reading, source] of storyDecks.flatMap(d => d.cards)) {
    assert.equal(new Set(choices).size, 3)
    assert.ok(question && hint && reading && source)
  }
  const course = surfCourse(() => .3)
  assert.equal(course.length, 10)
  assert.equal(course.reduce((n, s) => n + s.points, 0), 16)
  const { ride, step, advance } = surfRide(course, true)
  advance(3, true)
  step(2)
  assert.deepEqual(ride.hits, [])
  step(0)
  step(0)
  step(1)
  step(1)
  assert.deepEqual(ride.hits, [true, false, true])
  assert.equal(ride.total, 4)
  assert.equal(bestLine(course.slice(0, 3)), 4)
  assert.ok(bestLine(course) < 16)
  const arcade = surfRide(course, false)
  for (let n = 0; n < 1100; n++) arcade.advance(1 / 60, n % 70 < 40)
  assert.equal(arcade.ride.hits.length, 10)
  assert.ok(Math.abs(arcade.ride.time - 16) < .02)
})

test('outing ideas honor coast, buffers, local holiday, past, untimed, shuttle and flight days', () => {
  const day = '2026-12-29'
  const nearby = { areas: { 'ʻAnini': { ids: ['northpath'] }, Kekaha: { ids: ['book'] } },
    places: { northpath: { name: 'Walking path', kind: 'On land' }, book: { name: 'Book shop', kind: 'Food' } } }
  const data = { now: Date.parse('2026-12-28T10:00:00-10:00') / 1000,
    trip: { ...trip, guide: { nearby }, zone: 'Pacific/Honolulu' }, plans: [] }
  assert.equal(islandIdeas(data, day).area, 'ʻAnini')
  assert.equal(islandIdeas(data, day, 'Kekaha').ideas.length, 1)
  for (const skip of ['2027-01-01', '2026-12-27', '2031-03-02']) assert.deepEqual(islandIdeas(data, skip, 'Kekaha').ideas, [])
  data.plans = [{ id: 1, day, place: 'Kekaha', title: 'Breakfast', time: '09:00' },
    { id: 2, day, title: 'Picnic', time: '13:00' }]
  const ideas = islandIdeas(data, day)
  assert.equal(ideas.area, 'Kekaha')
  assert.deepEqual(ideas.ideas.map(i => [i.from, i.to]), [[630, 720]])
  data.plans[0].time = ''
  assert.deepEqual(islandIdeas(data, day).ideas, [])
  data.passPlanId = 2
  assert.match(islandIdeas(data, day).note, /Shuttle/)
})

test('SWAN serves only requested water cells from the requested hour, sharing one island query', async () => {
  let time = Date.parse('2031-01-01T08:40:00Z')
  const keys = waveCells({ map: { areas: [{ spots: [{ cell: '4400:-31800' }, {}, { cell: '4400:-31800' }] }] } })
  assert.equal(keys.size, 1)
  assert.equal(waveCells({}).size, 0)
  const queries = []
  const columnNames = ['time', 'depth', 'latitude', 'longitude', 'shgt', 'pper', 'pdir']
  const columnUnits = ['UTC', 'm', 'degrees_north', 'degrees_east', 'meters', 'second', 'degrees']
  let fail = false
  const read = conditionsReader(async path => {
    if (!path.startsWith('swan?')) throw Error('offline')
    queries.push(decodeURIComponent(path))
    if (fail) throw Error('model offline')
    const at = new Date(Math.floor(time / 3600_000) * 3600_000).toISOString().replace('.000Z', 'Z')
    return { table: { columnNames, columnUnits, rows: [
      [at, 0, 22.000001, -159.00001, 1.1, 13.2, 330],
      [at, 0, 22, -159.005, 2, 14, 45],
      [at, 0, 22.001, -159, 2, 14, 45],
      ['2030-12-31T23:00:00Z', 0, 22, -159, 9, 10, 270],
      [at, 1, 22, -159, 2, 11, 90],
      [at, 0, 22, -159, null, 11, 90],
      [at, 0, 22, -159, 3, 0, 90],
      [at, 0, 22, -159, 3, 12, 361],
    ] } }
  }, () => time, keys)
  const [first, concurrent] = await Promise.all([read(), read()])
  assert.equal(first, concurrent)
  assert.deepEqual(first.swell, { at: '2031-01-01T08:00:00Z',
    cells: { '4400:-31800': { metres: 1.1, seconds: 13.2, fromDegrees: 330 } } })
  assert.ok(queries[0].startsWith('swan?shgt[(2031-01-01T08:00:00Z)]'))
  assert.ok(!queries[0].includes('4400:-31800'))
  time = Date.parse('2031-01-01T08:59:58Z')
  assert.deepEqual((await read()).swell, first.swell)
  assert.equal(queries.length, 1)
  time += 2000
  fail = true
  assert.equal((await read()).swell, null)
  assert.equal(queries.length, 2)
  fail = false
  time += 60_000
  columnUnits[4] = 'feet'
  assert.equal((await read()).swell, null)
  columnUnits[4] = 'meters'
  time += 60_000
  assert.equal((await read()).swell.at, '2031-01-01T09:00:00Z')
  assert.equal(queries.length, 4)
})

test('surf symbols keep the model estimate and beach report separate; missing is distinct from zero', () => {
  const sample = { cells: { one: { metres: 1.01, seconds: 11.5, fromDegrees: 337 } } }
  const pin = { cell: 'one' }
  const wave = modelWave(sample, pin)
  assert.equal(wave.value, '3.5 ft')
  assert.equal(wave.direction, 'NNW')
  assert.equal(wave.seconds, 11.5)
  assert.equal(modelWave(sample, { cell: 'absent' }), undefined)
  sample.cells.one.metres = .08
  assert.equal(modelWave(sample, pin).value, '<½ ft')
  sample.cells.one.metres = 0
  assert.equal(modelWave(sample, pin).value, '0 ft')
  const at = '2030-12-31T12:00:00-10:00'
  const report = { observations: { tower: { feet: '15-25+', at, direction: 'NW', seconds: 14 } } }
  const now = Date.parse(at) + 86400_000
  const face = beachWave(report, 'tower', now - 1)
  assert.ok(face.when.startsWith('Yesterday'))
  assert.equal(face.value, '15–25+ ft')
  assert.equal(face.height, 25)
  assert.equal(face.fromDegrees, 315)
  assert.equal(beachWave(report, 'tower', now), undefined)
  assert.equal(beachWave(report, 'elsewhere', now - 1), undefined)
  assert.equal(beachWave(report, 'tower', Date.parse(at) - 1), undefined)
})

test('swell travels opposite the source bearing and follows the camera across north', () => {
  const target = { xy: [250, 180] }
  const train = (fromDegrees, seconds, height) => swellTrain({ target, wave: { fromDegrees, seconds, height } })
  for (const [from, x, y] of [[0, 0, 1], [90, -1, 0], [180, 0, -1], [270, 1, 0], [360, 0, 1]]) {
    const { dx, dy, seconds } = train(from, 12.7, 3)
    assert.ok(Math.hypot(dx - x, dy - y) < 1e-8)
    assert.equal(seconds, 12.7)
    const view = camera(90, 60, 2, ...target.xy)
    const [a, b] = view.project([250 + dx, 180 + dy])
    assert.ok(Math.hypot(a - (280 - y * 2), b - (233 + x)) < 1e-8)
  }
  assert.ok(train(335, 15, 3).spacing > train(335, 9, 3).spacing)
  assert.equal(train(5, 14, 12).strength, train(5, 14, 25).strength)
  assert.equal(train(0, 10, 0).strength, 0)
  assert.equal(swellTrain({ target }).strength, 0)
})

test('coastal distance respects borders, land, diagonals and scale', () => {
  const data = new Uint8Array(15)
  data[5] = 237
  const field = distanceField(data, 5, 3, 1)
  assert.equal(field[5], 0)
  assert.equal(field[0], field[6])
  assert.equal(field[10], field[6])
  assert.ok(field[1] > field[6] && field[1] < field[7])
  assert.ok(field[4] > field[9] && field[4] === field[14])
  assert.equal(distanceField(new Uint8Array([1, 0, 0]), 3, 1, 2)[2], field[6])
  assert.deepEqual([...distanceField(new Uint8Array(3), 3, 1, 2)], [255, 255, 255])
})

test('landscape framing preserves proportions, the whole island and the terrain buffer limit', () => {
  assert.equal(landscapeFrame(0, 0, 1), mapFrame)
  assert.deepEqual(reliefSize(mapFrame, 3), [1680, 1395])
  for (const [w, h] of [[1180, 820], [1376, 1032], [740, 732], [490, 430], [320, 350], [1920, 800]]) {
    for (const tilt of [0, 43, 54, 68]) {
      const view = camera(0, tilt, 1.24, 248, 244)
      const frame = landscapeFrame(w, h, view.pitch)
      assert.ok(Math.abs(frame.width / frame.height - w / h) < 1e-6)
      const x = (280 - frame.x) * w / frame.width
      const y = (233 - frame.y) * h / frame.height
      assert.ok(Math.abs(x - w / 2) < 1e-6 && Math.abs(y - (h / 2 - 18)) < 1e-6)
      // Radius of the approximate coast at the overview scale.
      assert.ok(frame.width > 460 && frame.height > 460 * view.pitch)
      for (const d of [1, 1.5, 2, 3]) {
        const [cols, rows] = reliefSize(frame, d)
        assert.ok(cols * rows <= 560 * 465 * d * d)
        assert.ok(Math.abs(cols / rows - w / h) < .01)
      }
    }
  }
})

test('tour starts over open water, banks out for long hops and preserves endpoints', () => {
  const target = { xy: [280, 120] }
  const facing = shoreView(target, 'North', { elevation: (x, y) => y >= 120 ? 1 : 0 })
  assert.ok(facing.center[1] < 120)
  const flat = shoreView(target, 'South')
  assert.ok(flat.center[1] > 120)
  const from = camera(facing.yaw, 51, 19, ...facing.center, 2)
  const to = camera(22, 51, 19, 306, 389, 2)
  for (const [t, dest] of [[0, from], [1, to]]) {
    const p = flightPath(from, to, t)
    assert.ok(Math.hypot(p.cx - dest.cx, p.cy - dest.cy, p.zoom - dest.zoom) < 1e-8)
  }
  assert.ok(flightPath(from, to, .5).zoom < 2)
  const nearby = camera(22, 51, 19, 285, 121, 2)
  assert.equal(flightPath(from, nearby, .5).zoom, 19)
})

test('map taps follow the displayed rotation, tilt and available beach layer', () => {
  const east = { xy: [390, 244] }, south = { xy: [248, 380] }, west = { xy: [100, 244] }
  const spots = [east, south, west]
  const view = camera(90, 46, .96, 248, 244)
  assert.equal(nearestSpot(view, spots, 280, 326), east)
  assert.equal(nearestSpot(view, spots, 155, 234), south)
  assert.equal(nearestSpot(view, spots, 280, 145), west)
  assert.equal(nearestSpot(view, [west, south], 280, 326), south)
  const local = camera(-125, 28, 7, 240, 366, 2)
  assert.equal(nearestSpot(local, spots, ...local.project(south.xy)), south)
})

test('pinching and panning keep the chosen land or sea pixel under the fingers', () => {
  for (const angle of [0, 36, 181, -90]) {
    const view = camera(angle, 46, .96, 248, 244)
    for (const z of [0, 135]) {
      const location = [260, 180]
      const start = view.project(location, z)
      const end = [start[0] + 40, start[1] - 12]
      const free = zoomAt(view, start, end, 2, .96)
      const after = camera(angle, view.tilt, free.zoom, free.cx, free.cy, free.exaggeration)
      const [x, y] = after.project(location, z)
      assert.ok(Math.hypot(x - end[0], y - end[1]) < 1e-6)
      assert.equal(free.zoom, 1.92)
      if (!z) {
        const beach = { elevation: (x, y) => Math.abs(y - 180) < .01 ? 1 : 149 }
        const coastal = zoomAt(view, start, end, 2, .96, beach)
        assert.equal(coastal.cx, free.cx)
        assert.equal(coastal.cy, free.cy)
        assert.ok(coastal.exaggeration < free.exaggeration)
      }
      const back = zoomAt(after, end, start, .1, .96)
      assert.deepEqual([back.cx, back.cy, back.zoom], [248, 244, .96])
      assert.equal(zoomAt(after, end, end, 999, .96).zoom, 24)
    }
  }
})

test('pinching toward a tilted ridge eases relief while keeping its visible face in place', () => {
  const grid = { elevation: () => 112 }
  for (const yaw of [0, 61, -120]) {
    const coast = camera(yaw, 46, .96, 248, 244)
    const start = [278, 150], end = [256, 200]
    const target = coast.ground(...start, grid)
    const free = zoomAt(coast, start, end, 6, .96, grid)
    const view = camera(yaw, 46, free.zoom, free.cx, free.cy, free.exaggeration)
    assert.equal(view.exaggeration, 2)
    const [u, v] = view.ground(...end, grid)
    assert.ok(Math.hypot(u - target[0], v - target[1]) < 1)
    const pan = zoomAt(view, end, start, 1, .96, grid)
    assert.equal(pan.exaggeration, view.exaggeration)
    const reset = zoomAt(view, end, start, .01, .96, grid)
    assert.deepEqual(reset, { cx: 248, cy: 244, zoom: .96, exaggeration: 6 })
  }
})

test('a tap on a raised ridge finds the visible ground at the current tilt', () => {
  const view = camera(-50, 57, .96, 248, 244)
  const peak = [213, 215]
  const pixel = view.project(peak, 220)
  const [x, y] = view.ground(...pixel, { elevation: () => 220 })
  assert.ok(Math.hypot(x - peak[0], y - peak[1]) < 2)
  const flat = view.ground(...pixel)
  assert.ok(Math.hypot(flat[0] - peak[0], flat[1] - peak[1]) > 60)
  assert.deepEqual(view.project(flat).map(Math.round), pixel.map(Math.round))
})

test('zoom keeps the selected region in frame; north-up preserves local tilt and zoom', () => {
  const island = camera(330, 46, .96, 248, 244)
  const coast = camera(330, 28, 11, 386, 315, 2)
  const north = camera(0, 28, 11, 386, 315, 2)
  for (let n = 0; n <= 10; n++) {
    const t = n / 10
    const view = between(island, coast, t)
    const [x, y] = view.project([386, 315])
    assert.ok(x >= 0 && x <= 560 && y >= 0 && y <= 465)
    assert.ok(Math.abs(view.zoom - between(coast, island, 1 - t).zoom) < 1e-9)
    const turn = between(coast, north, t)
    assert.ok(turn.yaw >= 330 && turn.yaw <= 360)
    assert.equal(turn.tilt, 28)
    assert.equal(turn.zoom, 11)
    assert.deepEqual(turn.project([386, 315]), [280, 233])
  }
})

test('manually zoomed labels avoid their pins and neighboring pins, including at the edges', () => {
  const group = [[267, 421], [206, 37], [74, 40], [491, 137], [295, 386]]
  for (const pins of [[], [[267, 422]], group, [...group, [63, 340], [309, 191], [258, 219],
    [214, 88], [399, 173], [308, 293], [136, 115]]]) {
    const assigned = localLabels(pins, 0)
    assert.equal(assigned.length, pins.length)
    if (pins.length) assert.ok(assigned[0])
    const labels = assigned.filter(Boolean)
    if (pins.length <= 5) assert.equal(labels.length, pins.length)
    else assert.ok(labels.length >= 7)
    for (const [i, [x, y]] of labels.entries()) {
      for (const [u, v] of pins) assert.ok(Math.abs(x - u) >= 71 || Math.abs(y - v) >= 51)
      for (const [u, v] of labels.slice(i + 1)) assert.ok(Math.abs(x - u) >= 118 || Math.abs(y - v) >= 78)
    }
  }
})

test('home marker stays clear of beach labels and points to off-screen home', () => {
  const labels = [[350, 41], [208, 41]]
  const pin = homePlacement([326, 145], [[317, 146], [334, 142]], labels)
  assert.equal(pin.direction, null)
  assert.ok(pin.v > 100 && pin.v < 145)
  const east = homePlacement([900, 233], [], labels)
  assert.equal(east.direction, 0)
  assert.ok(east.u < 490)
  assert.equal(homePlacement([-90, 233], [], labels).direction, 180)
  assert.ok(homePlacement([350, 41], [], labels).direction < 0)
})

test('NWS products preserve the night forecast headings, cache reads and fail closed on stale data', async () => {
  let time = Date.now(), reads = 0
  const issued = new Date(time).toISOString()
  const read = conditionsReader(async path => {
    reads++
    if (path.startsWith('tides?')) throw new Error('unavailable')
    if (path.includes('types')) return { '@graph': [{ id: '1'.repeat(36), issuanceTime: issued }] }
    if (path.startsWith('alerts')) throw new Error('unavailable')
    if (path.startsWith('zones')) return { properties: { updated: issued, periods: [{ name: 'Tonight', detailedForecast: 'Cloudy.' }] } }
    return { issuanceTime: issued, productCode: 'SRF', issuingOffice: 'PHFO',
      productText: `Kauai-\n...HIGH SURF ADVISORY...\n   Tonight   Monday\n   PM  AM  AM  PM\n` +
        ['North', 'West', 'South', 'East'].map(s => `${s} Facing  1-2 3-4 5-6 7-8`).join('\n') + '\n$$\nOther-\n' }
  }, () => time)
  const report = await read()
  assert.deepEqual(report.surf.times, ['PM', 'AM', 'AM', 'PM'])
  assert.equal(report.surf.rows[0][1], '1-2')
  assert.deepEqual(report.surf.notices, ['HIGH SURF ADVISORY'])
  assert.equal(report.weather.periods.length, 1)
  assert.equal(report.alerts, null)
  const firstPass = reads
  assert.equal(await read(), report)
  assert.equal(reads, firstPass)
  assert.deepEqual(report.tides, {})
  time += 24 * 3600_000
  assert.equal((await read()).surf, null)
  assert.equal((await read()).weather, null)
})

test('Hawaiʻi time selects the correct shore and half-day across midnight and the year boundary', () => {
  const table = { issued: '2030-12-31T15:30:00-10:00', days: ['Tonight', 'Wednesday'],
    times: ['PM', 'AM', 'AM', 'PM'], rows: [['North', '7-9', '10-15', '8-10', '6-8']] }
  const at = text => Date.parse(`${text}:00-10:00`)
  assert.equal(shoreForecast(table, 'North', at('2030-12-31T23:50')).value, '7–9 ft')
  assert.equal(shoreForecast(table, 'North', at('2031-01-01T00:15')).value, '10–15 ft')
  assert.equal(shoreForecast(table, 'South', at('2031-01-01T00:15')), undefined)
  assert.equal(shoreForecast(table, 'North', at('2031-01-01T12:00')), undefined)
  const morning = { ...table, issued: '2031-01-01T04:10:00-10:00', days: ['Today', 'Thursday'],
    times: ['AM', 'PM', 'AM', 'PM'] }
  assert.equal(shoreForecast(morning, 'North', at('2031-01-01T11:59')).value, '7–9 ft')
  assert.equal(shoreForecast(morning, 'North', at('2031-01-01T12:00')).value, '10–15 ft')
})

test('reports retain their own location and timestamp; missing and stale stations stay unavailable', async () => {
  let time = Date.parse('2031-01-01T00:10:00-10:00')
  let tideRequests = 0
  const ids = { OMR: 'a'.repeat(36), OSO: 'b'.repeat(36) }
  const editions = { OMR: '2030-12-31T15:15:00-10:00', OSO: '2031-01-01T00:05:00-10:00' }
  const read = conditionsReader(async path => {
    if (path.startsWith('alerts')) return { updated: new Date(time).toISOString(),
      features: [{ properties: { headline: 'East shore advisory' } }] }
    if (path.startsWith('tides?')) {
      tideRequests++
      const params = new URLSearchParams(path.split('?')[1])
      if (params.get('station') !== '1611683') throw new Error('missing')
      return { predictions: [{ t: '2031-01-01 11:00', v: '-0.32', type: 'L' },
        { t: '2031-01-01 14:20', v: 'missing', type: 'H' }] }
    }
    const code = path.split('/')[2]
    if (ids[code]) return { '@graph': [{ id: ids[code], issuanceTime: editions[code] }] }
    if (path === `products/${ids.OMR}`) return { issuingOffice: 'PHFO', productCode: 'OMR', issuanceTime: editions.OMR,
      productText: `KAUAI-\nLOCATION TIME SURF HEIGHT DIR PER\nHANALEI    1200 PM   6-8 NNW  12\n` +
        `KEE   1100 AM    15-25+ NW 16\nKEALIA\nPOIPU 0900 PM 1-3 S 7\n$$\nOAHU-\nANAHOLA 1100 AM 1-2 N 7` }
    if (path === `products/${ids.OSO}`) return { issuingOffice: 'PHFO', productCode: 'OSO', issuanceTime: editions.OSO,
      productText: `IN KNOTS\n0000HLIH1 Hanalei   Kauai 31Dec30 23:41 100 3 8\n` +
        `0000LLMH1 Lower Limahuli Kauai 01Jan31 00:01 360 7 MSG\n0000PHBK Other Kauai 31Dec30 19:00 90 9 13\n` +
        `0000POIH1 Poipu Kauai MSG MSG MSG MSG\n0000ANY1 Test Oahu 01Jan31 00:02 80 9 13` }
    throw new Error('unavailable')
  }, () => time)
  const [current, concurrent] = await Promise.all([read(), read()])
  assert.equal(current, concurrent)
  assert.equal(tideRequests, 5)
  assert.deepEqual(current.observations.HANALEI,
    { at: '2030-12-31T12:00:00-10:00', feet: '6-8', direction: 'NNW', seconds: 12 })
  assert.equal(current.observations.KEE.feet, '15-25+')
  assert.deepEqual(Object.keys(current.observations).sort(), ['HANALEI', 'KEE'])
  assert.deepEqual(Object.keys(current.wind).sort(), ['HLIH1', 'LLMH1'])
  assert.equal(current.wind.HLIH1.gust, 8)
  assert.equal(current.wind.LLMH1.gust, null)
  assert.deepEqual(current.alerts, ['East shore advisory'])
  assert.deepEqual(current.tides[1611683].events, [{ at: '2031-01-01T11:00:00Z', feet: -0.32, high: false }])
  assert.equal(current.surf, null)
  time += 12 * 3600_000
  const expired = await read()
  assert.deepEqual(expired.observations, {})
  assert.deepEqual(expired.wind, {})
  assert.deepEqual(expired.tides, {})
})
