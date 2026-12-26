import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import { isIPv4 } from 'node:net'
import { privateJSON } from './preferences.mjs'

const catalog = JSON.parse(readFileSync(new URL('./oasis/catalog.json', import.meta.url), 'utf8'))
const queueLimit = 40
// The Side Table reports the wider speed scale used by the LAN protocol.
const drawSpeeds = [200, 1000]
const autoplay = [[0, 'Immediately'], [1, 'Off'], [2, '5 minutes'], [3, '10 minutes'],
  [4, '30 minutes'], [6, '1 hour'], [7, '6 hours'], [8, '12 hours'], [5, '24 hours']]
const playback = {
  0: 'Starting', 2: 'Stopped', 3: 'Centering', 4: 'Drawing', 5: 'Paused', 6: 'Asleep',
  9: 'Error', 11: 'Updating', 13: 'Downloading', 14: 'Busy', 15: 'Live drawing',
}

const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const number = text => /^-?\d+$/.test(text) ? Number(text) : NaN
const color = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
const bool = value => typeof value === 'boolean'
const confirmed = value => value === true
const version = value => typeof value === 'string' && /^[\da-f]{64}$/.test(value)
const slot = value => integer(value, 0, 8191)
const patternId = value => integer(value, 1, 0xffffffff)
const patterns = value => Array.isArray(value) && value.length <= queueLimit && value.every(patternId)
function macAddress(value) {
  if (typeof value !== 'string' || !/^(?:[\da-f]{12}|[\da-f]{2}([:-])(?:[\da-f]{2}\1){4}[\da-f]{2})$/i.test(value)) return null
  return value.replace(/[:-]/g, '').toLowerCase()
}

function binding(value) {
  if (!isIPv4(value?.host) || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(value.host)
      || typeof value.control !== 'boolean' || !macAddress(value.mac)
      || Object.keys(value).length !== 3) return
  return { host: value.host, mac: macAddress(value.mac), control: value.control }
}

function matches(rules, fields) {
  return !!rules && !!fields && typeof fields === 'object' && !Array.isArray(fields)
    && Object.keys(fields).length === Object.keys(rules).length
    && Object.entries(rules).every(([key, valid]) => Object.hasOwn(fields, key) && valid(fields[key]))
}

const lightFields = {
  brightness: value => integer(value, 0, 65535), speed: value => integer(value, -90, 90),
  effect: value => integer(value, 0, 65535), color,
}
const queueEdit = { version, index: slot }
const commands = {
  open: {}, status: {}, play: {}, pause: {}, stop: {}, sleep: {},
  previous: { version }, next: { version },
  select: queueEdit, move: { ...queueEdit, to: slot }, remove: { ...queueEdit, confirm: confirmed },
  append: { patterns: value => patterns(value) && value.length > 0 },
  replace: { version, patterns, confirm: confirmed },
  speed: { value: value => integer(value, ...drawSpeeds) },
  autoplay: { value: value => autoplay.some(([option]) => option === value) },
  repeat: { value: bool }, autoClean: { value: bool },
  lights: { zone: value => value === 1 || value === 2, changes: value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const entries = Object.entries(value)
    return entries.length > 0 && entries.every(([key, field]) => Object.hasOwn(lightFields, key) && lightFields[key](field))
  } },
}
const checkedLights = { ...commands.lights, expected: light => matches(lightFields, light) }

function led(effect, speed, brightness, rgb) {
  const values = { effect: number(effect), speed: number(speed), brightness: number(brightness) }
  if (!Object.entries(values).every(([key, value]) => lightFields[key](value))) return null
  return { ...values, color: color(rgb) ? rgb.toLowerCase() : null }
}

function parseStatus(text) {
  const fields = text.trim().split(';')
  if (fields.length < 17) throw new Error('Invalid table status')
  if (fields[3] && !/^\d+(?:,\d+)*,?$/.test(fields[3])) throw new Error('Invalid table queue')
  const ids = fields[3].split(',').filter(Boolean).map(number)
  const queue = ids.filter(id => id !== 0)
  const [code, error, speed, index, lines, download, maxBrightness, gap] =
    [0, 1, 2, 4, 5, 12, 13, 16].map(index => number(fields[index]))
  if (!integer(code, 0, 255) || !integer(error, 0, 65535) || !/^[01]$/.test(fields[11])
      || !queue.every(patternId) || (queue.length && queue.length !== ids.length)) throw new Error('Invalid table status')
  const bottom = led(fields[19], fields[21], fields[22], fields[23])
  return {
    playback: playback[code] ?? `Unknown (${code})`,
    code, error, busy: fields[11] === '1' || [0, 3, 11, 13, 14].includes(code),
    ready: fields[11] === '0' && [2, 4, 5, 6, 15].includes(code),
    firmware: /^v?\d{1,3}(?:\.\d{1,3}){0,3}$/.test(fields[18]) ? fields[18] : null,
    queue, index: integer(index, 0, queue.length - 1) ? index : null,
    version: createHash('sha256').update(queue.join(',')).digest('hex'),
    lines: integer(lines, 0, Number.MAX_SAFE_INTEGER) ? lines : null,
    download: integer(download, 0, 100) ? download : null,
    speed: integer(speed, 1, 1000) ? speed : null,
    maxBrightness: integer(maxBrightness, 1, 65535) ? maxBrightness : null,
    repeat: bit(fields[15]), autoClean: bit(fields[17]), autoplay: autoplay.some(([option]) => option === gap) ? gap : null,
    lights: [led(fields[6], fields[8], fields[9], fields[10]), ...(bottom ? [bottom] : [])],
  }
}

function bit(value) {
  return value === '1' ? true : value === '0' ? false : null
}

// The app-enabled table interface uses GET even for writes. Use a fresh
// socket with no redirect handling, pooling or implicit request retries.
function readTable(url, signal) {
  return new Promise((resolve, reject) => {
    const budget = AbortSignal.any([signal, AbortSignal.timeout(2500)])
    const request = get(url, { signal: budget, agent: false }, async response => {
      try {
        if (response.statusCode !== 200) throw new Error('Table did not answer')
        const chunks = []
        let bytes = 0
        for await (const chunk of response) {
          bytes += chunk.length
          if (bytes > 8192) throw new Error('Oversized table reply')
          chunks.push(chunk)
        }
        resolve(Buffer.concat(chunks).toString('utf8').trim())
      } catch (error) {
        response.destroy()
        reject(error)
      }
    })
    request.on('error', reject)
  })
}

const buttonCommands = { play: 'CMDPLAY', pause: 'CMDPAUSE', stop: 'CMDSTOP', sleep: 'CMDSLEEP' }
const settingCommands = { speed: 'WRIOASISSPEED', repeat: 'WRIREPEATJOB', autoplay: 'WRIWAITAFTER', autoClean: 'WRIAUTOCLEAN' }

// Produce just the commands the approved operation needs, using fresh table
// state for index-based operations and for unchanged parts of a light setting.
function tableCommands(action, fields, state) {
  const { queue, index } = state
  if ('index' in fields && fields.index >= queue.length) return
  if (Object.hasOwn(buttonCommands, action)) {
    if (action === 'play' && !queue.length) return
    if (action === 'play' && state.code === 15) return [['CMDSTOP'], ['CMDPLAY']]
    return [[buttonCommands[action]]]
  }
  if (Object.hasOwn(settingCommands, action)) {
    if (state[action] === null) return
    return [[settingCommands[action], Number(fields.value)]]
  }
  switch (action) {
    case 'previous':
    case 'next':
      if (!queue.length) return
      return [['CMDCHANGETRACK', action === 'next' ? ((index ?? -1) + 1) % queue.length :
        ((index ?? 0) + queue.length - 1) % queue.length]]
    case 'select':
      return [['CMDCHANGETRACK', fields.index]]
    case 'move':
      if (fields.to >= queue.length || fields.index === fields.to) return
      return [['MOVEJOB', `${fields.index};${fields.to}`]]
    case 'append':
      if (queue.length + fields.patterns.length > queueLimit) return
      return queue.length ? [['ADDJOBLIST', fields.patterns.join(',')]] : replaceQueue(fields.patterns)
    case 'remove': {
      if (queue.length - 1 > queueLimit) return
      return replaceQueue(queue.filter((_, index) => index !== fields.index))
    }
    case 'replace':
      return replaceQueue(fields.patterns)
    case 'lights': {
      const current = state.lights[fields.zone - 1]
      if (!current || !state.maxBrightness) return
      const { brightness, effect, color, speed } = {
        ...current, brightness: state.code === 6 ? 0 : Math.min(current.brightness, state.maxBrightness),
        color: current.color ?? '#ffffff', ...fields.changes,
      }
      if (brightness > state.maxBrightness || (effect !== current.effect && !catalog.effects.some(([id]) => id === effect))) return
      return [[fields.zone === 2 ? 'WRILED2' : 'WRILED', `${effect};0;${color};${speed};${brightness}`]]
    }
  }
}

function replaceQueue(patterns) {
  // The firmware requires playback to stop before replacing WRIJOBLIST.
  return [['CMDSTOP'], ['WRIJOBLIST', patterns.join(',')]]
}

export function oasisSource(directory, {
  readConfig = () => privateJSON(directory, 'oasis.json', null, 1024), run = readTable,
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  function current() {
    const config = binding(readConfig())
    return config?.host === approved.host && config.mac === approved.mac && config.control === approved.control
  }
  let busy = false
  const source = async (input, signal) => {
    const { grant, action, ...fields } = input
    if (typeof action !== 'string' || !Object.hasOwn(commands, action)) return { status: 400 }
    const rules = action === 'lights' && Object.hasOwn(fields, 'expected') ? checkedLights : commands[action]
    if (!matches(rules, fields)) return { status: 400 }
    const reading = action === 'open' || action === 'status'
    if (!reading && !approved.control) return { status: 409, result: { error: 'readOnly' } }
    if (busy) return { status: 409, result: { error: 'inUse' } }
    if (!current()) return { status: 503, result: { error: 'binding' } }

    // The two dashboard listeners share this lock. Aborting a tab can stop
    // future steps, but it cannot take back a write the table already got.
    busy = true
    let sent = false
    const job = AbortSignal.any([signal, AbortSignal.timeout(12_000)])
    async function send(name, value = '') {
      job.throwIfAborted()
      if (!current()) throw new Error('Table binding changed')
      const url = new URL(`http://${approved.host}/`)
      // Match the table's LAN protocol: list delimiters are literal commas,
      // while LED separators and the RGB prefix are percent-encoded.
      url.search = `${name}=${encodeURIComponent(value).replaceAll('%2C', ',')}`
      const reply = await run(url, job)
      job.throwIfAborted()
      if (!current()) throw new Error('Table binding changed')
      return reply.trim()
    }
    async function identified() {
      return macAddress(await send('GETMAC')) === approved.mac
    }
    const reply = (state, status = 200, error) => ({ status, result: {
      state, checked: Date.now(), control: approved.control, error,
      ...(action === 'open' && { catalog: { ...catalog, autoplay, drawSpeeds, queueLimit } }),
    } })
    try {
      if (!await identified()) return { status: 503, result: { error: 'identity' } }
      const state = parseStatus(await send('GETSTATUS'))
      if (reading) return reply(state)
      if (!state.ready) return reply(state, 409, state.busy ? 'busy' : 'state')
      if (fields.version !== undefined && fields.version !== state.version) return reply(state, 409, 'queueChanged')
      if (fields.expected && (state.code === 6 || Object.entries(fields.expected).some(
        ([field, value]) => state.lights[fields.zone - 1]?.[field] !== value))) return reply(state, 409, 'lightingChanged')
      const writes = tableCommands(action, fields, state)
      if (!writes) return reply(state, 409, 'unsupported')
      for (const [name, value] of writes) {
        if (!await identified()) return { status: 503, result: { error: sent ? 'unconfirmed' : 'identity' } }
        if (sent) {
          // A follow-up depends on CMDSTOP. Check the stop and queue again
          // before replacing it or starting playback from the new state.
          const stopped = parseStatus(await send('GETSTATUS'))
          if (stopped.version !== state.version) return reply(stopped, 409, 'changedAfterStop')
          if (stopped.busy || ![2, 6].includes(stopped.code)) return reply(stopped, 409, 'unconfirmed')
          if (!await identified()) return { status: 503, result: { error: 'unconfirmed' } }
        }
        sent = true
        await send(name, value)
      }
      if (!await identified()) return { status: 503, result: { error: 'unconfirmed' } }
      return reply(parseStatus(await send('GETSTATUS')))
    } catch {
      signal.throwIfAborted()
      return { status: 503, result: { error: sent ? 'unconfirmed' : current() ? 'offline' : 'binding' } }
    } finally {
      busy = false
    }
  }
  source.available = current
  return source
}
