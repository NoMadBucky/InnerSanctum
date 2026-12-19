import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Modal, useApp } from './ui'
import { request, type CardAudience, type FeedAudience, type Room } from './api'
import { CardDialog, CardEditor, type Card } from './SubkeyCard'
import { Audience } from './Audience'
import { HostedSpace } from './HostedSpace'
import { signOut } from './signOut'

type KeyList = { fresh: boolean; keys: { ref: string; name: string; created: number }[] }
function SignInMethods() {
  const { home, setError } = useApp()
  const [info, setInfo] = useState<KeyList>()
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    request('passkeys').then(setInfo, () => setError('Could not check your passkeys.'))
  }, [setError])
  async function update(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      setInfo(await request('passkeys'))
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }
  async function authorize(mode: string, handle = '', create = false) {
    const { url } = await request('oauth', { mode, handle, create, party: !!document.getElementById('tools') })
    location.assign(url)
  }
  if (!info) return null
  return <details>
    <summary>Sign-in methods · {info.keys.length} {info.keys.length === 1 ? 'passkey' : 'passkeys'}</summary>
    <div className="stack encounter">
      {!info.fresh ? home.me.did ?
        <button className="secondary" disabled={busy} onClick={() => update(() => authorize('reverify'))}>Verify with Atmosphere</button> :
        <p>Sign out and use your passkey again to manage sign-in methods.</p> : <>
        {!home.me.did && <form onSubmit={e => {
          e.preventDefault()
          const handle = String(new FormData(e.currentTarget).get('handle')).trim().toLowerCase().replace(/^@/, '')
          void update(() => authorize('attach', handle))
        }}>
          <small>Link Atmosphere to host your own lounge. Sharing your social profile is a separate choice.</small>
          <label>Atmosphere handle<input required name="handle" autoCapitalize="none" placeholder="you.bsky.social" /></label>
          <button className="secondary" disabled={busy}>Link Atmosphere</button>
          <button type="button" className="secondary" disabled={busy}
            onClick={() => update(() => authorize('attach', 'bsky.social', true))}>Create an account with Bluesky</button>
        </form>}
        <form onSubmit={e => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name'))
          void update(async () => {
            const { startRegistration } = await import('@simplewebauthn/browser')
            const optionsJSON = await request('passkeys/register/options', {})
            const credential = await startRegistration({ optionsJSON })
            await request('passkeys/register/verify', { name, credential })
            setMessage('Passkey added.')
          })
        }}>
          <label>Passkey name<input name="name" maxLength={50} required placeholder="My phone" /></label>
          <button className="primary" disabled={busy}>Add passkey</button>
        </form>
      </>}
      {info.keys.map(k => <div className="row between" key={k.ref}>
        <div><strong>{k.name}</strong><small className="did">{new Date(k.created).toLocaleDateString()}</small></div>
        {info.fresh && (home.me.did || info.keys.length > 1) && (remove === k.ref ?
          <button disabled={busy} className="danger" onClick={() => update(async () => {
            await request('passkeys/remove', { ref: k.ref })
            setRemove('')
            setMessage('Passkey removed. Other sessions signed out.')
          })}>Remove & sign out other sessions</button> :
          <button className="secondary" onClick={() => setRemove(k.ref)}>Remove</button>)}
      </div>)}
      {message && <small role="status">{message}</small>}
    </div>
  </details>
}

function FeedChoice() {
  const { home } = useApp()
  const [scope, setScope] = useState<FeedAudience>(home.personal?.feedAudience ?? 'private')
  const [social, setSocial] = useState(home.personal?.social ?? '')
  if (!home.me.did) return <small>Your feed is private. Link Atmosphere in Your profile to share a feed later.</small>
  return <>
    <Audience kind="feed" value={scope} change={setScope} depth={home.personal?.feedDepth} />
    {scope !== 'private' && <>
      <label>Social profile<input type="url" name="social" value={social} onChange={e => setSocial(e.target.value)}
        maxLength={512} pattern="https://.+" placeholder="My linked Bluesky profile" /></label>
      <small>Shared link: {social.trim() || `https://bsky.app/profile/${home.me.did}`}. A Bluesky link also shares your Atmosphere ID to load posts. This doesn’t change public posts on other services.</small>
    </>}
  </>
}

export function SignOut() {
  const { busy, setError } = useApp()
  const [leaving, setLeaving] = useState(false)
  return <button type="button" className="sign-out" disabled={busy || leaving} onClick={async () => {
    setLeaving(true)
    try {
      await signOut()
    } catch {
      setLeaving(false)
      setError('Couldn’t sign out. Check your connection and try again.')
    }
  }}>{leaving ? 'Signing out…' : 'Sign out'}</button>
}

export function Alias({ done }: { done: () => void }) {
  const { run, busy } = useApp()
  return <form onSubmit={async e => {
    e.preventDefault()
    if (await run('username', Object.fromEntries(new FormData(e.currentTarget)))) done()
  }}>
    <label>Subkey username · optional<input name="username" autoComplete="off" autoCapitalize="none"
      placeholder="Generate an alias for me" minLength={3} maxLength={24} /></label>
    <small>Leave it blank for a random alias. Or use 3–24 letters or numbers, with hyphens or underscores inside. You can change it later.</small>
    <button className="primary" disabled={busy}>Continue</button>
    <SignOut />
  </form>
}

export function Welcome({ done }: { done: () => void }) {
  const { home, run, busy, error } = useApp()
  const [card, setCard] = useState<Card>()
  const [scope, setScope] = useState<CardAudience>('private')
  async function finish(data: object) {
    if (await run('onboard', data)) done()
  }
  return <>
    <p>You’re in, @{home.me.username}. Your alias is enough. Choose a separate audience for each item, or keep both private. Change them anytime in Your profile.</p>
    <form autoComplete="off" onSubmit={e => {
      e.preventDefault()
      void finish({ card, ...Object.fromEntries(new FormData(e.currentTarget)) })
    }}>
      <label className="row"><input type="checkbox" checked={!!card}
        onChange={e => { setScope('private'); setCard(e.target.checked ? { design: 'synth' } : undefined) }} />Create a Subkey card</label>
      <small>Introduce yourself with a few words. You can also send a separate copy to one contact later.</small>
      {card && <>
        <CardEditor card={card} change={setCard} />
        <Audience kind="card" value={scope} change={setScope} />
      </>}
      <FeedChoice />
      {(card || home.me.did) && <button className="primary" disabled={busy}>Save choices</button>}
      <button type="button" className="secondary" disabled={busy} onClick={() => finish({})}>Skip for now</button>
      <SignOut />
      {error && <p role="alert" className="error">{error}</p>}
    </form>
    <a href="/party/terms.html" target="_blank" rel="noreferrer">Membership & privacy</a>
  </>
}

export function MyProfile() {
  const { home, run, busy, close } = useApp()
  const mine = home.rooms.find(r => r.owner === home.me.id)?.profile
  const [card, setCard] = useState(false)
  if (card) return <CardDialog back={() => setCard(false)} />
  return <Modal title="Your profile">
    {home.personal?.contacts && <small>Party radar counts invitations without identifying anyone. You choose what else to share.</small>}
    {home.personal?.contacts && <button className="secondary" onClick={() => setCard(true)}>
      {home.personal.card ? 'Edit' : 'Create'} your Subkey card</button>}
    {home.personal?.passkeys && <SignInMethods />}
    <HostedSpace details />
    <form onSubmit={async e => {
      e.preventDefault()
      if (await run('profile', Object.fromEntries(new FormData(e.currentTarget)))) close()
    }}>
      <label>Subkey username<input name="username" defaultValue={home.me.username} autoCapitalize="none" required minLength={3} maxLength={24} /></label>
      <label>Display name · optional<input name="name" autoComplete="off" placeholder="Use my Subkey username"
        defaultValue={home.me.name === home.me.username ? '' : home.me.name} maxLength={40} /></label>
      <small>Your username and display name appear on knocks. A nickname is fine.</small>
      {home.me.did && <small>Atmosphere account<code className="did">{home.me.did}</code></small>}
      {home.personal?.contacts && <FeedChoice />}
      {mine && <>
      <label>Share a Spotify profile with my Crew<input type="url" name="spotify" defaultValue={mine?.spotify && `https://open.spotify.com${mine.spotify}`} placeholder="https://open.spotify.com/user/…" /></label>
      <label>Lounge soundtrack<input name="music" maxLength={512} autoCapitalize="none" spellCheck={false}
        defaultValue={mine?.music && `https://open.spotify.com${mine.music}`} placeholder="Spotify link or embed code" /></label>
      <small>Paste a public playlist, album, artist or track. Leave blank for lo-fi piano. Your Crew can also tune in to Lofi Cafe. Each listener chooses what to load.</small>
      </>}
      <button className="primary" disabled={busy}>Save changes</button>
    </form>
    <a href="/party/terms.html" target="_blank" rel="noreferrer">Membership & privacy</a>
    <SignOut />
  </Modal>
}

type PublicPost = { uri: string; text: string }
export function Echoes() {
  const { home } = useApp()
  const [id, setId] = useState('')
  const [cardId, setCardId] = useState('')
  const shared = home.personal?.shared ?? []
  const card = shared.find(p => p.id === cardId && p.card)
  const people = home.personal?.echoes ?? []
  const profile = [...people, ...shared].find(p => p.id === id && p.social)
  if (card) return <CardDialog peer={card} readOnly back={() => setCardId('')} />
  if (profile?.social) return <OnAir key={profile.social} profile={{ ...profile, social: profile.social }} back={() => setId('')} />
  return <Modal title="Cards & feeds">
    <p>Shared with you by members. Viewing a card or feed doesn’t add an Earshot or open a lounge.</p>
    {shared.map(p => <div className="row encounter" key={p.id}>
      <strong className="grow">@{p.username}</strong>
      {p.card && <button className="secondary" aria-label={`Card from @${p.username}`} onClick={() => setCardId(p.id)}>Card</button>}
      {p.social && <button className="secondary" aria-label={`Feed from @${p.username}`} onClick={() => setId(p.id)}>Feed</button>}
    </div>)}
    <strong>Echoes</strong>
    <small>Echo 1 is a friend of a friend. Each higher number adds one more Crew connection.</small>
    {!people.length && <small>No feeds shared through Echoes yet.</small>}
    {people.map(p => <button key={p.id} className="secondary" onClick={() => setId(p.id)}>
      {p.name} · @{p.username} · Echo {p.echo}
    </button>)}
  </Modal>
}

export function OnAir({ profile, back }: { profile?: Room['profile']; back?: () => void }) {
  const { room, home } = useApp()
  const p = profile ?? room!.profile!
  const prints = !profile && room?.prints
  const [posts, setPosts] = useState<PublicPost[]>()
  const [message, setMessage] = useState('')
  async function latest() {
    setMessage('Loading…')
    try {
      const params = new URLSearchParams({ actor: p.did!, filter: 'posts_no_replies', limit: '10' })
      const res = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?${params}`,
        { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout(8000) })
      if (!res.ok) throw new Error()
      const data = await res.json()
      const items: PublicPost[] = []
      for (const { post } of data.feed.slice(0, 10)) {
        if (post.author.did !== p.did || typeof post.record?.text !== 'string' ||
            !post.uri.startsWith(`at://${p.did}/app.bsky.feed.post/`)) continue
        items.push({ uri: post.uri, text: post.record.text })
      }
      setPosts(items)
      setMessage(items.length ? '' : 'No recent public posts.')
    } catch { setMessage('Posts are unavailable. Try the profile link instead.') }
  }
  return <Modal title={p.name} onClose={back}>
    {p.social && <a className="secondary" target="_blank" rel="noreferrer" href={p.social}>Social profile · {new URL(p.social).hostname} <ExternalLink size={15} /></a>}
    {p.spotify && <a target="_blank" rel="noreferrer" href={`https://open.spotify.com${p.spotify}`}>Spotify profile ↗</a>}
    {p.music && <a target="_blank" rel="noreferrer" href={`https://open.spotify.com${p.music}`}>Lounge soundtrack on Spotify ↗</a>}
    {prints && prints.map(({ href, title }) => <a key={href} target="_blank" rel="noreferrer" href={href}>{title} ↗</a>)}
    {!p.music && p.id === home.me.id && <p>Choose a Spotify soundtrack in your profile.</p>}
    {!p.social && !p.music && !p.spotify && !prints && p.id !== home.me.id && <p>No links shared here yet.</p>}
    {p.social && p.did && new URL(p.social).hostname === 'bsky.app' && (home.personal?.seats ?
      <small>Preview identities are fictional. Public posts are available for linked Bluesky accounts.</small> :
      <button className="secondary" disabled={message === 'Loading…'} onClick={latest}>Load last 10 posts from Bluesky</button>)}
    {message && <small role="status">{message}</small>}
    {posts?.map(item => <a key={item.uri} className="copy" target="_blank" rel="noreferrer"
      href={`https://bsky.app/profile/${p.did}/post/${encodeURIComponent(item.uri.split('/').pop()!)}`}>{item.text || 'View media'} ↗</a>)}
  </Modal>
}

export function SharePlace() {
  const { run, close, room, home, setError } = useApp()
  const [waiting, setWaiting] = useState(false)
  const pin = room!.pins?.find(p => p.author.id === home.me.id)
  return <Modal title="Share location">
    {pin ? <button className="danger" onClick={async () => {
      if (await run('location', { stop: true })) close()
    }}>Remove my pin</button> : <>
      <p>Share one reading with everyone who can visit {room!.name}. The pin is rounded to roughly a block and disappears after 15 minutes. You can remove it sooner.</p>
      <small>No live tracking. Opening a pin sends its rounded coordinates to OpenStreetMap.</small>
      <button className="primary" disabled={waiting} onClick={e => {
        if (!navigator.geolocation) return setError('Location is unavailable.')
        const button = e.currentTarget
        setWaiting(true)
        navigator.geolocation.getCurrentPosition(async ({ coords }) => {
          if (!button.isConnected) return
          if (await run('location', { lat: +coords.latitude.toFixed(3), lon: +coords.longitude.toFixed(3) })) close()
          setWaiting(false)
        }, () => {
          if (!button.isConnected) return
          setWaiting(false)
          setError('Location unavailable. Check browser permissions.')
        }, { timeout: 12_000 })
      }}>{waiting ? 'Locating…' : 'Share for 15 minutes'}</button>
    </>}
  </Modal>
}
