// The host supplies only a read function for the reviewed study. This module
// has no device references, commands or access to the workspace grant.
export function mountHouseModel(panel, { name, read }) {
  const root = document.getElementById('house-model-template').content.firstElementChild.cloneNode(true)
  const find = selector => root.querySelector(selector)
  const canvas = find('canvas')
  const still = find('.model-still')
  const report = find('.model-loading')
  const help = find('#model-help')
  const navigation = find('.model-navigation')
  const pan = find('[data-camera=pan]')
  const stage = find('.model-stage')
  const options = find('.model-options')
  const markers = find('[name=markers]')
  const walls = find('[name=walls]')
  const dimensions = find('[name=dimensions]')
  const lines = find('.model-dimensions')
  const readings = find('.model-readings')
  const pins = find('.model-pins')
  const rooms = find('.model-rooms')
  const all = find('.model-all')
  const views = [...root.querySelectorAll('[data-viewpoint]')]
  const session = new AbortController()
  let guide, scene, context, job, url, loaded, loading, selected
  let mode = 'exterior'
  let flat = false, panning = false
  find('#model-title').textContent = name
  panel.replaceChildren(root)

  async function asset(key, signal) {
    const response = await read(key, signal)
    if (!response.ok) throw new Error('Study unavailable')
    return response
  }
  function clearStill() {
    still.hidden = true
    still.removeAttribute('src')
    if (url) URL.revokeObjectURL(url)
    url = undefined
  }
  // Use the same ground coordinates for the 3D camera and the stills.
  // Each dimension spans two points on a horizontal or vertical plan line.
  function overlay(project) {
    if (!lines.hidden) {
      guide.dimensions.forEach(({ start, end }, index) => {
        const [x, y] = project(...start)
        const [u, v] = project(...end)
        const line = lines.children[index]
        line.style.left = `${(x + u) / 2}px`
        line.style.top = `${(y + v) / 2}px`
        line.style.width = `${Math.hypot(x - u, y - v)}px`
      })
    }
    if (pins.hidden) return
    const width = stage.clientWidth, height = stage.clientHeight
    const radius = pins.firstElementChild.offsetWidth / 2 || 15
    const shown = []
    // Close neighbors can overlap on a phone or at a shallow angle.
    // Keep the selection visible and retain every entry in the room list.
    const first = guide.rooms.indexOf(selected)
    function place(room, i) {
      const [x, y] = project(...room.center)
      const pin = pins.children[i]
      pin.hidden = x < radius || y < radius || x > width - radius || y > height - radius ||
        shown.some(([u, v]) => Math.hypot(x - u, y - v) < radius * 1.97)
      if (pin.hidden) return
      shown.push([x, y])
      pin.style.left = `${x}px`
      pin.style.top = `${y}px`
    }
    if (selected) place(selected, first)
    guide.rooms.forEach((room, i) => { if (i !== first) place(room, i) })
  }
  function stillOverlay() {
    if (still.hidden || mode === 'exterior') return
    const transform = guide.stills[mode]
    const scale = Math.min(still.clientWidth / still.naturalWidth, still.clientHeight / still.naturalHeight)
    const size = [still.naturalWidth * scale, still.naturalHeight * scale]
    const origin = [stage.clientWidth / 2, stage.clientHeight / 2]
    overlay((x, z) => transform.origin.map((v, i) =>
      origin[i] + size[i] * (v - .5 + x * transform.x[i] + z * transform.z[i])))
  }
  const resize = new ResizeObserver(stillOverlay)
  function labels() {
    const measured = mode === 'plan' && dimensions.checked
    const ready = mode !== 'exterior' && (flat ? !still.hidden : loaded === 'inner')
    lines.hidden = !ready || !measured
    pins.hidden = !ready || !markers.checked || measured
    markers.disabled = measured
    help.textContent = measured ? 'Gold marks the calculated opening. Other values come from rough measurements.'
      : flat ? 'Showing still views. Choose a room for details.'
        : `Drag or use the arrows to ${mode === 'plan' || panning ? 'pan' : 'turn'}. Scroll, pinch or use + and − to zoom.`
    if (flat) stillOverlay()
    else scene?.draw()
  }
  function directions() {
    const plan = mode === 'plan'
    const move = plan || panning
    pan.hidden = plan
    pan.setAttribute('aria-pressed', String(panning))
    scene?.setPan(move)
    const names = move ? ['Pan left', 'Pan right', 'Pan up', 'Pan down']
      : ['Rotate left', 'Rotate right', 'View from higher', 'View from lower']
    names.forEach((label, i) => {
      const button = navigation.children[i]
      button.title = label
      button.setAttribute('aria-label', label)
    })
  }
  function explain() {
    const outside = mode === 'exterior'
    const detail = selected ?? (outside ? guide.exterior : guide.floor)
    find('.model-selection strong').textContent = selected?.name ?? (outside ? 'Exterior' : 'Main floor')
    find('.model-selection span').textContent = detail.summary
    find('.model-selection p').textContent = detail.note
    all.hidden = !selected
    guide.rooms.forEach((room, index) => {
      for (const group of [pins, rooms]) {
        group.children[index].setAttribute('aria-pressed', String(room === selected))
      }
    })
    options.hidden = outside
    walls.parentElement.hidden = mode === 'plan' || flat
    readings.hidden = dimensions.parentElement.hidden = mode !== 'plan'
    labels()
    directions()
  }
  function frame() {
    if (flat || !scene || !loaded) return
    scene.frame(mode, selected, mode === 'floor' && walls.checked)
  }
  function select(room) {
    if (room && mode === 'exterior') return show('floor', room)
    selected = room
    explain()
    frame()
  }
  function reveal(event) {
    // Bring the picture back into view for a tap below it on a phone.
    // Leave keyboard focus on the list for successive choices.
    if (event.detail && matchMedia('(max-width: 880px)').matches) {
      const scroll = panel.closest('dialog') || document.scrollingElement
      scroll.scrollTop = 0
    }
  }
  function directory() {
    for (const { name, display, start, end, derived } of guide.dimensions) {
      const term = document.createElement('dt')
      term.textContent = name
      const value = document.createElement('dd')
      value.textContent = display
      readings.querySelector('dl').append(term, value)
      const line = document.createElement('div')
      line.classList.toggle('vertical', start[0] === end[0])
      line.classList.toggle('derived', derived)
      const label = document.createElement('span')
      label.textContent = display
      line.append(label)
      lines.append(line)
    }
    guide.rooms.forEach((room, index) => {
      const label = String(index + 1)
      const button = document.createElement('button')
      const badge = document.createElement('span')
      badge.textContent = label
      badge.setAttribute('aria-hidden', 'true')
      button.append(badge, room.name)
      const pin = document.createElement('button')
      pin.textContent = label
      pin.tabIndex = -1 // The room list is the keyboard equivalent.
      pin.title = room.name
      pin.setAttribute('aria-label', room.name)
      button.onclick = pin.onclick = event => { select(room); reveal(event) }
      rooms.append(button)
      pins.append(pin)
    })
    find('.model-directory').hidden = false
  }
  function releaseScene() {
    if (scene) scene.dispose()
    else context?.getExtension('WEBGL_lose_context')?.loseContext()
    scene = context = undefined
  }
  function fallback() {
    if (flat || session.signal.aborted) return
    flat = true
    resize.observe(stage)
    releaseScene()
    show(mode, selected)
  }
  async function show(next, room) {
    mode = next
    selected = room
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.viewpoint === mode))
    if (!guide || (!scene && !flat)) return
    const key = flat ? mode : mode === 'exterior' ? 'outer' : 'inner'
    explain()
    if (loaded === key) return frame()
    if (loading === key) return
    job?.abort()
    job = new AbortController()
    const { signal } = job
    loaded = undefined
    loading = key
    scene?.clear()
    clearStill()
    navigation.hidden = canvas.hidden = pins.hidden = lines.hidden = true
    report.hidden = false
    report.textContent = 'Loading view…'
    try {
      if (flat) {
        const response = await asset(key, signal)
        const blob = await response.blob()
        if (signal.aborted) return
        still.src = url = URL.createObjectURL(blob)
        await still.decode()
        if (signal.aborted) return
        still.alt = `${name} · ${views.find(button => button.dataset.viewpoint === mode).textContent}`
        still.hidden = false
      } else {
        const response = await asset(key, signal)
        const bytes = await response.arrayBuffer()
        if (signal.aborted) return
        await scene.load(bytes, signal)
        if (signal.aborted) return
        navigation.hidden = canvas.hidden = false
        canvas.setAttribute('aria-label', `3D ${key === 'inner' ? 'main floor' : 'exterior'} of ${name}`)
      }
      loaded = key
      labels()
      frame()
      report.hidden = true
    } catch {
      if (signal.aborted) return
      if (!flat) return fallback()
      clearStill()
      report.textContent = 'View unavailable. The room guide is still available.'
    } finally {
      if (!signal.aborted) loading = undefined
    }
  }
  async function start() {
    const { signal } = session
    try {
      guide = await (await asset('guide', signal)).json()
      if (signal.aborted) return
      directory()
    } catch {
      guide = undefined
      if (!signal.aborted) report.textContent = 'House study unavailable. Close and reopen to try again.'
      return
    }
    try {
      context = canvas.getContext('webgl2', { alpha: true, antialias: true })
      if (!context) return fallback()
      const { createHouseScene } = await import('./house-scene.js')
      if (signal.aborted) return
      scene = createHouseScene(canvas, { context, guide, overlay, select, fallback })
    } catch {
      return fallback()
    }
    show(mode, selected)
  }
  for (const button of views) button.onclick = () => {
    const next = button.dataset.viewpoint
    panning = false
    show(next, next === 'exterior' ? undefined : selected)
  }
  all.onclick = event => {
    const previous = rooms.children[guide.rooms.indexOf(selected)]
    select()
    reveal(event)
    previous?.focus({ preventScroll: true })
  }
  markers.onchange = dimensions.onchange = labels
  dimensions.onclick = walls.onclick = markers.onclick = reveal
  walls.onchange = () => { if (loaded === 'inner') scene.setWalls(walls.checked) }
  function adjust(command) {
    if (command === 'reset') {
      panning = false
      select()
    } else if (command === 'pan') {
      panning = !panning
      directions()
      labels()
    } else scene?.adjust(command)
  }
  for (const button of navigation.children) button.onclick = () => adjust(button.dataset.camera)
  canvas.onkeydown = event => {
    const command = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
      '+': 'in', '=': 'in', '-': 'out', Home: 'reset' }[event.key]
    if (!command || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    adjust(command)
  }
  start()
  return () => {
    session.abort()
    job?.abort()
    resize.disconnect()
    releaseScene()
    clearStill()
    panel.replaceChildren()
  }
}
