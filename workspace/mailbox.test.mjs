import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { test } from 'node:test'
import { mailboxSource } from './mailbox.mjs'

const signal = new AbortController().signal
const item = Buffer.from(JSON.stringify({ address: 'reader@example.invalid', password: 'x'.repeat(8) })).toString('base64')
const key = { read: () => item }
const row = { sender: 'Sample', subject: 'A test', date: null, unread: true }
const response = { messages: [row], total: 2, unread: null, partial: true }

function fakeWorker(reply) {
  return (file, args, options, done) => {
    const stdin = new EventEmitter()
    stdin.end = input => reply({ file, args, options, done, stdin, piped: input === item })
    return { stdin }
  }
}

test('each request pipes one item to a fresh isolated worker and returns only the display fields', async () => {
  let reads = 0
  const calls = []
  const read = mailboxSource({
    key: { read() { reads++; return item } },
    exec: fakeWorker(({ file, args, options, done, piped }) => {
      calls.push({ file, args, options, piped })
      done(null, JSON.stringify({ ...response, extra: 'private', messages: [{ ...row, uid: 99, body: 'private' }] }))
    }),
  })
  for (let i = 0; i < 2; i++) assert.deepEqual(await read(signal), response)
  assert.equal(reads, 2)
  assert.equal(calls.length, 2)
  for (const { file, args, options, piped } of calls) {
    assert.ok(piped)
    assert.equal(file, '/usr/bin/python3')
    assert.deepEqual(args, ['-IB', join(import.meta.dirname, 'mailbox.py')])
    assert.deepEqual(options.env, { PATH: '/usr/bin:/bin' })
    assert.equal(options.cwd, '/')
    assert.equal(options.signal, signal)
    assert.equal(options.killSignal, 'SIGKILL')
    assert.ok(options.timeout > 0 && options.timeout <= 20_000)
    assert.ok(options.maxBuffer > 0 && options.maxBuffer <= 65536)
  }
})

test('missing, invalid and inaccessible items stay distinct; diagnostics never reach the caller', async () => {
  let workers = 0
  const check = read => mailboxSource({ key: { read }, exec() { workers++; throw new Error('private') } })(signal)
  assert.deepEqual(await check(() => null), { error: 'setup' })
  assert.deepEqual(await check(() => ''), { error: 'auth' })
  assert.deepEqual(await check(() => 'x'.repeat(4097)), { error: 'auth' })
  assert.deepEqual(await check(() => { throw new Error('private') }), { error: 'unavailable' })
  assert.equal(workers, 0)

  const run = reply => mailboxSource({ key, exec: fakeWorker(reply) })(signal)
  assert.deepEqual(await run(({ done }) => done(null, '{"error":"auth","detail":"private"}')), { error: 'auth' })
  assert.deepEqual(await run(({ done }) => done(new Error('private'), 'private', 'private')), { error: 'unavailable' })
  assert.deepEqual(await run(({ stdin }) => stdin.emit('error', new Error('private'))), { error: 'unavailable' })
  for (const output of ['private', { error: 'private' }, { ...response, unread: 3 }, { ...response, total: -1 },
    { ...response, total: 10, messages: Array(9).fill(row) },
    ...[{ unread: 'false' }, { date: 'today' }, { sender: 'x'.repeat(121) }, { subject: 'line\nbreak' },
      { subject: 'https://example.invalid' }]
      .map(change => ({ ...response, messages: [{ ...row, ...change }] }))]) {
    assert.deepEqual(await run(({ done }) => done(null, JSON.stringify(output))), { error: 'unavailable' })
  }
})

test('locking cancels a pending Keychain read or worker and discards late replies', async () => {
  const delayed = Promise.withResolvers()
  let workers = 0, reads = 0
  const read = mailboxSource({
    key: { read() { reads++; return delayed.promise } },
    exec: () => { workers++; throw new Error() },
  })
  await assert.rejects(read(AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(reads, 0)
  const first = new AbortController()
  const waiting = read(first.signal)
  first.abort()
  await assert.rejects(waiting, { name: 'AbortError' })
  delayed.resolve(item)
  await Promise.resolve()
  assert.equal(workers, 0)

  const second = new AbortController()
  const started = Promise.withResolvers()
  const fetching = mailboxSource({ key, exec: fakeWorker(started.resolve) })(second.signal)
  const { done, options } = await started.promise
  second.abort()
  assert.ok(options.signal.aborted)
  done(null, JSON.stringify(response))
  await assert.rejects(fetching, { name: 'AbortError' })
})

test('the Python reader speaks only the bounded read-only protocol over mock TLS', () => {
  execFileSync('/usr/bin/python3', ['-IB', join(import.meta.dirname, 'mailbox_tests.py')], {
    cwd: '/', env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000,
  })
})
