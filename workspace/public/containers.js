import { metrics } from './connection-data.js'

export function inventory({ request, element, icon, report }) {
  const section = element('section')
  section.id = 'inventory'
  const toolbar = element('div')
  toolbar.className = 'file-toolbar'
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Search containers, images or ports'
  search.setAttribute('aria-label', 'Search containers')
  search.autocomplete = 'off'
  const states = element('select')
  states.setAttribute('aria-label', 'Container state')
  const refresh = element('button', 'Refresh')
  refresh.className = 'text-button'
  refresh.prepend(icon('reload'))
  const summary = element('p')
  summary.className = 'hint'
  summary.role = 'status'
  const warning = element('p')
  warning.className = 'warning'
  warning.role = 'status'
  const groups = element('div')
  toolbar.append(search, states, refresh)
  const totals = element('div')
  section.append(element('h2', 'Containers on this Mac'), totals, toolbar, summary, warning, groups)
  let snapshot

  function render() {
    if (!snapshot) return
    const { containers, checked } = snapshot
    const terms = search.value.trim().toLowerCase().split(/\s+/)
    const matches = containers.filter(item => {
      const text = Object.values(item).join(' ').toLowerCase()
      return (!states.value || states.value === item.state) && terms.every(term => text.includes(term))
    })
    const running = containers.filter(item => item.state === 'running').length
    summary.textContent = `${matches.length} of ${containers.length} containers · ${running} running · Checked ${new Date(checked).toLocaleString()}`
    groups.replaceChildren()
    if (!matches.length) groups.append(element('p', containers.length ? 'No containers match.' : 'No local containers found.'))
    for (const [group, rows] of Map.groupBy(matches, item => item.group)) {
      const heading = element('h3', group || 'Standalone')
      heading.append(element('small', ` · ${rows.length}`))
      groups.append(heading)
      for (const item of rows) {
        const row = element('div')
        row.className = 'container-entry'
        const name = element('div')
        name.append(element('strong', item.name), element('small', [item.service, item.id].filter(Boolean).join(' · ')))
        const image = element('div')
        image.append(element('span', item.image), element('small', item.ports || 'No listed ports'))
        const state = element('div')
        const badge = element('strong', item.state)
        badge.className = item.state === 'running' ? 'running' : 'other-state'
        state.append(badge, element('small', item.status))
        row.append(name, image, state)
        groups.append(row)
      }
    }
  }
  async function load() {
    refresh.disabled = true
    warning.textContent = ''
    if (!snapshot) summary.textContent = 'Checking local containers…'
    try {
      const response = await request('/containers')
      if (!response.ok) throw new Error()
      snapshot = await response.json()
      const running = snapshot.containers.filter(item => item.state === 'running').length
      totals.replaceChildren(metrics(element, [['Containers', snapshot.containers.length], ['Running', running],
        ['Other states', snapshot.containers.length - running]]))
      report(`${running} running · ${snapshot.containers.length} total`)
      const selected = states.value
      const options = [...new Set(snapshot.containers.map(item => item.state))].sort()
      states.replaceChildren(new Option('All states', ''), ...options.map(name => new Option(name, name)))
      if (options.includes(selected)) states.value = selected
      render()
    } catch {
      if (!snapshot) summary.textContent = ''
      warning.textContent = 'Couldn’t reach the local container engine.' + (snapshot ? ' Showing the previous check.' : ' Try Refresh when it’s running.')
      report(snapshot ? 'Previous container snapshot' : 'Container engine unavailable')
    } finally {
      refresh.disabled = false
    }
  }
  refresh.onclick = load
  search.oninput = states.onchange = render
  load()
  return section
}
