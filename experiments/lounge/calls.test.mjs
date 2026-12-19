import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { callService } from './calls.mjs'
import { previewStore } from './personal.mjs'
import { cloudflareTurn, dailyTurnBytes } from './turn.mjs'

const tick = () => new Promise(resolve => setImmediate(resolve))

function calls(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() })
  const store = previewStore()
  t.after(() => store.db.close())
  const room = 'badgernomad'
  const host = store.seats.get('Host'), friend = store.seats.get('Friend'), other = store.seats.get('Second degree')
  const revoked = []
  const turn = {
    async check() { return true },
    async issue() { return { username: crypto.randomUUID() } },
    async revoke(username) { revoked.push(username) },
  }
  class Pool {
    clients = new Set()
    handleUpgrade(_req, socket, _head, accept) {
      const ws = new EventEmitter()
      socket.ws = ws
      this.clients.add(ws)
      ws.OPEN = ws.readyState = 1
      ws.sent = []
      ws.send = message => ws.sent.push(message)
      ws.close = code => {
        this.clients.delete(ws)
        ws.readyState = 3
        ws.code = code
        ws.emit('close')
      }
      accept(ws)
    }
  }
  const service = callService(store, { secure: true, turn }, Pool)
  function connect(person, room, action, target) {
    const socket = { destroy() {} }
    service.connect({}, socket, null, person, store.session(person), room, action && [null, room, action, target])
    return socket.ws
  }
  return { store, room, host, friend, other, connect, turn, revoked, sweep: service.sweep }
}

test('private video requires Crew, the right lounge, an unspent invite and a shared five-minute cutoff', async t => {
  const { store, room, host, friend, other, connect, revoked } = calls(t)
  const theirs = store.own(friend)
  assert.equal(connect(host, room, 'invite', other), undefined)
  const caller = connect(host, room, 'invite', friend)
  const { id } = store.videoOffers.get(friend)
  assert.equal(connect(friend, theirs, 'accept', id), undefined)
  assert.equal(connect(other, room, 'accept', id), undefined)
  t.mock.timers.tick(10_000)
  const peer = connect(friend, room, 'accept', id)
  await tick()
  assert.equal(store.videoOffers.size, 0)
  assert.equal(store.callers.size, 0)
  assert.equal(peer.until, caller.until)
  assert.equal(peer.until - Date.now(), 300_000)
  t.mock.timers.tick(299_999)
  assert.equal(caller.code, undefined)
  t.mock.timers.tick(1)
  assert.equal(caller.code, 4003)
  assert.equal(peer.code, 4003)
  assert.deepEqual(new Set(revoked), new Set([caller.relay.username, peer.relay.username]))
  assert.equal(connect(friend, room, 'accept', id), undefined)
})

test('ring expiry, lost access mid-issuance and usage pauses close calls and release credentials', async t => {
  const { store, room, host, friend, connect, turn, sweep, revoked } = calls(t)
  const ringing = connect(host, room, 'invite', friend)
  const { id } = store.videoOffers.get(friend)
  t.mock.timers.tick(45_000)
  assert.equal(connect(friend, room, 'accept', id), undefined)
  sweep()
  assert.equal(ringing.code, 4005)
  assert.equal(store.videoOffers.size, 0)
  const visitor = connect(friend, room)
  store.remove(host, friend)
  await tick()
  assert.equal(visitor.code, 4004)
  assert.equal(revoked.length, 1)
  turn.check = async () => false
  const caller = connect(host, room)
  await tick()
  sweep()
  await tick()
  assert.equal(caller.code, 4002)
  assert.ok(revoked.includes(caller.relay.username))
})

test('concurrent TURN joins share one account-wide check; missing or excessive usage stops issue', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const env = {
    SUBKEY_TURN_ACCOUNT_ID: '1'.repeat(32), SUBKEY_TURN_ANALYTICS_TOKEN: 'analytics',
    SUBKEY_TURN_KEY_ID: '2'.repeat(32), SUBKEY_TURN_KEY_TOKEN: 'key',
  }
  let checks = 0, bytes = 0
  const issued = [], revoked = []
  const service = cloudflareTurn(env, async (url, options) => {
    if (url.endsWith('/graphql')) {
      ++checks
      assert.equal(options.headers.Authorization, 'Bearer analytics')
      return Response.json({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: [{ sum: { egressBytes: bytes } }] }] } } })
    }
    assert.equal(options.headers.Authorization, 'Bearer key')
    if (url.endsWith('/revoke')) {
      revoked.push(url)
      return new Response()
    }
    issued.push(JSON.parse(options.body).ttl)
    return Response.json({ iceServers: [{ urls: ['stun:example.test', 'turn:turn.cloudflare.com:3478?transport=udp'],
      username: 'a:b', credential: 'temporary' }] })
  })
  const [voice, video] = await Promise.all([service.issue(false), service.issue(true)])
  assert.equal(checks, 1)
  assert.deepEqual(issued, [3600, 300])
  assert.deepEqual(voice.urls, ['turn:turn.cloudflare.com:3478?transport=udp'])
  await service.revoke(video.username)
  assert.match(revoked[0], /credentials\/a%3Ab\/revoke$/)
  for (bytes of [dailyTurnBytes, null, -1]) {
    t.mock.timers.tick(60_000)
    assert.equal(await service.issue(false), null)
  }
  assert.equal(issued.length, 2)
})
