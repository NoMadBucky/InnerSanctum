import { acceptsHost, sameOrigin } from './site.mjs'
import { updates } from './updates.mjs'
import { callService } from './calls.mjs'

export function channels(server, store, site, WebSocketServer) {
  const subscribe = updates(server, store, WebSocketServer)
  const calls = callService(store, site, WebSocketServer)
  const polo = new WebSocketServer({ noServer: true, maxPayload: 450_028 })
  const rounds = new Map()
  const valid = ({ token, person }) => store.who(token) === person && store.joined(person)
  function paired(ws, peer) {
    return valid(ws) && valid(peer) && ws.person !== peer.person &&
      store.direct(ws.person, peer.person)
  }
  const sweep = setInterval(() => {
    calls.sweep()
    for (const socket of polo.clients) {
      if (Date.now() >= socket.until || !valid(socket) || (socket.peer && !paired(socket, socket.peer))) {
        socket.terminate()
      }
    }
  }, 1000)
  sweep.unref?.()
  server.on('close', () => clearInterval(sweep))
  server.on('upgrade', (req, socket, head) => {
    const game = req.url.match(/^\/polo\/([a-f0-9]{32})\/(marco|polo)$/)
    const video = req.url.match(/^\/video\/([\w-]{1,36})\/(invite|accept)\/([\w-]{36})$/)
    const room = video?.[1] ?? req.url.match(/^\/voice\/([\w-]{1,36})$/)?.[1]
    const token = req.headers.cookie?.match(new RegExp(`(?:^|; *)${site?.cookie ?? store.cookie}=([\\w-]+)`))?.[1]
    const person = token && store.who(token)
    if (!person || !acceptsHost(req, site) || !sameOrigin(req, site)) return socket.destroy()
    if (['/updates/home', '/updates/party', '/updates/mix'].includes(req.url)) return subscribe(req, socket, head, person, token)
    if (!game) {
      if (!room || !store.access(person, room)) return socket.destroy()
      return calls.connect(req, socket, head, person, token, room, video)
    }
    if (!store.joined(person)) return socket.destroy()
    const [, id, role] = game
    const first = rounds.get(id)
    if (first && (first.peer || first.role === role || !paired({ person, token }, first))) {
      return socket.destroy()
    }
    // Private two-party relay. No chat broadcast or photo persistence.
    polo.handleUpgrade(req, socket, head, ws => {
      Object.assign(ws, { person, token, role, until: Date.now() + 600_000 })
      ws.on('error', () => ws.terminate())
      ws.on('close', () => {
        if (rounds.get(id) === ws || rounds.get(id) === ws.peer) rounds.delete(id)
        ws.peer?.close()
      })
      ws.on('message', (bytes, binary) => {
        const peer = ws.peer
        if (!peer || !paired(ws, peer) || !binary || bytes.byteLength < 29 ||
            peer.bufferedAmount > 900_000 || Math.min(ws.until, peer.until) <= Date.now()) return ws.terminate()
        peer.send(bytes)
      })
      if (!first) rounds.set(id, ws)
      else {
        first.peer = ws
        ws.peer = first
        first.send('ready')
        ws.send('ready')
      }
    })
  })
}
