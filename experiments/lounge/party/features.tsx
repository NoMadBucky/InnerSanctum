import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUp, BookOpen, CalendarDays, Check, Heart, MessageCircle, X } from 'lucide-react'
import { StockLounge } from '../src/StockLounge'
import './features.css'

const host = { id: 'sample', name: 'June', avatar: null, social: '' }
const tabs = [
  { label: 'Room chat', icon: MessageCircle },
  { label: 'Guestbook', icon: BookOpen },
  { label: 'Plans', icon: CalendarDays },
]

function Conversation({ book = false }) {
  const [text, setText] = useState('')
  const [entries, setEntries] = useState(book ? [
    ['June', 'One record you’d rescue from a flood. What’s your pick?'],
  ] : [
    ['June', 'I found a turntable for Saturday’s record swap!'],
    ['Kit', 'Perfect. I’ll bring the speakers.'],
  ])
  const [liked, setLiked] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { log.current!.scrollTop = log.current!.scrollHeight }, [entries])
  return <>
    <div className="entries" role="log" aria-label={book ? 'Guestbook notes' : 'Sample chat'} ref={log}>
      {book && <small>Leave notes, photos or sketches. Reply, save a favorite or pin a post as host.</small>}
      {entries.map(([name, message], i) => <div key={i} className="row entry">
        <span className="initials" aria-hidden="true">{name[0]}</span>
        <div><strong>{name}</strong><p>{message}</p>
          {book && !i && <button className="like" aria-pressed={liked} onClick={() => setLiked(!liked)}>
            <Heart fill={liked ? 'currentColor' : 'none'} />{liked ? 'Liked' : 'Like'}</button>}
        </div>
      </div>)}
    </div>
    <form className="row" onSubmit={e => {
      e.preventDefault()
      if (!text.trim()) return
      setEntries([...entries, ['You', text.trim()]])
      setText('')
    }}>
      <input className="grow" aria-label={book ? 'Guestbook note' : 'Chat message'} autoComplete="off"
        placeholder={book ? 'Leave a note…' : 'Try a message…'} value={text} maxLength={500} onChange={e => setText(e.target.value)} />
      <button className="disc" disabled={!text.trim()} aria-label={book ? 'Add note' : 'Send message'}><ArrowUp /></button>
    </form>
  </>
}

function Preview() {
  const [tab, setTab] = useState(0)
  const [going, setGoing] = useState(false)
  const about = useRef<HTMLDialogElement>(null)
  return <>
    <StockLounge localOnly host={host} about={() => about.current!.showModal()} />
    <div className="board">
      <div className="tabs row" role="group" aria-label="Explore the lounge">
        {tabs.map(({ label, icon: Icon }, i) => <button key={label} aria-pressed={i === tab} onClick={() => setTab(i)}>
          <Icon />{label}</button>)}
      </div>
      <section hidden={tab !== 0}><Conversation /></section>
      <section hidden={tab !== 1}><Conversation book /></section>
      <section hidden={tab !== 2} className="plans">
        <small>Make plans with your crew and see who’s coming.</small>
        <h2>Saturday record swap</h2>
        <p>7:30 pm · Bring an album you’d trade for something you’ve never heard.</p>
        <p role="status">Going: June, Kit{going && ', You'}</p>
        <button className="den-button" aria-pressed={going} onClick={() => setGoing(!going)}>
          {going ? <><Check />Going · Change RSVP</> : 'I’m going'}</button>
      </section>
    </div>
    <dialog ref={about} aria-labelledby="host-title">
      <button className="icon" aria-label="Close" onClick={() => about.current!.close()}><X /></button>
      <small>Sample host</small>
      <h2 id="host-title">June’s posts & music</h2>
      <blockquote>Found a box of old disco singles with handwritten notes on the sleeves. Playing the whole stack tonight.</blockquote>
      <p>Hosts can share a social profile, recent Bluesky posts and a Spotify playlist, album or track. Guests choose whether to load them.</p>
    </dialog>
  </>
}

createRoot(document.getElementById('tour')!).render(<Preview />)
