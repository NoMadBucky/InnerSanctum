import { bindRemote } from './projector.js'
import { bindIndoorAir } from './airthings.js'
import { bindAura } from './aura.js'
import { bindHouse } from './house.js'
import { mountHouseModel } from './house-model.js'
import { bindOasis, oasisControlLink } from './oasis.js'
import { bindHomeDevice } from './home-devices.js'
import { bindHDHomeRun } from './hdhomerun.js'
import { bindPlex } from './plex.js'
import { bindRoomPresence } from './room-presence.js'
import { bindDaybook } from './daybook.js'

const $ = selector => document.querySelector(selector)

// Use the same project identities and previews as the library. All names
// and artwork come from this signed-in tab. Nothing is persisted on lock.
export function bindHome({ data, briefs, desk, planner, review, element, icon, image, show, request, signal, enterMap, universe, dashboard, finance }) {
  const { places } = data
  const scene = $('#place')
  const compass = $('#compass')
  const jump = $('#jump')
  const orbit = $('#orbit')
  const list = $('#jump-list')
  const destinationPanel = $('.destinations')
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
  const modelEntry = $('#open-house-model')
  const modelSwitch = $('#switch-house-model')
  const modelPanel = $('#house-model')
  const collection = $('#collection')
  const daybook = $('#daybook')
  const library = $('#home-library')
  const tasks = $('#home-tasks')
  const photos = $('#photos-row')
  const feature = $('#sample-spot')
  const calendar = $('#home-calendar')
  const planning = $('#home-planning')
  const start = $('#home-start')
  const shortcutsPanel = bindDaybook({ data, element, icon, planner, review, signal, go, show })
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
    // Keep the library views and tools together on small screens.
    const focused = document.activeElement
    $(phone.matches ? '.library-tools .overview' : '.library-tools nav').append($('#open-containers'))
    restoreFocus(focused)
  }
  placeContainers()
  phone.addEventListener('change', placeContainers, { signal })
  const projector = data.projector && bindRemote({ element, icon, request, signal, gateway: data.networkDevices,
    wake: data.projector.wake, tour: data.projector.tour, winter: data.projector.winter })
  const homatics = data.homatics && bindRemote({ element, icon, request, signal, homatics: true, gateway: data.homatics.traffic })
  const air = data.airthings && bindIndoorAir({ element, icon, request, signal })
  const aura = data.aura && bindAura({ element, icon, dashboard, signal, openAlbum: review.openAlbum })
  const oasis = data.oasis && bindOasis({ element, icon, request, signal })
  const nest = data.nest && bindHomeDevice({ element, icon, request, signal })
  const googleHome = data.googleHome?.length && bindHomeDevice({ element, icon, request, signal, speakers: data.googleHome })
  const hdHomeRun = data.hdHomeRun && bindHDHomeRun({ element, icon, request, signal, homatics, projector })
  const plex = (data.plex || homatics || projector) &&
    bindPlex({ element, icon, request, signal, homatics, projector, schedule: data.plex, hdHomeRun })
  const presence = data.roomPresence && bindRoomPresence({ element, icon, request, signal, model: places.house.model })
  const controlLink = oasisControlLink(element, icon)
  controlLink.hidden = true
  scene.querySelector('.place-detail').append(controlLink)
  const preferHouse = homatics || air || aura || oasis || nest || googleHome || data.homeAssistant || hdHomeRun || data.plex || presence
  let selected = preferHouse || places.house.model ? 'house' : 'cabin'
  const house = (projector || preferHouse) &&
    bindHouse({ data, element, icon, request, signal, dashboard, air, aura, homatics, projector, oasis, nest, googleHome, hdHomeRun, plex, presence })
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
  const reduce = $('#hide-optional')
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
    if (!start.hidden || $('#start-dialog').open) shortcutsPanel.refresh()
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
  let releaseModel
  function showModel(active) {
    const place = places.house
    if (active && (!place.model || selected !== 'house' || !scene.open)) return
    if (active === !!releaseModel) return
    modelPanel.hidden = !active
    $('.place-study').hidden = $('#place-briefs').hidden = active
    scene.setAttribute('aria-labelledby', active ? 'model-title' : 'place-title')
    modelSwitch.textContent = active ? (house ? 'Devices & plans' : 'View plans') : 'Explore in 3D'
    scene.scrollTop = 0
    if (active) {
      releaseModel = mountHouseModel(modelPanel, {
        name: place.name,
        read: (key, job) => request('/preview', { id: place.model[key].id }, job),
      })
    } else {
      releaseModel()
      releaseModel = undefined
    }
  }
  function choose(key) {
    if (selected === key) return
    showModel(false)
    selected = key
    projection = 'angle'
    level = 'outer'
    opacity.value = opacity.defaultValue
  }
  function drawPlace() {
    const place = places[selected]
    if (projector) projector.select(selected)
    if (homatics) homatics.select(selected)
    house?.select(selected)
    if (selected !== 'house') {
      aura?.close()
      oasis?.close()
      nest?.close()
      if (googleHome) googleHome.close()
      hdHomeRun?.close()
      plex?.close()
    }
    const devices = house && selected === 'house'
    const views = place.views
    const model = selected === 'house' && place.model
    modelEntry.hidden = modelSwitch.parentElement.hidden = !model
    if (!releaseModel) modelSwitch.textContent = 'Explore in 3D'
    if (!model || (!daybook.hidden && !collection.hidden)) paint(modelEntry.querySelector('img'), model?.cover)
    for (const button of document.querySelectorAll('[data-place]')) {
      button.setAttribute('aria-pressed', String(button.dataset.place === selected))
    }
    $('.place-name').textContent = place.name
    const description = [place.city, model ? 'House study' : 'Model pending'].filter(Boolean).join(' · ')
    $('.place-note').textContent = devices ? place.city || 'Home devices' : views ? place.source : description
    inspect.firstChild.textContent = devices ? 'Devices & plans' : views ? 'Explore' : 'View plans'
    cover.setAttribute('aria-label', devices ? `Devices & plans for ${place.name}` : views ? `Explore ${place.name}` : `View plans for ${place.name}`)
    cover.classList.toggle('pending', !views)
    if (!daybook.hidden && !collection.hidden) paint(cover.querySelector('img'), views?.angle.outer)
    if (!scene.open) return
    controlLink.hidden = selected !== 'house'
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
    $('#study-kind').textContent = devices ? [place.city, 'Devices & plans'].filter(Boolean).join(' · ') :
      views ? place.source : description
    $('#study-note').hidden = !!devices
    $('#study-note').textContent = devices ? '' : views ? place.notes[level] : model
      ? 'Choose Explore in 3D for the house and room guide.' : 'Explore the plans for this property below.'
    structure.alt = views ? `${place.name} · ${projection === 'angle' ? 'Angled' : 'Top down'} · ${levels[level]}` : ''
    paint(structure, views?.[projection][level])
    paint(outline, cutaway && views[projection].outer)
  }
  function openPlace(key, model = false) {
    choose(key)
    scene.showModal()
    scene.scrollTop = 0
    drawPlace()
    showModel(model)
  }
  for (const button of document.querySelectorAll('[data-place]')) {
    button.onclick = () => {
      choose(button.dataset.place)
      drawPlace()
    }
  }
  cover.onclick = () => openPlace(selected)
  modelEntry.onclick = () => openPlace('house', true)
  modelSwitch.onclick = () => showModel(!releaseModel)
  scene.querySelector('.dialog-top > button').onclick = () => { showModel(false); scene.close() }
  scene.addEventListener('cancel', () => showModel(false), { signal })
  scene.onclose = () => {
    if (scene.open || signal.aborted) return
    showModel(false)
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
    showModel(false)
    if (projector) projector.close()
    if (homatics) homatics.close()
    if (air) air.close()
    aura?.close()
    oasis?.close()
    nest?.close()
    if (googleHome) googleHome.close()
    hdHomeRun?.close()
    plex?.close()
    presence?.close()
    scene.close()
    compass.close()
    sections.close()
    shortcutsPanel.close()
  }
  function go(hash) {
    if (location.hash === hash && hash.startsWith('#finance')) finance.show(true, hash.split('=')[1])
    else if (location.hash === hash && ['#conditions', '#genealogy'].includes(hash)) {
      if (tools.hidden) $('#go-home').click()
      dashboard.open(hash.slice(1))
    }
    else if (location.hash === hash) window.scrollTo(0, 0)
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
    const tools = $('.library-tools'), systems = $('#home-systems'), finance = $('#home-finance')
    const focused = document.activeElement
    if (layout === 'daily' && wide.matches) {
      daybook.append(tasks, calendar)
      library.append(photos, feature, shelf)
      tools.after(start, daybook, systems, finance, library, planning)
    } else if (layout === 'daily') {
      daybook.append(tasks)
      library.append(photos, feature, calendar)
      tools.after(start, daybook, systems, finance, planning, library, shelf)
    } else if (layout === 'gallery' && small.matches) {
      // In a single column the full house controls can fill a screen.
      // Put the two visual destinations together where the layout starts.
      daybook.prepend(photos, feature, shelf)
      library.append(tasks, calendar)
      tools.after(start, daybook, systems, finance, planning, library)
    } else {
      daybook.append(photos, feature)
      library.append(tasks, calendar)
      if (layout === 'gallery') tools.after(start, daybook, shelf, systems, finance, planning, library)
      else tools.after(library, start, planning, finance, daybook, systems, shelf)
    }
    for (const item of layouts) {
      const selected = String(item.layout === layout)
      item.button.setAttribute('aria-pressed', selected)
      item.quick.setAttribute('aria-pressed', selected)
    }
    restoreFocus(focused)
    if (sections.open) showSections()
    // The shelf can lose its scroll position without changing width.
    if (!collection.hidden && !shelf.hidden && !cards.hidden) adjust()
  }
  arrange()
  wide.addEventListener('change', () => {
    if (collection.dataset.layout === 'daily') arrange()
  }, { signal })
  small.addEventListener('change', () => {
    if (collection.dataset.layout === 'gallery') arrange()
  }, { signal })

  // Use the actual panels in their current layout order. A display choice
  // never overwrites a provider's hidden state or affects another tab.
  const panels = [
    ['home-systems', data.genealogy || data.gramps ? 'Conditions, traffic, services and genealogy' : 'Conditions, traffic and services', 'nodes'],
    ['home-finance', 'Household finance', 'wallet', true],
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
  }
  function sectionActions() {
    const total = index.querySelectorAll('input').length
    const shown = index.querySelectorAll('input:checked').length
    reset.disabled = shown === total
    reduce.disabled = !shown
    $('#section-count').textContent = `${shown} of ${total} optional panels in this tab.`
  }
  function jumpTo(target) {
    close()
    if (tools.hidden) $('#go-home').click()
    display(target, true)
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
  function showSections() {
    const focused = document.activeElement
    const previous = focused.closest('#section-list [data-panel]')?.dataset.panel
    index.replaceChildren()
    const targets = [...collection.querySelectorAll('[data-section]:not([hidden])')]
    for (const optional of [false, true]) {
      const group = targets.filter(target => target.hasAttribute('data-optional') === optional)
      if (!group.length) continue
      const column = element('div')
      column.append(element('h3', optional ? 'Optional sections' : 'Jump to'))
      index.append(column)
      for (const target of group) {
        const { section, glyph } = target.dataset
        const row = element('div')
        row.dataset.panel = target.id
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
          check.onchange = () => {
            display(target, check.checked)
            sectionActions()
          }
          label.append(check)
          row.append(label)
        }
        column.append(row)
      }
    }
    sectionActions()
    if (sections.open) {
      if (previous) {
        const control = index.querySelector(`[data-panel="${previous}"] ${focused.localName}`) ?? sections.querySelector('.dialog-top button')
        control.focus()
      }
      return
    }
    sections.showModal()
    sections.scrollTop = 0
  }
  function toggleOptional(visible) {
    // Panels such as project plans can still be loading when the dialog opens.
    for (const panel of collection.querySelectorAll('[data-optional]')) display(panel, visible)
    for (const input of index.querySelectorAll('input')) input.checked = visible
    sectionActions()
    // Keep keyboard focus on the action that reverses the change.
    const undo = visible ? reduce : reset
    undo.focus({ preventScroll: true })
  }
  reset.onclick = () => toggleOptional(true)
  reduce.onclick = () => toggleOptional(false)
  sections.querySelector('.dialog-top button').onclick = () => sections.close()
  sections.onclose = () => { if (!sections.open) index.replaceChildren() }
  const availability = new MutationObserver(() => { if (sections.open) showSections() })
  for (const [id] of panels) availability.observe(document.getElementById(id), { attributeFilter: ['hidden'] })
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
  const related = {
    '#tasks': 'Highlighted tasks priorities', '#overview': 'Project plans',
    '#ahead': 'Schedule upcoming events', '#photos': 'Synology Photos personal shared timeline',
    '#nas': 'Synology File Station',
  }
  const shortcuts = [
    { name: 'Home', run: () => $('#go-home').click() },
    { name: 'Home sections', also: ['sections'], goal: 'show hide optional panels customize', run() {
      if (tools.hidden) $('#go-home').click()
      $('#home-sections').focus({ preventScroll: true })
      showSections()
    } },
    ...(house ? [{ name: 'Home · Devices & plans', goal: 'House overview data sources smart devices endpoints',
      run: () => openPlace('house') }] : []),
    ...(places.house.model ? [{ name: 'Home · Explore in 3D', goal: 'House exterior main floor plan rooms',
      run: () => openPlace('house', true) }] : []),
    ...(data.homeAssistant ? [{ name: 'Home · Home Assistant', also: ['home assistant green', 'homeassistant'],
      goal: 'Core version status automations ESPHome home network Wi-Fi',
      run: () => { openPlace('house'); $('#home-assistant').focus() } }] : []),
    ...(presence ? [{ name: 'Home · Room presence', also: ['presence', 'radar', 'mmwave'],
      goal: 'Live motion movement sensors ESPHome',
      run: () => { choose('house'); drawPlace(); presence.open() } }] : []),
    ...(aura ? [{ name: 'Home · Aura Ink', also: ['aura', 'aura frame', 'aura ink frame', 'e-ink', 'e ink', 'eink', 'e-ink frame', 'photo frame'],
      goal: 'Digital picture frame Wi-Fi gateway status photo uploader',
      run: () => { choose('house'); drawPlace(); aura.open() } }] : []),
    ...(plex ? [{ name: 'Home · Plex & DVR', also: ['plex', 'movie night', 'dvr', 'recordings'],
      goal: 'Living room streaming movies Live TV guide recording schedule',
      run: () => { choose('house'); drawPlace(); plex.open() } }] : []),
    ...(hdHomeRun ? [{ name: 'Home · HDHomeRun', also: ['homerun', 'home run', 'hdhr', 'tv tuner', 'flex duo'],
      goal: 'Broadcast TV tuners reception signal quality antenna saved channels favorites lineup stations',
      run: () => { choose('house'); drawPlace(); hdHomeRun.open() } }] : []),
    ...(projector ? [{ name: 'Home · Projector remote',
      goal: `TV Cast privacy data usage${data.projector.tour ? ' SimLake drone lake tour' : ''}${data.projector.winter ? ' SimLake winter holiday Christmas snowmobile' : ''}`,
      run: () => { choose('house'); drawPlace(); projector.open() } }] : []),
    ...(homatics ? [{ name: 'Home · Homatics remote', goal: 'Android TV Dongle Q Netflix playback Cast usage',
      run: () => { choose('house'); drawPlace(); homatics.open() } }] : []),
    ...(data.homatics?.traffic ? [{ name: 'Home · Homatics Wi-Fi', goal: 'Dongle traffic download upload bandwidth',
      run: () => { choose('house'); drawPlace(); homatics.traffic() } }] : []),
    ...(air ? [{ name: 'Home · Indoor air', goal: 'Airthings Wave Plus radon carbon dioxide CO2 VOC temperature humidity pressure',
      run: () => { choose('house'); drawPlace(); air.open() } },
    { name: 'Home · Compare hours', goal: 'Hourly medians what changed air trends',
      run: () => { choose('house'); drawPlace(); air.open('co2', true) } }] : []),
    ...(oasis ? [{ name: 'Home · Oasis Side Table', goal: 'Sand table patterns queue playback LED lighting',
      run: () => { choose('house'); drawPlace(); oasis.open() } }] : []),
    { name: 'Oasis Control', goal: 'Open the official Oasis app for schedules and custom sand designs', run: () => controlLink.click() },
    ...(nest ? [{ name: 'Home · Nest thermostat', goal: 'Temperature climate heating AC humidity',
      run: () => { choose('house'); drawPlace(); nest.open() } }] : []),
    ...(googleHome ? [{ name: 'Home · Google Home', goal: 'Nest Hub Google Cast speaker volume mute',
      run: () => { choose('house'); drawPlace(); googleHome.open() } }] : []),
    ...(data.genealogy || data.gramps ? [{ name: `Genealogy · ${data.verifiedTree}`, also: ['genealogy'], goal: 'Gramps Web verified family tree research',
      run: () => go('#genealogy') }] : []),
    ...(data.weather ? [{ name: 'Conditions', goal: 'Weather observations and hourly forecast', run: () => go('#conditions') }] : []),
    ...(data.networkInventory ? [
      { name: 'Network inventory', also: ['network assets'], goal: 'Equipment gateway devices storage backup recovery software versions',
        run: () => go('#connection=network-inventory') },
      ...[
        ['Equipment', ['hardware', 'device models']],
        ['Interfaces', ['gateway interfaces', 'saved gateway']],
        ['Storage', ['network storage', 'nas space', 'time capsule']],
        ['Backups', ['time machine', 'restore tests', 'backup coverage']],
        ['Versions', ['firmware', 'software versions', 'components']],
      ].map(([name, also]) => ({ name: `Network inventory · ${name}`, also,
        run: () => go(`#connection=network-inventory&view=${name.toLowerCase()}`) })),
    ] : []),
    ...(data.networkDevices ? [{ name: 'Traffic', goal: 'Network devices gateway bandwidth',
      run: () => { jumpTo($('#home-systems')); dashboard.open('traffic') } }] : []),
    { name: 'Services', goal: 'Hosts and route checks', run: () => { jumpTo($('#home-systems')); dashboard.open('services') } },
    ...(data.finance ? [
      { name: 'Finance', also: ['household finance', 'household summary', 'finance summary'], goal: 'Sure net worth income', run: () => go('#finance') },
      { name: 'Finance · Transactions', goal: 'Sure daily activity purchases payments review', run: () => go('#finance=transactions') },
      { name: 'Finance · Accounts', goal: 'Sure assets debts balances', run: () => go('#finance=accounts') },
      { name: 'Finance · Spending', goal: 'Sure refunds categories expenses', run: () => go('#finance=spending') },
      { name: 'Finance · Check a statement', also: ['statement', 'finance statement'], goal: 'Sure bank card loan statements reconcile', run: () => go('#finance=statement') },
      { name: 'Finance · Spending limit', goal: 'Sure budget monthly limits categories', run: () => go('#finance=limit') },
      { name: 'Finance · Retirement', goal: 'compare retirement dates savings plan', run: () => go('#finance=retirement') },
    ] : []),
    { name: 'Project map', run: () => go('#explore') },
    { name: 'Knowledge graph', goal: 'Personal OKF 3D concepts links notes', run: () => go('#knowledge') },
    { name: 'Project progress', run: () => go('#explore/progress') },
    { name: 'Locations and copies', run: () => go('#explore/locations') },
    { name: 'Data sources', run: () => go('#explore/sources') },
    ...layouts,
    ...[['project-shelf', true], ['home-planning', true], ['desk', true],
      ['home-calendar', data.calendar, ['google calendar']], ['file-shortcuts', data.macFiles], ['inbox-panel', data.mailbox],
      ['bluesky-panel', data.bluesky], ['headlines-panel', data.reading], ['trending-panel', data.trending],
      ['cloud-panel', data.cloudflare]]
      .filter(([, enabled]) => enabled).map(([id, , also]) => {
        const panel = document.getElementById(id)
        return { name: `${panel.dataset.section} · Home`, also, goal: id === 'trending-panel' ? 'Python monthly rankings' : '', run: () => jumpTo(panel) }
      }),
    { name: 'Gather photos · Files, folders and videos', also: ['gather photos'], goal: 'Canon RAW CR2', run: () => go('#photos=gather') },
    { name: 'Photo review', also: ['review images', 'tag images', 'archive photos', 'review suggestions'],
      goal: 'All photos · Image library · Progress by location · Integrated · Bulk tagging · Deletion candidates · Project assets',
      run: () => go('#photos=review') },
    { name: 'Photos · Sample library', also: ['sample photos'], run: () => go('#photos=sample') },
    ...Object.entries({ cabin: 'Cabin', house: 'Home' }).map(([key, title]) => ({
      name: `${title} · ${places[key].name}`, run: () => openPlace(key),
    })),
    ...[...document.querySelectorAll('nav [data-view]')].map(tab => ({
      name: tab.firstChild.textContent.trim(), run() {
        $('.library-tools input').value = ''
        tab.click()
        $('.library-title h1').focus({ preventScroll: true })
      },
    })),
    ...[...document.querySelectorAll('#plan-nav a, #open-tasks, #open-containers, #browse-photos, #browse-nas, .library-title a, #open-chat')]
      .filter(link => !link.hidden).map(link => ({
        name: link.textContent.trim(), goal: related[link.hash],
        also: link.hash === '#overview' ? ['project overview', 'project plans'] : undefined,
        run: () => go(link.hash),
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
  // Use the same names people see on the banner, section list and detail
  // pages. Reserve Enter on Home for a full name or one of these labels.
  function namedDestination(item, query) {
    const name = item.name.toLowerCase()
    return name === query || item.layout === query || item.also?.includes(query) ||
      name === `${query} · home` || name.endsWith(` · ${query}`) || name.replaceAll(' · ', ' ') === query
  }
  function matches(query, items, describe = item => item.goal) {
    const words = query.split(/\s+/)
    const exact = [], labels = [], names = [], descriptions = []
    for (const item of items) {
      const name = item.name.toLowerCase()
      if (name === query) exact.push(item)
      else if (namedDestination(item, query)) labels.push(item)
      else if (words.every(word => name.includes(word))) names.push(item)
      else {
        const text = `${name} ${item.also?.join(' ') ?? ''} ${describe(item)?.toLowerCase() ?? ''}`
        if (words.every(word => text.includes(word))) descriptions.push(item)
      }
    }
    return exact.concat(labels, names, descriptions)
  }
  // Both searches use the same destination names. Keep notes, feed phrases
  // and account data out. Re-read names so paused interests disappear.
  function destinationMatches(query) {
    const panels = tasks.querySelector('li') ? [
      { name: 'Highlighted tasks · Home', goal: 'priorities', run: () => jumpTo(tasks) },
    ] : []
    const interests = desk.areas().filter(area => !area.paused).map(({ name, id }) => ({
      name: `Interest · ${name}`, run: () => desk.showAreas(id),
    }))
    return matches(query, [...destinations, ...shortcuts, ...shortcutsPanel.actions(), ...panels, ...interests])
  }
  function showMatches(list, buttons, count, noun) {
    list.replaceChildren(...buttons.slice(0, count))
    if (buttons.length <= count) return
    const extra = buttons.length - count
    const details = element('details'), rest = element('div')
    rest.append(...buttons.slice(count))
    details.append(element('summary', `${extra} more ${noun}${extra > 1 ? 's' : ''}`), rest)
    list.append(details)
  }
  const homeSearch = $('.library-tools input')
  const toolList = $('#tool-matches > div')
  const pinned = data.files.filter(guide => guide.text)
  function searchHome(query) {
    query = query.replace(/\s+/g, ' ')
    const box = $('#tool-matches')
    const results = query.length >= 2 ? destinationMatches(query) : []
    box.hidden = !results.length
    // Enter is a shortcut for a named destination. A broader library search
    // must never launch an arbitrary tool just because its description matched.
    const direct = results.length && namedDestination(results[0], query)
    const hint = matchMedia('(pointer: fine)').matches
      ? `${direct ? ` · Enter opens ${results[0].name}` : ''} · ↓ to select` : ''
    $('#tool-hint').textContent = results.length ? `${results.length} ${results.length === 1 ? 'destination' : 'destinations'}${hint}` : ''
    showMatches(toolList, results.map((item, i) => {
      const button = element('button', item.name)
      if (!i && direct) button.setAttribute('aria-keyshortcuts', 'Enter')
      button.append(icon('right'))
      button.onclick = item.run
      return button
    }), 8, 'destination')
    const list = $('#guide-matches')
    const found = query.length >= 2 ? matches(query, pinned, guide => `${guide.path} ${guide.text}`) : []
    list.hidden = !found.length
    showMatches(list, found.map(guide => {
      const button = element('button', guide.name)
      button.prepend(icon('book'))
      button.onclick = () => show(guide)
      return button
    }), 5, 'guide')
    if (found.length) list.prepend(element('h2', 'Guides'))
    return results.length + found.length
  }
  function searchChoices() {
    const results = collection.querySelectorAll(':is(#tool-matches, #file-matches, #guide-matches) :is(a, button, summary)')
    return [...results].filter(choice => choice.getClientRects().length)
  }
  homeSearch.onkeydown = event => {
    if (!collection.classList.contains('at-home') || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const first = toolList.firstElementChild
    if (event.key === 'Enter' && !event.repeat && first?.hasAttribute('aria-keyshortcuts')) {
      event.preventDefault()
      first.click()
    } else if (event.key === 'ArrowDown') {
      const choice = searchChoices()[0]
      if (!choice) return
      event.preventDefault()
      choice.focus()
    } else if (event.key === 'Escape' && homeSearch.value) {
      event.preventDefault()
      homeSearch.value = ''
      homeSearch.dispatchEvent(new Event('input'))
    }
  }
  function moveThroughMatches(event) {
    if (event.isComposing || !['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const choices = searchChoices()
    const next = choices[choices.indexOf(event.target) + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1)]
    if (event.key === 'Escape' || !next) homeSearch.focus()
    else next.focus()
  }
  for (const list of [toolList, $('#file-matches'), $('#guide-matches')]) list.onkeydown = moveThroughMatches
  // On phones, keep the search field above the map and put matches directly
  // under the field as soon as someone types. Move the real map so Tab follows
  // the visible order, including when a project matches and its marble works.
  function placeOrbit() {
    const searching = !!jump.value.trim()
    compass.classList.toggle('searching', searching)
    const anchor = small.matches && (searching ? destinationPanel : $('#jump-actions'))
    if (anchor ? orbit.previousElementSibling === anchor : orbit.nextElementSibling === destinationPanel) return
    const focused = document.activeElement
    if (anchor) anchor.after(orbit)
    else destinationPanel.before(orbit)
    if (orbit.contains(focused)) focused.focus()
  }
  small.addEventListener('change', placeOrbit, { signal })
  function filter() {
    const query = jump.value.trim().toLowerCase().replace(/\s+/g, ' ')
    const commands = query.startsWith('>')
    const actions = commands && [...shortcutsPanel.actions(), ...shortcuts.filter(item =>
      ['Photo review', 'Gather photos · Files, folders and videos', 'Overview', 'Project progress',
        'Locations and copies', 'Weekly review', 'Home sections'].includes(item.name))]
    const results = commands ? matches(query.slice(1).trim(), actions) :
      query ? destinationMatches(query).concat(matches(query, guides)) : destinations
    for (const item of destinations) if (item.marble) item.marble.disabled = !results.includes(item)
    list.replaceChildren(...results.map(item => {
      const row = item.row ?? choice(item)
      if (guides.includes(item)) {
        row.prepend(icon('book'))
        row.setAttribute('aria-label', `Guide: ${item.name}`)
      }
      return row
    }))
    list.scrollTop = 0
    placeOrbit()
    const first = results[0]
    const hint = matchMedia('(pointer: fine)').matches ? `Enter opens ${first?.name}.` : ''
    destinationPanel.querySelector('p').textContent = !first ? 'No destinations found. Try a shorter name.' : query
      ? hint : 'Marbles open the map. Names open project details. Type > for actions.'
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
  compass.querySelector('.knowledge-door').onclick = () => compass.close()
  $('#sunset').onfocus = $('#sunset').onmouseenter = () => highlight(null)
  const orb = $('#palantir')
  orb.onclick = explore
  orb.onpointerenter = orb.onfocus = () => orb.classList.remove('dismissed')
  compass.querySelector('.dialog-top button').onclick = () => compass.close()
  compass.onclose = () => {
    if (compass.open || signal.aborted) return
    jump.value = ''
    list.replaceChildren()
    destinationPanel.querySelector('p').textContent = ''
  }
  jump.oninput = filter
  $('#jump-commands').onclick = () => {
    jump.value = '> '
    filter()
    jump.focus()
  }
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
    availability.disconnect()
    clearTimeout(minute)
    close()
  }, { once: true })
  return {
    close, jumpTo, searchHome, guide: shortcutsPanel.guide, visit: shortcutsPanel.visit,
    house() {
      choose('house')
      drawPlace()
      jumpTo($('#hub'))
    },
    location(name) {
      house?.update()
      trail.hidden = !name
      trail.querySelector('span').textContent = name || ''
      tools.hidden = dayLink.hidden = switcher.hidden = !!name
      rail.hidden = !!name || header.getBoundingClientRect().bottom >= 0
    },
    render(home, projectsOnly, filter) {
      daybook.hidden = shelf.hidden = library.hidden = start.hidden = !home
      $('#home-finance').hidden = !home || !data.finance
      if (!home) house?.update()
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
