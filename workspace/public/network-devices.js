import { dataTable, metrics, statusBadge } from './connection-data.js'

const states = { on: 'Reported on', off: 'Reported off', unknown: 'Unknown' }
const interfaceCount = n => `${n} interface${n === 1 ? '' : 's'}`

export function rate(bits) {
  if (bits === null) return '—'
  const scale = bits >= 1e9 ? 3 : bits >= 1e6 ? 2 : bits >= 1e3 ? 1 : 0
  return `${Number((bits / 1000 ** scale).toPrecision(3))} ${['bps', 'Kbps', 'Mbps', 'Gbps'][scale]}`
}

export function trafficPanel({ request, element, devices, chart }) {
  const panel = element('section')
  const toggle = element('button', 'Start live traffic')
  toggle.className = 'text-button'
  const body = element('div')
  panel.append(toggle, body)
  let controller

  function stop() {
    controller?.abort()
    controller = undefined
    toggle.textContent = 'Start live traffic'
    body.replaceChildren()
    chart?.reset()
  }

  async function poll(action, output, signal) {
    const internet = action === 'internet'
    let delay = 5000
    try {
      const response = await request('/network-devices', { action }, signal)
      if (!response.ok) throw new Error()
      const { checked, rows, seconds } = await response.json()
      if (signal.aborted) return
      const stamp = new Date(checked).toLocaleTimeString()
      const note = element('p', `${internet ? 'Internet' : 'Local network'} · ${stamp}` +
        (seconds ? ` · ${seconds}s average` : '') +
        (rows.some(row => row.sending === null) ? ' · Waiting for a second reading where shown as —' : ''))
      note.className = 'hint'
      if (chart) {
        output.replaceChildren(note, chart.draw(action, rows, devices()))
      } else if (internet) {
        output.replaceChildren(note, metrics(element, [
          ['Download', rate(rows[0].receiving)], ['Upload', rate(rows[0].sending)],
        ]))
      } else {
        const names = new Map()
        for (const device of devices()) {
          if (device.status !== 'on') continue
          const [ip, alias] = device.address?.split(/\s*\/\s*/) ?? []
          names.set(ip, device.name || alias)
        }
        output.replaceChildren(note, dataTable(element, 'Live traffic',
          ['Wi-Fi device or port', 'Sending', 'Receiving'], rows.map(({ label, sending, receiving }) => {
            const name = names.get(label)
            return [name ? `${name} · ${label}` : label, rate(sending), rate(receiving)]
          })))
      }
    } catch {
      if (signal.aborted) return
      delay = 30000
      output.replaceChildren(element('p', `${internet ? 'Internet' : 'Wi-Fi client and Ethernet port'} counters unavailable. Retrying in 30 seconds.`))
    }
    if (!signal.aborted) setTimeout(() => {
      if (!signal.aborted) poll(action, output, signal)
    }, delay)
  }

  toggle.onclick = () => {
    if (controller) return stop()
    controller = new AbortController()
    const { signal } = controller
    toggle.textContent = 'Stop live traffic'
    const internet = element('div', 'Checking internet traffic…')
    const lan = element('div', 'Checking devices and ports… Allow about 90 seconds for the first rates.')
    const hint = element('p', 'Local rates include transfers within the home. Each Ethernet port combines all devices behind it.')
    hint.className = 'hint'
    body.append(internet, hint, lan)
    if (!chart) body.append(element('h3', 'Device list'))
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
    window.addEventListener('pagehide', stop, { signal })
    const observer = new MutationObserver(() => {
      if (!panel.isConnected || panel.closest('[hidden]')) stop()
    })
    for (let node = panel; node; node = node.parentElement) {
      observer.observe(node, { childList: true, attributeFilter: ['hidden'] })
    }
    signal.addEventListener('abort', () => observer.disconnect())
    poll('internet', internet, signal)
    poll('lan', lan, signal)
  }
  return panel
}

export function networkInventory({ request, element, icon, report, dashboard }) {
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
  filter.append(new Option(states.on, 'on'), new Option('All interfaces', ''),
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
  const totals = element('div')
  let snapshot
  const traffic = trafficPanel({ request, element, devices: () => snapshot?.devices ?? [] })
  section.append(traffic, totals, toolbar, summary, warning, results)

  function render() {
    if (!snapshot) return
    const { devices, checked } = snapshot
    const terms = search.value.trim().toLowerCase().split(/\s+/)
    const matches = devices.filter(device => {
      const text = [device.name, device.address, device.connection].join(' ').toLowerCase()
      return (!filter.value || device.status === filter.value) && terms.every(term => text.includes(term))
    })
    summary.textContent = `${matches.length} of ${interfaceCount(devices.length)} · Checked ${new Date(checked).toLocaleString()}`
    const rows = matches.map(device => {
      const name = element('div')
      name.append(element('strong', device.name || device.address || 'Unnamed device'))
      if (device.name && device.address && device.address !== device.name) name.append(element('small', device.address))
      return [name, statusBadge(element, states[device.status], device.status), device.connection || '—', device.activity || '—']
    })
    results.replaceChildren(rows.length ? dataTable(element, 'Network devices',
      ['Device', 'Gateway status', 'Connection', 'Last activity'], rows) : element('p', 'No devices match this filter.'))
  }

  async function load(signal) {
    if (refresh.disabled || signal?.aborted) return
    refresh.disabled = true
    dashboard?.checkingDevices?.(true)
    try {
      const response = await request('/network-devices', {}, signal)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal?.aborted) return
      snapshot = result
      dashboard?.devices(snapshot)
      const counts = Map.groupBy(snapshot.devices, device => device.status)
      const online = counts.get('on')?.length ?? 0
      totals.replaceChildren(metrics(element, [['Gateway records', snapshot.devices.length], ['Reported on', online],
        ['Reported off', counts.get('off')?.length ?? 0], ['Unknown', counts.get('unknown')?.length ?? 0]]))
      report(`${online} on · ${interfaceCount(snapshot.devices.length)}`)
      warning.textContent = ''
      render()
    } catch {
      if (signal?.aborted) return
      dashboard?.devices(snapshot, true)
      if (!snapshot) summary.textContent = ''
      warning.textContent = snapshot
        ? 'Gateway check failed. Showing the previous snapshot.'
        : 'The gateway device list is unavailable. Try Refresh when the Mac is on the home network.'
      report(snapshot ? 'Previous gateway snapshot' : 'Gateway unavailable')
    } finally {
      refresh.disabled = false
      dashboard?.checkingDevices?.(false)
    }
  }

  refresh.onclick = () => load()
  if (dashboard) dashboard.refreshDevices = load
  search.oninput = filter.onchange = render
  load()
  return section
}
