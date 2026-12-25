import { bindProjector } from './projector.js'

const $ = selector => document.querySelector(selector)

// Use the same project identities and previews as the library. All names
// and artwork come from this signed-in tab. Nothing is persisted on lock.
export function bindHome({ data, briefs, desk, element, icon, image, show, request, signal, enterMap, universe }) {
  const { places } = data
  const scene = $('#place')
  const compass = $('#compass')
  const jump = $('#jump')
  const orbit = $('#orbit')
  const list = $('#jump-list')
  const shelf = $('#project-shelf')
  const cards = $('#cards')
  const prev = $('#previous-posters')
  const next = $('#next-posters')
  const updates = $('#project-updates')
  const cover = $('#expand-place')
  const inspect = $('#inspect-place')
  const structure = $('#structure')
  const outline = $('#outline')
  const picker = $('.level-picker')
  const opacity = $('#shell-opacity')
  const visit = $('#visit-place')
  const collection = $('#collection')
  const daybook = $('#daybook')
  const library = $('#home-library')
  const tasks = $('#home-tasks')
  const photos = $('#photos-row')
  const feature = $('#sample-spot')
  const calendar = $('#home-calendar')
  const planning = $('#home-planning')
  const wide = matchMedia('(min-width: 1340px)')
  const phone = matchMedia('(max-width: 540px)')
  // Moving a focused control can leave it outside a scrollable shelf or
  // drop focus entirely. Keep it in view across responsive layout changes.
  function restoreFocus(focused) {
    if (!collection.contains(focused) || document.activeElement === focused) return
    focused.focus({ preventScroll: true })
    focused.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' })
  }
  function placeContainers() {
    // Keep a single row of destinations, even with both provider shortcuts.
    const focused = document.activeElement
    $(phone.matches ? '.library-tools .overview' : '.library-tools nav').append($('#open-containers'))
    restoreFocus(focused)
  }
  placeContainers()
  phone.addEventListener('change', placeContainers, { signal })
  let selected = 'cabin'
  const projector = data.projector && bindProjector({ element, icon, request, signal, gateway: data.networkDevices,
    wake: data.projector.wake, tour: data.projector.tour, winter: data.projector.winter })
  let level = 'outer'
  let projection = 'angle'
  const header = $('#workspace header')
  const trail = $('#trail')
  const tools = $('#home-tools')
  const dayLink = $('#day-link')
  const rail = $('#home-rail')
  const sections = $('#section-index')
  const index = $('#section-list')
  const reset = $('#show-everything')
  const small = matchMedia('(max-width: 760px)')
  let minute
  function today() {
    clearTimeout(minute)
    if (document.hidden) return
    const now = new Date()
    const style = small.matches ? 'short' : 'long'
    const date = now.toLocaleDateString(undefined, { weekday: style, month: style, day: 'numeric' })
    const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    $('#today').dateTime = now.toISOString()
    $('#today').textContent = `${date} · ${time}`
    const hour = now.getHours()
    header.dataset.light = hour < 5 || hour >= 21 ? 'night' : hour >= 17 || hour < 8 ? 'evening' : 'day'
    minute = setTimeout(today, 60_000 - now.getTime() % 60_000)
  }
  today()
  small.addEventListener('change', today, { signal })
  document.addEventListener('visibilitychange', today, { signal })

  // A slow image must never appear under a different property's name.
  function paint(img, asset, alias) {
    if (img.dataset.asset === asset?.id) return
    img.removeAttribute('src')
    delete img.dataset.asset
    if (!asset) return
    img.dataset.asset = asset.id
    image(asset).then(url => {
      if (!signal.aborted && img.dataset.asset === asset.id) universe.paint(img, alias, url)
    }).catch(() => {
      if (signal.aborted || img.dataset.asset !== asset.id) return
      delete img.dataset.asset
      if (scene.open && scene.contains(img)) $('#study-note').textContent = 'View unavailable. Try reopening this level.'
      if (cover.contains(img)) $('.place-note').textContent = 'Open to retry'
    })
  }
  const levels = { outer: 'Exterior', upper: 'Upper', lower: 'Lower' }
  for (const [key, label] of Object.entries(levels)) {
    const button = element('button', key !== 'outer' ? `${label} level` : label)
    button.dataset.level = key
    button.prepend(icon(key === 'outer' ? 'cube' : 'levels'))
    button.onclick = () => { level = key; drawPlace() }
    picker.append(button)
  }
  for (const button of document.querySelectorAll('[data-projection]')) {
    button.onclick = () => { projection = button.dataset.projection; drawPlace() }
  }
  function blend() {
    outline.style.opacity = opacity.valueAsNumber / 100
    $('#xray output').value = opacity.value + '%'
  }
  opacity.oninput = blend
  function choose(key) {
    if (selected === key) return
    selected = key
    projection = 'angle'
    level = 'outer'
    opacity.value = opacity.defaultValue
  }
  function drawPlace() {
    const place = places[selected]
    if (projector) projector.select(selected)
    const views = place.views
    for (const button of document.querySelectorAll('[data-place]')) {
      button.setAttribute('aria-pressed', String(button.dataset.place === selected))
    }
    $('.place-name').textContent = place.name
    $('.place-note').textContent = views ? place.source : [place.city, 'Model pending'].filter(Boolean).join(' · ')
    inspect.firstChild.textContent = views ? 'Explore' : 'View plans'
    cover.setAttribute('aria-label', views ? `Explore ${place.name}` : `View plans for ${place.name}`)
    cover.classList.toggle('pending', !views)
    if (!daybook.hidden && !collection.hidden) paint(cover.querySelector('img'), views?.angle.outer)
    if (!scene.open) return
    picker.hidden = !views
    for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.level === level))
    $('#place-title').textContent = place.name
    visit.hidden = !place.visit
    if (place.visit) visit.href = place.visit
    else visit.removeAttribute('href')
    $('.projection').hidden = $('.place-view').hidden = !views
    for (const button of document.querySelectorAll('[data-projection]')) {
      button.setAttribute('aria-pressed', String(button.dataset.projection === projection))
    }
    const cutaway = views && level !== 'outer'
    $('#xray').hidden = !cutaway
    blend()
    $('#study-kind').textContent = views ? place.source : [place.city, 'Model pending'].filter(Boolean).join(' · ')
    $('#study-note').textContent = views ? place.notes[level] : 'Explore the plans for this property below.'
    structure.alt = views ? `${place.name} · ${projection === 'angle' ? 'Angled' : 'Top down'} · ${levels[level]}` : ''
    paint(structure, views?.[projection][level])
    paint(outline, cutaway && views[projection].outer)
  }
  function openPlace(key) {
    choose(key)
    scene.showModal()
    scene.scrollTop = 0
    drawPlace()
  }
  for (const button of document.querySelectorAll('[data-place]')) {
    button.onclick = () => {
      choose(button.dataset.place)
      drawPlace()
    }
  }
  cover.onclick = () => openPlace(selected)
  scene.querySelector('.dialog-top > button').onclick = () => scene.close()
  scene.onclose = () => {
    if (scene.open || signal.aborted) return
    paint(structure, null)
    paint(outline, null)
    projection = 'angle'
    level = 'outer'
    opacity.value = opacity.defaultValue
  }
  const projectBriefs = $('#project-briefs')
  const briefButtons = []
  for (const target of document.querySelectorAll('.briefs')) {
    target.append(element(target === projectBriefs ? 'h2' : 'h3', 'Project briefs'))
    for (const { guide, goal, status, place } of briefs) {
      if (!place && scene.contains(target)) continue
      const button = element('button')
      const text = element('span')
      text.append(element('strong', guide.name), element('small', goal))
      button.append(text, element('small', status), icon('right'))
      button.onclick = () => show(guide)
      target.append(button)
      if (target === projectBriefs) briefButtons.push({ button, text: `${guide.name} ${goal} ${status}`.toLowerCase() })
    }
  }

  function close() {
    if (projector) projector.close()
    scene.close()
    compass.close()
    sections.close()
  }
  function go(hash) {
    if (location.hash === hash) window.scrollTo(0, 0)
    else location.hash = hash
  }
  // Relocate the real sections so tab order follows the page. Each source
  // keeps its own listeners, loading state, access checks and refresh policy.
  // Each sign-in clones a fresh Daily layout. The header, Orb and
  // search shortcuts share one choice for the lifetime of this tab.
  const switcher = $('#quick-layout')
  const layouts = Array.from(compass.querySelectorAll('button[data-layout]'), button => {
    const layout = button.dataset.layout
    const name = `${button.textContent.trim()} layout`
    const quick = button.cloneNode(true)
    delete quick.dataset.layout
    quick.setAttribute('aria-label', `Show ${name}`)
    switcher.append(quick)
    function run() {
      compass.close()
      if (layout === 'gallery' && !updates.hidden) showUpdates(false)
      if (collection.dataset.layout !== layout) {
        collection.dataset.layout = layout
        arrange()
      }
      if (collection.hidden || daybook.hidden) $('#go-home').click()
      else window.scrollTo(0, 0)
    }
    button.onclick = quick.onclick = run
    return { name, run, layout, button, quick }
  })
  function arrange() {
    const { layout } = collection.dataset
    const tools = $('.library-tools')
    const focused = document.activeElement
    if (layout === 'daily' && wide.matches) {
      daybook.append(tasks, calendar)
      library.append(photos, feature, shelf)
      tools.after(daybook, library, planning)
    } else if (layout === 'daily') {
      daybook.append(tasks)
      library.append(photos, feature, calendar)
      tools.after(daybook, planning, library, shelf)
    } else {
      daybook.append(photos, feature)
      library.append(tasks, calendar)
      if (layout === 'gallery') tools.after(daybook, shelf, planning, library)
      else tools.after(library, planning, daybook, shelf)
    }
    tools.after($('#home-systems'))
    for (const item of layouts) {
      const selected = String(item.layout === layout)
      item.button.setAttribute('aria-pressed', selected)
      item.quick.setAttribute('aria-pressed', selected)
    }
    restoreFocus(focused)
    // The shelf can lose its scroll position without changing width.
    if (!collection.hidden && !shelf.hidden && !cards.hidden) adjust()
  }
  arrange()
  wide.addEventListener('change', () => {
    if (collection.dataset.layout === 'daily') arrange()
  }, { signal })

  // Use the actual panels in their current layout order. A display choice
  // never overwrites a provider's hidden state or affects another tab.
  const panels = [
    ['home-systems', data.genealogy ? 'Conditions, traffic, services and genealogy' : 'Conditions, traffic and services', 'nodes'],
    ['hub', 'Home Hub', 'home'], ['home-tasks', 'Highlighted tasks', 'star'],
    ['home-calendar', 'Calendar', 'calendar'], ['photos-row', 'Synology Photos', 'photos'],
    ['sample-spot', 'Sample photos', 'photos'], ['project-shelf', 'Project shelf', 'albums'],
    ['home-planning', 'Planning', 'list'],
    ['file-shortcuts', 'Recent files', 'folder', true], ['inbox-panel', 'Inbox', 'envelope', true],
    ['bluesky-panel', 'Bluesky', 'bubble', true], ['headlines-panel', 'Headlines', 'book', true],
    ['trending-panel', 'GitHub Trending', 'star', true],
    ['desk', 'Active areas & connections', 'nodes', true], ['home-plans', 'Project plans', 'levels', true],
    ['cloud-panel', 'Cloudflare', 'storage', true],
  ]
  for (const [id, name, glyph, optional] of panels) {
    const target = document.getElementById(id)
    target.dataset.section = name
    target.dataset.glyph = glyph
    if (optional) target.dataset.optional = ''
    if (!target.matches('a')) target.tabIndex = -1
  }
  const inbox = $('#inbox-panel')
  const mailGuide = briefs.find(item => item.path === 'workspace/mailbox.md')?.guide
  if (mailGuide) $('#inbox-guide').onclick = () => show(mailGuide)
  $('#open-inbox').hidden = !data.mailbox
  $('#open-inbox').onclick = () => jumpTo(inbox)
  function display(target, visible) {
    target.classList.toggle('tucked', !visible)
    if (!visible && target === inbox) $('#inbox-clear').click()
    reset.disabled = !collection.querySelector('.tucked')
  }
  function jumpTo(target) {
    close()
    if (tools.hidden) $('#go-home').click()
    display(target, true)
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
  function showSections() {
    index.replaceChildren()
    const targets = [...collection.querySelectorAll('[data-section]:not([hidden])')]
    for (const optional of [false, true]) {
      const group = targets.filter(target => target.hasAttribute('data-optional') === optional)
      if (!group.length) continue
      index.append(element('h3', optional ? 'Show on Home' : 'Jump to'))
      for (const target of group) {
        const { section, glyph } = target.dataset
        const row = element('div')
        const button = element('button', section)
        button.prepend(icon(glyph))
        button.append(icon('right'))
        button.onclick = () => jumpTo(target)
        row.append(button)
        if (optional) {
          const label = element('label')
          const check = element('input')
          check.type = 'checkbox'
          check.checked = !target.classList.contains('tucked')
          check.setAttribute('aria-label', `Show ${section} on Home`)
          check.onchange = () => display(target, check.checked)
          label.append(check)
          row.append(label)
        }
        index.append(row)
      }
    }
    reset.disabled = !collection.querySelector('.tucked')
    sections.showModal()
    sections.scrollTop = 0
  }
  reset.onclick = () => {
    for (const panel of collection.querySelectorAll('.tucked')) display(panel, true)
    for (const input of index.querySelectorAll('input')) input.checked = true
    sections.querySelector('button').focus({ preventScroll: true })
  }
  sections.querySelector('.dialog-top button').onclick = () => sections.close()
  sections.onclose = () => { if (!sections.open) index.replaceChildren() }
  $('#home-sections').onclick = $('#scroll-sections').onclick = showSections
  $('#scroll-top').onclick = () => {
    $('#go-home').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  $('#scroll-explore').onclick = explore
  const edge = new IntersectionObserver(([entry]) => {
    rail.hidden = tools.hidden || entry.boundingClientRect.bottom >= 0
  })
  edge.observe(header)
  const destinations = [
    { name: 'Home Hub', run: () => openPlace(selected) },
    ...data.projects.map(project => ({
      name: project.name, artwork: project.poster.fallback ?? project.poster, alias: project.alias,
      run: () => go(`#project=${project.alias}`),
    })),
  ]
  const shortcuts = [
    ...(projector ? [{ name: 'Home · Projector remote',
      goal: `TV Cast privacy data usage${data.projector.tour ? ' SimLake drone lake tour' : ''}${data.projector.winter ? ' SimLake winter holiday Christmas snowmobile' : ''}`,
      run: () => { choose('house'); drawPlace(); projector.open() } }] : []),
    ...(data.genealogy || data.gramps ? [{ name: `Genealogy · ${data.verifiedTree}`, goal: 'Gramps Web verified family tree research',
      run: () => go('#genealogy') }] : []),
    ...(data.weather ? [{ name: 'Conditions', goal: 'Weather observations and hourly forecast', run: () => go('#conditions') }] : []),
    ...(data.finance ? [{ name: 'Finance', goal: 'Sure household accounts net worth spending transactions', run: () => go('#finance') }] : []),
    { name: 'Project map', run: () => go('#explore') },
    { name: 'Project progress', run: () => go('#explore/progress') },
    { name: 'Locations and copies', run: () => go('#explore/locations') },
    { name: 'Data sources', run: () => go('#explore/sources') },
    ...layouts,
    ...[['inbox-panel', data.mailbox], ['bluesky-panel', data.bluesky], ['headlines-panel', data.reading],
      ['trending-panel', data.trending]]
      .filter(([, enabled]) => enabled).map(([id]) => {
        const panel = document.getElementById(id)
        return { name: `${panel.dataset.section} · Home`, goal: id === 'trending-panel' ? 'Python monthly rankings' : '', run: () => jumpTo(panel) }
      }),
    { name: 'Gather photos · Files, folders and videos', goal: 'Canon RAW CR2', run: () => go('#photos=gather') },
    { name: 'Photo review', goal: 'All photos · Image library · Progress by location · Integrated', run: () => go('#photos=review') },
    { name: 'Photos · Sample library', run: () => go('#photos=sample') },
    ...Object.entries({ cabin: 'Cabin', house: 'Home' }).map(([key, title]) => ({
      name: `${title} · ${places[key].name}`, run: () => openPlace(key),
    })),
    ...[...document.querySelectorAll('nav [data-view]')].map(tab => ({
      name: tab.firstChild.textContent.trim(), run: () => go(`#${tab.dataset.view}`),
    })),
    ...[...document.querySelectorAll('#plan-nav a, #open-tasks, #open-containers, #browse-photos, #browse-nas, .library-title a, #open-chat')]
      .filter(link => !link.hidden).map(link => ({
        name: link.textContent.trim(), run: () => go(link.hash),
      })),
  ]
  const guides = [
    ...briefs.map(({ guide, goal }) => ({ name: guide.name, goal, run: () => show(guide) })),
    ...data.files.filter(file => !briefs.some(item => item.path === file.path))
      .map(guide => ({ name: guide.name, run: () => show(guide) })),
  ]
  if (!/Mac|iP(hone|ad)/.test(navigator.platform)) $('#palantir kbd').textContent = 'Ctrl K'
  function highlight(item) {
    for (const target of destinations) {
      target.marble?.classList.toggle('lit', target === item)
      target.row?.classList.toggle('lit', target === item)
    }
    $('#sunset span').textContent = item?.marble ? item.name : 'Home'
    $('#sunset').classList.toggle('named', !!item?.marble)
  }
  function choice(item) {
    const row = element('button', item.name)
    row.onclick = () => { compass.close(); item.run() }
    row.onfocus = row.onmouseenter = () => highlight(item)
    return row
  }
  function filter() {
    const query = jump.value.trim().toLowerCase()
    const words = query.split(/\s+/)
    // Use the current names only. Notes and feed phrases stay out of the
    // map, and a renamed or paused interest disappears on the next search.
    const interests = query ? desk.areas().filter(area => !area.paused).map(({ name, id }) => ({
      name: `Interest · ${name}`, run: () => desk.showAreas(id),
    })) : []
    const matches = text => words.every(word => text.includes(word))
    // Keep direct destinations first. Within the guides, a title match
    // takes precedence over a mention in another project's description.
    const results = query ? [...destinations, ...shortcuts, ...interests].filter(item =>
      matches(`${item.name} ${item.goal ?? ''}`.toLowerCase())) : destinations
    if (query) {
      const mentions = []
      for (const guide of guides) {
        const title = guide.name.toLowerCase()
        if (matches(title)) results.push(guide)
        else if (guide.goal && matches(`${title} ${guide.goal.toLowerCase()}`)) mentions.push(guide)
      }
      results.push(...mentions)
    }
    for (const item of destinations) if (item.marble) item.marble.disabled = !results.includes(item)
    list.replaceChildren(...results.map(item => item.row ?? choice(item)))
    list.scrollTop = 0
    const first = results[0]
    $('.destinations p').textContent = !first ? 'No destinations found.' : query
      ? `Enter opens ${first.name}.` : 'Marbles open the map. Names open project details. The sunset takes you home.'
    const here = location.hash.match(/^#(?:project|explore|assets|files)=([a-z0-9-]+)/)?.[1]
    highlight(query ? first : here && destinations.find(item => item.alias === here))
  }
  function explore(event) {
    if (document.querySelector('dialog[open]')) return
    if (!destinations[0].row) {
      for (const [index, item] of destinations.entries()) {
        item.row = choice(item)
        if (index >= 12) continue
        const marble = element('button')
        marble.className = 'marble'
        marble.style.setProperty('--theta', `${index * 30}deg`)
        marble.setAttribute('aria-label', item.name)
        marble.title = item.name
        if (item.artwork) {
          const img = element('img')
          img.alt = ''
          paint(img, item.artwork, item.alias)
          marble.append(img)
        } else marble.append(icon('home'))
        marble.onclick = item.alias ? () => {
          enterMap(item.alias, marble)
          compass.close()
        } : item.row.onclick
        marble.onfocus = marble.onmouseenter = item.row.onfocus
        marble.onmouseleave = () => highlight(null)
        item.marble = marble
        orbit.append(marble)
      }
    }
    jump.value = ''
    filter()
    compass.showModal()
    compass.scrollTop = 0
    if (event.type === 'keydown' || matchMedia('(pointer: fine)').matches) jump.focus({ preventScroll: true })
  }
  $('#sunset').onclick = () => { compass.close(); $('#go-home').click() }
  compass.querySelector('.map-door').onclick = () => compass.close()
  $('#sunset').onfocus = $('#sunset').onmouseenter = () => highlight(null)
  const orb = $('#palantir')
  orb.onclick = explore
  orb.onpointerenter = orb.onfocus = () => orb.classList.remove('dismissed')
  compass.querySelector('.dialog-top button').onclick = () => compass.close()
  compass.onclose = () => {
    if (compass.open || signal.aborted) return
    jump.value = ''
    list.replaceChildren()
    $('.destinations p').textContent = ''
  }
  jump.oninput = filter
  jump.onkeydown = event => {
    if (event.isComposing) return
    // Some browsers use Escape to clear a nonempty search before closing a dialog.
    if (event.key === 'Escape') {
      event.preventDefault()
      compass.close()
      return
    }
    const first = list.firstElementChild
    if (event.key === 'Enter' && jump.value.trim()) {
      // The destination can focus a dialog button before Enter is released.
      event.preventDefault()
      first?.click()
    }
    if (event.key === 'ArrowDown') { event.preventDefault(); first?.focus() }
  }
  list.onkeydown = event => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling
    const target = next ?? jump
    target.focus()
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') orb.classList.add('dismissed')
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
    if (event.isComposing || (!compass.open && document.querySelector('dialog[open]'))) return
    event.preventDefault()
    if (event.repeat) return
    if (compass.open) compass.close()
    else explore(event)
  }, { signal })

  const toggle = $('#show-updates')
  function showUpdates(visible) {
    if (visible && !updates.childElementCount) {
      updates.append(element('small', 'Project registry · Last recorded updates'))
      for (const item of data.projects.filter(item => item.date && item.note).sort((a, b) => b.date.localeCompare(a.date))) {
        const link = element('a')
        link.href = `#project=${item.alias}`
        const date = element('time', item.date)
        date.dateTime = item.date
        link.append(date, element('strong', item.name), element('span', item.note))
        updates.append(link)
      }
    }
    updates.hidden = !visible
    prev.hidden = next.hidden = cards.hidden = visible
    toggle.setAttribute('aria-pressed', String(visible))
  }
  toggle.onclick = () => showUpdates(updates.hidden)
  function adjust() {
    prev.disabled = cards.scrollLeft < 1
    next.disabled = cards.scrollWidth - cards.clientWidth - cards.scrollLeft < 2
  }
  function turn(direction) {
    const step = cards.children[1]?.offsetLeft - cards.children[0]?.offsetLeft
    if (step) cards.scrollBy({ left: direction * step * Math.max(1, Math.floor(cards.clientWidth / step)) })
  }
  const resize = new ResizeObserver(adjust)
  resize.observe(cards)
  cards.onscroll = adjust
  prev.onclick = () => turn(-1)
  next.onclick = () => turn(1)
  $('#all-projects').onclick = () => go('#projects')
  signal.addEventListener('abort', () => {
    resize.disconnect()
    edge.disconnect()
    clearTimeout(minute)
    close()
  }, { once: true })
  return {
    close, jumpTo,
    location(name) {
      trail.hidden = !name
      trail.querySelector('span').textContent = name || ''
      tools.hidden = dayLink.hidden = switcher.hidden = !!name
      rail.hidden = !!name || header.getBoundingClientRect().bottom >= 0
    },
    render(home, projectsOnly, filter) {
      daybook.hidden = shelf.hidden = library.hidden = !home
      feature.hidden = !home || !photos.hidden
      if (!feature.hidden) paint(feature.querySelector('img'), { id: `sample:${data.photoSample.cover}`, type: 'image/webp' })
      if (projectsOnly) {
        const words = filter.split(/\s+/)
        for (const { button, text } of briefButtons) button.hidden = !words.every(word => text.includes(word))
      }
      projectBriefs.hidden = !projectsOnly || !briefButtons.some(({ button }) => !button.hidden)
      if (home) {
        drawPlace()
        if (cards.parentNode !== shelf) shelf.append(cards)
      } else if (cards.parentNode === shelf) {
        showUpdates(false)
        $('#results').before(cards)
      }
    },
  }
}
