import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import WebSocket, { WebSocketServer } from 'ws'
import { homeAssistantSource, homePath } from './home-assistant.mjs'

const config = { host: '192.168.0.47', access: 'local' }
const signal = new AbortController().signal
const hello = JSON.stringify({ type: 'auth_required', ha_version: '2026.5.3', extra: 'private diagnostic' })

// Exercise the actual upgrade, DNS callback, frame limits and shutdown on
// loopback. Neither the operating system resolver nor a LAN device is used.
async function green(t, access = 'local', routing = {}) {
  const fixture = {
    config: { ...config, access }, addresses: [config.host], requests: [], sent: [],
    respond: socket => socket.send(hello),
  }
  const http = createServer()
  const server = new WebSocketServer({ noServer: true })
  http.on('upgrade', (req, socket, head) => {
    fixture.requests.push(req)
    if (fixture.redirect) {
      socket.end('HTTP/1.1 302 Found\r\nLocation: /other\r\nConnection: close\r\n\r\n')
      return
    }
    server.handleUpgrade(req, socket, head, client => {
      client.on('message', () => fixture.sent.push('message'))
      client.on('pong', () => fixture.sent.push('pong'))
      fixture.respond(client)
    })
  })
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  t.after(() => {
    for (const client of server.clients) client.terminate()
    server.close()
    http.close()
  })
  fixture.source = homeAssistantSource(null, {
    ...routing,
    readConfig: () => fixture.config,
    resolve(name, options, done) {
      assert.equal(name, 'homeassistant.local')
      assert.deepEqual(options, { family: 4, all: true })
      queueMicrotask(() => done(fixture.lookupError, fixture.addresses.map(address => ({ address, family: 4 }))))
    },
    connect(url, options) {
      assert.equal(url, 'ws://homeassistant.local:8123/api/websocket')
      const local = new URL(url)
      local.port = http.address().port
      return new WebSocket(local, {
        ...options, lookup(name, opts, done) {
          options.lookup(name, opts, (error, ip, family) => {
            if (error) return done(error)
            assert.equal(ip, config.host)
            assert.equal(family, 4)
            done(null, '127.0.0.1', 4)
          })
        },
      })
    },
  })
  return fixture
}

const client = '100.77.0.25'
const nic = { address: '192.168.0.21', cidr: '192.168.0.21/24', internal: false }
function direct() {
  return {
    BackendState: 'Running', Self: { Online: true, TailscaleIPs: ['100.77.0.2', 'fd7a:115c:a1e0::2'] },
    Peer: { laptop: {
      Online: true, Active: true, InEngine: true, InNetworkMap: true,
      LastWrite: new Date().toISOString(), TailscaleIPs: [client], CurAddr: '192.168.0.56:41641',
      Relay: 'region', PeerRelay: '', Addrs: ['192.168.0.56:41641'], HostName: 'private-laptop',
    } },
  }
}

test('Green links require this Mac or recent evidence of a direct route to this specific client on the Green LAN', () => {
  const route = (st, ips = { en0: [nic] }, ip = client) => homePath(ip, config.host, st, ips)
  const status = direct()
  assert.equal(route(status), 'direct')
  for (const ip of status.Self.TailscaleIPs) assert.equal(route(status, {}, ip), 'self')
  for (const ip of ['', '100.77.0.1', `${client}, 100.77.0.2`, '192.168.0.56', '::1']) {
    assert.equal(route(status, undefined, ip), undefined)
  }
  for (const delta of [
    { Active: false }, { InEngine: false }, { InNetworkMap: false }, { Online: false },
    { Active: 'false' }, { ExitNode: true }, { PeerRelay: 'relay' },
    { LastWrite: null }, { LastWrite: new Date(Date.now() - 11_000).toISOString() },
    { LastWrite: new Date(Date.now() + 10_000).toISOString() }, { TailscaleIPs: client },
    ...['', '192.168.0.56', '192.168.0.56:0', '192.168.0.56:70000', '192.168.1.12:1',
      '203.0.113.8:4242', '10.0.0.2:10', '192.168.0.21:1234', '192.168.0.47:9',
      '[fd00::39]:141', '192.168.0.999:35'].map(CurAddr => ({ CurAddr })),
  ]) {
    const st = direct()
    Object.assign(st.Peer.laptop, delta)
    assert.equal(route(st), undefined)
  }
  assert.equal(route({ ...status, BackendState: 'Stopped' }), undefined)
  assert.equal(route({ ...status, Self: { Online: false } }), undefined)
  assert.equal(route({ ...status, Peer: { ...status.Peer, phone: { TailscaleIPs: [client] } } }), undefined)
  assert.equal(route(status, { utun1: [nic] }), undefined)
  assert.equal(route(status, { en1: [{ ...nic, internal: true }] }), undefined)
  assert.equal(route(status, { en1: [{ ...nic, cidr: '192.168.0.21/28' }] }), undefined)
  assert.equal(homePath(client, '192.168.1.52', status, { en0: [nic] }), undefined)
})

test('Green status survives an unknown Tailscale path and the result never exposes peer details', async t => {
  let verified = true, checks = 0
  const hub = await green(t, 'both', {
    run: async () => {
      checks++
      if (!verified) throw new Error('No route information')
      return { stdout: JSON.stringify(direct()) }
    },
    interfaces: () => ({ en0: [nic] }),
  })
  const answer = await hub.source(signal, true, false, client)
  assert.deepEqual(answer, { version: '2026.5.3', checked: answer.checked, path: 'direct', address: 'http://homeassistant.local:8123/' })
  verified = false
  const uncertain = await hub.source(signal, true, false, client)
  assert.deepEqual(uncertain, { checked: uncertain.checked, version: answer.version })
  assert.equal((await hub.source(signal, true, true, client)).address, answer.address)
  assert.equal((await hub.source(signal, false, false, client)).address, answer.address)
  assert.equal((await hub.source(signal, true, false, 'bad-ip')).address, undefined)
  assert.equal(checks, 2)
})

test('Green checks use the Mac CLI without a shell, respect cancellation and discard late path information', { timeout: 5000 }, async t => {
  const self = direct().Self.TailscaleIPs[0]
  const result = { stdout: JSON.stringify(direct()) }
  for (const mode of ['self', 'bad-json', 'cancel', 'revoke']) {
    const controller = new AbortController()
    const started = Promise.withResolvers(), pending = Promise.withResolvers()
    const hub = await green(t, 'both', {
      run: (...args) => { started.resolve(args); return pending.promise },
      interfaces: () => ({}),
    })
    const check = hub.source(controller.signal, true, false, self)
    const args = await started.promise
    assert.deepEqual(args, ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', ['status', '--json'], {
      signal: controller.signal, timeout: 5000, maxBuffer: 4_000_000,
      env: { HOME: homedir(), PATH: '/usr/bin:/bin', TAILSCALE_BE_CLI: '1' },
    }])
    if (mode === 'cancel') controller.abort()
    if (mode === 'revoke') hub.config = null
    pending.resolve(mode === 'bad-json' ? { stdout: 'unavailable' } : result)
    if (mode === 'cancel') {
      assert.equal(args[2].signal.aborted, true)
      await assert.rejects(check, { name: 'AbortError' })
    } else if (mode === 'revoke') assert.equal(await check, undefined)
    else {
      const answer = await check
      const links = mode === 'self' ? { path: 'self', address: 'http://homeassistant.local:8123/' } : {}
      assert.deepEqual(answer, { checked: answer.checked, version: '2026.5.3', ...links })
    }
  }
})

test('Home Assistant needs an owner-only LAN binding with an explicit audience', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-assistant-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = join(directory, 'home-assistant.json')
  const source = () => homeAssistantSource(directory, { connect: assert.fail })
  assert.equal(source(), undefined)
  for (const invalid of [
    null, {}, { host: config.host }, { ...config, access: 'public' }, { ...config, token: 'test' },
    ...['localhost', '127.0.0.1', '169.254.0.1', '100.64.0.1', '10.1.2.3:8123', '172.32.0.1',
      '192.168.0.256', '192.168.0.1/path', '::1', 'example.org', 42].map(host => ({ ...config, host })),
  ]) {
    writeFileSync(file, JSON.stringify(invalid), { mode: 0o600 })
    assert.equal(source(), undefined)
  }
  writeFileSync(file, JSON.stringify(config))
  const reader = source()
  assert.ok(reader.available(false))
  assert.equal(reader.available(true), false)
  chmodSync(file, 0o644)
  assert.equal(reader.available(false), false)
  assert.equal(source(), undefined)
  rmSync(file)
  writeFileSync(join(directory, 'other'), JSON.stringify(config), { mode: 0o600 })
  symlinkSync('other', file)
  assert.equal(source(), undefined)
})

test('Home Assistant reads one greeting without authenticating, forwarding data or following redirects', async t => {
  const hub = await green(t, 'both')
  const closed = Promise.withResolvers()
  hub.respond = client => {
    client.on('close', closed.resolve)
    client.ping()
    client.send(hello)
  }
  const before = Date.now()
  const status = await hub.source(signal, false)
  await closed.promise
  assert.ok(status.checked >= before && status.checked <= Date.now())
  assert.deepEqual(status, { checked: status.checked, version: '2026.5.3', address: 'http://homeassistant.local:8123/' })
  assert.deepEqual(hub.sent, [])
  assert.equal(hub.requests.length, 1)
  const [req] = hub.requests
  assert.equal(req.method, 'GET')
  assert.equal(req.url, '/api/websocket')
  for (const name of ['authorization', 'cookie', 'origin', 'referer', 'sec-websocket-extensions']) {
    assert.equal(req.headers[name], undefined)
  }
  const remote = await hub.source(signal, true)
  assert.equal(remote.version, status.version)
  assert.doesNotMatch(JSON.stringify(remote), /private|address|homeassistant|192\.168|8123/i)
  assert.equal((await hub.source(signal, true, true)).address, status.address)
  assert.equal((await hub.source(signal, true)).address, undefined)
  hub.redirect = true
  await assert.rejects(hub.source(signal, false))
  assert.equal(hub.requests.length, 5)
})

test('Home Assistant refuses different, missing or ambiguous records and changed permissions', async t => {
  const hub = await green(t)
  assert.equal(await hub.source(signal, true), undefined)
  assert.equal(await hub.source(signal, true, true), undefined)
  for (const addresses of [[], ['10.0.0.1'], [config.host, '192.168.0.48'], ['127.0.0.1']]) {
    hub.addresses = addresses
    await assert.rejects(hub.source(signal, false))
  }
  hub.addresses = [config.host]
  for (const change of [{ ...config, access: 'both' }, { ...config, host: '10.1.2.3' }, null]) {
    hub.config = change
    assert.equal(await hub.source(signal, false), undefined)
  }
  assert.equal(hub.requests.length, 0)
  hub.config = config
  hub.respond = client => {
    hub.config = null
    client.send(hello)
  }
  assert.equal(await hub.source(signal, false), undefined)
  assert.equal(hub.requests.length, 1)
})

test('Home Assistant rejects bad greetings and closes a pending check when revoked', async t => {
  const hub = await green(t)
  for (const frame of [
    'not JSON', 'null', '{}', Buffer.from(hello), hello.replace('auth_required', 'auth_ok'),
    hello.replace('2026.5.3', '2026.5.3 <private>'), hello + ' '.repeat(1024),
  ]) {
    hub.respond = client => client.send(frame)
    await assert.rejects(hub.source(signal, false))
  }
  const pending = Promise.withResolvers()
  const controller = new AbortController()
  hub.respond = pending.resolve
  const read = hub.source(controller.signal, false)
  const closed = once(await pending.promise, 'close')
  controller.abort()
  await assert.rejects(read)
  await closed
  await assert.rejects(hub.source(controller.signal, false), { name: 'AbortError' })
  assert.deepEqual(hub.sent, [])
})

test('Home Assistant recovers after a missing name and a restart that stalls before the greeting', async t => {
  const hub = await green(t, 'both')
  hub.lookupError = Object.assign(new Error('Name unavailable'), { code: 'ENOTFOUND' })
  await assert.rejects(hub.source(signal, true, true))
  assert.equal(hub.requests.length, 0)
  hub.lookupError = null
  const closed = Promise.withResolvers()
  hub.respond = client => client.on('close', closed.resolve)
  await assert.rejects(hub.source(signal, true, true), /Home Assistant unavailable/)
  await closed.promise
  hub.respond = client => client.send(hello.replace('2026.5.3', '2026.6.1'))
  const fresh = await hub.source(signal, true)
  assert.equal(fresh.version, '2026.6.1')
  assert.equal(fresh.address, undefined)
  assert.equal(hub.requests.length, 2)
  assert.deepEqual(hub.sent, [])
})
