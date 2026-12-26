import { execFile } from 'node:child_process'
import { lookup } from 'node:dns'
import { BlockList, isIP, isIPv4 } from 'node:net'
import { homedir, networkInterfaces } from 'node:os'
import { promisify } from 'node:util'
import WebSocket from 'ws'
import { privateJSON } from './preferences.mjs'

const host = 'homeassistant.local:8123'
const coreVersion = /^20\d\d\.(?:[1-9]|1[0-2])\.\d{1,3}(?:(?:b|rc|\.dev)\d{1,8})?$/

async function tailnet(signal, run) {
  // The installed Mac launcher is a shell script. Run its executable in CLI
  // mode so an abort reaches the status process itself. A cold launch under
  // launchd can take several seconds, even on the Mac serving this page.
  const { stdout } = await run('/Applications/Tailscale.app/Contents/MacOS/Tailscale', ['status', '--json'], {
    signal, timeout: 5000, maxBuffer: 4_000_000,
    env: { HOME: homedir(), PATH: '/usr/bin:/bin', TAILSCALE_BE_CLI: '1' },
  })
  return JSON.parse(stdout)
}

// A hint for presenting links only. Serve supplies the client's tailnet IP.
// A recent direct endpoint on the Green's physical LAN is stronger evidence
// than the Mac reaching the Green or a peer merely being online. Never send
// peer details to the browser or use this estimate to grant access.
export function homePath(client, green, status, interfaces) {
  if (status?.BackendState !== 'Running' || status.Self?.Online !== true || !isIP(client)) return
  const matches = [status.Self, ...Object.values(status.Peer ?? {})]
    .filter(node => Array.isArray(node?.TailscaleIPs) && node.TailscaleIPs.includes(client))
  if (matches.length !== 1) return
  const [peer] = matches
  if (peer === status.Self) return 'self'
  const age = Date.now() - Date.parse(peer.LastWrite)
  if ([peer.Online, peer.Active, peer.InEngine, peer.InNetworkMap].some(value => value !== true) || peer.PeerRelay
      || peer.ExitNode || !(age >= 0 && age <= 10_000)) return
  const endpoint = /^([\d.]+):(\d{1,5})$/.exec(peer.CurAddr)
  if (!endpoint || !isIPv4(endpoint[1]) || +endpoint[2] < 1 || +endpoint[2] > 65535) return
  const ip = endpoint[1]
  if (ip === green || Object.values(interfaces).flat().some(i => i.address === ip)) return
  for (const [name, addresses] of Object.entries(interfaces)) {
    if (!/^en\d+$/.test(name)) continue
    for (const nic of addresses) {
      const prefix = Number(nic.cidr?.split('/')[1])
      if (nic.internal || !isIPv4(nic.address) || !Number.isInteger(prefix) || prefix < 16 || prefix > 30) continue
      const lan = new BlockList()
      lan.addSubnet(nic.address, prefix)
      if (lan.check(green) && lan.check(ip)) return 'direct'
    }
  }
}

function binding(config) {
  if (isIPv4(config?.host) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(config.host)
      && ['local', 'both'].includes(config.access) && Object.keys(config).length === 2) return config
}

// Home Assistant sends its Core version before login. Read only that first
// message. No credentials, login or subscription are needed.
async function greeting(socket, signal) {
  const failed = () => new Error('Home Assistant unavailable')
  const abort = () => socket.terminate()
  signal.addEventListener('abort', abort, { once: true })
  try {
    const message = await new Promise((resolve, reject) => {
      socket.on('error', () => reject(failed()))
      socket.once('close', () => reject(failed()))
      socket.once('message', (data, binary) => binary ? reject(failed()) : resolve(data))
    })
    const data = JSON.parse(message.toString('utf8'))
    if (data?.type !== 'auth_required' || typeof data.ha_version !== 'string'
        || !coreVersion.test(data.ha_version)) throw failed()
    return data.ha_version
  } finally {
    signal.removeEventListener('abort', abort)
    socket.close()
  }
}

export function homeAssistantSource(directory, {
  readConfig = () => privateJSON(directory, 'home-assistant.json', null, 1024),
  resolve = lookup, connect = (url, options) => new WebSocket(url, options),
  run = promisify(execFile), interfaces = networkInterfaces,
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  const { host: address, access } = approved
  function available(remote) {
    const config = binding(readConfig())
    return config?.host === address && config.access === access && (!remote || access === 'both')
  }
  const source = async (signal, remote, homeWifi = false, client) => {
    if (!available(remote)) return
    const job = AbortSignal.any([signal, AbortSignal.timeout(5000)])
    job.throwIfAborted()
    const socket = connect(`ws://${host}/api/websocket`, {
      agent: false, family: 4, followRedirects: false, perMessageDeflate: false,
      autoPong: false, maxPayload: 1024, closeTimeout: 500,
      // Use the approved address for this very socket. A changed or ambiguous
      // Bonjour record must never select a new destination.
      lookup(name, options, done) {
        resolve(name, { family: 4, all: true }, (error, records) => {
          if (error || !records?.length || records.some(r => r.address !== address)
              || job.aborted || !available(remote)) return done(new Error('Unconfirmed Home Assistant address'))
          done(null, address, 4)
        })
      },
    })
    const version = await greeting(socket, job)
    const checked = Date.now()
    let path
    if (remote && !homeWifi && isIP(client)) {
      try { path = homePath(client, address, await tailnet(signal, run), interfaces()) } catch {
        // Missing route information leaves the manual confirmation available.
      }
    }
    signal.throwIfAborted()
    if (!available(remote)) return
    const result = { checked, version }
    if (path) result.path = path
    if (!remote || path || homeWifi === true) result.address = `http://${host}/`
    return result
  }
  source.available = available
  return source
}
