import { useEffect, useRef, useState } from 'react'
import { Headphones, LockKeyhole, Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react'
import { startCall } from './call'
import { Modal, useApp } from './ui'

function Picture({ track, label }: { track: MediaStreamTrack | null; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current!
    video.srcObject = track ? new MediaStream([track]) : null
    return () => { video.srcObject = null }
  }, [track])
  return <figure>
    <video ref={ref} aria-label={label} autoPlay muted playsInline hidden={!track} />
    {!track && <VideoOff aria-hidden="true" />}
    <figcaption>{label}{!track && ' · Camera off'}</figcaption>
  </figure>
}

export function Voice({ blocked, onActive }: { blocked: boolean; onActive: (active: boolean) => void }) {
  const { room, home, setError, run, busy } = useApp()
  const [picker, setPicker] = useState(false)
  const [videoPeer, setVideoPeer] = useState('')
  const [state, setState] = useState<'off' | 'joining' | 'ready'>('off')
  const [roster, setRoster] = useState<string[]>([])
  const [seconds, setSeconds] = useState(0)
  const [code, setCode] = useState('')
  const [asking, setAsking] = useState('')
  const [mic, setMic] = useState(false)
  const [camera, setCamera] = useState<MediaStreamTrack | null>(null)
  const [remote, setRemote] = useState<MediaStreamTrack | null>(null)
  const [notice, setNotice] = useState('')
  const session = useRef<ReturnType<typeof startCall> | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function leave(message = '') {
    clearInterval(timer.current)
    session.current?.close()
    session.current = null
    onActive(false)
    setState('off')
    setNotice(message)
    setVideoPeer('')
    setCode('')
    setRoster([])
    setAsking('')
    setCamera(null)
    setRemote(null)
    setMic(false)
    setError('')
  }
  useEffect(() => {
    const hide = () => leave()
    window.addEventListener('pagehide', hide)
    return () => {
      window.removeEventListener('pagehide', hide)
      clearInterval(timer.current)
      session.current?.close()
      session.current = null
    }
  }, [])
  function join(path: string, username = '') {
    if (session.current) return
    setPicker(false)
    setNotice('')
    setError('')
    setVideoPeer(username)
    setState('joining')
    onActive(true)
    try {
      session.current = startCall(path, !!username, {
        end: leave, roster: setRoster, remote: setRemote, code: setCode,
        stopped: kind => kind === 'audio' ? setMic(false) : setCamera(null),
        ready: remaining => {
          setState('ready')
          if (!username) return
          const until = performance.now() + remaining
          const tick = () => setSeconds(Math.max(0, Math.ceil((until - performance.now()) / 1000)))
          tick()
          timer.current = window.setInterval(tick, 500)
        },
      })
    } catch { leave('This browser couldn’t start a call.') }
  }
  async function toggle(kind: 'audio' | 'video') {
    const call = session.current
    if (!call) return
    setError('')
    if (kind === 'audio' ? mic : camera) return call.stop(kind)
    setAsking(kind)
    try {
      const track = await call.start(kind)
      if (!track || call !== session.current) return
      if (kind === 'audio') setMic(true)
      else setCamera(track)
    } catch {
      if (call === session.current) setError(`Couldn’t start your ${kind === 'audio' ? 'microphone' : 'camera'}. Check permissions.`)
    } finally { if (call === session.current) setAsking('') }
  }
  if (home.personal?.audioDisabled) return null
  const invite = home.personal?.videoInvite
  const contacts = home.personal?.contacts?.filter(p => room!.owner === home.me.id || p.id === room!.owner)
  if (state === 'off') return <>
    {notice && <small role="status">{notice}</small>}
    {invite && invite.room === room!.id ? <div className="video-invite row" role="status">
      <p>Private video with @{invite.username}? Five minutes. Camera and mic start off.</p>
      <button className="primary" disabled={blocked || busy}
        onClick={() => join(`video/${invite.room}/accept/${invite.id}`, invite.username)}>Accept video call</button>
      <button className="secondary" disabled={busy} onClick={() => run('decline-video', { id: invite.id })}>Decline</button>
    </div> : !!contacts?.length && <button className="den-button" disabled={blocked}
      onClick={() => setPicker(true)}><Video />Video call</button>}
    {picker && <Modal title="Five minutes together" onClose={() => setPicker(false)}>
      <p>Invite one Crew member to a private, end-to-end encrypted video call. They can answer in this lounge for 45 seconds. You both start with your camera and microphone off.</p>
      {contacts?.map(p => <button className="secondary" disabled={blocked} key={p.id}
        onClick={() => join(`video/${room!.id}/invite/${p.id}`, p.username)}><Video />Invite @{p.username}</button>)}
    </Modal>}
    <button disabled={blocked} className="den-button" onClick={() => join(`voice/${room!.id}`)}>
      <Headphones />Join audio{room!.voices?.length ? ` · ${room!.voices.length}` : ''}</button>
  </>
  const waiting = state === 'joining' || (!!videoPeer && !code)
  const mute = <button className="den-button" disabled={waiting || (!mic && !!asking)} onClick={() => toggle('audio')}>
    {mic ? <><Mic />Mute</> : <><MicOff />{asking === 'audio' ? 'Opening mic…' : 'Unmute'}</>}
  </button>
  if (videoPeer) return <Modal title={`@${videoPeer}`} onClose={() => leave()}>
    {state === 'joining' ? <p role="status">Waiting for @{videoPeer}… Camera and mic are off.</p> : <>
      <div className="row between">
        <small className="row"><LockKeyhole size={15} />{code ? 'End-to-end encrypted' : 'Connecting…'}</small>
        <strong role="timer" className={seconds <= 30 ? 'countdown' : ''}>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
      </div>
      <div className="call-pictures">
        <Picture track={remote} label={`@${videoPeer}`} />
        <Picture track={camera} label="You" />
      </div>
      <div className="row call-controls">
        {mute}
        <button className="den-button" disabled={waiting || (!camera && !!asking)} onClick={() => toggle('video')}>
          {camera ? <><VideoOff />Camera off</> : <><Video />{asking === 'video' ? 'Opening…' : 'Camera on'}</>}
        </button>
      </div>
      {code && <small>Compare <code>{code}</code> with each other outside Subkey to verify this call. If the codes differ, hang up.</small>}
    </>}
    <button className="danger" onClick={() => leave()}><PhoneOff />End call</button>
  </Modal>
  return <div className="voice">
    <div className="row">
      {mute}
      <button className="icon" aria-label="Leave audio" onClick={() => leave()}><PhoneOff /></button>
    </div>
    <small role="status">{waiting ? 'Connecting…' : `In audio: You${roster.length ? ', ' + roster.join(', ') : ''}`}</small>
  </div>
}
