import assert from 'node:assert/strict'
import { chmodSync, linkSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { auraFrame } from './aura.mjs'
import { networkDeviceSource, parseDeviceList } from './network-devices.mjs'

const mac = '02:ab:00:00:00:11'
const pin = { mac, access: 'both' }
const row = {
  mac: mac.toUpperCase(), name: 'Private label', address: '192.0.2.9 / Aura-Demo',
  status: 'off', connection: 'Wi-Fi 2.4 GHz Private network', activity: '2026-12-24 14:03:12',
}
const other = { ...row, mac: '02:00:00:00:00:02', name: 'Printer', address: '192.0.2.2', status: 'on' }

function page(rows) {
  return '<h1>Device List</h1><table>' + rows.map(d => `
    <tr><th>MAC Address</th><td>${d.mac}</td></tr>
    <tr><th>Name</th><td>${d.name}</td></tr>
    <tr><th>IPv4 Address / Name</th><td>${d.address}</td></tr>
    <tr><th>Connection Type</th><td>${d.connection}</td></tr>
    <tr><th>Last Activity</th><td>${d.activity}</td></tr>
    <tr><th>Status</th><td>${d.status}</td></tr>`).join('') + '</table>'
}

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-aura-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const path = join(directory, 'aura.json')
  const setup = {
    directory, path, rows: [row, other], reads: 0,
    save: value => writeFileSync(path, JSON.stringify(value), { mode: 0o600 }),
    source: () => networkDeviceSource(async function* (url, timeout) {
      assert.equal(url, 'http://192.168.1.254/cgi-bin/devices.ha')
      assert.equal(timeout, 25000)
      setup.reads++
      await setup.wait
      yield Buffer.from(page(setup.rows))
    }, auraFrame(directory)),
  }
  return setup
}

test('Aura Ink: a unique wireless name is tentative, including a historical off row', async t => {
  const f = fixture(t), source = f.source()
  assert.ok(source.aura(false) && source.aura(true))
  const result = await source(false)
  assert.deepEqual(result.devices, parseDeviceList(page(f.rows)))
  assert.deepEqual(result.aura, { match: 'name', status: 'off', band: '2.4 GHz', activity: row.activity })
  assert.doesNotMatch(JSON.stringify(result), /02:ab:|02:00:00/i)
  assert.doesNotMatch(JSON.stringify(result.aura), /Private|Demo|192\.0\.2/)
  for (const name of ['aura-AB12', 'Aura Ink', 'Aura-Ink-1234.local', 'Aura Frame', 'AuraFrames-12', 'Aura_123']) {
    f.rows = [{ ...other, name, connection: 'Wireless 5.0 GHz', activity: 'Private name' }]
    assert.deepEqual((await source(true)).aura, { match: 'name', status: 'on', band: '5 GHz', activity: null })
  }
  f.rows = [{ ...row, name: 'Aura-Ink', connection: 'WiFi', status: 'unknown', activity: '192.0.2.1' }]
  assert.deepEqual((await source(true)).aura, { match: 'name', status: 'unknown', band: null, activity: null })
  f.rows = [{ ...row, connection: 'Ethernet' }, { ...other, name: 'Aurora' }, { ...other, name: 'My Aura' },
    { ...other, name: 'Aura-<img>' }, { ...other, name: 'Aura.example.org' }, { ...other, name: 'Restaurant' }]
  assert.deepEqual((await source(false)).aura, { match: 'name', status: 'missing' })
  f.rows = [row, { ...other, name: 'Aura-Ink' }]
  assert.deepEqual((await source(false)).aura, { match: 'name', status: 'ambiguous' })
  f.save(pin)
  assert.equal(source.aura(false), false)
  assert.equal((await source(true)).aura, undefined)
})

test('Aura Ink: a BGW320 line break can join the Wi-Fi label and band without exposing network text', async t => {
  const f = fixture(t), source = f.source()
  const activity = 'Thu Dec 24 14:03:12 2026'
  for (const band of ['5 GHz', '2.4 GHz', '6 GHz']) {
    f.rows = [{ ...row, connection: `Wi-Fi<br>${band} Radio-1<br>SSID: Private`, activity }]
    const result = await source(false)
    assert.ok(result.devices[0].connection.startsWith(`Wi-Fi${band}`))
    assert.deepEqual(result.aura, { match: 'name', status: 'off', band, activity })
  }
  for (const connection of ['Wi-Fishing', 'Wi-Fi5 GHzPrivate', 'Wi-Fi42 GHz', 'Ethernet Wi-Fi5 GHz']) {
    f.rows = [{ ...row, connection }]
    assert.deepEqual((await source(true)).aura, { match: 'name', status: 'missing' })
  }
  f.save(pin)
  f.rows = [{ ...row, connection: 'Wi-Fi5 GHz Radio-2', activity: `${activity} Private` }]
  assert.deepEqual((await f.source()(true)).aura, { match: 'bound', status: 'off', band: '5 GHz', activity: null })
})

test('Aura Ink: the approved address survives a new lease, ignores names and withholds uncertain readings', async t => {
  const f = fixture(t)
  f.save(pin)
  const source = f.source()
  const renamed = { ...row, name: 'Other name', address: '192.0.2.43', connection: 'Wi-Fi', activity: '' }
  const impostor = { ...other, name: 'Aura-Demo', address: row.address }
  f.rows = [renamed, impostor]
  assert.deepEqual((await source(true)).aura, { match: 'bound', status: 'off', band: null, activity: null })
  f.rows = [impostor]
  assert.deepEqual((await source(false)).aura, { match: 'bound', status: 'missing' })
  f.rows = [{ ...renamed, connection: 'Ethernet' }]
  assert.deepEqual((await source(false)).aura, { match: 'bound', status: 'unverified' })
  f.rows.push({ ...row, status: 'on' })
  assert.deepEqual((await source(true)).aura, { match: 'bound', status: 'ambiguous' })
  f.rows = [{ ...row, status: 'on', connection: 'Wi-Fi 5 GHz', activity: '12/25/2026 10:11 AM' }]
  assert.deepEqual((await source(false)).aura, {
    match: 'bound', status: 'on', band: '5 GHz', activity: '12/25/2026 10:11 AM',
  })
  f.save({ ...pin, mac: other.mac })
  assert.equal((await source(false)).aura, undefined)
  f.save({ ...pin, access: 'local' })
  assert.equal((await source(false)).aura, undefined)
  rmSync(f.path)
  assert.equal((await source(true)).aura, undefined)
})

test('Aura Ink: concurrent listeners share one read but keep separate grants and check for withdrawal', async t => {
  const f = fixture(t)
  f.save({ ...pin, access: 'local' })
  const source = f.source()
  assert.equal(source.aura(false), true)
  assert.equal(source.aura(true), false)
  assert.equal(source.aura(), false)
  const [remote, local] = await Promise.all([source(true), source(false)])
  assert.equal(f.reads, 1)
  assert.deepEqual(remote, { checked: local.checked, devices: local.devices })
  assert.equal(local.aura.match, 'bound')
  const paused = Promise.withResolvers()
  f.wait = paused.promise
  const pending = source(false)
  chmodSync(f.path, 0o644)
  paused.resolve()
  const changed = await pending
  assert.equal(changed.aura, undefined)
  assert.deepEqual(changed.devices, local.devices)
  assert.equal(source.aura(false), false)
})

test('Aura Ink: unsafe or invalid bindings disable the card without losing Network Devices', async t => {
  const f = fixture(t)
  for (const config of [null, {}, { mac }, { ...pin, access: 'public' }, { ...pin, token: 'secret' },
    ...['', 1, '00:00:00:00:00:00', 'ff:ff:ff:ff:ff:ff', '01:00:00:00:00:01', '02:ab:00:00:00', `${mac}/`, 'Aura-Demo']
      .map(mac => ({ ...pin, mac }))]) {
    f.save(config)
    const source = f.source()
    assert.equal(source.aura(false), false)
    assert.equal(source.aura(true), false)
    const result = await source(false)
    assert.equal(result.aura, undefined)
    assert.equal(result.devices.length, 2)
  }
  writeFileSync(f.path, '{')
  assert.equal(f.source().aura(false), false)
  f.save(pin)
  chmodSync(f.directory, 0o755)
  assert.equal(f.source().aura(false), false)
  chmodSync(f.directory, 0o700)
  linkSync(f.path, join(f.directory, 'copy'))
  assert.equal(f.source().aura(false), false)
  rmSync(f.path)
  symlinkSync('copy', f.path)
  assert.equal(f.source().aura(true), false)
})
