import { spawn } from 'node:child_process'
import { lookup } from 'node:dns/promises'
import { existsSync } from 'node:fs'
import { isIPv4 } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { privateJSON } from './preferences.mjs'
import { movies, shareTour } from './projector-tour.mjs'
import { keys, mediaTypes, confirmation } from './public/projector-commands.js'

const root = join(import.meta.dirname, 'projector')
const python = join(root, '.venv/bin/python')
const directory = join(homedir(), 'Library/Application Support/Inner Sanctum Projector')
const homaticsDirectory = join(homedir(), 'Library/Application Support/Inner Sanctum Homatics')
const percentage = n => Number.isInteger(n) && n >= 0 && n <= 100
const sessionId = s => typeof s === 'string' && /^[0-9a-f]{24}$/.test(s)

// The receiver fetches the media itself. Never pass cookies, credentials,
// private hostnames, IP literals or arbitrary URL schemes to an application.
function mediaUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\@#]/.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && !isIPv4(url.hostname)
      && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) && !/\.(local|localhost|lan|internal|arpa|invalid|test)$/.test(url.hostname)
  } catch { return false }
}

export function validCommand(cmd) {
  const { action, value } = cmd
  if (typeof action !== 'string') return false
  const fields = ['action']
  if (confirmation(action, value)) {
    if (cmd.confirm !== true) return false
    fields.push('confirm')
  }
  if (action === 'tour') {
    if (!sessionId(cmd.session)) return false
    fields.push('session')
    // A request without a selection is the original summer button.
    if (value !== undefined) {
      if (typeof value !== 'string' || !Object.hasOwn(movies, value)) return false
      fields.push('value')
    }
  } else if (action === 'channel') {
    if (typeof value !== 'string' || !/^\d{1,5}(?:\.\d{1,4})?$/.test(value)
        || typeof cmd.station !== 'string' || !cmd.station.trim() || cmd.station.length > 64) return false
    fields.push('value', 'station')
  } else if (action === 'launch' || action === 'text' || action === 'load') {
    if (typeof value !== 'string') return false
    fields.push('value')
    if (action === 'launch' && (value.length > 180 || !/^[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+$/.test(value))) return false
    if (action === 'text' && (!value || value.length > 256 || /[\x00-\x1f\x7f]/.test(value))) return false
    if (action === 'load') {
      if (!mediaUrl(value) || !mediaTypes.includes(cmd.type) || !sessionId(cmd.session)) return false
      fields.push('type', 'session')
    }
  } else if (!['status', 'wakeLan', 'movieNight'].includes(action) && !Object.hasOwn(keys, action)) {
    if (!sessionId(cmd.session)) return false
    fields.push('session')
    if (!['play', 'pause', 'stop', 'queue_next', 'queue_prev', 'quit'].includes(action)) {
      fields.push('value')
      switch (action) {
        case 'mute': case 'stream_mute': if (typeof value !== 'boolean') return false; break
        case 'volume': case 'stream_volume': if (!percentage(value)) return false; break
        case 'seek': if (!Number.isInteger(value) || value < 0 || value > 604800) return false; break
        case 'speed': if (![0.5, 0.75, 1, 1.25, 1.5, 2].includes(value)) return false; break
        case 'subtitles': if (!Number.isSafeInteger(value) || value < -1) return false; break
        default: return false
      }
    }
  }
  return Object.keys(cmd).length === fields.length && fields.every(field => Object.hasOwn(cmd, field))
}

function worker(command, signal, stream, target, { host, peer, receiver }) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const args = ['-BEs', join(root, 'controller.py')]
    if (target === 'homatics') args.push('--homatics')
    const child = spawn(python, args, {
      stdio: ['pipe', 'pipe', 'ignore'], env: { HOME: homedir(), PATH: '/usr/bin:/bin' },
    })
    let output = '', answered = false
    const stop = () => child.kill()
    const timer = setTimeout(fail, ['tour', 'load'].includes(command.action) ? 40_000 : 14_000)
    function clear() {
      clearTimeout(timer)
      signal.removeEventListener('abort', fail)
    }
    function fail() {
      clear()
      stop()
      reject(new Error('Remote unavailable'))
    }
    signal.addEventListener('abort', fail, { once: true })
    stream?.signal.addEventListener('abort', stop, { once: true })
    child.once('error', fail)
    child.once('close', () => {
      stream?.signal.removeEventListener('abort', stop)
      stream?.close()
      if (!answered) fail()
    })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => {
      if (answered) return
      output += chunk
      if (output.length > 65536 || signal.aborted) return fail()
      if (!output.includes('\n')) return
      clear()
      answered = true
      try { resolve(JSON.parse(output)) } catch { fail() }
    })
    child.stdin.on('error', () => {})
    // Check the same pairing in the child. A rebind while Python is
    // starting must not redirect the request. These fields stay on the Mac.
    child.stdin.end(JSON.stringify({ ...command, paired: { host, peer, receiver } }))
  })
}

// A new pairing needs a fresh dashboard. In particular a rebind during
// the lineup and tuner reads cannot redirect an already confirmed command.
function sameRemote(config, current) {
  return !!current && current.target === config.target && current.host === config.host &&
    current.peer === config.peer && current.receiver === config.receiver
}

function validPairing(config) {
  return isIPv4(config?.host) && /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(config.host)
    && typeof config.peer === 'string' && /^[a-f0-9]{64}$/.test(config.peer)
    && typeof config.receiver === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(config.receiver)
}

export function projectorSource(run = worker, readConfig = run === worker
  ? () => privateJSON(directory, 'device.json', null, 8192) : undefined) {
  const config = readConfig?.()
  if ((run === worker && !existsSync(python)) || (readConfig && (!validPairing(config) || config.target !== undefined))) return
  const source = remoteSource('projector', run, config, readConfig && (() => sameRemote(config, readConfig())))
  source.wake = !!config?.ethernet
  source.tour = !!config && existsSync(movies.summer.path)
  source.winter = !!config && existsSync(movies.winter.path)
  return source
}

export function homaticsSource({ run = worker, readConfig = () => privateJSON(homaticsDirectory, 'device.json', null, 8192),
  resolve = lookup } = {}) {
  const config = readConfig()
  if (config?.target !== 'homatics' || !validPairing(config)
      || (run === worker && !existsSync(python))) return
  function paired() {
    return sameRemote(config, readConfig())
  }
  const source = remoteSource('homatics', run, config, paired)
  // A slow gateway sample must never queue a key or block the remote.
  // Recheck the binding after the read in case the lease or pairing changed.
  source.traffic = async (lan, signal) => {
    signal.throwIfAborted()
    const reading = await lan.wifi(config.host)
    signal.throwIfAborted()
    const addresses = await resolve(`${config.receiver}.local.`, { family: 4, all: true })
    signal.throwIfAborted()
    if (!paired() || !addresses.length || addresses.some(a => a.address !== config.host)) {
      throw new Error('Check the paired receiver')
    }
    return reading
  }
  return source
}

function remoteSource(target, run, config, paired) {
  let busy = false, stream
  const source = async (input, signal, allowChannel) => {
    const { grant, ...command } = input
    if (!validCommand(command)) return { status: 400 }
    if (target === 'homatics' && (command.action.startsWith('TV_INPUT') ||
        ['tour', 'wakeLan', 'BRIGHTNESS_DOWN', 'BRIGHTNESS_UP', 'TV_ZOOM_MODE', '3D_MODE'].includes(command.action))) {
      return { status: 400 }
    }
    if (busy) return { status: 409 }
    signal.throwIfAborted()
    if (paired && !paired()) return { status: 503, result: { error: 'identity' } }
    busy = true
    let pending
    try {
      if (command.action === 'channel') {
        if (!await allowChannel?.(command.value, command.station)) return { status: 409, result: { error: 'tuner' } }
        delete command.station
        signal.throwIfAborted()
        if (paired && !paired()) return { status: 503, result: { error: 'identity' } }
      }
      if (command.action === 'tour' && run === worker) {
        const movie = movies[command.value ?? 'summer']
        if (!existsSync(movie.path)) return { status: 404 }
        pending = await shareTour(config.host, signal, { ...movie, directory })
        command.tourHost = config.host
        command.tourUrl = pending.url
        command.tourTitle = movie.title
      }
      const result = await run(command, signal, pending, target, config)
      signal.throwIfAborted()
      if (result.error) return { status: result.error === 'unsupported' ? 409 : 503, result: { error: result.error } }
      if (pending || ['stop', 'quit', 'load'].includes(command.action)) {
        stream?.close()
        stream = pending
        pending = undefined
      }
      // A detached sender can replace our previous movie. Once the old
      // stream closes, keep the count reported by the new sender.
      if (stream?.signal.aborted) stream = undefined
      return { status: 200, result: { ...(stream && { tourUsage: stream.usage }), ...result, checked: Date.now() } }
    } finally {
      pending?.close()
      busy = false
    }
  }
  return source
}
