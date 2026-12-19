import { useEffect, useRef, useState } from 'react'
import { Mic, Video } from 'lucide-react'
import type { Mailbox } from './api'
import { deviceKeys, formats, maxBytes, sealNote, textLimit, type NoteKeys } from './noteKeys'
import { Inbox, Player } from './Inbox'
import { HostedSpace } from './HostedSpace'
import { useApp } from './ui'

function Recorder({ keys, peer }: { keys: NoteKeys; peer: string }) {
  const { home, setError, run, busy } = useApp()
  const [clip, setClip] = useState<Blob>()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [recording, setRecording] = useState(false)
  const [sending, setSending] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const job = useRef<AbortController | null>(null)
  const finish = useRef<() => void>(() => {})
  useEffect(() => {
    const cancel = () => {
      job.current?.abort()
      setClip(undefined)
      setStatus('')
    }
    const hide = () => { if (document.hidden) cancel() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', cancel)
    return () => {
      job.current?.abort()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', cancel)
    }
  }, [])

  async function record(camera: boolean) {
    if (job.current) return
    setError('')
    const mimeType = formats.find(type => type.startsWith(camera ? 'video/' : 'audio/') && MediaRecorder.isTypeSupported(type))
    if (!mimeType) return setError('This browser can’t record that format.')
    const controller = job.current = new AbortController()
    const { signal } = controller
    const output = video.current!
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let timer = 0
    let clock = 0
    function release() {
      clearTimeout(timer)
      clearInterval(clock)
      stream?.getTracks().forEach(t => t.stop())
      output.srcObject = null
      output.hidden = true
    }
    signal.onabort = () => {
      if (recorder?.state === 'recording') recorder.stop()
      release()
      job.current = null
      setRecording(false)
      setStatus('')
    }
    setStatus('Waiting for permission…')
    setRecording(true)
    finish.current = () => controller.abort()
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: camera && { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 12, max: 15 } },
      })
      if (signal.aborted) { stream.getTracks().forEach(t => t.stop()); return }
      if (camera) {
        output.srcObject = stream
        output.hidden = false
      }
      const rec = recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48_000, videoBitsPerSecond: 320_000 })
      const parts: Blob[] = []
      rec.ondataavailable = event => { if (!signal.aborted) parts.push(event.data) }
      rec.onerror = () => {
        if (signal.aborted) return
        controller.abort()
        setError('Recording stopped. Try again.')
      }
      rec.onstop = () => {
        if (signal.aborted) return
        const result = new Blob(parts, { type: mimeType })
        controller.abort()
        if (!result.size || result.size + 29 > maxBytes) return setError('Try a shorter recording (under 1 MB).')
        setClip(result)
      }
      finish.current = () => {
        if (rec.state === 'recording') rec.stop()
        release()
      }
      rec.start()
      const until = performance.now() + 15_000
      const tick = () => setStatus(`Recording ${camera ? 'video' : 'voice'} · ${Math.max(0, Math.ceil((until - performance.now()) / 1000))}s left`)
      tick()
      clock = window.setInterval(tick, 250)
      timer = window.setTimeout(finish.current, 15_000)
    } catch {
      if (signal.aborted) return
      controller.abort()
      setError(`Couldn’t record. Check ${camera ? 'camera and ' : ''}microphone permission.`)
    }
  }
  async function send(message: Blob) {
    if (sending) return
    setSending(true)
    setStatus('')
    try {
      const id = crypto.randomUUID()
      const packet = await sealNote(keys, id, home.me.id, peer, message)
      if (await run('send-note', { peer, channel: keys.channel, id, packet })) {
        if (message === clip) setClip(undefined)
        else setText('')
        setStatus('Encrypted message sent.')
      }
    } catch { setError('Couldn’t encrypt your message.') }
    finally { setSending(false) }
  }
  const canRecord = !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia
  return <>
    <video ref={video} hidden autoPlay playsInline muted aria-label="Your camera" />
    {recording ? <div className="row">
      <button className="primary" onClick={() => finish.current()}>Stop recording</button>
      <button className="secondary" onClick={() => job.current?.abort()}>Cancel</button>
    </div> : clip ? <>
      <strong>Preview · Only on this phone</strong>
      <Player clip={clip} />
      <div className="row">
        <button className="primary" disabled={busy || sending} onClick={() => send(clip)}>Send encrypted note</button>
        <button className="secondary" disabled={sending} onClick={() => setClip(undefined)}>Discard</button>
      </div>
    </> : <>
      <textarea aria-label="Sonic mail text" placeholder="Write a private message…" rows={3} maxLength={textLimit}
        value={text} disabled={sending} onChange={e => setText(e.target.value)} />
      <button className="primary" disabled={busy || sending || !text.trim()}
        onClick={() => send(new Blob([text.trim()], { type: 'text/plain' }))}>Send encrypted text</button>
      {canRecord ? <>
        <small>Or record up to 15 seconds. Preview before sending.</small>
        <div className="row">
          <button className="secondary" disabled={sending} onClick={() => record(false)}><Mic />Record voice</button>
          <button className="secondary" disabled={sending} onClick={() => record(true)}><Video />Record video</button>
        </div>
      </> : <small>This browser can’t record notes.</small>}
    </>}
    {status && <small role="status">{status}</small>}
  </>
}

export function Recordings({ box, from, text }: { box: Mailbox; from: string; text: () => void }) {
  const { home, run, busy, close } = useApp()
  const me = home.me.id
  const { channel, peer } = box
  const [keys, setKeys] = useState<NoteKeys | null>()
  const [removing, setRemoving] = useState(false)
  useEffect(() => {
    let current = true
    void deviceKeys(me, peer, channel).then(value => {
      if (current) setKeys(value?.channel === channel ? value : null)
    }, () => { if (current) setKeys(null) })
    return () => { current = false }
  }, [me, peer, channel])
  async function unpair() {
    if (await run('unpair-notes', { peer, channel })) {
      void deviceKeys(me, peer, channel, null).catch(() => {})
      close()
    }
  }
  if (removing) return <>
    <p>Remove this pairing and all messages waiting for pickup in both directions? Mail already picked up stays on each device. You’ll need to pair again in person.</p>
    <button className="danger" disabled={busy} onClick={unpair}>Remove pair & waiting mail</button>
    <button className="secondary" onClick={() => setRemoving(false)}>Cancel</button>
  </>
  return <>
    <Inbox box={box} keys={keys} from={from} />
    <small>Encrypted mail waits up to seven days. Once picked up, it belongs to the recipient and can’t be withdrawn.</small>
    <HostedSpace />
    {keys ? <Recorder keys={keys} peer={peer} /> : keys === null ?
      <p>Open Sonic mail in the paired browser. If you lost its keys, remove the pairing and pair again in person.</p> :
      <p>Checking this browser…</p>}
    <button className="secondary" onClick={text}>Exchange text by sound</button>
    <button className="listen" onClick={() => setRemoving(true)}>Remove mail pairing</button>
  </>
}
