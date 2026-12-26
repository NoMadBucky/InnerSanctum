import { rate, trafficPanel } from './network-devices.js'
import { inventorySummary } from './network-inventory.js'
import { conditions } from './conditions.js'
import { genealogyPanel } from './genealogy.js'

const stamp = time => new Date(time).toLocaleString()
const deviceName = device => device.name || device.address?.split(/\s*\/\s*/)[1] || device.address || 'Unnamed'
const likelyIoT = device => /nest|ring[- ]|doorbell|thermostat|sensor|hue|sonos|roomba|wemo|ecobee|tapo|kasa|shelly|smart[- ]?(plug|tv|light|switch)|chromecast|homepod|wyze|esphome|meross|roku|esp32|tuya|alexa|echo[- ]|camera/i
  .test([device.name, device.address].join(' '))

function trafficCharts(element) {
  const samples = []
  let order = 'total'
  function series() {
    const box = element('div')
    box.className = 'system-series'
    const peak = Math.max(1, ...samples.flatMap(row => [row.sending, row.receiving]))
    for (const [field, title] of [['receiving', '↓ Download'], ['sending', '↑ Upload']]) {
      const track = element('div')
      track.className = field
      track.style.gridTemplateColumns = `repeat(${samples.length}, 1fr)`
      track.setAttribute('aria-hidden', 'true')
      for (const sample of samples) {
        const bar = element('i')
        bar.style.height = `${100 * sample[field] / peak}%`
        bar.title = rate(sample[field])
        track.append(bar)
      }
      box.append(element('strong', `${title} · ${rate(samples.at(-1)[field])}`), track)
    }
    box.append(element('small', `${samples.length} ${samples.length === 1 ? 'reading' : 'readings'} · Shared scale to ${rate(peak)}`))
    return box
  }
  function ranking(rows, devices) {
    const names = new Map(devices.filter(d => d.status === 'on' && d.address)
      .map(d => [d.address.split(/\s*\/\s*/)[0], deviceName(d)]))
    const box = element('div'), list = element('div')
    const options = element('select')
    options.setAttribute('aria-label', 'Rank traffic by')
    options.append(new Option('Total traffic', 'total'), new Option('Sending', 'sending'), new Option('Receiving', 'receiving'))
    options.value = order
    function draw() {
      order = options.value
      const by = row => order === 'total' ? row.sending + row.receiving : row[order]
      const ranked = rows.filter(row => row.sending !== null && row.receiving !== null).sort((a, b) => by(b) - by(a))
      const peak = Math.max(1, ...ranked.flatMap(row => [row.sending, row.receiving]))
      list.replaceChildren(element('small', `Top ${Math.min(8, ranked.length)} of ${ranked.length} measured clients and ports`))
      for (const row of ranked.slice(0, 8)) {
        const name = names.get(row.label)
        const line = element('div')
        line.className = 'system-rates'
        line.append(element('strong', name && name !== row.label ? `${name} · ${row.label}` : row.label))
        for (const field of ['sending', 'receiving']) {
          const bar = element('i')
          bar.className = field
          bar.style.width = `${100 * row[field] / peak}%`
          line.append(element('span', `${field === 'sending' ? '↑' : '↓'} ${rate(row[field])}`), bar)
        }
        list.append(line)
      }
    }
    draw()
    options.onchange = draw
    box.append(options, list)
    return box
  }
  return {
    reset() { samples.length = 0 },
    draw(action, rows, devices) {
      if (action === 'lan') return ranking(rows, devices)
      samples.push(rows[0])
      if (samples.length > 36) samples.shift()
      return series()
    },
  }
}

export function bindSystems({ data, request, element, signal, research }) {
  const root = document.getElementById('home-systems')
  const engine = data.connections.find(item => item.inventory)
  const summary = element('small', data.networkDevices ? 'Checking gateway…' : 'Gateway disabled')
  const modes = element('div')
  modes.className = 'system-modes'
  const weather = conditions({ element, data, request, signal, onChange: () => api.onHouseUpdate?.() })
  const left = element('div'), right = element('div')
  left.className = 'system-network'
  right.className = 'system-services'
  root.append(modes, weather.panel, left, right)
  const devices = element('div'), routes = element('div'), local = element('div'), cloud = element('div')
  let snapshot, gatewayFailed = false, checking = false
  function link(label, id) {
    const a = element('a', label)
    a.href = `#connection=${id}`
    return a
  }
  function group(target, title, rows, note) {
    const list = element('div')
    list.className = 'system-list'
    const heading = element('summary', title)
    const details = element('details')
    details.open = target.querySelector('details')?.open ?? false
    if (rows.length) heading.append(element('small', ` · ${rows.length}`))
    function reveal() {
      if (!details.open || list.childElementCount) return
      for (const [name, state, detail] of rows) {
        const line = element('div')
        line.append(element('span', name), element('strong', state))
        line.dataset.state = state
        if (detail) line.append(element('small', detail))
        list.append(line)
      }
    }
    details.ontoggle = reveal
    reveal()
    const states = Map.groupBy(rows, row => row[1])
    const meter = element('span')
    meter.className = 'system-meter'
    const legend = []
    for (const [state, items] of states) {
      const segment = element('span')
      segment.dataset.state = state
      segment.style.flexGrow = items.length
      meter.append(segment)
      legend.push(`${items.length} ${state}`)
    }
    heading.append(meter, element('span', legend.join(' · ')), element('small', note))
    const issues = rows.filter(([, state]) => ['down', 'stale', 'failure', 'degraded'].includes(state))
    for (const [name, state] of issues.slice(0, 3)) {
      const warning = element('strong', `${name} · ${state}`)
      warning.className = 'system-warning'
      heading.append(warning)
    }
    details.append(heading, list)
    target.replaceChildren(details)
  }
  const api = {
    // Home Hub reuses the visible dashboard's two sources. It never fetches
    // a second inventory or starts a bandwidth sample to populate a card.
    house: () => ({ weather: weather.house(), network: snapshot, gatewayFailed, checking }),
    selectHouse: weather.selectHouse,
    checkingDevices(active) {
      checking = active
      api.onHouseUpdate?.()
    },
    show(home) {
      root.hidden = !home
      weather.show(home)
      tree?.show(home && !genealogy.hidden)
      if (home) api.refreshResearch()
    },
    open(name) {
      const target = views.find(view => view[1].toLowerCase() === name)
      if (!target) return
      select(target[0])
      target[3].focus({ preventScroll: true })
      root.scrollIntoView({ block: 'start' })
    },
    refreshResearch() {
      if (!tree || genealogy.hidden || signal.aborted) return
      const { desk, tasks } = research()
      const relevant = text => /genealog|ancestr|ancestors?|family (tree|history)|gramps|gedcom/i.test(text)
      const areas = desk.areas().filter(a => !a.paused && relevant(a.name))
      const source = tasks ? tasks.current() : null
      const available = source && !source.unavailable.includes('personal')
      const pending = available ? source.items.filter(t => t.id.startsWith('personal:') && !t.archived &&
        !['Completed', 'Failed'].includes(t.status) && relevant(t.title)) : []
      leads.replaceChildren(element('h3', 'Open research'))
      for (const area of areas) {
        const open = element('button', area.name)
        open.onclick = () => desk.showAreas(area.id)
        open.append(element('small', 'Area →'))
        leads.append(open)
      }
      for (const task of pending) {
        const open = element('button', task.title)
        open.onclick = () => tasks.open(task)
        open.append(element('small', 'Task →'))
        leads.append(open)
      }
      if (!areas.length && !pending.length) leads.append(element('p', 'No matching research in the available lists.'))
      leads.append(element('small', `Matched by title in active areas${available ? ' and open Personal tasks.' : '. Personal tasks unavailable.'}`))
    },
    devices(result, failed) {
      snapshot = result
      gatewayFailed = !!failed
      api.onHouseUpdate?.()
      if (!result) {
        summary.textContent = 'Gateway unavailable'
        devices.replaceChildren(element('p', 'No device readings available.'))
        return
      }
      const online = result.devices.filter(d => d.status === 'on')
      const smart = result.devices.filter(likelyIoT).sort((a, b) => Number(b.status === 'on') - Number(a.status === 'on'))
      const when = `${failed ? 'Refresh failed · Previous snapshot' : 'Gateway'} · ${stamp(result.checked)}`
      summary.textContent = `${failed ? 'Previous · ' : ''}${online.length} on / ${result.devices.length} known · ${new Date(result.checked).toLocaleTimeString()}`
      const meter = element('div')
      meter.className = 'system-meter'
      const legend = []
      for (const status of ['on', 'off', 'unknown']) {
        const segment = element('span')
        segment.dataset.state = status
        const n = result.devices.filter(d => d.status === status).length
        segment.style.flexGrow = n
        meter.append(segment)
        legend.push(`${n} ${status}`)
      }
      const active = element('div'), iot = element('div')
      const row = d => [deviceName(d), d.status, [d.connection, d.activity].filter(Boolean).join(' · ')]
      group(active, 'Active interfaces', online.map(row), when)
      group(iot, 'Possible IoT', smart.map(row), smart.length ? 'Estimated from gateway names. Includes previously seen devices.' : 'No recognizable device names.')
      const connections = element('div')
      const byType = Map.groupBy(online, d => /wi-?fi|wireless/i.test(d.connection) ? 'Wi-Fi' :
        /ethernet|wired/i.test(d.connection) ? 'Ethernet' : 'Other')
      for (const [label, items] of byType) {
        const lane = element('div')
        lane.className = 'system-lane'
        const dots = element('span')
        for (const item of items) {
          const dot = element('i')
          dot.title = deviceName(item)
          if (likelyIoT(item)) dot.className = 'smart'
          dots.append(dot)
        }
        lane.append(element('strong', label), dots, element('strong', items.length))
        connections.append(lane)
      }
      devices.replaceChildren(meter, element('small', legend.join(' · ')), connections,
        element('small', 'One dot per active interface · Diamonds indicate possible IoT'), active, iot)
    },
    cloud(result) {
      if (!result?.connected) {
        cloudIssues = 0
        serviceSummary()
        cloud.replaceChildren(element('h3', 'Cloudflare'), element('small', result ? 'Account disconnected' : 'Check unavailable'))
        return
      }
      cloudIssues = 0
      if (!cloud.querySelector('h3')) cloud.replaceChildren(element('h3', 'Cloudflare'))
      cloud.querySelector(':scope > small')?.remove()
      for (const [key, label] of [['tunnels', 'Tunnels'], ['pages', 'Pages deployments'], ['workers', 'Workers']]) {
        const source = result.groups[key], block = cloud.querySelector(`[data-source="${key}"]`) ?? element('div')
        block.dataset.source = key
        if (!source.error) cloudIssues += (source.items ?? []).filter(i => ['down', 'failure', 'degraded'].includes(i.state)).length
        group(block, label, (source.items ?? []).map(item => [item.name, item.state || 'listed']),
          [source.error && 'Check failed', source.partial && 'Partial', source.checked && stamp(source.checked)].filter(Boolean).join(' · '))
        if (!block.parentNode) cloud.append(block)
      }
      serviceSummary()
    },
  }
  const inventory = element('div')
  if (data.networkInventory) {
    const saved = link('', 'network-inventory')
    saved.className = 'system-inventory'
    const label = element('small')
    saved.append(element('strong', 'Network inventory'), label, element('span', 'Storage, backups & versions →'))
    modes.after(saved)
    api.inventory = summary => { label.textContent = inventorySummary(summary) }
    api.inventory(data.networkInventory)
  }
  if (data.networkDevices) {
    const refresh = element('button', 'Refresh devices')
    refresh.className = 'text-button'
    refresh.onclick = () => api.refreshDevices()
    const traffic = trafficPanel({ request, element, devices: () => snapshot?.devices ?? [], chart: trafficCharts(element) })
    traffic.prepend(element('h3', 'Bandwidth'))
    traffic.append(element('small', 'Internet rates need two readings. Allow about 90 seconds for client and port rates.'))
    inventory.append(element('h3', 'Gateway connections'), refresh, link('All devices →', 'network-devices'), devices)
    left.append(traffic, inventory)
  } else left.append(element('p', 'Gateway readings are disabled.'))
  const hosts = element('div')
  right.append(hosts)
  const status = element('small')
  let cloudIssues = 0, routeIssues = 0
  function serviceSummary() {
    const issues = cloudIssues + routeIssues
    status.textContent = issues ? `${issues} ${issues === 1 ? 'needs' : 'need'} attention` : 'Hosts and route checks'
    status.classList.toggle('attention', !!issues)
  }
  serviceSummary()
  async function load(path, target, title, render) {
    target.replaceChildren(element('p', `Checking ${title}…`))
    try {
      const response = await request(path)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (!signal.aborted) render(result)
    } catch {
      if (target === routes) {
        routeIssues = 0
        serviceSummary()
      }
      if (!signal.aborted) target.replaceChildren(element('p', `${title} unavailable.`))
    }
  }
  const check = element('button', 'Refresh containers and routes')
  check.className = 'text-button'
  async function services() {
    if (check.disabled) return
    check.disabled = true
    await Promise.all([
      engine && load('/containers', local, 'local containers', ({ containers, checked }) => {
        group(local, 'Studio · Local containers', containers.map(c => [c.name, c.state, c.ports]), stamp(checked))
      }),
      data.routeHealth && load('/route-health', routes, 'route checks', ({ checks, readAt }) => {
        const priority = ['down', 'stale', 'pending', 'up']
        checks.sort((a, b) => priority.indexOf(a.state) - priority.indexOf(b.state))
        routeIssues = checks.filter(c => ['down', 'stale'].includes(c.state)).length
        serviceSummary()
        group(routes, 'Monitored routes', checks.map(c => [c.name, c.state, c.lastCheck && stamp(c.lastCheck)]),
          `Read ${stamp(readAt)}`)
      }),
    ])
    check.disabled = false
  }
  check.onclick = services
  hosts.append(element('h3', 'Local services and routes'))
  if (engine || data.routeHealth) hosts.append(check)
  if (data.routeHealth) hosts.append(routes, link('Route checks →', 'route-health'))
  if (engine) hosts.append(local, link('Container inventory →', engine.id))
  const nas = element('small')
  hosts.append(element('h4', 'NAS'), nas)
  if (data.networkInventory) hosts.append(link('Saved storage →', 'network-inventory&view=storage'),
    link('Component versions →', 'network-inventory&view=versions'))
  const libraries = document.getElementById('home-libraries')
  function nasStatus() {
    nas.textContent = `${data.photos && !libraries.hidden ? 'Photos session open.' : 'No confirmed Photos session.'} No live NAS package check.`
  }
  const observer = new MutationObserver(nasStatus)
  observer.observe(libraries, { attributeFilter: ['hidden'] })
  nasStatus()
  if (data.cloudflare) {
    cloud.append(element('p', 'Waiting for Cloudflare…'))
    right.append(cloud)
  }
  const views = [[weather.panel, 'Conditions', weather.summary],
    [left, 'Traffic', summary], [right, 'Services', status]]
  const genealogy = element('div'), leads = element('div')
  const tree = (data.genealogy || data.gramps) ? genealogyPanel({ element, data, request, signal }) : null
  if (tree) {
    genealogy.className = 'system-genealogy'
    const sidebar = element('div')
    sidebar.className = 'tree-sidebar'
    leads.className = 'tree-research'
    sidebar.append(tree.related, leads)
    if (data.gramps) tree.panel.append(link('Gramps Web status →', 'gramps'))
    genealogy.append(tree.banner, tree.panel, sidebar)
    root.setAttribute('aria-label', 'Conditions, traffic, services and genealogy')
    root.append(genealogy)
    views.push([genealogy, 'Genealogy', element('small', data.verifiedTree)])
  }
  function select(target) {
    for (const [panel, , , button] of views) {
      panel.hidden = panel !== target
      button.setAttribute('aria-expanded', String(!panel.hidden))
    }
    if (target === right) services()
    // Only a Genealogy selection (including its deep link) can start a
    // Keychain sign-in. Returning to Home also calls show() above.
    tree?.show(target === genealogy, { openSaved: target === genealogy })
    if (target === genealogy) api.refreshResearch()
  }
  for (const [i, view] of views.entries()) {
    const [panel, name, note] = view
    const button = element('button')
    if (panel === genealogy) button.className = 'system-tree'
    panel.id = `systems-view-${i}`
    button.setAttribute('aria-controls', panel.id)
    button.append(element('strong', name), note)
    button.onclick = () => {
      select(panel.hidden ? panel : null)
      if (!data.demo && /^#(conditions|genealogy)$/.test(location.hash)) history.replaceState(null, '', '/')
    }
    modes.append(button)
    view.push(button)
  }
  select(null)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    root.replaceChildren()
  }, { once: true })
  return api
}
