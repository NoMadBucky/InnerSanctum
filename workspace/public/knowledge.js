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
export function indexConcepts({ nodes, links }) {
  const types = new Map(), byId = new Map(), titles = new Map()
  for (const item of nodes) {
    if (!types.has(item.type)) {
      const i = types.size
      types.set(item.type, { name: item.type, color: inks[i] ?? `hsl(${(137.5 * i) % 360}, 80%, 74%)`, count: 0 })
    }
    const type = types.get(item.type)
    type.count++
    const title = searchable(item.title)
    const node = { ...item, color: type.color, incoming: [], outgoing: [], neighbors: new Set(),
      search: searchable([title, item.type, `/${item.id}.md`, item.description, ...item.tags].join(' ')) }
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
  return { byId, edges, types: [...types.values()].sort((a, b) => b.count - a.count),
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

export function bindKnowledge({ element, icon, signal, request, available = false }) {
  const panel = document.getElementById('knowledge')
  const $ = selector => panel.querySelector(selector)
  const body = $('.kg-body'), host = $('#kg-scene'), expanded = $('#kg-expanded'), guide = $('#kg-guide')
  const message = $('#kg-message'), query = $('#kg-query'), type = $('#kg-type')
  const inspector = $('#kg-inspector'), detail = $('#kg-detail'), results = $('#kg-results'), matches = $('#kg-matches')
  const personal = $('#kg-personal'), example = $('#kg-example')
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
  $('#kg-privacy').textContent = available
    ? 'Personal OKF opens only on request. The graph reads summaries and links. Leaving the graph, closing Personal or locking clears the view.'
    : 'You’re exploring a fictional marine survey. Personal OKF access is off.'

  function closeSearch() {
    results.hidden = true
    detail.hidden = false
    query.value = type.value = ''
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
    const source = element('small', `${node.type} · ${via ? via.map(key => evidence[key] ?? key).join(', ') : `${node.id}.md`}`)
    if (via) source.title = via.join(', ')
    name.append(source)
    if (via && node.duplicateTitle) name.append(element('small', `${node.id}.md`))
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
      && words.every(word => node.search.includes(word)))
    const rank = node => searchable(node.title).startsWith(text) ? 0 : 1
    if (text) found.sort((a, b) => rank(a) - rank(b))
    $('#kg-match').textContent = found.length ? quantity(found.length, 'concept') : 'No matches. Try a shorter name or another type.'
    list(matches, found, node => row(node))
    matches.scrollTop = 0
    // On phones the input can be visible below the graph while every result
    // is offscreen. Reveal the list on opening, without moving it as we type.
    if (reveal) inspector.scrollIntoView({ block: 'nearest' })
  }
  function browse(filter = '') {
    query.value = ''
    type.value = filter
    search()
    query.focus()
  }
  $('#kg-browse').onclick = () => results.hidden ? browse() : closeSearch()
  $('#kg-cancel').onclick = () => { closeSearch(); query.focus() }
  query.oninput = type.onchange = search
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
    if (personalOpen) detail.append(element('code', node.id + '.md'))
    if (node.tags.length) {
      const tags = element('div')
      tags.className = 'kg-tags'
      for (const tag of node.tags.slice(0, 4)) {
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
    for (const box of [type, detail, $('#kg-legend'), $('#kg-stats'), $('#kg-count'), $('#kg-source'), message, host]) box.replaceChildren()
    body.hidden = true
  }
  async function open(personalMode, refresh = false) {
    const previous = refresh && selected?.id
    clear()
    load = new AbortController()
    const active = load.signal
    personalOpen = personalMode
    personal.hidden = !available
    example.hidden = !personalMode
    personal.disabled = personalMode
    personal.textContent = personalMode ? 'Refresh' : 'Open Personal OKF'
    $('#kg-source').textContent = personalMode ? 'Personal OKF' : 'Fictional example'
    if (!refresh) depth = personalMode ? 1 : 0
    if (personalMode) message.textContent = 'Reading concept summaries and links…'
    try {
      let data
      if (personalMode) {
        const response = await request('/knowledge', { action: 'load' }, active)
        if (!response.ok) throw new Error()
        data = await response.json()
      } else data = exampleGraph()
      if (active.aborted) return
      model = indexConcepts(data)
      selected = model.byId.get(previous) ?? (personalMode ? model.nodes.slice().sort(byDegree)[0] : model.byId.get(data.nodes[0].id))
      $('#kg-stats').textContent = `${quantity(model.nodes.length, 'concept')} · ${quantity(model.edges.length, 'link')}`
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
      if (visible) open(false)
      else clear()
    },
  }
}
