import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUp, BookOpen, CalendarDays, ChevronDown, DoorOpen, Hand,
  LockKeyhole, MapPin, Maximize2, MessageCircle, MoonStar, Music2, RadioTower, Radar,
  Sofa, Sun, Sunrise, Sunset, Users, X } from 'lucide-react'
import { AppContext, Avatar, Modal, useApp, when } from './ui'
import { request } from './api'
import { Composer } from './Composer'
import { Post, WriteBar } from './Feed'
import { Plans, PlanDialog } from './Plans'
import { Deck, StockLounge } from './StockLounge'
import { Television } from './Television'
import { Flex } from './Flex'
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

// Bulb centers in both native 480 × 288 scenes. Keep the strand one large
// touch / keyboard target and start the sparkle at the point of contact.
const bulbs = [
  [0,24], [16,32], [31,44], [46,47], [61,49], [76,46], [91,41], [107,37], [123,41], [139,38],
  [155,35], [171,29], [188,22], [204,16], [222,22], [239,30], [256,36], [274,37], [291,35], [308,35],
  [326,30], [343,26], [360,28], [376,40], [392,47], [409,47], [425,48], [441,40], [457,31], [474,17],
]

function Garland() {
  return <button className="garland" title="Twinkle the Christmas lights" aria-label="Twinkle the Christmas lights"
    onClick={event => {
      const bar = event.currentTarget
      const { left, width } = bar.getBoundingClientRect()
      const tap = event.detail ? (event.clientX - left) * 480 / width : 240
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      bar.querySelectorAll('path').forEach((star, i) => {
        star.getAnimations().forEach(animation => animation.cancel())
        const distance = Math.abs(bulbs[i][0] - tap)
        if (still && distance > 24) return
        star.animate(still ? { opacity: [.85, .85] } : {
          opacity: [0, 1, .9, 0], transform: ['scale(.35)', 'scale(1.2)', 'scale(.9)', 'scale(.2)'],
        }, { duration: still ? 700 : 450, delay: still ? 0 : distance * 2.4, easing: 'ease-out' })
      })
    }}>
    <svg viewBox="0 0 480 53" preserveAspectRatio="none" aria-hidden="true">
      {bulbs.map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M-1-10h2v7h2v2h5v2H3v2H1v7h-2V3h-2V1h-5v-2h5v-2h2zM5-6h2v2H5zm-12 10h2v2h-2z" />
      </g>)}
    </svg>
  </button>
}

const skies = [
  { name: 'Sunset', icon: Sunset, view: 'Rose-colored evening light on the wooded point across Blonien Cove.' },
  { name: 'Moonlight', icon: MoonStar, view: 'The crescent moon and northern lights reflect in Lake Laura.' },
  { name: 'Sunrise', icon: Sunrise, view: 'The sun rises over the far shore of Lake Laura.' },
  { name: 'Daylight', icon: Sun, view: 'A leaning tree frames the view past the red boathouse, green boat lift and pier to the wooded point.' },
]
type CabinVisit = { fox: ReactNode; time: number; nextTime: () => void }

function LakeScreen({ time, lit }: { time: number; lit: boolean }) {
  // The four views share one animated strip. Move the live image behind
  // the mullions and change panels only when the whole screen is stowed.
  const [panel, setPanel] = useState(time)
  const [motion, setMotion] = useState<'' | 'retract' | 'lower'>('')
  useEffect(() => {
    if (!motion && panel === time) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    function settle() { setPanel(time); setMotion('') }
    if (reduced.matches) return settle()
    if (!motion) setMotion('retract')
    reduced.addEventListener('change', settle)
    return () => reduced.removeEventListener('change', settle)
  }, [time, panel, motion])

  return <div className={'lake-recess' + (lit ? ' lit' : '')} aria-hidden="true">
    <div className={'lake-screen' + (motion ? ` ${motion}` : '')} onAnimationEnd={() => {
      if (motion === 'retract') {
        setPanel(time)
        setMotion('lower')
      } else setMotion('')
    }}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet="/api/den/windows-still.webp" />
        <img src="/api/den/windows.webp" style={{ left: `${-panel * 100}%` }} alt="" />
      </picture>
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
}

function Musky({ lines }: { lines: string[] }) {
  const [line, setLine] = useState(-1)
  const talking = line >= 0
  const label = talking ? 'Dismiss the musky’s story' : 'Ask the musky replica about fishing'
  // Switch captions at the pauses in the eight-second routine. The same
  // beats work with a still fish, and a second tap dismisses the bubble.
  useEffect(() => {
    if (!talking) return
    const timers = [
      setTimeout(() => setLine(1), 3300),
      setTimeout(() => setLine(2), 5500),
      setTimeout(() => setLine(-1), 8000),
    ]
    return () => timers.forEach(clearTimeout)
  }, [talking])
  return <>
    <button className="musky" aria-label={label} aria-expanded={talking} title={label}
      onClick={() => setLine(talking ? -1 : 0)}>
      <span className="art-strip"><img src="/api/den/musky.webp" alt="" /></span>
    </button>
    <div className="musky-line" role="status">{lines[line]}</div>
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
  const change = `Time of day: ${skies[visit.time].name}. Switch to ${skies[(visit.time + 1) % skies.length].name}`
  const label = full ? 'Exit full view' : 'Full view'
  const controls = <div className="scene-actions">
    {cabin && <button className="icon" title={change} aria-label={change} onClick={visit.nextTime}><Sky /></button>}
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
      onClick={() => remember(!remembering)} />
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
  const [lit, setLit] = useState(true)
  const [choosing, setChoosing] = useState(false)
  const sky = skies[visit.time]
  const musicAction = 'Choose music on the hi-fi'
  const badgerAction = dancing ? 'Let the badger sleep' : 'Wake the badger for a dance'
  return <div className="cabin">
    <div className="vista">
      <LakeScreen time={visit.time} lit={lit} />
      <picture className="interior">
        <source media="(prefers-reduced-motion: reduce)" srcSet="/api/den/cabin.webp" />
        <img src="/api/den/cabin-motion.webp" alt={`A pine-paneled cabin with a wide bay of windows overlooking Blonien Cove. A badger sleeps on the sofa. Mojo, a black-and-white plush, rests his chin on the back of his little green loveseat, one white paw hanging down. ${sky.view}`} />
      </picture>
      <img className="lamp-off" hidden={lit} src="/api/den/lamp-off.webp" alt="" />
      <button className="lake-window" title="Change the time of day" aria-label={`Change the lake view: ${sky.name}`}
        onClick={visit.nextTime} />
      <button className="floor-lamp" aria-label="Standing lamp" aria-pressed={lit}
        title={lit ? 'Turn off the standing lamp' : 'Turn on the standing lamp'} onClick={() => setLit(!lit)} />
      {room!.prints?.map(print => <a key={print.spot} className={`wall-print ${print.spot}`}
        href={print.href} target="_blank" rel="noreferrer" title={`${print.title} ↗`}
        aria-label={`${print.title} (opens in a new tab)`}>
        <span className="art-strip"><img src={print.image} alt={print.alt} /></span>
      </a>)}
      <Garland />
      {room!.musky && <Musky lines={room!.musky} />}
      <button className="hi-fi" aria-label={musicAction} title={musicAction} aria-haspopup="dialog"
        onClick={() => setChoosing(true)} />
      {room!.magazine && <a className="magazine" href={room!.magazine} target="_blank" rel="noreferrer"
        title="Read Barry’s Bluesky posts ↗" aria-label="Blue magazine: read Barry’s public Bluesky posts in a new tab" />}
      {room!.television && <Television href={room!.television} movies={room!.movies} />}
      <Mojo />
      {visit.fox}
      <button className="badger" aria-label={badgerAction} title={badgerAction}
        onClick={() => setDancing(!dancing)}>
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
  const [time, setTime] = useState(0)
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
              time, nextTime: () => setTime(t => (t + 1) % skies.length),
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
