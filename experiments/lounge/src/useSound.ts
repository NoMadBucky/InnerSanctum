import { useEffect, useRef, useState } from 'react'
import { AudioProblem } from './sound'
import { useApp } from './ui'

export function webAudioProblem() {
  if (typeof window.AudioContext !== 'function') {
    return 'Web Audio is unavailable. On iPhone, Lockdown Mode can block it. Try another device for sound.'
  }
}

// Some phone browsers need a source started during the tap. A running
// context is usable even if the promise from resume() is still pending.
async function wakeAudio(audio: AudioContext, signal: AbortSignal) {
  if (audio.state === 'running') return
  const source = audio.createBufferSource()
  source.buffer = audio.createBuffer(1, 1, audio.sampleRate)
  source.connect(audio.destination)
  source.start()
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(finish, 4000)
    function check() { if (audio.state === 'running') finish() }
    function finish() {
      clearTimeout(timer)
      audio.removeEventListener('statechange', check)
      signal.removeEventListener('abort', finish)
      if (audio.state === 'running') resolve()
      else reject()
    }
    audio.addEventListener('statechange', check)
    signal.addEventListener('abort', finish)
    void audio.resume().then(check, finish)
    check()
  })
}

// Stop on timeout, dismissal or a hidden page, including pending permissions.
export function useSound() {
  return useAudioSession(useApp().setError)
}

export function useAudioSession(setError: (message: string) => void) {
  const [active, setActive] = useState(false)
  const job = useRef<AbortController | null>(null)

  function stop() {
    job.current?.abort()
    job.current = null
    setActive(false)
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
      job.current?.abort()
    }
  }, [])

  async function start(run: (ctx: AudioContext, signal: AbortSignal) => Promise<void>, duration = 30_000) {
    stop()
    const problem = webAudioProblem()
    if (problem) return setError(problem)
    setError('')
    setActive(true)
    const { signal } = job.current = new AbortController()
    const timer = window.setTimeout(stop, duration)
    signal.addEventListener('abort', () => clearTimeout(timer))
    let ready = false
    try {
      const audio = new AudioContext()
      signal.addEventListener('abort', () => void audio.close())
      await wakeAudio(audio, signal)
      ready = true
      if (!signal.aborted) await run(audio, signal)
    } catch (error) {
      if (signal.aborted) return
      stop()
      if (!ready) setError('Audio didn’t start. Open this page in Safari or Chrome, then tap again.')
      else if (error instanceof AudioProblem) setError(error.message)
      else if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setError('Microphone blocked. Allow microphone access for this site in your browser and try again.')
      } else if (error instanceof DOMException && ['NotFoundError', 'NotReadableError'].includes(error.name)) {
        setError('No microphone available. Check whether another app is using it, then try again.')
      } else setError('Couldn’t start audio. Check your connection and reload the page to try again.')
    }
  }
  return { active, start, stop }
}
