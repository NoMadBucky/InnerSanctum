// Run with node --test Tests/FamilyMap.mjs. All positions, clocks and logins
// are fictional. The real location handler uses an in-memory database.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { familyLocations } from '../identity/locations.mjs'
import { familyFix, familyMap } from '../site/family-map.js'

const turn = () => new Promise(resolve => setImmediate(resolve))
const now = () => Math.floor(Date.now() / 1000)
const position = (timestamp = Date.now(), coords = {}) => ({
  timestamp, coords: { latitude: 22.123456, longitude: -159.432198, accuracy: 9, ...coords },
})

// Only the elements used by familyMap and its SVG chart.
class Element {
  children = []
  dataset = {}
  textContent = ''
  setAttribute() {}
  querySelectorAll() { return [] }
  get lastChild() { return this.children.at(-1) }
  before(node) {
    this.previousSibling = node
    node.remove = () => { this.previousSibling = null }
  }
  append(...nodes) {
    for (const node of nodes) if (node instanceof Element) {
      this.children.push(node)
      node.remove = () => this.children.splice(this.children.indexOf(node), 1)
    }
  }
  replaceChildren() { this.textContent = ''; this.children = [] }
  click() { if (!this.disabled && !this.hidden) this.onclick?.() }
}

async function setup(t, lifetime = 43200) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.parse('2031-03-03T12:00:00Z') })
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE checkin(person TEXT PRIMARY KEY, message TEXT, updated INTEGER, expires INTEGER)')
  const locations = familyLocations(db, { handle: (input, me, at, reply) => reply(200) }, now)
  const login = { me: 'sam', key: 'fixture', expires: now() + lifetime, valid: () => true }
  function handle(input, session = login) {
    let result
    locations.handle(input, session, (status, data) => {
      const value = structuredClone(data)
      result = { status, ok: status === 200, value, json: async () => value }
    })
    return result
  }

  const elements = {}, $ = id => elements[id] ??= new Element()
  const fixes = [], requests = [], on = {}
  const globals = {
    document: Object.assign(new EventTarget(), { hidden: false, getElementById: $,
      createElement: () => new Element(), createElementNS: () => new Element() }),
    window: Object.assign(new EventTarget(), { isSecureContext: true }),
    navigator: { onLine: true, geolocation: { getCurrentPosition: success => fixes.push(success) } },
  }
  const originals = Object.getOwnPropertyDescriptors(globalThis)
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'))
  async function post(route, input) {
    requests.push({ route, ...input })
    return on[input.action] ? on[input.action](input) : handle(input)
  }
  const data = { now: now(), expires: login.expires, me: login.me, viewId: 'sample-view',
    members: [{ person: 'sam' }, { person: 'riley' }], trip: { zone: 'Pacific/Honolulu',
      guide: { map: { outline: '', driving: { roads: [], primary: 0 } } } } }
  const { checkRequest } = handle({ action: 'request' }).value
  let expired = 0
  const map = familyMap({ ...data, checkRequest }, post, () => { expired++; map.destroy() }, () => {})
  t.after(() => {
    map.destroy()
    locations.close()
    db.close()
    for (const key of Object.keys(globals)) {
      if (originals[key]) Object.defineProperty(globalThis, key, originals[key])
      else delete globalThis[key]
    }
    assert.equal(fetch.mock.callCount(), 0)
    assert.ok(requests.every(r => r.route === 'locations' && r.action !== 'clear'))
  })
  map.show(true)
  await turn()
  return {
    $, map, login, handle, on, fixes, requests, expired: () => expired,
    calls: action => requests.filter(r => r.action === action),
    state: () => handle({ action: 'list' }).value,
    status: () => $('location-status').textContent,
    tick: ms => t.mock.timers.tick(ms),
    hide(hidden) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')) },
    online(value) { navigator.onLine = value; window.dispatchEvent(new Event(value ? 'online' : 'offline')) },
    async fix(sample = position()) {
      assert.equal(fixes.length, 1)
      fixes.shift()(sample)
      await turn()
    },
    async start() { $('share-location').click(); await this.fix() },
  }
}

test('quick resume and delayed samples wait for a fresh fix without ending the share', async t => {
  const s = await setup(t)
  assert.equal(s.fixes.length, 0)
  await s.start()
  const [first] = s.calls('update')
  assert.deepEqual([first.lat, first.lon, first.accuracy], [22.123, -159.432, 100])
  s.hide(true)
  s.tick(370)
  s.hide(false)
  await s.fix()
  assert.equal(s.calls('update').length, 1)
  assert.match(s.status(), /fresh location/i)
  s.tick(25000)
  const old = position()
  s.hide(true)
  s.tick(25000)
  s.hide(false)
  assert.equal(familyFix(old, Date.now()), undefined)
  await s.fix(old)
  assert.equal(s.calls('update').length, 1)
  assert.equal(s.calls('stop').length, 0)
  s.tick(5000)
  await s.fix()
  assert.equal(s.calls('start').length, 1)
  assert.equal(s.calls('update')[1].token, first.token)
  assert.equal(s.state().pins[0].at, now())
  assert.match(s.status(), /Sharing on/)
})

test('a stale initial sample cannot start sharing; invalid or out-of-bounds fixes stop it', async t => {
  const s = await setup(t)
  s.$('share-location').click()
  await s.fix(position(Date.now() - 15001))
  assert.equal(s.calls('start').length, 0)
  s.tick(20000)
  await s.fix()
  assert.equal(s.state().pins.length, 1)
  for (const sample of [position(Date.now() - 20000, { latitude: 40 }), position(Date.now(), { accuracy: NaN }),
    position(Date.now() + 90000), { timestamp: Date.now() }]) {
    if (s.$('sharing').hidden) await s.start()
    s.tick(20000)
    await s.fix(sample)
    assert.ok(s.$('sharing').hidden)
    assert.match(s.status(), /valid position/)
    assert.equal(s.state().sharingUntil, undefined)
  }
})

test('a delayed start does not publish an old fix or repeat a timestamp after a lost update reply', async t => {
  const s = await setup(t)
  const late = Promise.withResolvers()
  s.on.start = () => late.promise
  await s.start()
  s.tick(16000)
  late.resolve(s.handle({ action: 'start', as: s.login.me }))
  await turn()
  assert.equal(s.calls('update').length, 0)
  assert.match(s.status(), /fresh location/i)
  s.on.update = input => { s.handle(input); throw new TypeError('reply lost') }
  s.tick(4000)
  await s.fix()
  assert.equal(s.state().pins.length, 1)
  delete s.on.update
  s.online(false)
  s.online(true)
  await s.fix()
  assert.equal(s.calls('update').length, 1)
  assert.equal(s.calls('stop').length, 0)
  s.tick(20000)
  await s.fix()
  assert.match(s.status(), /Sharing on/)
})

test('offline Stop is immediate; reconnect retries the original grant even outside Family', async t => {
  const s = await setup(t)
  await s.start()
  const { token } = s.calls('update')[0]
  s.tick(20000)
  s.online(false)
  s.$('share-stop').click()
  assert.ok(s.$('sharing').hidden)
  assert.match(s.status(), /unconfirmed.*two minutes/i)
  assert.ok(!s.status().includes(token))
  s.$('share-location').click()
  assert.match(s.status(), /unconfirmed/i)
  await s.fix() // A location already requested before Stop.
  s.map.show(false)
  const notice = s.$('check-prompt').previousSibling
  assert.equal(notice.hidden, false)
  assert.equal(notice.textContent, s.status())
  s.tick(10000)
  s.online(true)
  await turn()
  assert.ok(notice.hidden)
  assert.equal(notice.textContent, '')
  assert.deepEqual(s.calls('stop'), [{ route: 'locations', action: 'stop', token }])
  assert.equal(s.state().sharingUntil, undefined)
  s.map.show(true)
  s.tick(30000)
  await turn()
  assert.equal(s.$('answer-pin').hidden, false)
  assert.doesNotMatch(s.status(), /unconfirmed/i)
  assert.equal(s.fixes.length, 0)
  assert.equal(s.calls('update').length, 1)
})

test('failed stops are throttled, never overlap and cannot clear another device’s replacement', async t => {
  const s = await setup(t)
  await s.start()
  const { token } = s.calls('update')[0]
  const delayed = Promise.withResolvers()
  s.on.stop = () => delayed.promise
  s.$('stop-location').click()
  s.online(false)
  s.online(true)
  s.tick(20000)
  assert.equal(s.calls('stop').length, 1)
  delayed.reject(new TypeError('offline'))
  await turn()
  assert.match(s.status(), /unconfirmed/i)
  s.on.stop = () => ({ status: 503, ok: false })
  s.tick(5000)
  await turn()
  s.tick(10000)
  assert.equal(s.calls('stop').length, 2)
  assert.match(s.status(), /unconfirmed/i)
  const other = { ...s.login, key: 'other-device' }
  const replacement = s.handle({ action: 'start', as: other.me }, other).value
  delete s.on.stop
  s.tick(5000)
  await turn()
  s.tick(30000)
  assert.deepEqual(s.calls('stop').map(r => r.token), [token, token, token])
  assert.match(s.status(), /no longer active/i)
  assert.equal(s.handle({ action: 'update', token: replacement.token, at: now(), ...familyFix(position(), Date.now()) }, other).status, 200)
  assert.equal(s.fixes.length, 0)
})

test('confirmation clears a pin seen during a failed Stop even if the next refresh fails', async t => {
  const s = await setup(t)
  await s.start()
  s.on.stop = () => ({ status: 503, ok: false })
  s.map.stop()
  await turn()
  s.map.show(true)
  await turn()
  assert.equal(s.$('family-pins').children.length, 1)
  assert.match(s.status(), /unconfirmed/i)
  delete s.on.stop
  s.on.list = () => ({ status: 503, ok: false })
  s.tick(15000)
  await turn()
  assert.equal(s.$('family-pins').children.length, 0)
  assert.equal(s.$('answer-pin').hidden, false)
  assert.equal(s.$('share-location').disabled, false)
  assert.doesNotMatch(s.status(), /unconfirmed/i)
})

test('a start arriving after Stop can only revoke its own grant, including after a lost reply', async t => {
  const s = await setup(t)
  const late = Promise.withResolvers()
  s.on.start = () => late.promise
  await s.start()
  s.$('stop-location').click()
  const grant = s.handle({ action: 'start', as: s.login.me })
  s.on.stop = input => { s.handle(input); throw new TypeError('reply lost') }
  late.resolve(grant)
  await turn()
  assert.match(s.status(), /unconfirmed/i)
  delete s.on.stop
  s.online(false)
  s.online(true)
  await turn()
  assert.equal(s.calls('update').length, 0)
  assert.deepEqual(s.calls('stop').map(r => r.token), [grant.value.token, grant.value.token])
  assert.doesNotMatch(s.status(), /unconfirmed/i)
  assert.equal(s.fixes.length, 0)
})

for (const lifetime of [60, 43200]) {
  test(`no further retries or fixes after ${lifetime === 60 ? 'login' : 'grant'} expiry`, async t => {
    const s = await setup(t, lifetime)
    s.tick(20000)
    await s.start()
    s.online(false)
    s.map.stop()
    s.tick(Math.min(lifetime - 20, 3600) * 1000)
    s.online(true)
    await turn()
    assert.equal(s.calls('stop').length, 0)
    assert.equal(s.fixes.length, 0)
    assert.match(s.status(), /expired/i)
    assert.equal(s.state().sharingUntil, undefined)
  })
}

test('replacement login ends retries on 401', async t => {
  const s = await setup(t)
  await s.start()
  s.on.stop = () => ({ status: 401, ok: false })
  s.map.stop()
  await turn()
  s.online(true)
  s.tick(30000)
  assert.equal(s.expired(), 1)
  assert.equal(s.calls('stop').length, 1)
  assert.equal(s.fixes.length, 0)
})

for (const action of ['start', 'update', 'stop', 'list']) {
  test(`logout during ${action} cannot affect a replacement view`, async t => {
    const s = await setup(t)
    const late = Promise.withResolvers()
    s.on[action] = () => late.promise
    await s.start()
    s.map.stop()
    assert.ok(s.calls(action).length)
    s.map.destroy()
    assert.equal(s.$('check-prompt').previousSibling, null)
    const count = s.requests.length
    s.$('location-status').textContent = 'New view'
    late.resolve(action === 'start' ? s.handle({ action, as: s.login.me }) : { status: 401, ok: false })
    await turn()
    s.online(true)
    s.tick(30000)
    assert.equal(s.requests.length, count)
    assert.equal(s.status(), 'New view')
    assert.equal(s.expired(), 0)
    assert.equal(s.fixes.length, 0)
  })
}
