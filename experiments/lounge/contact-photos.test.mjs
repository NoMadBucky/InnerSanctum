import assert from 'node:assert/strict'
import test from 'node:test'
import { cidForRawBytes } from '@atproto/lex-data'
import { PersonalStore } from './personal.mjs'

// Keep the SDK's policy, Lexicon and blob checks. Only the PDS is simulated.
test('a contact photo requires an owner-only Space both at save time and on every read', async t => {
  const did = 'did:web:host.example'
  const store = new PersonalStore(':memory:', did)
  t.after(() => store.db.close())
  const person = store.identify(store.guest(), did, 'signin')
  const subject = 'did:web:visitor.example'
  const visitor = store.identify(store.guest(), subject, 'signin')
  store.name(visitor, 'visitor')
  store.admit(person, visitor)
  store.connect(person, visitor)
  const photos = store.photos
  const space = `at:space/${did}/party.subkey.contacts/self`
  const shared = { $type: 'com.atproto.memberspace.policy' }
  let policy = shared
  let bytes, cid, record
  const requests = []
  const agent = {
    did,
    async fetchHandler(path, init) {
      const url = new URL(path, 'https://pds.example')
      const method = url.pathname.split('/xrpc/')[1]
      requests.push(method)
      if (method === 'com.atproto.repo.uploadBlob') {
        bytes = init.body
        cid = String(await cidForRawBytes(bytes))
        return Response.json({ blob: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: bytes.length } })
      }
      const params = init.body ? JSON.parse(init.body) : Object.fromEntries(url.searchParams)
      if (method === 'com.atproto.space.createSpace') {
        assert.equal(params.spaceType, 'party.subkey.contacts')
        assert.equal(params.skey, 'self')
        policy = params.policy
        return Response.json({ space })
      }
      assert.equal(params.space, space)
      if (method === 'com.atproto.space.getSpace') {
        return policy ? Response.json({ space, policy }) :
          Response.json({ error: 'SpaceNotFound', message: 'Missing space' }, { status: 400 })
      }
      assert.equal(params.repo, did)
      if (method === 'com.atproto.space.getBlob') {
        assert.equal(params.cid, cid)
        return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg' } })
      }
      assert.equal(params.collection, 'party.subkey.contact')
      const uri = `at://${did}/${params.collection}/${params.rkey}`
      if (method === 'com.atproto.space.putRecord') {
        record = params.record
        return Response.json({ uri, cid })
      }
      assert.equal(method, 'com.atproto.space.getRecord')
      return Response.json({ uri, cid, value: record })
    },
  }
  const actor = { person, token: store.session(person), agent }
  photos.action(person, 'photo-ask', { peer: visitor })
  const { id } = photos.home(visitor).request
  photos.action(visitor, 'photo-allow', { id })
  photos.action(person, 'photo-review', { id, image: 'data:image/jpeg;base64,/9j/2Q==' })
  photos.review(visitor, id)
  photos.action(visitor, 'photo-approve', { id })
  await assert.rejects(photos.save(actor, id), { status: 502 })
  assert.deepEqual(requests, ['com.atproto.space.getSpace'])
  policy = undefined
  await photos.save(actor, id)
  assert.equal(policy.$type, 'com.atproto.personalspace.policy')
  assert.equal(record.subject, subject)
  assert.equal((await photos.read(actor, visitor)).toString('base64'), '/9j/2Q==')
  assert.throws(() => photos.review(visitor, id), { status: 404 })
  bytes = Buffer.from('different bytes')
  await assert.rejects(photos.read(actor, visitor), { status: 404 })
  policy = shared
  requests.length = 0
  await assert.rejects(photos.read(actor, visitor), { status: 404 })
  assert.deepEqual(requests, ['com.atproto.space.getSpace'])
})
