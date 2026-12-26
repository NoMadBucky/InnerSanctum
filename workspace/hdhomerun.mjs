import { lookup } from 'node:dns'
import { get } from 'node:http'
import { isIPv4 } from 'node:net'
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
    return { number, name: name.trim() }
  }).sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }))
}

async function read(connect, options, path, limit) {
  const response = await new Promise((resolve, reject) => {
    connect({ ...options, path }, resolve).on('error', reject)
  })
  const type = response.headers['content-type'] ?? ''
  if (response.statusCode !== 200 || !/^application\/json(?:\s*;|$)/i.test(type)
      || response.headers['content-encoding'] || Number(response.headers['content-length']) > limit) {
    response.destroy()
    throw unavailable()
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of response) {
    bytes += chunk.length
    if (bytes > limit) throw unavailable()
    chunks.push(chunk)
  }
  if (!response.complete) throw unavailable()
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
}

export function hdHomeRunSource(directory, {
  readConfig = () => privateJSON(directory, 'hdhomerun.json', null, 1024),
  resolve = lookup, connect = get,
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  const { host, deviceId, access } = approved
  function available(remote) {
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
    const device = await read(connect, options, '/discover.json', 16_384)
    job.throwIfAborted()
    if (!available(remote)) return
    if (device?.DeviceID !== deviceId || device.ModelNumber !== 'HDFX-2US' || device.TunerCount !== 2) throw unavailable()
    const result = action === 'status'
      ? { model: 'FLEX DUO', tuners: tuners(await read(connect, options, '/status.json', 16_384)) }
      : { channels: channels(await read(connect, options, '/lineup.json', 524_288)) }
    job.throwIfAborted()
    if (available(remote)) return { checked: Date.now(), ...result }
  }
  source.available = available
  return source
}
