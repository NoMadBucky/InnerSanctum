import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { Headphones, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Avatar } from './ui'
import { play, tracks } from './Radio'
import type { Room } from './api'
import './stock.css'

// Only one source can play. A new selection unmounts the previous player
// and requires a fresh opt-in before contacting Spotify.
type Turntable = { turntable?: Ref<() => void> }

export function Deck({ soundtrack, turntable }: Turntable & { soundtrack?: string }) {
  return soundtrack ? <SpotifyDeck key={soundtrack} path={soundtrack} turntable={turntable} /> :
    <PianoDeck turntable={turntable} />
}

function SpotifyDeck({ path, turntable }: Turntable & { path: string }) {
  const deck = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const kind = path.split('/')[1]
  useImperativeHandle(turntable, () => () => {
    if (open) deck.current?.scrollIntoView({ block: 'nearest' })
    else setOpen(true)
  }, [open])
  // The button can be the last visible thing below the cabin. Reveal the
  // expanded deck once, without moving the page on chat or presence updates.
  useLayoutEffect(() => {
    if (open) deck.current?.scrollIntoView({ block: 'nearest' })
  }, [open])
  return <section ref={deck} className="den-deck soundtrack" aria-label="Lounge radio">
    <div className="row between">
      <div>
        <strong>Lounge soundtrack</strong>
        <small><a href={`https://open.spotify.com${path}`} target="_blank" rel="noreferrer">Open {kind} on Spotify ↗</a></small>
      </div>
      <button className={open ? 'secondary' : 'primary'} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close player' : 'Load Spotify player'}
      </button>
    </div>
    {open && <iframe className="spotify" src={`https://open.spotify.com/embed${path}`}
      title={`Spotify ${kind} player`} width="100%" height={kind === 'track' ? 152 : 352}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="no-referrer" />}
  </section>
}

// The public tour and lounges without a soundtrack play entirely locally.
function PianoDeck({ turntable }: Turntable) {
  const [track, setTrack] = useState(1)
  const [on, setOn] = useState(false)
  useImperativeHandle(turntable, () => () => setOn(playing => !playing), [])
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
    <Deck soundtrack={host.music} />
  </div>
}
