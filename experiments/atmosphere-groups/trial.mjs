import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { on, once } from 'node:events'
import { networkInterfaces } from 'node:os'
import { TestNetworkNoAppView } from '@atproto/dev-env'
import { cborDecodeAll } from '@atproto/lex-cbor'
import {
  account, admins, chat, checkPrivateRoom, checkRule, createRoom, directory, host, message, messages, write,
} from './reading-room.mjs'

// This two-PDS exercise deliberately changes roles and removes a member.
if (Object.values(networkInterfaces()).flat().some(address => !address.internal)) {
  throw new Error('Run the trial container with --network none')
}

const network = await TestNetworkNoAppView.create({ pds: { hostname: 'localhost' }, extraPdses: 1 })
const [first, second] = [network.pds.url, network.extraPdses[0].url]
const didResolver = directory(network.plc.url)

// Replay the same public feed a relay could read. A fresh account at the
// end of each stream bounds the check without relying on a quiet timeout.
async function checkFirehose(url, dids, marker) {
  const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/xrpc/com.atproto.sync.subscribeRepos?cursor=0`)
  ws.binaryType = 'arraybuffer'
  const pending = new Set(dids)
  try {
    for await (const [event] of on(ws, 'message', { signal: AbortSignal.timeout(10_000) })) {
      const [header, body] = cborDecodeAll(new Uint8Array(event.data))
      assert.equal(header.op, 1)
      if (header.t === '#identity' && body.did === marker) break
      assert.ok(dids.includes(body.did ?? body.repo))
      if (header.t === '#commit') {
        // Each fresh account has one empty public repo. Even a public
        // write followed by a delete must fail this test.
        assert.equal(body.tooBig, false)
        assert.deepEqual(body.ops, [])
        assert.deepEqual(body.blobs, [])
        assert.ok(pending.delete(body.repo), `Extra public commit for ${body.repo}`)
      } else {
        assert.ok(['#identity', '#account', '#sync'].includes(header.t))
      }
    }
    assert.equal(pending.size, 0, 'Missing public repo creation events')
  } finally {
    ws.close()
  }
}

async function trial() {
  const alice = await account(first, 'alice.test', didResolver)
  const bob = await account(second, 'bob.test2', didResolver)
  const carol = await account(first, 'carol.test', didResolver)
  const room = await createRoom(alice, bob, didResolver, () => network.processAll())
  const { group, space } = room
  await carol.call('org.atgrp.requestJoin', { group }, 'JoinClosed')
  await checkPrivateRoom(room, bob, didResolver, carol)

  const note = await write(alice, space, 'Next book?')
  await network.processAll()
  const question = [alice.did, 'Next book?', undefined]
  assert.deepEqual(await messages(bob, space), [question])
  await write(bob, space, 'Persuasion', note.uri)
  await network.processAll()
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

  await network.processAll()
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
}

const server = spawn('/usr/local/bin/group-host', [], {
  env: {
    PUBLIC_URL: host, PORT: '2600', DATA_DIR: '/tmp/group-host', PLC_URL: network.plc.url,
    HANDLE_DOMAIN: '.groups.test', HANDLE_RESOLVERS: `${first},${second}`, DID_WEB_SCHEME: 'http',
    INVITE_REQUIRED: 'false', PDS_CRAWLERS: '', DNS_SERVERS: '127.0.0.1:1',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const stopped = once(server, 'exit')
try {
  await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(15_000) }),
    stopped.then(() => { throw new Error('Group host stopped before listening') }),
  ])
  server.stdout.resume()
  await trial()
} finally {
  server.kill('SIGTERM')
  await stopped
  await network.close()
}
