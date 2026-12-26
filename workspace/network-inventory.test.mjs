import assert from 'node:assert/strict'
import { chmodSync, linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { networkInventorySource } from './network-inventory.mjs'

function sample() {
  const date = '2025-03-01'
  return {
    schema: 1, access: 'local',
    gateway: { checked: Date.parse(date), devices: [
      { id: 'IF-001', name: 'Phone', address: '10.0.0.2', connection: 'Wi-Fi', status: 'on', role: 'Phone' },
      { id: 'IF-002', name: 'Phone', address: '', connection: 'Ethernet', status: 'off', role: 'Unidentified' },
    ] },
    equipment: ['Hub', 'Cabinet', 'Other'].map(name => ({ name, model: 'Example', role: 'Lab', source: 'Check', date })),
    storage: [
      { kind: 'nas', name: 'Cabinet', date, detail: 'One pool', next: 'Review quotas', volumes: [
        { name: 'A', total: 40, free: 10, use: 'Two shares' }, { name: 'B', total: 80, free: 0, use: 'Three shares' },
      ] },
      { kind: 'capsule', name: 'Other', date, detail: 'Offline', next: 'Confirm access', volumes: [] },
    ],
    review: [{ name: 'Builds', date, bytes: 3210, detail: 'May be in use' }],
    backups: [{ name: 'Notebook', date, state: 'Local copy', evidence: 'File present', next: 'Restore test' }],
    versions: [
      { asset: 'Hub', component: 'Base', version: '4.2 (3)', basis: 'Advertised', date, source: 'Device' },
      { asset: 'Cabinet', component: 'OS', version: null, basis: 'Unknown', date, source: 'No reading' },
    ],
  }
}

function fixture(t) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'inventory-test-')))
  t.after(() => rmSync(parent, { recursive: true, force: true }))
  const root = join(parent, 'reports')
  mkdirSync(root, { mode: 0o700 })
  const file = join(root, 'network-inventory.json')
  const save = data => writeFileSync(file, JSON.stringify(data), { mode: 0o600 })
  return { parent, root, file, save, read: networkInventorySource(root) }
}

test('Network inventory: one source per report, counted volumes, unknown disks and revocable audience', t => {
  const { root, save, read } = fixture(t)
  writeFileSync(join(root, 'private-shortlist.json'), '{"path":"private-item"}', { mode: 0o600 })
  assert.equal(read(false), undefined)
  const data = sample()
  save(data)
  assert.equal(read(), undefined)
  assert.equal(read(true), undefined)
  const local = read(false)
  assert.deepEqual(local.summary, { checked: data.gateway.checked, records: 2, on: 1,
    space: [{ kind: 'nas', free: 10, date: data.storage[0].date }] })
  assert.equal(local.storage[0].total, 120)
  assert.equal(local.storage[1].free, null)
  assert.doesNotMatch(JSON.stringify(local), /private-item|"(?:access|schema)":/)
  data.access = 'both'
  save(data)
  assert.deepEqual(read(true), local)
  data.access = 'local'
  save(data)
  assert.equal(read(true), undefined)
})

test('Network inventory: labels never join equipment and several NAS readings stay separate', t => {
  const { save, read } = fixture(t)
  const data = sample()
  data.equipment[0].name = data.versions[0].asset = 'Phone'
  data.storage[1].kind = 'nas'
  save(data)
  const report = read(false)
  assert.deepEqual(report.summary.space, [])
  assert.deepEqual(report.devices, data.gateway.devices)
  assert.equal(report.equipment.length, 3)
  assert.equal(report.storage[0].free, 10)
  assert.equal(report.storage[1].free, null)
  data.storage[0].kind = 'studio'
  data.storage[0].volumes[0].free = 0
  save(data)
  assert.deepEqual(read(false).summary.space, [{ kind: 'studio', free: 0, date: data.storage[0].date }])
})

test('Network inventory: reject private extras, malformed or duplicated observations and impossible space', t => {
  const { save, read } = fixture(t)
  for (const change of [
    a => { a.access = 'any' }, a => { a.schema++ }, a => { a.gateway.checked = Date.now() + 86400000 },
    a => { a.gateway.devices[0].name = '00:01:02:03:04:05' }, a => { a.gateway.devices[0].name = 'router-001122334455' },
    a => { a.gateway.devices[0].name = 'tuner-ABCD1234' }, a => { a.gateway.devices[0].name = 'visitor-8.8.8.8' },
    a => { a.gateway.devices[0].name = 'SN123456789' }, a => { a.gateway.devices[1].role = '?' },
    a => { a.gateway.devices[1].name = '00 01 02 03 04 05' }, a => { a.equipment[0].model = 'aabb-ccdd-eeff' },
    a => { a.gateway.devices[1].address = '8.8.8.8' }, a => { a.gateway.devices[0].activity = 'today' },
    a => { a.gateway.devices[0].id = 'IF-002' }, a => { a.gateway.devices = new Array(4097).fill(null) },
    a => { a.equipment[0].name = 'cABinet' }, a => { a.equipment[0].serial = 'private' },
    a => { a.equipment[0].model = 'aabb.ccdd.eeff' }, a => { a.equipment[0].source = 'contact@example.com' },
    a => { a.storage[0].name = 'Unknown server' }, a => { a.versions[0].asset = 'Phone' },
    a => { a.versions.push(a.versions[0]) }, a => { a.review[0].detail = '/Volumes/Secret' },
    a => { a.storage[0].volumes[0].free = 41 }, a => { a.storage[0].volumes[0].total = 0 },
    a => { a.storage[0].volumes[1].name = 'a' }, a => { a.storage[0].date = '2025-02-29' },
    a => { a.storage[0].volumes[1].name = 'A ' }, a => { a.storage[0].volumes[0].total = Number.MAX_SAFE_INTEGER },
    a => { a.review[0].bytes = -1 }, a => { a.review[0].date = '' }, a => { a.review[0].path = 'file' },
    a => { a.backups[0].name = '~/private' }, a => { a.backups[0].next = 'a'.repeat(421) },
    a => { a.versions[1].version = '99' }, a => { a.versions[0].basis = 'Recommended' },
    a => { a.versions[0].source = '<a href=example>' }, a => { a.backups[0].state = 'Safe' },
  ]) {
    const data = sample()
    change(data)
    save(data)
    assert.equal(read(false), undefined, change.toString())
  }
})

test('Network inventory: reject unsafe directory, loose permissions, links, oversized or malformed reports', t => {
  const { parent, root, file, save, read } = fixture(t)
  save(sample())
  const shortcut = join(parent, 'shortcut')
  symlinkSync(root, shortcut)
  assert.equal(networkInventorySource(shortcut)(false), undefined)
  chmodSync(root, 0o755)
  assert.equal(read(false), undefined)
  chmodSync(root, 0o700)
  chmodSync(file, 0o644)
  assert.equal(read(false), undefined)
  chmodSync(file, 0o600)
  writeFileSync(file, '{')
  assert.equal(read(false), undefined)
  writeFileSync(file, JSON.stringify(sample()) + ' '.repeat(1_000_001))
  assert.equal(read(false), undefined)
  save(sample())
  assert.ok(read(false))
  const copy = join(parent, 'report.json')
  linkSync(file, copy)
  assert.equal(read(false), undefined)
  rmSync(file)
  symlinkSync(copy, file)
  assert.equal(read(false), undefined)
})
