import { useEffect, useState } from 'react'
import { AudioLines, Pause, Play, SkipForward } from 'lucide-react'

// A little private soundtrack: looping electric piano chords with a soft
// syncopated bass line. No stream, tracking or shared listening activity.
export const tracks = [
  { name: 'Slow Mornings', bpm: 72, chords: [[41, 60, 64, 67, 69], [40, 59, 62, 65, 67], [38, 57, 60, 64, 65], [43, 59, 62, 64, 69]] },
  { name: 'Half Past Blue', bpm: 62, chords: [[38, 57, 60, 65, 67], [43, 59, 62, 65, 69], [36, 55, 59, 62, 64], [45, 60, 64, 67, 71]] },
  { name: 'In the Sun', bpm: 84, chords: [[39, 58, 62, 65, 67], [44, 60, 63, 67, 70], [41, 60, 63, 67, 68], [46, 58, 62, 65, 68]] },
]

export function play(track: typeof tracks[number], audio = new AudioContext()) {
  const beat = 60 / track.bpm
  let bar = 0
  let next = audio.currentTime + 0.05
  function tone(pitch: number, at: number, duration: number, volume: number) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at + duration)
  }
  function schedule() {
    if (next > audio.currentTime + 1) return
    next = Math.max(next, audio.currentTime)
    const [bass, ...chord] = track.chords[bar % track.chords.length]
    tone(bass, next, 3 * beat, 0.13)
    tone(bass + 12, next + 2.5 * beat, beat * 1.5, 0.07)
    chord.forEach((n, i) => tone(n, next + 0.04 * i, beat * 5, 0.05))
    tone(chord[bar % 4] + 12, next + beat * 1.5, beat * 3, 0.028)
    tone(chord[(bar + 2) % 4] + 12, next + beat * 3, beat * 2, 0.02)
    bar++
    next += beat * 4
  }
  schedule()
  const timer = window.setInterval(schedule, 450)
  return () => { clearInterval(timer); if (audio.state !== 'closed') void audio.close() }
}

export function Radio() {
  const [playing, setPlaying] = useState(false)
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (playing) return play(tracks[index])
  }, [index, playing])
  return <section className={'radio' + (playing ? ' playing' : '')}>
    <h2 className="row"><AudioLines />Lounge radio</h2>
    <div className="row player">
      <div className="album"><span /><img src="/record.svg" alt="" /></div>
      <div className="grow"><strong>{tracks[index].name}</strong><small>Lo-fi piano</small></div>
    </div>
    <div className="row controls">
      <button className="play" aria-label={playing ? 'Pause radio' : 'Play radio'} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
      <button className="next" aria-label="Next track" onClick={() => setIndex((index + 1) % tracks.length)}><SkipForward fill="currentColor" /></button>
      <div className="waves" aria-hidden="true">
        {Array.from({ length: 34 }, (_, i) =>
          <i key={i} style={{ height: 5 + Math.round(18 * Math.abs(Math.cos(i * 0.37) * Math.sin(i * 1.27))), animationDelay: `${i * -0.17}s` }} />)}
      </div>
    </div>
  </section>
}
