import { useEffect, useState } from 'react'
import { request, type CardAudience, type Contact } from './api'
import { Audience } from './Audience'
import { Modal, useApp } from './ui'

const designs = { disco: 'Disco', synth: 'Synthwave', house: 'House', y2k: 'Y2K', today: 'Pop' }
export type Card = {
  design: keyof typeof designs
  intro?: string; name?: string; email?: string; phone?: string; address?: string; feed?: string
}
type Cards = { mine?: Card | null; sent?: Card | null; received?: Card | null; published?: Card }

function Print({ card, username, preview = false }: { card: Card; username?: string; preview?: boolean }) {
  return <article className="subkey-card" data-design={card.design}>
    <small>Subkey · {designs[card.design]}</small>
    <strong>@{username}</strong>
    {card.intro && <p>{card.intro}</p>}
    {card.name && <b>{card.name}</b>}
    {card.phone && <a href={`tel:${card.phone.replace(/[(). -]/g, '')}`}>{card.phone}</a>}
    {card.email && <a href={`mailto:${encodeURIComponent(card.email).replace('%40', '@')}`}>{card.email}</a>}
    {card.address && <p>{card.address}</p>}
    {card.feed && (preview ? <p>Social feed · {card.feed}</p> :
      <a href={card.feed} target="_blank" rel="noreferrer">Social feed · {card.feed} ↗</a>)}
  </article>
}

export function CardEditor({ card, change }: { card: Card; change: (card: Card) => void }) {
  const { home } = useApp()
  const [details, setDetails] = useState(!!(card.name || card.phone || card.email || card.address || card.feed))
  const edit = (key: keyof Omit<Card, 'design'>) => ({
    value: card[key] ?? '', autoComplete: 'off',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ ...card, [key]: e.target.value }),
  })
  return <>
    <div className="card-designs" role="group" aria-label="Card design">
      {Object.entries(designs).map(([design, name]) => <button key={design} type="button"
        aria-pressed={card.design === design} onClick={() => change({ ...card, design: design as Card['design'] })}>{name}</button>)}
    </div>
    <label>Introduction<input maxLength={200} placeholder="Always looking for new records…" {...edit('intro')} /></label>
    <button className="listen" type="button" aria-expanded={details} onClick={() => setDetails(!details)}>
      {details ? 'Hide' : 'Show'} contact details & feed link</button>
    <div className="stack" hidden={!details}>
      <small>Every field is optional. Everyone who gets this card sees all the details below, including any link, regardless of your feed settings.</small>
      <label>Name or nickname<input maxLength={80} {...edit('name')} /></label>
      <label>Email<input type="email" maxLength={254} {...edit('email')} /></label>
      <label>Phone<input type="tel" maxLength={40} {...edit('phone')} /></label>
      <label>Postal address<textarea maxLength={300} rows={2} {...edit('address')} /></label>
      <label>Social feed link<input type="url" pattern="https://.+" placeholder="https://…" maxLength={512} {...edit('feed')} /></label>
    </div>
    <Print card={card} username={home.me.username} preview />
  </>
}

type CardProps = { peer?: Contact; back: () => void; readOnly?: boolean }

function CardView({ peer, back, readOnly }: CardProps) {
  const { home, run, busy, setError } = useApp()
  const [cards, setCards] = useState<Cards>()
  const [draft, setDraft] = useState<Card>({ design: 'synth' })
  const [scope, setScope] = useState<CardAudience>(home.personal?.cardAudience ?? 'private')
  const [step, setStep] = useState(peer ? 'details' : 'edit')
  const target = peer?.id ?? home.me.id
  useEffect(() => {
    let current = true
    request(`cards/${target}`).then((data: Cards) => {
      if (!current) return
      setCards(data)
      setDraft(data.sent ?? data.mine ?? { design: 'synth' })
    }, () => { if (current) setError('Couldn’t open this card.') })
    return () => { current = false }
  }, [target, setError])
  async function save(card: Card | null) {
    const result = peer ? await run('share-card', { peer: peer.id, card }) : await run('save-card', { card, cardAudience: scope })
    if (result) back()
  }
  return <Modal key={step} title={peer ? `@${peer.username}` : 'Your Subkey card'} onClose={back}>
    {!cards ? <small role="status">Opening card…</small> : step === 'details' && peer ? <>
      {cards.published && <><small>Member card</small><Print card={cards.published} username={peer.username} /><small>Sent directly to you</small></>}
      {cards.received ? <Print card={cards.received} username={peer.username} /> :
        <p>No card from @{peer.username} yet. You can share yours independently.</p>}
      {cards.sent && <>
        <small>What you shared with @{peer.username}</small>
        <Print card={cards.sent} username={home.me.username} />
        <button className="secondary" disabled={busy} onClick={() => save(null)}>Withdraw my direct copy</button>
      </>}
      {!readOnly && <button className="primary" onClick={() => setStep('edit')}>{cards.sent ? 'Edit shared card' : 'Choose what to share'}</button>}
      <button className="secondary" onClick={back}>{readOnly ? 'Back to cards & feeds' : 'Back to contacts'}</button>
    </> : step === 'review' && peer ? <>
      <p>Only @{peer.username} will receive these details. They can keep a copy, even if you withdraw the card later.</p>
      <Print card={draft} username={home.me.username} />
      <button className="primary" disabled={busy} onClick={() => save(draft)}>Share with @{peer.username}</button>
      <button className="secondary" onClick={() => setStep('edit')}>Change details</button>
    </> : <form autoComplete="off" onSubmit={e => {
      e.preventDefault()
      if (peer) setStep('review')
      else void save(draft)
    }}>
      <small>{peer ? `Remove anything you don’t want to share with @${peer.username}. Review before sending.` :
        'Changes apply to your selected audience. Copies sent directly to individual contacts stay separate.'}</small>
      <CardEditor card={draft} change={setDraft} />
      {!peer && <Audience kind="card" value={scope} change={setScope} />}
      <button className="primary" disabled={busy}>{peer ? 'Review card' : scope === 'private' ? 'Save private card' : 'Save & share card'}</button>
      {!peer && cards.mine && <button type="button" className="secondary" disabled={busy} onClick={() => save(null)}>Delete my card</button>}
    </form>}
  </Modal>
}

export function CardDialog({ peer, back, readOnly }: CardProps) {
  const { home } = useApp()
  return <CardView key={`${home.personal?.card}:${peer?.id}:${peer?.card}:${peer?.sentCard}`} peer={peer} back={back} readOnly={readOnly} />
}

function CabinPrint({ owner }: { owner?: Contact }) {
  const [result, setResult] = useState<{ username: string; received: Card } | null>()
  useEffect(() => {
    let current = true
    request(`cards/${owner?.id ?? 'badgernomad'}`).then(data => {
      if (current) setResult(owner ? { username: owner.username!, received: data.mine } : data)
    }, () => { if (current) setResult(null) })
    return () => { current = false }
  }, [owner?.id, owner?.username])
  return result?.received ? <Print card={result.received} username={result.username} /> :
    <p role="status">{result === undefined ? 'Opening card…' : 'Card unavailable. Try again later.'}</p>
}

export function CabinCard({ meet }: { meet: () => void }) {
  const { home: { me, personal } } = useApp()
  const [edit, setEdit] = useState(false)
  const cabin = personal?.cabin
  if (edit && cabin?.mine) return <CardDialog back={() => setEdit(false)} />
  return <Modal title="Barry’s Subkey card">
    {!personal?.contacts ? <>
      <p>Cards are for confirmed members. Meet a member in person to finish joining Subkey.</p>
      <button className="primary" onClick={meet}>Your invitation</button>
    </> : cabin?.mine ? <>
      {personal.card && <CabinPrint key={personal.card} owner={me} />}
      <p>{personal.cardAudience === 'members' ? 'All Subkey members can see your card here.' :
        'To share your card here with every Subkey member, review the details and choose “Public · all Subkey members”.'}</p>
      <button className="primary" onClick={() => setEdit(true)}>{personal.card ? 'Edit' : 'Create'} your Subkey card</button>
    </> : cabin?.card ? <CabinPrint key={cabin.card} /> : <p>Barry hasn’t shared a card with you here.</p>}
    {cabin?.visit && <a className="secondary" href="/lounge#room=badgernomad">Enter Barry’s Lounge →</a>}
  </Modal>
}
