import { useEffect, useRef, useState } from 'react'
import { AudioLines, Camera, ContactRound, RadioTower, UserRoundMinus } from 'lucide-react'
import { request, type Person, type Contact as ContactInfo } from './api'
import { CardDialog } from './SubkeyCard'
import { Code, ScanCode } from './Codes'
import { chime, listen, microphone, modem, transmit } from './sound'
import { useSound, webAudioProblem } from './useSound'
import { Signals } from './Signals'
import { CameraShot } from './MarcoPolo'
import { Avatar, Modal, useApp } from './ui'
import { newKey, type Pair } from './soundKeys'
import { deviceKeys } from './noteKeys'

const invite = 'ski:'
const echo = 'ske:'
const confirm = 'skc:'
const encode = (text: string) => new TextEncoder().encode(text)
const decode = (packet: Uint8Array) => new TextDecoder().decode(packet)
const isCode = (text: string, prefix: string) => text.startsWith(prefix) && /^[\w-]{16}$/.test(text.slice(prefix.length))

// A knock trades ephemeral public points via the session-bound meeting.
// The human comparison and the one-time QR both include a check derived
// independently on the two phones. Never send that check back to the server.
const local = new Map<string, Awaited<ReturnType<typeof newKey>>>()
function useKnock() {
  const { run, setError } = useApp()
  const [preparing, setPreparing] = useState(false)
  async function begin(action: 'meet' | 'offer', fields = {}) {
    setPreparing(true)
    try {
      const key = await newKey()
      local.set(key.share, key)
      window.setTimeout(() => local.delete(key.share), 300_000)
      if (!await run(action, { ...fields, publicKey: key.share })) local.delete(key.share)
    } catch { setError('Couldn’t make a private key. Check your browser and try again.') }
    finally { setPreparing(false) }
  }
  return { begin, preparing }
}

function useMeetingKeys() {
  const { home, setError } = useApp()
  const { offer, waiting } = home.personal!
  const { mine, theirs, phrase } = offer ?? waiting ?? {}
  const [match, setMatch] = useState<{ mine: string; theirs: string; pair: Pair }>()
  useEffect(() => {
    if (!mine || !theirs || !phrase) { setMatch(undefined); return }
    let current = true
    const key = local.get(mine)
    const lost = () => { if (current) setError('Couldn’t verify the meeting keys. Cancel and start a new knock on these phones.') }
    if (!key) lost()
    else void key.pair(theirs).then(pair => { if (current) setMatch({ mine, theirs, pair }) }, lost)
    return () => { current = false }
  }, [mine, theirs, phrase, setError])
  const pair = match && match.mine === mine && match.theirs === theirs ? match.pair : undefined
  async function save(peer: string) {
    if (!pair) return
    try {
      const keys = await pair.recordings()
      const stored = await deviceKeys(home.me.id, peer, keys.channel, keys)
      if (stored?.channel !== keys.channel) throw new Error()
      return keys.channel
    } catch { setError('Allow site storage for your private Sonic mail keys, then try again.') }
  }
  return { check: pair?.check, save }
}

export function DeviceCheck() {
  const { active, start, stop } = useSound()
  const [level, setLevel] = useState(0)
  const [status, setStatus] = useState('')
  const available = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia &&
    !!window.AudioWorkletNode && !!crypto.subtle
  const problem = webAudioProblem() || (!available &&
    'Open this page over HTTPS in a current browser such as Safari or Chrome. This browser is missing media or security features.')
  return <Modal title="Device check">
    {problem ? <p>{problem}</p> : <>
      <p>Keep this page open and use your phone speaker. These checks stay on this device.</p>
      <button className="secondary" disabled={active} onClick={() => start(async audio => {
        chime(audio, [523, 659, 784, 1047])
        setStatus('Listen for four rising notes. Check media volume and Bluetooth if you can’t hear them.')
      }, 1300)}>Test speaker</button>
      <button className="secondary" disabled={active} onClick={() => start(async (audio, signal) => {
        setLevel(0)
        const radio = modem(audio.sampleRate)
        setStatus('Allow microphone access, then speak or clap.')
        let frames = 0
        await microphone(audio, signal, frame => {
          radio.decode(frame)
          const peak = frame.reduce((v, x) => Math.max(v, Math.abs(x)), 0)
          if (frames++ % 4 === 0) setLevel(Math.min(1, Math.sqrt(peak)))
          if (peak > .005) setStatus(`Microphone signal received · ${audio.sampleRate / 1000} kHz. Decoder ready.`)
        })
      }, 8000)}>Test microphone · 8s</button>
      <meter aria-label="Microphone level" value={level} min="0" max="1" />
      {active && <button className="danger" onClick={stop}>Stop audio</button>}
      <p role="status">{status}</p>
      <CameraShot />
    </>}
  </Modal>
}

export function Nearby({ meet }: { meet: () => void }) {
  const { home } = useApp()
  return <Modal title="Scan the room">
    <Signals member={!!home.personal?.contacts} meet={meet} />
  </Modal>
}

function PlayCode({ code, label }: { code: string; label: string }) {
  const { start, stop, active } = useSound()
  if (active) return <button className="danger" onClick={stop}>Playing · Stop</button>
  return <button className="primary" onClick={() => start(async (audio, signal) => {
    await transmit(audio, signal, encode(code))
    if (!signal.aborted) stop()
  }, 8000)}><RadioTower />{label}</button>
}

function HearCode({ prefix, label, heard }: { prefix: string; label: string; heard: (code: string) => void }) {
  const { start, stop, active } = useSound()
  const { busy } = useApp()
  const [listening, setListening] = useState(false)
  return active ? <button className="danger" onClick={stop}>{listening ? 'Listening' : 'Starting microphone'} · Stop</button> :
    <button className="secondary" disabled={busy} onClick={() => {
      setListening(false)
      void start(async (audio, signal) => {
        await listen(audio, signal, packet => {
          const text = decode(packet)
          if (!isCode(text, prefix)) return
          stop()
          heard(text.slice(prefix.length))
        })
        if (!signal.aborted) setListening(true)
      })
    }}><AudioLines />{label}</button>
}

function Receive({ signIn }: { signIn: () => void }) {
  const { home, run, busy } = useApp()
  const { begin, preparing } = useKnock()
  const [code, setCode] = useState('')
  const [host, setHost] = useState<Person>()
  const [meetOnly, setMeetOnly] = useState(false)
  const pending = useRef(sessionStorage.getItem('heard-invite'))
  useEffect(() => {
    if (home.me.username && pending.current) {
      void hear(pending.current)
      pending.current = null
      sessionStorage.removeItem('heard-invite')
    }
  }, [home.me.username])
  async function hear(value: string) {
    if (!home.me.username) {
      sessionStorage.setItem('heard-invite', value)
      return signIn()
    }
    const result = await run('hear', { code: value })
    if (result?.inviter) {
      setCode(value)
      setHost(result.inviter)
      setMeetOnly(!!result.meetOnly)
    }
  }
  if (host) return <>
    <strong>{host.name} · @{host.username}</strong>
    <p>{meetOnly ? 'Add each other to Earshots, your private list of people you’ve met.' :
      'Accept an invitation to Subkey and remember each other in Earshots.'} This does not open either lounge.</p>
    <small>Replying shares your display name and @{home.me.username} with them. {!meetOnly &&
      'Joining adds you to anonymous membership and invitation counts. Other sharing is off by default. '}
      <a href="/party/terms.html" target="_blank" rel="noreferrer">Membership & privacy</a></small>
    <small>Each phone will save a private key for encrypted Sonic mail with this person.</small>
    <button className="primary" disabled={busy || preparing} onClick={() => begin('meet', { code, host: host.id, meetOnly })}>Accept & prepare reply</button>
    <button className="secondary" onClick={() => setHost(undefined)}>Decline</button>
  </>
  return <HearCode prefix={invite} label="Listen for a knock" heard={hear} />
}

type Mail = (id: string) => void
function Contact({ person, mail, card }: { person: ContactInfo; mail?: Mail; card: Mail }) {
  const { home, run, busy } = useApp()
  const { photos, offer, waiting } = home.personal!
  const saved = photos?.authorized && photos.saved.includes(person.id)
  return <>
    {saved ? <img className="avatar" src={`/api/contact-photo/${person.id}`} alt="Private contact photo" /> :
      <Avatar person={person} />}
    <div className="grow">
      <strong>{person.name}</strong><small className="did">@{person.username}</small>
      {!offer && !waiting && <div className="contact-actions">
        <button className="listen" disabled={busy} onClick={() => card(person.id)}><ContactRound />
          {person.card ? 'View Subkey card' : person.sentCard ? 'Manage shared card' : 'Share a Subkey card'}</button>
        {mail && <button className="listen" disabled={busy} onClick={() => mail(person.id)}><AudioLines />Sonic mail</button>}
        {photos?.authorized && photos.invitees.includes(person.id) &&
          <button className="listen" disabled={busy} onClick={() => run('photo-ask', { peer: person.id })}>
            <Camera />Ask for a photo</button>}
      </div>}
    </div>
  </>
}

function Encounters({ mail, card }: { mail?: Mail; card: Mail }) {
  const { home, run, busy } = useApp()
  const people = home.personal?.met ?? []
  if (!people.length) return null
  return <>
    <strong>Earshots · Met in person</strong>
    <small>Share a card or send encrypted text, voice or video. Neither lounge is open yet. Forgetting removes waiting mail, but each person keeps what they picked up.</small>
    {people.map(p => {
      const mine = p.sender === home.me.id
      const act = (action: string, text: string) =>
        <button className="secondary" disabled={busy} onClick={() => run(action, { peer: p.id })}>{text}</button>
      return <div className="stack encounter" key={p.id}>
        <div className="row"><Contact person={p} mail={mail} card={card} /></div>
        <div className="row">
          {!p.sender ? home.me.did && act('invite-crew', 'Invite to my Lounge Crew') : <>
            {mine ? (p.accepted ? act('confirm-crew', 'Confirm Crew invitation') : <small>Waiting for a reply</small>) :
              (p.accepted ? <small>Waiting for final confirmation</small> : act('accept-crew', 'Accept Crew invitation'))}
            {act('cancel-crew', mine || p.accepted ? 'Cancel invitation' : 'Decline')}
          </>}
          {act('forget-meeting', 'Forget meeting')}
        </div>
      </div>
    })}
    <small>Crew invitations expire in seven days. Acceptance and final confirmation open both hosted lounges, including past posts. Forgetting removes this Earshot for both people.</small>
  </>
}

function PhotoRequest() {
  const { home, run, busy } = useApp()
  const { id, step, mine, peer, withDid } = home.personal!.photos!.request!
  const [seen, setSeen] = useState(false)
  const preview = home.personal?.seats
  return <>
    <strong>Optional contact photo · {peer.name} · @{peer.username}</strong>
    {step === 'ask' && (mine ? <p>Waiting for permission. Your camera is off.</p> : <>
      <p>May {peer.name} take a picture of you? You’ll see it first and decide separately whether they can keep it in their private contacts. Saying no won’t affect your membership, Earshots or Crew.</p>
      <button className="secondary" disabled={busy} onClick={() => run('photo-allow', { id })}>Allow a photo for review</button>
    </>)}
    {step === 'capture' && (mine ? <CameraShot contact submit={image => run('photo-review', { id, image })} /> :
      <p>Waiting for a picture to review. You can change your mind.</p>)}
    {['review', 'approved'].includes(step) &&
      <img className="treasure" src={`/api/photo-review/${id}`} alt="Proposed contact photo" onLoad={() => setSeen(true)} />}
    {step === 'review' && (mine ? <p>Waiting for their approval of this photo.</p> : <>
      <p>Allow {peer.name} to keep this exact photo with {withDid ? 'your Atmosphere ID' : 'a private contact ID'} in {preview ? 'preview memory' : 'their private PDS'}? It won’t appear in a lounge.</p>
      <button className="secondary" disabled={busy || !seen} onClick={() => run('photo-approve', { id })}>Allow saving this photo</button>
    </>)}
    {step === 'approved' && (mine ?
      <button className="primary" disabled={busy || !seen} onClick={() => run('photo-save', { id })}>
        {preview ? 'Save in preview memory' : 'Save in my private PDS'}</button> :
      <p>You approved this photo only. You can still cancel until saving begins.</p>)}
    {step === 'saving' ? <p>Saving…</p> :
      <button className="secondary" disabled={busy} onClick={() => run('photo-cancel', { id })}>{mine ? 'Cancel request' : 'No thanks · Discard'}</button>}
    <small>Requests expire after five minutes. {preview ? 'Preview only: no PDS writes.' : 'The temporary preview stays in server memory until approval and save, refusal or expiry.'}</small>
  </>
}

export function Connections({ signIn, calling, mobile, mail }: {
  signIn: () => void; calling: boolean; mobile: boolean; mail: Mail
}) {
  const { home, run, busy, setError } = useApp()
  const { contacts, offer, waiting, photos } = home.personal!
  const { begin, preparing } = useKnock()
  const { check, save } = useMeetingKeys()
  const [removing, setRemoving] = useState('')
  const [selected, setSelected] = useState('')
  const peer = home.personal?.met?.find(p => p.id === selected) ?? contacts?.find(p => p.id === selected)
  const visitor = offer?.visitor
  const send = !calling && mobile ? mail : undefined
  if (photos?.request) return <Modal title="Photo permission"><PhotoRequest key={photos.request.id} /></Modal>
  if (peer) return <CardDialog peer={peer} back={() => setSelected('')} />
  return <Modal title={!mobile ? 'Lounge Crew & Earshots' : offer || waiting ? 'Get in tune' : 'Meet in person'}>
    {!mobile ? <small>Open Subkey on your phone to meet by sound or exchange encrypted Sonic mail.</small> : offer ? <>
      {!visitor ? <>
        <p>Ask them to tap Listen for a knock. Play your sound, then listen for their reply. You have five minutes.</p>
        <PlayCode code={invite + offer.code} label="Play knock" />
      </> : <>
        <strong>{visitor.name} · @{visitor.username}</strong>
        {offer.listening ? <>
          <p>Tap Listen, then have them play their reply.</p>
          <HearCode prefix={echo} label="Listen for reply" heard={value => run('hear-back', {
            code: offer.code, visitor: visitor.id, echo: value,
          })} />
        </> : !offer.confirmation ? <>
          <strong>In tune · {offer.phrase}</strong>
          <code className="did">You · @{home.me.username}</code>
          {check && <strong>Key check · <code>{check}</code></strong>}
          {offer.proof && check ? <>
            <p>Have {visitor.name} scan this one-time QR on your phone.</p>
            <Code label="One-time confirmation" value={`${confirm}${check}:${offer.proof}`} />
          </> : <>
            <p>Compare usernames, phrase and key check face to face. This browser will save a key for encrypted Sonic mail.</p>
            <button className="primary" disabled={busy || !check} onClick={async () => {
              const channel = await save(visitor.id)
              if (channel) await run('show-meeting', { phrase: offer.phrase, code: offer.code, channel })
            }}>They match · Show my QR</button>
          </>}
        </> : <>
          <p>QR checked. Confirm you’ve met face to face. {offer.meetOnly ?
            'You’re both members. Save each other in Earshots.' :
            'You’ll be their original inviter to Subkey. You’ll both remember the meeting in Earshots.'} Lounge access is separate.</p>
          <button className="primary" disabled={busy} onClick={() => run('confirm-meeting', {
            visitor: visitor.id, code: offer.code, confirmation: offer.confirmation, meetOnly: !!offer.meetOnly,
          })}>{offer.meetOnly ? 'Add to Earshots' : `Invite ${visitor.name} to Subkey`}</button>
        </>}
      </>}
      <button className="secondary" onClick={() => run('cancel-meeting')}>Cancel meeting</button>
    </> : waiting ? <>
      <strong>{waiting.host.name} · @{waiting.host.username}</strong>
      {waiting.phrase && <strong>In tune · {waiting.phrase}</strong>}
      {check && <strong>Key check · <code>{check}</code></strong>}
      {waiting.echo ? <>
        <p>When {waiting.host.name} is listening, play your reply. Then compare the phrase on both phones.</p>
        <PlayCode code={echo + waiting.echo} label="Play reply" />
      </> : !waiting.scanned ? <>
        <p>Compare usernames, phrase and key check face to face. {waiting.meetOnly ?
          'Scan to remember this meeting without joining a crew.' :
          'Scan to accept the Subkey invitation. Your inviter will make the final call.'}</p>
        {check && <ScanCode label="We’ve met · Scan their QR" found={async text => {
          const prefix = `${confirm}${check}:`
          if (!text.startsWith(prefix)) return setError('The key check doesn’t match. Cancel and start again.')
          const channel = await save(waiting.host.id)
          if (channel) await run('scan-meeting', { host: waiting.host.id, phrase: waiting.phrase,
            proof: text.slice(prefix.length), channel, meetOnly: !!waiting.meetOnly })
        }} />}
      </> : <p>QR used. Waiting for {waiting.host.name} to confirm…</p>}
      <code className="did">You · @{home.me.username}</code>
      <button className="secondary" onClick={() => run('cancel-meeting')}>Cancel meeting</button>
    </> : calling ? <p>Leave audio before starting a meeting.</p> : <>
      <p>Get in tune with a sound and a reply. Check both phones face to face, then scan and confirm.</p>
      {contacts && <>
        <small>A knock shares your display name and @{home.me.username} with anyone who decodes it nearby.</small>
        <button className="primary" disabled={busy || preparing} onClick={() => begin('offer')}>Start a knock</button>
      </>}
      <Receive signIn={signIn} />
    </>}
    {!offer && !waiting && <Encounters mail={send} card={setSelected} />}
    {!offer && !waiting && photos && !home.me.did && !!home.personal?.met?.length &&
      <small>To ask for a private contact photo, link Atmosphere in your profile. You can still review and decline photos of yourself.</small>}
    {!offer && !waiting && photos && !photos.authorized && !!(photos.invitees.length || photos.saved.length) && home.oauth && <>
      <small>For private contact photos, connect your personal Space. Every picture needs the other person’s permission.</small>
      <button className="secondary" onClick={async () => {
        try {
          const party = !!document.getElementById('tools')
          const { url } = await request('oauth', { mode: 'photos', party })
          if (!party) sessionStorage.setItem('photo-return', '1')
          location.assign(url)
        } catch { setError('Couldn’t connect to your PDS.') }
      }}>Connect private photos</button>
    </>}
    {!!contacts?.length && <strong>Your Lounge Crew</strong>}
    {contacts?.map(p => <div key={p.id} className="row">
      <Contact person={p} mail={send} card={setSelected} />
      {removing === p.id ? <button className="danger" disabled={busy} onClick={() => run('disconnect-peer', { peer: p.id })}>Disconnect both</button> :
        <button className="icon" aria-label={`Disconnect ${p.name}`} onClick={() => setRemoving(p.id)}><UserRoundMinus /></button>}
    </div>)}
  </Modal>
}
