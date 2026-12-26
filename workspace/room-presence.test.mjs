import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { roomPresenceSource } from './room-presence.mjs'

const rooms = [
  { label: 'Elm', host: '192.168.0.5', mac: '020000000001' },
  { label: 'Birch', host: '192.168.0.6', mac: '020000000002' },
]
const binding = { access: 'both', rooms }
const packet = [
  { state: 'moving', direction: 'toward', movement: 42, age: 3, mac: 'private' },
  { state: 'unavailable', label: 'private', movement: 99, direction: 'private' },
]
const valid = JSON.stringify(packet) + '\n'
const fakeChild = () => Object.assign(new EventEmitter(), {
  stdin: new PassThrough(), stdout: new PassThrough(), kill: assert.fail,
})

test('Room presence requires exactly two distinct, private, pre-approved targets and an explicit audience', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-presence-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = join(directory, 'room-presence.json')
  const source = () => roomPresenceSource(directory, { start: assert.fail })
  assert.equal(source(), undefined)
  for (const candidate of [
    null, {}, { ...binding, access: 'public' }, { rooms }, { ...binding, port: 6053 },
    { ...binding, rooms: [] }, { ...binding, rooms: [...rooms, rooms[0]] },
    ...[null, ...[{ mac: 'bad' }, { label: 'Bad\nname' }, { label: 'elm' }, { label: ' ' },
      { host: '172.32.2.3' }, { host: '10.1.2.3:80' }, { host: '192.0.2.3' }, { host: 'localhost' },
      { host: '127.0.0.1' }, { host: '::1' }, { port: 6053 }, { token: 'token' },
      { host: rooms[0].host }, { mac: rooms[0].mac }].map(delta => ({ ...rooms[1], ...delta }))]
      .map(other => ({ ...binding, rooms: [rooms[0], other] })),
  ]) {
    writeFileSync(file, JSON.stringify(candidate), { mode: 0o600 })
    assert.equal(source(), undefined)
  }
  writeFileSync(file, JSON.stringify({ ...binding, access: 'local' }))
  const local = source()
  assert.ok(local.available(false))
  assert.equal(local.available(true), false)
  assert.equal(local(new AbortController().signal, true, assert.fail), undefined)
  writeFileSync(file, JSON.stringify(binding))
  assert.equal(local.available(false), false)
  assert.ok(source().available(true))
  chmodSync(file, 0o644)
  assert.equal(source(), undefined)
  rmSync(file)
  writeFileSync(join(directory, 'other'), JSON.stringify(binding), { mode: 0o600 })
  symlinkSync('other', file)
  assert.equal(source(), undefined)
})

test('Room presence shares exactly one pair, has no replay, and rechecks the binding on each frame', async () => {
  const children = [], a = new AbortController(), b = new AbortController(), first = [], second = []
  let config = structuredClone(binding)
  const source = roomPresenceSource(null, {
    readConfig: () => config,
    start(targets) {
      assert.deepEqual(targets, rooms.map(({ host, mac }) => ({ host, mac })))
      const child = fakeChild()
      children.push(child)
      return child
    },
  })
  assert.equal(source(AbortSignal.abort(), true, assert.fail), undefined)
  assert.equal(children.length, 0)
  const local = source(a.signal, false, row => first.push(row))
  const [child] = children
  child.stdout.write(valid.slice(0, 10))
  assert.equal(first.length, 0)
  child.stdout.write(valid.slice(10))
  const remote = source(b.signal, true, row => second.push(row))
  assert.equal(children.length, 1)
  assert.equal(second.length, 0)
  child.stdout.write(valid + valid)
  assert.equal(first.length, 2)
  assert.equal(second.length, 1)
  assert.deepEqual(second[0], first[1])
  assert.deepEqual(second[0].rooms, [
    { label: 'Elm', state: 'moving', direction: 'toward', movement: 42, age: 3 },
    { label: 'Birch', state: 'unavailable' },
  ])
  assert.doesNotMatch(JSON.stringify(first), /private|192\.168\.|02000000/)
  a.abort()
  await local
  assert.equal(child.stdin.writableEnded, false)
  child.stdout.write(valid)
  assert.equal(first.length, 2)
  assert.equal(second.length, 2)
  config.rooms[0].mac = '020000000004'
  child.stdout.write(valid)
  await remote
  assert.equal(second.length, 2)
  assert.equal(child.stdin.writableEnded, true)
  assert.equal(source.available(false), false)
  config = structuredClone(binding)
  const next = source(b.signal, true, row => second.push(row))
  child.stdout.write(valid)
  child.emit('close')
  assert.equal(children.length, 2)
  assert.equal(second.length, 2)
  b.abort()
  await next
  assert.equal(children[1].stdin.writableEnded, true)
  children[1].emit('close')
})

test('Room presence strips stale, unexpected and contradictory values independently', async () => {
  const child = fakeChild(), frames = []
  const source = roomPresenceSource(null, { readConfig: () => binding, start: () => child })
  const pending = source(new AbortController().signal, false, frame => {
    frames.push(frame.rooms)
    return frames.length < 3
  })
  for (const rows of [
    [{ state: 'clear', age: 24 }, { state: 'still', age: 0, direction: 'toward', movement: -1 }],
    [{ state: 'mystery', age: 0 }, { state: 'present', age: 1, movement: 101 }],
    [{ state: 'clear', movement: 51, age: 1 }, { state: 'unknown', age: 10, direction: 'away' }],
  ]) child.stdout.write(JSON.stringify(rows) + '\n')
  await pending
  assert.deepEqual(frames, [
    [{ label: 'Elm', state: 'unavailable' }, { label: 'Birch', state: 'still', age: 0 }],
    [{ label: 'Elm', state: 'unavailable' }, { label: 'Birch', state: 'present', age: 1 }],
    [{ label: 'Elm', state: 'clear', age: 1 }, { label: 'Birch', state: 'unknown', age: 10 }],
  ])
  assert.equal(child.stdin.writableEnded, true)
  child.emit('close')
})

test('Room presence stops on malformed, stalled or failed readers', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const fail of [
    child => child.stdout.write('invalid\n'), child => child.stdout.write('[]\n'),
    child => child.stdout.write('x'.repeat(4097)), child => child.emit('error', new Error('private')),
    child => child.stdout.emit('error', new Error('private')), () => t.mock.timers.tick(8001),
  ]) {
    const child = fakeChild()
    const source = roomPresenceSource(null, { readConfig: () => binding, start: () => child })
    const pending = source(new AbortController().signal, false, assert.fail)
    fail(child)
    await pending
    assert.equal(child.stdin.writableEnded, true)
    child.emit('close')
  }
})
