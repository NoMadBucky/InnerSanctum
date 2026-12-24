import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
  for (let code = 10; code <= 17; code++) {
    const error = Object.assign(new Error('private'), { code })
    assert.deepEqual(await run(({ done }) => done(error, JSON.stringify(response), 'private')), { error: 'unavailable' })
  }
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

// The copies can only import the fake Keychain and launch the fake Python
// worker. A separate pipe makes even a caught, unexpected key read observable.
function mailboxCheck(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sanctum-mailbox-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'mailbox-check.mjs')
  copyFileSync(join(import.meta.dirname, 'mailbox-check.mjs'), file)
  copyFileSync(join(import.meta.dirname, 'mailbox.mjs'), join(dir, 'reader.mjs'))
  writeFileSync(join(dir, 'keychain.mjs'), `
    import { writeSync } from 'node:fs'
    export function passwordItem(service, account) {
      return { async read(options) {
        writeSync(3, 'read ' + service + ' ' + account + ' interactive=' + options?.interactive + '\\n')
        if (process.env.STORED === 'denied') throw new Error('private Keychain diagnostic')
        if (process.env.STORED === 'missing') return null
        return ${JSON.stringify(item)}
      } }
    }
  `)
  writeFileSync(join(dir, 'mailbox.mjs'), `
    import { writeSync } from 'node:fs'
    import { mailboxSource as reader } from './reader.mjs'
    export function mailboxSource({ key, exec }) {
      if (process.env.WORKER !== undefined) return reader({
        key,
        exec(file, args, options, done) {
          if (process.env.WORKER === 'timeout') options.timeout = 100
          return exec(file, args, options, done)
        },
      })
      return async signal => {
        signal.throwIfAborted()
        const value = await key.read()
        writeSync(3, 'inbox ' + value + '\\n')
        if (process.env.REPLY === 'throw') throw new Error('private reader diagnostic')
        return JSON.parse(process.env.REPLY)
      }
    }
  `)
  return (args, status, calls, { input = item, stored = 'present', reply = response, worker } = {}) => {
    const output = reply === 'throw' ? 'throw' : JSON.stringify(reply)
    if (worker !== undefined) writeFileSync(join(dir, 'mailbox.py'), `
import sys, time
assert sys.argv[1:] == ["--check"]
assert sys.stdin.read() == ${JSON.stringify(item)}
print("private worker diagnostic", file=sys.stderr)
print(${JSON.stringify(output)})
${worker === 'timeout' ? 'time.sleep(2)' : `sys.exit(${worker})`}
`)
    const child = spawnSync(process.execPath, [file, ...args], {
      cwd: dir, input, encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
      env: { STORED: stored, REPLY: output, WORKER: worker },
    })
    assert.ifError(child.error)
    assert.equal(child.stdout, '')
    assert.equal(child.stderr, '')
    assert.equal(child.status, status)
    assert.equal(child.output[3], calls)
  }
}

const keyRead = 'read local.innersanctum.workspace.mailbox personal-imap interactive=true\n'
const inboxRead = `inbox ${item}\n`

test('before checks the supplied item without reading Keychain; after requires an exact match', t => {
  const check = mailboxCheck(t)
  check(['before'], 0, inboxRead, { stored: 'denied' })
  check(['after'], 0, keyRead + inboxRead, { reply: { messages: [], total: 0, unread: 0 } })
  const other = Buffer.from(JSON.stringify({
    address: 'reader@example.invalid', password: 'y'.repeat(8),
  })).toString('base64')
  check(['after'], 1, keyRead, { input: other })
  check(['after'], 1, keyRead, { input: item + '\n' })
  check(['after'], 1, keyRead, { stored: 'missing' })
  check(['after'], 1, keyRead, { stored: 'denied' })
})

test('malformed mailbox check arguments and out-of-bounds input fail before any read', t => {
  const check = mailboxCheck(t)
  for (const args of [[], ['unknown'], ['after', 'extra']]) check(args, 2, '')
  for (const mode of ['before', 'after']) {
    check([mode], 2, '', { input: '' })
    check([mode], 2, '', { input: 'x'.repeat(4097) })
  }
  const input = 'x'.repeat(4096)
  check(['before'], 3, `inbox ${input}\n`, { input, reply: { error: 'auth' } })
})

test('mailbox checks report authentication and reader failures only through exit status', t => {
  const check = mailboxCheck(t)
  for (const mode of ['before', 'after']) {
    const calls = mode === 'before' ? inboxRead : keyRead + inboxRead
    check([mode], 3, calls, { reply: { error: 'auth' } })
    check([mode], 1, calls, { reply: { error: 'setup' } })
    check([mode], 1, calls, { reply: { error: 'unavailable' } })
    check([mode], 1, calls, { reply: { messages: 'invalid' } })
    check([mode], 1, calls, { reply: 'throw' })
  }
})

test('the companion forwards only setup phases and suppresses both worker streams', t => {
  const check = mailboxCheck(t)
  for (const mode of ['before', 'after']) {
    const calls = mode === 'before' ? '' : keyRead
    check([mode], 0, calls, { worker: 0 })
    check([mode], 3, calls, { worker: 0, reply: { error: 'auth', detail: 'private' } })
    for (let phase = 10; phase <= 17; phase++) {
      // A nonzero worker exit takes precedence even over valid JSON on stdout.
      check([mode], phase, calls, { worker: phase })
    }
    check([mode], 18, calls, { worker: 'timeout' })
    for (const worker of [3, 9, 18, 20]) check([mode], 19, calls, { worker })
    check([mode], 20, calls, { worker: 0, reply: { messages: 'private' } })
  }
})
