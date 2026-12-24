import { dataTable, metrics, statusBadge } from './connection-data.js'

const labels = { up: 'Up', down: 'Down', pending: 'Waiting for a check', stale: 'Stale' }

export function routeHealthPanel({ request, element, icon, report }) {
  const section = element('section')
  section.id = 'route-health'
  const refresh = element('button', 'Refresh')
  refresh.className = 'text-button'
  refresh.prepend(icon('reload'))
  const status = element('p')
  status.className = 'hint'
  status.role = 'status'
  const warning = element('p')
  warning.className = 'warning'
  warning.role = 'status'
  const list = element('div')
  const totals = element('div')
  section.append(totals, refresh, status, warning, list)
  let snapshot

  async function load() {
    refresh.disabled = true
    if (!snapshot) status.textContent = 'Reading Gatus…'
    try {
      const response = await request('/route-health')
      if (!response.ok) throw new Error()
      const latest = await response.json()
      const rows = latest.checks.map(check => [
        check.name, statusBadge(element, labels[check.state], check.state), check.location || '—',
        check.lastCheck ? new Date(check.lastCheck).toLocaleString() : 'No recorded probe',
      ])
      const counts = Map.groupBy(latest.checks, check => check.state)
      const up = counts.get('up')?.length ?? 0
      const down = counts.get('down')?.length ?? 0
      totals.replaceChildren(metrics(element, [['Routes checked', latest.checks.length], ['Up', up], ['Down', down],
        ['Stale', counts.get('stale')?.length ?? 0], ['Waiting', counts.get('pending')?.length ?? 0]]))
      report(`${up} up · ${down} down · ${latest.checks.length} listed`)
      snapshot = latest
      warning.textContent = ''
      status.textContent = `Read Gatus ${new Date(snapshot.readAt).toLocaleString()}`
      list.replaceChildren(rows.length ? dataTable(element, 'Route checks', ['Route', 'Status', 'Probe', 'Last check'], rows)
        : element('p', 'Gatus has no recorded checks yet.'))
    } catch {
      if (!snapshot) status.textContent = ''
      warning.textContent = snapshot ? 'Gatus is unavailable. Showing the previous snapshot.' : 'Couldn’t read the local Gatus service.'
      report(snapshot ? 'Previous Gatus snapshot' : 'Gatus unavailable')
    } finally {
      refresh.disabled = false
    }
  }

  refresh.onclick = load
  load()
  return section
}
