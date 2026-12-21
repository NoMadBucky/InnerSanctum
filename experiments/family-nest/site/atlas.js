import { terrain } from './terrain.js?v=2'
import { beachWave, modelWave, stamp } from './waves.js?v=1'

export function el(tag, cls, ...children) {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  item.append(...children)
  return item
}

function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  node.append(...children)
  return node
}

function button(text, action, label) {
  const b = el('button', '', text)
  b.type = 'button'
  b.onclick = action
  if (label) b.setAttribute('aria-label', label)
  return b
}

export function options(names, label, change) {
  const buttons = names.map((name, i) => button(name, () => change(i)))
  const bar = el('div', 'map-options', ...buttons)
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', label)
  bar.select = active => buttons.forEach((b, i) => b.setAttribute('aria-pressed', active === i))
  return bar
}

const radians = Math.PI / 180
const linePath = points => `M${points.map(p => p.join(',')).join(' ')}`
const move = (x, y) => `translate(${x} ${y})`
const slots = [[69, 43], [208, 41], [350, 41], [491, 43], [497, 136], [497, 233],
  [497, 330], [407, 424], [267, 424], [117, 424], [63, 331], [63, 197]]
const towerSlots = [[69, 54], [206, 41], [345, 41], [489, 54], [497, 155],
  [497, 244], [493, 332], [353, 424], [193, 424], [63, 308]]

// Projection shared by the terrain renderer, route overlays and beach pins.
export function camera(yaw, tilt, zoom, cx, cy, exaggeration = 6) {
  const cos = Math.cos(yaw * radians), sin = Math.sin(yaw * radians)
  const pitch = Math.cos(tilt * radians)
  // 141 ground metres per map unit.
  const lift = zoom * Math.sin(tilt * radians) * exaggeration * 6.4 / 141
  function project([x, y], z = 0) {
    const u = x - cx, v = y - cy
    return [280 + zoom * (cos * u - sin * v), 233 + zoom * pitch * (sin * u + cos * v) - z * lift]
  }
  // Trace the tapped pixel from the foreground like the relief renderer.
  // At a steep tilt, a visible ridge can be far from the sea-level point.
  function ground(x, y, surface) {
    const u = (x - 280) / zoom
    for (let rise = surface ? Math.ceil(255 * lift) : 0; rise >= 0; rise--) {
      const v = (y + rise - 233) / (zoom * pitch)
      const point = [cx + cos * u + sin * v, cy - sin * u + cos * v]
      if (!rise || surface.elevation(...point) * lift >= rise) return point
    }
  }
  return { cx, cy, zoom, yaw, tilt, exaggeration, sin, cos, pitch, lift, project, ground }
}

// Interpolate the centre in screen space. This keeps the chosen coast in
// frame even on a long zoom, and turns back to north via the shorter arc.
export function between(from, to, t) {
  const turn = ((to.yaw - from.yaw) % 360 + 540) % 360 - 180
  const zoom = from.zoom * (to.zoom / from.zoom) ** t
  const pan = to.zoom > from.zoom ? 1 - (1 - t) * from.zoom / zoom : t * to.zoom / zoom
  return camera(from.yaw + turn * t, from.tilt + (to.tilt - from.tilt) * t, zoom,
    from.cx + (to.cx - from.cx) * pan, from.cy + (to.cy - from.cy) * pan,
    from.exaggeration + (to.exaggeration - from.exaggeration) * t)
}

// Compare in screen coordinates so the tap follows rotation and tilt.
export function nearestSpot(view, spots, x, y) {
  let best, distance = Infinity
  for (const spot of spots) {
    const [u, v] = view.project(spot.xy)
    const d = Math.hypot(x - u, y - v)
    if (d < distance) {
      best = spot
      distance = d
    }
  }
  return best
}

// Fit the whole group even after rotation. Enlarging the coast never
// interpolates new conditions or changes which cell represents a beach.
function localCamera(entries, angle, tilt, tapped) {
  const xs = entries.map(e => e.target.xy[0]), ys = entries.map(e => e.target.xy[1])
  if (tapped) {
    xs.push(tapped[0])
    ys.push(tapped[1])
  }
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys)
  return camera(angle, tilt, Math.min(11, 268 / Math.hypot(w, h)),
    Math.min(...xs) + w / 2, Math.min(...ys) + h / 2, 2)
}

function localLabels(points) {
  // Assign distinct label slots, swapping pairs that shorten their leaders.
  const layout = slots.slice()
  const distance = (i, j) => i >= points.length ? 0 :
    Math.hypot(points[i][0] - layout[j][0], points[i][1] - layout[j][1])
  for (let pass = 0; pass < points.length; pass++) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        if (distance(i, i) + distance(j, j) > distance(i, j) + distance(j, i)) {
          ;[layout[i], layout[j]] = [layout[j], layout[i]]
        }
      }
    }
  }
  return layout
}

function driveCamera(roads, route, focus) {
  const points = route.parts.flatMap(i => roads[i])
  if (focus === 2) return camera(0, 0, 19, ...points.at(-1))
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const x = Math.min(...xs), y = Math.min(...ys)
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y
  return camera(0, 0, Math.min(19, 450 / w, 335 / h), x + w / 2, y + h / 2)
}

function roadOverlay(driving, route, view, topography, close) {
  const roads = svg('g', { class: 'roads' })
  const { project, lift, zoom, cx, cy } = view
  if (close && topography?.streets) {
    roads.append(svg('path', { class: 'streets', d: topography.streets,
      transform: `translate(280 233) scale(${zoom}) translate(${-cx} ${-cy})` }))
  }
  const projected = driving.roads.map(road => linePath(road.map(point =>
    project(point, lift ? topography.elevation(...point) : 0))))
  const ink = projected.slice(0, driving.primary).join('')
  const branches = projected.slice(driving.primary).join('')
  roads.append(svg('path', { d: branches, class: 'minor' }),
    svg('path', { d: ink, class: 'road-case' }), svg('path', { d: ink, class: 'road' }))
  if (route) {
    const d = route.parts.map(i => projected[i]).join('')
    roads.append(svg('path', { d, class: 'drive-case' }), svg('path', { d, class: 'drive-line' }))
  }
  if (!lift && !close) {
    for (const [number, x, y] of [['560', 252, 120], ['56', 379, 127], ['56', 406, 237],
      ['50', 338, 313], ['520', 300, 350], ['50', 186, 352], ['50', 100, 296], ['550', 151, 223]]) {
      const pos = project([x, y])
      roads.append(svg('g', { class: 'road-number', transform: move(...pos) },
        svg('rect', { x: -17, y: -11, rx: 6, width: 34, height: 22 }), svg('text', { y: 6 }, number)))
    }
  }
  const origin = project(driving.xy, lift ? topography.elevation(...driving.xy) : 0)
  roads.append(svg('circle', { class: 'origin', cx: origin[0], cy: origin[1], r: 6 }))
  if (close) {
    const end = project(driving.roads[route.parts.at(-1)].at(-1))
    for (const [[x, y], title] of [[origin, 'Start'], [end, 'Drive ends']]) {
      if (x < 0 || x > 560 || y < 0 || y > 465) continue
      roads.append(svg('text', { x, y: y - 19, class: 'end-label' }, title))
    }
    roads.append(svg('circle', { class: 'finish', cx: end[0], cy: end[1], r: 7 }))
  }
  return roads
}

function marker(choose) {
  const stem = svg('line', {}), dot = svg('circle', { r: 5 })
  const leader = svg('g', { class: 'leader' }, stem, dot)
  const label = svg('g', { class: 'map-label' })
  let target, arrow, bearing, offset
  if (choose) {
    label.setAttribute('role', 'button')
    label.setAttribute('tabindex', '0')
    leader.onclick = label.onclick = event => {
      event.stopPropagation()
      choose(target)
    }
    label.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        choose(target)
      }
    }
  }
  function place([u, v], [x, y], angle) {
    stem.setAttribute('x1', u)
    stem.setAttribute('y1', v)
    stem.setAttribute('x2', x)
    stem.setAttribute('y2', y)
    dot.setAttribute('cx', u)
    dot.setAttribute('cy', v)
    label.setAttribute('transform', move(x, y))
    arrow?.setAttribute('transform', `${move(-36, offset)} rotate(${angle + bearing})`)
  }
  function draw({ target: spot, name, active, wave }, line, extra) {
    target = spot
    const h = extra ? 78 : line ? 64 : 44
    leader.classList.toggle('active', active)
    label.setAttribute('aria-label', name)
    if (choose) {
      label.setAttribute('aria-pressed', active)
      label.setAttribute('aria-description', wave
        ? `${line} from ${wave.direction}, ${wave.seconds.toFixed(1)} seconds. ${wave.when || extra || ''}` : `${line} ${extra || ''}`)
    }
    label.replaceChildren(svg('rect', { x: -59, y: -35, width: 118, height: 70, fill: 'transparent' }),
      svg('rect', { x: -58, y: -h / 2, width: 116, height: h, rx: line ? 15 : 21, class: 'label-bg' }))
    arrow = null
    if (wave) {
      // Symbolic fill height, with a fixed scale across the island. Never
      // assign a condition or "safe" colour based on wave size.
      const top = 26 - Math.min(12, wave.height) * 3.6
      const group = svg('g', { transform: extra ? 'translate(0 -5)' : '' })
      offset = extra ? 7 : 13
      bearing = wave.fromDegrees
      arrow = svg('path', { class: 'wave-arrow', d: 'M0 -10V10M-7 3L0 10L7 3' })
      group.append(svg('path', { class: 'wave-fill',
        d: `M-55 ${top}q14 -7 28 0t28 0t28 0t26 0V18Q55 29 43 29H-43Q-55 29 -55 18Z` }), arrow)
      label.append(group)
    }
    label.append(svg('text', { y: extra ? -16 : line ? -7 : 7, class: 'pin-name' }, name))
    if (line) label.append(svg('text', { y: extra ? 8 : 21, x: wave ? 10 : 0,
      class: wave && line.length > 6 ? 'pin-stat wide' : 'pin-stat' }, line))
    if (extra) label.append(svg('text', { y: 29, class: 'pin-extra' }, extra))
  }
  return { label, leader, draw, place }
}

// Keep the home label upright and clear of the beach buttons. In a coastal
// close-up the reference point can be outside the frame or behind a button.
// Use a direction arrow in that case; never move the pin to a different town.
export function homePlacement([x, y], points, labels) {
  const near = (items, u, v, w, h) => items.some(([a, b]) => Math.abs(u - a) < w && Math.abs(v - b) < h)
  const arrow = x < 8 || x > 552 || y < 8 || y > 457 || near(labels, x, y, 67, 47)
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
  const candidates = [[x, y - 42], [x, y + 42], [x - 96, y], [x + 96, y]]
  if (arrow) candidates.unshift([x, y])
  // The central band is always clear of the perimeter labels.
  for (const v of [109, 356, 233]) candidates.push([clamp(x, 202, 358), v])
  const [u, v] = candidates.map(([a, b]) => [clamp(a, 80, 480), clamp(b, 29, 436)])
    .find(([a, b]) => (a > 160 || Math.abs(b - 121) > 63) &&
      !near(labels, a, b, 136, 61) && !near(points, a, b, 86, 36) &&
      (arrow || Math.abs(x - a) >= 86 || Math.abs(y - b) >= 36)) || [280, 233]
  return { u, v, direction: arrow ? Math.atan2(y - v, x - (u - 48)) / radians : null }
}

const house = 'M-11 -1L0 -11 11 -1H8V9H3V2H-3V9H-8V-1Z'

function homeReference(name, driving, redraw) {
  const marker = svg('g', { class: 'home-marker', role: 'img' })
  const note = el('small', '')
  const toggle = button('', () => {
    toggle.setAttribute('aria-checked', toggle.getAttribute('aria-checked') !== 'true')
    redraw()
  }, `Show home in ${name}`)
  toggle.className = 'home-toggle'
  toggle.setAttribute('role', 'switch')
  toggle.setAttribute('aria-checked', 'true')
  toggle.append(svg('svg', { viewBox: '-16 -16 32 32', 'aria-hidden': true }, svg('path', { d: house })),
    el('span', '', `Home · ${name}`, note), el('span', 'home-track'))

  function draw(view, surface, points, labels) {
    marker.replaceChildren()
    marker.setAttribute('aria-hidden', 'true')
    note.textContent = `Approximate location · ${driving.start}`
    if (toggle.hidden || toggle.getAttribute('aria-checked') !== 'true') return
    const [x, y] = view.project(driving.xy, surface?.elevation(...driving.xy))
    const { u, v, direction } = homePlacement([x, y], points, labels)
    if (direction === null) {
      const line = { x1: x, y1: y, x2: u, y2: v }
      marker.append(svg('line', { ...line, class: 'halo' }), svg('line', line),
        svg('circle', { cx: x, cy: y, r: 6 }))
    } else note.textContent = `Arrow points toward ${driving.start}`
    marker.removeAttribute('aria-hidden')
    marker.setAttribute('aria-label', `Home in ${name}. ${note.textContent}`)
    marker.append(svg('g', { transform: move(u, v) },
      svg('rect', { x: -69, y: -19, width: 138, height: 38, rx: 19 }),
      direction === null ? svg('path', { transform: move(-48, 0), d: house }) :
        svg('path', { transform: `${move(-48, 0)} rotate(${direction})`, d: 'M-11 -2H1L-2 -10L12 0L-2 10L1 2H-11Z' }),
      svg('text', { x: 13, y: 6 }, name)))
  }
  return { marker, toggle, draw }
}

export function island(map, choose, loadTerrain, onNearby, homeName) {
  const { driving } = map
  const enhanced = Boolean(choose && driving)
  const chart = el('div', 'atlas')
  const canvas = el('canvas', 'relief')
  const base = svg('g', {})
  const leaders = svg('g', {}), labels = svg('g', {})
  const pin = svg('circle', { class: 'pin', r: 9 })
  const scene = svg('svg', { viewBox: '0 0 560 465', class: 'island', role: choose ? 'group' : 'img',
    'aria-label': `${map.name} · coastal areas` }, base, leaders, labels)
  const coast = svg('g', {}, svg('path', { class: 'shallows', d: map.outline }),
    svg('path', { class: 'land', d: map.outline }))
  const back = svg('svg', { viewBox: '0 0 560 465', class: 'sea', 'aria-hidden': 'true' }, coast)
  const stage = el('div', 'map-stage', back, canvas, scene)
  if (choose) scene.append(pin)
  const pins = map.areas.map(() => marker(choose && openRegion))
  const allSpots = map.areas.flatMap(a => a.spots)
  const title = el('div', 'map-key')
  const caption = el('p', 'caption map-caption')
  let area, spot, report, model, saved, surface, previous, displayed, targets, tapped
  let mode = enhanced ? 0 : 1, observations = false, focus = 0, local = false
  let yaw = 0, tilt = 46, drag, moved = false, pending = 0, animation = 0
  const views = ['3D surf', 'Roads']
  if (onNearby) views.push('Nearby')
  const tabs = options(views, 'Guide view', changeMode)
  const panel = el('div', 'map-panel')
  const home = enhanced && homeName ? homeReference(homeName, driving, render) : null
  if (home) scene.append(home.marker)
  const needle = svg('g', {}, svg('path', { d: 'M0 -10L8 11 0 6 -8 11Z' }), svg('text', { y: -12 }, 'N'))
  const compass = button('', () => { yaw = 0; render() }, 'Return to north-up')
  compass.className = 'compass'
  compass.title = 'Return to north-up'
  compass.append(svg('svg', { viewBox: '-25 -25 50 50', 'aria-hidden': true }, needle))
  const north = svg('g', { class: 'north', transform: move(45, 122) },
    svg('path', { d: 'M0 -12L9 13 0 8 -9 13Z' }), svg('text', { y: -17 }, 'N'))
  scene.append(north)
  function changeMode(n) {
    mode = n
    panel.hidden = mode === 2
    onNearby?.(panel.hidden)
    render(false)
  }
  const layers = options(['Wave model', 'Beach reports'], 'Wave data source', n => {
    observations = n === 1
    tapped = undefined
    if (observations && !spot.observer) setLocal(false)
    render()
  })
  const zoom = options(['Island', 'Whole drive', 'Arrival'], 'Road map detail', n => { focus = n; render() })
  const slider = el('input', '')
  slider.type = 'range'
  slider.min = 0
  slider.max = 68
  slider.value = tilt
  let tilting = false
  slider.oninput = () => { tilting = true; tilt = +slider.value; requestDraw() }
  slider.onchange = () => { tilting = false; requestDraw() }
  function setLocal(value) {
    local = value
    slider.value = tilt = value ? 28 : 46
  }
  function pick(target, fromComparison = false, point) {
    tapped = point
    if (fromComparison && mode === 0) observations = false
    if (mode === 0 && !local) setLocal(true)
    choose(target)
  }
  function openRegion(target) {
    if (enhanced && mode === 1) focus = 2
    pick(target)
  }
  const backButton = button(`← All ${map.name}`, () => { setLocal(false); render() })
  const selection = el('strong', '')
  const summary = el('div', 'map-selection', backButton, selection)
  const orbit = el('div', 'orbit',
    button('↶', () => { yaw -= 30; render() }, 'Rotate left'),
    button('↷', () => { yaw += 30; render() }, 'Rotate right'),
    el('label', '', 'Tilt', slider), button('Reset', () => { yaw = 0; setLocal(local); render() }))
  if (enhanced) {
    chart.append(tabs, panel)
    stage.append(compass)
    panel.append(layers, zoom, title, stage, summary, orbit, caption)
    if (home) orbit.after(home.toggle)
  } else chart.append(stage)

  function requestDraw() {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; render(false) })
  }
  scene.onpointerdown = e => {
    if (!enhanced || !e.isPrimary || e.button !== 0 || e.target.closest('.map-label,.leader')) return
    moved = false
    drag = { x: e.clientX, y: e.clientY, yaw: displayed.yaw, id: e.pointerId, width: scene.clientWidth }
    scene.setPointerCapture(e.pointerId)
  }
  scene.onpointermove = e => {
    if (e.pointerId !== drag?.id) return
    const dx = e.clientX - drag.x
    if (!moved && Math.hypot(dx, e.clientY - drag.y) < 6) return
    moved = true
    if (mode !== 0 || !surface) return
    yaw = drag.yaw + dx * 220 / drag.width
    requestDraw()
  }
  scene.onlostpointercapture = e => {
    if (e.pointerId !== drag?.id) return
    drag = null
    if (moved) requestDraw()
  }
  scene.onclick = e => {
    if (!enhanced || moved || !targets.length) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(scene.getScreenCTM().inverse())
    const target = nearestSpot(displayed, targets, x, y)
    if (mode === 0 && !local) {
      const [u, v] = displayed.project(target.xy)
      if (Math.hypot(x - u, y - v) > 16) {
        const point = displayed.ground(x, y, surface)
        const land = surface ? surface.elevation(...point) : coast.lastChild.isPointInFill(new DOMPoint(...point))
        if (land) return pick(target, false, point)
      }
    }
    openRegion(target)
  }

  function render(smooth = true) {
    cancelAnimationFrame(animation)
    delete stage.dataset.moving
    tabs.select(mode)
    if (panel.hidden) return
    const surf = mode === 0, reports = surf && observations
    const detail = surf && local
    const close = mode === 1 && focus > 0
    const orbiting = surf && surface
    const angle = orbiting ? yaw : 0
    const route = spot && driving?.routes[spot.drive]
    const beaches = detail ? area.spots : map.areas.map(a => a === area ? spot : a.spots[0])
    let entries = reports ? map.stations.map(s => ({
      target: allSpots.find(p => p.name === s.spot), name: s.name,
      wave: beachWave(report, s.observer, report?.checked), active: s.observer === spot.observer,
    })) : beaches.map((target, i) => ({
      target, name: surf ? target.pinName : map.areas[i].name, active: target === spot,
      wave: surf && modelWave(model, target),
    }))
    if (detail && reports) {
      entries = entries.filter(e => e.active || Math.hypot(e.target.xy[0] - spot.xy[0], e.target.xy[1] - spot.xy[1]) < 70)
    }
    targets = close ? [] : reports || detail ? entries.map(e => e.target) : allSpots
    const destination = close ? driveCamera(driving.roads, route, focus)
      : detail ? localCamera(entries, angle, orbiting ? tilt : 0, tapped)
      : camera(angle, orbiting ? tilt : 0, orbiting ? .96 : .91, 248, 244)
    stage.className = `map-stage ${surf ? 'surf' : 'road-map'}`
    stage.classList.toggle('overview', !detail && !close && enhanced)
    chart.dataset.view = surf ? 'surf' : 'drive'
    layers.hidden = !surf
    if (home) home.toggle.hidden = !surf
    layers.select(+observations)
    zoom.hidden = mode !== 1
    zoom.select(focus)
    compass.hidden = orbit.hidden = !orbiting
    north.setAttribute('visibility', orbiting ? 'hidden' : 'visible')
    backButton.hidden = !detail
    if (route) {
      const wave = reports ? beachWave(report, spot.observer, report?.checked) : modelWave(model, spot)
      const place = reports ? spot.reportAt : spot.pinName
      selection.textContent = !surf ? `${route.miles} mi · ~${route.minutes.join('–')} min to ${route.stop}`
        : !detail ? 'Tap the map or a label to zoom in.'
        : wave ? `${place} · from ${wave.direction} at ${Math.round(wave.seconds)} s` : `${place} · ${area.shore} shore`
    }
    title.classList.toggle('archived', Boolean(surf && !reports && saved))
    canvas.hidden = !surface || close
    base.replaceChildren()
    const times = [...new Set(entries.map(e => e.wave?.when).filter(Boolean))]
    if (surf) {
      title.textContent = reports
        ? `NWS · Observed surf · ${times.length === 1 ? times[0] : times.length ? 'Local times shown in HST' : 'No recent reports available'}`
        : model ? `${saved ? 'Saved example · ' : ''}PacIOOS forecast for ${stamp(model.at)}`
          : report === undefined ? 'Loading hourly wave model…' : 'Hourly wave model unavailable'
      const key = reports
        ? 'Fill shows the upper reported wave face. Reports are unverified snapshots up to 24 h old.'
        : 'Fill shows modeled significant wave height, not breaking surf.'
      caption.textContent = (surface ? 'Drag to rotate. Tap N to face north. ' : 'Flat map. ') +
        `${key} Arrows show wave travel. Symbols enlarged, fill capped at 12 ft. ` +
        (entries.some(e => !e.wave) ? 'Dash = no data. ' : '') + (surface ? `Terrain height ×${detail ? 2 : 6}.` : '')
    } else if (route) {
      title.textContent = `${driving.start} → ${spot.pinName}`
      caption.textContent = (close ? '' : 'Tap the map to see the arrival area. ') +
        `Orange shows the drive to ${route.stop}. Gold marks the beach. Roads and pins are approximate.`
    }
    pins.forEach(({ draw, leader, label }, i) => {
      const item = entries[i]
      if (close || !item) {
        leader.remove()
        label.remove()
        return
      }
      if (label.parentNode !== labels) {
        leaders.append(leader)
        labels.append(label)
      }
      const { target, wave } = item
      let extra
      if (times.length > 1 && wave) {
        const at = new Date(wave.at)
        extra = at.toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
          hourCycle: 'h23', timeZone: 'Pacific/Honolulu' })
      } else if (surf && driving.routes[target.drive].checkClosure) {
        extra = 'Check closure'
      }
      draw(item, surf ? wave?.value || '—' : '', extra)
    })
    const selected = reports ? entries.find(p => p.active)?.target : spot
    pin.setAttribute('visibility', selected ? 'visible' : 'hidden')

    function paint(view, moving, opacity = 1) {
      displayed = view
      const { project, yaw, zoom, pitch, cx, cy } = view
      coast.setAttribute('transform', `translate(280 233) scale(${zoom} ${zoom * pitch}) rotate(${yaw}) translate(${-cx} ${-cy})`)
      needle.setAttribute('transform', `rotate(${yaw})`)
      if (!canvas.hidden) {
        const key = [yaw, pitch, zoom, cx, cy, view.lift, moving].join()
        if (key !== previous) surface.paint(view, moving)
        previous = key
      }
      if (driving && !surf) base.replaceChildren(roadOverlay(driving, route, view, surface, close))
      if (selected) {
        const [x, y] = project(selected.xy)
        pin.setAttribute('cx', x)
        pin.setAttribute('cy', y)
      }
      const points = entries.map(e => project(e.target.xy))
      const places = detail ? localLabels(points) : reports ? towerSlots : slots
      const count = places.length
      const shift = detail ? 0 : Math.round(yaw * count / 360)
      home?.draw(view, surface, points, places.slice(0, points.length))
      leaders.setAttribute('opacity', opacity)
      labels.setAttribute('opacity', opacity)
      if (!close) points.forEach((p, i) => {
        const index = !detail && !reports && i < 2 ? 1 - i : i
        pins[i].place(p, places[((index + shift) % count + count) % count], yaw)
      })
    }

    const from = displayed
    const zooming = from && (from.zoom !== destination.zoom || from.cx !== destination.cx || from.cy !== destination.cy)
    const turning = from && (from.yaw !== angle || from.tilt !== destination.tilt)
    if (!smooth || !(zooming || turning) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(destination, tilting || Boolean(drag && moved))
      return
    }
    // Restart from the last visible frame if the user changes direction.
    stage.dataset.moving = 'true'
    const start = performance.now()
    function step(now) {
      const t = Math.max(0, (now - start) / (zooming ? 380 : 240))
      if (t >= 1) {
        delete stage.dataset.moving
        paint(destination, false)
        return
      }
      const eased = t * t * (3 - 2 * t)
      paint(between(from, destination, eased), true, zooming ? Math.max(0, (t - .65) / .35) : 1)
      animation = requestAnimationFrame(step)
    }
    animation = requestAnimationFrame(step)
  }
  function select(nextArea, nextSpot, nextReport, nextModel, example) {
    area = nextArea
    spot = nextSpot
    report = nextReport
    model = nextModel
    if (example && !saved) observations = false
    saved = example
    if (observations && !spot.observer && local) setLocal(false)
    render()
  }
  if (!choose) render()
  if (enhanced && map.relief && loadTerrain) {
    loadTerrain().then(grid => terrain(canvas, grid)).then(result => {
      surface = result
      render(false)
    }).catch(() => {
      tabs.firstChild.textContent = 'Surf map'
      render()
    })
  }
  return { chart, select, pick, showNearby: () => changeMode(2) }
}
