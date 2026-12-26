import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chmodSync, linkSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkChannel, hdHomeRunSource } from './hdhomerun.mjs'

const config = { host: '192.168.0.48', deviceId: '10AB00CD', access: 'both' }
const signal = new AbortController().signal
const device = {
  DeviceID: config.deviceId, ModelNumber: 'HDFX-2US', TunerCount: 2, DeviceAuth: 'private-token',
  FriendlyName: 'Private room', BaseURL: 'http://example.org/', LineupURL: 'http://example.org/lineup.json',
}
const idle = [{ Resource: 'tuner0' }, { Resource: 'tuner1' }]
const lineup = [
  { GuideNumber: '10.1', GuideName: 'North', URL: 'http://example.org/stream', Favorite: 1 },
  { GuideNumber: '3.10', GuideName: ' Café ', Tags: 'favorite,drm' },
  { GuideNumber: '3.2', GuideName: 'Arts & TV' },
]

// Exercise real HTTP, cancellation and DNS pinning on a disposable loopback
// socket. Never look up a device on the test machine's own LAN.
async function tuner(t, access = 'both') {
  const fixture = {
    config: { ...config, access }, addresses: [config.host], requests: [],
    data: { '/discover.json': device, '/status.json': idle, '/lineup.json': lineup },
  }
  const server = createServer((req, res) => {
    fixture.requests.push(req)
    res.setHeader('Content-Type', 'application/json; charset="utf-8"')
    if (fixture.reply) return fixture.reply(req.url, res)
    res.end(JSON.stringify(fixture.data[req.url]))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  fixture.source = hdHomeRunSource(null, {
    readConfig: () => fixture.config,
    resolve(name, opts, done) {
      assert.equal(name, 'hdhr-10ab00cd.local')
      assert.deepEqual(opts, { family: 4, all: true })
      queueMicrotask(() => done(fixture.error, fixture.addresses.map(address => ({ address, family: 4 }))))
    },
    connect(options, ready) {
      assert.equal(options.port, 80)
      assert.equal(options.agent, false)
      return get({
        ...options, port: server.address().port,
        lookup(name, opts, done) {
          options.lookup(name, opts, (error, ip, family) => {
            if (error) return done(error)
            assert.equal(ip, config.host)
            assert.equal(family, 4)
            done(null, '127.0.0.1', family)
          })
        },
      }, ready)
    },
  })
  return fixture
}

test('HDHomeRun requires a private owner-only binding, exact device ID and explicit access', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-tuner-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const path = join(directory, 'hdhomerun.json')
  const open = () => hdHomeRunSource(directory, { connect: assert.fail })
  assert.equal(open(), undefined)
  for (const invalid of [
    null, {}, { host: config.host }, { ...config, access: 'public' }, { ...config, DeviceAuth: 'test' },
    ...['', '127.0.0.1', '100.64.0.1', '169.254.2.1', '172.32.0.1', '192.168.0.48:80',
      '10.0.0.1/other', '::1', 'example.org', 1].map(host => ({ ...config, host })),
    ...[null, 12345678, 'abc', 'abcd.local', '1234567Z', 'AABBCCDD/'].map(deviceId => ({ ...config, deviceId })),
  ]) {
    writeFileSync(path, JSON.stringify(invalid), { mode: 0o600 })
    assert.equal(open(), undefined)
  }
  writeFileSync(path, JSON.stringify(config))
  const reader = open()
  assert.ok(reader.available(false) && reader.available(true))
  assert.equal(reader.available(), false)
  chmodSync(path, 0o640)
  assert.equal(open(), undefined)
  assert.equal(reader.available(true), false)
  chmodSync(path, 0o600)
  linkSync(path, join(directory, 'other'))
  assert.equal(open(), undefined)
  rmSync(path)
  symlinkSync('other', path)
  assert.equal(open(), undefined)
})

test('HDHomeRun verifies discovery before each fixed GET and returns only reception or the saved lineup', async t => {
  const unit = await tuner(t)
  unit.data['/status.json'] = [
    { Resource: 'tuner1', VctNumber: '5.2', VctName: 'Currently watching', TargetIP: '192.0.2.24',
      NetworkRate: 50000, Frequency: 400000000, SignalQualityPercent: 0, SignalStrengthPercent: 87, SymbolQualityPercent: 100 },
    idle[0],
  ]
  const before = Date.now()
  const status = await unit.source(signal, false, 'status')
  assert.ok(status.checked >= before && status.checked <= Date.now())
  assert.deepEqual(status, { checked: status.checked, model: 'FLEX DUO', tuners: [
    { state: 'idle' }, { state: 'active', quality: 0, strength: 87, symbol: 100 },
  ] })
  assert.deepEqual(unit.requests.map(req => req.url), ['/discover.json', '/status.json'])
  const result = await unit.source(signal, true, 'lineup')
  assert.ok(result.checked >= status.checked && result.checked <= Date.now())
  assert.deepEqual(result, { checked: result.checked, channels: [
    { number: '3.2', name: 'Arts & TV', favorite: false }, { number: '3.10', name: 'Café', favorite: true },
    { number: '10.1', name: 'North', favorite: true },
  ] })
  assert.deepEqual(unit.requests.map(req => req.url), ['/discover.json', '/status.json', '/discover.json', '/lineup.json'])
  for (const req of unit.requests) {
    assert.equal(req.method, 'GET')
    assert.equal(req.headers.host, config.host)
    assert.deepEqual(Object.keys(req.headers).sort(), ['accept', 'connection', 'host'])
  }
})

test('channel shortcuts require a fresh unique station and spare capacity on the approved dashboard', async t => {
  const unit = await tuner(t, 'local')
  const ready = (remote = false, number = '3.10', station = 'Café') => checkChannel(unit.source, signal, remote, number, station)
  assert.equal(await ready(true), false)
  assert.equal(unit.requests.length, 0)
  assert.equal(await ready(), true)
  assert.deepEqual(unit.requests.map(r => r.url), ['/discover.json', '/lineup.json', '/discover.json', '/status.json'])
  assert.equal(await ready(false, '3.1'), false)
  assert.equal(await ready(false, '3.10', 'Old station'), false)
  unit.data['/lineup.json'] = [...lineup, lineup[1]]
  assert.equal(await ready(), false)
  unit.data['/lineup.json'] = [{ ...lineup[1], Tags: 'notfavorite,drm', Favorite: '1' }]
  assert.equal((await unit.source(signal, false, 'lineup')).channels[0].favorite, false)
  unit.data['/status.json'] = [idle[0], { ...idle[1], Other: true }]
  assert.equal(await ready(), false)
  unit.data['/status.json'] = idle.map(item => ({ ...item, NetworkRate: 100 }))
  assert.equal(await ready(), false)
  unit.config = null
  assert.equal(await ready(), false)
})

test('HDHomeRun rejects changed or ambiguous names, hardware, file permissions and audiences', async t => {
  const unit = await tuner(t, 'local')
  for (const action of ['status', 'lineup']) assert.equal(await unit.source(signal, true, action), undefined)
  for (const action of [undefined, 'tune', 'scan', 'reboot', '/auto/v1']) assert.equal(await unit.source(signal, false, action), undefined)
  for (const addresses of [[], [config.host, '10.0.0.1'], ['192.168.0.49'], ['127.0.0.1']]) {
    unit.addresses = addresses
    await assert.rejects(unit.source(signal, false, 'lineup'))
  }
  unit.addresses = [config.host]
  unit.error = new Error('No address')
  await assert.rejects(unit.source(signal, false, 'status'))
  unit.error = null
  const original = unit.config
  for (const change of [config, { ...original, host: '10.0.0.1' }, { ...original, deviceId: '10ABCDEF' }, null]) {
    unit.config = change
    assert.equal(await unit.source(signal, false, 'status'), undefined)
  }
  unit.config = original
  assert.equal(unit.requests.length, 0)
  for (const change of [{ DeviceID: '10AA00AA' }, { ModelNumber: 'HDFX-4K' }, { TunerCount: 4 }, { TunerCount: '2' }]) {
    unit.data['/discover.json'] = { ...device, ...change }
    await assert.rejects(unit.source(signal, false, 'lineup'))
  }
  unit.reply = (path, res) => {
    unit.config = null
    res.end(JSON.stringify(device))
  }
  assert.equal(await unit.source(signal, false, 'status'), undefined)
  assert.ok(unit.requests.every(req => req.url === '/discover.json'))
  unit.config = original
  unit.reply = (path, res) => {
    if (path === '/lineup.json') unit.config = null
    res.end(JSON.stringify(path === '/discover.json' ? device : lineup))
  }
  assert.equal(await unit.source(signal, false, 'lineup'), undefined)
})

test('HDHomeRun keeps malformed activity unknown, rejects broken slots and accepts an empty saved lineup', async t => {
  const unit = await tuner(t)
  unit.data['/status.json'] = [
    { Resource: 'tuner0', Frequency: 410000000, SignalQualityPercent: '90', SignalStrengthPercent: -1, SymbolQualityPercent: 101 },
    { Resource: 'tuner1', Other: true },
  ]
  assert.deepEqual((await unit.source(signal, false, 'status')).tuners, [
    { state: 'active', strength: null, quality: null, symbol: null }, { state: 'unknown' },
  ])
  for (const invalid of [null, {}, [], [idle[0]], [idle[1], idle[1]], [idle[0], { Resource: 'tuner2' }], [...idle, null]]) {
    unit.data['/status.json'] = invalid
    await assert.rejects(unit.source(signal, true, 'status'))
  }
  for (const invalid of [null, {}, [null], Array(2049).fill(lineup[0]), [{ ...lineup[0], GuideNumber: '1?scan' }],
    ...[null, '  ', '<img>', 'https://example.org', 'x'.repeat(65), 'News\u202e', 'One\nTwo'].map(GuideName => [{ ...lineup[0], GuideName }])]) {
    unit.data['/lineup.json'] = invalid
    await assert.rejects(unit.source(signal, true, 'lineup'))
  }
  unit.data['/lineup.json'] = []
  assert.deepEqual((await unit.source(signal, true, 'lineup')).channels, [])
})

test('HDHomeRun never follows a redirect or accepts partial, oversized or non-JSON replies', async t => {
  const unit = await tuner(t)
  for (const reply of [
    res => res.writeHead(302, { Location: '/stream' }).end(),
    res => res.writeHead(206).end(JSON.stringify(device)),
    res => res.writeHead(200, { 'Content-Range': 'bytes 0-99/200' }).end(JSON.stringify(device)),
    res => res.writeHead(200, { 'Content-Type': 'text/plain' }).end(JSON.stringify(device)),
    res => res.writeHead(200, { 'Content-Encoding': 'gzip' }).end(JSON.stringify(device)),
    res => res.end(JSON.stringify(device) + ' '.repeat(16384)),
    res => { res.write(JSON.stringify(device)); res.end(' '.repeat(16384)) },
    res => res.end(Buffer.from([0xff])), res => res.end('{'),
  ]) {
    unit.reply = (path, res) => reply(res)
    await assert.rejects(unit.source(signal, true, 'lineup'))
  }
  assert.ok(unit.requests.every(req => req.url === '/discover.json'))
  unit.reply = (path, res) => {
    if (path === '/discover.json') return res.end(JSON.stringify(device))
    res.write('[]')
    res.end(' '.repeat(524288))
  }
  await assert.rejects(unit.source(signal, false, 'lineup'))
})

test('HDHomeRun aborts a stalled body, times out without headers and recovers on the next check', async t => {
  const unit = await tuner(t)
  const reading = Promise.withResolvers(), closed = Promise.withResolvers()
  unit.reply = (path, res) => {
    if (path === '/discover.json') return res.end(JSON.stringify(device))
    res.on('close', closed.resolve)
    res.write('[')
    reading.resolve()
  }
  const controller = new AbortController()
  const pending = unit.source(controller.signal, true, 'lineup')
  await reading.promise
  controller.abort()
  await assert.rejects(pending)
  await closed.promise
  await assert.rejects(unit.source(controller.signal, false, 'status'), { name: 'AbortError' })
  unit.reply = () => {}
  await assert.rejects(unit.source(signal, false, 'status'), { name: 'AbortError' })
  unit.reply = undefined
  assert.deepEqual((await unit.source(signal, false, 'status')).tuners, [{ state: 'idle' }, { state: 'idle' }])
})
