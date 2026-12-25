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

function familyView({ element, tree, clear, totals, related }) {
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
  tools.append(element('small', `Read-only · Loaded ${new Date(tree.checked).toLocaleTimeString()} · Closes after 15 minutes`), close)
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
  const home = element('button', tree.starts ? 'Back to me' : 'Starting person')
  const navigation = element('div')
  navigation.className = 'tree-nav'
  navigation.append(search, back, home)
  const overview = element('div'), explorer = element('div'), trail = element('div')
  overview.className = 'tree-overview'
  explorer.className = 'tree-explorer'
  trail.className = 'tree-trail'
  let start, selected, ancestry, choosing, chart, browse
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
  function hideExplorer() {
    explorer.replaceChildren()
    browse?.setAttribute('aria-expanded', 'false')
  }
  function explore(depth) {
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
  function choose(id, { remember = true, focus = true, source = ancestry } = {}) {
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
    related.replaceChildren(chart)
    const parents = origins.get(id) ?? []
    const diagram = ancestors(id)
    if (diagram.childElementCount) branch.append(diagram)
    const card = node(selected, 'Selected person')
    branch.append(card)
    const siblings = [...new Set(parents.flatMap(group => group.children))].filter(child => child !== id)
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
    start = id
    history.length = 0
    ancestry = ancestryFrom(people, parentIds, start)
    summaries()
    choose(start, { remember: false, focus })
  }
  function pickStart() {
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
  family.append(overview, explorer, trail, branch,
    element('small', 'Select a relative to follow their branch. All recorded parent links count, including adoption.'))
  view.append(navigation, picker, matches, family, tools)
  if (tree.starts && tree.starts.length !== 1) pickStart()
  else setStart(tree.starts?.[0] ?? tree.home ?? families.find(group => group.children.length && group.parents.length)?.children[0] ?? 0, false)
  return view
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
  note.append(element('small', 'Anyone with either dashboard unlocked, including remembered browsers, can open this tree.'))
  choice.append(remember, note)
  const submit = element('button', 'Sign in to Gramps')
  submit.className = 'primary'
  const controls = element('div'), status = element('small')
  status.role = 'status'
  form.append(choice, submit)
  let job, timer, expires, saved, visible
  function cancel() {
    job?.abort()
    job = undefined
    form.reset()
    controls.inert = false
    status.textContent = ''
  }
  function entry(message = '', focus = false, mode = saved ? 'saved' : 'manual') {
    form.reset()
    controls.replaceChildren()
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
    } else if (mode === 'saved') {
      controls.append(element('p', 'Your Gramps sign-in is saved in Mac Keychain.'))
      button('Open my tree', () => run('open'), true)
      button('Sign in once', () => entry('', true, 'manual'))
      button('Forget sign-in', () => entry('', true, 'forget'))
    } else {
      choice.hidden = !data.genealogyKeychain || saved !== false
      controls.append(form)
      if (saved) button('Use saved sign-in', () => entry('', true))
    }
    if (actions.childElementCount) controls.append(actions)
    if (focus) controls.querySelector('input, button')?.focus()
  }
  function clear(message = '', focus = false) {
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
  function open(tree) {
    body.replaceChildren(familyView({ element, tree, clear, totals, related }))
    if (tree.save) {
      saved = tree.save === 'unconfirmed' ? undefined : true
      status.textContent = ({
        saved: 'Sign-in saved in Mac Keychain. Next time, choose Open my tree.',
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
    if (action === 'status') controls.replaceChildren()
    controls.inert = true
    status.textContent = action === 'status' ? 'Checking for a saved sign-in…'
      : action === 'forget' ? 'Removing the saved sign-in…' : 'Checking the tree on the Mac…'
    try {
      const pending = request('/genealogy', action === 'manual'
        ? { username: user.value.trim(), password: password.value, ...(!choice.hidden && remember.checked && { remember: true }) }
        : { action, ...(action === 'forget' && { confirm: true }) }, controller.signal)
      password.value = ''
      const response = await pending
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (controller.signal.aborted) return
      if (action === 'status') {
        if (typeof result.saved !== 'boolean') throw new Error()
        saved = result.saved
        entry()
        return
      }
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
        status.textContent = ({
          login: action === 'open' ? 'Gramps rejected the saved sign-in. Choose Forget sign-in to save new details.'
            : 'Gramps could not sign you in. Check your Gramps username and password.',
          keychain: 'Couldn’t read Mac Keychain. Try again or choose Sign in once.',
          busy: 'Gramps is busy. Wait a moment before trying again.',
          tree: 'The active tree does not match the verified tree. No records loaded.',
          limit: 'This tree exceeds the dashboard limit of 5,000 people or families. Open Gramps Web on the Mac.',
        })[result.error] ?? 'Unable to open this tree.'
        return
      }
      form.reset()
      open(result)
      const target = body.querySelector('.tree-focus') ?? body.querySelector('input[type=search], .tree-tools button')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    } catch {
      if (controller.signal.aborted) return
      if (action === 'status') {
        saved = undefined
        entry('Couldn’t check Mac Keychain. Sign in once or reopen Genealogy to try again.')
      } else if (action === 'forget') {
        entry('Couldn’t confirm removal. Reopen Genealogy to check before trying again.', true)
      } else status.textContent = 'Tree unavailable. Check Gramps Web on the Mac and try again.'
    } finally {
      if (controller === job) {
        password.value = ''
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
    cancel()
    clearTimeout(timer)
    body.replaceChildren()
    totals.replaceChildren()
    related.replaceChildren()
  })
  clear()
  if (data.sampleTree) open(data.sampleTree)
  function show(active) {
    if (!active) cancel()
    else {
      checkExpiry()
      if (!visible && !expires && data.genealogyKeychain && !data.sampleTree) run('status')
    }
    visible = active
  }
  return { banner, panel, related, show }
}
