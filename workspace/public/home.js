const $ = selector => document.querySelector(selector)

// Open the same project routes and previews used in the library. All names
// and artwork come from this signed-in tab. Nothing is persisted on lock.
export function bindHome({ data, briefs, desk, element, icon, image, show, signal }) {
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
  let level = 'outer'
  let projection = 'angle'
  let midnight
  function today() {
    clearTimeout(midnight)
    const now = new Date()
    $('#today').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
    midnight = setTimeout(today, new Date(now).setHours(24, 0, 0, 0) - now)
  }
  today()
  document.addEventListener('visibilitychange', today, { signal })

  // A slow image must never appear under a different property's name.
  function paint(img, asset) {
    if (img.dataset.asset === asset?.id) return
    img.removeAttribute('src')
    delete img.dataset.asset
    if (!asset) return
    img.dataset.asset = asset.id
    image(asset).then(url => {
      if (!signal.aborted && img.dataset.asset === asset.id) img.src = url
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
    scene.close()
    compass.close()
  }
  function go(hash) {
    if (location.hash === hash) window.scrollTo(0, 0)
    else location.hash = hash
  }
  // Relocate the real sections so tab order follows the page. Each source
  // keeps its own listeners, loading state, access checks and refresh policy.
  // Each sign-in clones a fresh Daily layout. The header, Palantir and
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
  const destinations = [
    { name: 'Home Hub', run: () => openPlace(selected) },
    ...data.projects.map(project => ({
      name: project.name, artwork: project.poster.fallback ?? project.poster,
      run: () => go(`#project=${project.alias}`),
    })),
  ]
  const shortcuts = [
    ...layouts,
    { name: 'Gather photos · Files, folders and videos', run: () => go('#photos=gather') },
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
    const results = query ? [...destinations, ...shortcuts, ...interests, ...guides].filter(item => {
      const text = `${item.name} ${item.goal ?? ''}`.toLowerCase()
      return words.every(word => text.includes(word))
    }) : destinations
    for (const item of destinations) if (item.marble) item.marble.disabled = !results.includes(item)
    list.replaceChildren(...results.map(item => item.row ?? choice(item)))
    list.scrollTop = 0
    const first = results[0]
    $('.destinations p').textContent = !first ? 'No destinations found.' : query
      ? `Enter opens ${first.name}.` : 'Choose a marble or search for a project, guide or interest. The sunset takes you home.'
    highlight(query ? first : null)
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
          paint(img, item.artwork)
          marble.append(img)
        } else marble.append(icon('home'))
        marble.onclick = item.row.onclick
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
  $('#sunset').onfocus = $('#sunset').onmouseenter = () => highlight(null)
  $('#palantir').onclick = explore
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
    clearTimeout(midnight)
    close()
  }, { once: true })
  return {
    close,
    render(home, projectsOnly, filter) {
      daybook.hidden = shelf.hidden = library.hidden = !home
      switcher.hidden = !home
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
