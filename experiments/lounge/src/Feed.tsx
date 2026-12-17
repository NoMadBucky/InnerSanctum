import { useState } from 'react'
import { Bookmark, Ellipsis, Heart, Image, MapPin, MessageCircle, PenLine, Pin, PinOff, Send, Trash2 } from 'lucide-react'
import type { Note } from './api'
import { Avatar, Modal, useApp, when } from './ui'

export function WriteBar({ drawing, open }: { drawing: boolean; open: (mode: 'write' | 'photo' | 'draw') => void }) {
  const { home } = useApp()
  return <div className="panel row writebar">
    <Avatar person={home.me} />
    <button className="prompt" onClick={() => open(drawing ? 'draw' : 'write')}>
      {drawing ? 'Leave a handwritten note…' : 'What’s on your mind?'}
    </button>
    {!drawing && <button className="icon" title="Share a photo" aria-label="Share a photo" onClick={() => open('photo')}><Image /></button>}
    <button className="icon" title="Draw Marginalia" aria-label="Draw Marginalia" onClick={() => open('draw')}><PenLine /></button>
  </div>
}

export function Post({ note, expanded }: { note: Note; expanded?: boolean }) {
  const { home, room, run, busy } = useApp()
  const [thread, setThread] = useState(!!expanded)
  const [text, setText] = useState('')
  const [options, setOptions] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [zoom, setZoom] = useState(false)
  const liked = note.hearts.includes(home.me.id)
  const mine = note.author.id === home.me.id
  const host = room!.owner === home.me.id
  const act = (action: string) => run(action, { target: note.id })
  return <article className="panel post" id={`note-${note.id}`}>
    <header className="row">
      <Avatar person={note.author} />
      <div className="grow">
        <strong>{note.author.name}</strong>
        <div className="row meta"><time title={new Date(note.createdAt).toLocaleString()}>{when(note.createdAt)}</time>
          {note.pinned && <><span>·</span><Pin size={13} />Pinned</>}
          {note.drawing && <><span>·</span><PenLine size={13} />Marginalia</>}
        </div>
      </div>
      {(mine || host) && <div className="menu-wrap" onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) { setOptions(false); setDeleting(false) }
      }} onKeyDown={e => { if (e.key === 'Escape') setOptions(false) }}>
        <button className="icon" aria-label="Post options" aria-expanded={options}
          onClick={() => { setOptions(!options); setDeleting(false) }}><Ellipsis /></button>
        {options && <div className="menu panel">
          {host && <button onClick={() => { void act('pin'); setOptions(false) }}>
            {note.pinned ? <><PinOff />Unpin</> : <><Pin />Pin to lounge</>}</button>}
          {mine && <button className="remove" onClick={() => deleting ? act('delete') : setDeleting(true)}>
            <Trash2 />{deleting ? 'Confirm delete' : 'Delete post'}</button>}
        </div>}
      </div>}
    </header>
    {note.text && <p className="copy">{note.text}</p>}
    {note.image && <button className={'photo' + (note.drawing ? ' sketch' : '')} onClick={() => setZoom(true)}>
      <img src={note.image} alt={note.drawing ? 'Open handwritten note' : `Open ${note.author.name}’s photo`} />
    </button>}
    {note.place && <div className="row location"><MapPin size={16} />{note.place}</div>}
    <footer className="row">
      <button className="like" aria-label="Like" aria-pressed={liked} disabled={busy} onClick={() => act('heart')}>
        <Heart fill={liked ? 'currentColor' : 'none'} />{note.hearts.length || 'Like'}</button>
      <button aria-expanded={thread} onClick={() => setThread(!thread)}><MessageCircle />
        {note.replies.length ? `${note.replies.length} ${note.replies.length === 1 ? 'reply' : 'replies'}` : 'Reply'}</button>
      <button className="push" aria-label="Save post" title={note.saved ? 'Unsave' : 'Save'} aria-pressed={note.saved}
        disabled={busy} onClick={() => act('save')}><Bookmark fill={note.saved ? 'currentColor' : 'none'} /></button>
    </footer>
    {thread && <div className="thread stack">
      {note.replies.map(item => <div className="row" key={item.id}>
        <Avatar person={item.author} />
        <div><strong>{item.author.name}</strong> <small>{when(item.createdAt)}</small><p className="copy">{item.text}</p></div>
      </div>)}
      <form className="row" onSubmit={async e => {
        e.preventDefault()
        if (await run('reply', { target: note.id, text })) setText('')
      }}>
        <Avatar person={home.me} />
        <input type="text" placeholder="Write a reply…" aria-label="Write a reply" value={text} maxLength={1000} onChange={e => setText(e.target.value)} />
        <button className="icon" disabled={!text.trim() || busy} aria-label="Send reply"><Send /></button>
      </form>
    </div>}
    {zoom && <Modal title={note.author.name} wide onClose={() => setZoom(false)}><img className="full-image" src={note.image} alt={note.text || 'Full size'} /></Modal>}
  </article>
}
