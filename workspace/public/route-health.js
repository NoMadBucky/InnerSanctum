const labels = { up: 'Up', down: 'Down', pending: 'Waiting for a check', stale: 'Stale' }

export function routeHealthPanel({ request, element, icon }) {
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
  section.append(refresh, status, warning, list)
  let snapshot

  async function load() {
    refresh.disabled = true
    if (!snapshot) status.textContent = 'Reading Gatus…'
    try {
      const response = await request('/route-health')
      if (!response.ok) throw new Error()
      const latest = await response.json()
      const rows = latest.checks.map(check => {
        const row = element('article')
        const heading = element('div')
        heading.className = 'split'
        heading.append(element('strong', check.name), element('span', labels[check.state]))
        row.append(heading, element('small', [check.location, check.lastCheck
          ? `Probed ${new Date(check.lastCheck).toLocaleString()}` : 'No recorded probe'].filter(Boolean).join(' · ')))
        return row
      })
      snapshot = latest
      warning.textContent = ''
      status.textContent = `Read Gatus ${new Date(snapshot.readAt).toLocaleString()}`
      list.replaceChildren(...(rows.length ? rows : [element('p', 'Gatus has no recorded checks yet.')]))
    } catch {
      if (!snapshot) status.textContent = ''
      warning.textContent = snapshot ? 'Gatus is unavailable. Showing the previous snapshot.' : 'Couldn’t read the local Gatus service.'
    } finally {
      refresh.disabled = false
    }
  }

  refresh.onclick = load
  load()
  return section
}
