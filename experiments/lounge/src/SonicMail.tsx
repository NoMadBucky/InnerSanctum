import { useEffect, useState } from 'react'
import { AudioLines } from 'lucide-react'
import { newKey, limit, type Pair } from './soundKeys'
import { listen, transmit } from './sound'
import { useSound } from './useSound'
import { Code, ScanCode } from './Codes'
import { MarcoPolo } from './MarcoPolo'
import { Modal, useApp } from './ui'
import { request } from './api'
import { Recordings } from './Recordings'
import { Inbox } from './Inbox'
import { deviceKeys } from './noteKeys'

async function fingerprint(code: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}

function Mail({ mail, check }: { mail: Pair['mail']; check: () => Promise<boolean> }) {
  const { start, stop, active } = useSound()
  const [text, setText] = useState('')
  const [inbox, setInbox] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [high, setHigh] = useState(false)
  const bytes = new TextEncoder().encode(text).length
  return <>
    <p>Tap Listen on one phone, then Send on the other. The chirp carries the encrypted text.</p>
    <textarea aria-label="Sound message" value={text} placeholder="A short message…" onChange={e => setText(e.target.value)} />
    <small>{bytes} / {limit} bytes · Only the two phones have the message keys. Closing this window ends the exchange.</small>
    <label className="row"><input type="checkbox" checked={high} disabled={active}
      onChange={e => setHigh(e.target.checked)} />Send in the high band (15–19.5 kHz, may be audible)</label>
    <div className="row">
      <button className="secondary" disabled={active} onClick={() => start(async (audio, signal) => {
        if (!await check()) return stop()
        if (signal.aborted) return
        setStatus('Listening for 30 seconds…')
        signal.addEventListener('abort', () => setStatus(''))
        await listen(audio, signal, packet => {
          mail.open(packet).then(value => {
            if (signal.aborted) return
            setInbox(old => [value, ...old])
            stop()
          }, () => { if (!signal.aborted) setStatus('Ignored an unverified or repeated message.') })
        })
      })}><AudioLines />Listen</button>
      <button className="primary" disabled={active || !text.trim() || bytes > limit} onClick={() => start(async (audio, signal) => {
        if (!await check()) return stop()
        if (signal.aborted) return
        setStatus('Sending…')
        await transmit(audio, signal, await mail.seal(text), high)
        if (!signal.aborted) { setStatus('Played. Check the other screen.'); stop() }
      })}>Send by sound</button>
    </div>
    {active && <button className="danger" onClick={() => { stop(); setStatus('') }}>Stop</button>}
    <p role="status">{status}</p>
    {inbox.map((line, i) => <p key={i}>Received: {line}</p>)}
  </>
}

export function SonicMail({ game, initialPeer }: { game: boolean; initialPeer: string }) {
  const { home, setError } = useApp()
  const [recipient, setRecipient] = useState(initialPeer)
  const people = [...home.personal?.met ?? [], ...home.personal?.contacts ?? []]
  const person = people.find(p => p.id === recipient)
  const box = home.personal?.sonic?.find(p => p.peer === recipient)
  const [text, setText] = useState(false)
  const [saved, setSaved] = useState(false)
  const recording = !game && !!box && !text
  const [key, setKey] = useState<Awaited<ReturnType<typeof newKey>>>()
  const [mine, setMine] = useState('')
  const [peer, setPeer] = useState('')
  const [link, setLink] = useState<Pair>()
  const [matched, setMatched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ended, setEnded] = useState(false)
  const registered = home.personal?.mail
  const ready = registered?.fingerprint === mine && registered.ready

  useEffect(() => {
    if (!game && (!person || recording)) return
    let closed = false
    let id = ''
    async function prepare() {
      const fresh = await newKey()
      if (!game) {
        const hash = await fingerprint(fresh.share)
        if (closed) return
        await request('sonic-mail', { action: 'open', peer: recipient, fingerprint: hash })
        id = hash
        if (closed) return close()
        setMine(id)
      }
      if (!closed) setKey(fresh)
    }
    function close() {
      closed = true
      if (id) void fetch('/api/sonic-mail', {
        method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', fingerprint: id }),
      }).catch(() => {})
      id = ''
    }
    window.addEventListener('pagehide', close)
    void prepare().catch(() => { if (!closed) setError('Couldn’t pair. Check your connection and reopen this window.') })
    return () => { window.removeEventListener('pagehide', close); close() }
  }, [setError, game, recipient, recording, person?.id])

  async function pair(code: string) {
    setError('')
    try {
      setBusy(true)
      const share = code.trim()
      setLink(await key!.pair(share))
      setPeer(share)
    }
    catch { setError('Use the public code from the other phone.') }
    finally { setBusy(false) }
  }
  async function confirm() {
    setBusy(true)
    try {
      if (!game) await request('sonic-mail', { action: 'match', peer: recipient, fingerprint: mine, other: await fingerprint(peer) })
      setMatched(true)
    } catch { setError('That key doesn’t match this contact’s session. Close and scan each other’s phones again.') }
    finally { setBusy(false) }
  }
  async function check() {
    try {
      await request('sonic-mail', { action: 'check', peer: recipient, fingerprint: mine })
      return true
    } catch { setEnded(true); return false }
  }
  async function enable() {
    setBusy(true)
    try {
      const keys = await link!.recordings()
      await deviceKeys(home.me.id, recipient, keys.channel, keys)
      await request('sonic-mail', { action: 'enable', peer: recipient, fingerprint: mine, channel: keys.channel })
      setSaved(true)
    } catch { setError('Couldn’t pair for Sonic mail. Check browser storage and pair again.') }
    finally { setBusy(false) }
  }
  if (!game && !recipient) return <Modal title="Sonic mail">
    <p>Choose an Earshot or Crew member to send encrypted voice, video or text.</p>
    {people.map(p => {
      const count = home.personal?.sonic?.find(b => b.peer === p.id)?.notes.filter(n => n.sender === p.id).length
      return <button className="secondary" key={p.id} onClick={() => setRecipient(p.id)}>
        {p.name} · @{p.username}{count ? ` · ${count} waiting` : ''}</button>
    })}
    {!people.length && <small>Confirm a meeting to exchange new mail.</small>}
    <Inbox key={home.me.id} />
  </Modal>
  if (!game && (!person || ended)) return <Modal title="Sonic mail"><p>This pairing has ended.</p></Modal>
  return <Modal title={game ? 'Marco Polo' : 'Sonic mail'}>
    {person && <strong>With {person.name} · @{person.username}</strong>}
    {recording ? <Recordings box={box} from={person!.username!} key={`${home.me.id}:${box.channel}`} text={() => {
      setLink(undefined); setMatched(false); setKey(undefined); setText(true)
    }} /> : !matched ? <>
      {game && <p>Play with a nearby Lounge Crew member. Polo shows a treasure. Marco has one song to follow the melody and photograph the same detail.</p>}
      <p>{game ? 'Exchange public codes in person. Scan each other’s screens or paste the codes below.' :
        'Choose each other in Sonic mail, then scan both screens in person. You have five minutes to pair.'}</p>
      {key && <Code value={key.share} label="Your public key QR code" />}
      {game && <input readOnly aria-label="Your public key" value={key?.share ?? ''} onFocus={e => e.target.select()} />}
      {!link ? <>
        {key && !busy && <ScanCode label="Scan their code" found={pair} />}
        {game && <form className="row" onSubmit={e => { e.preventDefault(); void pair(peer) }}>
          <input aria-label="Their public key" placeholder="Their public code" value={peer} onChange={e => setPeer(e.target.value)} />
          <button className="primary" disabled={!peer || !key || busy}>Pair</button>
        </form>}
      </> : <>
        <strong>Compare on both screens: <code>{link.check}</code></strong>
        <button className="primary" disabled={busy} onClick={confirm}>The codes match</button>
      </>}
    </> : game ? <MarcoPolo game={link!.game} /> : ready ? <>
      {!box && <>
        <small>For later text, voice and video messages, both people must save a private key in this browser. Use a device you trust.</small>
        {saved ? <p role="status">Waiting for the other phone to enable mail…</p> :
          <button className="primary" disabled={busy} onClick={enable}>Enable Sonic mail</button>}
      </>}
      <Mail mail={link!.mail} check={check} />
    </> : <p role="status">Waiting for both phones to confirm. If either phone closed Sonic mail or five minutes have passed, pair again.</p>}
  </Modal>
}
