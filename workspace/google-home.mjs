import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { isIPv4 } from 'node:net'
import { join } from 'node:path'
import { privateJSON } from './preferences.mjs'

const root = join(import.meta.dirname, 'projector')
const python = join(root, '.venv/bin/python')
const deviceId = /^[a-z0-9-]{1,32}$/
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const instance = /^[a-zA-Z0-9_-]{1,63}$/
const percent = value => Number.isInteger(value) && value >= 0 && value <= 100

function bindings(config) {
  if (!Array.isArray(config) || !config.length || config.length > 24) return
  const pins = new Map(), receivers = new Set(), addresses = new Set()
  for (const device of config) {
    if (typeof device?.id !== 'string' || !deviceId.test(device.id) || typeof device.label !== 'string'
        || !device.label.trim() || device.label.length > 80 || /[\x00-\x1f\x7f]/.test(device.label)
        || !isIPv4(device.host) || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(device.host)
        || typeof device.receiver !== 'string' || !uuid.test(device.receiver)
        || typeof device.instance !== 'string' || !instance.test(device.instance) || typeof device.control !== 'boolean'
        || Object.keys(device).length !== 6 || pins.has(device.id) || receivers.has(device.receiver) || addresses.has(device.host)) return
    const { id, label, host, receiver, instance: service, control } = device
    pins.set(id, { label: label.trim(), host, receiver, instance: service, control })
    receivers.add(receiver)
    addresses.add(host)
  }
  return pins
}

function worker(command, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(python, ['-BEs', join(root, 'google-home.py')], { timeout: 11_000, maxBuffer: 4096,
      signal, env: { PATH: '/usr/bin:/bin' } }, (error, output) => {
      if (error) return reject(new Error('Google Home unavailable'))
      try { resolve(JSON.parse(output)) } catch { reject(new Error('Invalid Cast result')) }
    })
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify(command))
  })
}

export function googleHomeSource(directory, { run = worker, readConfig = () => privateJSON(directory, 'google-home.json', null, 8192) } = {}) {
  const pins = bindings(readConfig())
  if (!pins || (run === worker && !existsSync(python))) return
  const approved = (id, pin) => {
    const next = bindings(readConfig())?.get(id)
    return next && next.host === pin.host && next.receiver === pin.receiver && next.instance === pin.instance
      && next.control === pin.control && next.label === pin.label
  }
  const busy = new Set()
  const source = async ({ grant, id, action, ...fields }, signal) => {
    const writing = action !== 'status'
    const pin = pins.get(id)
    if (!pin || Object.keys(fields).length !== Number(writing) ||
        (writing && !(action === 'volume' && percent(fields.value)) && !(action === 'mute' && typeof fields.value === 'boolean'))) {
      return { status: 400 }
    }
    if (!approved(id, pin)) return { status: 503, result: { error: 'binding' } }
    if (writing && !pin.control) return { status: 409, result: { error: 'readOnly' } }
    if (busy.has(id)) return { status: 409, result: { error: 'busy' } }
    signal.throwIfAborted()
    busy.add(id)
    try {
      const { host, receiver, instance } = pin
      const result = await run({ host, receiver, instance, action, ...fields }, signal)
      signal.throwIfAborted()
      if (!approved(id, pin)) return { status: 503, result: { error: writing ? 'unconfirmed' : 'binding' } }
      if (result?.error === 'unsupported') return { status: 409, result: { error: 'unsupported' } }
      if (result?.error === 'identity') return { status: 503, result: { error: 'identity' } }
      if (!result || result.error || !Object.hasOwn(result, 'volume')) throw new Error()
      return { status: 200, result: { checked: Date.now(), control: pin.control, state: {
        volume: percent(result.volume) ? result.volume : null, muted: typeof result.muted === 'boolean' ? result.muted : null,
        adjustable: result.adjustable === true,
      } } }
    } catch {
      signal.throwIfAborted()
      return { status: 503, result: { error: writing ? 'unconfirmed' : 'unavailable' } }
    } finally {
      busy.delete(id)
    }
  }
  source.devices = () => [...pins].filter(([id, pin]) => approved(id, pin)).map(([id, { label }]) => ({ id, label }))
  return source
}
