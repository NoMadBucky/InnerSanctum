import { useState } from 'react'
import { request } from './api'
import { useApp } from './ui'

function size(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${Math.floor(bytes / 1000)} KB`
  return `${Math.floor(bytes / 10_000) / 100} MB`
}

function PilotUsage() {
  const { setError } = useApp()
  const [report, setReport] = useState<{ imageBytes: number; recordBytes: number; cardBytes: number; mailBytes: number; databaseBytes?: number }>()
  const [loading, setLoading] = useState(false)
  async function check() {
    setLoading(true)
    try { setReport(await request('hosting')) }
    catch { setError('Couldn’t check pilot storage.') }
    finally { setLoading(false) }
  }
  return <>
    <button className="secondary" disabled={loading} onClick={check}>Check pilot storage</button>
    {report && <small role="status">
      {report.databaseBytes !== undefined && `Total database: ${size(report.databaseBytes)}. `}
      Images: {size(report.imageBytes)} · Lounge records: {size(report.recordBytes)} · Cards: {size(report.cardBytes)} · Waiting mail: {size(report.mailBytes)}
    </small>}
  </>
}

export function HostedSpace({ details = false }: { details?: boolean }) {
  const { home, busy, run } = useApp()
  const [confirm, setConfirm] = useState(false)
  const storage = home.personal?.storage
  if (!storage) return null
  const { used, limit, lounge, cards, mail, former } = storage
  const label = `Hosted space · ${size(Math.max(0, limit - used))} of ${size(limit)} left`
  if (!details) return <small>{label}</small>
  return <details>
    <summary>{label}</summary>
    <div className="stack encounter">
      <meter aria-label="Hosted space used" value={used} max={limit} high={limit * .9} />
      <small>All lounges: {size(lounge)} · Cards: {size(cards)} · Outgoing Sonic mail: {size(mail)}</small>
      <small>Delete posts or withdraw waiting mail to free space. Pickup also frees space. Mail kept on your device doesn’t count.</small>
      {former > 0 && <>
        <small>{size(former)} in lounges you can no longer visit. Removing your contributions there also deletes replies to your posts.</small>
        {confirm ? <div className="row">
          <button className="danger" disabled={busy} onClick={async () => {
            if (await run('clear-former')) setConfirm(false)
          }}>Confirm removal</button>
          <button className="secondary" onClick={() => setConfirm(false)}>Cancel</button>
        </div> : <button className="secondary" onClick={() => setConfirm(true)}>Remove my contributions in former lounges</button>}
      </>}
      {home.personal?.canCheckHosting && <PilotUsage />}
    </div>
  </details>
}
