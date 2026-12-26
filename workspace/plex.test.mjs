import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, get } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { plexSource } from './plex.mjs'

const config = { host: '192.168.1.21', certificate: 'a'.repeat(32), machine: 'b'.repeat(40), access: 'both' }
const name = `192-168-1-21.${config.certificate}.plex.direct`
const signal = new AbortController().signal
const token = 'example-token-never-return'
const identity = { machineIdentifier: config.machine, claimed: true, friendlyName: 'Private server' }
const scheduled = '/media/subscriptions/scheduled'
const directory = t => {
  const folder = mkdtempSync(join(tmpdir(), 'sanctum-dvr-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

// Test real HTTPS with a disposable certificate. The only connection the
// fixture can make is to its own loopback server, including negative tests.
async function fixture(t, access = 'both') {
  const folder = directory(t)
  const key = join(folder, 'test.key'), cert = join(folder, 'test.crt')
  execFileSync('/usr/bin/openssl', ['req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1',
    '-subj', `/CN=${name}`, '-keyout', key, '-out', cert], { stdio: 'ignore' })
  const pem = readFileSync(cert)
  const f = { config: { ...config, access }, calls: [], reads: 0, identity, schedule: { size: 0 }, token }
  const server = createServer({ key: readFileSync(key), cert: pem }, (req, res) => {
    f.calls.push([req.url, req.headers['x-plex-token']])
    assert.equal(req.socket.servername, name)
    assert.equal(req.method, 'GET')
    assert.equal(req.headers.accept, 'application/json')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (f.reply) return f.reply(req.url, res)
    res.end(JSON.stringify({ MediaContainer: req.url === '/identity' ? f.identity : f.schedule }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  f.source = plexSource(null, {
    readConfig: () => f.config,
    connect(options, ready) {
      assert.equal(options.hostname, name)
      assert.equal(options.port, 32400)
      assert.equal(options.agent, false)
      assert.equal(options.rejectUnauthorized, true)
      return get({ ...options, ca: f.untrusted ? [] : pem, port: server.address().port,
        lookup(host, opts, done) {
          options.lookup(host, opts, (error, ip, family) => {
            if (error) return done(error)
            assert.equal(ip, config.host)
            assert.equal(family, 4)
            queueMicrotask(() => done(null, '127.0.0.1', 4))
          })
        },
      }, ready)
    },
    key(machine) {
      assert.equal(machine, config.machine)
      return { read: async job => {
        assert.ok(job instanceof AbortSignal)
        f.reads++
        f.beforeToken?.()
        return f.token
      } }
    },
  })
  return f
}

test('Plex requires an owner-only file, specific TLS identity and explicit private audience', t => {
  const folder = directory(t)
  const file = join(folder, 'plex.json')
  const open = () => plexSource(folder, { key: assert.fail, connect: assert.fail })
  assert.equal(open(), undefined)
  for (const change of [{ access: 'remote' }, { token }, { machine: 'short' }, { certificate: 'x'.repeat(32) },
    { certificate: config.certificate + '.example' }, { port: 32400 }, ...['bad', '127.0.0.1', '100.64.0.1',
      '10.1.1.1:32400', '172.32.0.1', '192.168.1.1/', '0.0.0.0', '169.254.1.1'].map(host => ({ host }))]) {
    writeFileSync(file, JSON.stringify({ ...config, ...change }), { mode: 0o600 })
    assert.equal(open(), undefined)
  }
  writeFileSync(file, JSON.stringify(config))
  const source = open()
  assert.ok(source.available(false) && source.available(true))
  assert.equal(source.available(), false)
  chmodSync(file, 0o644)
  assert.equal(source.available(false), false)
  assert.equal(open(), undefined)
  rmSync(file)
  writeFileSync(join(folder, 'other'), JSON.stringify(config), { mode: 0o600 })
  symlinkSync('other', file)
  assert.equal(open(), undefined)
})

test('Plex checks identity without a token, then returns only sorted recording times and counts', async t => {
  const f = await fixture(t)
  const start = Math.floor(Date.now() / 1000) + 300
  const rows = [6, 2, 5, 3, 4, 1].map(i => ({
    status: 'scheduled', mediaIndex: 1, user: 'private viewer',
    Metadata: { title: 'Private title', Media: [{ beginsAt: start }, { beginsAt: String(start + i), Part: [{ key: '/secret' }] }] },
  }))
  rows.push({ status: 'inprogress' }, { status: 'paused' }, { status: 'error' }, { status: 'complete' },
    { status: 'scheduled', Metadata: { Media: [{ beginsAt: start }] } }, { status: 'unknown' },
    { status: 'scheduled', Metadata: { Media: [{ beginsAt: start }, { beginsAt: start + 1 }] } },
    { status: 'scheduled', Metadata: { Media: [{ beginsAt: '1' }] } }, { status: 'scheduled' })
  f.schedule = { size: rows.length, MediaGrabOperation: rows }
  const before = Date.now()
  const result = await f.source(signal, true)
  assert.ok(result.checked >= before && result.checked <= Date.now())
  assert.deepEqual(result, { checked: result.checked, recording: 1, issues: 2, uncertain: 4,
    upcoming: 7, starts: [0, 1, 2, 3, 4].map(n => (start + n) * 1000) })
  f.schedule = { size: 0 }
  const empty = await f.source(signal, false)
  assert.deepEqual(empty, { checked: empty.checked, recording: 0, issues: 0, uncertain: 0, upcoming: 0, starts: [] })
  assert.deepEqual(f.calls, [['/identity', undefined], [scheduled, token], ['/identity', undefined], [scheduled, token]])
  assert.equal(f.reads, 2)
})

test('Plex rejects an untrusted server, changed binding and missing or malformed secrets before any credentialed read', async t => {
  const f = await fixture(t, 'local')
  assert.equal(await f.source(signal, true), undefined)
  const original = f.config
  for (const change of [config, { ...original, machine: 'c'.repeat(40) }, { ...original, certificate: 'd'.repeat(32) }, null]) {
    f.config = change
    assert.equal(await f.source(signal, false), undefined)
  }
  f.config = original
  f.untrusted = true
  await assert.rejects(f.source(signal, false))
  assert.deepEqual(f.calls, [])
  f.untrusted = false
  for (const wrong of [{ ...identity, claimed: false }, { ...identity, machineIdentifier: 'd'.repeat(40) }, null]) {
    f.identity = wrong
    await assert.rejects(f.source(signal, false))
  }
  assert.equal(f.reads, 0)
  f.identity = identity
  for (const secret of [null, 'short', token + '\r\nX-Test: bad', 'X'.repeat(2049)]) {
    f.token = secret
    await assert.rejects(f.source(signal, false))
  }
  f.token = token
  f.beforeToken = () => { f.config = null }
  assert.equal(await f.source(signal, false), undefined)
  assert.ok(f.calls.every(([path, auth]) => path === '/identity' && auth === undefined))
})

test('Plex fails closed on partial, oversized and malformed schedules, redirects, changed access and abort', async t => {
  const f = await fixture(t)
  for (const bad of [{}, { size: 2, MediaGrabOperation: [] }, { size: 0, totalSize: 1 }, { size: 1 }, null,
    { size: 0, MediaGrabOperation: null }, { size: 0, offset: 1 }]) {
    f.schedule = bad
    await assert.rejects(f.source(signal, false))
  }
  const reply = callback => {
    f.reply = (path, res) => path === '/identity' ? res.end(JSON.stringify({ MediaContainer: identity })) : callback(res)
  }
  for (const reject of [
    res => res.writeHead(302, { Location: '/private' }).end(), res => res.writeHead(401).end(),
    res => res.writeHead(206).end('{}'), res => res.writeHead(200, { 'Content-Type': 'text/html' }).end(),
    res => res.end('x'.repeat(4_194_305)), res => res.end('{'),
    res => res.writeHead(200, { 'Content-Range': 'items 0-0/2' }).end('{"MediaContainer":{"size":0}}'),
    res => res.writeHead(200, { 'X-Plex-Container-Total-Size': '1' }).end('{"MediaContainer":{"size":0}}'),
    res => res.writeHead(200, { 'X-Plex-Container-Start': '2' }).end('{"MediaContainer":{"size":0}}'),
  ]) {
    reply(reject)
    await assert.rejects(f.source(signal, true))
  }
  const job = new AbortController()
  reply(res => { res.write('{'); job.abort() })
  await assert.rejects(f.source(job.signal, false), { name: 'AbortError' })
  reply(res => { f.config = null; res.end('{"MediaContainer":{"size":0}}') })
  assert.equal(await f.source(signal, true), undefined)
  assert.ok(f.calls.every(([path]) => path === '/identity' || path === scheduled))
})
