import { useEffect, useState } from 'react'
import { Headphones, Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Avatar } from './ui'
import { play, tracks } from './Radio'
import type { Room } from './api'
import './stock.css'

// The public tour supplies its own fictional host. Neither component needs
// an account, room directory, or network request to play music.
export function Deck({ soundtrack }: { soundtrack?: () => void }) {
  const [track, setTrack] = useState(1)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const stop = play(tracks[track])
    const leave = () => setOn(false)
    window.addEventListener('pagehide', leave)
    return () => { window.removeEventListener('pagehide', leave); stop() }
  }, [on, track])
  return <div className={'den-deck row' + (on ? ' playing' : '')}>
    <img src="./dusk-album.webp" alt="" />
    <div className="grow" aria-live="polite"><strong>{tracks[track].name}</strong><small>Lounge radio · Lo-fi piano</small></div>
    <button className="icon" aria-label="Previous track" onClick={() => setTrack((track + tracks.length - 1) % tracks.length)}><SkipBack fill="currentColor" /></button>
    <button className="disc" aria-label={on ? 'Pause radio' : 'Play radio'} onClick={() => setOn(!on)}>
      {on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
    <button className="icon" aria-label="Next track" onClick={() => setTrack((track + 1) % tracks.length)}><SkipForward fill="currentColor" /></button>
    <div className="waves" aria-hidden="true">{Array.from({ length: 39 }, (_, i) =>
      <i key={i} style={{ height: Math.round(4 + 23 * Math.abs(Math.sin(i * .29) * Math.cos(i * .92))), animationDelay: `-${i * .12}s` }} />)}</div>
    {soundtrack && <button className="icon" aria-label="Spotify player" onClick={() => { setOn(false); soundtrack() }}><Music2 /></button>}
  </div>
}

export function StockLounge({ host, about }: { host: NonNullable<Room['profile']>; about: () => void }) {
  return <div className="stock">
    <div className="stock-scene"><img src="./room.svg" alt="A sunny reading nook with a sofa and a turntable" /></div>
    <div className="stock-host row">
      <Avatar person={host} />
      <div className="grow"><strong>{host.name}</strong>
        {host.social && <small><a href={host.social} target="_blank" rel="noreferrer">Social profile ↗</a></small>}</div>
      <button className="den-button" onClick={about}><Headphones />Posts & music</button>
    </div>
    <Deck soundtrack={host.music ? about : undefined} />
  </div>
}
