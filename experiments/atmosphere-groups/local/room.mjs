import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  account, admins, checkPrivateRoom, checkRule, createRoom, directory, host, messages, write,
} from './reading-room.mjs'

// Explicit, one-time setup. Starting the services never creates a member,
// restores a role or rewrites an existing group.
const mode = process.argv[2]
assert.ok(['setup', 'check'].includes(mode), 'Usage: node room.mjs setup|check')
const pds = 'http://localhost:2583'
const plc = directory('http://localhost:2582')
const path = '/data/reading-room.json'
const create = mode === 'setup' && !existsSync(path)
if (!create && !existsSync(path)) throw new Error('Run node room.mjs setup first')

async function member(handle) {
  const file = `/data/${handle}.password`
  if (create) {
    writeFileSync(file, randomBytes(15).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 })
  }
  return account(pds, handle, plc, { password: readFileSync(file, 'utf8').trim(), create })
}

const alice = await member('alice.test')
const bob = await member('bob.test')
if (create) {
  const room = await createRoom(alice, bob, plc)
  const note = await write(alice, room.space, 'Next book?')
  await write(bob, room.space, 'Persuasion', note.uri)
  writeFileSync(path, JSON.stringify({ ...room, alice: alice.did, bob: bob.did, note: note.uri }),
    { flag: 'wx', mode: 0o600 })
}

// Compare fresh sessions and directory lookups with the original identifiers.
const room = JSON.parse(readFileSync(path, 'utf8'))
assert.equal(alice.did, room.alice)
assert.equal(bob.did, room.bob)
const doc = await plc.resolve(room.group)
assert.ok(doc.alsoKnownAs.includes('at://reading.groups.test'))
assert.equal(doc.service.find(s => s.id.endsWith('#atproto_pds')).serviceEndpoint, host)
await checkPrivateRoom(room, bob, plc)
assert.deepEqual(await admins(bob, room.group), [alice.did])
await checkRule(bob, room)
const expected = [[alice.did, 'Next book?', undefined], [bob.did, 'Persuasion', room.note]].sort()
for (const viewer of [alice, bob]) assert.deepEqual(await messages(viewer, room.space), expected)
console.log(`alice.test (admin): ${alice.did}\nbob.test (member): ${bob.did}\nreading.groups.test: ${room.group}`)
console.log('Verified both logins, the local DID directory, roles, group rule and both members’ messages.')
