import { useState } from 'react'
import { Check, Copy, Link, LockKeyhole, UserRoundMinus } from 'lucide-react'
import { request } from './api'
import { Avatar, Badge, badges, Modal, useApp } from './ui'

export function RoomForm({ edit }: { edit: boolean }) {
  const { room, run, close, busy, home } = useApp()
  const [icon, setIcon] = useState(edit ? room!.icon : 'sofa')
  const [name, setName] = useState(edit ? room!.name : '')
  const [remote, setRemote] = useState(false)
  const needsName = !edit && (home.me.avatar || home.me.name === 'Guest')
  const [displayName, setDisplayName] = useState('')
  return <Modal title={edit ? 'Lounge settings' : 'New lounge'}>
    <form onSubmit={async e => {
      e.preventDefault()
      if (await run(edit ? 'edit' : remote ? 'create-space' : 'create', { name, icon, displayName })) close()
    }}>
      <label>Lounge name<input autoFocus required maxLength={36} value={name} placeholder="Corner Booth"
        onChange={e => setName(e.target.value)} /></label>
      <fieldset><legend>Choose an icon</legend><div className="row options">
        {Object.keys(badges).map(key => <button type="button" key={key} aria-pressed={icon === key}
          aria-label={key} onClick={() => setIcon(key)}><Badge icon={key} /></button>)}
      </div></fieldset>
      {needsName && <label>Your name<input required value={displayName} maxLength={40}
        placeholder="What should friends call you?" onChange={e => setDisplayName(e.target.value)} />
        <small>Replaces the sample name across your lounges.</small></label>}
      {!edit && home.spaces?.connected && <label className="row">
        <input type="checkbox" checked={remote} onChange={e => setRemote(e.target.checked)} />
        Create an AT Protocol Space
      </label>}
      <p className="hint row"><LockKeyhole size={16} /> {remote || (edit && room?.spaceUri)
        ? 'Posts and photos go to each author’s PDS. All Space readers can see them. Names and icons stay on this server.'
        : 'Only invited members can see this local lounge.'}</p>
      <button className="primary" disabled={busy || !name.trim()}>{edit ? 'Save changes' : remote ? 'Create Space' : 'Create lounge'}</button>
    </form>
  </Modal>
}

export function Members() {
  const { room, home, run, busy } = useApp()
  const [removing, setRemoving] = useState('')
  const host = home.me.id === room!.owner
  return <Modal title="Lounge members">
    {room!.starter && <p className="hint">This starter lounge includes sample members and posts. Create a new lounge for a fresh start.</p>}
    {room!.spaceUri && <p className="hint">Membership on this server is tied to verified DIDs. Only the host can remove a member from the Space.</p>}
    {room!.members.map(person => {
      const me = home.me.id === person.id
      return <div key={person.id} className="row">
        <Avatar person={person} />
        <div className="grow"><strong>{person.name}{me && ' (you)'}</strong>
          {person.did && <small className="did">{person.did}</small>}</div>
        {room!.owner === person.id ? <small>Host</small> : (host || (me && !room!.spaceUri)) &&
          <button className="icon" aria-label={me ? 'Leave lounge' : `Remove ${person.name}`}
            onClick={() => setRemoving(person.id)}><UserRoundMinus /></button>}
      </div>
    })}
    {removing && <div className="stack confirm">
      <p>{room!.spaceUri ? 'Revoke this account’s read and write grant on the Space?' :
        host ? `Remove ${room!.members.find(p => p.id === removing)?.name} and revoke any open invite?` : 'Leave this lounge?'} Existing posts will stay.</p>
      <div className="row"><button className="danger" disabled={busy} onClick={async () => {
        if (await run(host ? 'remove' : 'leave', { member: removing })) setRemoving('')
      }}>{host ? 'Remove member' : 'Leave lounge'}</button>
      <button className="secondary" onClick={() => setRemoving('')}>Cancel</button></div>
    </div>}
  </Modal>
}

export function Invite() {
  const { room, run, busy, close } = useApp()
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  if (room!.spaceUri) return <Modal title={`Invite to ${room!.name}`}>
    <p>Ask your friend to link their Atmosphere account on this Lounge server and send you the DID shown in their profile.</p>
    <form onSubmit={async e => {
      e.preventDefault()
      if (await run('grant', { did: link.trim() })) close()
    }}>
      <label>Friend’s DID<input required placeholder="did:plc:…" value={link} autoCapitalize="none"
        onChange={e => setLink(e.target.value)} /></label>
      <p className="hint">This gives the account read and write access to the entire Space, including older posts. They’ll see it when they connect Spaces.</p>
      <button className="primary" disabled={busy || !link.trim()}>Grant Space access</button>
    </form>
  </Modal>
  return <Modal title={`Invite to ${room!.name}`}>
    <p>Send a friend a single-use link. Whoever opens it first can join and see the whole lounge, including older posts.</p>
    <p className="hint">Local preview · Open the link in another browser on this computer within 24 hours.</p>
    {link && room!.pending ? <>
      <input aria-label="Invitation link" readOnly value={link} onFocus={e => e.target.select()} />
      <button className="primary" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link)
          setCopied(true)
        } catch {
          document.querySelector<HTMLInputElement>('input[aria-label="Invitation link"]')?.select()
        }
      }}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy link'}</button>
    </> : <button className="primary" disabled={busy} onClick={async () => {
      const result = await run('invite')
      if (result?.token) {
        setLink(`${location.origin}/#invite=${result.token}`)
        setCopied(false)
      }
    }}><Link /> {room!.pending ? 'Replace previous link' : 'Create invite link'}</button>}
    {room!.pending && <button className="quiet" disabled={busy} onClick={() => run('revoke')}>Revoke link</button>}
  </Modal>
}

export function Join({ token }: { token: string }) {
  const { home, run, close, busy } = useApp()
  const [link, setLink] = useState('')
  const [name, setName] = useState(home.me.name === 'Guest' || home.me.avatar ? '' : home.me.name)
  const [signIn, setSignIn] = useState(false)
  if (signIn) return <Modal title="Keep your invitation">
    <Atmosphere invite={token} />
    <button className="quiet" onClick={() => setSignIn(false)}>Back to invitation</button>
  </Modal>
  return <Modal title={token ? 'A seat for you' : 'Join a lounge'}>
    <form onSubmit={async e => {
      e.preventDefault()
      const code = token || link.trim().split('#invite=').pop()
      if (await run('join', { token: code, name: name === home.me.name ? undefined : name })) close()
    }}>
      {token ? <p>Accept your invitation to join this private lounge.</p> :
        <label>Invite link<input required value={link} placeholder="Paste your invite link" onChange={e => setLink(e.target.value)} /></label>}
      <label>Your name<input required maxLength={40} placeholder="What should friends call you?"
        value={name} onChange={e => setName(e.target.value)} /></label>
      <p className="hint">This name appears across all your lounges.</p>
      <button className="primary" disabled={busy || !name.trim()}>Join lounge</button>
    </form>
    {home.oauth && token && !home.me.did &&
      <button className="secondary" onClick={() => setSignIn(true)}>Sign in with Atmosphere first</button>}
  </Modal>
}

export function Profile() {
  const { home: { me, oauth, spaces }, run, close, busy } = useApp()
  const [name, setName] = useState(me.name)
  return <Modal title="Your profile">
    <form onSubmit={async e => {
      e.preventDefault()
      if (await run('profile', { name })) close()
    }}>
      <label>Display name<input value={name} required maxLength={40} onChange={e => setName(e.target.value)} /></label>
      {me.did ? <p className="hint">Your Atmosphere DID<code className="did">{me.did}</code></p> :
        <p className="hint">Local preview: this browser has access for 30 days, or until its cookies are cleared.</p>}
      <button className="primary" disabled={busy || !name.trim() || name === me.name}>Save changes</button>
    </form>
    {me.did && spaces && <SpaceAccess connected={spaces.connected} />}
    {oauth && (me.did ? <button className="secondary" onClick={async () => {
      await request('sign-out', {})
      location.replace('/')
    }}>Sign out</button> : <Atmosphere />)}
  </Modal>
}

function SpaceAccess({ connected }: { connected: boolean }) {
  const { setError } = useApp()
  const [pending, setPending] = useState(false)
  async function change() {
    setPending(true)
    try {
      if (connected) {
        await request('disconnect', {})
        location.reload()
      } else {
        const { url } = await request('oauth', { mode: 'spaces' })
        location.assign(url)
      }
    } catch (e) {
      setError((e as Error).message)
      setPending(false)
    }
  }
  return <div className="oauth stack">
    <h3>AT Protocol Spaces</h3>
    <p className="hint">{connected
      ? 'Connected in this browser. Disconnecting hides your Spaces here and keeps your memberships.'
      : 'Authorize Lounge to read and post in your Lounge Spaces, upload JPEGs, create Spaces and manage members. Local lounges stay on this server.'}</p>
    <button className="secondary" onClick={change} disabled={pending}>
      {connected ? 'Disconnect Spaces' : 'Connect Spaces'}
    </button>
  </div>
}

function Atmosphere({ invite }: { invite?: string }) {
  const { setError } = useApp()
  const [mode, setMode] = useState('link')
  const [handle, setHandle] = useState('')
  const [connecting, setConnecting] = useState(false)
  return <form className="oauth" onSubmit={async e => {
    e.preventDefault()
    setConnecting(true)
    try {
      const { url } = await request('oauth', { handle: handle.trim().replace(/^@/, ''), mode })
      // Keep the invitation out of the OAuth request. Joining still needs
      // a separate confirmation after returning from the provider.
      if (invite) sessionStorage.setItem('pending-invite', invite)
      location.assign(url)
    } catch (error) {
      setError((error as Error).message)
      setConnecting(false)
    }
  }}>
    <h3>Atmosphere sign-in</h3>
    <select aria-label="Sign-in option" value={mode} onChange={e => setMode(e.target.value)}>
      <option value="link">Link this profile</option><option value="return">Return to a linked profile</option>
    </select>
    <label>Handle<input value={handle} placeholder="you.bsky.social" onChange={e => setHandle(e.target.value)} required /></label>
    <p className="hint">{mode === 'link' ? 'Keep your lounges on this server. Only identity access is requested.' :
      'Switch to your linked profile. You will lose access to this unlinked profile.'}</p>
    <button className="secondary" disabled={connecting}>Continue with Atmosphere</button>
  </form>
}
