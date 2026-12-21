import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { conditionsReader, waveCells } from './conditions.mjs'
import { initialize, openDirectory } from './directory.mjs'
import { identityService } from './service.mjs'
import { lastTravelDay, openTrip } from './trip.mjs'
import { shoreForecast } from '../site/guide.js'
import { between, camera, homePlacement, nearestSpot } from '../site/atlas.js'
import { beachWave, modelWave } from '../site/waves.js'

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
    const value = await response.json()
    if (status !== 200) assert.deepEqual(value, {})
    for (const secret of [...Object.values(roster), rosterDigest, web.client_secret, 'google_sub']) {
      assert.equal(JSON.stringify(value).includes(secret), false)
    }
    return { value, cookies: response.headers.getSetCookie() }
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
  return { db, begin, finish, post, dir, write, advance: seconds => { time += seconds * 1000 },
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

test('only the trip admin can edit; updates survive restarts, deletions and stale writes', async t => {
  const s = await setup(t)
  const owner = await s.login('barry')
  const { plans } = (await s.post('session', owner)).value
  const entry = { ...plans[0], title: 'Meeting', kind: 'Meetup', day: '2031-03-02', time: '09:15' }
  for (const name of ['alex', 'evan', 'natalie']) {
    const member = await s.login(name)
    await s.post('save', member, { ...entry, role: 'admin' }, 403)
    await s.post('delete', member, { id: entry.id, version: 1 }, 403)
    assert.equal((await s.post('session', member)).value.me, name)
  }
  for (const invalid of [{ time: '25:10' }, { day: '2031-03-04' }, { day: '' }, { title: '  ' },
    { kind: 'Other' }, { me: 'alex' }, { confirmation: 'extra' }]) {
    await s.post('save', owner, { ...entry, ...invalid }, 400)
  }
  await s.post('save', owner, entry)
  await s.post('save', owner, entry, 409)
  await s.post('delete', owner, { id: entry.id, version: 1 }, 409)
  await s.restart()
  await s.post('session', owner, {}, 401)
  const current = await s.login('barry')
  assert.deepEqual((await s.post('session', current)).value.plans, [{ ...entry, version: 2 }])
  await s.post('delete', current, { id: entry.id, version: 2 })
  await s.restart()
  const active = await s.login('barry')
  assert.deepEqual((await s.post('session', active)).value.plans, [])
  const added = await s.post('save', active, { ...initial, id: 0, version: 0, kind: 'Reservation', confirmation: 'sample' })
  assert.equal(added.value.plans.length, 1)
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
    if (path.startsWith('zones')) return { properties: { updated: issued, periods: [{ name: 'Tonight' }] } }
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
