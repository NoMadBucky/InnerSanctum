import { lookup } from 'node:dns'
import { isIPv4 } from 'node:net'
import WebSocket from 'ws'
import { privateJSON } from './preferences.mjs'

const host = 'homeassistant.local:8123'
const coreVersion = /^20\d\d\.(?:[1-9]|1[0-2])\.\d{1,3}(?:(?:b|rc|\.dev)\d{1,8})?$/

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
} = {}) {
  const approved = binding(readConfig())
  if (!approved) return
  const { host: address, access } = approved
  function available(remote) {
    const config = binding(readConfig())
    return config?.host === address && config.access === access && (!remote || access === 'both')
  }
  const source = async (signal, remote, homeWifi = false) => {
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
    job.throwIfAborted()
    if (!available(remote)) return
    // The Mac's successful check cannot identify a Tailscale browser's LAN.
    const result = { checked: Date.now(), version }
    if (!remote || homeWifi === true) result.address = `http://${host}/`
    return result
  }
  source.available = available
  return source
}
