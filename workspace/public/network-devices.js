const states = { on: 'Reported on', off: 'Reported off', unknown: 'Unknown' }

export function networkInventory({ request, element, icon }) {
  const section = element('section')
  section.id = 'network-inventory'
  const toolbar = element('div')
  toolbar.className = 'file-toolbar'
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Search network devices'
  search.setAttribute('aria-label', search.placeholder)
  search.autocomplete = 'off'
  const filter = element('select')
  filter.setAttribute('aria-label', 'Gateway status')
  filter.append(new Option(states.on, 'on'), new Option('All known devices', ''),
    new Option(states.off, 'off'), new Option(states.unknown, 'unknown'))
  const refresh = element('button', 'Refresh')
  refresh.className = 'text-button'
  refresh.prepend(icon('reload'))
  toolbar.append(search, filter, refresh)
  const summary = element('p', 'Checking the gateway…')
  summary.className = 'hint'
  summary.role = 'status'
  const warning = element('p')
  warning.className = 'warning'
  warning.role = 'status'
  const results = element('div')
  section.append(toolbar, summary, warning, results)
  let snapshot

  function render() {
    if (!snapshot) return
    const { devices, checked } = snapshot
    const terms = search.value.trim().toLowerCase().split(/\s+/)
    const matches = devices.filter(device => {
      const text = [device.name, device.address, device.connection].join(' ').toLowerCase()
      return (!filter.value || device.status === filter.value) && terms.every(term => text.includes(term))
    })
    const online = devices.filter(device => device.status === 'on').length
    summary.textContent = `${matches.length} of ${devices.length} known devices · ${online} reported on · Checked ${new Date(checked).toLocaleString()}`
    results.replaceChildren()
    if (!matches.length) results.append(element('p', 'No devices match this filter.'))
    for (const device of matches) {
      const row = element('div')
      row.className = 'network-device'
      const name = element('div')
      name.append(element('strong', device.name || device.address || 'Unnamed device'))
      if (device.name && device.address && device.address !== device.name) name.append(element('small', device.address))
      const connection = element('div')
      connection.append(element('span', device.connection || 'Connection type unavailable'))
      if (device.activity) connection.append(element('small', `Gateway last activity: ${device.activity}`))
      const state = element('strong', states[device.status])
      state.className = device.status === 'on' ? 'running' : 'other-state'
      row.append(name, connection, state)
      results.append(row)
    }
  }

  async function load() {
    refresh.disabled = true
    try {
      const response = await request('/network-devices')
      if (!response.ok) throw new Error()
      snapshot = await response.json()
      warning.textContent = ''
      render()
    } catch {
      if (!snapshot) summary.textContent = ''
      warning.textContent = snapshot
        ? 'Gateway check failed. Showing the previous snapshot.'
        : 'The gateway device list is unavailable. Try Refresh when the Mac is on the home network.'
    } finally {
      refresh.disabled = false
    }
  }

  refresh.onclick = load
  search.oninput = filter.onchange = render
  load()
  return section
}
