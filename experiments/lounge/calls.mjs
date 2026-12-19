import { randomUUID } from 'node:crypto'
import { videoSeconds, voiceSeconds } from './turn.mjs'

// No media on this socket. Negotiate exactly one DTLS-SRTP audio track
// per direction, plus one video track only on a private accepted call.
function description(sdp, video, relayed) {
  if (typeof sdp !== 'string' || !sdp.startsWith('v=0\r\n') || !/^a=fingerprint:sha-256 /m.test(sdp)) return false
  const media = sdp.match(/^m=.*$/gm)
  if (media?.length !== (video ? 2 : 1) || !/^m=audio \d+ UDP\/TLS\/RTP\/SAVPF /.test(media[0])) return false
  if (video && !/^m=video \d+ UDP\/TLS\/RTP\/SAVPF /.test(media[1])) return false
  const candidates = sdp.match(/^a=candidate:.*$/gm)
  return !!candidates && (!relayed || candidates.every(c =>
    /^a=candidate:\S+ \d+ udp \d+ \S+ \d+ typ relay(?: |$)/i.test(c)))
}

export function callService(store, site, WebSocketServer) {
  const pool = new WebSocketServer({ noServer: true, maxPayload: 32_768 })
  const turn = site?.turn
  const attempts = new Map()
  const profile = ws => ({ id: ws.id, username: store.account(ws.person).username })
  const valid = ws => !ws.ended && ws.readyState === ws.OPEN && ws.until > Date.now() &&
    store.who(ws.token) === ws.person && store.access(ws.person, ws.room)

  function active(ws) {
    // A private pair is never in the lounge voice roster.
    const others = ws.video ? [ws.peer] : [...(store.callers.get(ws.room)?.values() ?? [])]
    return others.filter(p => p?.ready && p !== ws && valid(p))
  }
  function revoke(credential) {
    if (credential) void turn.revoke(credential.username).catch(() =>
      console.warn('Subkey TURN revocation failed. Credential expiry still applies.'))
  }
  function end(ws, code = 4004) {
    if (ws.ended) return
    ws.ended = true
    clearTimeout(ws.timer)
    if (ws.readyState === ws.OPEN) ws.close(code)
    revoke(ws.relay)
    if (ws.video) {
      if (store.videoOffers.get(ws.target)?.caller === ws) store.videoOffers.delete(ws.target)
      if (ws.peer) end(ws.peer, code)
    } else if (ws.ready) {
      const calls = store.callers.get(ws.room)
      calls.delete(ws.person)
      for (const peer of active(ws)) {
        peer.expected.delete(ws.id)
        peer.send(JSON.stringify({ type: 'left', id: ws.id }))
      }
      if (!calls.size) store.callers.delete(ws.room)
    }
    store.changed?.()
  }
  async function join(ws) {
    if (turn) {
      const relay = await turn.issue(ws.video)
      if (!relay) return end(ws, 4002)
      // The caller could have left or lost access during the API call.
      if (!valid(ws) || (ws.video && !valid(ws.peer))) {
        revoke(relay)
        return end(ws)
      }
      ws.relay = relay
    }
    const peers = active(ws)
    if (!ws.video) {
      const calls = store.callers.get(ws.room) ?? new Map()
      store.callers.set(ws.room, calls)
      calls.set(ws.person, ws)
      store.changed?.()
    }
    ws.ready = true
    // Only the newcomer offers. A fresh connection ID permits a single
    // exchange per pair, and expires when either peer leaves.
    for (const peer of peers) {
      ws.expected.set(peer.id, 'offer')
      peer.send(JSON.stringify({ type: 'joined', peer: profile(ws) }))
    }
    ws.send(JSON.stringify({ type: 'ready', peers: peers.map(profile), relay: ws.relay,
      remaining: ws.until - Date.now() }))
  }
  function message(ws, bytes, binary) {
    if (binary || !ws.ready || !valid(ws)) return end(ws)
    let data
    try { data = JSON.parse(bytes.toString()) } catch { return end(ws) }
    const { type, to, sdp } = data ?? {}
    if (type === 'camera' && ws.video && typeof data.on === 'boolean' && ws.peer.ready && valid(ws.peer)) {
      return ws.peer.send(JSON.stringify({ type, on: data.on }))
    }
    if (!['offer', 'answer'].includes(type) || !description(sdp, ws.video, !!turn)) return end(ws)
    const peer = active(ws).find(p => p.id === to)
    if (!peer) return // They left during ICE gathering.
    if (ws.expected.get(to) !== type) return end(ws)
    ws.expected.delete(to)
    if (type === 'offer') peer.expected.set(ws.id, 'answer')
    peer.send(JSON.stringify({ type, id: ws.id, sdp }))
  }
  function connect(req, socket, head, person, token, room, videoRoute) {
    const video = !!videoRoute
    const [, , action, target] = videoRoute ?? []
    const incoming = store.videoOffers.get(person)
    const all = [...pool.clients]
    // Reserve seats before requesting credentials, including pending joins.
    if ((site?.secure && !turn) || all.length >= 25 || all.some(ws => ws.person === person) ||
        (!video && all.filter(ws => !ws.video && ws.room === room).length >= 8)) return socket.destroy()
    if (action === 'invite' && (store.videoOffers.has(target) || !store.canVideo(person, target, room))) {
      return socket.destroy()
    }
    if (action === 'accept' && (incoming?.id !== target || incoming.room !== room || !incoming.valid())) {
      return socket.destroy()
    }
    const limit = attempts.get(person) ?? { count: 0, until: Date.now() + 60_000 }
    if (++limit.count > 6) return socket.destroy()
    attempts.set(person, limit)
    pool.handleUpgrade(req, socket, head, ws => {
      const now = Date.now()
      Object.assign(ws, { person, room, token, video, id: randomUUID(), heartbeat: now + 5000,
        pongBy: now + 15_000, expected: new Map(), until: now + voiceSeconds * 1000 })
      ws.on('pong', () => { ws.pongBy = Date.now() + 15_000 })
      ws.on('error', () => ws.terminate())
      ws.on('close', () => end(ws))
      ws.on('message', (bytes, binary) => message(ws, bytes, binary))
      if (action === 'invite') {
        ws.target = target
        ws.until = now + 45_000
        store.videoOffers.set(target, {
          id: randomUUID(), caller: ws, room, person,
          valid: () => valid(ws) && store.canVideo(person, target, room),
          decline: () => end(ws, 4005),
        })
        store.changed?.()
        return ws.send(JSON.stringify({ type: 'ringing' }))
      }
      if (action === 'accept') {
        // Spend the invitation before any asynchronous work. Both ends
        // share one deadline, independent of tab clocks and microphone use.
        store.videoOffers.delete(person)
        store.changed?.()
        const caller = incoming.caller
        ws.peer = caller
        caller.peer = ws
        ws.until = caller.until = now + videoSeconds * 1000
        ws.timer = setTimeout(() => end(ws, 4003), videoSeconds * 1000)
        ws.timer.unref?.()
        void join(caller).catch(() => end(caller, 4002))
      }
      void join(ws).catch(() => end(ws, 4002))
    })
  }
  let checking = false
  function sweep() {
    if (turn && !checking && [...pool.clients].some(ws => ws.relay && !ws.ended)) {
      checking = true
      // The same cached measurement covers both audio and video.
      void turn.check().then(ok => {
        if (!ok) for (const ws of pool.clients) end(ws, 4002)
      }).finally(() => { checking = false })
    }
    const now = Date.now()
    for (const [person, limit] of attempts) if (limit.until <= now) attempts.delete(person)
    for (const ws of pool.clients) {
      if (ws.ended) continue
      if (now >= ws.until) end(ws, ws.video && !ws.peer ? 4005 : 4003)
      else if (!valid(ws) || now >= ws.pongBy ||
          (ws.video && !store.canVideo(ws.person, ws.peer?.person ?? ws.target, ws.room))) end(ws)
      else if (now >= ws.heartbeat) {
        ws.ping()
        ws.send('alive')
        ws.heartbeat = now + 5000
      }
    }
  }
  return { connect, sweep }
}
