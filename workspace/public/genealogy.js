// The ornament contains no family data. Draw both sides of the crown from
// the same engraved bough and repeat a small leaf at each growing tip.
function treeSeal() {
  const svg = (name, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    return node
  }
  const seal = svg('svg', { viewBox: '-62 -62 124 124', 'aria-hidden': true, class: 'tree-seal' })
  for (const radius of [56, 59]) seal.append(svg('circle', { r: radius, 'stroke-width': radius === 56 ? .8 : .4 }))
  for (const side of [1, -1]) {
    const half = svg('g', { transform: `scale(${side} 1)`, 'stroke-linecap': 'round' })
    half.append(
      svg('path', { d: 'M0 44Q3 34 15 36Q2 33 2 12Q2 1 12 -8Q0 -1 0 -21', fill: 'currentColor', stroke: 'none' }),
      svg('path', { d: 'M1 17C8 1 28 16 34 -5M4 7Q19 2 19 -16M2 1Q3 -15 13 -26M1 22Q8 14 18 15T36 10', 'stroke-width': 1.85 }),
      svg('path', { d: 'M0 -9Q8 -26 3 -34M7 -18Q19 -21 24 -31M8 -3L15 -19M19 -8Q33 -15 31 -24M21 7Q26 2 26 -10M18 15Q29 22 36 17M3 27Q14 21 27 25M5 27Q15 24 19 31M0 42Q4 36 9 39L21 43M6 33L26 36M13 15L23 11', 'stroke-width': 1 }),
    )
    for (const [x, y, angle] of [[3, -33, 12], [5, -24, 49], [12, -25, 9], [19, -24, -5],
      [23, -30, 35], [18, -19, 66], [31, -23, 24], [28, -14, 65], [14, -16, -15], [19, -13, 36],
      [25, -8, 14], [33, -4, 44], [33, 1, 73], [36, 10, 57], [30, 14, -23], [35, 17, 88],
      [27, 18, 113], [25, 25, 100], [17, 30, 107], [14, 23, -45], [8, 15, 40], [13, 4, -8]]) {
      half.append(svg('path', { d: 'M0 0Q-6 -6 0 -12Q5 -6 0 0', fill: 'currentColor', stroke: 'none',
        transform: `translate(${x} ${y}) rotate(${angle})` }))
    }
    seal.append(half)
  }
  seal.append(svg('path', { d: 'M0 -13V-32M-27 36H27M-16 40H16', 'stroke-width': 1 }))
  return seal
}

// Keep the original display date, including estimates. A baptism, date range
// or "before 1800" is not a recorded year of birth.
function birthYear({ birth }) {
  if (!birth || (birth.type && birth.type !== 'Birth')) return
  const date = birth.date.replace(/^(?:about|abt\.?|circa|ca?\.?|estimated|est\.?)\s+/i, '')
  const match = date.match(/^(\d{3,4})$/)
    ?? date.match(/^(\d{3,4})[-/.]\d{1,2}[-/.]\d{1,2}$/)
    ?? date.match(/^\d{1,2}[-/.]\d{1,2}[-/.](\d{3,4})$/)
    ?? date.match(/^(?:\d{1,2}\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+\d{1,2},?)?\s+(\d{3,4})$/i)
  if (match && Number(match[1])) return Number(match[1])
}

// Traverse only parent links in this snapshot. An iterative postorder lets
// us process a shared ancestor after all its children, without expanding
// exponentially many paths or recursing through a long line.
export function ancestryFrom(people, parents, start, through) {
  const edges = new Map(), active = new Set(), order = []
  const stack = [start]
  let cycle = false, shared = false
  while (stack.length) {
    const id = stack.at(-1)
    if (!edges.has(id)) {
      edges.set(id, [])
      active.add(id)
    }
    const incoming = id === start && through !== undefined ? [through] : parents.get(id) ?? []
    const links = edges.get(id)
    const parent = incoming[links.length]
    if (parent === undefined) {
      active.delete(id)
      order.push(stack.pop())
    } else if (active.has(parent)) {
      cycle = true
      links.push(null)
    } else {
      links.push(parent)
      if (edges.has(parent)) shared = true
      else stack.push(parent)
    }
  }
  const route = new Map([[start, { depth: 0 }]])
  for (const child of order.reverse()) {
    const depth = route.get(child).depth + 1
    for (const parent of edges.get(child)) {
      if (parent !== null && (!route.has(parent) || route.get(parent).depth < depth)) route.set(parent, { depth, child })
    }
  }
  const levels = []
  let earliest, year = Infinity
  for (const [id, { depth }] of route) {
    if (!depth) continue
    const group = levels[depth - 1] ??= []
    group.push(id)
    const recorded = birthYear(people[id])
    if (recorded < year) {
      earliest = id
      year = recorded
    }
  }
  return { levels, route, earliest, cycle, shared, through }
}

function generation(depth) {
  return ['', 'Parent', 'Grandparent', 'Great-grandparent'][depth] ?? `${depth - 2}× great-grandparent`
}

// The map uses one position per visible person and one junction per visible
// family. A group with no visible parents still connects its visible siblings.
// Work in card-sized cells so the layout is independent of screen size and zoom.
export function treeLayout(count, families, start) {
  const nodes = Array.from({ length: count }, (_, id) => ({ id, up: [], down: [] }))
  const groups = []
  for (const { parents, children } of families) {
    if (parents.length + children.length < 2) continue
    const group = { parents, children }
    groups.push(group)
    for (const id of parents) nodes[id].down.push(group)
    for (const id of children) nodes[id].up.push(group)
  }
  const mean = ids => ids.reduce((total, id) => total + nodes[id].x, 0) / ids.length
  function component(seed) {
    const queue = [seed], rows = new Map(), links = []
    seed.y = 0
    // Assign the nearest generation first. Even a cycle or two paths of
    // different lengths cannot cause a person to be copied or dropped.
    for (const person of queue) {
      const y = person.y
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y).push(person)
      for (const side of [person.up, person.down]) {
        for (const link of side) {
          if (link.y !== undefined) continue
          link.y = side === person.up ? y - .5 : y + .5
          links.push(link)
          for (const ids of [link.parents, link.children]) {
            const target = link.y + (ids === link.parents ? -.5 : .5)
            for (const id of ids) {
              const relative = nodes[id]
              if (relative.y === undefined) {
                relative.y = target
                queue.push(relative)
              } else if (relative.y !== target) link.uneven = true
            }
          }
        }
      }
    }
    const levels = [...rows.keys()].sort((a, b) => a - b)
    const width = Math.max(...levels.map(y => rows.get(y).length))
    // Keep co-parents together. Sort blocks by their neighbours on adjacent
    // rows, alternating directions to reduce crossings on both sides.
    const placed = new Set()
    const bands = levels.map(y => {
      const row = rows.get(y), blocks = []
      for (const p of row) {
        if (placed.has(p)) continue
        const block = [p]
        placed.add(p)
        for (const member of block) {
          for (const link of member.down) {
            for (const id of link.parents) {
              if (nodes[id].y === y && !placed.has(nodes[id])) {
                block.push(nodes[id])
                placed.add(nodes[id])
              }
            }
          }
        }
        blocks.push(block)
      }
      let x = (width - row.length) / 2
      for (const block of blocks) for (const p of block) p.x = x++
      return { blocks, slack: width - row.length }
    })
    function align({ blocks, slack }, upward) {
      for (const block of blocks) {
        let sum = 0, weight = 0
        for (const person of block) {
          const related = upward ? person.down : person.up
          let desired = 0, n = 0
          for (const link of related) {
            const ids = upward ? link.children : link.parents
            if (!ids.length || link.uneven) continue
            desired += mean(ids)
            n++
          }
          if (n) {
            person.target = desired / n
            sum += person.target
            weight++
          } else person.target = person.x
        }
        if (!upward) block.sort((a, b) => a.target - b.target)
        block.target = weight ? sum / weight : (block[0].x + block.at(-1).x) / 2
      }
      blocks.sort((a, b) => a.target - b.target)
      // Pool colliding blocks. The amount of empty space to the left of
      // successive blocks must never decrease, even in a very wide family.
      const runs = []
      let taken = 0
      for (const block of blocks) {
        const run = { gap: block.target - taken - (block.length - 1) / 2, length: 1 }
        taken += block.length
        while (runs.length && runs.at(-1).gap > run.gap) {
          const prev = runs.pop()
          run.gap = (run.gap * run.length + prev.gap * prev.length) / (run.length + prev.length)
          run.length += prev.length
        }
        runs.push(run)
      }
      let index = 0, x = 0
      for (const run of runs) {
        const gap = Math.max(0, Math.min(slack, run.gap))
        for (let j = 0; j < run.length; j++) {
          for (const p of blocks[index++]) p.x = gap + x++
        }
      }
    }
    if (links.length) {
      for (let i = 0; i < 3; i++) {
        for (const row of bands) align(row, false)
        for (let j = bands.length - 1; j >= 0; j--) align(bands[j], true)
      }
    }
    const top = Math.min(levels[0], ...links.map(link => link.y))
    const bottom = Math.max(levels.at(-1), ...links.map(link => link.y))
    for (const link of links) link.x = mean(link.parents.length ? link.parents : link.children)
    return { queue, links, width, height: bottom - top + 1, top }
  }
  const parts = []
  for (const seed of [nodes[start], ...nodes]) {
    if (seed && seed.y === undefined) parts.push(component(seed))
  }
  // Shelf-pack disconnected families and individual records, allowing a
  // starting person in any component. No lines run between components.
  parts.sort((a, b) => b.queue.length - a.queue.length)
  const area = parts.reduce((n, part) => n + part.width * part.height, 0)
  const limit = Math.max(Math.ceil(Math.sqrt(area * 1.25)), ...parts.map(part => part.width))
  let left = 0, top = 0, width = 0, height = 0
  for (const part of parts) {
    if (left + part.width > limit) {
      left = 0
      top = height + .3
    }
    for (const item of [...part.queue, ...part.links]) {
      item.x += left + .5
      item.y += top + .5 - part.top
    }
    left += part.width
    width = Math.max(width, left)
    height = Math.max(height, top + part.height)
    if (part.links.length) left += .4
  }
  return { nodes, groups, width, height, components: parts.length }
}

// The diagram stays put while people are selected. Pan and zoom change a
// single transform; names, history and coordinates live only in this view.
function wholeTree({ element, people, families, start, name, choose, expand, signal }) {
  const { nodes, groups, width, height, components } = treeLayout(people.length, families, start)
  const root = element('div'), toolbar = element('div'), viewport = element('div'), world = element('div')
  root.className = 'tree-map'
  toolbar.className = 'tree-map-tools'
  viewport.className = 'tree-viewport'
  viewport.setAttribute('role', 'group')
  viewport.setAttribute('aria-label', 'Whole family tree')
  world.className = 'tree-world'
  let w, h, sideways
  const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag)
  const lines = svg('svg')
  lines.setAttribute('aria-hidden', 'true')
  world.append(lines)
  viewport.append(world)
  const label = element('div'), scale = element('span'), controls = element('div')
  const less = element('button', '−'), more = element('button', '+')
  const fit = element('button', 'Fit all'), center = element('button', 'Center')
  const enlarge = element('button', 'Expand')
  less.setAttribute('aria-label', 'Zoom out')
  more.setAttribute('aria-label', 'Zoom in')
  center.setAttribute('aria-label', 'Center on selected person')
  label.setAttribute('role', 'status')
  controls.append(less, scale, more, fit, center, enlarge)
  toolbar.append(label, controls)
  const description = [people.length === 1 ? '1 person' : `${people.length.toLocaleString()} people`, 'Drag to pan. Pinch or use + and − to zoom.']
  if (components > 1) description.push(`${components} separate groups, including any unlinked records.`)
  if (groups.some(link => link.uneven)) description.push('Dashed links cross generation levels. Check those families in Gramps.')
  root.append(toolbar, viewport, element('small', description.join(' · ')))

  const year = (event, type) => {
    if (!event || event.type && event.type !== type) return ''
    const y = birthYear({ birth: { date: event.date } })
    if (y) return (/^(?:about|abt\.?|circa|ca?\.?|estimated|est\.?)\s+/i.test(event.date) ? '≈' : '') + y
    return ''
  }
  for (const p of nodes) {
    const person = people[p.id], card = element('button')
    const born = year(person.birth, 'Birth'), died = year(person.death, 'Death')
    const dates = born && died ? `${born} – ${died}` : born ? `b. ${born}` : died ? `d. ${died}` : person.id
    card.className = 'tree-map-person'
    card.tabIndex = -1
    card.title = [name(person), person.id, person.birth?.date, person.death?.date].filter(Boolean).join(' · ')
    card.setAttribute('aria-label', card.title)
    card.append(element('strong', name(person)), element('small', dates))
    card.onclick = () => choose(p.id, { fromMap: true })
    card.ondblclick = () => center.click()
    if (p.id === start) card.classList.add('tree-start')
    world.append(card)
    p.card = card
  }
  // Each spoke terminates at its own family's diamond. In particular, a
  // parent-only record must never acquire the spouse from another record.
  const offsets = new Map()
  for (const link of groups) {
    const key = `${link.x},${link.y}`
    if (!offsets.has(key)) offsets.set(key, [])
    offsets.get(key).push(link)
  }
  for (const coincident of offsets.values()) coincident.forEach((link, index) => {
    const g = svg('g')
    link.offset = 34 * (index - (coincident.length - 1) / 2) / coincident.length
    const dot = svg('path')
    link.dot = dot
    dot.setAttribute('class', 'tree-joint')
    if (link.uneven) g.setAttribute('class', 'tree-uneven')
    link.spokes = []
    for (const side of [link.parents, link.children]) {
      for (const id of side) {
        const path = svg('path')
        link.spokes.push({ id, path })
        g.append(path)
      }
    }
    g.append(dot)
    lines.append(g)
    link.g = g
  })

  let selected, zoom = 1, x = 0, y = 0, vw = 0, vh = 0, fitting = true
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v))
  const minimum = () => Math.min(1, (vw - 10) / w, (vh - 10) / h)
  function orient() {
    // On wide screens a long, narrow lineage is more legible left to right.
    // Only reconsider orientation when fitting the entire tree.
    const across = Math.min(vw / (height * 216), vh / (width * 94))
    const down = Math.min(vw / (width * 170), vh / (height * 128))
    const horizontal = across > down * 1.1
    if (sideways === horizontal) return
    sideways = horizontal
    w = sideways ? height * 216 : width * 170
    h = sideways ? width * 94 : height * 128
    lines.style.width = `${w}px`
    lines.style.height = `${h}px`
    for (const p of nodes) {
      p.left = sideways ? p.y * 216 : p.x * 170
      p.top = sideways ? p.x * 94 : p.y * 128
      p.card.style.left = `${p.left}px`
      p.card.style.top = `${p.top}px`
    }
    for (const link of groups) {
      const xx = sideways ? link.y * 216 : link.x * 170 + link.offset
      const yy = sideways ? link.x * 94 + link.offset : link.y * 128
      link.dot.setAttribute('d', `M${xx},${yy - 5}l5 5-5 5-5-5Z`)
      for (const { id, path } of link.spokes) {
        const { left, top } = nodes[id]
        const ex = left + (left < xx ? 77 : -77), ey = top + (top < yy ? 39 : -39)
        path.setAttribute('d', sideways
          ? `M${ex},${top}C${xx},${top} ${ex},${yy} ${xx},${yy}`
          : `M${left},${ey}C${left},${yy} ${xx},${ey} ${xx},${yy}`)
      }
    }
  }
  function draw(animate = false) {
    if (!vw || !vh) return
    if (fitting) {
      orient()
      zoom = minimum()
      x = (vw - w * zoom) / 2
      y = (vh - h * zoom) / 2
    } else {
      zoom = clamp(zoom, minimum(), 2.5)
      x = clamp(x, vw / 2 - w * zoom, vw / 2)
      y = clamp(y, vh / 2 - h * zoom, vh / 2)
    }
    world.classList.toggle('tree-glide', animate)
    world.classList.toggle('tree-compact', zoom < .64)
    world.style.transform = `translate(${x}px,${y}px) scale(${zoom})`
    scale.textContent = zoom < .01 ? '<1%' : `${Math.round(zoom * 100)}%`
    less.disabled = zoom <= minimum()
    more.disabled = zoom >= 2.5
    fit.setAttribute('aria-pressed', String(fitting))
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = viewport
    if (clientWidth < 20 || clientHeight < 20) return
    x += (clientWidth - vw) / 2
    y += (clientHeight - vh) / 2
    vw = clientWidth
    vh = clientHeight
    draw()
  })
  resize.observe(viewport)
  signal.addEventListener('abort', () => resize.disconnect(), { once: true })
  function focusPerson() {
    if (!vw || !vh) return
    fitting = false
    zoom = Math.max(zoom, Math.min(1, (vw - 16) / 170))
    x = vw / 2 - nodes[selected].left * zoom
    y = vh / 2 - nodes[selected].top * zoom
    draw(true)
  }
  function magnify(factor, cx = vw / 2, cy = vh / 2, animate = false) {
    if (!vw || !vh) return
    const next = clamp(zoom * factor, minimum(), 2.5)
    x = cx - (cx - x) * next / zoom
    y = cy - (cy - y) * next / zoom
    zoom = next
    fitting = zoom <= minimum() && factor < 1
    draw(animate)
  }
  less.onclick = () => magnify(1 / 1.35, undefined, undefined, true)
  more.onclick = () => magnify(1.35, undefined, undefined, true)
  fit.onclick = () => { fitting = true; draw(true) }
  center.onclick = focusPerson
  enlarge.onclick = expand
  viewport.addEventListener('wheel', event => {
    if (!(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    const rect = viewport.getBoundingClientRect()
    magnify(Math.exp(-clamp(event.deltaY, -100, 100) * .01), event.clientX - rect.left, event.clientY - rect.top)
  }, { passive: false })
  const points = new Map()
  let dragged = false
  function gesture() {
    const [a, b = a] = points.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  viewport.onpointerdown = e => {
    if (e.button !== 0) return
    if (!points.size) dragged = false
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size > 1) dragged = true
    // Capture on the original button so a stationary tap still selects it.
    e.target.setPointerCapture(e.pointerId)
  }
  viewport.onpointermove = e => {
    if (!points.has(e.pointerId)) return
    const before = gesture()
    if (!dragged && Math.hypot(e.clientX - before.x, e.clientY - before.y) < 5) return
    dragged = true
    viewport.classList.add('tree-dragging')
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const after = gesture()
    x += after.x - before.x
    y += after.y - before.y
    fitting = false
    if (before.distance && after.distance) {
      const rect = viewport.getBoundingClientRect()
      magnify(after.distance / before.distance, after.x - rect.left, after.y - rect.top)
    } else draw()
  }
  viewport.onpointerup = viewport.onpointercancel = viewport.onlostpointercapture = e => {
    points.delete(e.pointerId)
    if (!points.size) viewport.classList.remove('tree-dragging')
  }
  viewport.addEventListener('click', event => {
    if (dragged && event.detail) event.stopPropagation()
  }, true)
  viewport.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const action = { '+': more, '=': more, '-': less, '0': fit, '1': center }[event.key]
    if (action) { event.preventDefault(); action.click() }
  }
  function select(id, route, follow, focus) {
    const changedWhileHidden = !fitting && !focus && id !== selected
    selected = id
    const path = new Set()
    for (let at = id; at !== undefined; at = route.get(at)?.child) path.add(at)
    const kin = new Set()
    for (const link of groups) {
      const active = link.parents.includes(id) || link.children.includes(id)
      const child = link.children.find(c => path.has(c) && link.parents.some(p => route.get(p)?.child === c && path.has(p)))
      link.g.classList.toggle('tree-linked', active)
      const onPath = child !== undefined
      if (active || onPath) lines.append(link.g)
      for (const spoke of link.spokes) {
        if (active) kin.add(spoke.id)
        spoke.path.classList.toggle('tree-lineage', onPath && path.has(spoke.id) &&
          (spoke.id === child || route.get(spoke.id)?.child === child))
      }
    }
    for (const p of nodes) {
      p.card.classList.toggle('tree-kin', kin.has(p.id))
      p.card.classList.toggle('tree-lineage', path.has(p.id))
      if (id === p.id) p.card.setAttribute('aria-current', 'true')
      else p.card.removeAttribute('aria-current')
      p.card.tabIndex = id === p.id ? 0 : -1
    }
    const person = people[id]
    const details = [person.id, ...[person.birth, person.death].map((event, i) =>
      event && `${event.type || (i ? 'Death' : 'Birth')}: ${event.date}`)].filter(Boolean)
    label.replaceChildren(element('strong', name(person)), element('small', details.join(' · ')))
    if (follow || changedWhileHidden) focusPerson()
    if (focus) nodes[id].card.focus({ preventScroll: true })
  }
  return { root, select, enlarge, focus: () => nodes[selected].card.focus({ preventScroll: true }) }
}

function familyView({ element, tree, clear, totals, related, signal, fromKeychain }) {
  const { people, families } = tree
  const view = element('div')
  for (const [label, count] of [['People', people.length], ['Families', families.length], ['Sources', tree.sources], ['Citations', tree.citations]]) {
    if (count === null) continue
    const item = element('div')
    item.append(element('strong', count.toLocaleString()), element('small', label))
    totals.append(item)
  }
  const close = element('button', 'Close tree')
  close.onclick = () => clear('', true)
  const tools = element('div')
  tools.className = 'tree-tools'
  const source = fromKeychain ? 'Signed in with Mac Keychain · ' : ''
  tools.append(element('small', `${source}Read-only · Loaded ${new Date(tree.checked).toLocaleTimeString()} · Closes after 15 minutes`), close)
  if (!people.length) {
    view.append(element('p', 'No people visible to this Gramps account.'), tools)
    return view
  }

  const search = element('input'), matches = element('div'), branch = element('div')
  search.type = 'search'
  search.autocomplete = 'off'
  search.spellcheck = false
  search.maxLength = 120
  search.placeholder = 'Find a name or Gramps ID'
  search.setAttribute('aria-label', search.placeholder)
  matches.className = 'tree-results'
  branch.className = 'tree-branch'
  branch.setAttribute('role', 'group')
  branch.setAttribute('aria-label', 'Family relationships')
  const back = element('button', '← Previous person')
  const home = element('button')
  const frame = element('div'), room = element('dialog')
  room.className = 'tree-room'
  room.setAttribute('aria-label', 'Expanded family tree')
  frame.append(view, room)
  const modes = element('div'), nearby = element('button', 'Family'), all = element('button', 'Whole tree')
  modes.className = 'tree-modes'
  modes.setAttribute('role', 'group')
  modes.setAttribute('aria-label', 'Tree view')
  modes.append(nearby, all)
  const navigation = element('div')
  navigation.className = 'tree-nav'
  navigation.append(modes, search, back, home)
  const overview = element('div'), explorer = element('div'), trail = element('div')
  overview.className = 'tree-overview'
  explorer.className = 'tree-explorer'
  trail.className = 'tree-trail'
  let start, personal, selected, ancestry, choosing, chart, browse, map, mapLife, whole = false
  const history = []
  const name = person => person.name || person.id || 'Unnamed person'
  const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const index = people.map(person => normalize(`${person.name} ${person.id}`))
  function node(id, role = '', visit = choose) {
    const person = people[id]
    const current = role === 'Selected person'
    const card = element(current ? 'div' : 'button')
    card.className = 'tree-person'
    if (role && !current) card.append(element('small', role))
    const label = element('strong', name(person))
    card.append(label)
    const recorded = (event, label) => event && `${event.type || label}: ${event.date}`
    card.append(element('small', [person.id, recorded(person.birth, 'Birth'), recorded(person.death, 'Death')].filter(Boolean).join(' · ')))
    if (current) {
      const words = person.name.split(',').reverse().join(' ').trim().split(/\s+/)
      const initials = words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words.at(-1)[0]
      const seal = element('span', initials.toUpperCase() || '·')
      seal.setAttribute('aria-hidden', 'true')
      card.prepend(seal)
      card.classList.add('tree-focus')
      card.tabIndex = -1
      card.setAttribute('role', 'group')
      card.setAttribute('aria-label', `Selected person: ${name(person)}`)
    } else card.onclick = () => visit(id)
    return card
  }
  const origins = new Map(), households = new Map()
  for (const group of families) {
    for (const [ids, map] of [[group.children, origins], [group.parents, households]]) {
      for (const id of ids) {
        if (!map.has(id)) map.set(id, [])
        map.get(id).push(group)
      }
    }
  }
  const parentIds = new Map()
  for (const [id, groups] of origins) parentIds.set(id, [...new Set(groups.flatMap(group => group.parents))])
  function count(total) {
    return `${total.toLocaleString()} ${total === 1 ? 'ancestor' : 'ancestors'}`
  }
  function distance(depth) {
    return `${depth} ${depth === 1 ? 'generation' : 'generations'} back`
  }
  function cards(list, ids, visit, page = 0) {
    const size = 8, offset = page * size
    list.replaceChildren(...ids.slice(offset, offset + size).map(id => node(id, '', visit)))
    if (ids.length > size) {
      const controls = element('div')
      controls.className = 'tree-pages'
      const prev = element('button', '← Previous'), next = element('button', 'More →')
      prev.disabled = !page
      next.disabled = offset + size >= ids.length
      function turn(step) {
        cards(list, ids, visit, page + step)
        list.firstElementChild.focus()
      }
      prev.onclick = () => turn(-1)
      next.onclick = () => turn(1)
      controls.append(prev, element('small', `${offset + 1}–${Math.min(offset + size, ids.length)} of ${ids.length}`), next)
      list.append(controls)
    }
  }
  const moves = element('div'), directions = element('div'), options = element('div')
  moves.className = 'tree-moves'
  directions.className = 'tree-directions'
  options.className = 'tree-options'
  moves.append(directions, options)
  function dismiss() {
    options.replaceChildren()
    directions.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded', 'false')
  }
  function relatives(id, parents, siblings) {
    dismiss()
    directions.replaceChildren()
    const own = households.get(id) ?? []
    const unique = ids => [...new Set(ids)].filter(n => n !== id)
    const targets = [
      ['↑', 'Parent', 'Parents', 'ArrowUp', unique(parents.flatMap(group => group.parents))],
      ['↓', 'Child', 'Children', 'ArrowDown', unique(own.flatMap(group => group.children))],
      ['←', 'Sibling', 'Siblings', 'ArrowLeft', siblings],
      ['→', 'Partner or co-parent', 'Partners or co-parents', 'ArrowRight', unique(own.flatMap(group => group.parents))],
    ]
    for (const [arrow, single, plural, key, ids] of targets) {
      if (!ids.length) continue
      const button = element('button')
      const label = ids.length === 1 ? single : plural
      const symbol = element('span', arrow)
      symbol.setAttribute('aria-hidden', 'true')
      button.append(symbol, element('span', label), element('small', ids.length))
      button.dataset.key = key
      button.setAttribute('aria-keyshortcuts', key)
      button.title = ids.length === 1 ? name(people[ids[0]]) : `Choose from ${ids.length} ${label.toLowerCase()}`
      if (ids.length > 1) button.setAttribute('aria-expanded', 'false')
      button.onclick = () => {
        if (ids.length === 1) return choose(ids[0])
        const opened = button.getAttribute('aria-expanded') === 'true'
        dismiss()
        if (opened) return
        hideExplorer()
        button.setAttribute('aria-expanded', 'true')
        const list = element('div')
        list.className = 'tree-list'
        const head = element('div'), cancel = element('button', 'Cancel')
        cancel.onclick = () => { dismiss(); button.focus() }
        head.append(element('strong', `${label} · ${name(people[id])}`), cancel)
        cards(list, ids, choose)
        options.append(head, list)
        list.firstElementChild.focus({ preventScroll: true })
        options.scrollIntoView({ block: 'nearest' })
      }
      directions.append(button)
    }
  }
  view.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    if (options.childElementCount && event.key === 'Escape') {
      event.preventDefault()
      options.querySelector('button').click()
      if (whole) map.focus()
      return
    }
    if (!event.target.matches('.tree-focus, .tree-map-person, .tree-directions button, .tree-options .tree-person')) return
    if (options.childElementCount && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      const items = [...options.querySelectorAll('.tree-person')]
      const i = items.indexOf(event.target)
      event.preventDefault()
      items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus()
      return
    }
    const button = [...directions.children].find(b => b.dataset.key === event.key)
    if (button) { event.preventDefault(); button.click() }
  })
  view.addEventListener('pointerdown', event => { if (!moves.contains(event.target)) dismiss() })
  function collapse() {
    if (!room.open) return
    room.close()
    frame.prepend(view)
    map.enlarge.textContent = 'Expand'
    map.enlarge.focus({ preventScroll: true })
    map.root.scrollIntoView({ block: 'nearest' })
  }
  // A top-layer dialog must leave the page when another panel takes over.
  signal.addEventListener('deactivate', collapse)
  function expand() {
    if (room.open) return collapse()
    room.append(view)
    map.enlarge.textContent = 'Restore'
    room.showModal()
    map.focus()
  }
  room.oncancel = event => { event.preventDefault(); collapse() }
  signal.addEventListener('abort', () => {
    if (room.open) room.close()
    mapLife?.abort()
  }, { once: true })
  function hideExplorer() {
    explorer.replaceChildren()
    browse?.setAttribute('aria-expanded', 'false')
  }
  function explore(depth) {
    dismiss()
    search.value = ''
    matches.replaceChildren()
    const filter = element('select'), level = element('select')
    filter.setAttribute('aria-label', 'Parent branch')
    filter.append(new Option('All parent branches', ''))
    for (const id of parentIds.get(start)) {
      if (id !== start) filter.append(new Option(`Via ${name(people[id])} · ${people[id].id}`, id))
    }
    level.setAttribute('aria-label', 'Generation')
    const close = element('button', 'Close list'), list = element('div'), info = element('small')
    const first = element('button')
    first.className = 'tree-line-birth'
    list.className = 'tree-list'
    info.role = 'status'
    close.onclick = () => { hideExplorer(); browse.focus() }
    function draw(source, chosen = source.levels.length) {
      first.hidden = source.through === undefined || source.earliest === undefined
      if (!first.hidden) {
        first.textContent = `Earliest birth on this branch: ${people[source.earliest].birth.date} →`
        first.onclick = () => choose(source.earliest, { source })
      }
      level.replaceChildren()
      source.levels.forEach((ids, index) => {
        level.append(new Option(`${index + 1} · ${generation(index + 1)}s (${ids.length})`, index))
      })
      level.value = String(chosen - 1)
      level.onchange = () => {
        const ids = source.levels[level.selectedIndex]
        info.textContent = `${count(ids.length)} · ${distance(level.selectedIndex + 1)}`
        cards(list, ids, id => choose(id, { source }))
      }
      level.onchange()
    }
    filter.onchange = () => draw(filter.value === '' ? ancestry : ancestryFrom(people, parentIds, start, Number(filter.value)))
    draw(ancestry, depth)
    explorer.replaceChildren()
    if (filter.length > 2) explorer.append(filter)
    explorer.append(level, close, first, info, list)
    browse.setAttribute('aria-expanded', 'true')
    level.focus({ preventScroll: true })
    explorer.scrollIntoView({ block: explorer.offsetHeight > innerHeight ? 'start' : 'nearest' })
  }
  function summaries() {
    const { levels, route, earliest, cycle, shared } = ancestry
    const heading = element('div')
    const change = element('button', 'Change start')
    change.onclick = () => pickStart()
    heading.append(element('strong', `From ${name(people[start])}`), change)
    overview.replaceChildren(heading)
    browse = undefined
    chart = element('div')
    chart.className = 'tree-chart'
    chart.append(element('h3', 'Generations'))
    if (cycle) chart.append(element('small', 'A circular parent link was skipped. Check this line in Gramps.'))
    if (!levels.length) {
      chart.append(element('small', 'No parents visible for the starting person.'))
      return
    }
    browse = element('button')
    browse.className = 'tree-depth'
    browse.setAttribute('aria-expanded', 'false')
    browse.append(element('strong', distance(levels.length)), element('small', `Browse ${count(route.size - 1)} ▾`))
    browse.onclick = () => explorer.childElementCount ? hideExplorer() : explore(levels.length)
    overview.append(browse)
    if (earliest !== undefined) {
      const first = element('button')
      first.className = 'tree-earliest'
      first.append(element('strong', people[earliest].birth.date), element('small', 'Earliest birth →'))
      first.onclick = () => choose(earliest)
      overview.append(first)
    }
    const bars = element('div')
    const max = Math.max(...levels.map(group => group.length))
    levels.forEach((ids, i) => {
      const row = element('button'), bar = element('i')
      row.setAttribute('aria-label', `${generation(i + 1)}s · ${count(ids.length)}`)
      bar.style.width = `${100 * ids.length / max}%`
      const track = element('span')
      track.append(bar)
      row.append(element('small', String(i + 1)), element('span', generation(i + 1) + 's'), track, element('strong', ids.length))
      row.onclick = () => explore(i + 1)
      bars.append(row)
    })
    chart.append(bars, element('small', 'Choose a generation to see its members. Parents count as one generation back.'))
    if (shared) chart.append(element('small', 'Shared ancestors count once, on their longest line.'))
  }
  function showPath(id, source) {
    trail.replaceChildren()
    chart.querySelector('[aria-current]')?.removeAttribute('aria-current')
    const depth = source.route.get(id)?.depth
    if (!depth) return
    if (ancestry.route.get(id)?.depth === depth) {
      chart.querySelector('div').children[depth - 1].setAttribute('aria-current', 'step')
    }
    const path = []
    for (let at = id; at !== undefined; at = source.route.get(at).child) path.push(at)
    const line = element('div')
    line.setAttribute('role', 'group')
    line.setAttribute('aria-label', 'Path from starting person')
    for (const person of path.reverse()) {
      const step = element(person === id ? 'strong' : 'button', name(people[person]))
      if (person !== id) step.onclick = () => choose(person, { source })
      line.append(step)
    }
    trail.append(element('small', `${generation(depth)} · ${distance(depth)}`), line)
  }
  function ancestors(id, depth = 0) {
    const groups = (origins.get(id) ?? []).filter(group => group.parents.length)
    const paths = element('div')
    paths.className = 'tree-ancestors'
    groups.forEach((group, i) => {
      const pair = element('div')
      pair.className = 'tree-pair'
      for (const parent of group.parents) {
        const line = element('div')
        if (!depth) {
          const previous = ancestors(parent, 1)
          if (previous.childElementCount) line.append(previous)
        }
        const role = depth ? 'Grandparent' : 'Parent'
        line.append(node(parent, groups.length > 1 ? `${role} · Family ${i + 1}` : role))
        pair.append(line)
      }
      paths.append(pair)
    })
    return paths
  }
  let through
  function choose(id, { remember = true, focus = true, source = ancestry, fromMap = false } = {}) {
    if (remember && id !== selected) history.push({ id: selected, through })
    selected = id
    through = source.through
    back.disabled = !history.length
    home.disabled = selected === start
    search.value = ''
    matches.replaceChildren()
    hideExplorer()
    showPath(id, source)
    branch.replaceChildren()
    const parents = origins.get(id) ?? []
    const siblings = [...new Set(parents.flatMap(group => group.children))].filter(child => child !== id)
    relatives(id, parents, siblings)
    if (whole) {
      related.replaceChildren()
      if (!map) {
        mapLife = new AbortController()
        map = wholeTree({ element, people, families, start, name, choose, expand, signal: mapLife.signal })
        if (room.open) map.enlarge.textContent = 'Restore'
        family.append(map.root)
      }
      map.root.hidden = false
      map.select(id, source.route, focus && !fromMap, focus)
      if (focus && !fromMap) map.root.scrollIntoView({ block: 'nearest' })
      return
    }
    related.replaceChildren(chart)
    const diagram = ancestors(id)
    if (diagram.childElementCount) branch.append(diagram)
    const card = node(selected, 'Selected person')
    branch.append(card)
    if (siblings.length) related.append(element('h3', 'Siblings'), ...siblings.map(sibling => node(sibling)))
    const descendants = element('div')
    descendants.className = 'tree-descendants'
    for (const group of households.get(id) ?? []) {
      const household = element('div')
      const partner = group.parents.find(parent => parent !== id)
      if (partner !== undefined) household.append(node(partner, 'Partner or co-parent'))
      if (group.children.length) {
        const children = element('div')
        children.className = 'tree-children'
        children.append(...group.children.map(child => node(child, 'Child')))
        household.append(children)
      }
      if (household.childElementCount) {
        household.setAttribute('role', 'group')
        household.setAttribute('aria-label', `Family ${descendants.childElementCount + 1}`)
        descendants.append(household)
      }
    }
    if (descendants.childElementCount) branch.append(descendants)
    if (branch.childElementCount === 1 && !siblings.length) branch.append(element('small', 'No immediate relatives visible for this person.'))
    if (focus) {
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: 'nearest' })
    }
  }
  function switchView(showAll) {
    if (!showAll) collapse()
    whole = showAll
    nearby.setAttribute('aria-pressed', String(!whole))
    all.setAttribute('aria-pressed', String(whole))
    view.classList.toggle('tree-all', whole)
    if (map) map.root.hidden = !whole
    if (selected === undefined || choosing) return
    const source = through === undefined ? ancestry : ancestryFrom(people, parentIds, start, through)
    choose(selected, { remember: false, focus: !whole, source })
    if (whole) {
      map.focus()
      map.root.scrollIntoView({ block: 'nearest' })
    }
  }
  nearby.onclick = () => switchView(false)
  all.onclick = () => switchView(true)
  back.onclick = () => {
    const last = history.pop()
    const source = last.through === undefined ? ancestry : ancestryFrom(people, parentIds, start, last.through)
    choose(last.id, { remember: false, source })
  }
  home.onclick = () => choose(start)
  const picker = element('div')
  picker.className = 'tree-picker'
  function setStart(id, focus = true) {
    choosing = false
    picker.replaceChildren()
    mapLife?.abort()
    map?.root.remove()
    map = undefined
    if (start === undefined && tree.starts) personal = id
    start = id
    home.textContent = id === personal ? 'Back to me' : 'Starting person'
    history.length = 0
    ancestry = ancestryFrom(people, parentIds, start)
    summaries()
    choose(start, { remember: false, focus: focus && !whole })
    if (whole) map.focus()
  }
  function pickStart() {
    dismiss()
    choosing = true
    hideExplorer()
    search.value = ''
    const message = start !== undefined ? 'Choose a new starting person for this visit.'
      : tree.starts.length ? 'Several people match. Choose your record by ID or dates.'
        : 'No matching record is visible. Search for your name or Gramps ID to start.'
    picker.replaceChildren(element('strong', message))
    if (start !== undefined) {
      const cancel = element('button', 'Cancel')
      cancel.onclick = () => {
        choosing = false
        picker.replaceChildren()
        matches.replaceChildren()
        search.value = ''
        search.focus()
      }
      picker.append(cancel)
    }
    search.oninput()
    search.focus()
  }
  search.oninput = () => {
    dismiss()
    hideExplorer()
    const query = normalize(search.value)
    matches.replaceChildren()
    if (!query && !choosing) return
    const found = query ? [] : tree.starts ?? []
    if (query) {
      const terms = query.split(' ')
      index.forEach((text, i) => { if (terms.every(term => text.includes(term))) found.push(i) })
    }
    if (!query && !found.length) return
    const result = element('small', `${found.length} found`)
    result.role = 'status'
    const list = element('div')
    cards(list, found, choosing ? setStart : choose)
    matches.append(result, list)
    matches.scrollTop = 0
  }
  const family = element('div')
  family.className = 'tree-family'
  family.append(overview, explorer, trail, moves, branch,
    element('small', 'Select a relative or use the arrow keys on the selected person. All recorded parent links count, including adoption.'))
  view.append(navigation, picker, matches, family, tools)
  switchView(false)
  if (tree.starts && tree.starts.length !== 1) pickStart()
  else setStart(tree.starts?.[0] ?? tree.home ?? families.find(group => group.children.length && group.parents.length)?.children[0] ?? 0, false)
  return frame
}

export function genealogyPanel({ element, data, request, signal }) {
  const panel = element('div'), body = element('div'), related = element('div')
  const banner = element('div'), title = element('div'), totals = element('div')
  panel.className = 'tree-panel'
  related.className = 'tree-related'
  banner.className = 'tree-banner'
  totals.className = 'tree-totals'
  title.append(element('small', 'Family tree'), element('h3', data.verifiedTree))
  banner.append(treeSeal(), title, totals)
  panel.append(body)
  const form = element('form')
  form.autocomplete = 'off'
  function field(title, type, limit) {
    const label = element('label', title)
    const input = element('input')
    input.type = type
    input.autocomplete = 'off'
    input.autocapitalize = 'none'
    input.spellcheck = false
    input.required = true
    input.maxLength = limit
    label.append(input)
    form.append(label)
    return input
  }
  const user = field('Gramps username', 'text', 256)
  const password = field('Gramps password', 'password', 1024)
  const choice = element('label'), remember = element('input')
  choice.className = 'tree-remember'
  remember.type = 'checkbox'
  remember.autocomplete = 'off'
  const note = element('span', 'Remember in Mac Keychain')
  note.append(element('small', 'Genealogy will open this tree automatically on either unlocked dashboard, including remembered browsers.'))
  choice.append(remember, note)
  const submit = element('button', 'Sign in to Gramps')
  submit.className = 'primary'
  const controls = element('div'), status = element('small')
  status.role = 'status'
  form.append(choice, submit)
  let job, timer, expires, saved, visit
  function cancel() {
    const checking = controls.hidden
    job?.abort()
    job = undefined
    form.reset()
    controls.hidden = false
    controls.inert = false
    status.textContent = ''
    if (checking) entry()
  }
  function entry(message = '', focus = false, mode) {
    form.reset()
    controls.replaceChildren()
    controls.hidden = false
    controls.inert = false
    status.textContent = message
    const actions = element('div')
    actions.className = 'tree-login'
    function button(label, click, primary = false) {
      const control = element('button', label)
      if (primary) control.className = 'primary'
      control.onclick = click
      actions.append(control)
    }
    if (mode === 'forget') {
      controls.append(element('p', 'Remove this Gramps sign-in from Mac Keychain? Trees already open in other tabs stay visible until closed, locked or expired.'))
      button('Cancel', () => entry('', true))
      button('Forget on both dashboards', () => run('forget'))
    } else if (mode !== 'manual' && saved) {
      controls.append(element('p', 'Your Gramps sign-in is saved in Mac Keychain. You can also use another account for one visit.'))
      button('Open my tree', () => run('open'), true)
      button('Sign in once', () => entry('', true, 'manual'))
      button('Forget sign-in', () => entry('', true, 'forget'))
    } else if (mode !== 'manual' && data.genealogyKeychain && saved === undefined) {
      button('Check Keychain', () => run('status'), true)
      button('Sign in once', () => entry('', true, 'manual'))
    } else {
      choice.hidden = !data.genealogyKeychain || saved !== false
      controls.append(form)
      if (saved) button('Use saved sign-in', () => run('open'))
      else if (data.genealogyKeychain && saved === undefined) button('Check Keychain', () => run('status'))
    }
    if (actions.childElementCount) controls.append(actions)
    if (focus) controls.querySelector('input, button')?.focus()
  }
  function clear(message = '', focus = false) {
    visit?.abort()
    visit = undefined
    cancel()
    clearTimeout(timer)
    expires = 0
    totals.replaceChildren()
    related.replaceChildren()
    body.replaceChildren(element('h4', 'Trace your family back'))
    if (data.sampleTree) {
      const sample = element('button', 'Explore sample tree')
      sample.className = 'primary'
      sample.onclick = () => open(data.sampleTree)
      body.replaceChildren(sample)
      if (focus) sample.focus()
    } else if (data.genealogy) {
      body.append(controls, status, element('small', 'Read-only · This tab clears the tree after 15 minutes.'))
      entry(message, focus)
    }
  }
  const expired = 'Tree closed. Open it again for a fresh copy.'
  function open(tree, fromKeychain = false) {
    visit = new AbortController()
    body.replaceChildren(familyView({ element, tree, clear, totals, related, signal: visit.signal, fromKeychain }))
    if (tree.save) {
      saved = tree.save === 'unconfirmed' ? undefined : true
      status.textContent = ({
        saved: 'Sign-in saved in Mac Keychain. Next time, Genealogy will open your tree automatically.',
        exists: 'An existing sign-in was kept. This visit uses the details you just entered.',
        unconfirmed: 'Tree opened. Couldn’t confirm the Keychain save. Reopen Genealogy to check.',
      })[tree.save]
      body.prepend(status)
    }
    expires = Date.now() + 15 * 60_000
    timer = setTimeout(() => clear(expired), 15 * 60_000)
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (user.value.trim() && password.value) run('manual')
  }
  async function run(action) {
    if (job || signal.aborted) return
    const controller = new AbortController()
    job = controller
    const automatic = action === 'status'
    controls.hidden = automatic
    controls.inert = true
    async function send(fields) {
      const pending = request('/genealogy', fields, controller.signal)
      password.value = ''
      const response = await pending
      if (!response.ok) throw new Error()
      const result = await response.json()
      controller.signal.throwIfAborted()
      return result
    }
    try {
      if (automatic) {
        status.textContent = 'Checking Mac Keychain…'
        const info = await send({ action: 'status' })
        if (typeof info.saved !== 'boolean') throw new Error()
        saved = info.saved
        if (!saved) return entry()
        action = 'open'
      }
      status.textContent = action === 'open' ? 'Opening your tree with Mac Keychain…'
        : action === 'forget' ? 'Removing the saved sign-in…' : 'Checking the tree on the Mac…'
      const result = await send(action === 'manual'
        ? { username: user.value.trim(), password: password.value, ...(!choice.hidden && remember.checked && { remember: true }) }
        : { action, ...(action === 'forget' && { confirm: true }) })
      if (action === 'forget') {
        if (result.saved !== false) throw new Error()
        saved = false
        entry('Saved sign-in removed from both dashboards.', true)
        return
      }
      if (result.error === 'missing') {
        saved = false
        entry('No saved sign-in was found. Enter your Gramps details.', true)
        return
      }
      if (result.error) {
        const message = ({
          login: action === 'open' ? 'Gramps rejected the saved sign-in. Choose Forget sign-in to save new details.'
            : 'Gramps could not sign you in. Check your Gramps username and password.',
          keychain: 'Couldn’t read Mac Keychain. Try again or choose Sign in once.',
          busy: 'Gramps is busy. Wait a moment before trying again.',
          tree: 'The active tree does not match the verified tree. No records loaded.',
          limit: 'This tree exceeds the dashboard limit of 5,000 people or families. Open Gramps Web on the Mac.',
        })[result.error] ?? 'Unable to open this tree.'
        if (action === 'open') entry(message)
        else status.textContent = message
        return
      }
      form.reset()
      open(result, action === 'open')
      if (automatic) return
      const target = body.querySelector('.tree-focus') ?? body.querySelector('input[type=search], .tree-tools button')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    } catch {
      if (controller.signal.aborted) return
      if (action === 'status') {
        saved = undefined
        entry('Couldn’t check Mac Keychain. Sign in once or try again.', false, 'manual')
      } else if (action === 'forget') {
        entry('Couldn’t confirm removal. Reopen Genealogy to check before trying again.', true)
      } else if (action === 'open') {
        entry('Tree unavailable. Check Gramps Web on the Mac and try again.')
      } else status.textContent = 'Tree unavailable. Check Gramps Web on the Mac and try again.'
    } finally {
      if (controller === job) {
        password.value = ''
        controls.hidden = false
        controls.inert = false
        job = undefined
      }
    }
  }
  function checkExpiry() {
    if (expires && Date.now() >= expires) clear(expired)
  }
  document.addEventListener('visibilitychange', checkExpiry, { signal })
  signal.addEventListener('abort', () => {
    visit?.abort()
    cancel()
    clearTimeout(timer)
    body.replaceChildren()
    totals.replaceChildren()
    related.replaceChildren()
  })
  clear()
  if (data.sampleTree) open(data.sampleTree)
  function show(active, { openSaved = false } = {}) {
    if (!active) {
      visit?.signal.dispatchEvent(new Event('deactivate'))
      cancel()
    }
    else {
      checkExpiry()
      if (openSaved && !expires && data.genealogy && data.genealogyKeychain && !data.sampleTree) run('status')
    }
  }
  return { banner, panel, related, show }
}
