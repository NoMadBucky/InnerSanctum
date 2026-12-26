import { closeSync, constants, fstatSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { binding, directory, readWave } from './airthings/reader.mjs'

const period = 5 * 60_000
const week = 7 * 24 * 60 * 60_000
const fields = ['radon', 'radonLong', 'co2', 'voc', 'temperature', 'humidity', 'pressure']

// Use complete five-minute slots. A reading near a slot boundary can be
// replaced during that slot, and an elapsed hour need not be a clock hour.
// Radon is already averaged by the instrument and only changes hourly.
export function compareHours(rows, checked, stale) {
  const end = Math.floor(checked / period) * period
  const start = end - 24 * period
  const metrics = {}
  for (const key of ['co2', 'temperature', 'humidity', 'voc', 'pressure']) {
    const slots = Array(24).fill(null)
    for (const row of rows) {
      if (row.time >= start && row.time < end) slots[Math.floor((row.time - start) / period)] = row[key]
    }
    const before = slots.slice(0, 12).filter(Number.isFinite)
    const after = slots.slice(12).filter(Number.isFinite)
    const result = metrics[key] = { previous: before.length, recent: after.length }
    // Two adjacent missed slots can hide a sustained change, even if the
    // total count looks good. Check straight across the hour boundary.
    if (stale || !Number.isFinite(rows.at(-1)?.[key]) || before.length < 10 || after.length < 10
      || slots.some((v, i) => i && !Number.isFinite(v) && !Number.isFinite(slots[i - 1]))) continue
    result.from = median(before)
    result.to = median(after)
  }
  return { end, metrics }
}

function median(values) {
  values.sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function openHistory(folder) {
  const path = join(folder, 'history.sqlite')
  const fd = openSync(path, constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600)
  try {
    const info = fstatSync(fd)
    if (!info.isFile() || info.uid !== process.getuid() || info.nlink !== 1 || (info.mode & 0o077)) {
      throw new Error('Check the private air history')
    }
  } finally {
    closeSync(fd)
  }
  const db = new DatabaseSync(path)
  try {
    db.exec(`PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS readings (
        slot INTEGER PRIMARY KEY, time INTEGER NOT NULL, binding TEXT NOT NULL,
        radon INTEGER, radonLong INTEGER, co2 INTEGER, voc INTEGER,
        temperature REAL, humidity REAL, pressure REAL
      ) STRICT`)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

// The dashboard process owns one sampler, independent of browser sessions.
// HTTP requests only read saved values. No browser can initiate a scan.
export function airthingsSource({ folder = directory, read = readWave, wait = delay } = {}) {
  const key = binding(folder)
  if (!key) return
  let pending, timer, attempted, error, stopped = false
  const bound = () => binding(folder) === key
  function history(run) {
    if (!bound()) throw new Error('Check the monitor binding')
    const db = openHistory(folder)
    try { return run(db) } finally { db.close() }
  }
  async function sample() {
    if (stopped || !bound()) return
    let result
    try {
      result = await read()
      // Short connections from a phone can temporarily occupy the monitor.
      if (['missing', 'connection', 'timeout'].includes(result.error)) {
        await wait(15_000)
        if (stopped || !bound()) return
        result = await read()
      }
    } catch { result = { error: 'reader' } }
    attempted = Date.now()
    if (stopped || !bound()) return
    error = result.error || (result.binding === key ? null : 'binding')
    try {
      history(db => {
        db.prepare('DELETE FROM readings WHERE time <= ? OR time > ? OR binding <> ?').run(attempted - week, attempted, key)
        if (error) return
        const values = fields.map(k => result.values[k])
        if (!values.some(Number.isFinite) || values.some(v => v !== null && !Number.isFinite(v))) {
          error = 'format'
          return
        }
        db.prepare(`INSERT OR REPLACE INTO readings (slot, time, binding, ${fields.join(', ')})
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(Math.floor(attempted / period), attempted, key, ...values)
      })
    } catch { error = 'storage' }
  }
  function snapshot(view) {
    const now = Date.now()
    // At most 24 completed slots and the current one are needed on Home.
    // Return only the latest sample and aggregate numbers on that view.
    const latest = view === 'latest'
    const order = latest ? 'ORDER BY time DESC LIMIT 25' : 'ORDER BY time'
    const rows = history(db => db.prepare(`SELECT time, ${fields.join(', ')} FROM readings
      WHERE binding = ? AND time > ? AND time <= ? ${order}`).all(key, now - week, now))
    if (latest) rows.reverse()
    const stale = !!error || !rows.length || now - rows.at(-1).time > 2 * period
    return { checked: now, attempted, error, rows: latest ? rows.slice(-1) : rows, stale,
      comparison: compareHours(rows, now, stale) }
  }
  snapshot.sample = () => pending ??= sample().finally(() => { pending = undefined })
  snapshot.start = () => {
    if (timer) return
    stopped = false
    timer = setInterval(snapshot.sample, period).unref()
    snapshot.sample()
  }
  snapshot.stop = () => { stopped = true; clearInterval(timer); timer = undefined }
  return snapshot
}
