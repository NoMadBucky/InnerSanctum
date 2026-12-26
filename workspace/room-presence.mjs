import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { isIPv4 } from 'node:net'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { privateJSON } from './preferences.mjs'

const root = join(import.meta.dirname, 'presence')
const python = join(root, '.venv/bin/python')
const script = join(root, 'reader.py')

function binding(config) {
  if (!['local', 'both'].includes(config?.access) || Object.keys(config).length !== 2
      || !Array.isArray(config.rooms) || config.rooms.length !== 2) return
  for (const room of config.rooms) {
    if (!isIPv4(room?.host) || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(room.host)
        || typeof room.mac !== 'string' || !/^[0-9a-f]{12}$/.test(room.mac)
        || typeof room.label !== 'string' || !/^[\p{L}\d][\p{L}\d '’-]{0,39}$/u.test(room.label)
        || room.label !== room.label.trim() || Object.keys(room).length !== 3) return
  }
  const [a, b] = config.rooms
  if (a.host !== b.host && a.mac !== b.mac && a.label.toLowerCase() !== b.label.toLowerCase()) return config
}

function launch(devices) {
  const child = spawn(python, ['-BI', script], {
    stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: '/usr/bin:/bin' },
  })
  child.stdin.on('error', () => {})
  child.stdin.write(JSON.stringify(devices) + '\n')
  return child
}

// Never forward raw ESPHome text, device names, identifiers or diagnostics.
function reading({ label }, row) {
  const { state, age, movement, direction } = row ?? {}
  if (state === 'connecting') return { label, state }
  if (!['unknown', 'clear', 'present', 'still', 'moving'].includes(state)
      || !Number.isInteger(age) || age < 0 || age >= 24) return { label, state: 'unavailable' }
  const result = { label, state, age }
  if ((['present', 'still', 'moving'].includes(state) || (state === 'clear' && movement === 0))
      && Number.isInteger(movement) && movement >= 0 && movement <= 100) result.movement = movement
  if (state === 'moving' && ['toward', 'away'].includes(direction)) result.direction = direction
  return result
}

export function roomPresenceSource(directory, {
  readConfig = () => privateJSON(directory, 'room-presence.json', null, 2048),
  start = launch,
} = {}) {
  const approved = structuredClone(binding(readConfig()))
  if (!approved || (start === launch && (!existsSync(python) || !existsSync(script)))) return
  const available = remote => (!remote || approved.access === 'both') && isDeepStrictEqual(approved, readConfig())
  const viewers = new Set()
  let worker

  // Both listeners share one subscription to each kit. Drop the child, its
  // partial line and both live values as soon as the last viewer leaves.
  function begin() {
    const child = worker = start(approved.rooms.map(({ host, mac }) => ({ host, mac })))
    let pending = ''
    function end() {
      if (child !== worker) return
      for (const viewer of viewers) viewer.close()
    }
    const watchdog = setTimeout(end, 8000).unref()
    child.once('close', () => { clearTimeout(watchdog); end() })
    child.once('error', end)
    child.stdout.on('error', end)
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => {
      if (child !== worker) return
      pending += chunk
      if (pending.length > 4096) return end()
      const lines = pending.split('\n')
      pending = lines.pop()
      if (!lines.length) return
      // If delivery stalled, display only the newest complete sample.
      let rows
      try { rows = JSON.parse(lines.at(-1)) } catch { return end() }
      if (!Array.isArray(rows) || rows.length !== 2 || !available(false)) return end()
      watchdog.refresh()
      const rooms = approved.rooms.map((room, i) => reading(room, rows[i]))
      const frame = { checked: Date.now(), rooms }
      for (const viewer of viewers) {
        try {
          if (!viewer.send(frame)) viewer.close()
        } catch {
          viewer.close()
        }
      }
    })
  }

  function watch(signal, remote, send) {
    if (signal.aborted || !available(remote)) return
    return new Promise(resolve => {
      const viewer = { send, close }
      function close() {
        signal.removeEventListener('abort', close)
        viewers.delete(viewer)
        if (!viewers.size && worker) {
          const child = worker
          worker = undefined
          child.stdin.end()
          // EOF cancels both subscriptions. Bound shutdown if the reader stalls.
          const force = setTimeout(() => child.kill('SIGKILL'), 1500).unref()
          child.once('close', () => clearTimeout(force))
        }
        resolve()
      }
      viewers.add(viewer)
      signal.addEventListener('abort', close, { once: true })
      if (!worker) {
        try { begin() } catch { close() }
      }
    })
  }
  watch.available = available
  return watch
}
