import { bindCamera } from './camera.js'
import { directed, projectBridges } from './bridges.js'
import { connectionStyle } from './roots.js'
import { label } from './feeds.js'
import { bindLocations } from './locations.js'

export const exploreHash = /^#explore(?:=([a-z0-9-]+))?(?:\/(progress|sources|locations))?$/
const $ = selector => document.querySelector(selector)
const path = (project, lens = 'map') => `#explore${project ? '=' + project.alias : ''}${lens === 'map' ? '' : '/' + lens}`
const number = count => count.toLocaleString()
const amount = (count, unit) => `${number(count)} ${unit}${count === 1 ? '' : 's'}`
const date = value => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
const checked = value => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const scope = { folder: '', direct: false, groupPage: 0, level: 0, page: 0, scroll: 0, branch: '', leaves: false,
  opened: null, peers: [], checked: null }
const defaults = { ...scope, query: '', kind: '', order: 'recent', gallery: false, selected: '' }

export function bindExplorer({ data, projects, planner, files, tasks, request, artwork, show, element, icon, signal, universe, homeSection, gather, reviewImage }) {
  const panel = $('#explorer')
  const graph = $('#explore-map')
  const plane = $('#map-plane')
  const scenery = $('#map-scenery')
  const camera = bindCamera({ frame: $('#map-camera'), plane, controls: $('#map-controls'), signal, element })
  const items = $('#map-items')
  const tabs = $('#map-tabs')
  const brief = $('#map-brief')
  const status = $('#map-status')
  const inventory = $('#map-inventory')
  const trail = $('#map-trail')
  const groups = $('#map-groups')
  const query = $('#map-filter')
  const kind = $('#map-kind')
  const order = $('#map-order')
  const pages = $('#map-pages')
  const page = pages.querySelector('input')
  const layout = $('#map-layout')
  const refresh = $('#map-refresh')
  const alternative = $('#explore-alternative')
  const locations = bindLocations({ panel: alternative, projects, mac: !!files, gather, request, show, element, icon, signal, universe, reviewImage,
    navigate(alias) { location.hash = path(projects.get(alias), 'locations') } })
  const gathered = $('#gather-locations')
  if (gathered && gather) {
    gathered.hidden = false
    gathered.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return
      event.preventDefault()
      locations.choose('', 'gather')
    }
  }
  const title = $('#explore-title')
  const caption = $('#map-caption')
  // Session-only view state. In particular, search strings, paths, file IDs
  // and camera positions never go into history.state, URLs or browser storage.
  const views = new Map()
  let project, lens, view, start, job, delay, rows, unfold, bridges = []
  const poster = item => artwork(item.poster.fallback ?? item.poster, undefined, item.alias)
  function link(text, href) {
    const node = element('a', text)
    node.href = href
    return node
  }
  function button(text, action) {
    const node = element('button', text)
    node.onclick = action
    return node
  }
  function line(heading, ...details) {
    const body = element('span')
    body.append(element('strong', heading))
    for (const detail of details) if (detail) body.append(element('small', detail))
    return body
  }
  function enter(alias, from) {
    const target = path(projects.get(alias))
    if (location.hash === target && view?.between) return toggleBridges(false)
    if (location.hash === target) return window.scrollTo(0, 0)
    if (!project && view) view.selected = alias
    start = from.getBoundingClientRect()
    location.hash = target
  }
  function projectLink(item) {
    const node = link('', path(item))
    node.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return
      event.preventDefault()
      enter(item.alias, node.querySelector('.art') || node)
    }
    return node
  }
  function planning(item) {
    const { plan, step, task, loading } = planner.project(item.alias)
    const state = plan?.state ?? (loading ? 'Reading plan…' : planner.available() ? 'No plan yet' : 'Plan unavailable')
    const next = step?.next || task?.title || (plan?.lead ? 'Selected task closed or unavailable' : '')
    const dates = []
    if (task?.due) dates.push(`Task due ${label(task.due.slice(0, 10))}`)
    if (step?.follow) dates.push(`Follow up ${label(step.follow)}`)
    if (plan?.deadline) dates.push(`Deadline ${label(plan.deadline)}`)
    if (plan?.revisit) dates.push(`Review ${label(plan.revisit)}`)
    if (plan?.target) dates.push(`Target ${label(plan.target)}`)
    return { plan, step, task, state, next, dates }
  }
  function summary() {
    const paths = button(view.between ? 'Back to map' : `Between projects · ${number(bridges.length)}`,
      () => toggleBridges(!view.between))
    paths.id = 'map-between'
    paths.prepend(icon(view.between ? 'arrow-left' : 'nodes'))
    if (view.between) {
      const top = element('div')
      top.className = 'map-top'
      top.append(paths)
      if (bridges.length > 1) {
        const step = n => {
          const index = bridges.findIndex(b => b.key === view.bridge)
          chooseBridge(bridges[(index + bridges.length + n) % bridges.length])
        }
        top.append(button('Previous', () => step(-1)), button('Next', () => step(1)))
      }
      brief.replaceChildren(top, element('h2', 'Between projects'))
      return
    }
    paths.hidden = !bridges.length
    if (!project) {
      const all = data.projects.map(planning)
      const lead = all.filter(item => item.task).length
      const waiting = all.filter(item => item.state === 'Waiting').length
      const text = planner.available() ? `${lead} with a next task · ${waiting} waiting` : all[0]?.state
      const count = element('h2', amount(data.projects.length, 'project'))
      brief.replaceChildren(count, element('p', text), paths)
      return
    }
    const { plan, next, dates, state } = planning(project)
    const top = element('div')
    top.className = 'map-top'
    const details = link('Project details', `#project=${project.alias}`)
    details.append(icon('right'))
    top.append(element('strong', state), details, paths)
    if (universe.editable?.()) {
      const edit = button('Edit map', () => universe.edit(project))
      edit.id = 'edit-map'
      top.append(edit)
    }
    if (planner.available()) top.append(button(plan ? 'Edit plan' : 'Add plan', () => planner.editPlan(project)))
    const purpose = universe.description(project.alias).purpose
    const goal = plan?.milestone || plan?.goal || purpose || project.summary || project.kind
    brief.replaceChildren(top, element('h2', goal))
    if (purpose && purpose !== goal) brief.append(element('small', purpose))
    if (next) {
      const action = element('p')
      action.append(element('strong', 'Next · '), next)
      brief.append(action)
    }
    if (dates.length) brief.append(element('small', dates.join(' · ')))
  }
  function overview() {
    const list = [...data.projects]
    if (view.tab === 'activity') list.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    if (view.tab === 'next') list.sort((a, b) => Number(!!planning(b).next) - Number(!!planning(a).next))
    status.textContent = view.tab === 'activity' ? 'Last recorded updates · Project registry'
      : view.tab === 'next' ? 'Selected tasks and dates · Project plans' : 'Open a project to see files and connections.'
    const focus = items.querySelector(':focus')?.hash
    items.replaceChildren()
    for (const item of list) {
      const { state, plan, next, dates } = planning(item)
      const row = projectLink(item)
      const update = view.tab === 'activity'
      const text = update ? item.note || 'No recorded update' : next || plan?.milestone || plan?.goal || item.summary
      const dateOrState = update ? item.date || 'Undated' : state
      const nextLine = view.tab === 'next' && dates.length ? dates.join(' · ') : ''
      row.append(poster(item), line(item.name, update && next ? `Next · ${next}` : '', text, nextLine),
        element('time', dateOrState))
      items.append(row)
      if (focus === row.hash) row.focus({ preventScroll: true })
    }
  }
  function progress() {
    const focus = alternative.querySelector(':focus')?.getAttribute('aria-label')
    const header = element('div')
    header.className = 'progress-row headings'
    for (const name of ['Project', 'Where it stands', 'Milestone & goal', 'Next step', 'Dates']) header.append(element('span', name))
    alternative.replaceChildren(header)
    // Show the selected plan immediately, even on a phone where a single
    // row can fill the screen. Leave the other projects in catalog order.
    const ordered = project ? [project, ...data.projects.filter(item => item.alias !== project.alias)] : data.projects
    for (const item of ordered) {
      const { plan, task, step, state, next, dates } = planning(item)
      const row = element('div')
      row.className = 'progress-row'
      row.dataset.state = state
      if (item === project) row.classList.add('current')
      const name = projectLink(item)
      if (item === project) name.setAttribute('aria-current', 'true')
      name.append(poster(item), line(item.name, state))
      const status = line(plan?.progress || item.note || 'No recorded update',
        plan?.progress ? `Reviewed ${label(plan.reviewed)}` : `Registry · ${item.date ?? 'Undated'}`)
      const goal = line(plan?.milestone || plan?.goal || 'No milestone set', plan?.milestone && plan.goal)
      const action = line(next || 'No task selected', step?.next && task.title)
      const when = line(dates[0] || 'No date set', ...dates.slice(1))
      row.append(name, status, goal, action, when)
      if (planner.available()) {
        const edit = button('Edit plan', () => planner.editPlan(item))
        edit.setAttribute('aria-label', `Edit plan: ${item.name}`)
        when.append(edit)
        if (task) action.append(button('Edit next step', () => planner.editStep(task)))
      }
      alternative.append(row)
      if (focus) Array.from(row.querySelectorAll('button')).find(b => b.ariaLabel === focus)?.focus({ preventScroll: true })
    }
  }
  planner.observe(() => {
    if (panel.hidden) return
    if (lens === 'progress') progress()
    if (lens === 'map') {
      summary()
      if (!project && !view.between) overview()
    }
  })

  function sources() {
    const list = element('div')
    list.className = 'source-cards'
    alternative.replaceChildren(element('p', 'Each source keeps its own access rules. Open a source to check its current connection.'), list)
    function card(name, symbol, href, description) {
      const block = element('article')
      const go = typeof href === 'string' ? link(name, href) : button(name, href)
      go.prepend(icon(symbol))
      go.append(icon('right'))
      block.append(go, element('p', description))
      list.append(block)
      return block
    }
    if (files) {
      const mac = card('Mac files', 'mac', project ? `#files=${project.alias}` : '#files',
        'Eligible local files only. Hidden items, protected folders and cloud placeholders are excluded.')
      const info = element('p', 'Checking the Mac index…')
      info.role = 'status'
      mac.append(info)
      const active = job.signal
      request('/library', { view: 'coverage' }, active).then(async response => {
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (active.aborted) return
        const total = result.totals[project?.alias]
        const scope = project ? project.name : 'All folders'
        const counts = total ?? result
        const missing = project && (!total?.available || result.roots.find(root => root.name === 'GitHub')?.errors)
        info.textContent = project && !total ? 'No reviewed project folder.'
          : `${scope} · ${amount(counts.files, 'file')} · ${amount(counts.assets, 'media asset')}${missing ? ' · Incomplete' : ''}`
        const latest = result.latest[project?.alias]
        if (latest) mac.append(element('small', `Latest file change · ${checked(latest)}`))
        mac.append(element('small', `Index checked · ${checked(result.checked)}`))
        const roots = element('details')
        roots.append(element('summary', 'All Mac folders'))
        for (const root of result.roots) {
          const result = !root.available ? 'Unavailable' : `${number(root.count)}${root.errors ? ' · Partial' : ''}`
          roots.append(element('p', `${root.name} · ${result}`))
        }
        mac.append(roots)
      }).catch(() => { if (!active.aborted) info.textContent = 'Mac index unavailable. Open Files to refresh.' })
    }
    card('Locations and copies', 'copy', path(project, 'locations'), 'Find a file in the Mac index or a saved Gather inventory. Compare checksums and see what was last observed.')
    card('Project registry', 'book', '#connections', 'Recorded updates, components and evidence for operating requirements and shared locations.')
    if (data.networkInventory) card('Network inventory', 'nodes', '#connection=network-inventory',
      'Saved equipment, gateway interfaces, storage capacity, backup evidence and component versions.')
    card('Knowledge graph', 'spark', '#knowledge', data.knowledge
      ? 'Explore concepts and their links in Personal OKF. Read-only, on request.'
      : 'Explore a fictional OKF bundle in 3D. The Personal reader is off.')
    if (data.photos) {
      card('Synology Photos', 'photos', '#photos', 'Indexed photographs and videos. Browse Personal and Shared separately.')
      card('Synology File Station', 'storage', '#nas', 'Browse permitted NAS folders one page at a time. Preview or save supported files up to 32 MiB.')
    }
    if (tasks) card('Tasks', 'star', '#tasks', 'Personal and work tasks. Editing follows each store’s permissions.')
    card('Planning', 'calendar', '#overview', 'Project plans, highlighted tasks and saved next steps.')
    if (data.calendar) card('Calendar', 'calendar', '#ahead', 'Upcoming events and planning dates.')
    if (data.genealogy) card('Genealogy', 'nodes', '#genealogy', data.genealogyKeychain
      ? 'Explore the read-only family tree. Genealogy uses your saved Mac Keychain sign-in when available.'
      : 'Sign in to Gramps to explore the read-only family tree.')
    else if (data.gramps) card('Gramps Web', 'nodes', '#connection=gramps', 'Genealogy and family tree research on this Mac.')
    if (data.weather) card('Conditions', 'home', '#conditions', 'Station observations and hourly forecasts for the house and cabin.')
    if (data.mailbox) card('Inbox', 'envelope', () => homeSection($('#inbox-panel')), 'Recent message headers on Home. Read-only.')
    if (data.bluesky) card('Bluesky', 'bubble', () => homeSection($('#bluesky-panel')), 'Public Following and Discover posts on Home.')
    if (data.reading) card('Reading', 'book', '#reading', 'Headlines, saved articles and research.')
    if (data.trending) card('GitHub Trending', 'star', () => homeSection($('#trending-panel')), 'Monthly Python rankings. Choose Load rankings on Home to check GitHub.')
    if (data.spaces) card('Spaces', 'nodes', '#account', 'Private groups through your connected account.')
    if (data.cloudflare) card('Cloudflare', 'nodes', () => homeSection($('#cloud-panel')), 'Read-only account inventory on Home.')
    const engine = data.connections.find(item => item.inventory)
    if (engine) card('Containers', 'cube', `#connection=${engine.id}`, 'Running and stopped containers grouped by project.')
    card('Gather photos', 'albums', '#photos=gather', 'Inspect selected files and folders for this visit.')
  }

  function node(control, art, name, detail, marble = false) {
    control.classList.add('map-node')
    if (marble) control.classList.add('map-glass')
    control.setAttribute('aria-label', name)
    control.title = detail ? `${name} · ${detail}` : name
    const tag = element('span', name)
    tag.className = 'map-tag'
    if (detail) tag.append(element('small', detail))
    control.append(art, tag)
    if (!plane.childElementCount) control.classList.add('map-core')
    control.onfocus = control.onmouseenter = () => { caption.textContent = control.title }
    control.onblur = control.onmouseleave = () => { caption.textContent = plane.dataset.caption }
    plane.append(control)
    return control
  }
  function render(edges = []) {
    const marks = Array.from(plane.querySelectorAll('.map-node'))
    const name = i => marks[i].querySelector('.map-tag').firstChild.textContent
    for (let i = 1; i < marks.length; i++) {
      const mark = marks[i]
      if (!project || view.between || mark.dataset.tie) continue
      const count = Number(mark.dataset.count ?? 1)
      const parent = Number(mark.dataset.parent ?? 0)
      const qty = mark.dataset.count ? amount(count, mark.dataset.unit || 'file') : ''
      edges.push({ a: parent, b: i, member: true, count, reason: mark.dataset.reason || qty || 'Item in this view' })
    }
    for (const edge of edges) {
      edge.style = connectionStyle(edge.kind, edge.count)
      const joiner = edge.member || edge.kind === 'contains' ? ' › ' : edge.directed ? ' → ' : ' ↔ '
      edge.title ??= `${name(edge.a)}${joiner}${name(edge.b)}`
    }
    camera.build(edges, start, unfold || !!start)
    start = null
    unfold = false
  }
  function center() {
    plane.replaceChildren()
    plane.classList.remove('between')
    plane.dataset.accent = project ? universe.description(project.alias).accent : 'emerald'
    plane.classList.toggle('wide-orbit', !project)
    if (project) {
      const up = view.trail.length && view.tab !== 'links'
      const core = up ? button('', () => ascend(true)) : link('', `#project=${project.alias}`)
      node(core, poster(project), project.name, '', true)
      core.setAttribute('aria-label', `${project.name} · ${up ? 'Project root' : 'Project details'}`)
    } else {
      const orb = element('img')
      orb.alt = ''
      orb.src = $('#sunset img')?.src || '/sanctum.webp'
      node(button('', () => $('#palantir').click()), orb, 'Explore', '', true)
      const edges = []
      const visible = data.projects.slice(0, 11)
      const home = button('', () => $('#expand-place').click())
      node(home, icon('home'), 'Home Hub', '', true)
      const indices = new Map()
      const enqueue = files && files.thumbnailQueue(job.signal)
      for (const item of visible) {
        const meta = universe.description(item.alias)
        indices.set(item.alias, plane.childElementCount)
        const mark = node(projectLink(item), poster(item), item.name, meta.purpose || item.kind, true)
        if (view.selected === item.alias) mark.setAttribute('aria-current', 'true')
      }
      // Bound the overview. Every path, including shared hosts and additional
      // files, is individually selectable in Between projects.
      let work = 0, folders = 0
      for (const bridge of bridges) {
        const ends = bridge.ends.filter(end => indices.has(end.alias))
        if (ends.length < 2) continue
        if (bridge.location ? bridge.resource.kind !== 'checkout' || ++folders > 2 : ++work > 3) continue
        const open = () => toggleBridges(true, bridge)
        if (bridge.kind) {
          const [a, b] = ends
          edges.push({ a: indices.get(a.alias), b: indices.get(b.alias), kind: bridge.kind,
            directed: directed(bridge.kind), reason: bridge.reason, open,
            title: a.item && `${a.project.name} · ${a.item.name} ${directed(bridge.kind) ? '→' : '↔'} ${b.project.name} · ${b.item.name}` })
        } else {
          const at = plane.childElementCount
          const label = bridge.location ? bridge.name.split('/').at(-1) : bridge.name
          const art = bridge.item ? fileArt(bridge.item, enqueue) : icon(bridge.location ? 'folder' : 'nodes')
          const hub = node(button('', open), art, label, amount(ends.length, 'project'), true)
          hub.classList.add('map-hub', 'map-junction')
          hub.setAttribute('aria-label', `${label} · ${bridge.location ? 'Shared checkout' : 'Between projects'}`)
          for (const end of ends) {
            const a = indices.get(end.alias)
            const mark = plane.children[a]
            if (!mark.dataset.parent) mark.dataset.parent = at
            edges.push({ a, b: at, kind: end.kind, directed: directed(end.kind), reason: end.reason, open })
          }
        }
      }
      render(edges)
    }
    caption.textContent = plane.dataset.caption = project ? project.kind : bridges.length
      ? 'Select a line to see why' : 'Open a marble to explore'
  }
  function paint() {
    scenery.replaceChildren()
    if (project) scenery.append(poster(project))
  }
  function inspect(item) {
    if (view.between) view.bridgeSelection = item.id
    else {
      view.selected = item.id
      if (view.tab === 'links') trace(item)
    }
    for (const node of panel.querySelectorAll('[data-record]')) {
      if (node.dataset.record === item.id) node.setAttribute('aria-current', 'true')
      else node.removeAttribute('aria-current')
    }
    // Saving a private annotation can rebuild the source row while the
    // inspector is open. Restore keyboard focus to its replacement on close.
    const origin = plane.contains(document.activeElement) ? plane : view.between ? groups : items
    const current = view
    const preview = $('#preview')
    preview.addEventListener('close', () => {
      if (preview.open || panel.hidden || current !== view || lens !== 'map') return
      // With a detached opener Chromium can still report the dialog's
      // close button as the active element while dispatching close.
      if (document.activeElement !== document.body && !preview.contains(document.activeElement)) return
      const target = [...origin.querySelectorAll('[data-record]')].find(node => node.dataset.record === item.id)
        ?? $('#map-camera')
      target.focus({ preventScroll: true })
    }, { once: true, signal })
    camera.redraw()
    show(item)
  }
  function control(item) {
    if (item.component) return button('', () => trace(item))
    const node = item.project ? projectLink(item.project) : item.href ? link('', item.href) : button('', () => inspect(item))
    if (!item.href) {
      node.dataset.record = item.id
      if ((view.between ? view.bridgeSelection : view.selected) === item.id) node.setAttribute('aria-current', 'true')
    }
    return node
  }

  function updateBridges() {
    bridges = projectBridges(projects, data.connections, universe.snapshot())
      .filter(bridge => !project || bridge.ends.some(end => end.alias === project.alias))
  }
  function toggleBridges(on, bridge) {
    if (on) {
      view.scroll = items.scrollTop
      view.bridge = bridge?.key ?? view.bridge
      view.pair = null
    }
    view.between = on
    unfold = true
    camera.set(on ? {} : view.pose)
    summary()
    load()
    $('#map-camera').focus({ preventScroll: true })
  }
  function chooseBridge(bridge, pair) {
    view.bridge = bridge.key
    view.pair = pair
    const focus = items.contains(document.activeElement)
    const scroll = items.scrollTop
    unfold = true
    camera.set({})
    load()
    items.scrollTop = scroll
    const selected = items.querySelector('[aria-current]')
    if (focus) selected?.focus({ preventScroll: true })
    if (selected && items.scrollHeight > items.clientHeight) selected.scrollIntoView({ block: 'nearest' })
  }
  function fileArt(file, enqueue) {
    const art = element('span')
    art.className = 'art symbol'
    art.textContent = file.name.split('.').at(-1).slice(0, 5).toUpperCase()
    if (enqueue && !file.tooLarge && file.type && (file.kind === 'image' || file.pages)) enqueue(art, file, job.signal)
    return art
  }
  function between() {
    const route = bridges.find(b => b.key === view.bridge) || bridges[0]
    if (!route) {
      view.bridge = view.pair = null
      return toggleBridges(false)
    }
    if (view.bridge !== route.key) view.pair = null
    view.bridge = route.key
    plane.replaceChildren()
    plane.dataset.accent = 'emerald'
    plane.classList.remove('wide-orbit')
    plane.classList.add('between')
    const { ends, resource, item } = route
    const left = ends.find(end => end.alias === (project?.alias ?? view.pair?.[0])) || ends[0]
    const right = ends.find(end => end !== left && end.alias === view.pair?.[1]) || ends.find(end => end !== left)
    // Direct relationships retain the recorded direction even if the
    // destination is the currently open project.
    const pair = route.kind ? ends : [left, right]
    const edges = []
    const enqueue = files && files.thumbnailQueue(job.signal)
    function fileMark(file) {
      const mark = node(control({ ...file, local: true }), fileArt(file, enqueue), file.name, file.path)
      mark.classList.add('map-object')
    }
    function inspectButton(name, file) {
      const open = button(name, () => inspect({ ...file, local: true }))
      open.dataset.record = file.id
      facts.append(open)
    }
    for (const { project: owner, part } of pair) {
      const mark = node(projectLink(owner), poster(owner), owner.name, part || owner.kind, true)
      mark.classList.add('map-world')
    }
    const title = bridge => bridge.name || `${bridge.ends[0].project.name} · ${connectionStyle(bridge.kind).label} · ${bridge.ends[1].project.name}`
    const facts = element('div')
    facts.className = 'bridge-facts'
    facts.setAttribute('role', 'status')
    facts.append(element('strong', pair[0].item ? `${pair[0].item.name} · ${connectionStyle(route.kind).label} · ${pair[1].item.name}` : title(route)))
    if (route.kind) {
      const offset = pair[0].item ? 2 : 0
      if (offset) pair.forEach(({ item }, i) => {
        fileMark(item)
        edges.push({ a: i, b: i + offset, kind: 'contains', internal: true, reason: pair[i].reason })
      })
      edges.push({ a: offset, b: 1 + offset, kind: route.kind, directed: directed(route.kind), reason: route.reason })
      facts.append(element('small', route.reason))
      if (offset) for (const { item, project } of pair) inspectButton(`Inspect ${project.name} · ${item.name}`, item)
    } else {
      if (item) fileMark(item)
      else {
        const mark = node(link('', `#connection=${resource.id}`), icon(route.location ? 'folder' : 'nodes'),
          resource.name, 'Connection details', true)
        mark.classList.add('map-hub', 'map-object')
      }
      pair.forEach(({ project: owner, kind, reason }, i) => {
        edges.push({ a: i, b: 2, kind, directed: directed(kind), reason })
        facts.append(element('p', `${owner.name} · ${connectionStyle(kind).label}`), element('small', reason))
      })
      if (item) inspectButton('Inspect file', item)
      else facts.append(link('View record', `#connection=${resource.id}`))
      if (route.location) facts.append(element('small', 'A shared location alone establishes no dependency or access.'))
      if (ends.length > 2) {
        for (const [i, current] of pair.entries()) {
          if (!i && project) continue
          const picker = element('select')
          picker.setAttribute('aria-label', i ? 'Second project' : 'First project')
          for (const end of ends) if (end !== pair[1 - i]) picker.add(new Option(end.project.name, end.alias))
          picker.value = current.alias
          picker.onchange = () => {
            chooseBridge(route, pair.map((end, n) => n === i ? picker.value : end.alias))
            groups.querySelector(`[aria-label="${picker.ariaLabel}"]`)?.focus({ preventScroll: true })
          }
          facts.append(picker)
        }
      }
    }
    groups.hidden = false
    groups.append(facts)
    caption.textContent = plane.dataset.caption = route.kind ? connectionStyle(route.kind).label
      : route.location ? connectionStyle(resource.kind).label : item ? 'Shared file' : 'Shared resource'
    render(edges)
    const index = bridges.indexOf(route)
    const start = Math.floor(index / 12) * 12
    status.textContent = `Connection ${number(index + 1)} of ${number(bridges.length)}`
    for (const b of bridges.slice(start, start + 12)) {
      const row = button('', () => chooseBridge(b))
      const names = b.ends.map(end => end.project.name).join(' · ')
      const kind = b.kind ? connectionStyle(b.kind).label : b.location ? connectionStyle(b.resource.kind).label
        : b.item ? 'Shared file' : 'Shared resource'
      row.append(icon(b.location ? 'folder' : 'nodes'), line(title(b), `${kind} · ${names}`))
      if (route === b) row.setAttribute('aria-current', 'true')
      items.append(row)
    }
    pagination(Math.floor(index / 12), Math.ceil(bridges.length / 12))
  }
  function records(list, captionText, collections = [], containers = [], stamp, total) {
    center()
    caption.textContent = plane.dataset.caption = captionText
    items.replaceChildren()
    rows = list
    const active = job.signal
    const enqueue = files && files.thumbnailQueue(active)
    const previews = new Map()
    const observer = new MutationObserver(changes => {
      for (const { target } of changes) {
        for (const other of previews.get(target.dataset.preview) ?? []) {
          if (target !== other) other.replaceWith(target.cloneNode(true))
        }
      }
    })
    active.addEventListener('abort', () => observer.disconnect(), { once: true })
    function tile(item) {
      if (item.project) return poster(item.project)
      if (!item.local && item.type?.startsWith('image/')) return artwork(item)
      const art = element('span')
      art.className = 'art symbol'
      if (item.component) art.append(icon('cube'))
      else if (item.href) art.append(icon('nodes'))
      else if (['video', 'audio'].includes(item.kind) || item.type?.startsWith('video/')) art.append(icon('play'))
      else if (item.name.includes('.')) art.textContent = item.name.split('.').pop().slice(0, 5).toUpperCase()
      else art.append(icon('book'))
      if (item.local && !item.tooLarge && item.type && (item.kind === 'image' || item.kind === 'font' || item.pages)) {
        if (!previews.has(item.id)) {
          previews.set(item.id, [])
          art.dataset.preview = item.id
          observer.observe(art, { childList: true })
          enqueue(art, item, active)
        }
        previews.get(item.id).push(art)
      }
      return art
    }
    function detail(item) {
      if (item.reason || !item.local) return item.reason || item.path
      const meta = universe.file(item.id)?.display
      return [meta?.featured && 'Featured', meta?.role, meta?.version, date(item.modified), item.kind].filter(Boolean).join(' · ')
    }
    const edges = []
    const inside = view.tab !== 'links' && view.opened
    const current = view.checked === stamp
    const branch = inside ? 1 : 0
    if (inside) {
      const art = current ? tile({ ...view.opened.examples[0], local: true }) : icon('folder')
      const mark = node(button('', () => ascend()), art, view.branch, 'Back one level', true)
      mark.classList.add('map-branch')
      mark.dataset.count = view.level && current ? view.opened.count : total
      mark.dataset.reason = [view.folder, amount(Number(mark.dataset.count), 'file')].filter(Boolean).join(' · ')
      mark.setAttribute('aria-label', `${view.branch} · Back one level`)
      if (current) for (const peer of view.peers) {
        const other = button('', () => {
          const parent = view.trail.pop()
          Object.assign(view, parent)
          kind.value = view.kind
          order.value = view.order
          query.value = view.query
          descend(peer, other, false)
        })
        node(other, tile({ ...peer.examples[0], local: true }), groupName(peer), groupDetail(peer), true)
        other.classList.add('map-peer')
        other.dataset.count = peer.count
        other.dataset.reason = `Neighboring group · ${groupDetail(peer)}`
        other.setAttribute('aria-label', `Switch group · ${groupName(peer)}`)
      }
    }
    const parents = new Map()
    const groupMark = group => {
      const sample = group.examples[0]
      const open = button('', () => descend(group, open))
      const name = groupName(group)
      const text = groupDetail(group)
      const index = plane.childElementCount
      node(open, tile({ ...sample, local: true }), name, text, true)
      open.dataset.group = group.type
      open.dataset.count = group.count
      open.dataset.reason = text
      open.dataset.parent = branch
      open.setAttribute('aria-label', `${name} · ${text}`)
      const badge = element('span', number(group.count))
      badge.className = 'map-count'
      open.append(badge)
      if (group.ids) {
        open.classList.add('map-hub')
        for (const id of group.ids) parents.set(id, index)
      }
      return index
    }
    if (collections.length) {
      // A large project should immediately show what is inside a branch.
      // Prefer a featured example, keeping every member in the paged list.
      const featured = item => universe.file(item.id)?.display.featured
      const preview = !inside && collections.length <= 9 && (collections.find(group => group.examples.some(featured)) || collections[0])
      for (const group of collections) {
        const parent = groupMark(group)
        if (group !== preview) continue
        plane.children[parent].classList.add('map-hub')
        for (const sample of group.examples) {
          const item = { ...sample, local: true, checked: stamp }
          const marker = node(control(item), tile(item), item.name, `${groupName(group)} · ${detail(item)}`)
          marker.dataset.parent = parent
          if (featured(item)) marker.classList.add('featured')
        }
      }
    } else {
      for (const group of containers) groupMark(group)
      const visible = list.slice(0, 12)
      const offset = plane.childElementCount
      for (const [i, item] of visible.entries()) {
        const marker = node(control(item), tile(item), item.name, detail(item), !!item.project)
        const parent = visible.findIndex(other => other.component && other.component === item.owner)
        marker.dataset.parent = parent === -1 ? parents.get(item.id) ?? branch : parent + offset
        if (item.component) marker.classList.add('map-hub')
        if (view.tab === 'links') {
          marker.dataset.step = i
          marker.dataset.reason = item.reason
          if (item.tie) {
            const a = Number(marker.dataset.parent), b = i + offset
            marker.dataset.tie = item.tie
            const incoming = item.direction === 'in'
            edges.push({ a: incoming ? b : a, b: incoming ? a : b, kind: item.tie, reason: item.reason,
              directed: incoming || item.direction === 'out' })
          }
        }
        if (item.local) {
          const record = universe.file(item.id)
          const meta = record?.display
          if (meta?.featured) marker.classList.add('featured')
          for (const relation of meta?.relations ?? []) {
            const j = visible.findIndex(other => other.id === relation.to)
            if (j !== -1) edges.push({ a: i + offset, b: j + offset, kind: relation.kind,
              reason: `Owner · ${record.reviewed} · ${relation.reason}`, directed: directed(relation.kind) })
          }
        }
      }
    }
    for (const [i, item] of list.entries()) {
      const row = control(item)
      row.append(tile(item), line(item.name, detail(item), item.local && item.path.slice(0, item.path.lastIndexOf('/'))))
      if (view.tab === 'links') row.dataset.step = i
      if (item.neighbors?.length) {
        const block = element('article')
        block.append(row)
        for (const neighbor of item.neighbors) {
          const follow = projectLink(neighbor)
          follow.append(poster(neighbor), neighbor.name, icon('right'))
          block.append(follow)
        }
        items.append(block)
      } else items.append(row)
    }
    render(edges)
    items.scrollTop = view.scroll
  }

  // Step through the evidence behind a path without rearranging the map.
  // A component belongs to its project. Only a recorded relation can take
  // the next step from it to another resource.
  function trace(item) {
    if (!rows?.length || view.tab !== 'links') return
    const i = rows.indexOf(item)
    const parent = rows.findIndex(row => row.component && row.component === item.owner)
    view.trace = i
    for (const mark of panel.querySelectorAll('[data-step]')) {
      const step = Number(mark.dataset.step)
      if (step === i || step === parent) mark.setAttribute('aria-current', 'true')
      else mark.removeAttribute('aria-current')
    }
    const route = [project.name, rows[parent]?.name, item.name].filter(Boolean)
    if (item.direction === 'in') route.reverse()
    const sentence = route.join(item.direction === 'in' || item.direction === 'out' ? ' → ' : ' · ')
    caption.textContent = plane.dataset.caption = sentence
    const prev = button('Previous', () => trace(rows[(i + rows.length - 1) % rows.length]))
    const next = button('Next', () => trace(rows[(i + 1) % rows.length]))
    const focus = groups.querySelector(':focus')?.textContent
    const note = element('p', item.reason)
    note.role = 'status'
    groups.replaceChildren(element('strong', sentence), prev, next, note)
    groups.classList.add('map-trace')
    groups.hidden = false
    if (focus) (focus === 'Previous' ? prev : next).focus({ preventScroll: true })
    camera.redraw()
  }
  function links() {
    const list = universe.related(project.alias)
    for (const part of project.components ?? []) {
      list.push({ name: part.name, component: part.key, reason: `Component · Registry · ${part.detail}` })
    }
    for (const item of data.connections) {
      const entry = item.entries.find(entry => entry.alias === project.alias)
      if (!entry) continue
      const relation = { host: 'Shared host', checkout: 'Shared checkout', requires: 'Hosting requirement', used: 'Recorded use' }[entry.relation || item.kind]
      const part = project.components?.find(part => part.key === entry.component)
      const reason = [relation, part?.name, entry.date || 'Registry', entry.detail].filter(Boolean).join(' · ')
      const neighbors = item.entries.filter(e => e.alias !== project.alias).map(e => projects.get(e.alias)).filter(Boolean)
      list.push({ name: item.name, href: `#connection=${item.id}`, reason, neighbors,
        owner: entry.component, tie: entry.relation || item.kind, direction: entry.relation ? 'out' : '' })
    }
    const n = Math.max(1, Math.ceil(list.length / 12))
    pagination(Math.min(n - 1, view.page), n)
    status.textContent = list.length ? 'Components and connections · Shared locations alone imply no dependency.' : 'No recorded connections.'
    records(list.slice(view.page * 12, view.page * 12 + 12), 'Components and connections')
    if (rows.length) trace(rows[view.trace] ?? rows[0])
  }
  function layoutItems() {
    const mode = view.gallery ? 'List view' : 'Gallery view'
    layout.title = mode
    layout.setAttribute('aria-label', mode)
    layout.replaceChildren(icon(view.gallery ? 'list' : 'squares'))
    items.classList.toggle('gallery', view.gallery && !inventory.hidden)
  }
  function pagination(index, count) {
    if (view.between) view.bridgePage = index
    else view.page = index
    page.value = index + 1
    page.max = count
    pages.querySelector('span').textContent = number(count)
    pages.hidden = count < 2
    pages.firstElementChild.disabled = !index
    pages.lastElementChild.disabled = index + 1 === count
  }
  function groupName(group) {
    if (group.type !== 'kind') return group.name
    return Array.from(kind.options).find(option => option.value === group.name)?.textContent ?? group.name
  }
  function groupDetail(group) {
    const size = group.bytes > 1048576 ? `${number(Math.round(group.bytes / 1048576))} MiB` : `${number(group.bytes)} bytes`
    return [group.type === 'kind' && 'In this folder', amount(group.count, 'file'), size, date(group.latest)].filter(Boolean).join(' · ')
  }
  function descend(group, mark, rememberScroll = true) {
    start = mark?.getBoundingClientRect()
    const { trail, ...parent } = view
    trail.push({ ...parent, scroll: rememberScroll ? items.scrollTop : parent.scroll })
    const peers = view.choices.filter(other => other !== group).slice(0, 2)
    Object.assign(view, { page: 0, groupPage: 0, level: 0, leaves: false, scroll: 0, pose: { tilt: parent.pose.tilt },
      branch: groupName(group), opened: group, peers, checked: view.stamp })
    if (group.type === 'folder') view.folder = [view.folder, group.name].filter(Boolean).join('/')
    if (group.type === 'kind') { view.direct = true; kind.value = view.kind = group.name }
    if (group.type === 'range') { view.level = parent.level + 1; view.page = group.page }
    camera.set(view.pose)
    unfold = true
    load()
    $('#map-camera').focus({ preventScroll: true })
  }
  function ascend(all = false) {
    const parent = all ? view.trail.splice(0)[0] : view.trail.pop()
    if (!parent) return
    Object.assign(view, parent)
    camera.set(view.pose)
    query.value = view.query
    kind.value = view.kind
    order.value = view.order
    load()
    $('#map-camera').focus({ preventScroll: true })
  }
  function breadcrumbs() {
    trail.replaceChildren()
    trail.hidden = !view.trail.length
    if (trail.hidden) return
    const back = button('Back', () => ascend())
    back.prepend(icon('arrow-left'))
    trail.append(back)
    if (view.trail.length > 1) trail.append(button('Project root', () => ascend(true)))
    trail.append(element('strong', [...view.trail.map(item => item.branch), view.branch].filter(Boolean).join(' / ')))
  }
  function groupPicker(result) {
    if (!result.groups?.length) return []
    const picker = element('select')
    picker.setAttribute('aria-label', 'Open a group')
    picker.add(new Option(`Open a group · ${number(result.groupCount || result.groups.length)}`, ''))
    for (const [i, group] of result.groups.entries()) {
      picker.add(new Option(`${groupName(group)} · ${groupDetail(group)}`, String(i)))
    }
    picker.onchange = () => { if (picker.value) descend(result.groups[picker.value]) }
    const toggle = button(view.leaves ? 'Show groups' : 'Map this page', () => {
      view.leaves = !view.leaves
      view.scroll = items.scrollTop
      load()
    })
    groups.append(picker, toggle)
    view.groupPage = result.groupPage
    if (result.groupPages > 1) {
      const step = n => { view.groupPage += n; view.leaves = false; load() }
      const prev = button('Previous groups', () => step(-1))
      const next = button('Next groups', () => step(1))
      prev.disabled = !view.groupPage
      next.disabled = view.groupPage + 1 >= result.groupPages
      groups.append(prev, element('span', `${view.groupPage + 1} / ${number(result.groupPages)}`), next)
    }
    groups.hidden = false
    return view.leaves ? [] : result.groups
  }
  function abort() {
    clearTimeout(delay)
    job?.abort()
    rows = null
  }
  function load({ rescan = false, wait = 0 } = {}) {
    abort()
    job = new AbortController()
    const active = job.signal
    refresh.disabled = false
    pages.hidden = true
    groups.hidden = true
    groups.classList.remove('map-trace')
    groups.replaceChildren()
    items.replaceChildren()
    tabs.hidden = !!view.between
    inventory.hidden = !project || !files || view.tab === 'links' || !!view.between
    layoutItems()
    if (view.between) return between()
    if (!project) { center(); overview(); items.scrollTop = view.scroll; return }
    if (view.tab === 'links') return links()
    if (!files) {
      const pinned = [...project.assets, ...data.files.filter(file => file.alias === project.alias)]
      status.textContent = 'Pinned items only. Mac inventory is unavailable.'
      return records(pinned, 'Selected artwork and guides')
    }
    breadcrumbs()
    camera.clear()
    plane.replaceChildren()
    for (const count of tabs.querySelectorAll('small')) count.textContent = ''
    status.textContent = rescan ? 'Refreshing the Mac index…' : 'Reading the Mac index…'
    refresh.disabled = true
    $('#map-clear').disabled = !view.query && !view.kind && view.order === 'recent'
    delay = setTimeout(async () => {
      try {
        const response = await request('/library', { view: view.tab, alias: project.alias, kind: view.kind,
          order: view.order, query: view.query, page: view.page, refresh: rescan, map: true, folder: view.folder,
          direct: view.direct, level: view.level, groupPage: view.groupPage }, active)
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (active.aborted) return
        if (view.stamp !== result.checked) view.selected = ''
        if (view.level && view.checked !== result.checked) {
          // A refreshed ordering can put different files in the same range.
          // Drop the old labels and examples before using the new page.
          while (view.level && view.trail.length) Object.assign(view, view.trail.pop())
          view.page = view.groupPage = 0
          view.selected = ''
          camera.set(view.pose)
          return load()
        }
        const total = result.totals[project.alias]
        const incomplete = !total?.available || result.roots.some(root => root.name === 'GitHub' && root.errors)
        const count = amount(result.count, view.tab === 'files' ? 'file' : 'media asset')
        const scope = incomplete ? 'A project folder may be missing or partially accessible. ' : ''
        status.textContent = `${scope}${count} · Checked ${checked(result.checked)}`
        for (const key of ['files', 'assets']) {
          tabs.querySelector(`[data-tab=${key}] small`).textContent = total ? number(total[key]) : ''
        }
        pagination(result.page, result.pages)
        const list = result.items.map(item => ({ ...item, local: true, checked: result.checked }))
        const branches = groupPicker(result)
        const where = result.range ? `${result.range.map(number).join('–')} of ${count}` : count
        const hint = branches.length ? `${where} · Open a group to explore`
          : list.length ? `${list.length} of ${count} · Select a file to inspect` : 'No items in this view'
        view.choices = result.containers ?? result.groups ?? []
        view.stamp = result.checked
        records(list, hint, branches, result.containers, result.checked, result.count)
        if (!list.length && !incomplete) items.append(element('p', view.kind || view.query
          ? 'No matching files. Try clearing the filters.' : 'No eligible items in this view.'))
      } catch {
        if (!active.aborted) {
          status.textContent = 'Mac files unavailable. Refresh to try again.'
          center()
          render()
        }
      } finally {
        if (!active.aborted) refresh.disabled = false
      }
    }, wait)
  }
  function change(wait = 0) {
    if (view.level || view.direct && kind.value !== view.kind) {
      while (view.level || view.direct && kind.value !== view.kind) {
        const prior = view.trail.pop()
        if (!prior) break
        Object.assign(view, prior)
      }
      camera.set(view.pose)
    }
    Object.assign(view, { scroll: 0, page: 0, groupPage: 0, kind: kind.value, order: order.value, query: query.value,
      peers: [], checked: null })
    load({ wait })
  }
  function jump(target) {
    if (view.between) return chooseBridge(bridges[target * 12])
    view.page = target
    view.trace = view.scroll = 0
    if (view.tab !== 'links') {
      // A direct page jump always shows those exact files on the map.
      view.leaves = true
      while (view.level > 0) {
        const prior = view.trail.pop()
        if (!prior) break
        for (const key of ['level', 'branch', 'opened', 'peers', 'checked']) view[key] = prior[key]
      }
    }
    load()
  }
  query.oninput = () => change(160)
  order.onchange = kind.onchange = () => change()
  $('#map-clear').onclick = () => { query.value = kind.value = ''; order.value = 'recent'; change(); query.focus() }
  layout.onclick = () => { view.gallery = !view.gallery; layoutItems() }
  refresh.onclick = () => {
    view.selected = ''
    view.scroll = 0
    load({ rescan: true })
  }
  const currentPage = () => view.between ? view.bridgePage : view.page
  pages.firstElementChild.onclick = () => jump(currentPage() - 1)
  pages.lastElementChild.onclick = () => jump(currentPage() + 1)
  page.onchange = () => {
    if (page.value && page.validity.valid) jump(page.valueAsNumber - 1)
    else page.value = currentPage() + 1
  }
  function map() {
    if (!project || view.between || view.tab === 'links') universe.ensure?.()
    updateBridges()
    summary()
    paint()
    camera.set(view.between ? {} : view.pose)
    const modes = !project ? [['activity', 'Activity'], ['next', 'Next steps'], ['projects', 'Projects']]
      : [...(files ? [['files', 'Files'], ['assets', 'Media assets']] : [['pinned', 'Highlights']]), ['links', 'Connections']]
    tabs.replaceChildren()
    for (const [key, name] of modes) {
      const tab = button(name, () => {
        if (key === view.tab) return
        for (const other of tabs.children) other.setAttribute('aria-pressed', String(other === tab))
        if (!project) {
          view.tab = key
          items.scrollTop = view.scroll = 0
          return overview()
        } else if (key === 'links') {
          view.returnTo = { tab: view.tab, page: view.page, scroll: items.scrollTop, pose: view.pose, selected: view.selected }
          view.selected = ''
          view.scroll = view.page = 0
          view.pose = {}
        } else {
          // A path and its page ranges belong to one inventory. A detour
          // through Connections must not restore Files groups in Media assets.
          if (view.tab === 'links' && view.returnTo?.tab === key) Object.assign(view, view.returnTo)
          else {
            Object.assign(view, scope)
            view.trail = []
            view.pose = {}
          }
          view.returnTo = null
        }
        view.tab = key
        camera.set(view.pose)
        if (key === 'assets' && ['code', 'other'].includes(view.kind)) {
          view.kind = ''
          Object.assign(view, scope)
          view.trail = []
        }
        sync()
        load()
      })
      tab.dataset.tab = key
      tab.setAttribute('aria-pressed', String(view.tab === key))
      if (key === 'files' || key === 'assets') tab.append(element('small'))
      tabs.append(tab)
    }
    function sync() {
      query.value = view.query
      kind.value = view.kind
      order.value = view.order
      for (const option of kind.options) option.hidden = view.tab === 'assets' && ['code', 'other'].includes(option.value)
    }
    sync()
    load()
  }
  function leave(nextLens) {
    if (panel.hidden) return
    if (lens === 'locations') locations.leave(nextLens === 'locations')
    if (lens === 'map' && !view.between && (rows || !project)) view.scroll = items.scrollTop
    panel.hidden = true
    camera.clear(true)
    abort()
    bridges = []
    for (const part of [plane, scenery, items, brief, tabs, alternative, trail, groups]) part.replaceChildren()
  }
  universe.observe(changed => {
    if (!panel.hidden && lens === 'locations') return locations.changed()
    if (panel.hidden || lens !== 'map') return
    updateBridges()
    summary()
    if (view.between) return load()
    if (project) plane.dataset.accent = universe.description(project.alias).accent
    if (view.tab === 'links' || changed && rows) {
      view.scroll = items.scrollTop
      load()
    } else if (!project && changed) {
      view.scroll = items.scrollTop
      load()
    }
  })
  signal.addEventListener('abort', () => { leave(); views.clear() }, { once: true })
  return {
    enter, leave,
    rescanned() { locations.changed(true) },
    inventoryChecked: locations.inventoryChecked,
    groupsFor: locations.groupsFor,
    locate(item, selection) {
      if (selection) return locations.choose('', selection, `${selection}:${item.id}`)
      const alias = !panel.hidden && item.projects?.includes(project?.alias) ? project.alias
        : projects.has(item.alias) ? item.alias : ''
      locations.choose(alias, 'mac', item.id)
    },
    open(alias, mode = 'map') {
      project = projects.get(alias)
      lens = mode
      if (alias && !project) history.replaceState(null, '', path(null, lens))
      const key = project?.alias ?? ''
      unfold = !views.has(key)
      if (!views.has(key)) {
        const tab = project ? universe.description(key).start : 'activity'
        views.set(key, { ...defaults, pose: {}, trail: [], tab: project && !files && tab !== 'links' ? 'pinned' : tab })
      }
      view = views.get(key)
      panel.hidden = false
      $('#explore-out').hidden = !project
      $('#explore-out').href = path(null, lens === 'locations' ? lens : 'map')
      graph.hidden = $('#map-help').hidden = lens !== 'map'
      alternative.hidden = !graph.hidden
      title.textContent = project?.name ?? ({ map: 'Project map', progress: 'Project progress', sources: 'Data sources',
        locations: 'Locations and copies' })[lens]
      for (const button of panel.querySelectorAll('[data-lens]')) {
        button.href = path(project, button.dataset.lens)
        if (lens === button.dataset.lens) button.setAttribute('aria-current', 'page')
        else button.removeAttribute('aria-current')
      }
      if (lens === 'locations') return locations.open(key)
      tasks?.ensure?.()
      if (lens === 'map') map()
      else if (lens === 'progress') progress()
      else { job = new AbortController(); sources() }
    },
    focus() {
      title.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    },
  }
}
