import { get } from 'node:https'
import { isIPv4 } from 'node:net'
import { readDeviceJSON } from './device-json.mjs'
import { loginPasswordItem } from './keychain.mjs'
import { privateJSON } from './preferences.mjs'

const unavailable = () => new Error('Plex schedule unavailable')

function binding(config) {
  if (isIPv4(config?.host) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(config.host)
      && typeof config.certificate === 'string' && /^[a-f0-9]{32}$/.test(config.certificate)
      && typeof config.machine === 'string' && /^(?:[a-f0-9]{32}|[a-f0-9]{40})$/.test(config.machine)
      && ['local', 'both'].includes(config.access) && Object.keys(config).length === 4) return config
}

// The scheduled endpoint returns one MediaGrabOperation per recording.
// Its Metadata can include multiple broadcasts; don't guess which one.
function schedule({ data, headers }, checked) {
  const container = data?.MediaContainer
  const rows = container?.size === 0 && container.MediaGrabOperation === undefined ? [] : container?.MediaGrabOperation
  const total = headers['x-plex-container-total-size']
  const offset = headers['x-plex-container-start']
  if (!Array.isArray(rows) || rows.length > 4096 || container.size !== rows.length
      || (offset !== undefined && offset !== '0') || (container.offset !== undefined && container.offset !== 0)
      || (total !== undefined && total !== String(rows.length))
      || (container.totalSize !== undefined && container.totalSize !== container.size)) throw unavailable()
  let recording = 0, issues = 0, uncertain = 0
  const starts = []
  for (const row of rows) {
    switch (row?.status) {
      case 'inprogress': recording++; break
      case 'paused': case 'error': issues++; break
      case 'inactive': case 'cancelled': case 'complete': case 'postprocessing': break
      case 'scheduled': {
        const media = row.Metadata?.Media
        const index = row.mediaIndex ?? (media?.length === 1 ? 0 : null)
        const start = Array.isArray(media) && Number.isSafeInteger(index) && media[index]?.beginsAt
        const time = typeof start === 'string' && /^\d{1,10}$/.test(start) ? Number(start) : start
        if (!Number.isSafeInteger(time) || time * 1000 < checked || time > 9_999_999_999) uncertain++
        else starts.push(time * 1000)
        break
      }
      default: uncertain++
    }
  }
  starts.sort((a, b) => a - b)
  // Never pass through titles, viewers, filenames, images or account data.
  return { checked, recording, issues, uncertain, upcoming: starts.length, starts: starts.slice(0, 5) }
}

export function plexSource(directory, {
  readConfig = () => privateJSON(directory, 'plex.json', null, 1024),
  connect = get, key = machine => loginPasswordItem('local.innersanctum.workspace.plex', machine),
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  const { host, certificate, machine, access } = approved
  const hostname = `${host.replaceAll('.', '-')}.${certificate}.plex.direct`
  function available(remote) {
    if (typeof remote !== 'boolean') return false
    const config = binding(readConfig())
    return config?.host === host && config.certificate === certificate && config.machine === machine
      && config.access === access && (!remote || access === 'both')
  }
  const source = async (signal, remote) => {
    if (!available(remote)) return
    const job = AbortSignal.any([signal, AbortSignal.timeout(10_000)])
    job.throwIfAborted()
    // Use Plex's normal certificate and SNI, with the approved address
    // pinned on both sockets. No DNS, redirects, proxy or HTTP fallback.
    const options = {
      hostname, port: 32400, family: 4, agent: false, signal: job, rejectUnauthorized: true,
      headers: { Accept: 'application/json', 'X-Plex-Product': 'Inner Sanctum',
        'X-Plex-Client-Identifier': 'local.innersanctum.workspace.dvr' },
      lookup(name, opts, done) {
        if (name !== hostname || job.aborted || !available(remote)) return done(unavailable())
        done(null, host, 4)
      },
    }
    const { data } = await readDeviceJSON(connect, options, '/identity', 16_384)
    job.throwIfAborted()
    if (!available(remote)) return
    const identity = data?.MediaContainer
    if (identity?.machineIdentifier !== machine || identity.claimed !== true) throw unavailable()
    const token = await key(machine).read(job)
    job.throwIfAborted()
    if (!available(remote)) return
    if (typeof token !== 'string' || !/^[A-Za-z0-9_.-]{12,2048}$/.test(token)) throw unavailable()
    const result = await readDeviceJSON(connect, {
      ...options, headers: { ...options.headers, 'X-Plex-Token': token },
    }, '/media/subscriptions/scheduled', 4_194_304)
    job.throwIfAborted()
    if (available(remote)) return schedule(result, Date.now())
  }
  source.available = available
  return source
}
