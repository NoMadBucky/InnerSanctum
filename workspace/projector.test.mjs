import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmod, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { homaticsSource, projectorSource, validCommand } from './projector.mjs'
import { movies, shareTour } from './projector-tour.mjs'
import { control } from './projector/loop.mjs'
import { keys } from './public/projector-commands.js'
import { bytes, deviceSummary } from './public/projector.js'
import { summarizeFrames } from './wireshark-summary.mjs'
import { networkDeviceSource } from './network-devices.mjs'

const session = '0'.repeat(24)

test('projector accepts explicit controls and requires the displayed Cast session and disruptive confirmations', () => {
  for (const action of Object.keys(keys)) {
    const confirm = /^(POWER|SLEEP|WAKEUP|MEDIA_STOP|TV_INPUT.*)$/.test(action)
    assert.ok(validCommand({ action, ...(confirm && { confirm: true }) }), action)
    if (confirm) assert.equal(validCommand({ action }), false)
  }
  for (const cmd of [
    { action: 'text', value: 'hello' }, { action: 'launch', value: 'org.example.app', confirm: true },
    { action: 'movieNight', confirm: true }, { action: 'channel', confirm: true, value: '5.1', station: 'News' },
    { action: 'load', value: 'https://media.example.org/a.mp4', type: 'video/mp4', session, confirm: true },
    { action: 'tour', session, confirm: true },
    { action: 'tour', session, confirm: true, value: 'winter' },
    { action: 'tour', session, confirm: true, value: 'summer' },
    { action: 'volume', value: 0, session }, { action: 'stream_volume', value: 75, confirm: true, session },
    { action: 'mute', value: true, session }, { action: 'stream_mute', value: false, session },
    { action: 'seek', value: 20, session }, { action: 'subtitles', value: -1, session },
    { action: 'speed', value: 1.5, session }, { action: 'wakeLan', confirm: true },
    ...['pause', 'play', 'queue_next', 'queue_prev'].map(action => ({ action, session })),
    ...['stop', 'quit'].map(action => ({ action, session, confirm: true })),
  ]) assert.ok(validCommand(cmd), cmd.action)
  for (const cmd of [
    { action: 'status', host: '192.0.2.10' }, { action: 'pair' }, { action: 'forget' },
    { action: 'movieNight' }, { action: 'movieNight', value: 'org.example.app', confirm: true },
    { action: 'movieNight', confirm: true, paired: {} },
    { action: 'channel', value: '4.2', station: 'News' }, { action: 'channel', value: '4.2', confirm: true },
    { action: 'channel', value: '4.2', station: 'News', confirm: true, host: '192.168.1.4' },
    ...[null, 5, '', '   ', 'X'.repeat(65)].map(station => ({ action: 'channel', value: '5.1', station, confirm: true })),
    ...[5.1, '', 'A', '4..2', '0.00000', '5.1\n', '１２', '1;ENTER', null]
      .map(value => ({ action: 'channel', value, station: 'News', confirm: true })),
    { action: 'constructor' }, { action: 'CAMERA' }, { action: 'text', value: '\n' },
    { action: 'launch', value: 'file:///private', confirm: true }, { action: 'volume', value: 51, session },
    { action: 'volume', value: 101, session, confirm: true }, { action: 'POWER', confirm: 'true' },
    { action: 'seek', session, value: -1 }, { action: 'play' }, { action: 'mute', session, value: '0' },
    { action: 'text', value: 'a'.repeat(257) }, { action: ['status'] },
    { action: 'tour', session }, { action: 'tour', confirm: true },
    { action: 'tour', session, confirm: true, tourUrl: 'http://192.0.2.10/other' },
    { action: 'tour', session, confirm: true, path: 'secret' },
    { action: 'tour', session, confirm: true, tourTitle: 'another title' },
    { action: 'tour', session, value: 'winter' },
    ...['', 'constructor', '__proto__', '/tmp/movie', '../winter', ['winter'], null]
      .map(value => ({ action: 'tour', session, confirm: true, value })),
    { action: 'load', value: 'https://media.example.org/a.mp4', type: 'video/mp4', confirm: true },
    ...['https://127.0.0.1/a', 'https://[::1]/', 'https://name:password@example.com/',
      'https://tv.local/foo', 'http://example.org/foo', 'https://0x7f000001/', 'javascript:alert(1)']
      .map(value => ({ action: 'load', type: 'video/mp4', value, session, confirm: true })),
  ]) assert.equal(validCommand(cmd), false, cmd.action)
})

test('the paired remote serializes station checks with commands and stops on cancellation or lost approval', async () => {
  const calls = []
  const source = projectorSource(async command => { calls.push(command); return {} })
  const job = new AbortController()
  const command = { action: 'channel', confirm: true, value: '5.1', station: 'News' }
  assert.equal((await source(command, job.signal)).status, 409)
  assert.equal((await source(command, job.signal, () => false)).result.error, 'tuner')
  assert.equal((await source({ ...command, value: 'err' }, job.signal, assert.fail)).status, 400)
  const next = Promise.withResolvers()
  const sending = source(command, job.signal, () => next.promise)
  assert.equal((await source({ action: 'status' }, job.signal)).status, 409)
  job.abort()
  next.resolve(true)
  await assert.rejects(sending, { name: 'AbortError' })
  assert.deepEqual(calls, [])
  assert.equal((await source(command, new AbortController().signal, (n, name) => n === '5.1' && name === 'News')).status, 200)
  assert.deepEqual(calls, [{ action: 'channel', confirm: true, value: '5.1' }])
})

test('a changed Android pairing blocks Movie Night and in-flight station selections on either screen', async () => {
  const signal = new AbortController().signal
  const station = { action: 'channel', value: '7.1', station: 'Arts', confirm: true }
  for (const target of [undefined, 'homatics']) {
    let config = { target, host: '192.168.1.42', peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }
    const readConfig = () => config
    if (!target) {
      for (const change of [{ target: 'homatics' }, { peer: '' }, { host: '127.0.0.1' }, { receiver: 'other' }]) {
        assert.equal(projectorSource(assert.fail, () => ({ ...config, ...change })), undefined)
      }
    }
    const source = target ? homaticsSource({ run: assert.fail, readConfig }) : projectorSource(assert.fail, readConfig)
    const result = await source(station, signal, async () => {
      config = { ...config, peer: 'b'.repeat(64) }
      return true
    })
    assert.equal(result.result.error, 'identity')
    assert.equal((await source({ action: 'movieNight', confirm: true }, signal)).result.error, 'identity')
    config = null
    assert.equal((await source(station, signal, assert.fail)).result.error, 'identity')
  }
})

test('the movie listener serves only the approved file to its one client and counts byte ranges', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'test-tour-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = join(directory, 'movie.mp4')
  const contents = 'fixture data'
  const hash = createHash('sha256').update(contents).digest('hex')
  const address = '127.0.0.1'
  const signal = new AbortController().signal
  await writeFile(path, contents, { mode: 0o600 })
  const fixture = { path, hash, address }
  await assert.rejects(shareTour(address, signal, { ...fixture, hash: 'changed' }))
  await assert.rejects(shareTour(address, AbortSignal.abort(), fixture))
  await symlink(path, path + '.link')
  await assert.rejects(shareTour(address, signal, { ...fixture, path: path + '.link' }))
  await chmod(path, 0o644)
  await assert.rejects(shareTour(address, signal, fixture))
  await chmod(path, 0o600)
  const denied = await shareTour('192.0.2.33', signal, fixture)
  t.after(denied.close)
  await assert.rejects(fetch(denied.url))
  const server = await shareTour(address, signal, { ...fixture, directory })
  t.after(server.close)
  const { url } = server
  assert.equal((await fetch(new URL('/', url))).status, 404)
  assert.equal((await fetch(url + '?other')).status, 404)
  assert.equal((await fetch(url, { method: 'POST' })).status, 404)
  assert.equal((await fetch(url, { method: 'HEAD' })).headers.get('content-length'), String(contents.length))
  const range = range => fetch(url, { headers: { range } })
  for (const bad of ['bytes=12-', 'bytes=2-0', 'bytes=0-1,2-3', 'bytes=-0', 'bytes=-']) {
    assert.equal((await range(bad)).status, 416)
  }
  const part = await range('bytes=0-2')
  assert.equal(part.status, 206)
  assert.equal(part.headers.get('content-range'), 'bytes 0-2/12')
  assert.equal(await part.text(), 'fix')
  assert.equal(await (await range('bytes=-4')).text(), 'data')
  assert.equal(await (await range('bytes=8-')).text(), 'data')
  assert.equal(await (await fetch(url)).text(), contents)
  assert.deepEqual(server.usage, { sent: 23, size: 12 })
  const id = createHash('sha256').update(url).digest('hex').slice(0, 20)
  async function usage() {
    let reply = ''
    for await (const block of createConnection(join(directory, `loop-${id}`))) reply += block
    return JSON.parse(reply)
  }
  assert.deepEqual(await usage(), server.usage)
  server.close()
  assert.equal(server.usage, null)
  assert.ok(server.signal.aborted)
  await assert.rejects(fetch(url))
  await assert.rejects(usage())
})

test('standalone loop checks the active input, preserves other playback and targets a single current session', async () => {
  const calls = []
  const movie = id => ({ title: movies[id].title, duration: movies[id].duration, state: 'PLAYING', repeat: 'Repeat all' })
  const remote = { power: true, app: 'com.google.android.apps.mediashell' }
  const cast = { session, app: 'Default Media Receiver', media: movie('summer') }
  const result = { remote, cast, localMovie: true }
  const source = projectorSource(async cmd => {
    if (cmd.action === 'status') return result
    calls.push(cmd)
    if (cmd.action === 'tour') cast.media = movie(cmd.value)
    return result
  })
  assert.equal((await control('status', source)).loop, 'summer')
  assert.equal((await control('summer', source)).state, 'PLAYING')
  assert.ok((await control('../movie.mp4', source)).error)
  for (const change of [{ localMovie: false }, { remote: { ...remote, power: false } },
    { remote: { ...remote, app: 'org.example.hdmi' } }, { cast: { ...cast, app: 'Music' } },
    { cast: { ...cast, media: { ...cast.media, title: 'Unrelated' } } }]) {
    const other = async cmd => {
      assert.equal(cmd.action, 'status')
      return { status: 200, result: { ...result, ...change } }
    }
    assert.ok((await control('winter', other)).error)
    assert.ok((await control('stop', other)).error)
  }
  assert.deepEqual(calls, [])
  assert.equal((await control('winter', source)).started, 'winter')
  assert.equal((await control('winter', source)).loop, 'winter')
  assert.equal((await control('stop', source)).stopSent, 'winter')
  assert.deepEqual(calls, [{ action: 'tour', value: 'winter', confirm: true, session }, { action: 'stop', confirm: true, session }])
  cast.media = null
  cast.app = null
  remote.app = 'com.google.android.tvlauncher'
  assert.ok((await control('stop', source)).error)
  assert.equal((await control('summer', source)).started, 'summer')
})

test('a projector request cannot queue another key or return after cancellation', async () => {
  const job = new AbortController(), next = new AbortController()
  const calls = []
  let finish
  const source = projectorSource(async cmd => {
    calls.push(cmd)
    return new Promise(resolve => { finish = resolve })
  })
  const command = { grant: 'private', action: 'HOME' }
  const first = source(command, job.signal)
  assert.equal((await source(command, next.signal)).status, 409)
  job.abort()
  finish({ remote: {} })
  await assert.rejects(first, /aborted/)
  await assert.rejects(source(command, job.signal), /aborted/)
  assert.deepEqual(calls, [{ action: 'HOME' }])
})

test('Homatics uses its own worker and rejects target overrides, setup, movies and projector controls', async () => {
  const calls = []
  const run = async (command, signal, stream, target) => {
    calls.push({ target, command })
    return { remote: {} }
  }
  const config = { target: 'homatics', host: '192.168.0.42', peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }
  for (const invalid of [null, {}, { ...config, target: undefined }, { ...config, receiver: 'example.com' },
    { ...config, host: '127.0.0.1' }, { ...config, host: '172.32.0.1' }, { ...config, peer: [config.peer] },
    { ...config, receiver: [config.receiver] }]) {
    assert.equal(homaticsSource({ run, readConfig: () => invalid }), undefined)
  }
  const homatics = homaticsSource({ run, readConfig: () => config })
  const projector = projectorSource(run)
  const signal = new AbortController().signal
  for (const command of [{ action: 'pair' }, { action: 'forget' }, { action: 'status', host: config.host },
    { action: 'HOME', target: 'projector' }, { action: 'status', store: 'projector' }, { action: 'wakeLan', confirm: true },
    { action: 'tour', confirm: true, session }, { action: 'TV_INPUT_HDMI_1', confirm: true }, { action: 'TV_ZOOM_MODE' },
    { action: 'launch', value: 'com.netflix.ninja' }]) {
    assert.equal((await homatics(command, signal)).status, 400)
  }
  await homatics({ grant: 'private', action: 'MEDIA_PLAY_PAUSE' }, signal)
  await projector({ grant: 'private', action: 'HOME' }, signal)
  assert.deepEqual(calls, [
    { target: 'homatics', command: { action: 'MEDIA_PLAY_PAUSE' } },
    { target: 'projector', command: { action: 'HOME' } },
  ])
})

test('Homatics Wi-Fi reads recheck the receiver and pairing without tying up the remote', async () => {
  const config = { target: 'homatics', host: '192.168.0.42', peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }
  let current = config, addresses = [config.host], finish
  const source = homaticsSource({
    run: async () => ({}), readConfig: () => current,
    resolve: async (name, options) => {
      assert.equal(name, `${config.receiver}.local.`)
      assert.deepEqual(options, { family: 4, all: true })
      return addresses.map(address => ({ address }))
    },
  })
  const signal = new AbortController().signal
  const sample = { checked: 123, client: null }
  const lan = { wifi: async address => {
    assert.equal(address, config.host)
    return sample
  } }
  assert.deepEqual(await source.traffic(lan, signal), sample)
  const pending = source.traffic({ wifi: () => new Promise(resolve => { finish = resolve }) }, signal)
  assert.equal((await source({ action: 'MEDIA_PAUSE' }, signal)).status, 200)
  current = null
  finish(sample)
  await assert.rejects(pending, /receiver/)
  current = { ...config, peer: 'b'.repeat(64) }
  await assert.rejects(source.traffic(lan, signal), /receiver/)
  assert.deepEqual(await source({ action: 'HOME' }, signal), { status: 503, result: { error: 'identity' } })
  current = config
  for (addresses of [[], ['192.168.0.45'], [config.host, '192.168.0.45']]) {
    await assert.rejects(source.traffic(lan, signal), /receiver/)
  }
  await assert.rejects(source.traffic(lan, AbortSignal.abort()), /aborted/)
})

test('projector sample covers both directions across all pairs, excluding other devices', () => {
  const address = '192.0.2.10'
  const traffic = Array.from({ length: 25 }, (_, i) => [1, 100, address, `198.51.100.${i}`])
  traffic.push([2, 44, '198.51.100.1', address], [3, 1000, '192.0.2.9', '192.0.2.100'])
  const data = traffic.map(line => line.join('\t') + '\t'.repeat(6)).join('\n')
  const report = summarizeFrames(data, address)
  assert.deepEqual(report, { version: 1, device: address, packets: 26, durationMs: 2000, sent: 2500, received: 44 })
  assert.match(deviceSummary(report, address), /2.5 KB sent · 44 B received/)
  assert.throws(() => deviceSummary(report, '192.0.2.20'))
  assert.throws(() => deviceSummary({ ...report, sent: -1 }, address))
  assert.match(deviceSummary(summarizeFrames('', address), address), /No packets/)
  assert.equal(bytes(0), '0 B')
  assert.equal(bytes(undefined), '—')
})

test('gateway totals preserve counters larger than safe integers and label the whole port', async () => {
  const source = networkDeviceSource(async function* () {
    yield Buffer.from('<table><tr><th></th><th>Port 1</th></tr><tr><td>State</td><td>up</td></tr>' +
      '<tr><td>Transmit Bytes</td><td>9007199254740993</td></tr><tr><td>Receive Bytes</td><td>51</td></tr></table>')
  })
  assert.deepEqual((await source.lan()).totals, [{ label: 'Ethernet Port 1', sent: '51', received: '9007199254740993' }])
})
