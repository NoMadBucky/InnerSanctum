import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { passwordItem } from './keychain.mjs'
import { download } from './reading.mjs'

// Same origin, path and decoded identifier constraints as PersonalCalendarSetup.
function validAddress(value) {
  if (typeof value !== 'string' || value.length > 2048) return false
  const match = /^https:\/\/calendar\.google\.com\/calendar\/ical\/((?:[A-Za-z0-9+@_.-]|%[0-9A-Fa-f]{2})+)\/private-[0-9a-fA-F]{32}\/basic\.ics$/.exec(value)
  if (!match) return false
  try {
    const id = decodeURIComponent(match[1])
    return id !== '.' && id !== '..' && /^[a-zA-Z0-9+@_.-]+$/.test(id)
  } catch { return false }
}

// Bound both memory and elapsed time for recurrence expansion. The child
// receives only the calendar body over a pipe, never the credential or URL.
function expand(body, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, ['--max-old-space-size=256', join(import.meta.dirname, 'events.mjs')],
      { signal, timeout: 12_000, maxBuffer: 2_000_000, env: { PATH: '/usr/bin:/bin' } }, (error, output) => {
        if (!error) {
          try { return resolve(JSON.parse(output)) } catch {}
        }
        reject(new Error('Unable to parse calendar'))
      })
    child.stdin.on('error', () => {})
    child.stdin.end(body)
  })
}

export function calendarSource({
  key = passwordItem('local.innersanctum.workspace.calendar', 'personal-google-ical'), get = fetch,
} = {}) {
  async function load(signal) {
    try {
      const url = await key.read()
      signal.throwIfAborted()
      if (!validAddress(url)) return { error: 'key' }
      const body = await download(get, url, AbortSignal.any([signal, AbortSignal.timeout(20_000)]), 16_000_000)
      return await expand(body, signal)
    } catch {
      // Never propagate fetch, Keychain or parser diagnostics to HTTP or logs.
      return { error: 'unavailable' }
    }
  }
  // Tabs can resume together after a browser restart. Share only a read in
  // flight, cancel when the last tab leaves, and never cache a completed read.
  let pending
  return async signal => {
    signal.throwIfAborted()
    if (!pending) {
      const controller = new AbortController()
      pending = { controller, result: load(controller.signal), readers: 0 }
    }
    const job = pending
    job.readers++
    function leave() {
      if (--job.readers === 0) {
        pending = undefined
        job.controller.abort()
      }
    }
    signal.addEventListener('abort', leave, { once: true })
    try {
      const result = await job.result
      signal.throwIfAborted()
      return result
    } finally {
      signal.removeEventListener('abort', leave)
      if (!signal.aborted) leave()
    }
  }
}
