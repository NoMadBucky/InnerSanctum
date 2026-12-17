import { useState } from 'react'
import { CalendarDays, Check, ChevronRight, Plus } from 'lucide-react'
import { Modal, useApp } from './ui'

export function Plans({ open }: { open: (id: string) => void }) {
  const { room } = useApp()
  return <section className="panel plans">
    <div className="row between">
      <h2 className="row"><CalendarDays />Coming up</h2>
      <button className="icon" aria-label="Make plans" title="Make plans" onClick={() => open('')}><Plus /></button>
    </div>
    {room!.plans.length === 0 && <button className="hint" onClick={() => open('')}>Pick a time to get together.</button>}
    {room!.plans.map(item => {
      const date = new Date(item.startsAt)
      return <button key={item.id} className="plan" onClick={() => open(item.id)}>
        <span className="date"><span>{date.toLocaleDateString('en', { month: 'short' })}</span>{date.getDate()}</span>
        <span className="grow"><strong>{item.name}</strong>
          <small>{date.toLocaleString('en', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small></span>
        <ChevronRight size={16} />
      </button>
    })}
  </section>
}

export function PlanDialog({ id }: { id: string }) {
  const { room, run, home, busy, close } = useApp()
  const [confirm, setConfirm] = useState(false)
  if (!id) return <Modal title="Make plans">
    <form onSubmit={async e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      if (await run('plan', { name: form.get('title'), startsAt: new Date(String(form.get('start'))).toISOString(), details: form.get('details') })) close()
    }}>
      <label>What’s happening?<input name="title" required maxLength={60} placeholder="Sunday coffee" /></label>
      <label>When (your local time)<input name="start" type="datetime-local" required /></label>
      <label>Details<textarea name="details" rows={3} maxLength={500} placeholder="Where should everyone meet?" /></label>
      <button className="primary" disabled={busy}>Add to lounge</button>
    </form>
  </Modal>
  const item = room!.plans.find(p => p.id === id)
  if (!item) return <Modal title="Plans changed">This event is no longer coming up.</Modal>
  const going = item.going.some(p => p.id === home.me.id)
  return <Modal title={item.name}>
    <p>{new Date(item.startsAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}</p>
    <p className="copy">{item.details}</p>
    <small>Planned by {item.author.name}</small>
    <p>Going: {item.going.map(p => p.name).join(', ') || 'No responses yet'}</p>
    <button className={going ? 'secondary' : 'primary'} disabled={busy} aria-pressed={going}
      onClick={() => run('rsvp', { target: id })}>{going ? <><Check /> Going · Change RSVP</> : 'I’m going'}</button>
    {item.author.id === home.me.id &&
      <button className="quiet remove" onClick={async () => {
        if (!confirm) return setConfirm(true)
        if (await run('cancel', { target: id })) close()
      }}>{confirm ? 'Confirm cancellation' : 'Cancel event'}</button>}
  </Modal>
}
