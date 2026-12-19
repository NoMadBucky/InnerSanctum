import { EventEmitter } from 'node:events'
import { channels } from '../channels.mjs'

// Workers has WebSocketPair rather than Node's HTTP upgrade event. Adapt
// just the transport; authentication, view filtering, pairing, limits and
// revocation run through the same channel handlers on both runtimes.
class Socket extends EventEmitter {
  OPEN = 1
  constructor(server, maxPayload) {
    super()
    this.server = server
    server.binaryType = 'arraybuffer'
    server.accept()
    server.addEventListener('message', ({ data }) => {
      if (data === 'pong') return this.emit('pong')
      const binary = typeof data !== 'string'
      const size = binary ? data.byteLength : Buffer.byteLength(data)
      if (!size || size > maxPayload) return this.terminate()
      this.emit('message', data, binary)
    })
    server.addEventListener('close', () => this.finish())
    server.addEventListener('error', () => this.terminate())
  }
  get readyState() { return this.closed ? 3 : this.server.readyState }
  get bufferedAmount() { return this.server.bufferedAmount ?? 0 }
  send(data) { if (this.readyState === this.OPEN) this.server.send(data) }
  ping() { this.send('ping') }
  terminate() { this.close(4004) }
  close(code = 1000) {
    if (this.readyState === this.OPEN) this.server.close(code)
    this.finish()
  }
  finish() {
    if (this.closed) return
    this.closed = true
    this.emit('close')
  }
}

export function sockets(store, site) {
  let server, count = 0
  class Pool {
    clients = new Set()
    constructor({ maxPayload }) { this.maxPayload = maxPayload }
    handleUpgrade(_req, socket, _head, connected) {
      const [browser, endpoint] = Object.values(new WebSocketPair())
      const ws = new Socket(endpoint, this.maxPayload)
      this.clients.add(ws)
      ++count
      ws.on('close', () => {
        this.clients.delete(ws)
        --count
        if (!count) queueMicrotask(idle)
      })
      connected(ws)
      socket.response = new Response(null, { status: 101, webSocket: browser })
    }
  }
  function idle() {
    if (count || !server) return
    server.emit('close')
    server = undefined
  }
  return request => {
    const url = new URL(request.url)
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
        url.origin !== site.origin || request.headers.get('Origin') !== site.origin || count >= 150) {
      return new Response(null, { status: 403 })
    }
    if (!server) {
      server = new EventEmitter()
      channels(server, store, site, Pool)
    }
    const socket = { destroy() {} }
    const headers = {
      host: url.host, origin: url.origin, 'x-forwarded-proto': url.protocol.slice(0, -1),
      cookie: request.headers.get('Cookie'),
    }
    server.emit('upgrade', { url: url.pathname + url.search, headers }, socket)
    idle()
    return socket.response ?? new Response(null, { status: 403 })
  }
}
