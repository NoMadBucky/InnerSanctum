import { type ReactNode, type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { Coffee, Headphones, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Avatar } from './ui'
import { play, tracks } from './Radio'
import type { Room } from './api'
import './stock.css'

const stations = [
  ['chilling', 'Chilling'], ['studying', 'Studying'], ['working', 'Working'],
  ['gaming', 'Gaming'], ['sleeping', 'Sleeping'], ['japanese-lofi', 'Japanese Lofi'],
]

function LofiCafe() {
  const [station, setStation] = useState(0)
  const [slug, name] = stations[station]
  return <>
    <div className="row between cafe-station">
      <label className="row">Station
        <select aria-label="Lofi Cafe station" value={slug} onChange={e => setStation(e.currentTarget.selectedIndex)}>
          {stations.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <a href={`https://loficafe.net/${slug}`} target="_blank" rel="noreferrer"
        aria-label={`Open ${name} on Lofi Cafe in a new tab`}>Open station ↗</a>
    </div>
    <iframe key={slug} src={`https://loficafe.net/embed/${slug}`} title={`Lofi Cafe · ${name}`}
      width="100%" height="80" referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" />
  </>
}

type DeckProps = { soundtrack?: string; turntable?: Ref<() => void>; localOnly?: boolean }

// Changing the host's soundtrack closes the old player. Every external
// player needs a fresh opt-in, and station choices are local to this visit.
export function Deck(props: DeckProps) {
  return <Player key={props.soundtrack} {...props} />
}

function Player({ soundtrack, turntable, localOnly }: DeckProps) {
  const deck = useRef<HTMLElement>(null)
  const [source, setSource] = useState<'spotify' | 'piano' | 'cafe' | null>(null)
  const kind = soundtrack?.split('/')[1]
  const spotify = source === 'spotify'
  const cafe = source === 'cafe'
  useEffect(() => {
    const leave = () => setSource(null)
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [])
  function togglePiano() { setSource(current => current === 'piano' ? null : 'piano') }
  useImperativeHandle(turntable, () => () => {
    if (!soundtrack) togglePiano()
    else if (spotify) deck.current?.scrollIntoView({ block: 'nearest' })
    else setSource('spotify')
  }, [soundtrack, spotify])
  // The button can be the last visible thing below the cabin. Reveal the
  // expanded deck once, without moving the page on chat or presence updates.
  useLayoutEffect(() => {
    if (spotify || cafe) deck.current?.scrollIntoView({ block: 'nearest' })
  }, [spotify, cafe])
  return <section ref={deck} className="den-deck soundtrack" aria-label="Lounge radio">
    <div className="row deck-controls">
      {soundtrack ? <>
        <div className="deck-title">
          <strong>Lounge soundtrack</strong>
          <small><a href={`https://open.spotify.com${soundtrack}`} target="_blank" rel="noreferrer">Open {kind} on Spotify ↗</a></small>
        </div>
        <button className={spotify ? 'secondary' : 'primary'} aria-expanded={spotify}
          onClick={() => setSource(spotify ? null : 'spotify')}>
          {spotify ? 'Close player' : 'Load Spotify player'}
        </button>
      </> : <Piano on={source === 'piano'} toggle={togglePiano} />}
      {!localOnly && <button className="secondary" aria-expanded={cafe} onClick={() => setSource(cafe ? null : 'cafe')}>
        <Coffee />{cafe ? 'Close Lofi Cafe' : 'Load Lofi Cafe'}
      </button>}
    </div>
    {spotify && <iframe className="spotify" src={`https://open.spotify.com/embed${soundtrack}`}
      title={`Spotify ${kind} player`} width="100%" height={kind === 'track' ? 152 : 352}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="no-referrer" />}
    {cafe && <LofiCafe />}
  </section>
}

function Piano({ on, toggle }: { on: boolean; toggle: () => void }) {
  const [track, setTrack] = useState(1)
  useEffect(() => {
    if (on) return play(tracks[track])
  }, [on, track])
  return <div className={'piano row' + (on ? ' playing' : '')}>
    <img src="./dusk-album.webp" alt="" />
    <div className="grow" aria-live="polite"><strong>{tracks[track].name}</strong><small>Lounge radio · Lo-fi piano</small></div>
    <button className="icon" aria-label="Previous track" onClick={() => setTrack((track + tracks.length - 1) % tracks.length)}><SkipBack fill="currentColor" /></button>
    <button className="disc" aria-label={on ? 'Pause radio' : 'Play radio'} onClick={toggle}>
      {on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
    <button className="icon" aria-label="Next track" onClick={() => setTrack((track + 1) % tracks.length)}><SkipForward fill="currentColor" /></button>
    <div className="waves" aria-hidden="true">{Array.from({ length: 39 }, (_, i) =>
      <i key={i} style={{ height: Math.round(4 + 23 * Math.abs(Math.sin(i * .29) * Math.cos(i * .92))), animationDelay: `-${i * .12}s` }} />)}</div>
  </div>
}

export function StockLounge({ host, about, localOnly, children }: {
  host: NonNullable<Room['profile']>; about: () => void; localOnly?: boolean; children?: ReactNode
}) {
  return <div className="stock">
    <div className="stock-scene">
      <img src="./room.svg" alt="A sunny reading nook with a sofa and a turntable" />
      {children}
    </div>
    <div className="stock-host row">
      <Avatar person={host} />
      <div className="grow"><strong>{host.name}</strong>
        {host.social && <small><a href={host.social} target="_blank" rel="noreferrer">Social profile ↗</a></small>}</div>
      <button className="den-button" onClick={about}><Headphones />Posts & music</button>
    </div>
    <Deck soundtrack={localOnly ? undefined : host.music} localOnly={localOnly} />
  </div>
}
