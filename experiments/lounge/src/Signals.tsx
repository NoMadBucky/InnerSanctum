import { useState } from 'react'
import { AudioLines, RadioTower, Radar } from 'lucide-react'
import { request } from './api'
import { chime, listen, signalTimes, transmit } from './sound'
import { useAudioSession } from './useSound'

type Mode = 'listen' | 'signal' | 'both'
const labels = { member: 'Member', seeking: 'Seeking to join' }

// The same opt-in controls serve visitors and members. Discovery codes
// cannot start an invitation, identify a person, or create an Earshot.
export function Signals({ member, meet, setError }: { member: boolean; meet: () => void; setError: (message: string) => void }) {
  const kind = member ? 'member' : 'seeking'
  const { start, stop, active } = useAudioSession(setError)
  const [high, setHigh] = useState(false)
  const [message, setMessage] = useState('')
  const [duration, setDuration] = useState(30)
  const [seconds, setSeconds] = useState(30)
  const length = duration === 300 ? '5 minutes' : '30 seconds'

  function scan(mode: Mode) {
    const both = mode === 'both'
    const until = Date.now() + duration * 1000
    setSeconds(duration)
    setMessage(mode === 'signal' ? 'Preparing your signal…' : 'Opening microphone…')
    void start(async (audio, signal) => {
      const remaining = () => (until - Date.now()) / 1000
      const tick = window.setInterval(() => setSeconds(Math.max(0, Math.ceil(remaining()))), 1000)
      const mic = new AbortController()
      let detected = ''
      let mine = ''
      signal.addEventListener('abort', () => {
        clearInterval(tick)
        mic.abort()
        setMessage(detected || 'Scan ended.')
      })

      if (mode !== 'signal') {
        const decoder = new TextDecoder()
        const checked = new Set<string>()
        await listen(audio, mic.signal, async packet => {
          const match = /^skb:([\w-]{16})$/.exec(decoder.decode(packet))
          if (!match || mic.signal.aborted || match[1] === mine || checked.has(match[1])) return
          checked.add(match[1])
          try {
            const result = await request('nearby', { action: 'check', code: match[1] })
            if (!mic.signal.aborted && result.nearby && (result.kind === 'member' || result.kind === 'seeking')) {
              detected = result.kind === 'member' ? 'Within earshot · Member signal heard.' :
                'Within earshot · Someone is seeking to join.'
              // Give the other listener a chance to hear us, too. Release
              // our microphone as soon as we have an answer.
              mic.abort()
              if (both) setMessage(`${detected} Still signaling. Your microphone is off.`)
              else stop()
            }
          } catch {
            if (!mic.signal.aborted) setError('Could not check that signal.')
          }
        })
        if (signal.aborted) return
        setMessage('Listening for signals…')
      }
      if (mode === 'listen') return

      const result = await request('nearby', { action: 'signal', duration, kind }).catch(() => null)
      if (!result) {
        if (!signal.aborted) {
          stop()
          setError('Couldn’t confirm your signal label. Reopen the scanner and try again.')
        }
        return
      }
      const { code } = result
      mine = code
      const cancel = () => {
        void fetch('/api/nearby', {
          method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'stop', code }),
        }).catch(() => {})
      }
      if (signal.aborted) return cancel()
      signal.addEventListener('abort', cancel)
      const times = signalTimes(both, remaining())
      if (!times.length) return stop()
      if (!detected) setMessage(both ? 'Signaling and listening…' : 'Signaling. Microphone off.')
      if (high) chime(audio, [523, 784, 659, 1047])
      await transmit(audio, signal, new TextEncoder().encode('skb:' + code), high, times)
    }, duration * 1000)
  }

  return <>
    <p>If you signal, nearby listeners see <strong>{labels[kind]}</strong>. Listening alone shares nothing. No name, profile or location is shown.</p>
    <small>The first signal you hear is temporary. Only a confirmed in-person meeting adds someone to Earshots.</small>
    {active ? <button className="danger" onClick={stop}>Stop<span aria-hidden="true"> · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span></button> : <>
      <div className="scan-duration" role="group" aria-label="Scan duration">
        <button aria-pressed={duration === 30} onClick={() => setDuration(30)}>30 seconds</button>
        <button aria-pressed={duration === 300} onClick={() => setDuration(300)}>5 minutes</button>
      </div>
      <button className="primary" onClick={() => scan('both')}><Radar />Signal & listen · {duration === 300 ? '5 min' : '30s'}</button>
      <button className="secondary" onClick={() => scan('listen')}><AudioLines />Listen for {length}</button>
      <button className="secondary" onClick={() => scan('signal')}><RadioTower />Signal for {length}</button>
      <label className="row"><input type="checkbox" checked={high} onChange={e => setHigh(e.target.checked)} />
        Signal in the high band (15–19.5 kHz, may be audible)</label>
    </>}
    {message && <strong role="status">{message}</strong>}
    <small>Leaving this page stops the scan. Listening uses your microphone and more battery. Audio stays on your phone. Only a temporary code goes to the server.</small>
    {!active && <button className="secondary" onClick={meet}>Meet in person</button>}
  </>
}
