import { useEffect, useRef, useState } from 'react'
import { useApp } from './ui'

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
    setError('')
    setActive(true)
    const { signal } = job.current = new AbortController()
    const timer = window.setTimeout(stop, duration)
    signal.addEventListener('abort', () => clearTimeout(timer))
    try {
      const audio = new AudioContext()
      signal.addEventListener('abort', () => void audio.close())
      await audio.resume()
      if (!signal.aborted) await run(audio, signal)
    } catch {
      if (signal.aborted) return
      stop()
      setError('Couldn’t start. Check the connection, browser audio support and microphone permission.')
    }
  }
  return { active, start, stop }
}
