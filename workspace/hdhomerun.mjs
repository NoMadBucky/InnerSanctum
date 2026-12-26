import { lookup } from 'node:dns'
import { get } from 'node:http'
import { isIPv4 } from 'node:net'
import { readDeviceJSON } from './device-json.mjs'
import { privateJSON } from './preferences.mjs'

function binding(config) {
  if (isIPv4(config?.host) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(config.host)
      && typeof config.deviceId === 'string' && /^[0-9A-F]{8}$/.test(config.deviceId)
      && ['local', 'both'].includes(config.access) && Object.keys(config).length === 3) return config
}

const unavailable = () => new Error('HDHomeRun unavailable')
const percent = n => Number.isFinite(n) && n >= 0 && n <= 100 ? n : null

function tuners(rows) {
  if (!Array.isArray(rows) || rows.length !== 2) throw unavailable()
  return ['tuner0', 'tuner1'].map(resource => {
    const row = rows.find(item => item?.Resource === resource)
    if (!row) throw unavailable()
    // This model reports only Resource when idle. Do not count unfamiliar
    // or incomplete activity reports as available tuners.
    if (Object.keys(row).length === 1) return { state: 'idle' }
    const strength = percent(row.SignalStrengthPercent)
    const quality = percent(row.SignalQualityPercent)
    const symbol = percent(row.SymbolQualityPercent)
    if (strength !== null || quality !== null || symbol !== null
        || (Number.isFinite(row.Frequency) && row.Frequency > 0)
        || (Number.isFinite(row.NetworkRate) && row.NetworkRate > 0)) {
      return { state: 'active', strength, quality, symbol }
    }
    return { state: 'unknown' }
  })
}

function channels(rows) {
  if (!Array.isArray(rows) || rows.length > 2048) throw unavailable()
  return rows.map(row => {
    const number = row?.GuideNumber, name = row?.GuideName
    if (typeof number !== 'string' || !/^\d{1,5}(?:\.\d{1,4})?$/.test(number)
        || typeof name !== 'string' || !name.trim() || name.length > 64
        || /[\p{C}<>]|:\/\//u.test(name)) throw unavailable()
    // Both the dedicated flag and the comma-separated Tags format are in
    // use. Never forward other tags, stream locations or viewing details.
    const favorite = row.Favorite === 1 || (typeof row.Tags === 'string'
      && row.Tags.split(',').some(tag => tag.trim() === 'favorite'))
    return { number, name: name.trim(), favorite }
  }).sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }))
}

// Channel buttons send keys to an already open Android app. The tuner
// connection itself remains read-only. Check the audience and the live
// lineup again, and avoid changing channels while capacity is uncertain.
export async function checkChannel(source, signal, remote, number, station) {
  const lineup = await source?.(signal, remote, 'lineup')
  const matches = lineup?.channels.filter(channel => channel.number === number)
  if (matches?.length !== 1 || matches[0].name !== station) return false
  signal.throwIfAborted()
  const status = await source(signal, remote, 'status')
  return !!status && status.tuners.some(tuner => tuner.state === 'idle')
    && status.tuners.every(tuner => ['idle', 'active'].includes(tuner.state)) && source.available(remote)
}

export function hdHomeRunSource(directory, {
  readConfig = () => privateJSON(directory, 'hdhomerun.json', null, 1024),
  resolve = lookup, connect = get,
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  const { host, deviceId, access } = approved
  function available(remote) {
    if (typeof remote !== 'boolean') return false
    const config = binding(readConfig())
    return config?.host === host && config.deviceId === deviceId && config.access === access
      && (!remote || access === 'both')
  }
  const source = async (signal, remote, action) => {
    if (!available(remote) || !['status', 'lineup'].includes(action)) return
    const job = AbortSignal.any([signal, AbortSignal.timeout(5000)])
    job.throwIfAborted()
    const options = {
      hostname: `hdhr-${deviceId.toLowerCase()}.local`, port: 80, family: 4, agent: false,
      signal: job, headers: { Host: host, Accept: 'application/json' },
      lookup(name, options, done) {
        resolve(name, { family: 4, all: true }, (error, records) => {
          if (error || !records?.length || records.some(r => r.address !== host)
              || job.aborted || !available(remote)) return done(unavailable())
          done(null, host, 4)
        })
      },
    }
    // Validate the hardware before each read. Ignore DeviceAuth, advertised
    // URLs, viewing details and stream addresses, even on a matching device.
    const { data: device } = await readDeviceJSON(connect, options, '/discover.json', 16_384)
    job.throwIfAborted()
    if (!available(remote)) return
    if (device?.DeviceID !== deviceId || device.ModelNumber !== 'HDFX-2US' || device.TunerCount !== 2) throw unavailable()
    const { data } = await readDeviceJSON(connect, options, `/${action}.json`, action === 'status' ? 16_384 : 524_288)
    const result = action === 'status' ? { model: 'FLEX DUO', tuners: tuners(data) } : { channels: channels(data) }
    job.throwIfAborted()
    if (available(remote)) return { checked: Date.now(), ...result }
  }
  source.available = available
  return source
}
