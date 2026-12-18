import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { l } from '@atproto/lex-schema'
import { SpaceReader } from '@atproto/lex-space'
import { account, createPrivateGroup, host, inviteMember } from '../reading-room.mjs'
import { checkFirehose, requireIsolatedNetwork, withTrialNetwork } from '../trial-network.mjs'
import { calendarSchema, calendarStore } from './calendar.mjs'
import { checkInSchema, checkInStore } from './check-ins.mjs'
import { mailSchema, mailStore } from './mail.mjs'
import { confirmWriter } from './validation.mjs'

const attachment = l.record('any', 'com.example.family.attachment', l.object({
  file: l.blob({ accept: ['application/octet-stream'], maxSize: 100_000 }),
}))
const album = l.space('literal:albums', 'com.example.family.albums', [attachment])

requireIsolatedNetwork()

await withTrialNetwork(async ({ first, second, didResolver, flush }) => {
  const alice = await account(first, 'alice.test', didResolver)
  const bob = await account(second, 'bob.test2', didResolver)
  alice.id = 'alice'
  bob.id = 'bob'
  const { did: group } = await createPrivateGroup(alice, 'family.groups.test', 'Family Nest')
  const { space } = await alice.cli(
    'space', 'create', group, calendarSchema.spaceType, '--skey', 'calendar',
    '--policy', JSON.stringify({ publicRead: false, grants: [{ role: 'member', read: true, write: true }] }),
  )
  await alice.reader(calendarSchema, space).authorize()
  await assert.rejects(() => bob.reader(calendarSchema, space).authorize(), { error: 'SpaceNotFound' })
  await inviteMember(group, alice, bob, didResolver, flush)

  const calendar = calendarStore(space, new Map([[alice.did, 'Alice'], [bob.did, 'Bob']]), flush)
  const date = Date.now() + 86_400_000
  const iso = hours => new Date(date + hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const plans = { title: 'Pizza night', startsAt: iso(0), endsAt: iso(1) }
  await calendar.save(alice, change(plans))

  const carol = await account(first, 'carol.test', didResolver)
  await carol.call('org.atgrp.requestJoin', { group }, 'JoinClosed')
  await assert.rejects(() => carol.reader(calendarSchema, space).authorize(), { error: 'SpaceNotFound' })
  await assert.rejects(() => SpaceReader.openSpace(calendarSchema, space, { didResolver }).authorize(),
    { error: 'SpaceNotFound' })
  const [created] = (await calendar.snapshot(bob)).events
  assert.deepEqual(created.versions.map(version => version.details), [plans])
  assert.ok(created.id.startsWith(`${space}/${alice.did}/`))
  await assert.rejects(() => calendar.save(bob, { ...change(plans, created), parents: null }), { status: 400 })
  await assert.rejects(() => calendar.save(bob, change({ ...plans, endsAt: plans.startsAt }, created)), { status: 400 })

  const moved = { ...plans, startsAt: iso(2), endsAt: iso(3) }
  const move = change(moved, created)
  await calendar.save(bob, move)
  await calendar.save(bob, move)
  const [updated] = (await calendar.snapshot(alice)).events
  assert.equal(updated.id, created.id)
  assert.equal(updated.versions.length, 1)
  assert.deepEqual(updated.versions[0].details, moved)
  assert.ok(updated.versions[0].ref.uri.startsWith(`${space}/${bob.did}/`))
  await assert.rejects(() => calendar.save(bob, { ...move, details: plans }), { status: 409 })
  console.log('Alice created an event on her PDS. Bob moved it on his PDS; replay did not duplicate it.')

  const picnic = { ...moved, title: 'Picnic' }
  await Promise.all([calendar.save(alice, change(picnic, updated)), calendar.save(bob, change(undefined, updated))])
  const [conflict] = (await calendar.snapshot(alice)).events
  assert.deepEqual((await calendar.snapshot(bob)).events, [conflict])
  assert.equal(conflict.versions.length, 2)
  assert.ok(conflict.versions.some(version => !version.details))
  assert.ok(conflict.versions.some(version => version.details?.title === picnic.title))
  await calendar.save(bob, change(picnic, conflict))
  const [resolved] = (await calendar.snapshot(alice)).events
  assert.deepEqual(resolved.versions.map(version => version.details), [picnic])
  console.log('A concurrent update and cancellation were both visible until Bob chose a version.')

  await calendar.save(bob, change(undefined, resolved))
  assert.deepEqual((await calendar.snapshot(alice)).events, [])
  const albumSpace = await checkAttachment({ group, alice, bob, carol, second, flush })
  await checkLocation({ group, alice, bob, carol, flush })
  await checkMail({ group, alice, bob, carol, flush })

  await alice.cli('member', 'assign', group, bob.did, 'member,admin')
  await alice.call('org.atgrp.leaveGroup', { group })
  await assert.rejects(() => alice.reader(calendarSchema, space).authorize(), { error: 'SpaceNotFound' })
  await assert.rejects(() => alice.reader(album, albumSpace).authorize(), { error: 'SpaceNotFound' })
  assert.deepEqual(await calendar.snapshot(bob), { events: [], incompleteEvents: 1 })
  console.log('After Alice left, a fresh read flagged the missing history instead of treating it as a deletion.')

  const end = await createPrivateGroup(bob, 'marker.groups.test', 'End of trial')
  const a = await account(first, 'marker.test', didResolver)
  const b = await account(second, 'marker.test2', didResolver)
  await Promise.all([
    checkFirehose(first, [alice.did, carol.did], a.did),
    checkFirehose(second, [bob.did], b.did),
    checkFirehose(host, [group], end.did),
  ])
  console.log('Outsiders could not read the calendar. The public feeds contained no family records or blobs.')
})

async function checkAttachment({ group, alice, bob, carol, second, flush }) {
  const { space } = await alice.cli(
    'space', 'create', group, album.spaceType, '--skey', 'albums',
    '--policy', JSON.stringify({ publicRead: false, grants: [{ role: 'member', read: true, write: true }] }),
  )
  // Opaque test bytes stand in for a file encrypted on the phone.
  const bytes = randomBytes(32_768)
  const { blob } = await bob.uploadBlob(bytes)
  const cid = blob.ref.$link
  await bob.personal('com.atproto.space.createRecord', {
    space, repo: bob.did, collection: attachment.$type, rkey: 'example',
    record: attachment.$build({ file: blob }),
  })
  await flush()
  const reader = alice.reader(album, space)
  await confirmWriter(reader, bob.did)
  const items = []
  for await (const item of reader.allRecords()) {
    if (item.valid && item.collection === attachment.$type) items.push(item.repo)
  }
  assert.deepEqual(items, [bob.did])
  const { body } = await reader.getBlob({ repo: bob.did, cid })
  assert.deepEqual(Buffer.from(body), bytes)
  await assert.rejects(() => carol.reader(album, space).authorize(), { error: 'SpaceNotFound' })
  const publicUrl = `${second}/xrpc/com.atproto.sync.getBlob?${new URLSearchParams({ did: bob.did, cid })}`
  const response = await fetch(publicUrl, { signal: AbortSignal.timeout(10_000) })
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error, 'BlobNotFound')
  console.log('Alice verified the attachment from Bob’s PDS. The same CID was unavailable on the public blob route.')
  return space
}

function change(details, event) {
  return {
    id: crypto.randomUUID(), details, eventId: event?.id, parents: event?.versions.map(version => version.ref) ?? [],
  }
}

async function checkLocation({ group, alice, bob, carol, flush }) {
  const { space } = await alice.cli(
    'space', 'create', group, checkInSchema.spaceType, '--skey', 'checkins',
    '--policy', JSON.stringify({ publicRead: false, grants: [{ role: 'member', read: true, write: true }] }),
  )
  await assert.rejects(() => carol.reader(checkInSchema, space).authorize(), { error: 'SpaceNotFound' })
  let now = Date.now()
  const store = checkInStore(space, new Map([['alice', alice], ['bob', bob]]), () => now)
  const ask = () => ({
    action: 'request', id: crypto.randomUUID(), to: 'bob', publicKey: randomBytes(32).toString('base64'),
  })
  await assert.rejects(() => store.save(alice, { ...ask(), to: 'alice' }), { status: 400 })
  for (const action of ['decline', 'share']) {
    const input = ask()
    await store.save(alice, input)
    await flush()
    await assert.rejects(() => store.save(alice, ask()), { status: 409 })
    const { id, cid } = (await store.snapshot(bob)).find(item => item.id === input.id)
    const response = { action, id, cid, box: randomBytes(128).toString('base64') }
    await assert.rejects(() => store.save(alice, response), { status: 409 })
    await assert.rejects(() => store.save(bob, { ...response, cid: 'wrong' }), { status: 409 })
    await store.save(bob, response)
    await flush()
    const received = (await store.snapshot(alice)).find(item => item.id === id)
    assert.equal(received.box, action === 'share' ? response.box : undefined)
    assert.equal(received.status, action === 'share' ? 'shared' : 'declined')
    await assert.rejects(() => store.save(bob, response), { status: 409 })
  }
  await store.save(alice, ask())
  await flush()
  const pending = (await store.snapshot(bob)).find(item => !item.status)
  now += 16 * 60_000
  await assert.rejects(() => store.save(bob, { ...pending, action: 'decline' }), { status: 409 })
  await flush()
  assert.deepEqual(await store.snapshot(alice), [])
  const remaining = []
  for await (const item of alice.reader(checkInSchema, space).allRecords()) remaining.push(item.collection)
  assert.deepEqual(remaining, ['com.atproto.space.policy'])
  console.log('Only the target could answer once. Declines contained no pin; expiry removed requests and replies.')
}

async function checkMail({ group, alice, bob, carol, flush }) {
  const { space } = await alice.cli(
    'space', 'create', group, mailSchema.spaceType, '--skey', 'mail',
    '--policy', JSON.stringify({ publicRead: false, grants: [{ role: 'member', read: true, write: true }] }),
  )
  const store = mailStore(space, new Map([['alice', alice], ['bob', bob]]), group)
  const envelope = { to: 'bob', receiver: crypto.randomUUID(), preKey: true, ciphertext: randomBytes(512).toString('base64') }
  const id = crypto.randomUUID()
  const file = randomBytes(1_000_028).toString('base64')
  const delivery = { id, group, sender: crypto.randomUUID(), envelopes: [envelope], file }
  await assert.rejects(() => store.save(alice, { ...delivery, envelopes: [] }), { status: 400 })
  await store.save(alice, delivery)
  await flush()
  assert.equal((await store.snapshot(bob)).messages[0].ciphertext, envelope.ciphertext)
  assert.deepEqual((await store.snapshot(alice)).messages, [])
  assert.ok((await store.download(bob, 'alice', id)).file === file)
  await assert.rejects(() => store.download(carol, 'alice', id), { error: 'SpaceNotFound' })
  console.log('The recipient retrieved the sealed envelope and verified the largest allowed encrypted attachment.')
}
