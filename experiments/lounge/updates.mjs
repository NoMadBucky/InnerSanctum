import { digest, day } from './store.mjs'

// The local server sends invalidations, never the underlying data. Compare
// the *authorized* view so unrelated activity can't be inferred from events.
export function updates(server, store, WebSocketServer) {
  const pool = new WebSocketServer({ noServer: true, maxPayload: 64 })
  let pending, expiry
  function view(ws) {
    const data = ws.directory ? store.mix(ws.person) : store.home(ws.person, ws.token, ws.outside)
    ws.plan = Infinity
    if (!ws.directory) for (const room of data.rooms) {
      for (const plan of room.plans) ws.plan = Math.min(ws.plan, Date.parse(plan.startsAt))
    }
    return digest(JSON.stringify(data))
  }
  function scheduleExpiry() {
    clearTimeout(expiry)
    if (!pool.clients.size) return
    const now = Date.now()
    let next = Infinity
    function at(time) { if (time > now) next = Math.min(next, time) }
    for (const table of ['meetings', 'encounters', 'mail_keys', 'sonic_notes']) {
      at(store.db.prepare(`SELECT min(expires) AS t FROM ${table} WHERE expires>?`).get(now).t)
    }
    for (const map of [store.present, store.locations, store.photos.pending]) {
      for (const item of map.values()) at(item.until)
    }
    for (const messages of store.chat.values()) {
      for (const item of messages) at(Date.parse(item.createdAt) + day)
    }
    for (const ws of pool.clients) if (ws.plan) at(ws.plan)
    if (Number.isFinite(next)) {
      expiry = setTimeout(refresh, Math.min(2_147_483_647, next - now + 1))
      expiry.unref?.()
    }
  }
  function refresh() {
    for (const ws of pool.clients) {
      if (ws.readyState !== ws.OPEN) continue
      if (store.who(ws.token) !== ws.person) { ws.close(4001); continue }
      const revision = view(ws)
      if (revision !== ws.revision) {
        ws.revision = revision
        ws.send('changed')
      }
    }
    scheduleExpiry()
  }
  store.changed = () => {
    if (!pending && pool.clients.size) pending = setTimeout(() => { pending = undefined; refresh() }, 0)
  }
  const beat = setInterval(() => {
    for (const ws of pool.clients) {
      if (ws.readyState !== ws.OPEN) continue
      if (store.who(ws.token) !== ws.person) { ws.close(4001); continue }
      if (!ws.alive) { ws.terminate(); continue }
      ws.alive = false
      ws.ping()
    }
  }, 5000)
  beat.unref?.()
  server.on('close', () => {
    clearInterval(beat)
    clearTimeout(expiry)
    clearTimeout(pending)
    store.changed = undefined
  })
  return (req, socket, head, person, token) => {
    pool.handleUpgrade(req, socket, head, ws => {
      Object.assign(ws, { person, token, directory: req.url === '/updates/mix', outside: req.url === '/updates/party', alive: true })
      ws.on('error', () => ws.terminate())
      ws.on('message', (data, binary) => {
        if (binary || ws.directory || ws.outside || !/^[\w-]{0,36}$/.test(data.toString())) return ws.terminate()
        ws.here = data.toString()
      })
      ws.on('pong', () => {
        ws.alive = true
        if (!ws.here) return
        const entry = store.present.get(`${ws.here}:${person}`)
        if (entry?.session === digest(token) && entry.until > Date.now() &&
            store.who(token) === person && store.access(person, ws.here)) entry.until = Date.now() + 15_000
      })
      ws.revision = view(ws)
      scheduleExpiry()
    })
  }
}
