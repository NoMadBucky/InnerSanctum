import { dataTable, metrics, statusBadge } from './connection-data.js'

function size(bytes) {
  if (bytes === null) return 'Unknown'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
  let unit = 0
  while (bytes >= 1024 && unit < units.length - 1) { bytes /= 1024; unit++ }
  return `${bytes.toFixed(unit === 0 ? 0 : unit < 3 ? 1 : 2)} ${units[unit]}`
}
const status = { on: 'Reported on', off: 'Reported off', unknown: 'Unknown' }
const uncertain = d => ['Unidentified', 'Vendor name only'].includes(d.role)
const records = (n, noun = 'record') => `${n} ${noun}${n === 1 ? '' : 's'}`
const matches = (query, values) => {
  const haystack = values.join(' ').toLowerCase()
  return query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word))
}

export function inventorySummary(summary) {
  if (!summary) return 'Saved inventory unavailable'
  const checked = new Date(summary.checked)
  const day = [checked.getFullYear(), checked.getMonth() + 1, checked.getDate()].map(n => String(n).padStart(2, '0')).join('-')
  return [`Saved ${checked.toLocaleDateString(undefined, { dateStyle: 'medium' })}`, `${summary.on} on / ${records(summary.records)}`,
    ...summary.space.map(s => `${size(s.free)} ${s.kind === 'nas' ? 'NAS' : 'Studio'} free${s.date === day ? '' : ` (${s.date})`}`),
  ].join(' · ')
}

export function inventoryPanel({ element, icon, request, update, networkDevices, engine, routeHealth, initialView, bookmark }) {
  const panel = element('section')
  panel.id = 'asset-register'
  const top = element('div'), nav = element('div'), content = element('div')
  top.className = 'split'
  const note = element('p')
  note.role = 'status'
  note.className = 'hint'
  const reload = element('button', 'Reload saved report')
  reload.className = 'text-button'
  reload.prepend(icon('reload'))
  top.append(note, reload)
  nav.className = 'register-nav'
  nav.role = 'group'
  nav.setAttribute('aria-label', 'Inventory views')
  panel.append(top, nav, content)
  const controller = new AbortController()
  const { signal } = controller
  const views = { Overview: overview, Equipment: equipment, Interfaces: interfaces, Storage: storage, Backups: backups, Versions: versions }
  let record, view = Object.keys(views).find(name => name.toLowerCase() === initialView) ?? 'Overview'
  function show(name, filter) {
    if (view !== name) bookmark?.(name.toLowerCase())
    view = name
    for (const button of nav.children) button.setAttribute('aria-pressed', String(button.textContent === view))
    content.replaceChildren()
    views[view](filter)
  }
  function jump(name, filter) {
    show(name, filter)
    nav.querySelector('[aria-pressed=true]').focus()
  }
  for (const name of Object.keys(views)) {
    const button = element('button', name)
    button.onclick = () => show(name)
    nav.append(button)
  }
  function hint(text) {
    const p = element('p', text)
    p.className = 'hint'
    return p
  }
  function select(label, options) {
    const node = element('select')
    node.setAttribute('aria-label', label)
    for (const [value, text] of options) node.append(new Option(text, value))
    return node
  }
  function search(label) {
    const node = element('input')
    node.type = 'search'
    node.placeholder = label
    node.setAttribute('aria-label', label)
    node.autocomplete = 'off'
    return node
  }
  function titled(primary, secondary) {
    const cell = element('div')
    cell.append(element('span', primary), element('small', secondary))
    return cell
  }
  function table(title, columns, rows) {
    const region = dataTable(element, title, columns, rows)
    // Phone layouts stack cells. Keep the real header for assistive technology.
    for (const row of region.querySelectorAll('tbody tr')) {
      for (const cell of row.cells) cell.dataset.label = columns[cell.cellIndex]
    }
    return region
  }
  function versionLink(name) {
    const count = new Set(record.versions.filter(v => v.asset === name).map(v => v.component)).size
    if (!count) return element('span', 'No records')
    const button = element('button', `${count} component${count === 1 ? '' : 's'}`)
    button.className = 'text-button'
    button.setAttribute('aria-label', `Versions for ${name}`)
    button.append(icon('right'))
    button.onclick = () => jump('Versions', name)
    return button
  }
  function capacity({ name, total, free }) {
    const line = element('div')
    line.className = 'register-capacity'
    line.append(element('strong', name))
    if (total === null) {
      line.append(statusBadge(element, 'Capacity unknown', 'stale'))
    } else {
      const used = total - free
      const meter = element('meter')
      meter.max = total
      meter.high = total * .9
      meter.optimum = 0
      meter.value = used
      if (used >= meter.high) meter.className = 'nearly-full'
      meter.setAttribute('aria-label', `${name} used space`)
      meter.setAttribute('aria-valuetext', `${size(used)} of ${size(total)} used`)
      line.append(element('span', `${size(free)} free`), meter,
        element('small', `${size(used)} used of ${size(total)} · ${(100 * used / total).toFixed(1)}% used`))
      if (used >= meter.high) line.append(statusBadge(element, '10% free or less', 'stale'))
    }
    return line
  }
  function overview() {
    const { summary, devices, equipment, storage, backups, versions } = record
    const online = devices.filter(d => d.status === 'on')
    const offline = devices.filter(d => d.status === 'off').length
    content.append(metrics(element, [
      ['Gateway records', summary.records], ['Reported on', summary.on], ['Reported off', offline],
      ['Unknown status', devices.length - summary.on - offline], ['On, role unclear', online.filter(uncertain).length],
    ]))
    const links = element('div')
    links.className = 'connection-links'
    for (const [id, label] of [[networkDevices && 'network-devices', 'Live gateway'], [engine?.id, 'Containers'],
      [routeHealth && 'route-health', 'Route checks']]) {
      if (!id) continue
      const link = element('a', label)
      link.href = `#connection=${id}`
      link.append(icon('right'))
      links.append(link)
    }
    const linksByType = Map.groupBy(online, d => d.connection)
    content.append(hint([...linksByType].map(([type, list]) => `${list.length} ${type}`).join(' · ') || 'No interfaces reported on.'),
      hint('Gateway rows count interfaces. A device can use several, and the list can include past visitors. Equipment records come from separate evidence.'), links)
    const stores = element('div')
    stores.className = 'register-stores'
    for (const store of storage) {
      const card = element('div')
      card.append(capacity(store), hint(`${store.date} · ${store.next}`))
      stores.append(card)
    }
    if (storage.length) content.append(element('h2', 'Storage at a glance'), stores)
    const alerts = element('div')
    alerts.className = 'register-links'
    for (const state of ['Not configured', 'Blocked']) {
      const items = backups.filter(b => b.state === state)
      if (!items.length) continue
      const names = items.slice(0, 3).map(b => b.name).join(', ')
      const button = element('button')
      button.append(element('strong', state), element('span', names + (items.length > 3 ? ` and ${items.length - 3} more` : '')), icon('right'))
      button.onclick = () => jump('Backups', state)
      alerts.append(button)
    }
    if (alerts.childElementCount) content.append(element('h2', 'Backup gaps'), alerts)
    const tested = backups.filter(b => b.state === 'Restore tested').length
    const installed = versions.filter(v => v.basis === 'Installed').length
    const gaps = element('div')
    gaps.className = 'register-links'
    for (const [name, detail] of [
      ['Equipment', `Models, roles and sources: ${records(equipment.length)}`],
      ['Interfaces', `Active interfaces to identify: ${online.filter(uncertain).length}`],
      ['Storage', `Sources: ${storage.length} · Capacity unknown: ${storage.filter(s => s.total === null).length}`],
      ['Backups', `${records(backups.length)} · ${tested} with a documented restore test`],
      ['Versions', `${installed} installed · ${versions.filter(v => v.basis === 'Advertised').length} advertised · ${versions.filter(v => v.basis === 'Historical').length} historical · ${versions.filter(v => v.basis === 'Unknown').length} unknown`],
    ]) {
      const button = element('button')
      button.append(element('strong', name), element('span', detail), icon('right'))
      button.onclick = () => jump(name, name === 'Interfaces' && online.some(uncertain) ? '?' : undefined)
      gaps.append(button)
    }
    content.append(element('h2', 'What’s covered'), gaps)
  }
  function equipment() {
    const query = search('Search equipment, model or role')
    const count = hint(''), results = element('div'), tools = element('div')
    tools.className = 'file-toolbar'
    count.role = 'status'
    tools.append(query)
    content.append(element('h2', 'Recorded equipment'),
      hint('Each entry describes a device or group from the cited source. The date applies to that evidence. See Interfaces for saved gateway labels and addresses.'),
      tools, count, results)
    function filter() {
      const rows = record.equipment.filter(e => matches(query.value, [e.name, e.model, e.role, e.source, e.date]))
      count.textContent = `${rows.length} of ${records(record.equipment.length, 'equipment record')}`
      results.replaceChildren(rows.length ? table('Recorded equipment',
        ['Equipment and model', 'Role', 'Evidence', 'Versions'], rows.map(e => [
          titled(e.name, e.model), e.role, titled(e.source, e.date), versionLink(e.name),
        ])) : element('p', record.equipment.length ? 'No equipment matches this search.' : 'No equipment records saved.'))
    }
    query.oninput = filter
    filter()
  }
  function interfaces(initialRole) {
    const { devices } = record
    const query = search('Search name, IP, role or ID')
    const state = select('Saved gateway status', [['on', status.on], ['', 'All records'], ['off', status.off], ['unknown', status.unknown]])
    const roles = [...new Set(devices.map(d => d.role))].sort()
    const repeated = Map.groupBy(devices.filter(d => d.name), d => d.name.toLowerCase())
    const repeats = d => repeated.get(d.name.toLowerCase())?.length > 1
    const role = select('Likely role', [['', 'All roles'], ['?', 'Needs identification'], ['*', 'Repeated labels'], ...roles.map(r => [r, r])])
    if (initialRole) role.value = initialRole
    const tools = element('div'), count = hint(''), results = element('div')
    tools.className = 'file-toolbar'
    count.role = 'status'
    tools.append(query, state, role)
    content.append(element('h2', 'Gateway interfaces'),
      hint('Roles are estimates from names. Identical labels can refer to different devices. IDs apply only to this report. Some labels or addresses are omitted.'),
      tools, count, results)
    function filter() {
      const rows = devices.filter(d => (!state.value || d.status === state.value)
        && (!role.value || (role.value === '?' ? uncertain(d) : role.value === '*' ? repeats(d) : role.value === d.role))
        && matches(query.value, [d.name, d.id, d.address, d.connection, d.role]))
      count.textContent = `${rows.length} of ${records(devices.length, 'saved record')} · ${rows.filter(repeats).length} with repeated labels · ${rows.filter(d => !d.address).length} without an IP`
      results.replaceChildren(rows.length ? table('Saved gateway interfaces',
        ['Gateway label', 'Status', 'Connection', 'Likely role'], rows.map(d => [
          titled(d.name || 'No saved label', [d.id, d.address].filter(Boolean).join(' · ')),
          statusBadge(element, status[d.status], d.status), d.connection, d.role,
        ])) : element('p', 'No saved interfaces match these filters.'))
    }
    query.oninput = state.onchange = role.onchange = filter
    filter()
  }
  function storage() {
    if (!record.storage.length) content.append(hint('No storage readings saved.'))
    for (const item of record.storage) {
      const block = element('section')
      block.className = 'register-source'
      block.append(capacity(item), hint(`${item.date} · ${item.detail}`))
      if (item.volumes.length) {
        const list = element('div')
        list.className = 'register-stores'
        for (const volume of item.volumes) {
          const card = element('div')
          card.append(item.volumes.length > 1 ? capacity(volume) : element('strong', volume.name), hint(volume.use))
          list.append(card)
        }
        block.append(list)
      }
      block.append(element('p', `Next: ${item.next}`))
      if (record.versions.some(v => v.asset === item.name)) block.append(versionLink(item.name))
      content.append(block)
    }
    if (record.review.length) content.append(element('h2', 'Space to review'),
      hint('These estimates can overlap. Allocated space and file sizes do not predict how much a cleanup would free.'),
      table('Storage review', ['Area', 'Size', 'What to check'],
        record.review.map(item => [titled(item.name, item.date), size(item.bytes), item.detail])))
  }
  function backups(selected) {
    content.append(element('h2', 'Recovery evidence'),
      hint('Each test covers the named data and date only. Confirm a separate copy and a restore before removing originals.'))
    const states = Map.groupBy(record.backups, b => b.state)
    const state = select('Recovery evidence', [['', `All records (${record.backups.length})`],
      ...Array.from(states, ([key, list]) => [key, `${key} (${list.length})`])])
    if (states.has(selected)) state.value = selected
    const results = element('div'), tools = element('div')
    tools.className = 'file-toolbar'
    tools.append(state)
    content.append(tools, results)
    function filter() {
      results.replaceChildren()
      for (const item of state.value ? states.get(state.value) : record.backups) {
        const block = element('section'), title = element('div')
        block.className = 'register-source'
        title.className = 'split'
        title.append(element('strong', item.name), statusBadge(element, item.state,
          item.state === 'Restore tested' ? 'up' : item.state === 'Local copy' ? 'unknown' : 'stale'))
        block.append(title, hint(`${item.date} · ${item.evidence}`), element('p', `Next: ${item.next}`))
        results.append(block)
      }
      if (!record.backups.length) results.append(hint('No recovery evidence saved.'))
    }
    state.onchange = filter
    filter()
  }
  function versions(selected) {
    const query = search('Search component or version')
    const models = new Map(record.equipment.map(e => [e.name, e.model]))
    const names = [...new Set(record.versions.map(v => v.asset))].sort()
    const asset = select('Equipment name', [['', 'All equipment'], ...names.map(name => [name, name])])
    if (selected) asset.value = selected
    const basis = select('Version evidence', [['', 'All evidence'], ...['Installed', 'Advertised', 'Historical', 'Unknown'].map(x => [x, x])])
    const tools = element('div'), count = hint(''), results = element('div')
    tools.className = 'file-toolbar'
    count.role = 'status'
    tools.append(query, asset, basis)
    content.append(element('h2', 'Firmware and software'),
      hint('Installed versions were read on the host. Advertisements come from the device. Historical versions need a fresh check.'),
      tools, count, results)
    function filter() {
      const rows = record.versions.filter(v => (!basis.value || basis.value === v.basis)
        && (!asset.value || asset.value === v.asset)
        && matches(query.value, [v.asset, models.get(v.asset), v.component, v.version, v.basis, v.source, v.date]))
      count.textContent = `${rows.length} of ${records(record.versions.length, 'component record')}`
      results.replaceChildren(rows.length ? table('Component versions',
        ['Device and component', 'Version', 'Evidence', 'Source'], rows.map(v => [
          titled(v.asset, v.component), v.version ?? 'Unknown',
          statusBadge(element, v.basis, v.basis === 'Historical' ? 'stale' : v.basis === 'Installed' ? 'up' : 'unknown'),
          titled(v.source, v.date),
        ])) : element('p', 'No components match these filters.'))
    }
    query.oninput = asset.onchange = basis.onchange = filter
    filter()
  }
  async function load() {
    if (reload.disabled || signal.aborted) return
    reload.disabled = nav.hidden = true
    record = undefined
    content.replaceChildren()
    note.textContent = 'Opening the saved inventory…'
    try {
      const response = await request('/network-inventory', {}, signal)
      if (!response.ok) throw new Error()
      const report = await response.json()
      if (signal.aborted) return
      record = report
      update(record.summary)
      note.textContent = `Gateway snapshot · ${new Date(record.summary.checked).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'long' })}`
      nav.hidden = false
      show(view)
    } catch {
      if (signal.aborted) return
      record = undefined
      nav.hidden = true
      content.replaceChildren()
      update(null)
      note.textContent = 'Saved inventory unavailable. Check the report and its access settings on the Mac.'
    } finally {
      reload.disabled = false
    }
  }
  reload.onclick = load
  load()
  return {
    panel,
    close() {
      controller.abort()
      record = undefined
      content.replaceChildren()
      panel.remove()
    },
  }
}
