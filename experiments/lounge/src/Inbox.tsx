import { useEffect, useRef, useState } from 'react'
import type { Mailbox } from './api'
import { deleteLocal, inbox, openLocal, pickUp, type Letter, type NoteKeys } from './noteKeys'
import { useApp } from './ui'

export function Player({ clip, delivered = false }: { clip: Blob; delivered?: boolean }) {
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)
  const plain = clip.type === 'text/plain'
  useEffect(() => {
    const src = URL.createObjectURL(clip)
    setUrl(src)
    if (plain) void clip.text().then(setText)
    return () => URL.revokeObjectURL(src)
  }, [clip, plain])
  if (!url) return null
  const props = { src: url, controls: true, onError: () => setFailed(true) }
  const extension = plain ? 'txt' : clip.type === 'audio/mp4' ? 'm4a' : clip.type.split('/')[1]
  return <>
    {plain ? <p className="copy">{text}</p> :
      failed ? <p role="alert">This browser can’t play that recording format.</p> :
      clip.type.startsWith('video/') ? <video playsInline {...props} /> : <audio {...props} />}
    {delivered && <a href={url} download={`sonic-mail.${extension}`}>Download an unencrypted copy</a>}
  </>
}

type Note = Mailbox['notes'][number]
type Props = { box?: Mailbox; from?: string; keys?: NoteKeys | null }

// The account-wide view includes local messages even after losing a contact.
// A conversation shows waiting mail and the local inbox for just that peer.
export function Inbox({ box, from, keys }: Props) {
  const { home, run, busy, setError } = useApp()
  const me = home.me.id
  const [letters, setLetters] = useState<Letter[]>()
  const [opened, setOpened] = useState<{ letter: Letter; clip: Blob }>()
  const [deleting, setDeleting] = useState<Letter>()
  const [loading, setLoading] = useState(false)
  const [limit, setLimit] = useState(5)
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    let current = true
    void inbox(me).then(all => {
      if (current) setLetters(all.sort((a, b) => b.pickedUp - a.pickedUp))
    }, () => { if (current) setError('Allow site storage to pick up and keep Sonic mail in this browser.') })
    return () => { current = false; request.current?.abort() }
  }, [me, setError])

  // A lost acknowledgement leaves the envelope in both lists. Retry on
  // reopening without fetching or saving it twice. Never send local metadata.
  const pending = letters?.find(letter => home.personal?.sonic?.some(b =>
    b.peer === letter.peer && b.channel === letter.channel && b.notes.some(n =>
      n.sender === b.peer && n.id === letter.id && n.expires === letter.expires)))
  const [attempted, setAttempted] = useState<Letter>()
  useEffect(() => {
    if (!pending || busy || pending === attempted) return
    setAttempted(pending)
    const { peer, channel, id, expires } = pending
    void run('collect-note', { peer, channel, id, expires })
  }, [pending, attempted, busy, run])

  async function collect(note: Note) {
    if (!keys || !box || !letters || loading) return
    setLoading(true)
    setError('')
    const { signal } = request.current = new AbortController()
    try {
      const res = await fetch(`/api/sonic-mail/${note.id}`, { signal, cache: 'no-store' })
      if (!res.ok) throw new Error()
      const packet = await res.arrayBuffer()
      if (signal.aborted) return
      const delivery = await pickUp(me, box.peer, from!, keys, note, packet)
      setLetters([delivery.letter, ...letters])
      setOpened(delivery)
    } catch {
      if (!signal.aborted) setError('Couldn’t verify or save this message. Check device storage and try again. Pickup wasn’t confirmed.')
    } finally { setLoading(false) }
  }
  async function open(letter: Letter) {
    setLoading(true)
    setError('')
    try { setOpened({ letter, clip: await openLocal(me, letter) }) }
    catch { setError('Couldn’t open this device’s copy.') }
    finally { setLoading(false) }
  }
  async function remove(letter: Letter) {
    setLoading(true)
    try {
      await deleteLocal(me, letter)
      setLetters(all => all?.filter(item => item !== letter))
      if (opened?.letter === letter) setOpened(undefined)
      setDeleting(undefined)
    } catch { setError('Couldn’t delete this device’s copy.') }
    finally { setLoading(false) }
  }

  const saved = letters?.filter(l => !box || l.peer === box.peer) ?? []
  const waiting = box?.notes.filter(n => n.sender === me || !saved.some(l =>
    l.channel === box.channel && l.id === n.id && l.expires === n.expires)) ?? []
  const disabled = busy || loading
  return <>
    {pending && pending === attempted && !busy && <>
      <small role="status">Saved here. The server hasn’t confirmed removal yet.</small>
      <button className="secondary" onClick={() => setAttempted(undefined)}>Retry pickup confirmation</button>
    </>}
    {waiting.some(n => n.sender !== me) &&
      <small>Pickup saves an encrypted copy in this browser and removes the server copy. Clearing site data loses your mail.</small>}
    {box && waiting.map(note => <div className="stack encounter" key={note.id}>
      <small>{note.sender === me ? 'Sent · Waiting for pickup' : 'Incoming'} · Expires {new Date(note.expires).toLocaleString()}</small>
      {note.sender !== me && keys && <button className="primary" disabled={disabled || !letters}
        onClick={() => collect(note)}>Pick up message</button>}
      <button className="listen" disabled={disabled} onClick={() => run('delete-note', { peer: box.peer, channel: box.channel, id: note.id })}>
        {note.sender === me ? 'Withdraw message' : 'Discard without saving'}</button>
    </div>)}
    {!!saved.length && <>
      <strong>On this device · {saved.length}</strong>
      <small>Encrypted in this browser. Clearing site data removes these copies.</small>
      {saved.slice(0, limit).map(letter => <div className="stack encounter" key={`${letter.channel}:${letter.id}:${letter.expires}`}>
        <small>{letter.kind} from @{letter.from} · {new Date(letter.pickedUp).toLocaleString()}</small>
        {opened?.letter === letter ? <Player clip={opened.clip} delivered /> :
          <button className="secondary" disabled={loading} onClick={() => open(letter)}>Open saved message</button>}
        {deleting === letter ? <div className="row">
          <button className="danger" disabled={disabled} onClick={() => remove(letter)}>Delete permanently</button>
          <button className="secondary" disabled={loading} onClick={() => setDeleting(undefined)}>Cancel</button>
        </div> : <button className="listen" disabled={disabled || pending === letter}
          onClick={() => setDeleting(letter)}>Delete from this browser</button>}
      </div>)}
      {saved.length > limit && <button className="secondary" onClick={() => setLimit(limit + 10)}>Show older mail</button>}
    </>}
  </>
}
