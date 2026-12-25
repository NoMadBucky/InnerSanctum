import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync,
  rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { test } from 'node:test'
import { dashboardFinance, financeSource, pinnedReader, validFinanceSettings } from '../finance.mjs'
import { savePrivateJSON } from '../preferences.mjs'
import { archiveFiles, backup, seal, withArchive } from './backup.mjs'
import { choose, connect, connection, disconnect, renewReader, requireUnlinked, selectAccounts } from './connection.mjs'
import { lastBackup, newCredentials, parse } from './manage.mjs'
import { checkPorts, createGateway, editorConfig, exclusive, identity, localTarget, privateDirectory, removeRehearsal, testTarget, validState } from './service.mjs'

const scratch = t => {
  const path = mkdtempSync(join(realpathSync(tmpdir()), 'sanctum-finance-test-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  return path
}
const hex = (n = 32) => randomBytes(n).toString('hex')
const state = () => ({ id: hex(16), phase: 'ready', version: 1, zone: 'America/Chicago',
  keys: { FINANCE_DB: hex(), FINANCE_SECRET: hex(64), FINANCE_PRIMARY: hex(), FINANCE_DETERMINISTIC: hex(), FINANCE_SALT: hex() } })
const key = hex()
const id = randomUUID()
const tls = { skip: !existsSync('/usr/bin/openssl') }

function fixture(t) {
  const base = scratch(t)
  const target = testTarget(base)
  mkdirSync(target.workspace, { mode: 0o700 })
  mkdirSync(target.directory, { mode: 0o700 })
  savePrivateJSON(target.directory, 'instance.json', state())
  return identity(target)
}

async function serve(t, app, handler) {
  const directory = join(app.target.directory, 'gateway')
  createGateway(directory)
  const server = createServer({ cert: app.certificate(), key: readFileSync(join(directory, 'reader.key')) }, handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const { port } = server.address()
  app.ports = () => [0, port]
  return port
}

test('Finance operator: commands require explicit targets, never accept credentials, and cannot remove the persistent project', () => {
  assert.equal(parse([]).action, 'help')
  assert.equal(parse(['install', '--empty-household']).action, 'install')
  assert.deepEqual(parse(['connect', '--local']), { action: 'connect', access: 'local' })
  assert.deepEqual(parse(['connect', '--both']), { action: 'connect', access: 'both' })
  assert.deepEqual(parse(['renew']), { action: 'renew' })
  assert.equal(parse(['recover', '--new', '/private/example']).path, '/private/example')
  for (const invalid of [['install'], ['install', '--all'], ['connect'], ['connect', '--public'], ['disconnect', 'other'],
    ['select', id], ['renew', key], ['status', '--verbose'], ['backup', key], ['recover', '/private/example'], ['check-backup', '--key', key],
    ['recover', '--new', '/private/example', key], ['delete'], ['down'], ['stop', '--volumes']]) {
    assert.throws(() => parse(invalid), error => /Unknown command/.test(error.message) && !error.message.includes(key))
  }
  assert.throws(() => removeRehearsal(localTarget()), /Only a temporary/)
  assert.throws(() => removeRehearsal({ project: 'is-finance-test-1234567890abcdef-extra' }), /Only a temporary/)
})

test('Finance operator: separate add-only owner and recovery credentials, existing items and readback failures stop setup', async () => {
  const item = initial => {
    let secret = initial
    return { has: () => !!secret, add(value) { assert.equal(secret, undefined); secret = value }, read: () => secret }
  }
  const items = { owner: item(), recovery: item() }
  const { key, password } = await newCredentials(items)
  assert.match(password, /^[\w][\w-]{42}$/)
  assert.match(key, /^[a-f0-9]{64}$/)
  assert.equal(items.owner.read(), password)
  assert.equal(items.recovery.read(), key)
  await assert.rejects(newCredentials(items), /already exist/)
  const existing = { owner: item(), recovery: item('already stored') }
  await assert.rejects(newCredentials(existing), /already exist/)
  assert.equal(existing.owner.has(), false)
  await assert.rejects(newCredentials({ owner: item(), recovery: { ...item(), read: () => 'wrong' } }), /Keychain/)
})

test('Finance editor: opt in to one host and user, preserving the local gateway and reader', () => {
  const host = 'test-mac.example.ts.net', login = 'owner@example.invalid'
  assert.deepEqual(parse(['editor', '--local']), { action: 'editor' })
  assert.deepEqual(parse(['editor', '--private', host]), { action: 'editor', host })
  for (const value of ['', 'localhost', '127.0.0.1', '*.example.ts.net', `${host}:42`, `https://${host}`, `${host}/`, `${host}\n`]) {
    assert.throws(() => parse(['editor', '--private', value]))
    assert.throws(() => editorConfig({ host: value, login }))
  }
  for (const value of ['foo bar', 'x";', '$host', '', '\n', null, 'a'.repeat(161)]) {
    assert.throws(() => editorConfig({ host, login: value }))
  }
  const output = editorConfig({ host, login })
  assert(output.includes(readFileSync(join(import.meta.dirname, 'gateway.conf'), 'utf8').trimEnd().slice(0, -1)))
  assert(output.includes(`if ($http_tailscale_user_login != "${login}")`))
  assert(output.includes(`if ($http_host != "${host}:8767")`))
  assert.doesNotMatch(output, /@@|0\.0\.0\.0/)
})

test('Finance editor: the remote link requires a separate matching editor and both dashboard listeners', tls, async t => {
  const app = fixture(t), host = 'test-mac.example.ts.net'
  const port = await serve(t, app, (request, response) => response.end('ready'))
  const directory = app.target.workspace
  const read = (tailnet, remote = true) => financeSource({ directory, remote, tailnet, readerPort: port })?.(0, new AbortController().signal)
  await connect(app, 'both')
  assert.equal((await read(host)).remoteEditor, undefined)
  app.rails = () => ({ revoked: true })
  disconnect(app)
  app.editor = { host, login: 'owner@example.invalid' }
  await connect(app, 'local')
  assert.equal(connection(app).managed.editor, undefined)
  assert.equal(await read(host), undefined)
  disconnect(app)
  await connect(app, 'both')
  const config = connection(app)
  assert.equal(config.managed.editor, host)
  assert(!validFinanceSettings({ ...config, managed: { ...config.managed, access: 'local' } }))
  assert(!validFinanceSettings({ ...config, managed: { ...config.managed, editor: 'example.com' } }))
  assert.equal((await read('other.example.ts.net')).remoteEditor, undefined)
  const result = await read(host)
  assert.equal(result.remoteEditor, true)
  assert.equal(result.localEditor, undefined)
  assert(!JSON.stringify(result).includes(host) && !JSON.stringify(result).includes(app.editor.login))
  assert.equal((await read(host, false)).localEditor, true)
  assert.equal((await read(host, false)).remoteEditor, undefined)
})

test('Finance operator: protect installation identity, exclusive operations and owner-only files', async t => {
  const app = fixture(t), { directory, workspace } = app.target
  assert(validState(app.state))
  for (const change of [{ id: 'xyz' }, { phase: 'live' }, { zone: '../../data' }, { version: 2 },
    { keys: { ...app.state.keys, FINANCE_DB: '' } }, { keys: { ...app.state.keys, PATH: '/other' } }]) {
    assert.equal(validState({ ...app.state, ...change }), false)
  }
  await assert.rejects(exclusive(directory, async () => {
    await assert.rejects(exclusive(directory, assert.fail), /in progress/)
    throw new Error('interrupted')
  }), /interrupted/)
  assert.equal(await exclusive(directory, () => 4), 4)
  const alias = join(directory, 'alias')
  symlinkSync(workspace, alias)
  assert.throws(() => privateDirectory(alias), /private/)
  savePrivateJSON(workspace, 'sure.json', { key, accounts: [{ id }] })
  assert.equal(dashboardFinance(workspace).available(false), false)
  assert.equal(financeSource({ directory: workspace }), undefined)
  assert.throws(() => requireUnlinked(app.target), /Existing/)
  assert.throws(() => connection(app), /another installation/)
  chmodSync(join(workspace, 'sure.json'), 0o644)
  assert.throws(() => disconnect(app), /unsafe/)
  assert(existsSync(join(workspace, 'sure.json')))
  chmodSync(directory, 0o755)
  assert.throws(() => identity(app.target), /private/)
})

test('Finance operator: choose numbers in order, sanitize terminal text and require approval for scope or changed labels', async () => {
  const second = randomUUID()
  const list = { accounts: [[id, 'Cash\u001b[2J', 'Depository'], [second, 'Car', 'Vehicle']] }
  const previous = { accounts: [{ id, owner: 'Joint', source: 'CSV' }], managed: { access: 'local' }, upcoming: true }
  const output = []
  const ask = (...answers) => choose(list, previous, () => answers.shift(), line => output.push(line))
  assert.equal(await ask(''), null)
  for (const numbers of ['0', '2, 2', '3', 'abc', '1,', '1.1', '01', '+1']) await assert.rejects(ask(numbers), /different numbers/)
  await assert.rejects(ask('1', 'a'.repeat(65)), /valid verification/)
  await assert.rejects(ask('1', '', '', '2025-02-29'), /valid verification/)
  await assert.rejects(ask('1', '', '', '9999-01-01'), /valid verification/)
  assert.equal(await ask('1', '', '', '', '', '', 'no'), null)
  assert.deepEqual(await ask('2, 1', 'Alex', 'Estimate', '2024-02-29', '', '-', '', 'yes', '', 'SELECT'), {
    accounts: [{ id: second, owner: 'Alex', source: 'Estimate', through: '2024-02-29' }, { id, owner: 'Joint' }],
    netWorthHistory: true, upcoming: true,
  })
  assert.match(output.join('\n'), /localhost, including remembered browsers/)
  assert(!output.join('\n').includes(id) && !output.join('\n').includes('\u001b'))
})

test('Finance operator: TLS pin, empty connection, restricted audience, rollback, concurrent removal and offline disconnect', tls, async t => {
  const app = fixture(t)
  const { workspace } = app.target, filename = join(workspace, 'sure.json')
  const calls = []
  let fail = false, remove = false
  const port = await serve(t, app, (request, response) => {
    const { pathname } = new URL(request.url, 'https://127.0.0.1/')
    calls.push([request.method, pathname, request.headers['x-api-key']])
    if (pathname === '/up') return response.end('ready')
    response.setHeader('Content-Type', 'application/json')
    if (fail) return response.writeHead(401).end()
    if (pathname === `/api/v1/accounts/${id}`) {
      return response.end(JSON.stringify({ id, name: 'Vehicle', currency: 'USD', classification: 'asset',
        status: 'active', account_type: 'vehicle', balance_cents: 10000, exclude_from_reports: false }))
    }
    if (remove) rmSync(filename)
    response.end(JSON.stringify({ transactions: [], pagination: { page: 1, per_page: 100, total_count: 0, total_pages: 1 } }))
  })
  await assert.rejects(checkPorts([port]), /unavailable/)
  const other = fixture(t)
  createGateway(join(other.target.directory, 'gateway'))
  await assert.rejects(pinnedReader(other.certificate(), port)('/up', { headers: { 'X-Api-Key': key } }))
  assert.throws(() => pinnedReader(app.certificate() + other.certificate()))
  const dashboard = dashboardFinance(workspace)
  assert.equal(dashboard.available(false), false)
  await connect(app, 'local')
  await assert.rejects(renewReader(app), /Select accounts/)
  assert.equal(dashboard.available(false), true)
  assert.equal(dashboard.available(true), false)
  assert.equal(await dashboard(0, new AbortController().signal, 1, true), undefined)
  assert.deepEqual(calls, [['GET', '/up', undefined]])
  const previous = connection(app)
  for (const managed of [{ apiKey: key }, { access: 'global' }, { certificate: 'invalid' }, { id: [] }]) {
    assert(!validFinanceSettings({ ...previous, managed: { ...previous.managed, ...managed } }))
  }
  await assert.rejects(connect(app, 'both'), /already linked/)
  const issued = []
  app.rails = action => {
    issued.push(action)
    if (action === 'select') return { apiKey: key, created: true, expires: '2027-03-15' }
    return { revoked: true }
  }
  const choices = { accounts: [{ id }] }
  await assert.rejects(selectAccounts(app, previous, { accounts: [{ id, through: '9999-01-01' }] }))
  assert.deepEqual(issued, [])
  fail = true
  await assert.rejects(selectAccounts(app, previous, choices))
  assert.deepEqual(issued, ['select', 'revoke'])
  assert.deepEqual(connection(app), previous)
  fail = false
  await selectAccounts(app, previous, choices)
  assert.equal(statSync(filename).mode & 0o777, 0o600)
  const read = financeSource({ directory: workspace, readerPort: port })
  const data = await read(0, new AbortController().signal)
  assert.equal(data.netWorth, 10000)
  assert.equal(data.localEditor, true)
  assert(calls.slice(1).every(([method, path, token]) => method === 'GET' && path.startsWith('/api/v1/') && token === key))
  assert(!JSON.stringify(data).includes(key) && !JSON.stringify(data).includes(id))
  const active = connection(app)
  const replacement = hex()
  const retired = []
  app.rails = (action, request) => {
    if (action === 'select') {
      assert.deepEqual(request, { accounts: [id], apiKey: key, renew: true })
      return { apiKey: replacement, created: true, expires: '2027-05-01' }
    }
    retired.push([action, request.apiKey, connection(app).managed.apiKey])
    return { revoked: true, retained: true }
  }
  fail = true
  await assert.rejects(renewReader(app))
  assert.deepEqual(connection(app), active)
  assert.deepEqual(retired, [['revoke', replacement, key]])
  fail = false
  assert.equal(await renewReader(app), '2027-05-01')
  assert.deepEqual(connection(app), { ...active, managed: { ...active.managed, apiKey: replacement } })
  assert.deepEqual(retired.at(-1), ['retain', replacement, replacement])
  assert.equal(calls.at(-1)[2], replacement)
  remove = true
  await assert.rejects(read(0, new AbortController().signal), /Incomplete household/)
  assert.equal(dashboard.available(false), false)
  await connect(app, 'both')
  assert(dashboard.available(true))
  const remote = financeSource({ directory: workspace, readerPort: port, remote: true })
  assert.equal((await remote(0, new AbortController().signal)).localEditor, undefined)
  app.rails = () => { throw new Error('Offline') }
  assert.throws(() => disconnect(app), /Offline/)
  assert.equal(existsSync(filename), false)
})

test('Finance backups: authenticate every part before use, including multi-chunk files, key, name, ID and permissions', async t => {
  const app = fixture(t)
  const id = '2026-12-24T110000Z-0123456789abcdef'
  const directory = join(app.target.directory, 'backups', id)
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const manifest = { format: 'Inner Sanctum Finance backup 1', id, reader: null, state: app.state, counts: { uploads: 1 } }
  const data = Buffer.concat([Buffer.from('sensitive-receipt'), randomBytes(300_000)])
  await seal(directory, id, 'manifest', key, [Buffer.from(JSON.stringify(manifest))])
  for (const name of ['database', 'uploads', 'queue']) {
    await seal(directory, id, name, key, [data.subarray(0, 105_000), data.subarray(105_000)])
    const file = join(directory, name + '.enc')
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.equal(readFileSync(file).includes('sensitive-receipt'), false)
  }
  await assert.rejects(seal(directory, id, 'uploads', key, [data]), /EEXIST/)
  await withArchive(directory, key, async (saved, parts) => {
    assert.deepEqual(saved, manifest)
    for (const part of ['database', 'uploads', 'queue']) assert.deepEqual(await buffer(parts[part].decrypt()), data)
  })
  const never = () => { throw new Error('unexpected recovery') }
  const refused = (path = directory, secret = key) => assert.rejects(withArchive(path, secret, never),
    error => error.message !== 'unexpected recovery')
  await refused(directory, hex())
  const uploads = join(directory, 'uploads.enc')
  const encrypted = readFileSync(uploads)
  for (const offset of [0, 120_000, encrypted.length - 1]) {
    const altered = Buffer.from(encrypted)
    altered[offset] ^= 1
    writeFileSync(uploads, altered)
    await refused()
  }
  writeFileSync(uploads, readFileSync(join(directory, 'queue.enc')))
  await refused()
  writeFileSync(uploads, encrypted)
  chmodSync(uploads, 0o644)
  await refused()
  chmodSync(uploads, 0o600)
  linkSync(uploads, join(directory, 'duplicate'))
  await refused()
  rmSync(join(directory, 'duplicate'))
  const moved = directory.replace('110000', '120000')
  renameSync(directory, moved)
  await refused(moved)
  renameSync(moved, directory)
  assert.equal(lastBackup(app), undefined)
  const stamp = { backup: id, instance: app.state.id, files: archiveFiles(directory) }
  savePrivateJSON(app.target.directory, 'last-verified.json', { ...stamp, instance: hex(16) })
  assert.equal(lastBackup(app), undefined)
  savePrivateJSON(app.target.directory, 'last-verified.json', stamp)
  assert.equal(lastBackup(app), id)
  writeFileSync(uploads, Buffer.from(encrypted).fill(0, 12, 15))
  assert.equal(lastBackup(app), undefined)
  rmSync(uploads)
  assert.equal(lastBackup(app), undefined)
  await refused()
  symlinkSync(join(directory, 'database.enc'), uploads)
  assert.equal(lastBackup(app), undefined)
  await refused()
})

test('Finance backups: a failed upload check resumes the original writers without marking a backup complete', async t => {
  const app = fixture(t), calls = []
  app.verify = () => calls.push('verify')
  app.stop = (...names) => calls.push(names)
  app.up = () => calls.push('restart')
  app.rails = () => { throw new Error('invalid upload') }
  await assert.rejects(backup(app, key), /invalid upload/)
  assert.deepEqual(calls, ['verify', ['gateway', 'web'], ['worker'], 'restart'])
  assert.equal(lastBackup(app), undefined)
})
