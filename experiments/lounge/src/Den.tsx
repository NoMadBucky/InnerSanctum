import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUp, BookOpen, CalendarDays, ChevronDown, DoorOpen, Hand,
  LockKeyhole, MapPin, Maximize2, MessageCircle, MoonStar, Music2, RadioTower, Radar,
  Snowflake, Sofa, Sun, Sunrise, Sunset, Users, X } from 'lucide-react'
import { AppContext, Avatar, Modal, useApp, when } from './ui'
import { request } from './api'
import { Composer } from './Composer'
import { Post, WriteBar } from './Feed'
import { Plans, PlanDialog } from './Plans'
import { Deck, StockLounge } from './StockLounge'
import { Television } from './Television'
import { Flex } from './Flex'
import { lakeTime, views, type LakeView } from './lakeTime'
import { Alias, Echoes, MyProfile, OnAir, SharePlace, SignOut, Welcome } from './DenDialogs'
import { chime } from './sound'
import { landscapePhone, phone } from './phone'
import { Voice } from './Voice'
import keyMark from '../party/key.svg'
import hummingbird from '../den/hummingbird.svg?no-inline'
import './den.css'

const SonicMail = lazy(() => import('./SonicMail').then(m => ({ default: m.SonicMail })))
const Connections = lazy(() => import('./Nearby').then(m => ({ default: m.Connections })))
const Nearby = lazy(() => import('./Nearby').then(m => ({ default: m.Nearby })))
const DeviceCheck = lazy(() => import('./Nearby').then(m => ({ default: m.DeviceCheck })))
type View = 'profile' | 'switch' | 'connections' | 'echoes' | 'nearby' | 'devices' | 'host' | 'here' | 'place' | 'song' | 'sound' | 'polo' | 'plan' | 'write' | 'photo' | 'draw' | ''
type Open = (v: View) => void
const tabs = [
  { text: 'Lounge', icon: Sofa }, { text: 'Guestbook', icon: BookOpen }, { text: 'Plans', icon: CalendarDays },
]

function Switcher({ open }: { open: Open }) {
  const { home, room, select, close } = useApp()
  return <Modal title="Your lounges">
    {home.rooms.map(r => <button className="secondary" key={r.id} onClick={() => { select(r.id); close() }}>
      <Sofa />{r.owner === home.me.id ? 'My lounge' : r.name}{r.id === room?.id && ' · Here'}
    </button>)}
    {!home.rooms.some(r => r.id === 'badgernomad') &&
      <button className="secondary" onClick={() => { select('badgernomad'); close() }}><LockKeyhole />Visit the den</button>}
    {home.me.username && <>
      <button className="secondary" onClick={() => open('profile')}>Your profile</button>
      <button className="secondary" onClick={() => open('connections')}><Users />Lounge Crew & Earshots</button>
      {home.personal?.contacts && <button className="secondary" onClick={() => open('echoes')}>Cards & feeds · Echoes</button>}
    </>}
    {phone.matches && <button className="secondary" onClick={() => open('devices')}>Device check</button>}
    {home.personal?.contact && <a href="/party/contact.html" target="_blank" rel="noreferrer">Contact the lounge.fyi administrator</a>}
    {home.personal?.seats && <>
      <small>Local preview · Switch fictional seats</small>
      <div className="row options">{home.personal.seats.map(seat =>
        <button key={seat} className="secondary" onClick={async () => {
          await request('seat', { seat })
          sessionStorage.removeItem('den')
          location.reload()
        }}>{seat}</button>)}</div>
    </>}
  </Modal>
}

function Door({ open, mobile }: { open: Open; mobile: boolean }) {
  const { home, setError } = useApp()
  const [waiting, setWaiting] = useState(false)
  return <section className="door">
    <div className="stack">
      <LockKeyhole />
      <h1>{home.personal?.contacts ? 'Lounge Crew only.' : 'Meet in person.'}</h1>
      <p>{home.personal?.contacts ? 'Meet the host, then join their Lounge Crew to come in.' : mobile ?
        'Scan the room for someone nearby, or listen for a member’s knock to join Subkey.' :
        'Open Subkey on your phone to exchange a knock with a member.'}</p>
      {(mobile || home.personal?.contacts) && <button className="primary" onClick={() => open('connections')}>
        {mobile ? 'Meet by sound' : 'Lounge Crew & Earshots'}</button>}
      {!home.me.did && !home.me.username && (home.oauth ? <form onSubmit={async e => {
          e.preventDefault()
          const handle = String(new FormData(e.currentTarget).get('handle')).trim().replace(/^@/, '')
          setWaiting(true)
          try {
            const { url } = await request('oauth', { handle, mode: 'signin' })
            location.assign(url)
          } catch (err) { setError((err as Error).message); setWaiting(false) }
        }}>
          <label>Atmosphere handle<input required name="handle" placeholder="you.bsky.social" autoCapitalize="none" /></label>
          <button className="primary" disabled={waiting}>Sign in with Atmosphere</button>
        </form> : home.personal?.seats ? <button className="primary" onClick={() => open('switch')}>Choose a preview seat</button> :
          <p>Open this preview at 127.0.0.1 for Atmosphere sign-in.</p>)}
    </div>
  </section>
}

// Objects painted directly on the background need their own silhouette.
// The sprite-based controls use their actual alpha channel instead.
function Trace({ box, path }: { box: string; path: string }) {
  return <svg className="trace" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
    <path d={path} />
  </svg>
}

const allLights = { strand: true, floor: true, left: true, right: true }
type Light = keyof typeof allLights
const lamps = { floor: 'Standing lamp', left: 'Left table lamp', right: 'Right table lamp' }
const shades = {
  floor: <Trace box="54 91 66 51" path="M84 95V92H90V95H102L120 134V138H90V181H84V138H53V134L69 95Z" />,
  table: <Trace box="-18 144 36 44" path="M-2 149V146H2V149H8L16 167L12 169H2V181L10 183V186H-10V183L-2 181V169H-12L-16 167L-8 149Z" />,
}

// Bulb centers in both native 480 × 288 scenes. Start the sparkle at the
// point of contact when the strand is switched back on.
const bulbs = [
  [0,24], [16,32], [31,44], [46,47], [61,49], [76,46], [91,41], [107,37], [123,41], [139,38],
  [155,35], [171,29], [188,22], [204,16], [222,22], [239,30], [256,36], [274,37], [291,35], [308,35],
  [326,30], [343,26], [360,28], [376,40], [392,47], [409,47], [425,48], [441,40], [457,31], [474,17],
]

function Garland({ lit, toggle }: { lit: boolean; toggle: () => void }) {
  return <button className="garland" title={`Turn ${lit ? 'off' : 'on'} the Christmas lights`}
    aria-label="Christmas lights" aria-pressed={lit}
    onClick={event => {
      toggle()
      const bar = event.currentTarget
      const { left, width } = bar.getBoundingClientRect()
      const tap = event.detail ? (event.clientX - left) * 480 / width : 240
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      bar.querySelectorAll('path').forEach((star, i) => {
        star.getAnimations().forEach(animation => animation.cancel())
        if (lit) return
        const distance = Math.abs(bulbs[i][0] - tap)
        if (still && distance > 24) return
        star.animate(still ? { opacity: [.85, .85] } : {
          opacity: [0, 1, .9, 0], transform: ['scale(.35)', 'scale(1.2)', 'scale(.9)', 'scale(.2)'],
        }, { duration: still ? 700 : 450, delay: still ? 0 : distance * 2.4, easing: 'ease-out' })
      })
    }}>
    <svg viewBox="0 0 480 53" preserveAspectRatio="none" aria-hidden="true">
      <g className="trace">
        <polyline points={bulbs.map(([x, y]) => `${x},${y - 5}`).join(' ')} />
        {bulbs.map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="3" ry="4.5" />)}
      </g>
      {bulbs.map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M-1-10h2v7h2v2h5v2H3v2H1v7h-2V3h-2V1h-5v-2h5v-2h2zM5-6h2v2H5zm-12 10h2v2h-2z" />
      </g>)}
    </svg>
  </button>
}

const skies = {
  Sunset: { icon: Sunset, view: 'Birds cross the rose-colored sky over the wooded point.' },
  Moonlight: { icon: MoonStar, view: 'The crescent moon and northern lights reflect in Lake Laura.' },
  Sunrise: { icon: Sunrise, view: 'The sun rises over the far shore of Lake Laura.' },
  Daylight: { icon: Sun, view: 'Birds fly past a leaning oak. A handrail leads down to the pier and green boat lift.' },
  Winter: { icon: Snowflake, view: 'Snow falls on the frozen cove. The raft, lift and stacked pier sections rest on shore.' },
}
type CabinVisit = {
  fox: ReactNode; time: LakeView; winterPanel: number; choose: (time: LakeView) => void
  nextTime: () => void; lights: typeof allLights; toggle: (light: Light) => void
}

function LakeScreen({ visit }: { visit: CabinVisit }) {
  // Roll the lake, boat and birds together behind the mullions. Only
  // change panels once the screen is out of sight.
  const time = visit.time === 'Winter' ? visit.winterPanel : views.indexOf(visit.time)
  const [panel, setPanel] = useState(time)
  const [motion, setMotion] = useState<'' | 'retract' | 'lower'>('')
  const [away, setAway] = useState(false)
  const trip = away ? 'Boat out on Lake Laura' : 'Send the boat on a lake adventure'
  useEffect(() => {
    if (!motion && panel === time) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    function settle() { setPanel(time); setMotion(''); setAway(false) }
    if (reduced.matches) return settle()
    if (!motion) setMotion('retract')
    reduced.addEventListener('change', settle)
    return () => reduced.removeEventListener('change', settle)
  }, [time, panel, motion])

  return <>
    <div className={'lake-recess' + (visit.lights.floor ? ' lit' : '')} aria-hidden="true">
      <div className={'lake-screen' + (motion ? ` ${motion}` : '')} onAnimationEnd={event => {
        if (event.currentTarget !== event.target) return
        if (motion === 'retract') {
          setAway(false)
          setPanel(time)
          setMotion('lower')
        } else setMotion('')
      }}>
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet="/api/den/windows-still.webp" />
          <img src="/api/den/windows.webp" style={{ left: `${-panel * 100}%` }} alt="" />
        </picture>
        {panel < 4 && <span className={'runabout' + (away ? ' away' : '')} data-light={views[panel]}>
          <img src="/api/den/boat.webp" alt="" onAnimationEnd={() => setAway(false)} />
        </span>}
        <svg viewBox="0 0 324 22" preserveAspectRatio="none">
          <path fill="#180f22" d="M0 0h324v6H0z" />
          <path fill="#985537" d="M0 1h324v3H0z" />
          <path fill="#ffd58b" d="M0 1h324v1H0z" />
          <path fill="#422339" d="M156 0h11v6h-11zM160 6h3v9h-3z" />
          <path fill="#ffcd78" d="M157 1h9v3h-9zM161 5h1v10h-1z" />
          <circle cx="161.5" cy="17" r="3.5" fill="none" stroke="#241125" strokeWidth="3" />
          <circle cx="161.5" cy="17" r="3.5" fill="none" stroke="#ffd391" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
    <button className="lake-window" title={`Lake view: ${visit.time}. Tap to change`}
      aria-label={`Change the lake view: ${visit.time}`} onClick={visit.nextTime}>
      <Trace box="71 20 322 133" path="M72 94V21L106 36H351L391 21V117H340V147H106L91 150V139H120L102 94Z" />
    </button>
    {panel < 4 && <button className="boat-trip" title={trip} aria-label={trip} aria-disabled={away || !!motion}
      onClick={() => { if (!motion && !away) setAway(true) }} />}
  </>
}

function Musky({ line }: { line: string }) {
  const [talking, setTalking] = useState(false)
  const label = talking ? 'Dismiss the musky’s remark' : 'Ask the musky replica about fishing'
  useEffect(() => {
    if (!talking) return
    const timer = setTimeout(() => setTalking(false), 3000)
    return () => clearTimeout(timer)
  }, [talking])
  return <>
    <button className="musky" aria-label={label} aria-expanded={talking} title={label}
      onClick={() => setTalking(!talking)}>
      <span className="art-strip"><img src="/api/den/musky.webp" alt="" /></span>
    </button>
    <div className="musky-line" role="status">{talking && line}</div>
  </>
}

function LoungeView({ open, auto, visit }: { open: Open; auto: boolean; visit: CabinVisit }) {
  const { room } = useApp()
  const stage = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const musicButton = useRef<HTMLButtonElement>(null)
  const [mode, setMode] = useState<'room' | 'scene' | 'music'>(auto && landscapePhone.matches ? 'scene' : 'room')
  const [canFullscreen, setCanFullscreen] = useState(document.fullscreenEnabled)
  const full = mode !== 'room'
  const music = mode === 'music'

  // Rotate once per orientation change. Exiting in landscape must stick,
  // and opening the keyboard in portrait must not take over the chat.
  useEffect(() => {
    function rotate() {
      if (!landscapePhone.matches) setMode('room')
      else if (auto && !document.querySelector('dialog[open], input:focus, textarea:focus, [contenteditable]:focus')) {
        setMode(current => current === 'room' ? 'scene' : current)
      }
    }
    landscapePhone.addEventListener('change', rotate)
    return () => landscapePhone.removeEventListener('change', rotate)
  }, [auto])

  useEffect(() => {
    if (!full) return
    const element = stage.current!
    const button = expandButton.current!
    button.focus({ preventScroll: true })
    function exit(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setMode('room')
    }
    function changed(e: Event) {
      if (e.target === element && !document.fullscreenElement) setMode('room')
    }
    window.addEventListener('keydown', exit)
    element.addEventListener('fullscreenchange', changed)
    return () => {
      window.removeEventListener('keydown', exit)
      element.removeEventListener('fullscreenchange', changed)
      if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => {})
      button.focus({ preventScroll: true })
    }
  }, [full])

  // Only a user gesture can hide browser chrome. The viewport layout works
  // on rotation and in browsers without element fullscreen, including iPhone.
  function expand(withMusic = false) {
    if (!full) setMode(withMusic ? 'music' : 'scene')
    if (canFullscreen && matchMedia('(orientation: landscape)').matches) {
      void stage.current?.requestFullscreen({ navigationUI: 'hide' }).catch(() => setCanFullscreen(false))
    }
  }
  function hideMusic() {
    setMode('scene')
    musicButton.current?.focus({ preventScroll: true })
  }
  const cabin = room!.id === 'badgernomad'
  const Sky = skies[visit.time].icon
  const change = `Lake view: ${visit.time}. Switch to ${views[(views.indexOf(visit.time) + 1) % views.length]}`
  const label = full ? 'Exit full view' : 'Full view'
  const controls = <div className="scene-actions">
    {cabin && <div className="lake-picker">
      <button className="icon" title={change} aria-label={change} onClick={visit.nextTime}><Sky /></button>
      <label title="Choose a lake view">
        <ChevronDown aria-hidden="true" />
        <select aria-label="Choose a lake view" value={visit.time}
          onChange={event => visit.choose(views[event.target.selectedIndex])}>
          {views.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
    </div>}
    {full && canFullscreen && <button className="icon browser-full" aria-label="Enter browser fullscreen"
      title="Enter browser fullscreen" onClick={() => expand()}><Maximize2 /></button>}
    {full && <button ref={musicButton} className="icon music-toggle" aria-label="Music controls" title="Music controls"
      aria-expanded={music} onClick={() => setMode(music ? 'scene' : 'music')}><Music2 /></button>}
    <button ref={expandButton} className="icon expand" aria-label={label} title={label}
      onClick={full ? () => setMode('room') : () => expand()}>
      {full ? <X /> : <Maximize2 />}
    </button>
  </div>
  return <div ref={stage} className={'lounge-stage' + (full ? ' focus' : '') + (music ? ' show-music' : '')}
    role={full ? 'dialog' : undefined} aria-modal={full || undefined} aria-label={full ? room!.name : undefined}>
    {cabin
      ? <Cabin visit={visit} revealMusic={() => full ? setMode('music') : expand(true)}
          hideMusic={full ? hideMusic : undefined}>{controls}</Cabin>
      : <StockLounge host={room!.profile!} about={() => open('host')}>{controls}</StockLounge>}
  </div>
}

function Mojo() {
  const [remembering, remember] = useState(false)
  useEffect(() => {
    if (!remembering) return
    const timer = setTimeout(() => remember(false), 6000)
    return () => clearTimeout(timer)
  }, [remembering])
  return <>
    <button className="mojo" aria-label="Mojo, the Portuguese Water Dog plush. Remember Mojo"
      title="Remember Mojo" aria-expanded={remembering} aria-controls="mojo-dedication"
      onClick={() => remember(!remembering)}>
      <Trace box="353 208 108 72" path="M382 225L389 216L403 211L409 211L417 205L430 205L439 209L445 218L447 233L450 246L448 248L443 241L442 235L435 237L426 236L428 243L425 251L419 251L414 246L413 239L409 242L399 244L390 241L388 236L381 236L379 231Z" />
    </button>
    <div id="mojo-dedication" role="status">{remembering && <>
      <svg viewBox="0 0 11 10" aria-hidden="true">
        <path d="M1 0h3v1h1v1h1V1h1V0h3v1h1v4h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V1h1Z" />
        <path fill="#ffebcb" d="M2 1h2v1H2v2H1V2h1Z" />
      </svg>
      <strong>In memory of Mojo</strong>
      <time dateTime="2026-07-20">July 20, 2026</time>
      <span>Always your spot.</span>
    </>}</div>
  </>
}

function Cabin({ children, visit, revealMusic, hideMusic }: {
  children: ReactNode; visit: CabinVisit; revealMusic: () => void; hideMusic?: () => void
}) {
  const { room } = useApp()
  const [dancing, setDancing] = useState(false)
  const { lights, toggle } = visit
  const [choosing, setChoosing] = useState(false)
  const sky = skies[visit.time]
  const musicAction = 'Choose music on the hi-fi'
  const badgerAction = dancing ? 'Let the badger sleep' : 'Wake the badger for a dance'
  return <div className="cabin">
    <div className="vista">
      <LakeScreen visit={visit} />
      <picture className="interior">
        <source media="(prefers-reduced-motion: reduce)" srcSet="/api/den/cabin.webp" />
        <img src="/api/den/cabin-motion.webp" alt={`A pine-paneled cabin with a wide bay of windows overlooking Blonien Cove. A badger sleeps on the sofa. Mojo, a black-and-white plush, rests his chin on the back of his little green loveseat, one white paw hanging down. ${sky.view}`} />
      </picture>
      {(Object.keys(lights) as Light[]).map(key => <img key={key} className={`light-patch ${key}`}
        hidden={!lights[key]} src="/api/den/lights.webp" alt="" />)}
      {(Object.keys(lamps) as (keyof typeof lamps)[]).map(key =>
        <button key={key} className={`${key}-lamp`} aria-label={lamps[key]} aria-pressed={lights[key]}
          title={`Turn ${lights[key] ? 'off' : 'on'} the ${lamps[key].toLowerCase()}`} onClick={() => toggle(key)}>
          {key === 'floor' ? shades.floor : shades.table}
        </button>)}
      {room!.prints?.map(print => <a key={print.spot} className={`wall-print ${print.spot}`}
        href={print.href} target="_blank" rel="noreferrer" title={`${print.title} ↗`}
        aria-label={`${print.title} (opens in a new tab)`}>
        <span className="art-strip"><img src={print.image} alt={print.alt} /></span>
      </a>)}
      <Garland lit={lights.strand} toggle={() => toggle('strand')} />
      {room!.musky && <Musky line={room!.musky} />}
      <button className="hi-fi" aria-label={musicAction} title={musicAction} aria-haspopup="dialog"
        onClick={() => setChoosing(true)}>
        <Trace box="17 144 58 27" path="M17 170V144H31V151H60V144H75V170Z" />
      </button>
      {room!.magazine && <a className="magazine" href={room!.magazine} target="_blank" rel="noreferrer"
        title="Read Barry’s Bluesky posts ↗" aria-label="Blue magazine: read Barry’s public Bluesky posts in a new tab">
        <Trace box="166 234 30 16" path="M169 234L197 236L194 247L166 246Z" />
      </a>}
      {room!.television && <Television href={room!.television} movies={room!.movies} />}
      <Mojo />
      {visit.fox}
      <button className="badger" aria-label={badgerAction} title={badgerAction}
        onClick={() => setDancing(!dancing)}>
        {!dancing && <Trace box="180 165 80 40" path="M188 198L192 191L202 183L210 180H220L225 177H230L233 179H242L247 182L246 186L251 192L249 196L252 200L246 204H202L193 202Z" />}
        <img hidden={!dancing} src="/api/den/badger.webp" alt="" onAnimationEnd={() => setDancing(false)} />
      </button>
      {children}
    </div>
    <Deck soundtrack={room!.profile?.music} hiFi={{ choosing, hideMusic, onPick: selected => {
      setChoosing(false)
      if (selected) revealMusic()
    } }} />
  </div>
}

function Song() {
  const { room, run, busy, close } = useApp()
  const [song, setSong] = useState('')
  const text = `♫ ${song.trim()}`
  return <Modal title="What’s playing?">
    <p>Open Shazam in a new tab, tap its button and allow microphone access there. Subkey doesn’t receive the audio or the result.</p>
    <a href="https://www.shazam.com/" target="_blank" rel="noreferrer">Identify a song on Shazam ↗</a>
    <label>Title and artist or song link
      <input value={song} onChange={e => setSong(e.target.value)} maxLength={500} placeholder="Paste a result here" />
    </label>
    {song.trim() && <><small>Preview for {room!.name} · Room chat</small><p className="copy">{text}</p></>}
    <button className="primary" disabled={busy || !song.trim()} onClick={async () => {
      if (await run('chat', { text })) close()
    }}>Share in room chat</button>
  </Modal>
}

function Chat({ open, mobile }: { open: Open; mobile: boolean }) {
  const { room, home, run, busy } = useApp()
  const [draft, setDraft] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const messages = room!.messages!
  const last = messages.at(-1)
  const mine = home.me.id
  const answering = last?.knock && !last.answer && last.author.id !== mine
  const call = [440, 554, 659]
  const response = [740, 659, 554, 440]
  function riff(answer: boolean) {
    const audio = new AudioContext()
    chime(audio, answer ? response : call, .19)
    setTimeout(() => void audio.close(), 1400)
  }
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [last?.id, room!.pins?.length])
  return <section className="den-chat" aria-label="Chat">
    <div className="row between chat-title">
      <h2 className="row"><MessageCircle />Room chat</h2>
      <button onClick={() => open('here')}><span className="live-dot" />{room!.members.length} visible</button>
    </div>
    {mobile && <button className="listen song" onClick={() => open('song')}><Music2 />What’s playing?</button>}
    <div className="history" role="log" ref={scroller}>
      {!messages.length && <p className="hint">Pull up a chair. Say hello or play a knock.</p>}
      {messages.map(m => <article className="row" key={m.id}>
        <Avatar person={m.author} />
        <div><div className="row"><strong>{m.author.name}</strong><small>{when(m.createdAt)}</small></div>
          {m.knock ? <button className="listen" onClick={() => riff(!!m.answer)}><Music2 />{m.answer ? 'Knocked back' : 'Knock, knock'} · Play</button> :
            <p className="copy">{m.text}</p>}</div>
      </article>)}
      {room!.pins?.map(p => <a key={p.author.id} target="_blank" rel="noreferrer"
        href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`}>
        <MapPin size={16} /> {p.author.name} shared a pin · {Math.ceil((p.until - Date.now()) / 60000)} min left</a>)}
    </div>
    <form className="chat-input" onSubmit={async e => {
      e.preventDefault()
      if (draft.trim() && await run('chat', { text: draft })) setDraft('')
    }}>
      <input value={draft} onChange={e => setDraft(e.target.value)} aria-label="Chat message" placeholder="Say something…" maxLength={1000} />
      <div className="row">
        <button type="button" className="listen" disabled={busy} onClick={() => {
          riff(!!answering)
          void run('knock')
        }}><Hand />{answering ? 'Knock back' : 'Knock'}</button>
        <button type="button" className="listen" onClick={() => open('place')}><MapPin />
          {room!.pins?.some(pin => pin.author.id === mine) ? 'Manage pin' : 'Share location'}</button>
        <button className="disc push" aria-label="Send message" disabled={!draft.trim() || busy}><ArrowUp /></button>
      </div>
    </form>
  </section>
}

export default function Den({ offline }: { offline: boolean }) {
  const app = useApp()
  const { home, room, setError, error } = app
  const [view, setView] = useState<View>(() => {
    const requested = sessionStorage.getItem('open-den-view')
    if (requested === 'profile' || requested === 'echoes' || requested === 'nearby') return requested
    if (requested === 'meet' || requested === 'connections' ||
        (home.me.username && (sessionStorage.getItem('heard-invite') || sessionStorage.getItem('photo-return')))) return 'connections'
    return ''
  })
  const [tab, setTab] = useState(0)
  const [foxOnShelf, setFoxOnShelf] = useState(false)
  const [arrival] = useState(() => lakeTime(new Date()))
  const [time, setTime] = useState<LakeView>(arrival.view)
  const [lights, setLights] = useState(allLights)
  const [plan, setPlan] = useState('')
  const special = room?.id === 'badgernomad'
  const [calling, setCalling] = useState(false)
  const [mobile, setMobile] = useState(phone.matches)
  const [recipient, setRecipient] = useState('')
  const voice = calling || room?.voices?.includes(home.me.id)
  const pairing = mobile && (view === 'sound' || view === 'polo')
  function open(next: View) { setError(''); setView(next) }
  function mail(peer = '') { setRecipient(peer); open('sound') }
  useEffect(() => {
    if (!special) return
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!
    const previous = icon.href
    icon.href = hummingbird
    return () => { icon.href = previous }
  }, [special])
  useEffect(() => {
    sessionStorage.removeItem('open-den-view')
    sessionStorage.removeItem('photo-return')
    const reload = (event: PageTransitionEvent) => { if (event.persisted) location.reload() }
    const layout = () => {
      setMobile(phone.matches)
      if (!phone.matches) setView(v => v === 'sound' || v === 'nearby' || v === 'polo' ? '' : v)
    }
    layout()
    phone.addEventListener('change', layout)
    window.addEventListener('pageshow', reload)
    return () => {
      phone.removeEventListener('change', layout)
      window.removeEventListener('pageshow', reload)
    }
  }, [])
  if (home.me.did && !home.me.username) return <div className="den">
    <div className="new-member stack">
      <h1>What should we call you?</h1>
      <Alias done={() => open('connections')} />
      {error && <p role="alert">{error}</p>}
    </div>
  </div>
  if (home.personal?.onboarding) return <div className="den">
    <main className="new-member stack">
      <h1>Welcome to Subkey.</h1>
      <Welcome done={() => open('connections')} />
    </main>
  </div>
  const pendingCrew = home.personal?.met?.some(p => p.sender && (p.sender === home.me.id) === !!p.accepted)
  const invite = home.personal?.videoInvite
  const inviteRoom = invite && home.rooms.find(r => r.id === invite.room)
  return <AppContext.Provider value={{ ...app, close: () => open('') }}>
    <div className="den">
      <header className="den-bar row between">
        <a className="den-logo row" href="/party/" aria-label="Subkey home"><img src={keyMark} alt="" />subkey</a>
        {room && <nav className="row" aria-label="Lounge">
          {tabs.map(({ text, icon: Icon }, i) => <button key={text} aria-pressed={tab === i}
            onClick={() => setTab(i)}><Icon />{text}</button>)}
        </nav>}
        <div className="row">
          {mobile && <button className="icon" aria-label="Scan the room" title="Scan the room"
            disabled={voice} onClick={() => open('nearby')}><RadioTower /></button>}
          <button className="row seat" onClick={() => open('switch')} aria-label="Your lounges and profile">
            {home.personal?.seats && <small>Preview</small>}<Avatar person={home.me} /><ChevronDown />
          </button>
          {home.me.username && <SignOut />}
        </div>
      </header>
      <main className="den-page">
        {error && !view && <p role="alert" className="error">{error}</p>}
        {home.personal?.photos?.request && <button className="primary" onClick={() => open('connections')}>Review photo request</button>}
        {pendingCrew && <button className="primary" onClick={() => open('connections')}>Review Crew invitation</button>}
        {invite && inviteRoom && inviteRoom.id !== room?.id && !voice && <div className="row video-invite" role="status">
          <p>@{invite.username} invited you to a private video call.</p>
          <button className="primary" onClick={() => app.select(invite.room)}>Visit {inviteRoom.name}</button>
          <button className="secondary" onClick={() => app.run('decline-video', { id: invite.id })}>Decline</button>
        </div>}
        {offline ? <p role="status">Reconnecting…</p> : !room ? <Door open={open} mobile={mobile} /> : <>
          <section className="den-title row between">
            <div>
              <h1>{room.name}</h1>
              <div className="row">
                <button onClick={() => open('connections')}><LockKeyhole />Lounge Crew only</button>
                <button onClick={() => open('host')}><DoorOpen />About the host</button>
                {special && <a className="cove-link row" href="https://bloniencove.com/" target="_blank"
                  rel="noreferrer" title="Blonien Cove · separate family sign-in (opens in a new tab)">
                  <MapPin />Blonien Cove ↗
                </a>}
              </div>
            </div>
            <div className="row actions">
              {mobile && <button disabled={voice} className="den-button" onClick={() => mail()}><RadioTower />Sonic mail</button>}
              {mobile && <button disabled={voice} className="den-button" onClick={() => open('polo')}><Radar />Marco Polo</button>}
              <Voice blocked={pairing || !!home.personal?.offer || !!home.personal?.waiting} onActive={setCalling} />
            </div>
          </section>
          {tab === 0 && <div className="den-grid">
            <LoungeView open={open} auto={!view && !voice && !invite} visit={{
              fox: <Flex onShelf={foxOnShelf} onMove={setFoxOnShelf} />,
              time, winterPanel: arrival.winterPanel, choose: setTime,
              nextTime: () => setTime(t => views[(views.indexOf(t) + 1) % views.length]),
              lights, toggle: key => setLights(on => ({ ...on, [key]: !on[key] })),
            }} />
            <Chat open={open} mobile={mobile} />
          </div>}
          {tab === 1 && <div className="stack den-notes">
            <WriteBar drawing={false} open={open} />
            {room.notes.map(n => <Post key={n.id} note={n} expanded={false} />)}
          </div>}
          {tab === 2 && <div className="den-notes"><Plans open={id => { setPlan(id); open('plan') }} /></div>}
        </>}
      </main>
      {view === 'switch' && <Switcher open={open} />}
      {view === 'profile' && <MyProfile />}
      {view === 'echoes' && <Echoes />}
      <Suspense fallback={null}>
        {view === 'connections' && <Connections mobile={mobile} mail={mail} calling={!!voice} signIn={() => {
          open(home.personal?.seats ? 'switch' : '')
          setError('Invite heard. Sign in to check who invited you.')
        }} />}
        {view === 'nearby' && mobile && <Nearby meet={() => open('connections')} />}
        {pairing && <SonicMail game={view === 'polo'} initialPeer={view === 'sound' ? recipient : ''} />}
        {view === 'devices' && <DeviceCheck />}
      </Suspense>
      {room && <>
        {view === 'song' && mobile && <Song key={room.id} />}
        {view === 'plan' && <PlanDialog id={plan} />}
        {['write','draw','photo'].includes(view) && <Composer mode={view as 'write' | 'draw' | 'photo'} />}
        {view === 'here' && <Modal title="Here now">
          <p>Only people who choose to appear are listed. Your name disappears within 15 seconds of leaving.</p>
          <button className="secondary" disabled={app.busy} onClick={() => app.run('presence', { share: !room.announcing })}>
            {room.announcing ? 'Hide my presence' : 'Show me in this lounge'}</button>
          {room.members.map(p =>
            <div key={p.id} className="row"><Avatar person={p} />{p.name}{p.id === room.owner && ' · Host'}{room.voices?.includes(p.id) && ' · Audio'}</div>)}
        </Modal>}
        {view === 'place' && <SharePlace />}
        {view === 'host' && <OnAir key={room.profile?.social} />}
      </>}
    </div>
  </AppContext.Provider>
}
