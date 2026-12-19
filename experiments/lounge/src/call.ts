type Caller = { id: string; username: string }
type Peer = Caller & { pc: RTCPeerConnection; output?: MediaStreamAudioSourceNode; sink?: HTMLAudioElement }
type Media = 'audio' | 'video'
type CallEvents = {
  end: (message: string) => void
  ready: (remaining: number) => void
  roster: (names: string[]) => void
  code: (value: string) => void
  remote: (track: MediaStreamTrack | null) => void
  stopped: (kind: Media) => void
}

// Use the actual negotiated DTLS fingerprints, never a code supplied by
// the signaling service. BUNDLE uses the same certificate for both tracks.
async function checkCode(pc: RTCPeerConnection) {
  const fingerprints = [pc.localDescription, pc.remoteDescription].map(description => {
    const lines = description?.sdp.match(/^a=fingerprint:.*$/gm) ?? []
    const first = lines[0]
    if (!first || new Set(lines).size !== 1 || !/^a=fingerprint:sha-256 (?:[\da-f]{2}:){31}[\da-f]{2}$/i.test(first)) {
      throw new Error('Unexpected DTLS certificate')
    }
    return first.toLowerCase()
  })
  const input = 'Subkey video v1\n' + fingerprints.sort().join('\n')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  const hex = Array.from(new Uint8Array(digest, 0, 6), n => n.toString(16).padStart(2, '0')).join('')
  return hex.toUpperCase().match(/.{4}/g)!.join(' ')
}

async function describe(pc: RTCPeerConnection, signal: AbortSignal) {
  await pc.setLocalDescription()
  signal.throwIfAborted()
  if (pc.iceGatheringState !== 'complete') await new Promise<void>(resolve => {
    const timer = setTimeout(done, 8000)
    function done() {
      clearTimeout(timer)
      pc.onicegatheringstatechange = null
      signal.removeEventListener('abort', done)
      resolve()
    }
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') done() }
    signal.addEventListener('abort', done, { once: true })
  })
  signal.throwIfAborted()
  const description = pc.localDescription
  if (!description?.sdp.includes('a=candidate:')) throw new Error('No media route')
  return description
}

// Each browser pair has its own DTLS-SRTP transport. The socket carries
// only descriptions and call state. No microphone or camera on entry.
export function startCall(path: string, video: boolean, events: CallEvents) {
  const controller = new AbortController()
  const { signal } = controller
  const people = new Map<string, Peer>()
  const local: Partial<Record<Media, MediaStreamTrack>> = {}
  const audio = new AudioContext()
  let config: RTCConfiguration = { iceServers: [], bundlePolicy: 'max-bundle' }
  let socket: WebSocket
  let timeout: number
  let deadline: number
  let remoteCamera: MediaStreamTrack | null = null
  let showing = false
  function roster() {
    events.roster([...people.values()].map(p =>
      `@${p.username}${p.pc.connectionState === 'connected' ? '' : ' (connecting)'}`))
  }
  function drop(p: Peer) {
    people.delete(p.id)
    p.output?.disconnect()
    if (p.sink) p.sink.srcObject = null
    p.pc.close()
  }
  function close() {
    if (signal.aborted) return
    controller.abort()
    clearTimeout(timeout)
    clearTimeout(deadline)
    socket?.close()
    local.audio?.stop()
    local.video?.stop()
    for (const p of people.values()) drop(p)
    void audio.close()
  }
  function end(message = 'Call disconnected. Check access and try again.') {
    if (signal.aborted) return
    close()
    events.end(message)
  }
  function add(caller: Caller) {
    const pc = new RTCPeerConnection(config)
    const p: Peer = { ...caller, pc }
    people.set(p.id, p)
    pc.ontrack = ({ track }) => {
      if (!people.has(p.id)) return
      if (video && track.kind === 'video') {
        remoteCamera = track
        if (showing) events.remote(track)
      } else if (track.kind === 'audio') {
        // Chromium won't start decoding a remote WebRTC track connected
        // only to Web Audio. Keep a muted sink; play just the mixed output.
        const stream = new MediaStream([track])
        p.sink = new Audio()
        p.sink.muted = true
        p.sink.srcObject = stream
        void p.sink.play().catch(() => {})
        p.output = audio.createMediaStreamSource(stream)
        p.output.connect(audio.destination)
      } else end()
    }
    pc.onconnectionstatechange = () => {
      if (!people.has(p.id)) return
      if (pc.connectionState === 'failed') return end()
      roster()
      if (video && pc.connectionState === 'connected') {
        void checkCode(pc).then(code => { if (!signal.aborted) events.code(code) })
          .catch(() => end('Couldn’t verify the encrypted connection.'))
      }
    }
    roster()
    return p
  }
  async function negotiate(p: Peer, offer?: string) {
    try {
      const { pc } = p
      if (offer) {
        await pc.setRemoteDescription({ type: 'offer', sdp: offer })
        for (const t of pc.getTransceivers()) t.direction = 'sendrecv'
      } else {
        pc.addTransceiver('audio', { direction: 'sendrecv' })
        if (video) pc.addTransceiver('video', { direction: 'sendrecv' })
      }
      // Someone may have joined an audio room with an open microphone.
      if (local.audio) await pc.getTransceivers()[0].sender.replaceTrack(local.audio)
      const { type, sdp } = await describe(pc, signal)
      if (people.has(p.id)) socket.send(JSON.stringify({ to: p.id, type, sdp }))
    } catch { if (people.has(p.id)) end() }
  }
  function receive(data: string) {
    if (signal.aborted) return
    clearTimeout(timeout)
    timeout = window.setTimeout(end, 15_000)
    if (data === 'alive') return
    if (data === 'ping') return socket.send('pong')
    try {
      const msg = JSON.parse(data)
      if (msg.type === 'ready') {
        if (location.protocol === 'https:' && !msg.relay) return end()
        if (msg.relay) config = { ...config, iceServers: [msg.relay], iceTransportPolicy: 'relay' }
        const remaining = Math.min(msg.remaining, video ? 300_000 : 3_600_000)
        if (!(remaining > 0)) return end()
        deadline = window.setTimeout(() => end(video ? 'Five minutes are up.' : 'Your hour of audio ended.'), remaining)
        events.ready(remaining)
        for (const caller of msg.peers) void negotiate(add(caller))
      } else if (msg.type === 'joined') add(msg.peer)
      else if (msg.type === 'camera' && video) {
        showing = msg.on
        events.remote(showing ? remoteCamera : null)
      } else {
        const p = people.get(msg.id)
        if (!p) return
        if (msg.type === 'left') { drop(p); roster() }
        if (msg.type === 'offer') void negotiate(p, msg.sdp)
        if (msg.type === 'answer') void p.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp })
          .catch(() => { if (people.has(p.id)) end() })
      }
    } catch { end() }
  }
  async function open() {
    await audio.resume()
    if (signal.aborted) return
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/${path}`)
    socket.onmessage = ({ data }) => receive(data)
    socket.onclose = ({ code }) => {
      if (code === 4002) end('Calls are paused. Room chat is still available.')
      else if (code === 4003) end(video ? 'Five minutes are up.' : 'Your hour of audio ended.')
      else if (code === 4004) end('Call ended.')
      else if (code === 4005) end('Video invitation closed.')
      else end()
    }
  }
  timeout = window.setTimeout(end, 15_000)
  void open().catch(() => end())

  function senders(kind: Media) {
    return [...people.values()].flatMap(p => p.pc.getTransceivers())
      .filter(t => t.receiver.track.kind === kind).map(t => t.sender)
  }
  function stop(kind: Media) {
    local[kind]?.stop()
    delete local[kind]
    for (const sender of senders(kind)) void sender.replaceTrack(null).catch(() => {})
    if (kind === 'video' && socket.readyState === WebSocket.OPEN) socket.send('{"type":"camera","on":false}')
    events.stopped(kind)
  }
  async function start(kind: Media) {
    const stream = await navigator.mediaDevices.getUserMedia(kind === 'audio'
      ? { audio: { echoCancellation: true } }
      : { video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { max: 15 } } })
    const [track] = stream.getTracks()
    if (signal.aborted) { track.stop(); return }
    local[kind] = track
    track.onended = () => { if (!signal.aborted && local[kind] === track) stop(kind) }
    try {
      await Promise.all(senders(kind).map(async sender => {
        if (kind === 'video') {
          const params = sender.getParameters()
          for (const encoding of params.encodings) encoding.maxBitrate = 500_000
          await sender.setParameters(params)
        }
        await sender.replaceTrack(track)
      }))
      if (signal.aborted || local[kind] !== track) return
      if (kind === 'video') socket.send('{"type":"camera","on":true}')
      return track
    } catch (error) {
      if (!signal.aborted) stop(kind)
      throw error
    }
  }
  return { close, start, stop }
}
