import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { appFor } from './app.mjs'
import { lounge, spaceOptions } from './spaces.mjs'
import { Store } from './store.mjs'

async function fixture(t, oauth) {
  const db = new Store(':memory:')
  const server = appFor(db, oauth).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); db.db.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  return async function device(invited = true) {
    let cookie = ''
    async function send(path, data, status = 200, headers = {}) {
      const res = await fetch(base + path, {
        method: data ? 'POST' : 'GET', redirect: 'manual',
        headers: { cookie, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(data),
      })
      assert.equal(res.status, status, `${path} returned ${res.status}`)
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
      if (status !== 200 || res.headers.get('content-type') === 'image/jpeg') return res
      return res.json()
    }
    const { me } = await send('/api/start', { invited })
    const act = (action, data, status) => send(`/api/do/${action}`, data, status)
    return { me, act, send, home: () => send('/api/home'), cookie: () => cookie }
  }
}

const fields = { name: 'The Usual', icon: 'sofa' }
const did = 'did:plc:abcdefghijklmnopqrstuvwx'

test('same names never grant access; revoked and concurrent invitations fail closed', async t => {
  const device = await fixture(t)
  const owner = await device(false)
  const outsider = await device(false)
  const { rooms: [room] } = await owner.home()
  const { rooms: [other] } = await outsider.home()
  assert.equal(room.name, other.name)
  assert.notEqual(other.id, room.id)
  await outsider.act('post', { room: room.id, text: 'no' }, 404)
  await outsider.act('heart', { room: other.id, target: room.notes[0].id }, 404)
  const issue = () => owner.act('invite', { room: room.id })
  const old = await issue()
  const current = await issue()
  await outsider.act('join', { token: old.token }, 404)
  await owner.act('revoke', { room: room.id })
  await outsider.act('join', { token: current.token }, 404)
  const { token } = await issue()
  const third = await device()
  const attempts = await Promise.allSettled([third, outsider].map(d => d.act('join', { token })))
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1)
  assert.equal((await owner.home()).rooms[0].members.length, room.members.length + 1)
  await third.act('join', { token }, 404)
})

test('a member can share and reply; direct image, write and saved access end on removal', async t => {
  const device = await fixture(t)
  const host = await device()
  const guest = await device()
  const { selected: room } = await host.act('create', fields)
  const { token } = await host.act('invite', { room })
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const { rooms: [{ notes: [post] }] } = await host.act('post', {
    room, text: 'Coffee?', place: 'Booth', drawing: true, image, author: guest.me.id,
  })
  assert.equal(post.author.id, host.me.id)
  await guest.send(post.image, undefined, 404)
  await guest.act('join', { token, name: 'Friend' })
  const photo = await guest.send(post.image)
  assert.match(photo.headers.get('cache-control'), /no-store/)
  assert.equal((await photo.arrayBuffer()).byteLength, 4)
  const target = post.id
  for (const action of ['invite', 'pin', 'delete', 'edit', 'remove']) {
    await guest.act(action, { room, target }, 403)
  }
  await guest.act('save', { room, target })
  await guest.act('reply', { room, target, text: 'Yes' })
  const hostView = (await host.home()).rooms[0].notes[0]
  assert.equal(hostView.replies[0].author.id, guest.me.id)
  assert.equal(hostView.saved, false)
  assert.equal((await guest.home()).rooms[0].notes[0].saved, true)
  await host.act('remove', { room, member: guest.me.id })
  assert.deepEqual((await guest.home()).rooms, [])
  await guest.send(post.image, undefined, 404)
  await guest.act('reply', { room, target, text: 'No' }, 404)
  await guest.act('post', { room, text: 'No' }, 404)
  await guest.act('join', { token }, 404)
})

test('local collections validate as Space records; authority and author stay separate', async t => {
  const device = await fixture(t)
  const host = await device()
  const guest = await device()
  const { selected: room } = await host.act('create', fields)
  const { token } = await host.act('invite', { room })
  await guest.act('join', { token })
  const { skey, policy } = spaceOptions(room)
  assert.equal(policy.$type, 'com.atproto.memberspace.policy')
  assert.equal(String(lounge.spaceRefFor(did, skey)), `at:space/${did}/fyi.lounge.room/${room}`)
  const { rooms: [{ plans: [plan] }] } = await guest.act('plan', {
    room, name: 'Brunch', startsAt: '2099-02-10T12:00:00Z', details: '',
  })
  assert.equal(plan.$type, 'fyi.lounge.plan')
  assert.equal(plan.author.id, guest.me.id)
  await host.act('rsvp', { room, target: plan.id })
  assert.equal((await guest.home()).rooms[0].plans[0].going.length, 2)
  await host.act('cancel', { room, target: plan.id }, 403)
  await guest.act('cancel', { room, target: plan.id })
  assert.deepEqual((await host.home()).rooms[0].plans, [])
})

test('only the initiating browser can link a verified DID; returning restores the same profile', async t => {
  // Substitute only the OAuth SDK boundary. No external account, password or PDS.
  let state
  const device = await fixture(t, {
    async authorize(_handle, options) {
      assert.equal(options.scope, 'atproto')
      state = options.state
      return new URL('https://example.org/authorize')
    },
    async callback() { return { session: { did }, state } },
  })
  const first = await device()
  const second = await device()
  const { selected: room } = await first.act('create', fields)
  assert.equal((await second.act('profile', { name: 'A', did })).me.did, null)
  const login = (d, mode) => d.send('/api/oauth', { handle: 'member.example.org', mode })
  const callback = async d => (await d.send('/oauth/callback', undefined, 302)).headers.get('location')
  await login(first, 'link')
  assert.equal(await callback(second), '/#sign-in-failed')
  const old = first.cookie()
  assert.equal(await callback(first), '/#signed-in')
  assert.notEqual(first.cookie(), old)
  await first.send('/api/home', undefined, 401, { cookie: old })
  await login(second, 'link')
  assert.equal(await callback(second), '/#sign-in-failed')
  assert.deepEqual((await second.home()).rooms, [])
  await login(second, 'return')
  assert.equal(await callback(second), '/#signed-in')
  const restored = await second.home()
  assert.equal(restored.me.id, first.me.id)
  assert.equal(restored.me.did, did)
  assert.equal(restored.rooms[0].id, room)
  assert.equal(restored.rooms[0].spaceUri, null)
  await second.send('/api/do/create', fields, 403, { origin: 'https://example.org' })
})
