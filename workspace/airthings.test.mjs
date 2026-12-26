import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, linkSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { airthingsSource } from './airthings.mjs'
import { decode } from './airthings/reader.mjs'

const binding = 'b'.repeat(64)
const values = { radon: 0, radonLong: 74, co2: 800, voc: 120, temperature: 21.75, humidity: 44.5, pressure: 990.1 }
const period = 300000, week = 7 * 24 * 3600000
const now = 1_800_000_000_000

function folderFor(t) {
  const folder = mkdtempSync(join(tmpdir(), 'test-wave-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

function fixture(t) {
  const folder = folderFor(t)
  const config = join(folder, 'device.json'), history = join(folder, 'history.sqlite')
  writeFileSync(config, JSON.stringify({ binding }), { mode: 0o600 })
  return { folder, config, history }
}

test('Wave Plus: the Mac reader builds and identifies the model and peripheral without Bluetooth', {
  skip: process.platform !== 'darwin',
}, t => {
  const output = join(folderFor(t), 'check')
  const swift = (...args) => execFileSync('/usr/bin/swiftc', ['-parse-as-library', '-warnings-as-errors', 'WavePlus.swift', ...args],
    { cwd: join(import.meta.dirname, 'airthings') })
  swift('-typecheck', 'Reader.swift')
  swift('IdentityTests.swift', '-o', output)
  execFileSync(output)
})

test('Wave Plus: validated little-endian sensor frames, reserved words and missing measurements', () => {
  const bytes = Buffer.alloc(20, 255)
  bytes[0] = 1
  bytes[1] = 89
  for (const [i, value] of [0, 74, 2175, 49505, 800, 120].entries()) bytes.writeUInt16LE(value, 4 + i * 2)
  const frame = () => bytes.toString('base64')
  assert.deepEqual(decode(frame()), values)
  assert.deepEqual(decode(bytes.subarray(0, 16).toString('base64')), values)
  for (const invalid of [null, [], '', frame() + ' ', bytes.subarray(0, 15).toString('base64')]) assert.equal(decode(invalid), undefined)
  bytes[0] = 2
  assert.equal(decode(frame()), undefined)
  bytes[0] = 1
  bytes.writeUInt16LE(16383, 4)
  bytes.writeUInt16LE(16384, 6)
  bytes.writeUInt16LE(65535, 12)
  bytes.writeUInt16LE(0, 14)
  assert.deepEqual(decode(frame()), { ...values, radon: 16383, radonLong: null, co2: null, voc: 0 })
  bytes.fill(255, 1)
  assert.equal(decode(frame()), undefined)
})

test('Wave Plus: only successful checks persist, one per slot with seven-day expiry and no identifiers in responses', async t => {
  t.mock.timers.enable({ apis: ['Date'], now })
  const { folder, history } = fixture(t)
  let result = { binding, values: { ...values, extra: 'hidden' } }, calls = 0
  const read = async () => { calls++; return result }
  const source = airthingsSource({ folder, read })
  assert.equal(source().stale, true)
  assert.equal(calls, 0)
  await Promise.all([source.sample(), source.sample()])
  assert.equal(calls, 1)
  assert.equal(source().stale, false)
  assert.deepEqual({ ...source().rows[0] }, { ...values, time: now })
  assert.equal(statSync(history).mode & 0o777, 0o600)
  assert.doesNotMatch(JSON.stringify(source()), /hidden|binding|b{64}/)
  t.mock.timers.tick(1000)
  result = { binding, values: { ...values, radon: null } }
  await source.sample()
  assert.equal(source().rows.length, 1)
  assert.equal(source().rows[0].radon, null)
  t.mock.timers.tick(period)
  result = { binding, values }
  await source.sample()
  assert.equal(source().rows.length, 2)
  assert.deepEqual(source('latest').rows, [source().rows.at(-1)])
  t.mock.timers.tick(period)
  result = { error: 'permission' }
  await source.sample()
  assert.equal(source().stale, true)
  assert.equal(source().error, 'permission')
  assert.equal(source().rows.length, 2)
  const restarted = airthingsSource({ folder, read })
  assert.equal(restarted().rows.length, 2)
  t.mock.timers.tick(period + 1)
  assert.equal(restarted().stale, true)
  t.mock.timers.tick(week - 3 * period)
  await restarted.sample()
  assert.equal(restarted().rows.length, 1)
  assert.equal(restarted().rows[0].time, now + 1000 + period)
  t.mock.timers.tick(period)
  await restarted.sample()
  assert.deepEqual(restarted().rows, [])
  assert.equal(calls, 6)
})

test('Wave Plus: compare two completed hours per metric; one latest row, no interpolated gaps or radon deltas', async t => {
  t.mock.timers.enable({ apis: ['Date'], now })
  const { folder } = fixture(t)
  let result
  const read = async () => result
  const source = airthingsSource({ folder, read })
  // Two old outliers, 24 closed intervals and a partial slot with a spike.
  for (let i = -2; i <= 24; i++) {
    result = { binding, values: {
      ...values,
      co2: i < 0 || i === 24 ? 4000 : 600 + i,
      humidity: [3, 8, 14].includes(i) ? null : i < 12 ? 39 : 39.5,
      temperature: [11, 12].includes(i) ? null : 23,
      pressure: [13, 16, 21].includes(i) ? null : 981,
      voc: i === 19 ? 875 : 0,
    } }
    await source.sample()
    if (i !== 24) t.mock.timers.tick(period)
  }
  t.mock.timers.tick(78_000)
  const summary = source('latest')
  assert.deepEqual(summary.rows, source().rows.slice(-1))
  assert.equal(summary.rows[0].co2, 4000)
  assert.deepEqual(summary.comparison, source().comparison)
  assert.deepEqual(summary.comparison, {
    end: now + 26 * period,
    metrics: {
      co2: { previous: 12, recent: 12, from: 605.5, to: 617.5 },
      humidity: { previous: 10, recent: 11, from: 39, to: 39.5 },
      temperature: { previous: 11, recent: 11 },
      pressure: { previous: 12, recent: 9 },
      voc: { previous: 12, recent: 12, from: 0, to: 0 },
    },
  })
  result = { binding, values: { ...values, co2: null } }
  await source.sample()
  assert.deepEqual(source('latest').comparison.metrics.co2, { previous: 12, recent: 12 })
  result = { error: 'bluetooth' }
  await source.sample()
  assert.equal(source().stale, true)
  assert.equal(source().comparison.metrics.voc.to, undefined)
  t.mock.timers.tick(2 * period + 1)
  const restarted = airthingsSource({ folder, read })
  assert.equal(restarted().stale, true)
  assert.equal(restarted('latest').comparison.metrics.voc.to, undefined)
})

test('Wave Plus: one retry for a busy radio, no double start, no reads after stop or device changes', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now })
  const { folder, config } = fixture(t)
  let calls = 0, attempts = 0
  const read = async () => ++calls % 2 === 1 ? { error: 'timeout' } : { binding, values }
  const wait = async ms => { assert.equal(ms, 15000); attempts++ }
  const source = airthingsSource({ folder, read, wait })
  source.start()
  source.start()
  await source.sample()
  assert.equal(attempts, 1)
  assert.equal(source().rows.length, 1)
  t.mock.timers.tick(period)
  assert.equal(calls, 3)
  await source.sample()
  assert.equal(source().rows.length, 2)
  assert.equal(calls, 4)
  source.stop()
  t.mock.timers.tick(period)
  await source.sample()
  assert.equal(calls, 4)
  const missing = airthingsSource({ folder, read: async () => ({ error: 'missing' }), wait })
  await missing.sample()
  assert.equal(attempts, 3)
  assert.equal(missing().error, 'missing')
  const wrong = airthingsSource({ folder, read: async () => ({ binding: 'f'.repeat(64), values }) })
  await wrong.sample()
  assert.equal(wrong().error, 'binding')
  assert.equal(wrong().rows.length, 2)
  const replace = airthingsSource({ folder, read, wait: async () => rmSync(config) })
  await replace.sample()
  assert.equal(calls, 5)
  assert.throws(replace, /binding/)
  assert.equal(airthingsSource({ folder, read }), undefined)
})

test('Wave Plus: unsafe configuration and history files remain untouched', async t => {
  const { folder, config, history } = fixture(t)
  const read = async () => ({ binding, values })
  chmodSync(config, 0o644)
  assert.equal(airthingsSource({ folder, read }), undefined)
  chmodSync(config, 0o600)
  const source = airthingsSource({ folder, read })
  const other = join(folder, 'other')
  writeFileSync(other, 'keep', { mode: 0o600 })
  for (const link of [symlinkSync, linkSync]) {
    link(other, history)
    await source.sample()
    assert.throws(source)
    assert.equal(readFileSync(other, 'utf8'), 'keep')
    rmSync(history)
  }
  writeFileSync(history, 'private', { mode: 0o644 })
  chmodSync(history, 0o644)
  await source.sample()
  assert.throws(source)
  assert.equal(readFileSync(history, 'utf8'), 'private')
})
