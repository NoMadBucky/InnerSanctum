import { inventory } from './containers.js'
import { networkInventory } from './network-devices.js'
import { inventoryPanel, inventorySummary } from './network-inventory.js'
import { routeHealthPanel } from './route-health.js'
import { packetDiagnosticsPanel } from './packet-diagnostics.js'

const $ = selector => document.querySelector(selector)
const kinds = { operation: 'Operations', host: 'Shared host', checkout: 'Shared checkout', component: 'Components' }
const relations = { requires: 'Hosting requirements', used: 'Recorded use' }
const shared = item => item.kind === 'host' || item.kind === 'checkout'
const title = item => item.kind === 'checkout' ? item.name.replace(/^\.\.\//, '') : item.name

export function bindConnections({ data, projects, element, icon, show, projectLink, request, dashboard, signal }) {
  const search = $('#connection-search')
  const filters = $('#connection-filters')
  const results = $('#connection-results')
  const registry = data.files.find(file => file.path === data.registryPath)
  const engine = data.connections.find(item => item.inventory)
  const reports = new Map()
  const report = id => text => {
    reports.set(id, text)
    for (const label of results.querySelectorAll('[data-report]')) {
      if (label.dataset.report === id) label.textContent = text
    }
  }
  const network = data.networkDevices ? {
    id: 'network-devices', kind: 'operation', name: 'Network Devices', entries: [],
    detail: 'Wi-Fi and wired devices, live traffic and internet bandwidth.',
  } : null
  const networkPanel = network && networkInventory({ request, element, icon, report: report(network.id), dashboard })
  const register = data.networkInventory && {
    id: 'network-inventory', kind: 'operation', name: 'Network inventory', entries: [],
    detail: 'Saved equipment, storage, backup checks and component versions.',
  }
  let saved
  function leave() {
    saved?.close()
    saved = undefined
  }
  signal.addEventListener('abort', leave, { once: true })
  if (register) {
    report(register.id)(inventorySummary(data.networkInventory))
    if (networkPanel) {
      const link = element('a', 'Saved network inventory')
      link.className = 'map-link'
      link.href = `#connection=${register.id}`
      link.append(icon('right'))
      networkPanel.prepend(link)
    }
  }
  const routeHealth = data.routeHealth ? {
    id: 'route-health', kind: 'operation', name: 'Route Health', entries: [],
    detail: 'Recent Gatus checks for selected hosted routes.',
  } : null
  let healthPanel
  const gramps = data.gramps ? {
    id: 'gramps', kind: 'operation', name: 'Gramps Web', entries: [],
    detail: 'Check the genealogy service on the host Mac.',
  } : null
  const packetDiagnostics = {
    id: 'packet-diagnostics', kind: 'operation', name: 'Packet Diagnostics', entries: [],
    detail: 'Open a Wireshark packet summary in this tab.',
  }
  let packetPanel
  if (engine) {
    $('#open-containers').hidden = false
    $('#open-containers').href = `#connection=${engine.id}`
  }
  $('#read-registry').onclick = () => show(registry)
  let filter = 'all'

  const parts = data.projects.flatMap(project => project.components.map(part => ({
    ...part, kind: 'component', project,
  })))
  const related = project => data.connections.filter(item => item.entries.some(entry => entry.alias === project.alias))
  const partName = entry => projects.get(entry.alias).components.find(part => part.key === entry.component)?.name
  const linkTo = item => {
    const link = element('a')
    link.href = `#connection=${item.id}`
    return link
  }
  function terms(project) {
    return [...project.components.flatMap(part => [part.name, part.detail]), ...related(project).map(item => item.name)]
  }

  function forProject(project) {
    const links = related(project)
    const list = $('#project-parts')
    list.replaceChildren()
    for (const part of project.components) {
      const row = element('div')
      const info = element('div')
      info.append(element('h3', part.name), element('p', part.detail))
      row.append(info)
      const uses = element('div')
      uses.className = 'connection-links'
      for (const [relation, label] of Object.entries(relations)) {
        const items = links.filter(item => item.entries.some(entry =>
          entry.alias === project.alias && entry.component === part.key && entry.relation === relation))
        if (!items.length) continue
        uses.append(element('small', `${label} · ${project.date}`))
        for (const item of items) {
          const link = linkTo(item)
          link.append(item.name, icon('right'))
          uses.append(link)
        }
      }
      if (uses.childElementCount) row.append(uses)
      list.append(row)
    }
    const locations = $('#shared-locations')
    locations.replaceChildren()
    for (const item of links.filter(shared)) {
      const link = linkTo(item)
      const others = item.entries.length - 1
      link.append(element('small', kinds[item.kind]), element('strong', title(item)),
        element('span', `${others} other project${others === 1 ? '' : 's'}`), icon('right'))
      locations.append(link)
    }
    $('#project-connections').hidden = !list.childElementCount && !locations.childElementCount
  }

  function matches(item, query) {
    const words = [item.name, kinds[item.kind]]
    if (item.inventory) words.push('containers compose')
    if (item === network) words.push(item.detail, 'LAN router')
    if (item === register) words.push(item.detail, 'assets firmware NAS Synology Time Machine AirPort Time Capsule disks backups recovery')
    if (item === routeHealth) words.push(item.detail, 'uptime')
    if (item === gramps) words.push(item.detail)
    if (item === packetDiagnostics) words.push(item.detail, 'network traffic capture')
    if (item.project) words.push(item.project.name, item.project.alias, item.detail)
    else for (const entry of item.entries) {
      words.push(entry.alias, projects.get(entry.alias).name, partName(entry),
        relations[entry.relation], entry.detail, entry.date)
    }
    const text = words.join(' ').toLowerCase()
    return query.every(term => text.includes(term))
  }

  function card(item) {
    const link = item.project ? projectLink(item.project) : linkTo(item)
    const top = element('div')
    const aliases = new Set(item.entries?.map(entry => entry.alias))
    const label = item.project?.name ?? (shared(item) ? kinds[item.kind]
      : `${aliases.size} project${aliases.size === 1 ? '' : 's'}`)
    top.append(element('small', item === routeHealth ? 'Service monitoring' : item === packetDiagnostics ? 'Offline diagnostics'
      : item.inventory || item === network ? 'Local inventory' : label), icon('right'))
    const description = item.detail ?? [...aliases].map(alias => projects.get(alias).name).join(' · ')
    link.append(top, element('h3', title(item)), element('p', item.inventory ? 'All running and stopped containers' : description))
    return link
  }

  function dataCard(item) {
    const link = linkTo(item)
    const reading = element('strong', reports.get(item.id) ?? (item === network ? 'Checking gateway…' : 'Open to view'))
    reading.dataset.report = item.id
    reading.className = 'connection-reading'
    link.append(element('h3', item === engine ? 'Containers' : item.name), reading,
      element('p', item.detail ?? 'Running and stopped containers on this Mac'))
    return link
  }

  function index() {
    const query = search.value.trim().toLowerCase().split(/\s+/)
    results.replaceChildren()
    const localData = [register, network, routeHealth, engine, packetDiagnostics, gramps].filter(Boolean)
    const groups = [
      ['operation', 'Monitoring and inventory', localData, dataCard],
      ['operation', 'Recorded operations', data.connections.filter(item => item.kind === 'operation' && item !== engine)],
      ['shared', 'Shared locations', data.connections.filter(shared)],
      ['component', 'Components', parts],
    ]
    for (const [kind, name, items, renderCard = card] of groups) {
      if (filter !== 'all' && filter !== kind) continue
      const hits = items.filter(item => matches(item, query))
      if (!hits.length) continue
      const heading = element('h2', name)
      heading.append(element('small', String(hits.length)))
      const grid = element('div')
      grid.className = 'connection-grid'
      grid.append(...hits.map(renderCard))
      results.append(heading, grid)
    }
    if (!results.childElementCount) results.append(element('p', 'No connections match this search and filter.'))
  }
  search.oninput = index
  for (const button of filters.querySelectorAll('button')) {
    button.onclick = () => {
      filter = button.dataset.kind
      for (const option of filters.querySelectorAll('button')) option.setAttribute('aria-pressed', String(option === button))
      index()
    }
  }

  function detail(item) {
    const isShared = shared(item)
    const heading = element('h2', isShared ? 'Projects here' : 'Projects and components')
    results.replaceChildren(heading)
    if (item.inventory) {
      results.prepend(inventory({ request, element, icon, report: report(item.id) }))
      heading.textContent = 'Recorded project requirements'
      heading.hidden = !item.entries.length
    }
    for (const entry of item.entries) {
      const project = projects.get(entry.alias)
      const row = element('article')
      const link = projectLink(project)
      link.append(project.name, icon('right'))
      const top = element('div')
      top.className = 'split'
      top.append(link, element('small', isShared ? 'Registry · Routing' : entry.date))
      row.append(top)
      if (isShared) {
        row.append(element('code', entry.detail))
      } else {
        const scope = element('p')
        scope.append(element('strong', `${partName(entry)} · ${relations[entry.relation]}`), element('br'), entry.detail)
        const evidence = element('details')
        evidence.append(element('summary', 'Read registry evidence'), element('p', project.note))
        row.append(scope, evidence)
      }
      results.append(row)
    }
  }

  function open(id, initialView) {
    leave()
    const item = [register, network, routeHealth, packetDiagnostics, gramps, ...data.connections].find(entry => entry && entry.id === id)
    const back = $('#connections-back')
    back.href = item ? '#connections' : '#library'
    back.replaceChildren(icon('arrow-left'), item ? 'All connections' : 'Library')
    search.closest('label').hidden = filters.hidden = !!item
    $('#connections-title').textContent = item ? title(item) : 'Connections'
    const intro = $('#connection-intro')
    if (!item) {
      intro.textContent = id
        ? 'This connection is missing from the current catalog. Search the available connections below.'
        : 'Find projects by component, operating requirement or shared location. Dates come from the registry.'
      index()
    } else if (item === gramps) {
      intro.textContent = (data.genealogyKeychain ? 'Open Genealogy to use your saved Mac Keychain sign-in. ' : '') +
        'The full Gramps Web app runs on the Mac. It has its own sign-in and stays signed in when you lock this dashboard.'
      const status = element('p')
      status.role = 'status'
      const link = element('a')
      const refresh = element('button', 'Check again')
      refresh.className = 'text-button'
      refresh.prepend(icon('reload'))
      const tree = element('a', 'Open Genealogy')
      tree.href = '#genealogy'
      const actions = element('div')
      actions.className = 'connection-links'
      actions.append(tree, link, refresh)
      results.replaceChildren(status, actions)
      refresh.onclick = async () => {
        refresh.disabled = tree.hidden = link.hidden = true
        link.removeAttribute('href')
        status.textContent = 'Checking Gramps Web…'
        try {
          const response = await request('/gramps')
          if (!response.ok) throw new Error()
          const { address } = await response.json()
          if (address) {
            link.textContent = 'Open Gramps Web'
            link.href = address
            link.target = '_blank'
            link.rel = 'noopener noreferrer'
          }
          tree.hidden = !data.genealogy
          link.hidden = !link.hasAttribute('href')
          status.textContent = 'Gramps Web is available on the host Mac.'
        } catch {
          status.textContent = 'Gramps Web unavailable. Check that the service is running on the host Mac.'
        } finally {
          refresh.disabled = false
        }
      }
      refresh.click()
    } else if (item === register) {
      intro.textContent = 'Saved observations from the Mac. Reload reads the private report without contacting any equipment.'
      saved = inventoryPanel({ element, icon, request, initialView, networkDevices: data.networkDevices, engine, routeHealth: data.routeHealth,
        bookmark(view) {
          // Only a fixed view name goes into browser history. Search terms,
          // device labels and selected equipment stay inside the panel.
          const hash = `#connection=${register.id}${view === 'overview' ? '' : `&view=${view}`}`
          if (location.hash !== hash) history.replaceState(history.state, '', hash)
        },
        update(summary) {
          report(register.id)(inventorySummary(summary))
          dashboard.inventory(summary)
        } })
      results.replaceChildren(saved.panel)
    } else if (item === network) {
      intro.textContent = 'The gateway lists current and previously seen interfaces. A device may have several entries. These readings do not identify the services it runs.'
      results.replaceChildren(networkPanel)
    } else if (item === routeHealth) {
      intro.textContent = 'Gatus checks selected routes independently. Refresh reads its latest results without starting a probe.'
      healthPanel ??= routeHealthPanel({ request, element, icon, report: report(item.id) })
      results.replaceChildren(healthPanel)
    } else if (item === packetDiagnostics) {
      intro.textContent = 'Choose a JSON summary from a saved capture. The browser opens it locally, without uploading it.'
      packetPanel ??= packetDiagnosticsPanel({ element, report: report(item.id) })
      results.replaceChildren(packetPanel)
    } else {
      intro.textContent = item.inventory
        ? 'Read-only inventory by Compose group. Container state comes from this Mac. Project requirements below come from the registry.'
        : shared(item)
        ? `${kinds[item.kind]} · A shared location alone doesn’t establish an operating dependency.`
        : 'These records describe past observations and requirements. Current availability hasn’t been checked.'
      detail(item)
    }
  }
  function reset() {
    filter = 'all'
    search.value = ''
    for (const button of filters.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.kind === filter))
    results.replaceChildren()
  }
  return { terms, forProject, open, reset, leave }
}
