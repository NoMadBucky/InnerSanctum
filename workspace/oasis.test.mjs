import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { oasisSource } from './oasis.mjs'

const binding = { host: '192.168.1.73', mac: '02:00:00:00:00:19', control: true }
const fixture = '4;0;250;63,24,63;1;19;0;0;10;85;#FFbb88;0;0;200;1;1;2;0;3.74;1;0;0;40;#ffffff'
const signal = new AbortController().signal

function table() {
  let config = { ...binding }, status = fixture, mac = '020000000019'
  const writes = []
  const source = oasisSource(null, {
    readConfig: () => config,
    run: async url => {
      const params = [...url.searchParams]
      assert.equal(url.origin, `http://${binding.host}`)
      assert.equal(url.pathname, '/')
      assert.equal(params.length, 1)
      const [name, value] = params[0]
      if (name === 'GETMAC') return mac
      if (name === 'GETSTATUS') return status
      if (['ADDJOBLIST', 'WRIJOBLIST'].includes(name)) assert.equal(url.search, `?${name}=${value}`)
      if (name.startsWith('WRILED')) assert.match(url.search, /%3B0%3B%23/)
      writes.push([name, value])
      if (name === 'CMDSTOP') status = status.replace(/^\d+;/, '2;')
      return 'OK'
    },
  })
  return {
    source, writes, report(value) { status = value }, identify(value) { mac = value }, unbind() { config = null },
  }
}

test('Oasis requires a private pin and keeps a read-only binding from sending writes', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'oasis-test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'oasis.json')
  assert.equal(oasisSource(directory), undefined)
  for (const host of ['127.0.0.1', '192.168.1.73:80', '192.168.1.73.other.example', '8.8.8.8', '100.64.0.1']) {
    assert.equal(oasisSource(null, { readConfig: () => ({ ...binding, host }) }), undefined)
  }
  writeFileSync(file, JSON.stringify(binding), { mode: 0o644 })
  assert.equal(oasisSource(directory), undefined)
  const oasis = oasisSource(null, { readConfig: () => ({ ...binding, control: false }), run: assert.fail })
  assert.ok(oasis.available())
  assert.equal((await oasis({ action: 'play' }, signal)).result.error, 'readOnly')
  const light = { effect: 0, color: '#ff9a42', speed: 10, brightness: 24 }
  assert.equal((await oasis({ action: 'lights', zone: 1, expected: light, changes: { brightness: 85 } }, signal)).result.error, 'readOnly')
})

test('Oasis reads the reported queue and LED strips and maps typed controls to local commands', async () => {
  const { source, writes, report } = table()
  const { status, result } = await source({ action: 'open', grant: 'example' }, signal)
  assert.equal(status, 200)
  assert.deepEqual(writes, [])
  assert.equal(result.state.playback, 'Drawing')
  assert.equal(result.state.index, 1)
  assert.deepEqual(result.state.queue, [63, 24, 63])
  assert.equal(result.state.lights.length, 2)
  assert.deepEqual(result.catalog.drawSpeeds, [200, 1000])
  assert.ok(result.catalog.patterns.some(([id, title]) => id === 24 && title === 'Penguin'))
  assert.doesNotMatch(JSON.stringify(result), /192\.168\.1\.73|02:00:00:00:00:19|example/)
  const { version } = result.state
  const cases = [
    [{ action: 'play' }, [['CMDPLAY', '']]],
    [{ action: 'pause' }, [['CMDPAUSE', '']]],
    [{ action: 'stop' }, [['CMDSTOP', '']]],
    [{ action: 'sleep' }, [['CMDSLEEP', '']]],
    [{ action: 'previous', version }, [['CMDCHANGETRACK', '0']]],
    [{ action: 'next', version }, [['CMDCHANGETRACK', '2']]],
    [{ action: 'select', index: 2, version }, [['CMDCHANGETRACK', '2']]],
    [{ action: 'move', index: 2, to: 1, version }, [['MOVEJOB', '2;1']]],
    [{ action: 'append', patterns: [24, 63] }, [['ADDJOBLIST', '24,63']]],
    [{ action: 'replace', patterns: [24, 24], version, confirm: true }, [['CMDSTOP', ''], ['WRIJOBLIST', '24,24']]],
    [{ action: 'remove', index: 0, version, confirm: true }, [['CMDSTOP', ''], ['WRIJOBLIST', '24,63']]],
    [{ action: 'replace', patterns: [], version, confirm: true }, [['CMDSTOP', ''], ['WRIJOBLIST', '']]],
    [{ action: 'speed', value: 275 }, [['WRIOASISSPEED', '275']]],
    [{ action: 'speed', value: 900 }, [['WRIOASISSPEED', '900']]],
    [{ action: 'autoplay', value: 7 }, [['WRIWAITAFTER', '7']]],
    [{ action: 'autoClean', value: true }, [['WRIAUTOCLEAN', '1']]],
    [{ action: 'repeat', value: false }, [['WRIREPEATJOB', '0']]],
    [{ action: 'lights', zone: 1, changes: { color: '#223344', effect: 1, speed: -40 } }, [['WRILED', '1;0;#223344;-40;85']]],
    [{ action: 'lights', zone: 2, changes: { brightness: 0 } }, [['WRILED2', '1;0;#ffffff;0;0']]],
  ]
  for (const [input, expected] of cases) {
    const reply = await source(input, signal)
    assert.equal(reply.status, 200, input.action)
    assert.equal(reply.result.catalog, undefined)
    assert.deepEqual(writes.splice(0), expected, input.action)
  }
  report('6;0;250;0;0;0;0;0;10;85;#ffbb88;0;0;200;1;1;2')
  assert.deepEqual((await source({ action: 'status' }, signal)).result.state.queue, [])
  assert.equal((await source({ action: 'play' }, signal)).status, 409)
  await source({ action: 'append', patterns: [24] }, signal)
  assert.deepEqual(writes, [['CMDSTOP', ''], ['WRIJOBLIST', '24']])
})

test('Oasis lighting checks the complete strip before a change or restore, preserving other zones and overrides', async () => {
  const { source, writes, report } = table()
  const expected = { effect: 0, color: '#ffbb88', speed: 10, brightness: 85 }
  const input = { action: 'lights', zone: 1, expected, changes: { color: '#ff9a42', brightness: 24 } }
  for (const invalid of [{}, null, { ...expected, speed: '10' }, { ...expected, zone: 2 }, { ...expected, color: 'red' }]) {
    assert.equal((await source({ ...input, expected: invalid }, signal)).status, 400)
  }
  for (const changed of [fixture.replace('85;', '65;'), fixture.replace('FFbb88', 'aabbcc'),
    fixture.replace(/^4;/, '6;'), fixture.replace(';10;85;', ';15;85;')]) {
    report(changed)
    assert.equal((await source(input, signal)).result.error, 'lightingChanged')
  }
  assert.deepEqual(writes, [])
  report(fixture.replace(';40;#ffffff', ';50;#ff00aa'))
  assert.equal((await source(input, signal)).status, 200)
  const restore = { ...input, expected: { ...expected, ...input.changes }, changes: expected }
  assert.equal((await source(restore, signal)).result.error, 'lightingChanged')
  report(fixture.replace('85;#FFbb88', '24;#ff9a42'))
  assert.equal((await source(restore, signal)).status, 200)
  assert.deepEqual(writes, [['WRILED', '0;0;#ff9a42;10;24'], ['WRILED', '0;0;#ffbb88;10;85']])
})

test('Oasis refuses raw commands, stale queues, unsupported lights and an unexpected or missing binding', async () => {
  const { source, writes, report, identify, unbind } = table()
  const version = (await source({ action: 'status' }, signal)).result.state.version
  for (const input of [
    { action: 'status', host: '192.168.1.99' },
    { action: 'CMDPLAY' },
    { action: '__proto__' },
    { action: 'replace', version, patterns: [] },
    { action: 'append', patterns: Array(41).fill(1) },
    { action: 'append', patterns: ['24&CMDPLAY='] },
    { action: 'speed', value: 1001 },
    { action: 'lights', zone: 1, changes: { color: '#ffffff;CMDPLAY' } },
    { action: 'lights', zone: 2, changes: { brightness: 1, raw: 'WRILED2' } },
  ]) assert.equal((await source(input, signal)).status, 400, JSON.stringify(input))
  assert.equal((await source({ action: 'lights', zone: 2, changes: { brightness: 201 } }, signal)).result.error, 'unsupported')
  report(fixture.replace('63,24,63', '24,63,63').split(';').slice(0, 18).join(';'))
  assert.equal((await source({ action: 'lights', zone: 2, changes: { brightness: 1 } }, signal)).result.error, 'unsupported')
  assert.equal((await source({ action: 'move', index: 1, to: 0, version }, signal)).result.error, 'queueChanged')
  report(fixture.replace(/^4;/, '13;'))
  assert.equal((await source({ action: 'play' }, signal)).result.error, 'busy')
  identify('02:00:00:00:00:20')
  assert.equal((await source({ action: 'play' }, signal)).result.error, 'identity')
  unbind()
  assert.equal(source.available(), false)
  assert.equal((await source({ action: 'status' }, signal)).result.error, 'binding')
  assert.deepEqual(writes, [])
})

test('Oasis rejects concurrent requests and never continues or replays an interrupted queue change', async () => {
  const entered = Promise.withResolvers(), finish = Promise.withResolvers(), writes = []
  const session = new AbortController()
  const source = oasisSource(null, {
    readConfig: () => binding,
    run: async url => {
      const [name] = url.searchParams.keys()
      if (name === 'GETMAC') return binding.mac
      if (name === 'GETSTATUS') return fixture
      writes.push(name)
      entered.resolve()
      await finish.promise
      return 'OK'
    },
  })
  const version = (await source({ action: 'status' }, signal)).result.state.version
  const work = source({ action: 'replace', version, patterns: [], confirm: true }, session.signal)
  await entered.promise
  assert.equal((await source({ action: 'status' }, signal)).result.error, 'inUse')
  session.abort()
  finish.resolve()
  await assert.rejects(work, { name: 'AbortError' })
  assert.deepEqual(writes, ['CMDSTOP'])
  assert.equal((await source({ action: 'status' }, signal)).status, 200)
  assert.deepEqual(writes, ['CMDSTOP'])
})

test('Oasis preserves a queue reordered in the app while the table is stopping', async () => {
  let status = fixture
  const writes = []
  const source = oasisSource(null, {
    readConfig: () => binding,
    run: async url => {
      const [name] = url.searchParams.keys()
      if (name === 'GETMAC') return binding.mac
      if (name === 'GETSTATUS') return status
      writes.push(name)
      if (name === 'CMDSTOP') status = fixture.replace(/^4;/, '2;').replace('63,24,63', '24,63,63')
      return 'OK'
    },
  })
  const version = (await source({ action: 'status' }, signal)).result.state.version
  const reply = await source({ action: 'replace', version, patterns: [], confirm: true }, signal)
  assert.equal(reply.status, 409)
  assert.equal(reply.result.error, 'changedAfterStop')
  assert.deepEqual(reply.result.state.queue, [24, 63, 63])
  assert.deepEqual(writes, ['CMDSTOP'])
})
