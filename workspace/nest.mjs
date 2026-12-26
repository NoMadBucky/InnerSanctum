import { createHash } from 'node:crypto'
import { loginPasswordItem } from './keychain.mjs'
import { privateJSON } from './preferences.mjs'
import { responseJSON } from './response-json.mjs'

const api = 'https://smartdevicemanagement.googleapis.com/v1'
const trait = 'sdm.devices.traits.'
const type = 'sdm.devices.types.THERMOSTAT'
const modes = ['HEAT', 'COOL', 'HEATCOOL', 'OFF']
const ecoModes = ['MANUAL_ECO', 'OFF']
const timerModes = ['ON', 'OFF']
export const nestScope = 'https://www.googleapis.com/auth/sdm.service'
export const nestProject = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/
export const nestClient = /^[a-z0-9-]{8,160}\.apps\.googleusercontent\.com$/
const secret = /^[\w.~-]{8,1200}$/
const bearer = /^[\w.~+/-]{8,4096}={0,2}$/
const deviceId = /^[\w-]{1,512}$/

export const nestLogin = () => loginPasswordItem('local.innersanctum.workspace.nest', 'device-access')
export const thermostatId = (device, project) => {
  const prefix = `enterprises/${project}/devices/`
  const id = typeof device?.name === 'string' && device.name.startsWith(prefix) && device.name.slice(prefix.length)
  return device?.type === type && id && deviceId.test(id) ? id : null
}

class NestError extends Error {
  constructor(status) {
    super('Nest request unavailable')
    this.status = status
  }
}

async function json(get, url, signal, options) {
  const response = await get(url, { ...options, signal, redirect: 'error' })
  if (!response.ok) {
    await response.body?.cancel()
    throw new NestError(response.status)
  }
  return responseJSON(response, 131072)
}

export async function nestToken(fields, signal, get = fetch) {
  const tokens = await json(get, 'https://oauth2.googleapis.com/token', signal, {
    method: 'POST', body: new URLSearchParams(fields),
  })
  if (typeof tokens.access_token !== 'string' || !bearer.test(tokens.access_token)
      || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0
      || (tokens.scope && tokens.scope !== nestScope)) throw new Error('Invalid Nest token response')
  return { access: tokens.access_token, refresh: tokens.refresh_token, expires: Date.now() + tokens.expires_in * 1000 }
}

export function nestDevices(project, access, signal) {
  if (!nestProject.test(project) || !bearer.test(access)) throw new Error('Invalid device access project')
  return json(fetch, `${api}/enterprises/${project}/devices`, signal, { headers: { Authorization: `Bearer ${access}` } })
}

export function nestCredential(value) {
  if (!value || typeof value !== 'object' || typeof value.project !== 'string' || !nestProject.test(value.project)
      || typeof value.client !== 'string' || !nestClient.test(value.client)
      || typeof value.secret !== 'string' || !secret.test(value.secret)
      || typeof value.refresh !== 'string' || !bearer.test(value.refresh) || value.refresh.length > 1200) return null
  return Buffer.from(JSON.stringify({
    project: value.project, client: value.client, secret: value.secret, refresh: value.refresh,
  })).toString('base64url')
}

function bound(value) {
  return value && typeof value.project === 'string' && nestProject.test(value.project)
    && typeof value.device === 'string' && deviceId.test(value.device)
    && typeof value.control === 'boolean' && Object.keys(value).length === 3 ? value : null
}

const option = (value, supported) => supported.includes(value) ? value : null
const options = (list, supported) => Array.isArray(list) ? supported.filter(value => list.includes(value)) : []
const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null

function snapshot(device) {
  const t = device.traits ?? {}
  const info = name => t[trait + name] ?? {}
  const mode = info('ThermostatMode'), eco = info('ThermostatEco'), set = info('ThermostatTemperatureSetpoint')
  const fan = info('Fan')
  const result = {
    online: option(info('Connectivity').status, ['ONLINE', 'OFFLINE']),
    scale: option(info('Settings').temperatureScale, ['CELSIUS', 'FAHRENHEIT']),
    temperature: number(info('Temperature').ambientTemperatureCelsius, -50, 80),
    humidity: number(info('Humidity').ambientHumidityPercent, 0, 100),
    hvac: option(info('ThermostatHvac').status, ['HEATING', 'COOLING', 'OFF']),
    mode: option(mode.mode, modes), modes: options(mode.availableModes, modes),
    eco: option(eco.mode, ecoModes), ecoModes: options(eco.availableModes, ecoModes),
    ecoHeat: number(eco.heatCelsius, 0, 50), ecoCool: number(eco.coolCelsius, 0, 50),
    heat: number(set.heatCelsius, 0, 50), cool: number(set.coolCelsius, 0, 50),
    fan: option(fan.timerMode, timerModes),
    fanUntil: typeof fan.timerTimeout === 'string' && /^\d{4}-\d\d-\d\dT/.test(fan.timerTimeout)
      ? number(Date.parse(fan.timerTimeout), 0, 8.64e15) : null,
  }
  const { mode: active, eco: saving, heat, cool, fan: running, fanUntil } = result
  result.version = createHash('sha256').update(JSON.stringify([active, saving, heat, cool, running, fanUntil])).digest('hex')
  return result
}

function valid(action, fields) {
  const own = Object.keys(fields)
  if (action === 'status') return !own.length
  if (typeof fields.version !== 'string' || !/^[\da-f]{64}$/.test(fields.version)) return false
  if (action === 'mode') return own.length === 2 && modes.includes(fields.value)
  if (action === 'eco') return own.length === 2 && ecoModes.includes(fields.value)
  if (action === 'fan') return own.length === 2 && Number.isInteger(fields.seconds) && fields.seconds >= 0 && fields.seconds <= 43_200
  if (action !== 'setpoints' || own.some(key => !['version', 'heat', 'cool'].includes(key)) || own.length < 2) return false
  return own.filter(key => key !== 'version').every(key => number(fields[key], 0, 50) !== null)
}

function command(action, fields, state) {
  if (action === 'mode' && state.modes.includes(fields.value) && state.eco !== 'MANUAL_ECO') {
    return { command: 'sdm.devices.commands.ThermostatMode.SetMode', params: { mode: fields.value } }
  }
  if (action === 'eco' && state.ecoModes.includes(fields.value)) {
    return { command: 'sdm.devices.commands.ThermostatEco.SetMode', params: { mode: fields.value } }
  }
  if (action === 'fan' && state.fan) {
    return { command: 'sdm.devices.commands.Fan.SetTimer', params: fields.seconds
      ? { timerMode: 'ON', duration: `${fields.seconds}s` } : { timerMode: 'OFF' } }
  }
  if (action !== 'setpoints' || state.eco === 'MANUAL_ECO') return
  const { heat, cool } = fields
  const base = 'sdm.devices.commands.ThermostatTemperatureSetpoint.'
  if (state.mode === 'HEAT' && state.heat !== null && heat !== undefined && cool === undefined) {
    return { command: `${base}SetHeat`, params: { heatCelsius: heat } }
  }
  if (state.mode === 'COOL' && state.cool !== null && heat === undefined && cool !== undefined) {
    return { command: `${base}SetCool`, params: { coolCelsius: cool } }
  }
  if (state.mode === 'HEATCOOL' && state.heat !== null && state.cool !== null && heat !== undefined && cool !== undefined && heat < cool) {
    return { command: `${base}SetRange`, params: { heatCelsius: heat, coolCelsius: cool } }
  }
}

export function nestSource(directory, { get = fetch, key = nestLogin(), readConfig = () => privateJSON(directory, 'nest.json', null, 2048) } = {}) {
  const pin = bound(readConfig())
  if (!pin) return
  const current = () => {
    const config = bound(readConfig())
    return config?.project === pin.project && config.device === pin.device && config.control === pin.control
  }
  const url = `${api}/enterprises/${pin.project}/devices/${pin.device}`
  let token, busy = false

  const source = async ({ grant, action, ...fields }, signal) => {
    if (!valid(action, fields)) return { status: 400 }
    const reading = action === 'status'
    if (!current()) return { status: 503, result: { error: 'binding' } }
    if (!reading && !pin.control) return { status: 409, result: { error: 'readOnly' } }
    if (busy) return { status: 409, result: { error: 'busy' } }
    busy = true
    let sending = false
    const job = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
    const reply = (state, status = 200, error) => ({ status, result: { state, checked: Date.now(), control: pin.control, error } })
    try {
      const stored = await key.read(job)
      let login
      try { login = JSON.parse(Buffer.from(stored ?? '', 'base64url').toString()) } catch {}
      if (login?.project !== pin.project || !nestCredential(login)) {
        token = undefined
        return { status: 503, result: { error: 'authorize' } }
      }
      if (token?.stored !== stored || token.expires < Date.now() + 60_000) {
        const fresh = await nestToken({ grant_type: 'refresh_token', client_id: login.client,
          client_secret: login.secret, refresh_token: login.refresh }, job, get)
        token = { stored, expires: fresh.expires, access: fresh.access }
      }
      const headers = { Authorization: `Bearer ${token.access}` }
      async function read() {
        job.throwIfAborted()
        if (!current()) throw new Error('Nest binding changed')
        const device = await json(get, url, job, { headers })
        if (!current() || thermostatId(device, pin.project) !== pin.device) throw new Error('Nest binding did not match')
        return snapshot(device)
      }
      const state = await read()
      if (reading) return reply(state)
      if (state.online !== 'ONLINE') return reply(state, 409, 'offline')
      if (fields.version !== state.version) return reply(state, 409, 'changed')
      const body = command(action, fields, state)
      if (!body) return reply(state, 409, 'unsupported')
      job.throwIfAborted()
      if (!current() || await key.read(job) !== stored || !current()) throw new Error('Nest binding changed')
      job.throwIfAborted()
      sending = true
      await json(get, `${url}:executeCommand`, job, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      return reply(await read())
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof NestError && [401, 403].includes(error.status)) token = undefined
      const reason = sending ? 'unconfirmed' : !current() ? 'binding'
        : error instanceof NestError && [400, 401, 403, 404].includes(error.status) ? 'authorize' : 'unavailable'
      return { status: 503, result: { error: reason } }
    } finally {
      busy = false
    }
  }
  source.available = current
  return source
}
