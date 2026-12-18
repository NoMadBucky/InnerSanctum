import assert from 'node:assert/strict'
import {
  account, admins, chat, checkPrivateRoom, checkRule, createRoom, host, message, messages, write,
} from './reading-room.mjs'
import { checkFirehose, requireIsolatedNetwork, withTrialNetwork } from './trial-network.mjs'

// This two-PDS exercise deliberately changes roles and removes a member.
requireIsolatedNetwork()

await withTrialNetwork(async ({ first, second, didResolver, flush }) => {
  const alice = await account(first, 'alice.test', didResolver)
  const bob = await account(second, 'bob.test2', didResolver)
  const carol = await account(first, 'carol.test', didResolver)
  const room = await createRoom(alice, bob, didResolver, flush)
  const { group, space } = room
  await carol.call('org.atgrp.requestJoin', { group }, 'JoinClosed')
  await checkPrivateRoom(room, bob, didResolver, carol)

  const note = await write(alice, space, 'Next book?')
  await flush()
  const question = [alice.did, 'Next book?', undefined]
  assert.deepEqual(await messages(bob, space), [question])
  await write(bob, space, 'Persuasion', note.uri)
  await flush()
  const answer = [bob.did, 'Persuasion', note.uri]
  for (const reader of [alice, bob]) assert.deepEqual(await messages(reader, space), [question, answer].sort())
  console.log('Both members verified the note and reply across two PDSes. Carol could not join or read.')

  // The two CLI writes deliberately expose a period with two administrators.
  await alice.cli('member', 'assign', group, bob.did, 'member,admin')
  assert.deepEqual(await admins(bob, group), [alice.did, bob.did].sort())
  await alice.cli('member', 'assign', group, alice.did, 'member')
  assert.deepEqual(await admins(bob, group), [bob.did])
  await assert.rejects(() => alice.cli('member', 'assign', group, alice.did, 'member,admin'),
    error => /403|Forbidden|NotAssignable|ScopeMissing/.test(error.stderr))
  assert.deepEqual(await messages(alice, space), [question, answer].sort())
  console.log('Admins: Alice → Alice and Bob → Bob. Alice can still read but cannot restore her admin role.')

  await alice.call('org.atgrp.leaveGroup', { group })
  await checkPrivateRoom(room, bob, didResolver, alice)
  await bob.call('org.atgrp.leaveGroup', { group }, 'LastConfigurer')
  assert.deepEqual(await messages(bob, space), [answer])
  await checkRule(bob, room)
  console.log('Alice left. Bob is the last admin. The group rule remains, but only his reply is in the feed.')

  const { body } = await bob.reader(chat, space).getRecord(message.$type, 'one', { repo: alice.did })
  assert.equal(body.uri, note.uri)
  assert.equal(body.cid, note.cid)
  console.log('Bob can still fetch the original note directly from Alice’s PDS while it serves the record.')

  await flush()
  const end = await alice.call('org.atgrp.internal.createGroup', {
    handle: 'marker.groups.test', displayName: 'End of trial', joinPolicy: 'invite', metaPublicRead: false,
  })
  const a = await account(first, 'marker.test', didResolver)
  const b = await account(second, 'marker.test2', didResolver)
  await Promise.all([
    checkFirehose(first, [alice.did, carol.did], a.did),
    checkFirehose(second, [bob.did], b.did),
    checkFirehose(host, [group], end.did),
  ])
  console.log('All three public feeds showed account setup but no public record operations or blobs.')
})
