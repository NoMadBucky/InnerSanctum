import { closeSync, constants, fstatSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { binding, directory, readWave } from './airthings/reader.mjs'

const period = 5 * 60_000
const week = 7 * 24 * 60 * 60_000
const fields = ['radon', 'radonLong', 'co2', 'voc', 'temperature', 'humidity', 'pressure']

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
    const order = view === 'latest' ? 'ORDER BY time DESC LIMIT 1' : 'ORDER BY time'
    const rows = history(db => db.prepare(`SELECT time, ${fields.join(', ')} FROM readings
      WHERE binding = ? AND time > ? AND time <= ? ${order}`).all(key, now - week, now))
    return { checked: now, attempted, error, rows, stale: !!error || !rows.length || now - rows.at(-1).time > 2 * period }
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
