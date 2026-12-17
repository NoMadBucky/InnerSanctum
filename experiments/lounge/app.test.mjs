import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { appFor } from './app.mjs'
import { lounge, spaceOptions, spaceScope } from './spaces.mjs'
import { SpaceService, spaceNetwork } from './space-service.mjs'
import { cidForRawBytes, parseCid } from '@atproto/lex-data'
import { Store } from './store.mjs'

async function fixture(t, oauth, network) {
  const db = new Store(':memory:')
  const server = appFor(db, oauth, network && new SpaceService(db, network)).listen(0, '127.0.0.1')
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

// Use the real SpaceClient and MemberspacePolicyManager against disposable
// XRPC endpoints. Substitute the verified repo snapshots (no live PDSes).
function pilot() {
  const grants = new Set()
  const records = new Map()
  const network = spaceNetwork(async () => { throw new Error('No network in tests') })
  let state, scope, subject, uri, jpeg, cid
  function agent(account) {
    return {
      did: account,
      async getTokenInfo() { return { sub: account, scope } },
      async fetchHandler(path, init) {
        const method = path.split('/xrpc/')[1].split('?')[0]
        if (method === 'com.atproto.repo.uploadBlob') {
          jpeg = init.body
          cid = String(await cidForRawBytes(jpeg))
          return Response.json({ blob: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: jpeg.length } })
        }
        if (method === 'com.atproto.space.getBlob') return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
        const input = init.body && JSON.parse(init.body)
        if (method === 'com.atproto.space.createSpace') {
          assert.equal(account, did)
          assert.equal(input.policy.$type, 'com.atproto.memberspace.policy')
          uri = `at:space/${account}/${input.spaceType}/${input.skey}`
          grants.add(account)
          return Response.json({ space: uri })
        }
        if (method === 'com.atproto.space.getSpace') {
          assert.equal(account, did)
          return Response.json({ space: uri, policy: { $type: 'com.atproto.memberspace.policy' } })
        }
        assert.equal(input.space, uri)
        if (method === 'com.atproto.memberspace.putMembers') {
          assert.equal(account, did)
          const [member] = input.members
          assert.ok(member.read && member.write)
          grants.add(member.did)
          return new Response(null, { status: 200 })
        }
        if (method === 'com.atproto.memberspace.removeMembers') {
          assert.equal(account, did)
          grants.delete(input.dids[0])
          return new Response(null, { status: 200 })
        }
        assert.ok(grants.has(account))
        assert.equal(input.repo, account)
        function put({ collection, record, rkey = `item${records.size}` }) {
          const key = `${uri}/${account}/${collection}/${rkey}`
          if (record.image) record.image.ref = parseCid(record.image.ref.$link)
          records.set(key, { valid: true, repo: account, record, rkey, collection })
          return { uri: key, cid }
        }
        switch (method) {
          case 'com.atproto.space.applyWrites':
            for (const op of input.writes) put({ ...op, record: op.value })
            return Response.json({})
          case 'com.atproto.space.createRecord':
          case 'com.atproto.space.putRecord':
            return Response.json(put(input))
          case 'com.atproto.space.deleteRecord':
            records.delete(`${uri}/${account}/${input.collection}/${input.rkey}`)
            return Response.json({})
          default: throw new Error(`Unexpected method: ${method}`)
        }
      },
    }
  }
  const sdkOpen = network.open
  network.open = (user, name) => {
    const space = sdkOpen(user, name)
    space.allRecords = async function* () {
      if (!grants.has(user.did) || uri !== name) throw new Error('No current grant')
      yield* [...records.values()].reverse()
    }
    return space
  }
  return {
    network, records, grants,
    oauth: {
      async authorize(input, options) {
        state = options.state
        scope = options.scope
        subject = input === 'host.example.org' ? did : input === 'friend.example.org' ? 'did:plc:zyxwvutsrqponmlkjihgfedc' : input
        return new URL('https://example.org/authorize')
      },
      async callback() { return { state, session: agent(subject) } },
    },
    async authenticate(device, mode, handle, wrongAccount = false) {
      await device.send('/api/oauth', { mode, handle })
      assert.equal(scope, mode === 'spaces' ? spaceScope : 'atproto')
      if (wrongAccount) subject = 'did:plc:zzzzzzzzzzzzzzzzzzzzzzzz'
      const response = await device.send('/oauth/callback', undefined, 302)
      assert.equal(response.headers.get('location'), wrongAccount ? '/#spaces-failed' : '/#signed-in')
    },
  }
}

test('Space access requires separate matching consent and a current grant, including on reconnect and image reads', async t => {
  const { network, oauth, authenticate, grants, records } = pilot()
  const device = await fixture(t, oauth, network)
  const owner = await device()
  const friend = await device()
  const outsider = await device()
  await owner.send('/api/oauth', { mode: 'spaces' }, 403)
  await authenticate(owner, 'link', 'host.example.org')
  await authenticate(owner, 'spaces', undefined, true)
  await owner.act('create-space', fields, 403)
  await authenticate(owner, 'spaces')
  const { selected: room, rooms: [space] } = await owner.act('create-space', { ...fields, displayName: 'Host' })
  assert.equal(space.members[0].name, 'Host')
  assert.equal(space.spaceUri, `at:space/${did}/fyi.lounge.room/${room}`)
  assert.equal(records.size, 0)
  await owner.act('invite', { room }, 403)
  await owner.act('grant', { room, did: 'did:plc:unknown' }, 400)
  await authenticate(friend, 'link', 'friend.example.org')
  const friendDid = (await friend.home()).me.did
  await owner.act('grant', { room, did: friendDid })
  assert.ok(grants.has(friendDid))
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.act('post', { room, text: 'Only linked' }, 403)
  await authenticate(friend, 'spaces')
  const { rooms: [{ notes: [item] }] } = await owner.act('post', {
    room, text: 'Our table', image: 'data:image/jpeg;base64,/9j/2Q==', drawing: true, place: 'Window',
  })
  await owner.send(item.image)
  await outsider.send(item.image, undefined, 404)
  await outsider.act('post', { room, text: 'No' }, 404)
  const target = item.id
  await friend.act('grant', { room, did }, 403)
  await friend.act('pin', { room, target }, 403)
  await friend.act('delete', { room, target }, 403)
  await friend.act('reply', { room, target, text: 'Hi' })
  const child = [...records.values()].find(e => e.collection === 'fyi.lounge.reply')
  assert.equal(child.repo, friendDid)
  assert.equal(child.record.subject, `${space.spaceUri}/${did}/fyi.lounge.note/item0`)
  await friend.act('save', { room, target })
  assert.equal(records.size, 2)
  const view = (await owner.home()).rooms[0].notes[0]
  assert.equal(view.saved, false)
  assert.equal(view.replies[0].text, 'Hi')
  await owner.act('pin', { room, target })
  assert.ok((await friend.home()).rooms[0].notes[0].pinned)
  const { rooms: [{ plans: [event] }] } = await friend.act('plan', {
    room, name: 'Lunch', startsAt: '2099-10-15T10:00:00Z', details: 'Bring a friend',
  })
  assert.equal(event.going[0].id, friend.me.id)
  await owner.act('rsvp', { room, target: event.id })
  assert.equal((await friend.home()).rooms[0].plans[0].going.length, 2)
  // Revoke at the PDS with the old local membership still present.
  grants.delete(friendDid)
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.send(item.image, undefined, 404)
  await friend.act('reply', { room, target, text: 'No' }, 502)
  grants.add(friendDid)
  await friend.send('/api/disconnect', {})
  assert.deepEqual((await friend.home()).rooms, [])
  await authenticate(friend, 'spaces')
  assert.equal((await friend.home()).rooms[0].notes[0].saved, true)
  await owner.act('remove', { room, member: friend.me.id })
  assert.ok(!grants.has(friendDid))
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.act('post', { room, text: 'After removal' }, 404)
  await owner.act('delete', { room, target })
  assert.deepEqual((await owner.home()).rooms[0].notes, [])
  await owner.send(item.image, undefined, 404)
})
