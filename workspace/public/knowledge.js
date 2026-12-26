import { exampleGraph } from './knowledge-example.js'
import { knowledgeScene } from './knowledge-scene.js'

const inks = ['#ffc774', '#53e5d9', '#a1e387', '#bfabff', '#ff9185', '#73baff', '#f4a9d7', '#f0e592']
const evidence = {
  Markdown: 'Markdown', resource: 'Resource', 'sources[].resource': 'Source', computation: 'Computation',
  'executor.resource': 'Executor', 'attester.resource': 'Attester', superseded_by: 'Superseded by',
}
const quantity = (n, noun) => `${n.toLocaleString()} ${noun}${n === 1 ? '' : 's'}`
const alphabetical = (a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
const byDegree = (a, b) => b.neighbors.size - a.neighbors.size || alphabetical(a, b)
const searchable = text => text.normalize('NFC').toLowerCase()
const maxPoints = 1500, maxLinks = 3000

// Keep the complete index separate from the mutable subset given to D3.
export function indexConcepts({ nodes, links, archive }) {
  const types = new Map(), byId = new Map(), titles = new Map()
  for (const item of nodes) {
    if (!types.has(item.type)) {
      const i = types.size
      types.set(item.type, { name: item.type, color: inks[i] ?? `hsl(${(137.5 * i) % 360}, 80%, 74%)`, count: 0 })
    }
    const type = types.get(item.type)
    type.count++
    const title = searchable(item.title)
    const record = item.archive
    const fields = [title, item.type, item.description, ...item.tags]
    if (!item.virtual) fields.push(`/${item.id}.md`)
    if (record) fields.push(record.id, record.source, record.group, record.kind, record.title, record.date,
      record.journal ? 'journal' : '', ...(record.tags ?? []), ...(record.aliases ?? []))
    const node = { ...item, color: type.color, incoming: [], outgoing: [], neighbors: new Set(),
      search: searchable(fields.join(' ')) }
    if (titles.has(title)) node.duplicateTitle = titles.get(title).duplicateTitle = true
    titles.set(title, node)
    byId.set(item.id, node)
  }
  const edges = []
  for (const { source, target, via } of links) {
    const from = byId.get(source), to = byId.get(target)
    if (!from || !to) continue
    from.outgoing.push({ node: to, via })
    to.incoming.push({ node: from, via })
    from.neighbors.add(to)
    to.neighbors.add(from)
    edges.push({ from, to })
  }
  return { byId, edges, archive, types: [...types.values()].sort((a, b) => b.count - a.count),
    nodes: [...byId.values()].sort(alphabetical) }
}

export function neighborhood(model, selected, depth) {
  // Keep high-degree records and the selection's nearest neighbors first
  // when a large graph exceeds the drawing budget. Search stays complete.
  const included = new Set([selected])
  let frontier = [selected]
  for (let i = 0; i < (depth || 1); i++) {
    const next = new Set()
    for (const node of frontier) {
      for (const other of node.neighbors) if (!included.has(other)) next.add(other)
    }
    frontier = [...next].sort(byDegree)
    for (const node of frontier) included.add(node)
  }
  if (!depth) for (const node of model.nodes.slice().sort(byDegree)) included.add(node)
  const nodes = [...included].slice(0, maxPoints)
  const visible = new Set(nodes)
  const edges = model.edges.filter(({ from, to }) => visible.has(from) && visible.has(to))
  if (edges.length > maxLinks) {
    const direct = edge => Number(edge.from === selected || edge.to === selected)
    edges.sort((a, b) => direct(b) - direct(a))
  }
  return { nodes, links: edges.slice(0, maxLinks), limited: nodes.length < included.size || edges.length > maxLinks }
}

export function bindKnowledge({ element, icon, signal, request, available = false, offlineGraph }) {
  const panel = document.getElementById('knowledge')
  const $ = selector => panel.querySelector(selector)
  const body = $('.kg-body'), host = $('#kg-scene'), expanded = $('#kg-expanded'), guide = $('#kg-guide')
  const message = $('#kg-message'), query = $('#kg-query'), type = $('#kg-type')
  const inspector = $('#kg-inspector'), detail = $('#kg-detail'), results = $('#kg-results'), matches = $('#kg-matches')
  const personal = $('#kg-personal'), example = $('#kg-example')
  const origin = $('#kg-origin'), sources = $('#kg-archive'), archiveInfo = $('#kg-archive-info')
  let load, scene, model, selected, depth, personalOpen, trail = []

  function button(text, run, className) {
    const control = element('button', text)
    control.className = className
    control.onclick = run
    return control
  }
  function dot(item) {
    const mark = element('i')
    mark.className = 'kg-dot'
    mark.style.backgroundColor = item.color
    return mark
  }
  function expand(open) {
    const control = $('#kg-expand')
    control.title = open ? 'Exit expanded view' : 'Expand graph'
    control.setAttribute('aria-label', control.title)
    control.replaceChildren(icon(open ? 'close' : 'expand'))
    if (open) {
      expanded.append(body)
      expanded.showModal()
    } else {
      expanded.close()
      expanded.before(body)
    }
    control.focus({ preventScroll: true })
  }
  $('#kg-expand').onclick = () => expand(!expanded.open)
  expanded.oncancel = event => { event.preventDefault(); expand(false) }
  $('#kg-help').onclick = () => guide.showModal()
  $('#kg-guide button').onclick = () => guide.close()
  $('#kg-details').onclick = () => {
    closeSearch()
    detail.scrollTop = 0
    detail.querySelector('h2').focus({ preventScroll: true })
    inspector.scrollIntoView({ block: 'start' })
  }
  $('#kg-privacy').textContent = offlineGraph
    ? 'This private file contains a fixed copy of Personal graph summaries and links. It works offline. Keep it with the dated archive on this Mac.'
    : available
    ? 'Personal OKF opens only on request. The graph reads summaries and links. Leaving the graph, closing Personal or locking clears the view.'
    : 'You’re exploring a fictional marine survey. Personal OKF access is off.'

  function closeSearch() {
    results.hidden = true
    detail.hidden = false
    query.value = type.value = origin.value = ''
    matches.replaceChildren()
    $('#kg-match').textContent = ''
    $('#kg-browse').setAttribute('aria-pressed', 'false')
  }
  function list(box, items, render) {
    let shown = 0
    const more = button('Show more', () => {
      more.remove()
      const next = items.slice(shown, shown + 40)
      const first = render(next[0])
      box.append(first, ...next.slice(1).map(render))
      shown += next.length
      if (shown < items.length) box.append(more)
      if (shown > 40) first.focus()
    }, 'kg-more')
    box.replaceChildren()
    if (items.length) more.click()
  }
  function row(node, via) {
    const target = button('', () => choose(node, true), 'kg-row')
    const name = element('span', node.title)
    const record = node.archive
    const address = record ? [record.source, record.date, record.id].filter(Boolean).join(' · ')
      : node.virtual ? node.description : `${node.id}.md`
    const member = via?.some(key => key === 'Collection member' || key === 'Journal entry')
    const info = via && !member && !(node.virtual && !record) ? via.map(key => evidence[key] ?? key).join(', ') : address
    const source = element('small', `${node.type} · ${info}`)
    if (via) source.title = via.join(', ')
    name.append(source)
    if (via && node.duplicateTitle && info !== address) name.append(element('small', address))
    target.append(dot(node), name, icon('right'))
    target.onmouseenter = () => scene?.highlight(node)
    target.onmouseleave = () => scene?.highlight(null)
    target.onfocus = target.onmouseenter
    target.onblur = target.onmouseleave
    return target
  }
  function search(event) {
    const reveal = results.hidden || !event
    results.hidden = false
    detail.hidden = true
    $('#kg-browse').setAttribute('aria-pressed', 'true')
    const text = searchable(query.value.trim()), words = text.split(/\s+/)
    const found = model.nodes.filter(node => (!type.value || node.type === type.value)
      && (!origin.value || (origin.value === 'OKF' ? !node.virtual : node.archive?.source === origin.value))
      && words.every(word => node.search.includes(word)))
    const rank = node => node.archive?.id === text ? -1 : searchable(node.title).startsWith(text) ? 0 : 1
    if (text) found.sort((a, b) => rank(a) - rank(b))
    $('#kg-match').textContent = found.length ? quantity(found.length, model.archive ? 'result' : 'concept') : 'No matches. Try a shorter name or another type.'
    list(matches, found, node => row(node))
    matches.scrollTop = 0
    // On phones the input can be visible below the graph while every result
    // is offscreen. Reveal the list on opening, without moving it as we type.
    if (reveal) inspector.scrollIntoView({ block: 'nearest' })
  }
  function browse(filter = '', source = '') {
    query.value = ''
    type.value = filter
    origin.value = source
    search()
    query.focus()
  }
  $('#kg-browse').onclick = () => results.hidden ? browse() : closeSearch()
  $('#kg-cancel').onclick = () => { closeSearch(); query.focus() }
  query.oninput = type.onchange = origin.onchange = search
  sources.onclick = () => {
    depth = 1
    choose(model.byId.get(model.archive.root), true)
  }
  inspector.onkeydown = event => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
    const row = event.target
    if (row.matches('.kg-row, .kg-more') && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      if (event.key === 'ArrowDown') row.nextElementSibling?.focus()
      else if (row.previousElementSibling) row.previousElementSibling.focus()
      else if (!results.hidden) query.focus()
      else $('.kg-direction[aria-pressed=true]').focus()
      return
    }
    if (results.hidden) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeSearch()
      query.focus()
    } else if (event.target === query && ['Enter', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      if (event.key === 'Enter') matches.firstElementChild?.click()
      else matches.firstElementChild?.focus()
    }
  }

  function archiveDetails(node) {
    const record = node.archive, { date, root, matched, stale, sources } = model.archive
    if (node.id === root) {
      detail.append(element('small', `${quantity(matched, 'record')} linked to existing OKF concepts.`))
      if (stale) detail.append(element('small', `Check ${quantity(stale, 'citation')}. The records appear separately.`))
    }
    if (node.virtual && node.type === 'Archive source' && sources[node.title]) {
      detail.append(button(`Browse all ${node.title} records`, () => browse('', node.title), 'kg-open'))
    }
    if (!record) return
    const box = element('div')
    box.className = 'kg-record'
    const kind = record.journal && record.kind !== 'Journal' ? `${record.kind} · Journal` : record.kind
    box.append(element('strong', `${record.source} · ${kind}`), element('span', record.group))
    if (record.title !== node.title) box.append(element('span', record.title))
    if (record.date) box.append(element('span', [record.date, record.dateFrom].filter(Boolean).join(' · ')))
    if (record.aliases?.length) box.append(element('span', `Also known as ${record.aliases.join(', ')}`))
    if (record.review) box.append(element('span', 'Check the original for archive issues.'))
    if (record.stale) box.append(element('span', 'The earlier OKF citation could not be verified.'))
    box.append(element('code', record.id))
    // Only the local standalone viewer links to its sibling reader. Never
    // navigate to a path or URL supplied by a note or attachment.
    if (offlineGraph && location.protocol === 'file:' && /^\d{4}-\d\d-\d\d$/.test(date)
        && /^[a-z0-9:-]{1,48}$/.test(record.id)) {
      const open = element('a', 'Open archive record ↗')
      open.className = 'kg-open'
      open.href = `../Knowledge%20archive%20-%20${date}/Start%20here.html#${record.id}`
      open.target = '_blank'
      open.rel = 'noopener noreferrer'
      box.append(open)
    } else {
      box.append(element('small', `On the Mac, paste this ID into the ${date} archive’s Start here.html.`))
    }
    detail.append(box)
  }
  function inspect() {
    const node = selected
    const heading = element('div')
    heading.className = 'kg-kind'
    heading.append(dot(node), element('strong', node.type))
    const showGraph = button('Graph', () => {
      host.focus({ preventScroll: true })
      host.scrollIntoView({ block: 'start' })
    }, 'kg-return')
    showGraph.prepend(icon('up'))
    heading.append(showGraph)
    if (trail.length) {
      const back = button('Back', () => choose(trail.pop(), true, false), 'kg-back')
      back.prepend(icon('arrow-left'))
      back.title = trail.at(-1).title
      heading.append(back)
    }
    const title = element('h2', node.title)
    title.tabIndex = -1
    detail.replaceChildren(heading, title)
    if (node.description) detail.append(element('p', node.description))
    if (personalOpen && !node.virtual) detail.append(element('code', node.id + '.md'))
    if (model.archive) archiveDetails(node)
    const labels = [...new Set([...node.tags, ...(node.archive?.tags ?? [])])]
    if (labels.length) {
      const tags = element('div')
      tags.className = 'kg-tags'
      for (const tag of labels.slice(0, 4)) {
        tags.append(button(tag, () => { query.value = tag; search(); query.focus() }, 'kg-tag'))
      }
      detail.append(tags)
    }
    if (node.missing) detail.append(element('small', `${quantity(node.missing, 'Markdown target')} unavailable.`))
    const switches = element('div'), rows = element('div')
    switches.className = 'kg-directions'
    rows.className = 'kg-links'
    function display(name) {
      for (const control of switches.children) control.setAttribute('aria-pressed', String(control.dataset.side === name))
      const edges = node[name].slice().sort((a, b) => alphabetical(a.node, b.node))
      list(rows, edges, edge => row(edge.node, edge.via))
      if (!edges.length) rows.append(element('p', node.neighbors.size ? `No ${name} links.` : 'This concept has no links. Use search or All to explore another.'))
    }
    for (const [side, label] of [['outgoing', 'Outgoing'], ['incoming', 'Incoming']]) {
      const control = button(label, () => display(side), 'kg-direction')
      control.dataset.side = side
      control.append(element('span', node[side].length.toLocaleString()))
      switches.append(control)
    }
    detail.append(switches, rows)
    display(node.outgoing.length || !node.incoming.length ? 'outgoing' : 'incoming')
    detail.scrollTop = 0
    return title
  }
  function draw(refocus = false) {
    for (const control of $('#kg-depth').children) control.setAttribute('aria-pressed', String(Number(control.dataset.depth) === depth))
    const view = neighborhood(model, selected, depth)
    $('#kg-count').textContent = `${view.limited ? 'Limited to ' : ''}${quantity(view.nodes.length, 'point')} · ${quantity(view.links.length, 'link')}`
    scene?.show(view, selected, depth, refocus)
  }
  function choose(node, focus = false, remember = true) {
    if (remember && node !== selected) {
      trail.push(selected)
      if (trail.length > 100) trail.shift()
    }
    selected = node
    closeSearch()
    const title = inspect()
    if (focus) {
      title.focus({ preventScroll: true })
      inspector.scrollIntoView({ block: 'nearest' })
    }
    draw(true)
  }
  for (const control of $('#kg-depth').children) control.onclick = () => {
    depth = Number(control.dataset.depth)
    draw()
  }
  for (const control of $('#kg-camera').children) control.onclick = () => scene?.move(control.dataset.camera)

  function clear() {
    load?.abort()
    load = scene = model = selected = null
    trail = []
    guide.close()
    if (expanded.open) expand(false)
    closeSearch()
    sources.hidden = origin.hidden = archiveInfo.hidden = true
    for (const box of [origin, archiveInfo, type, detail, $('#kg-legend'), $('#kg-stats'), $('#kg-count'), $('#kg-source'), message, host]) box.replaceChildren()
    body.hidden = true
  }
  async function open(personalMode, refresh = false) {
    const previous = refresh && selected?.id
    clear()
    load = new AbortController()
    const active = load.signal
    personalOpen = personalMode
    personal.hidden = !available
    example.hidden = !personalMode || !!offlineGraph
    personal.disabled = personalMode
    personal.textContent = personalMode ? 'Refresh' : 'Open Personal OKF'
    $('#kg-source').textContent = personalMode ? 'Personal OKF' : 'Fictional example'
    if (!refresh) depth = personalMode ? 1 : 0
    if (personalMode) message.textContent = 'Reading concept summaries and links…'
    try {
      let data
      if (offlineGraph) data = offlineGraph
      else if (personalMode) {
        const response = await request('/knowledge', { action: 'load' }, active)
        if (!response.ok) throw new Error()
        data = await response.json()
      } else data = exampleGraph()
      if (active.aborted) return
      model = indexConcepts(data)
      selected = model.byId.get(previous) ?? model.byId.get(data.archive?.root)
        ?? (personalMode ? model.nodes.slice().sort(byDegree)[0] : model.byId.get(data.nodes[0].id))
      if (data.archive) {
        sources.hidden = origin.hidden = archiveInfo.hidden = false
        $('#kg-source').textContent = `Personal OKF + archive · ${data.archive.date}`
        origin.append(new Option('All sources', ''), new Option('Personal OKF', 'OKF'))
        for (const [name, count] of Object.entries(data.archive.sources)) {
          origin.append(new Option(`${name} (${count.toLocaleString()})`, name))
        }
        archiveInfo.textContent = `Use Archive sources to browse Personal records by collection. Search titles, aliases, dates, tags or archive IDs. Collection links show membership. Identical files keep their separate addresses. Possible matches left for review in the archive: ${data.archive.possible.toLocaleString()}.`
      }
      $('#kg-stats').textContent = `${quantity(model.nodes.length, data.archive ? 'point' : 'concept')} · ${quantity(model.edges.length, 'link')}`
      message.textContent = [!selected && 'No concepts found in Personal OKF.', data.skipped && `${quantity(data.skipped, 'file')} skipped because the metadata could not be read.`,
        previous && selected?.id !== previous && selected && 'The previous concept is no longer available.'].filter(Boolean).join(' ')
    } catch {
      if (!active.aborted) message.textContent = 'Couldn’t read Personal OKF. Check reader access or try again after any pending writes finish.'
      return
    } finally {
      if (!active.aborted) personal.disabled = false
    }
    if (!selected) return
    body.hidden = false
    type.append(new Option('All types', ''))
    for (const item of model.types) {
      type.append(new Option(`${item.name} (${item.count.toLocaleString()})`, item.name))
    }
    const legend = $('#kg-legend')
    for (const item of model.types.slice(0, 8)) {
      const key = button('', () => browse(item.name), 'kg-key')
      key.title = `Browse ${item.name}`
      key.append(dot(item), element('span', item.name), element('small', item.count.toLocaleString()))
      legend.append(key)
    }
    if (model.types.length > 8) legend.append(button('More types', () => browse(), 'kg-key'))
    inspect()
    draw()
    const fallback = $('#kg-fallback')
    function unavailable() {
      if (active.aborted) return
      if (expanded.open) expand(false)
      scene = null
      host.replaceChildren()
      fallback.hidden = false
      fallback.textContent = '3D view unavailable. Use search and the connection lists to explore this graph.'
    }
    fallback.hidden = true
    try {
      if (!window.ForceGraph3D) await import('/3d-force-graph.js')
      if (active.aborted) return
      scene = knowledgeScene(host, active, node => choose(node), unavailable)
      draw()
    } catch { unavailable() }
  }
  personal.onclick = () => open(true, personalOpen)
  example.onclick = () => open(false)
  signal.addEventListener('abort', clear, { once: true })
  return {
    show(visible) {
      if (visible === !panel.hidden) return
      panel.hidden = !visible
      if (visible) open(!!offlineGraph)
      else clear()
    },
  }
}
