import { useEffect, useRef, useState } from 'react'
import { Camera, Music2, Radar } from 'lucide-react'
import { useApp } from './ui'
import { useSound } from './useSound'
import { chime, microphone } from './sound'
import { finder, replyWave, repeats, interval, songSeconds, type Reading, type Tune } from './beacon'
import { play, tracks } from './Radio'
import type { Pair } from './soundKeys'

type Role = 'marco' | 'polo'
type Stage = 'waiting' | 'clue' | 'hunt' | 'review' | 'won' | 'ended'

export function CameraShot({ clue, submit, contact = false }: { clue?: boolean; submit?: (photo: string) => void; contact?: boolean }) {
  const { setError } = useApp()
  const [live, setLive] = useState(false)
  const [photo, setPhoto] = useState('')
  const preview = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (!live) return
    const video = preview.current!
    let stopped = false
    let stream: MediaStream | undefined
    const off = () => stream?.getTracks().forEach(t => t.stop())
    const hide = () => { if (document.hidden) setLive(false) }
    document.addEventListener('visibilitychange', hide)
    async function open() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) return off()
        video.srcObject = stream
        await video.play()
      } catch {
        if (!stopped) { setLive(false); setError('Check camera permission and try again.') }
      }
    }
    void open()
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', hide)
      off()
      video.srcObject = null
    }
  }, [live, setError])

  function capture(image: HTMLVideoElement | HTMLImageElement) {
    const width = 'videoWidth' in image ? image.videoWidth : image.naturalWidth
    const height = 'videoHeight' in image ? image.videoHeight : image.naturalHeight
    if (!width || !height) return
    // Re-encode a small copy; the original and its EXIF never leave this phone.
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 600 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    setPhoto(canvas.toDataURL('image/jpeg', .76))
    setLive(false)
    setError('')
  }
  if (photo && submit) return <>
    <img className="treasure" src={photo} alt="Check your photo before sending" />
    <div className="row">
      <button className="secondary" onClick={() => setPhoto('')}>Retake</button>
      <button className="primary grow" onClick={() => submit(photo)}>{contact ? 'Send for approval' : clue ? 'Share treasure' : 'Send my find'}</button>
    </div>
  </>
  if (live) return <>
    <video ref={preview} muted playsInline />
    <div className="row">
      <button className="secondary" onClick={() => setLive(false)}>{submit ? 'Cancel' : 'Stop camera'}</button>
      {submit && <button className="primary grow" onClick={() => capture(preview.current!)}><Camera />Take photo</button>}
    </div>
  </>
  if (!submit) return <button className="secondary" onClick={() => setLive(true)}><Camera />Test camera</button>
  return <>
    <button className="primary" onClick={() => setLive(true)}><Camera />{contact ? 'Take contact photo' : clue ? 'Photograph a treasure' : 'Photograph my find'}</button>
    {clue && <label>Or choose a close-up<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => {
      const file = e.target.files?.[0]
      if (!file) return
      const url = URL.createObjectURL(file)
      try {
        const img = new Image()
        img.src = url
        await img.decode()
        capture(img)
      } catch { setError('Choose a JPEG, PNG or WebP photo.') }
      finally { URL.revokeObjectURL(url) }
    }} /></label>}
  </>
}

type Hunt = {
  tune: Tune; role: Role; ready: boolean; started: boolean
  send: (message: string, next?: Stage) => Promise<void>
}

function Beacon({ tune, role, ready, started, send }: Hunt) {
  const { active, start, stop } = useSound()
  const [dual, setDual] = useState(false)
  const [reading, setReading] = useState<Reading>()
  const [compared, setCompared] = useState(false)
  const [camera, setCamera] = useState(false)
  const [fullVolume, setFullVolume] = useState(false)
  if (camera) return <>
    <CameraShot clue={false} submit={photo => send(photo, 'review')} />
    <button className="quiet" onClick={() => setCamera(false)}>Back to the hunt</button>
  </>
  if (role === 'polo') return <>
    {started ? <p>{active ? 'Playing Half Past Blue. Keep your speaker uncovered and the volume steady.' :
      'Playback interrupted. End the round and pair again.'}</p> : <>
    <p>Hide nearby. When Marco calls, play one song through your phone speaker.</p>
    <label className="row"><input type="checkbox" checked={fullVolume} onChange={e => setFullVolume(e.target.checked)} />
      My phone speaker is at full volume</label>
    <label className="row"><input type="checkbox" checked={dual} disabled={active}
      onChange={e => setDual(e.target.checked)} />Add near-ultrasonic reply numbers</label>
    <small>Optional 18.5–19.6 kHz tones. Some people can hear them. The melody works on its own.</small>
    <button className="primary" disabled={active || !fullVolume || !ready} onClick={() => start(async (audio, signal) => {
        const at = audio.currentTime + .4
        const finish = play({ ...tracks[1], bpm: 240 / interval }, audio)
        signal.addEventListener('abort', finish)
        for (let i = 0; i < repeats; i++) {
          const samples = replyWave(tune, i + 1, audio.sampleRate, dual)
          const source = audio.createBufferSource()
          source.buffer = audio.createBuffer(1, samples.length, audio.sampleRate)
          source.buffer.getChannelData(0).set(samples)
          source.connect(audio.destination)
          source.start(at + i * interval)
        }
        await send('start')
      }, songSeconds * 1000)}><Music2 />{ready ? 'Play Half Past Blue · 2:08' : 'Waiting for Marco’s call…'}</button>
    </>}
  </>
  return <>
    <div className="reading" role="status">
      <strong>{active ? reading?.trend ?? (started ? 'Listening for Polo…' : 'Waiting for the song…') : 'Ready to call?'}</strong>
      {active && reading && <small>{Math.round(reading.db)} dBFS · {reading.reply ? `High band · Reply ${reading.reply}` : 'Melody only'}</small>}
    </div>
    <small>Listen for two replies. Take a few steps between them, keeping your phone pointed the same way. Echoes can change the reading.</small>
    {active ? <button className="danger" onClick={stop}>Listening · Stop</button> :
      <button className="primary" onClick={() => {
        setReading(undefined)
        void start(async (audio, signal) => {
          await microphone(audio, signal, finder(tune, audio.sampleRate, value => {
            setReading(value)
            if (value && value.trend !== 'Locked on') setCompared(true)
          }))
          if (!signal.aborted && !started) {
            chime(audio, [523, 659, 784], .2)
            await send('call')
          }
        }, (songSeconds + 30) * 1000)
      }}><Radar />{started ? 'Resume listening' : 'Call Marco & listen'}</button>}
    <button className="secondary" disabled={!started || !compared} onClick={() => { stop(); setCamera(true) }}><Camera />I see it!</button>
  </>
}

export function MarcoPolo({ game }: { game: Pair['game'] }) {
  const { setError, close } = useApp()
  const [role, setRole] = useState<Role>()
  const [stage, setStage] = useState<Stage>('waiting')
  const [clue, setClue] = useState('')
  const [find, setFind] = useState('')
  const [retry, setRetry] = useState(false)
  const [ready, setReady] = useState(false)
  const [deadline, setDeadline] = useState(0)
  const [seconds, setSeconds] = useState(songSeconds)
  const socket = useRef<WebSocket | null>(null)
  const polo = role === 'polo'
  useEffect(() => {
    if (!deadline) return
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
      setSeconds(left)
      if (!left) clearInterval(timer)
    }
    const timer = window.setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [deadline])

  useEffect(() => {
    if (!role) return
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/polo/${game.id}/${role}`)
    socket.current = ws
    ws.binaryType = 'arraybuffer'
    ws.onclose = () => {
      if (socket.current !== ws) return
      setClue('')
      setFind('')
      setStage(s => s === 'won' ? s : 'ended')
    }
    ws.onmessage = async ({ data }) => {
      if (data === 'ready') return setStage('clue')
      try {
        const payload = await game.open(new Uint8Array(data))
        if (socket.current !== ws || ws.readyState !== WebSocket.OPEN) return
        if (role === 'marco' && payload === 'start') setDeadline(t => t || performance.now() + songSeconds * 1000)
        else if (role === 'polo' && payload === 'call') setReady(true)
        else if (payload.startsWith('data:image/jpeg;base64,/9j/')) {
          if (role === 'polo') { setFind(payload); setStage('review') }
          else { setClue(payload); setStage('hunt') }
        } else if (role === 'marco' && payload === 'again') {
          setRetry(true)
          setFind('')
          setStage('hunt')
        } else if (role === 'marco' && payload === 'found') setStage('won')
        else ws.close()
      } catch { ws.close() }
    }
    return () => { socket.current = null; ws.close() }
  }, [role, game])

  async function send(payload: string, next?: Stage) {
    const ws = socket.current
    try {
      const packet = await game.seal(payload)
      if (ws?.readyState !== WebSocket.OPEN) return
      ws.send(packet)
      if (payload === 'start') setDeadline(performance.now() + songSeconds * 1000)
      if (!next) return
      if (next === 'hunt' && payload !== 'again') setClue(payload)
      if (next === 'review') setFind(payload)
      if (payload === 'again') setFind('')
      setStage(next)
    } catch { setError('Couldn’t send. Try another photo.') }
  }

  if (!role) return <>
    <p>Pick opposite roles. Only the two of you can open the photos. Closing the game ends the round.</p>
    <button className="primary" onClick={() => setRole('polo')}>I’m Polo · Hide a treasure</button>
    <button className="secondary" onClick={() => setRole('marco')}>I’m Marco · Find it</button>
  </>
  if (stage === 'ended') return <p>The round ended. Check you’re in each other’s Lounge Crew and chose opposite roles, then pair again.</p>
  if (stage === 'won') return <>
    <div className="reading" role="status"><strong>Treasure found!</strong><p>Marco matched Polo’s photo.</p></div>
    <button className="primary" onClick={close}>Finish</button>
  </>
  if (seconds === 0 && stage !== 'review') return <>
    <div className="reading"><strong>Song’s over!</strong><p>Polo kept the treasure hidden.</p></div>
    <button className="primary" onClick={close}>Finish</button>
  </>
  return <>
    <div className="row between"><small>You’re {polo ? 'Polo' : 'Marco'} · Half Past Blue</small>
      <strong role="timer">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong></div>
    {stage === 'waiting' && <p>Waiting for {polo ? 'Marco' : 'Polo'} to join…</p>}
    {stage === 'clue' && (polo ? <>
      <p>Pick a visible detail, like a jacket button or a patch on your bag. Share a close-up for Marco to match.</p>
      <CameraShot clue submit={value => send(value, 'hunt')} />
    </> : <p>Waiting for Polo’s treasure photo…</p>)}
    {clue && <div className="row evidence">
      <figure><img className="treasure" src={clue} alt="Polo’s target detail" /><figcaption>Treasure</figcaption></figure>
      {find && <figure><img className="treasure" src={find} alt="Marco’s match" /><figcaption>Marco’s find</figcaption></figure>}
    </div>}
    {seconds > 0 && (stage === 'hunt' || (polo && stage === 'review')) && <>
      {retry && <p>Almost! Polo asked for another try.</p>}
      <Beacon role={role} tune={game.tune} send={send} started={!!deadline} ready={ready} />
    </>}
    {stage === 'review' && (polo ? <>
      <button className="primary" onClick={() => send('found', 'won')}>That’s it!</button>
      <button className="secondary" onClick={() => send('again', 'hunt')}>{seconds ? 'Try again' : 'No match'}</button>
    </> : <p>Waiting for Polo to check your find…</p>)}
    <button className="quiet" onClick={close}>End round</button>
  </>
}
