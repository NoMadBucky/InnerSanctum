import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AtSign, Bell, Bookmark, ChevronRight, Ellipsis, KeyRound, LockKeyhole, Menu, MessagesSquare,
  PenLine, Pin, Plus, RefreshCw, Search, Settings2, UserPlus, Users, X } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces/full.css'
import './style.css'
import { recent, unread, useHome, type Room } from './api'
import { AppContext, Avatar, Badge, Modal, useApp, when, Wordmark } from './ui'
import { Invite, Join, Members, Profile, RoomForm } from './LoungeDialogs'
import { Composer } from './Composer'
import { Post, WriteBar } from './Feed'
import { Plans, PlanDialog } from './Plans'
import { Radio } from './Radio'

const Den = lazy(() => import('./Den'))

type View = 'create' | 'edit' | 'members' | 'invite' | 'join' | 'profile' | 'write' |
  'photo' | 'draw' | 'plan' | 'activity' | 'saved' | 'sidebar' | 'options' | ''
const tabs = [
  { name: 'Lounge feed', icon: MessagesSquare },
  { name: 'Marginalia', icon: PenLine },
  { name: 'Pinned', icon: Pin },
]
function invitation() {
  if (['#signed-in', '#sign-in-failed'].includes(location.hash)) {
    return sessionStorage.getItem('pending-invite') || ''
  }
  return new URLSearchParams(location.hash.slice(1)).get('invite') || ''
}

function PersonalList({ saved, visit }: { saved: boolean; visit: (room: Room, id: string) => void }) {
  const { home } = useApp()
  const entries = home.rooms.flatMap(room => (saved ? room.notes.filter(n => n.saved) : recent(room))
    .map(item => ({ room, item }))).sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt))
  return <Modal title={saved ? 'Saved posts' : 'Activity'}>
    {entries.length === 0 && <p className="hint">{saved ? 'Bookmark a post to find it here.' : 'New notes and plans will appear here.'}</p>}
    <div className="personal-list">{entries.map(({ room, item }) =>
      <button key={item.id} className="row" onClick={() => visit(room, item.id)}>
        <Avatar person={item.author} />
        <span className="grow">
          <strong>{item.author.name} · {room.name}</strong>
          <span>{item.text || 'Shared an image'}</span>
          <small>{when(item.createdAt)}</small>
        </span><ChevronRight />
      </button>)}</div>
  </Modal>
}

function Sidebar({ open, go }: { open: (view: View) => void; go: (room: Room) => void }) {
  const { home, room, close } = useApp()
  const count = home.rooms.reduce((sum, r) => sum + unread(r, home.me.id), 0)
  return <div className="sidebar">
    <div className="row between"><Wordmark />
      <button className="mobile icon" aria-label="Close navigation" onClick={close}><X /></button>
    </div>
    <nav aria-label="Personal">
      <button onClick={() => open('activity')}><Bell />Activity{count > 0 && <b className="count">{count}</b>}</button>
      <button onClick={() => open('saved')}><Bookmark />Saved</button>
    </nav>
    <div className="side-title row between">Your lounges
      <button className="icon" title="New lounge" aria-label="New lounge" onClick={() => open('create')}><Plus /></button>
    </div>
    <nav aria-label="Your lounges">
      {home.rooms.map(r => <button key={r.id} className="room-link" aria-current={room === r ? 'page' : undefined}
        onClick={() => go(r)}>
        <Badge icon={r.icon} /><span>{r.name}</span>
        {r.spaceUri && <AtSign className="space-mark" aria-label="AT Protocol Space" />}
        {unread(r, home.me.id) > 0 && <i className="dot" />}
      </button>)}
      <button className="join" onClick={() => open('join')}><KeyRound />Join a lounge</button>
    </nav>
    <div className="side-base">
      <img className="cat" src="/cat.svg" alt="" />
      <button className="profile row" onClick={() => open('profile')}>
        <Avatar person={home.me} /><strong>{home.me.name}</strong><ChevronRight className="push" />
      </button>
    </div>
  </div>
}

function Cover({ room, open }: { room: Room; open: (view: View) => void }) {
  const { home } = useApp()
  const members = room.members
  return <header className={'cover theme-' + room.icon}>
    <img className="scene" src="/room.svg" alt="" />
    <div className="heading">
        <span className="row privacy"><LockKeyhole size={15} />{room.spaceUri ? 'AT Protocol Space' : 'Private lounge'}</span>
      <h1 className={room.name.length > 14 ? 'long' : ''}>{room.name}</h1>
      <div className="row community">
        <button className="members row" onClick={() => open('members')}>
          <span className="avatars">{[...members.slice(1), members[0]].slice(0, 4).map(p => <Avatar key={p.id} person={p} />)}</span>
          {members.length} {members.length === 1 ? 'member' : 'members'}
        </button>
        {room.owner === home.me.id && <button className="primary invite" onClick={() => open('invite')}><UserPlus />Invite</button>}
      </div>
    </div>
    <button className="icon corner" aria-label="Lounge options" onClick={() => open('options')}><Ellipsis /></button>
  </header>
}

function App() {
  const [token, setToken] = useState(invitation)
  const api = useHome(!!token)
  const { home, room, error, setError, offline } = api
  const [view, setView] = useState<View>(token ? 'join' : '')
  const [tab, setTab] = useState(0)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [plan, setPlan] = useState('')
  const [focus, setFocus] = useState('')
  const [audience, setAudience] = useState('')
  const current = room?.id ?? ''

  useEffect(() => {
    function hashChanged() {
      if (location.pathname === '/lounge' && /^#(meet|profile|connections|echoes|nearby)$/.test(location.hash)) {
        sessionStorage.setItem('open-den-view', location.hash.slice(1))
      }
      const code = invitation()
      sessionStorage.removeItem('pending-invite')
      if (code) {
        setToken(code)
        setView('join')
      }
      if (location.hash === '#sign-in-failed') {
        setError('Sign-in failed. Check the handle and whether the profile is already linked.')
        if (!code) setView('profile')
      }
      if (location.hash === '#spaces-failed') {
        setError('Spaces couldn’t connect. Use your linked account and approve the requested Space permissions.')
        setView('profile')
      }
      if (location.hash) history.replaceState(null, '', location.pathname)
    }
    hashChanged()
    window.addEventListener('hashchange', hashChanged)
    return () => window.removeEventListener('hashchange', hashChanged)
  }, [setError])

  useEffect(() => {
    document.title = home?.personal ? `${room?.name ?? 'Private lounge'} · Subkey` :
      room ? `${room.name} · lounge.fyi` : 'lounge.fyi'
  }, [room?.name, !!home?.personal])
  function open(next: View) {
    setError('')
    setView(next)
    setAudience(current)
    if (next !== 'join') setToken('')
  }
  function close() {
    if (view === 'join' || view === 'create') reset()
    open('')
  }
  function reset() {
    setQuery('')
    setSearching(false)
    setTab(0)
    setFocus('')
  }
  function go(next: Room, item = '') {
    close()
    reset()
    api.select(next.id)
    if (next.plans.some(p => p.id === item)) {
      setPlan(item)
      setAudience(next.id)
      setView('plan')
    } else if (item) {
      const post = next.notes.find(n => n.id === item || n.replies.some(reply => reply.id === item))
      if (post) {
        setFocus(post.id)
        requestAnimationFrame(() => document.getElementById('note-' + post.id)?.scrollIntoView({ block: 'center' }))
      }
    }
  }
  if (!home) return <div className="welcome stack"><Wordmark />
    {error && <><p role="alert">{error}</p><button className="primary" onClick={() => location.reload()}>Retry</button></>}
  </div>
  if (home.personal) return <AppContext.Provider value={{ ...api, home, close }}>
    <Suspense fallback={null}><Den key={`${home.me.id}:${current}`} offline={offline} /></Suspense>
  </AppContext.Provider>

  const match = query.toLocaleLowerCase().trim()
  const posts = room?.notes.filter(note =>
    (tab === 0 || (tab === 1 ? note.drawing : note.pinned)) &&
    [note.text, note.place, note.author.name, ...note.replies.map(r => r.text)].join(' ').toLocaleLowerCase().includes(match))
  const side = <Sidebar open={open} go={go} />
  return <AppContext.Provider value={{ ...api, home, close }}>
    <aside className="desktop-side">{side}</aside>
    <div className="mobile topbar row between">
      <button className="icon" onClick={() => open('sidebar')} aria-label="Open navigation"><Menu /></button>
      <Wordmark /><button aria-label="Your profile" onClick={() => open('profile')}><Avatar person={home.me} /></button>
    </div>
    <main>
      {offline && <p className="error" role="status">Reconnecting… Updates are paused.</p>}
      {!!home.spaces?.unavailable && <p className="error" role="status">
        A Space couldn’t be verified. It’s hidden until access is restored. <button onClick={() => location.reload()}>Retry</button>
      </p>}
      {error && !view && <p className="error" role="alert">{error}</p>}
      {room ? <>
        <Cover room={room} open={open} />
        <div className="tabs row">
          {tabs.map(({ name, icon: Icon }, i) =>
            <button key={name} aria-pressed={tab === i} onClick={() => { reset(); setTab(i) }}><Icon />{name}</button>)}
          <button className="push icon" aria-label="Search lounge" title="Search lounge"
            onClick={() => { setSearching(!searching); setQuery('') }}>{searching ? <X /> : <Search />}</button>
        </div>
        {searching && <input className="search" autoFocus type="search" placeholder="Search posts, replies and people…" value={query}
          aria-label="Search posts" onChange={e => setQuery(e.target.value)} />}
        <div className="columns">
          <section className="stream stack" aria-label={tabs[tab].name}>
            {!searching && tab !== 2 && <WriteBar drawing={tab === 1} open={open} />}
            {posts?.map(n => <Post key={`${n.id}:${focus === n.id}`} note={n} expanded={focus === n.id} />)}
            {!posts?.length && <div className="panel empty">
              <h2>{match ? 'No matches' : ['Start the conversation', 'Leave a little handwriting', 'No pinned posts yet'][tab]}</h2>
              <p>{match ? 'Try a different search.' : [
                room.members.length === 1 ? 'Invite a friend and leave a note for their first visit.' :
                  'Leave a note for the next person who drops by.',
                'Draw a note, add a place hint and share it with your lounge.',
                'The host can pin a post from its options menu.',
              ][tab]}</p>
            </div>}
          </section>
          <aside className="widgets stack">
            <Plans open={id => { setPlan(id); open('plan') }} />
            <Radio />
          </aside>
        </div>
      </> : <section className="welcome stack">
        <h1>Make yourself at home.</h1>
        <button className="primary" onClick={() => open('create')}>Create a lounge</button>
        <button className="secondary" onClick={() => open('join')}>Join a lounge</button>
      </section>}
    </main>
    {view === 'sidebar' && <Modal title="Navigation">{side}</Modal>}
    {view === 'join' && <Join token={token} />}
    {view === 'profile' && <Profile />}
    {view === 'create' && <RoomForm edit={false} />}
    {(view === 'activity' || view === 'saved') && <PersonalList saved={view === 'saved'} visit={go} />}
    {audience === current && room && <>
      {view === 'invite' && <Invite />}
      {view === 'members' && <Members />}
      {view === 'edit' && <RoomForm edit />}
      {view === 'plan' && <PlanDialog id={plan} />}
      {(view === 'draw' || view === 'write' || view === 'photo') && <Composer mode={view} />}
      {view === 'options' && <Modal title={room.name}>
        {room.spaceUri && <>
          <p className="hint">AT Protocol Space<code className="did">{room.spaceUri}</code></p>
          <button className="secondary" onClick={() => location.reload()}><RefreshCw />Refresh Space</button>
        </>}
        {room.owner === home.me.id && <button className="secondary" onClick={() => open('edit')}><Settings2 />Lounge settings</button>}
        <button className="secondary" onClick={() => open('members')}><Users />Members</button>
        <button className="secondary" onClick={() => open('create')}><Plus />New lounge</button>
      </Modal>}
    </>}
  </AppContext.Provider>
}

createRoot(document.getElementById('root')!).render(<App />)
