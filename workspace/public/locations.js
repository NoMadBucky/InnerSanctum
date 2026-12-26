import { checkPhoto, stillImage } from './photo-files.js'

const number = n => n.toLocaleString()
const count = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`
const time = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const normalize = text => text.normalize().toLowerCase()
const belongs = (item, alias) => !alias || (alias === 'unassigned' ? !item.projects.length : item.projects.includes(alias))
const savedOnly = item => !item.local && !item.attached
const idOf = item => item.local ? item.id : `${item.source}:${item.id}`
const hasDigest = item => item.size > 0 && /^[0-9a-f]{64}$/.test(item.sha256)
const fresh = item => !!item.checkedAt && !!(item.local || item.attached)

// Saved lists cannot attest to a new read. Size, path, title, assigned project
// and the Mac's private occurrence key can never establish equal contents.
export function copyEvidence(file, candidates) {
  const rows = []
  for (const item of candidates) {
    if (idOf(file) === idOf(item)) continue
    const both = hasDigest(file) && hasDigest(item)
    const equal = both && file.size === item.size && file.sha256 === item.sha256
    const verified = fresh(file) && fresh(item)
    if (equal) rows.push({ item, kind: verified ? 'verified' : 'historical' })
    else if (normalize(file.name) === normalize(item.name)) {
      const kind = both || file.size !== item.size ? (verified && both ? 'different' : 'conflict') : 'name'
      rows.push({ item, kind })
    }
  }
  const rank = ['verified', 'historical', 'name', 'conflict', 'different']
  return rows.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind))
}

// Assignments belong to a picker selection in this tab. Never take a project,
// a reader capability or an assertion of availability from an inventory.
export function gatheredSources(selections, groups) {
  const sources = []
  for (const { selectionId, label, kind, added, saved, observedAt, items } of selections) {
    if (!['files', 'folder', 'example'].includes(kind)) continue
    const projects = [...(groups.get(selectionId) ?? [])]
    sources.push({
      key: selectionId, label: `Gather · ${label}`, added, saved, observedAt, example: kind === 'example',
      items: items.map(({ id, name, path, size, modified, attached, sha256, checkedAt }) =>
        ({ id, name, path, size, modified, attached, sha256, checkedAt, projects, source: selectionId })),
    })
  }
  return sources
}

export function locationCount(source, alias, index) {
  if (source.key === 'mac') {
    if (!index?.checked) return { count: 0, incomplete: true }
    return alias ? index.counts[alias] : { count: index.total, incomplete: index.incomplete }
  }
  return { count: source.items.filter(item => belongs(item, alias)).length, incomplete: true }
}

function searchRecords(records, view) {
  const terms = normalize(view.query.trim()).split(/\s+/)
  const matches = records.filter(item => {
    if (view.scope === 'saved' ? !savedOnly(item) : view.scope !== 'gather' && item.source !== view.scope) return false
    if (!belongs(item, view.alias)) return false
    const path = normalize(item.path)
    return terms.every(term => path.includes(term))
  })
  const position = view.id ? matches.findIndex(item => idOf(item) === view.id) : -1
  const pages = Math.max(1, Math.ceil(matches.length / 12))
  const page = position < 0 ? Math.min(view.page, pages - 1) : Math.floor(position / 12)
  return { count: matches.length, pages, page, items: matches.slice(page * 12, page * 12 + 12) }
}

const badges = {
  verified: 'Verified match', historical: 'Saved match', name: 'Same name only',
  different: 'Different bytes', conflict: 'Different records',
}

// The standalone study injects only illustrated records, with no readers.
export function bindLocations({ panel, projects, mac, gather, request, show, element, icon, signal, universe, navigate, examples, reviewImage }) {
  const views = new Map(), groups = new Map(), checks = new Map()
  let selections = new Set()
  let sources, records, view, index, job, checking, delay, bank, rows, root
  let board, details, search, scope, results, status, pages, file, scopeInfo, summary, offline
  const sourceOf = key => sources.find(s => s.key === key)
  const projectName = alias => !alias ? 'All files' : alias === 'unassigned' ? 'Unassigned' : projects.get(alias).name
  const current = (alias, scope, id = '') => ({ alias, scope, id, page: 0, query: '' })
  function button(text, run, symbol) {
    const control = element('button', text)
    control.type = 'button'
    control.onclick = run
    if (symbol) control.prepend(icon(symbol))
    return control
  }
  function link(name, hash, symbol) {
    const control = element('a', name)
    control.href = hash
    if (symbol) control.prepend(icon(symbol))
    return control
  }
  function box(name, tag = 'div') {
    const node = element(tag)
    node.className = `loc-${name}`
    return node
  }
  function move(target) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest' })
  }
  function collect() {
    sources = examples ?? gatheredSources(gather.locations(), groups)
    records = sources.flatMap(source => source.items)
    const removed = [...selections].some(key => !sourceOf(key))
    selections = new Set(sources.map(s => s.key))
    for (const key of groups.keys()) if (!selections.has(key)) groups.delete(key)
    if (mac) sources.unshift({ key: 'mac', label: 'This Mac' })
    for (const [key, saved] of views) {
      if (saved.scope === 'gather' || saved.scope === 'saved') {
        if (removed) views.set(key, current(saved.alias, saved.scope))
      } else if (!sourceOf(saved.scope)) views.set(key, current(saved.alias, 'gather'))
    }
  }
  function choose(alias, source, id) {
    if (root && id && view.scope === source && view.id === id && file.querySelector('.loc-path')) return move(file)
    const key = alias === 'unassigned' ? '' : alias
    const next = current(alias, source, id)
    views.set(key, next)
    if (!root || key !== (view.alias === 'unassigned' ? '' : view.alias)) return navigate(key)
    view = next
    sync()
    load()
    // Native selects can fire change on every arrow press.
    if (document.activeElement !== scope) move(search)
  }
  function sync() {
    const active = Math.max(0, sources.findIndex(s => s.key === view.scope))
    bank = Math.floor(active / 3) * 3
    scope.value = view.scope
    search.value = view.query
    search.placeholder = view.scope === 'mac' ? 'Search Mac names and paths' : 'Search names and paths in this tab'
    search.setAttribute('aria-label', search.placeholder)
    offline.setAttribute('aria-pressed', String(view.scope === 'saved'))
  }
  function sourceState(source) {
    if (source.key === 'mac') return index?.checked ? index.incomplete ? 'Partial index' : 'Indexed' : 'Unknown'
    if (source.offline) return 'Offline'
    if (source.items.every(savedOnly)) return 'Saved only'
    if (source.items.some(savedOnly)) return 'Mixed'
    return source.example ? 'Example' : 'Attached'
  }
  function matrix() {
    const header = box('line')
    header.append(element('h2', 'Files by project'))
    if (sources.length > 3) {
      const nav = box('actions')
      const shift = n => {
        bank += n
        matrix()
        const next = board.querySelector(`button[aria-label="${n < 0 ? 'Previous sources' : 'Next sources'}"]:enabled`)
        ;(next ?? board.querySelector('.loc-actions button:enabled')).focus()
      }
      const prev = button('', () => shift(-3), 'arrow-left'), next = button('', () => shift(3), 'right')
      prev.setAttribute('aria-label', 'Previous sources')
      next.setAttribute('aria-label', 'Next sources')
      prev.disabled = !bank
      next.disabled = bank + 3 >= sources.length
      nav.append(prev, `${bank + 1}–${Math.min(sources.length, bank + 3)} / ${sources.length}`, next)
      header.append(nav)
    }
    const table = element('table')
    table.setAttribute('aria-label', 'Recorded file occurrences by project and source')
    const heading = table.createTHead().insertRow()
    heading.append(element('th', 'Project'))
    const columns = sources.slice(bank, bank + 3)
    for (const s of columns) {
      const name = element('th')
      name.scope = 'col'
      name.append(element('bdi', s.label), element('small', sourceState(s)))
      heading.append(name)
    }
    const body = table.createTBody()
    const order = new Set(['', view.alias, ...projects.keys(), 'unassigned'])
    for (const alias of order) {
      const row = body.insertRow()
      const name = element('th', projectName(alias))
      name.scope = 'row'
      if (view.alias === alias) row.className = 'loc-current'
      row.append(name)
      for (const s of columns) {
        const value = locationCount(s, alias, index)
        const text = !value.count && value.incomplete ? '—' : number(value.count)
        const description = text === '—' ? 'No records · coverage unknown' : `${text} recorded${value.incomplete ? ' · partial' : ''}`
        const cell = button(text, () => choose(alias, s.key))
        cell.setAttribute('aria-label', `${projectName(alias)} · ${s.label} · ${description}`)
        cell.title = description
        cell.setAttribute('aria-pressed', String(alias === view.alias && view.scope === s.key))
        if (value.count) cell.className = 'loc-populated'
        row.insertCell().append(cell)
      }
    }
    const scroll = box('matrix')
    scroll.append(table)
    const note = element('small', 'Each source counts a shared file once. Project rows can overlap. A dash means no record in partial or unknown coverage.')
    board.replaceChildren(header)
    if (columns.length) board.append(scroll, note)
    else board.append(element('p', 'Open a saved inventory or choose files in Gather photos.'))
    const total = (index?.total ?? 0) + records.length
    const n = records.filter(savedOnly).length
    summary.textContent = `${count(total, 'record')} · ${count(sources.length, 'source')} · ${number(n)} saved only`
    if (!total && mac && !index?.checked) summary.textContent = 'No inventory open'
    const wasOpen = details.open
    details.replaceChildren(element('summary', 'Coverage and access'))
    details.open = wasOpen
    if (mac) {
      const message = index?.checked ? `Mac index · ${time(index.checked)} · Eligible files only. A listing does not check access to the bytes.`
        : 'Mac index unavailable or expired. Open Files to build it.'
      details.append(element('p', message))
      if (index?.checked) {
        if (!index.linked) details.append(element('p', 'Project links unavailable. Assignments and counts are incomplete.'))
        details.append(element('p', index.roots.map(r => `${r.name}: ${!r.available ? 'unavailable' :
          r.errors ? 'partial' : number(r.count)}`).join(' · ')))
      }
      details.append(link('Open Files', '#files', 'folder'))
    }
    for (const s of columns) {
      if (s.key === 'mac') continue
      const when = s.observedAt ? `Inventory saved ${time(s.observedAt)}` : `Added ${time(s.added)}`
      details.append(element('p', `${s.label} · ${sourceState(s)} · ${when} · Selected records only`))
    }
    details.append(element('p', 'Selections can overlap the Mac index or each other. A saved list gives no current access. A byte match cannot establish an independent backup or a successful restore.'))
  }
  function assign(source) {
    const wrap = element('details')
    wrap.append(element('summary', 'Group this source by project'))
    wrap.append(element('p', `Include all ${count(source.items.length, 'record')} from ${source.label} for this tab only. No project or saved list changes.`))
    const selection = new Set(groups.get(source.key))
    const choices = box('choices')
    for (const [alias, project] of projects) {
      const label = element('label')
      const input = element('input')
      input.type = 'checkbox'
      input.checked = selection.has(alias)
      input.onchange = () => input.checked ? selection.add(alias) : selection.delete(alias)
      label.append(input, project.name)
      choices.append(label)
    }
    wrap.append(choices, button('Apply to this tab', () => {
      groups.set(source.key, selection)
      collect()
      load()
      move(search)
    }))
    return wrap
  }
  function describeScope() {
    const source = sourceOf(view.scope)
    const title = `${projectName(view.alias)} · ${scope.selectedOptions[0].text}`
    scopeInfo.replaceChildren(element('strong', title))
    if (view.scope === 'mac') {
      const partial = locationCount(source, view.alias, index).incomplete
      if (!index?.checked) {
        scopeInfo.append(element('p', 'No current Mac index. Open Files to list eligible folders, then return here.'),
          link('Open Files', '#files', 'folder'))
      } else {
        scopeInfo.append(element('small', `Index checked ${time(index.checked)}${partial ? ' · Incomplete' : ''}`))
        if (!index.linked) scopeInfo.append(element('p', 'Project links unavailable. Only folder assignments are shown.'))
      }
    } else {
      const note = view.scope === 'saved' ? 'Saved locations without attached files. Current availability is unknown.'
        : examples ? 'Fictional records · No device connection' : 'Selected records only · Searches stay in this tab'
      scopeInfo.append(element('small', note))
      if (source && !examples) scopeInfo.append(assign(source))
    }
  }
  function fact(item) {
    const source = sourceOf(item.source)
    if (item.checkedAt) return `${source.saved ? 'Reselected' : 'Read'} ${time(item.checkedAt)}`
    if (item.local) return `Listed ${time(item.checked)} · Bytes unchecked`
    if (source.offline) return `Offline · Last seen ${time(source.observedAt)}`
    if (savedOnly(item)) return `Saved ${time(source.observedAt)} · No file attached`
    return `Attached ${time(source.added)} · Bytes unchecked`
  }
  function checksum(item) {
    const block = element('details')
    block.append(element('summary', fresh(item) ? 'SHA-256 · Checked this visit' : 'SHA-256 · Saved value only'),
      element('code', item.sha256))
    return block
  }
  function stopCheck() {
    checking?.abort()
    checking = null
  }
  async function verify(item) {
    if (checking || !item.canCheck || !item.local) return
    checking = new AbortController()
    const active = checking.signal
    checks.delete(item.id)
    inspect(item, 'Reading the original on this Mac…')
    file.querySelector('button[data-check]').focus({ preventScroll: true })
    let message
    try {
      const response = await request('/library/preview', { id: item.id }, active)
      if (!response.ok || response.headers.get('Content-Type') !== item.type) throw new Error()
      // The normal, non-thumbnail preview of eligible formats returns the
      // complete original. Reuse Gather's size, read and cancellation checks.
      const sha256 = await checkPhoto({ kind: item.kind, size: item.size, file: response }, active)
      if (active.aborted) return
      if (!sha256 || item.checked !== index.checked) throw new Error()
      if (checks.size >= 64) checks.delete(checks.keys().next().value)
      checks.set(item.id, { ...item, revision: index.revision, sha256, checkedAt: new Date().toISOString() })
      message = 'Full file checked.'
    } catch {
      if (active.aborted) return
      message = 'Couldn’t verify the original. It may have changed or become unavailable. Refresh the inventory in Files.'
    }
    checking = null
    const focused = file.contains(document.activeElement)
    inspect(item, message)
    if (focused) file.querySelector('button[data-check]')?.focus({ preventScroll: true })
  }
  function comparisons(item) {
    const others = new Map([...records, ...rows.filter(row => row.local), ...checks.values()].map(row => [idOf(row), row]))
    const evidence = copyEvidence(item, others.values())
    const region = box('evidence')
    region.append(element('h3', 'Copy evidence'))
    const scope = examples ? 'Across the illustrated records.' : 'Across open Gather records, this Mac page and up to 64 Mac files checked here.'
    region.append(element('small', scope))
    if (!evidence.length) region.append(element('p', 'No matching checksums or repeated names in this view.'))
    let visible = 0
    const more = button('Show more', append)
    function append() {
      let first
      more.remove()
      for (const { item: other, kind } of evidence.slice(visible, visible + 6)) {
        const block = box('peer', 'article')
        first ??= block
        block.dataset.match = kind
        const line = box('line')
        line.append(element('strong', sourceOf(other.source).label), element('span', badges[kind]))
        block.append(line, element('code', other.path), element('small', `${fact(other)} · ${count(other.size, 'byte')}`))
        if (kind === 'historical') block.append(element('small', 'Size and SHA-256 agree. At least one checksum is historical.'))
        if (kind === 'verified') block.append(element('small', 'Equal size and full SHA-256 on both reads.'))
        if (kind === 'name') block.append(element('small', 'No byte match established.'))
        if (kind === 'conflict') block.append(element('small', 'Recorded sizes or checksums disagree.'))
        if (other.note) block.append(element('small', other.note))
        if (hasDigest(other)) block.append(checksum(other))
        region.append(block)
      }
      visible += 6
      if (visible < evidence.length) region.append(more)
      if (visible > 6 && first) {
        first.tabIndex = -1
        move(first)
      }
    }
    append()
    return region
  }
  function inspect(original, note = '') {
    file.replaceChildren()
    file.scrollTop = 0
    if (!original) {
      file.append(element('h2', 'File details'), element('p', note || 'Select a record to see its path and compare copies.'))
      return
    }
    const item = original.local ? checks.get(original.id) ?? original : original
    const source = sourceOf(item.source)
    const top = box('line')
    top.append(element('strong', source.label), button('Back to files', () => move(results.querySelector('[aria-pressed=true]') ?? search), 'arrow-left'))
    const path = element('code', (item.local ? '~/' : '') + item.path)
    path.className = 'loc-path'
    const projects = item.projects.map(projectName)
    file.append(top, element('h2', item.name), path,
      element('p', `${count(item.size, 'byte')} · ${fact(item)}`),
      element('p', projects.length ? projects.join(' · ') : 'Unassigned'))
    if (item.note) file.append(element('small', item.note))
    if (hasDigest(item)) file.append(checksum(item))
    const review = reviewImage && !source.example && stillImage(item) &&
      button('Review this image', () => reviewImage(original), 'photos')
    if (item.local) {
      const actions = box('actions')
      actions.append(button('File X-Ray', () => {
        universe.index(original.checked)
        show(original)
      }, 'info'))
      if (review) actions.append(review)
      if (item.canCheck) {
        const control = button(checking ? 'Cancel check' : item.checkedAt ? 'Check again' : 'Check bytes', () => {
          if (!checking) return verify(original)
          stopCheck()
          inspect(original, 'Check cancelled.')
          file.querySelector('[data-check]').focus({ preventScroll: true })
        }, checking ? 'close' : 'compare')
        control.dataset.check = ''
        actions.append(control)
      }
      file.append(actions, element('small', item.canCheck
        ? 'Check bytes reads this original in full and calculates SHA-256 in this tab.'
        : 'Checks require a supported original image, audio, video or font within the preview limit and 32 MiB.'))
    } else if (!examples) {
      if (savedOnly(item)) file.append(element('small', 'Use Reconnect files in Gather to check an eligible original. The saved path alone cannot open it.'))
      else if (!item.checkedAt) file.append(element('small', 'Use Check for matches in Gather to compare eligible files.'))
      const actions = box('actions')
      actions.append(link('Gather photos', '#photos=gather', 'albums'))
      if (review) actions.append(review)
      file.append(actions)
    }
    const message = element('p', note)
    message.role = 'status'
    file.append(message, comparisons(item))
  }
  function render(data) {
    rows = data.items
    view.page = data.page
    const missing = view.id && !rows.some(row => idOf(row) === view.id)
    const selected = view.id ? rows.find(row => idOf(row) === view.id) : rows[0]
    if (selected) view.id = idOf(selected)
    const pageStatus = data.count ? `${count(data.count, 'record')} · Page ${number(data.page + 1)} of ${number(data.pages)}`
      : view.scope === 'mac' && !index?.checked ? '' : 'No records in this view. Try another source or clear the search.'
    status.textContent = missing ? 'The selected record is no longer available here. Choose a record to continue.' : pageStatus
    pages.replaceChildren()
    if (data.pages > 1) {
      const jump = page => {
        view.page = page
        view.id = ''
        load()
        move(status)
      }
      const prev = button('Previous', () => jump(view.page - 1))
      const next = button('Next', () => jump(view.page + 1))
      prev.disabled = !view.page
      next.disabled = view.page === data.pages - 1
      const page = element('input')
      page.setAttribute('aria-label', 'File page')
      Object.assign(page, { type: 'number', min: 1, max: data.pages, value: view.page + 1 })
      page.onchange = () => {
        if (page.value && page.validity.valid) jump(page.valueAsNumber - 1)
        else page.value = view.page + 1
      }
      pages.append(prev, page, next)
    }
    results.replaceChildren()
    for (const item of rows) {
      const row = button('', () => {
        stopCheck()
        view.id = idOf(item)
        status.textContent = pageStatus
        for (const child of results.children) child.setAttribute('aria-pressed', String(child === row))
        inspect(item)
        move(file)
      })
      row.setAttribute('aria-pressed', String(item === selected))
      const name = element('span')
      name.append(element('strong', item.name), element('small', `${sourceOf(item.source).label} · ${item.path}`))
      row.append(name, element('small', savedOnly(item) ? 'Saved only' : count(item.size, 'byte')), icon('right'))
      results.append(row)
    }
    inspect(selected, missing ? 'The previous selection could not be resolved. No replacement was selected.' : '')
  }
  function outdated(data) {
    const stamp = universe.inventory()
    return stamp.scanning || data?.checked && (data.checked < stamp.checked ||
      data.revision != null && data.revision < stamp.revision)
  }
  function cancel() {
    clearTimeout(delay)
    job?.abort()
    stopCheck()
  }
  function load(reload = false, wait = 0) {
    cancel()
    rows = []
    results.replaceChildren()
    pages.replaceChildren()
    file.replaceChildren()
    // A local filter can cancel a pending reload. Never let it revive the
    // previous index or its matches before a replacement lookup completes.
    if (mac && reload && index !== undefined) {
      index = undefined
      matrix()
    }
    const local = view.scope !== 'mac'
    if (local && (!mac || index !== undefined)) {
      matrix()
      describeScope()
      return render(searchRecords(records, view))
    }
    status.textContent = 'Reading the existing Mac index…'
    scopeInfo.replaceChildren()
    job = new AbortController()
    const active = job.signal
    delay = setTimeout(async () => {
      let data
      try {
        // Gather names, IDs and searches never enter a Mac request, even
        // when the user switches sources while a search is debouncing.
        const input = local ? { view: 'locations', countsOnly: true } :
          { view: 'locations', alias: view.alias, query: view.query, page: view.page, ...(view.id && { id: view.id }) }
        const response = await request('/library', input, active)
        if (!response.ok) throw new Error()
        data = await response.json()
        if (active.aborted) return
        if (outdated(data)) throw new Error()
      } catch {
        if (active.aborted) return
        data = null
      }
      // A project switch within Locations can keep completed checks, but
      // only after this lookup confirms the same index and map revision.
      const prior = checks.values().next().value
      if (prior && (data?.checked !== prior.checked || data.revision == null || data.revision !== prior.revision)) checks.clear()
      index = data
      if (data) universe.cachedIndex(data)
      matrix()
      describeScope()
      if (local) render(searchRecords(records, view))
      else if (index?.checked) render({ ...index, items: index.items.map(item => ({ ...item, source: 'mac', local: true })) })
      else render({ page: 0, items: [] })
    }, wait)
  }
  function open(key) {
    collect()
    const initial = mac ? 'mac' : 'gather'
    index = undefined
    view = views.get(key) ?? current(key, initial)
    views.set(key, view)
    root = box('layout')
    root.id = 'locations'
    const intro = box('line')
    summary = element('strong')
    const actions = box('actions')
    offline = button('Find offline', () => choose('', 'saved'), 'find')
    offline.title = 'Find saved records without attached files across all projects'
    actions.append(offline)
    if (!examples) actions.append(link('Photo review', '#photos=review', 'photos'), link('Gather photos', '#photos=gather', 'albums'))
    if (mac) actions.append(button('Reload view', () => load(true), 'reload'))
    intro.append(summary, actions)
    const left = box('left')
    board = box('board')
    details = element('details')
    details.className = 'loc-coverage'
    const controls = box('filters')
    scope = element('select')
    scope.setAttribute('aria-label', 'File source')
    if (mac) scope.add(new Option('This Mac', 'mac'))
    scope.add(new Option(examples ? 'All sources' : 'All Gather sources', 'gather'))
    scope.add(new Option('Saved only', 'saved'))
    for (const source of sources) {
      if (source.key !== 'mac') scope.add(new Option(source.label, source.key))
    }
    scope.onchange = () => choose(view.alias, scope.value)
    search = element('input')
    Object.assign(search, { type: 'search', autocomplete: 'off', spellcheck: false, maxLength: 512 })
    search.oninput = () => {
      view.query = search.value
      view.page = 0
      view.id = ''
      load(false, 160)
    }
    controls.append(scope, search)
    scopeInfo = box('scope')
    const nav = box('line')
    status = element('p')
    status.role = 'status'
    status.tabIndex = -1
    pages = box('pages')
    nav.append(status, pages)
    results = box('results')
    left.append(board, details, controls, scopeInfo, nav, results)
    file = box('file', 'aside')
    file.tabIndex = -1
    file.setAttribute('aria-label', 'File location and copy evidence')
    root.append(intro, left, file)
    panel.replaceChildren(root)
    sync()
    load(true)
  }
  function leave(continuing = false) {
    cancel()
    if (!continuing) checks.clear()
    root?.remove()
    root = sources = records = view = index = rows = job = null
    board = details = search = scope = results = status = pages = file = scopeInfo = summary = offline = null
  }
  signal.addEventListener('abort', () => { leave(); views.clear(); groups.clear(); selections.clear() }, { once: true })
  function changed(rescan = false) {
    if (!root || !mac) return
    const recovered = index?.checked && index.revision == null && universe.inventory().resolved
    if (!rescan && !recovered && !outdated(index)) return
    checks.clear()
    load(true)
  }
  function inventoryChecked(stamp) {
    if (!root || !mac || !Number.isSafeInteger(stamp) || stamp < 0) return
    // A tab can become visible during navigation, before the next page
    // arrives. An unchanged stamp still belongs to the retained checks.
    const listed = index === undefined ? checks.values().next().value?.checked : index?.checked ?? 0
    if (listed === undefined || stamp > listed || stamp === 0 && listed) changed(true)
  }
  return { open, choose, leave, changed, inventoryChecked, groupsFor: id => [...(groups.get(id) ?? [])] }
}
