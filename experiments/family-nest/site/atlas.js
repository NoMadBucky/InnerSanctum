import { terrain, mapFrame, landscapeFrame } from './terrain.js?v=swell1'
import { beachWave, modelWave, stamp } from './waves.js?v=1'
import { oceanLayer } from './ocean.js?v=swell1'
import { mapZoom, zoomAt } from './map-zoom.js?v=swell1'
import { fieldNotes } from './wildlife.js?v=swell1'
import { chartKeys, waveField } from './wave-chart.js?v=swell1'
import { islandSky } from './sky.js?v=swell1a'

export function el(tag, cls, ...children) {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  item.append(...children)
  return item
}

export function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  node.append(...children)
  return node
}

function button(text, action, label) {
  const b = el('button', '', text)
  b.type = 'button'
  b.onclick = action
  if (label) {
    b.title = label
    b.setAttribute('aria-label', label)
  }
  return b
}

const icon = d => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true }, svg('path', { d }))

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

// In the tour, look in from open water. The wind or swell direction alone
// can't tell us which side of a headland the camera should start on.
export function shoreView(spot, shore, surface) {
  const [x, y] = spot.xy
  let u = 0, v = 0
  if (surface) {
    for (let i = 0; i < 24; i++) {
      const dx = Math.sin(i * Math.PI / 12), dy = Math.cos(i * Math.PI / 12)
      for (const r of [2, 5, 9, 15]) {
        if (surface.elevation(x + dx * r, y + dy * r)) break
        u += dx
        v += dy
      }
    }
  }
  const facing = Math.hypot(u, v) < 1 ? { North: 180, East: 90, South: 0, West: -90 }[shore] :
    Math.atan2(u, v) / radians
  return { yaw: facing + 22, center: [x + 4.8 * Math.sin(facing * radians), y + 4.8 * Math.cos(facing * radians)] }
}

// Crossing the island at beach magnification is disorienting. Pull back
// above the island between distant locations, then bank into the next bay.
export function flightPath(from, to, t) {
  if (Math.min(from.zoom, to.zoom) < 2 || Math.hypot(to.cx - from.cx, to.cy - from.cy) < 24) {
    return between(from, to, t)
  }
  const middle = camera(between(from, to, .5).yaw, 32, 1.25, 248, 244)
  return t < .5 ? between(from, middle, Math.sin(t * Math.PI)) : between(middle, to, 1 - Math.sin(t * Math.PI))
}

export function localLabels(points, selected = -1) {
  // A manual zoom can put a pin anywhere, including in its usual slot.
  // Keep the perimeter clear of pins, using the interior only if necessary.
  const covered = ([x, y]) => points.some(([u, v]) => Math.abs(x - u) < 71 && Math.abs(y - v) < 51)
  const layout = slots.filter(p => !covered(p))
  if (layout.length < points.length) {
    for (const y of [325, 141, 233]) {
      for (const x of y === 141 ? [364] : [196, 364]) {
        if (!covered([x, y]) && layout.length < points.length) layout.push([x, y])
      }
    }
    // If a crowded frame has no more clear space, keep the other pins
    // tappable without captions. Always give the selection a label first.
    while (layout.length < points.length) layout.push(null)
  }
  // Assign distinct slots, swapping pairs that shorten their leaders.
  const distance = (i, j) => {
    if (i >= points.length) return 0
    if (!layout[j]) return i === selected ? 3000 : 1000
    return Math.hypot(points[i][0] - layout[j][0], points[i][1] - layout[j][1])
  }
  for (let pass = 0; pass < points.length; pass++) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        if (distance(i, i) + distance(j, j) > distance(i, j) + distance(j, i)) {
          ;[layout[i], layout[j]] = [layout[j], layout[i]]
        }
      }
    }
  }
  return layout.slice(0, points.length)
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
    dot.setAttribute('cx', u)
    dot.setAttribute('cy', v)
    stem.setAttribute('visibility', x === undefined ? 'hidden' : 'inherit')
    if (x === undefined) return
    stem.setAttribute('x1', u)
    stem.setAttribute('y1', v)
    stem.setAttribute('x2', x)
    stem.setAttribute('y2', y)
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
  for (const v of [109, 356, 233, 170, 296]) {
    for (const u of [clamp(x, 202, 358), 202, 358, 280]) candidates.push([u, v])
  }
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
    note.textContent = `Near ${driving.start}`
    if (toggle.hidden || toggle.getAttribute('aria-checked') !== 'true') return
    const [x, y] = view.project(driving.xy, surface?.elevation(...driving.xy))
    // In the schedule the map fills a resizable panel. Give the label a
    // constant on-screen size and keep it between the overlaid controls.
    const frame = view.frame
    const compact = frame !== mapFrame
    const unit = compact ? frame.width / marker.ownerSVGElement.clientWidth : 1
    const labelScale = compact ? unit * .82 : 1
    let { u, v, direction } = homePlacement([x, y], points, labels)
    if (compact) {
      const left = frame.x + 66 * unit, right = frame.x + frame.width - 66 * unit
      const top = frame.y + 108 * unit, bottom = frame.y + frame.height - 114 * unit
      u = Math.max(left, Math.min(right, x))
      direction = x < frame.x || x > frame.x + frame.width || y < frame.y || y > frame.y + frame.height
        ? Math.atan2(y - 233, x - 280) / radians : null
      v = Math.max(top, Math.min(bottom, y + (y - top < 35 * unit ? 35 : -35) * unit))
    }
    if (direction === null) {
      const line = { x1: x, y1: y, x2: u, y2: v }
      marker.append(svg('line', { ...line, class: 'halo' }), svg('line', line),
        svg('circle', { cx: x, cy: y, r: 6 }))
    } else note.textContent = `Toward ${driving.start}`
    marker.removeAttribute('aria-hidden')
    marker.setAttribute('aria-label', `Home in ${name}. Approximate location. ${note.textContent}`)
    marker.append(svg('g', { transform: `${move(u, v)} scale(${labelScale})` },
      svg('rect', { x: -69, y: -19, width: 138, height: 38, rx: 19 }),
      direction === null ? svg('path', { transform: move(-48, 0), d: house }) :
        svg('path', { transform: `${move(-48, 0)} rotate(${direction})`, d: 'M-11 -2H1L-2 -10L12 0L-2 10L1 2H-11Z' }),
      svg('text', { x: 13, y: 6 }, name)))
    return [u, v, 70 * labelScale, 20 * labelScale]
  }
  return { marker, toggle, draw }
}

function swellPlayer(map, stage, jump, restore, magnify, tiltSlider, resize) {
  const water = oceanLayer(stage, map.outline)
  const sky = islandSky(stage, stage.querySelector('.island'), el, svg, stopTour)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const spots = map.areas.flatMap(a => a.spots)
  let playing = !reduced.matches, speed = 4, touring = false, timer, current, model, wave, hasMotion
  const allCoasts = [undefined, ...map.areas.map(a => a.spots[0])]
  let stops = allCoasts, hasModel = false
  const toggle = button('', () => {
    playing = !playing
    if (!playing) stopTour()
    playback()
  })
  const speeds = options(['1×', '4×'], 'Wave playback speed', n => {
    speed = n ? 4 : 1
    playback()
    queue()
  })
  const labels = button('Labels', () => {
    const hidden = stage.classList.toggle('no-labels')
    labels.setAttribute('aria-pressed', !hidden)
  })
  labels.setAttribute('aria-pressed', 'true')
  const bed = button('Seafloor only', () => {
    const only = bed.getAttribute('aria-pressed') !== 'true'
    bed.setAttribute('aria-pressed', only)
    if (only) stopTour()
    playback()
  })
  bed.setAttribute('aria-pressed', 'false')
  bed.hidden = true
  const expand = button('Swell tour', () => open(true))
  const full = button(el('span', '', 'Full screen'), () => open(false), 'Full screen')
  full.className = 'map-expand'
  for (const item of [expand, full]) item.prepend(icon('M3 9V3H9M15 3H21V9M3 15V21H9M15 21H21V15'))
  const bar = el('div', 'swell-bar', toggle, speeds, labels, bed, expand)
  let field, layer, picked, labelPreference
  const legend = el('div', 'chart-key')
  const reading = el('small', '')
  reading.setAttribute('role', 'status')
  const chartButtons = Object.keys(chartKeys).map(key => {
    const b = button(key === 'height' ? 'Height' : 'Period', () => {
      stopTour()
      if (!layer) {
        labelPreference = labels.getAttribute('aria-pressed')
        if (labelPreference === 'true') labels.click()
      }
      layer = key === layer ? undefined : key
      if (!layer) resetChart()
      playback()
    })
    b.title = chartKeys[key].label
    return b
  })
  const layers = el('div', 'chart-choices', ...chartButtons)
  const insights = el('div', 'map-insights', sky.control, el('div', 'map-layers', sky.toggle, layers))
  const mount = el('div', 'swell-map', stage, bar, legend, insights)
  function resetChart() {
    if (labelPreference && labelPreference !== labels.getAttribute('aria-pressed')) labels.click()
    layer = picked = labelPreference = undefined
  }
  function chartKey() {
    legend.hidden = !layer
    chartButtons.forEach((b, i) => b.setAttribute('aria-pressed', Object.keys(chartKeys)[i] === layer))
    stage.classList.toggle('charting', Boolean(layer))
    water.chart(layer, picked)
    if (!layer) return
    const { ticks, colors, label } = chartKeys[layer]
    const palette = el('div', 'chart-scale', ...ticks.map((t, i) => el('span', '', `${t}${i === 4 ? '+' : ''}`)))
    palette.style.backgroundImage = `linear-gradient(90deg, ${colors.join(',')})`
    reading.textContent = picked?.message || 'Tap water · Arrows show travel · Slate: no data'
    legend.replaceChildren(el('strong', '', label), palette, reading)
  }
  const screen = el('div', 'tour-screen')
  const done = button('Done', () => dialog.close())
  const heading = el('h2', '', `${map.name} · Swell tour`)
  heading.tabIndex = -1
  heading.autofocus = true
  const source = el('small', 'tour-source')
  const wide = matchMedia('(orientation: landscape) and (min-width: 900px) and (min-height: 520px)')
  const pitch = tiltSlider.cloneNode()
  pitch.oninput = () => { stopTour(); tiltSlider.value = pitch.value; tiltSlider.oninput() }
  pitch.onchange = () => tiltSlider.onchange()
  const angle = el('label', 'tour-tilt', 'Tilt', pitch)
  const hide = button(icon('M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 3L21 21'),
    () => clearView(!dialog.classList.contains('clear-view')), 'Hide controls')
  hide.className = 'tour-hide'
  const picker = el('select', '')
  picker.setAttribute('aria-label', 'Tour location')
  picker.append(new Option('Whole island', ''))
  for (const area of map.areas) {
    const group = el('optgroup', '')
    group.label = `${area.name} · ${area.shore} shore`
    for (const spot of area.spots) group.append(new Option(spot.pinName, String(spots.indexOf(spot))))
    picker.append(group)
  }
  picker.onchange = () => {
    stopTour()
    jump(picker.value === '' ? undefined : spots[+picker.value])
  }
  const locator = svg('svg', { class: 'tour-locator', viewBox: '42 78 408 331', 'aria-hidden': 'true' })
  const overview = button(locator, () => { stopTour(); jump() }, 'Return to whole island')
  const location = el('small', '')
  const place = el('div', 'tour-place', overview,
    el('div', 'tour-location', location, picker, icon('M6 9l6 6 6-6')))
  const numbers = el('div', 'tour-numbers')
  const pace = el('p', 'tour-pace')
  const tour = button('', () => {
    touring = !touring
    if (touring) {
      playing = true
      bed.setAttribute('aria-pressed', 'false')
      playback()
      step(1)
    }
    queue()
  })
  const prev = button(icon('M15 5l-7 7 7 7'), () => { stopTour(); step(-1) }, 'Previous coast')
  const next = button(icon('M9 5l7 7-7 7'), () => { stopTour(); step(1) }, 'Next coast')
  const dialog = el('dialog', 'swell-tour',
    el('div', 'tour-heading', heading, angle, hide, done), screen,
    el('div', 'tour-info', place, source, el('div', 'tour-stats', numbers, pace),
      el('div', 'tour-nav', prev, tour, next),
      el('small', 'tour-note')), el('span', 'tour-hint', 'Tap to show controls'))
  dialog.setAttribute('aria-label', `${map.name} swell tour`)
  let opener, requested = false
  function clearView(clear) {
    dialog.classList.toggle('clear-view', clear)
    hide.title = clear ? 'Show controls' : 'Hide controls'
    hide.setAttribute('aria-label', hide.title)
  }
  function layout() {
    clearView(false)
    dialog.classList.toggle('panorama', wide.matches)
    if (dialog.open) resize()
  }
  function exitScreen() {
    if (requested && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {})
    requested = false
  }
  function fullscreenChange() {
    if (requested && !document.fullscreenElement) dialog.close()
  }
  async function open(autoplay) {
    if (opener) return
    opener = autoplay ? expand : full
    // A dialog can fill the browser window everywhere. On an explicit full
    // screen request, also ask supporting browsers to hide their toolbars.
    if (!autoplay && document.fullscreenEnabled && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        requested = true
      } catch { /* Embedded browsers may allow only the in-page view. */ }
    }
    if (!opener || !dialog.isConnected) return exitScreen()
    layout()
    dialog.showModal()
    screen.append(stage, bar, insights)
    numbers.before(legend)
    touring = autoplay && playing && hasMotion && !reduced.matches
    jump(current)
    queue()
  }
  wide.addEventListener('change', layout)
  document.addEventListener('fullscreenchange', fullscreenChange)
  function finish() {
    if (!opener || dialog.open) return
    exitScreen()
    clearView(false)
    stopTour()
    bed.setAttribute('aria-pressed', 'false')
    bed.hidden = true
    mount.append(stage, bar, legend, insights)
    restore()
    playback()
    opener?.focus({ preventScroll: true })
    opener = undefined
  }
  dialog.onclose = finish
  dialog.onkeydown = event => {
    if (event.target === picker || event.target === pitch || event.ctrlKey || event.metaKey || event.altKey) return
    if (['-', '+', '='].includes(event.key)) {
      event.preventDefault()
      magnify(event.key === '-' ? .625 : 1.6)
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      stopTour()
      step(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  function step(direction) {
    const group = map.areas.find(a => a.spots.includes(current))
    const index = current ? stops.findIndex(s => group.spots.includes(s)) : 0
    jump(stops[(Math.max(0, index) + direction + stops.length) % stops.length])
  }
  function queue() {
    clearTimeout(timer)
    tour.textContent = touring ? 'Pause tour' : 'Start tour'
    if (touring && dialog.open && !document.hidden) {
      const dwell = wave ? Math.max(10, 2 + wave.seconds * 2 / speed) : 7
      timer = setTimeout(() => { step(1); queue() }, dwell * 1000)
    }
  }
  function stopTour() {
    touring = false
    queue()
  }
  let covered = false
  function playback() {
    const only = bed.getAttribute('aria-pressed') === 'true'
    if (only || current || !field) resetChart()
    layers.hidden = only || current != null || !field
    insights.hidden = only || !stage.classList.contains('surf')
    numbers.hidden = pace.hidden = Boolean(layer)
    chartKey()
    stage.classList.toggle('bed-only', only)
    stage.classList.toggle('still', covered || !playing || only)
    toggle.disabled = only || (layer ? !field.motion : current ? !wave?.height : !hasMotion)
    speeds.hidden = only
    const moving = playing && !toggle.disabled
    toggle.replaceChildren(icon(moving ? 'M8 5v14M16 5v14' : 'M6 4l13 8-13 8z'))
    toggle.setAttribute('aria-label', moving ? 'Pause waves' : 'Play waves')
    toggle.title = toggle.getAttribute('aria-label')
    speeds.select(speed === 4 ? 1 : 0)
    water.play(!covered && moving ? speed : 0, only)
    pace.textContent = only ? 'Seafloor · 50 m grid, exaggerated shading.' :
      !current ? 'Tap a coast or choose a break.' :
      wave?.height ? `One crest every ${(wave.seconds / speed).toFixed(1)} s at ${speed}× playback.` :
        wave ? 'Zero modeled height.' : 'Choose another break for playback.'
  }
  function motionChange() {
    if (!reduced.matches) return
    playing = false
    stopTour()
    playback()
  }
  reduced.addEventListener('change', motionChange)
  document.addEventListener('visibilitychange', queue)
  playback()
  function update(nextModel, area, spot, detail, entries, surface, title, view, allowFull, weather) {
    if (model !== nextModel) {
      model = nextModel
      field = waveField(model?.seaV1)
      picked = undefined
      // Visit one modeled spot in each area. All pins, including those
      // without a reading, remain selectable for manual exploration.
      stops = [undefined, ...map.areas.map(a => a.spots.find(s => modelWave(model, s))).filter(Boolean)]
      hasModel = stops.length > 1
      if (!hasModel) stops = allCoasts
    }
    current = detail ? spot : undefined
    wave = current && modelWave(model, current)
    hasMotion = entries.some(e => e.wave?.height > 0)
    full.hidden = !allowFull || !(surface || hasModel)
    if (dialog.open && (full.hidden || (!hasModel && opener === expand))) dialog.close()
    bar.hidden = !hasModel && !(dialog.open && surface?.seafloor)
    bed.hidden = !dialog.open || !surface?.seafloor
    stage.classList.toggle('modeled', !bar.hidden)
    sky.update(stage.classList.contains('surf'), weather?.districts || model?.districts, area, detail, surface,
      Boolean(!weather?.districts && model?.districts), weather?.skyReports)
    water.update(bar.hidden ? [] : detail ? [{ target: spot, wave }] : entries, surface, detail ? undefined : field)
    playback()
    if (!dialog.open) return
    angle.hidden = !surface
    pitch.value = view.tilt
    heading.textContent = `${map.name} · ${opener === expand ? 'Swell tour' : surface ? '3D map' : 'Map'}`
    dialog.setAttribute('aria-label', heading.textContent)
    tour.disabled = !hasModel
    if (!hasModel) stopTour()
    picker.value = current ? String(spots.indexOf(current)) : ''
    source.textContent = title || 'Wave model unavailable'
    locator.replaceChildren(svg('path', { d: map.outline }))
    if (current) {
      const [cx, cy] = current.xy
      locator.append(svg('circle', { cx, cy, r: 24 }))
    }
    location.textContent = current ? `${area.shore} shore · ${area.name}` : `${map.areas.length} coasts · ${spots.length} breaks`
    const metric = (name, value) => el('div', '', el('small', '', name), el('strong', '', value))
    numbers.replaceChildren()
    if (wave) numbers.append(metric('Sig. height', wave.value), metric('Peak period', `${wave.seconds.toFixed(1)} s`),
      metric(`From ${wave.direction}`, `${Math.round(wave.fromDegrees)}°`))
    if (!current) numbers.textContent = hasMotion ? 'Longer periods spread the crests farther apart.' : 'No swell to animate at the marked coasts.'
    if (current && !wave) numbers.textContent = 'No wave estimate for this break.'
    const exaggeration = +view.exaggeration.toFixed(1)
    dialog.querySelector('.tour-note').textContent = (hasModel ? 'SWAN · ~500 m grid. Spacing, sets and foam are illustrated. ' : '') +
      (surface?.seafloor ? 'Seafloor: UH HMRG / PacIOOS. ' : '') +
      (surface ? `Terrain ×${exaggeration}. ` : '') + 'Check local hazards.'
  }
  return {
    mount, full, dialog, update, stopTour,
    show(view, moving, pins, labels, home) { water.show(view, moving); sky.draw(view, pins, labels, home) },
    inspect(view, x, y, surface, land) {
      if (!layer) return false
      const point = view.ground(x, y, surface)
      if (surface ? surface.elevation(...point) : land.isPointInFill(new DOMPoint(...point))) return false
      stopTour()
      const sample = field.sample(...point)
      const message = sample ? `${sample.feet.toFixed(1)} ft · ${sample.seconds.toFixed(1)} s · from ${sample.from}°` :
        'No model cell here · Tap colored water'
      picked = { x: point[0], y: point[1], ...sample, message }
      reading.textContent = message
      water.chart(layer, picked)
      return true
    },
    hold(value) { covered = value; playback() },
    reveal() {
      if (!dialog.classList.contains('clear-view')) return false
      clearView(false)
      return true
    },
    close() {
      sky.close()
      dialog.close()
      // Navigation may switch from the schedule back to the guide before
      // the browser delivers the queued close event. Restore in order.
      finish()
    },
    destroy() {
      sky.destroy()
      stopTour()
      opener = undefined
      exitScreen()
      wide.removeEventListener('change', layout)
      document.removeEventListener('fullscreenchange', fullscreenChange)
      dialog.onclose = null
      dialog.close()
      reduced.removeEventListener('change', motionChange)
      document.removeEventListener('visibilitychange', queue)
      water.destroy()
    },
  }
}

export function island(map, choose, loadTerrain, onNearby, homeName) {
  const { driving } = map
  const enhanced = Boolean(choose && driving)
  const chart = el('div', 'atlas')
  const canvas = el('canvas', 'relief')
  const base = svg('g', {})
  const leaders = svg('g', { class: 'leaders' }), labels = svg('g', { class: 'labels' })
  const pin = svg('circle', { class: 'pin', r: 9 })
  const scene = svg('svg', { viewBox: '0 0 560 465', class: 'island', role: choose ? 'group' : 'img',
    'aria-label': `${map.name} · coastal areas` }, base, leaders, labels)
  const coast = svg('g', {}, svg('path', { class: 'shallows', d: map.outline }),
    svg('path', { class: 'land', d: map.outline }))
  const back = svg('svg', { viewBox: '0 0 560 465', class: 'sea', 'aria-hidden': 'true' }, coast)
  const stage = el('div', 'map-stage', back, canvas, scene)
  if (choose) scene.insertBefore(pin, labels)
  const pins = map.areas.map(() => marker(choose && openRegion))
  const allSpots = map.areas.flatMap(a => a.spots)
  const title = el('div', 'map-key')
  const credit = el('small', 'map-credit')
  const caption = el('p', 'caption map-caption')
  const keySummary = el('summary', '')
  const key = el('details', 'map-help', keySummary, caption)
  let area, spot, report, model, saved, surface, previous, displayed, targets, tapped, tourCenter, priorView
  let manual, gesture, midpoint, preview, zoomFrame = 0, zoomTarget, destination, guideState
  let frame = mapFrame
  let destroyed = false
  let mode = enhanced ? 0 : 1, observations = false, focus = 0, local = false
  let yaw = 0, tilt = 46, drag, moved = false, pending = 0, animation = 0
  const views = ['3D surf', 'Roads']
  if (onNearby) views.push('Nearby')
  const tabs = options(views, 'Guide view', changeMode)
  const panel = el('div', 'map-panel')
  const home = enhanced && homeName ? homeReference(homeName, driving, render) : null
  if (home) scene.append(home.marker)
  const needle = svg('g', {}, svg('path', { d: 'M0 -10L8 11 0 6 -8 11Z' }), svg('text', { y: -12 }, 'N'))
  const compass = button('', () => { player?.stopTour(); yaw = 0; render() }, 'Return to north-up')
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
    manual = undefined
    local = value
    slider.value = tilt = value ? 28 : 46
  }
  function pick(target, fromComparison = false, point) {
    if (player?.dialog.open) {
      player.stopTour()
      return flyTo(target)
    }
    tapped = point
    manual = undefined
    if (fromComparison && mode === 0) observations = false
    if (mode === 0 && !local) setLocal(true)
    choose(target)
  }
  function openRegion(target) {
    if (enhanced && mode === 1) focus = 2
    pick(target)
  }
  const backButton = button(`← All ${map.name}`, () => { setLocal(false); render() })
  const smaller = button(icon('M5 12h14'), () => magnify(.625), 'Zoom out')
  const larger = button(icon('M5 12h14M12 5v14'), () => magnify(1.6), 'Zoom in')
  const scale = el('span', 'map-scale')
  const controls = el('div', 'zoom-controls', smaller, larger)
  const mapHead = el('div', 'map-head', title, controls)
  const selection = el('strong', '')
  const summary = el('div', 'map-selection', backButton, selection)
  const orbit = el('div', 'orbit',
    button(icon('M4 4v6h6M4 10a8 8 0 1 1 1 6'), () => { yaw -= 30; render() }, 'Rotate left'),
    button(icon('M20 4v6h-6M20 10a8 8 0 1 0-1 6'), () => { yaw += 30; render() }, 'Rotate right'),
    el('label', '', 'Tilt', slider), button('Reset', () => { yaw = 0; setLocal(!manual && local); render() }))
  const panoramic = () => player?.dialog.open && player.dialog.classList.contains('panorama')
  const wideMap = () => player?.dialog.open ? panoramic() : Boolean(guideState)
  function resize() {
    if (destroyed || !displayed || !stage.clientWidth) return
    if (wideMap() || frame !== mapFrame) preview(displayed, Boolean(stage.dataset.moving))
    else if (!stage.dataset.moving) notes?.place(mode === 0 && !observations ? displayed : null, surface, false)
  }
  const player = enhanced ? swellPlayer(map, stage, flyTo, leaveTour, magnify, slider, resize) : null
  const notes = enhanced && map.name === 'Kauaʻi' ? fieldNotes(stage, player.stopTour, scout, map.outline, el, svg) : null
  function scout(animal) {
    const [cx, cy] = animal.sites[0]
    const region = map.areas.find(a => a.name === animal.coast)
    const target = nearestSpot(camera(0, 0, 1, cx, cy), region.spots, 280, 233)
    yaw = 0
    slider.value = tilt = 20
    tapped = tourCenter = undefined
    manual = { zoom: 15, cx, cy: cy - surface.elevation(cx, cy) * .033, exaggeration: 2 }
    local = true
    choose(target)
    if (!wideMap()) stage.scrollIntoView({ block: 'center' })
  }
  const observer = enhanced && new ResizeObserver(resize)
  if (enhanced) {
    observer.observe(stage)
    mapHead.append(player.full)
    mapHead.prepend(el('h2', 'map-title', map.name))
  }
  const minimum = () => player?.dialog.open || guideState ? 1.24 : surface ? .96 : .91
  function zoomStart(from = displayed) {
    if (gesture || destroyed) return
    player.stopTour()
    cancelAnimationFrame(animation)
    cancelAnimationFrame(pending)
    pending = 0
    drag = null
    moved = true
    gesture = from
    midpoint = undefined
    stage.dataset.moving = 'true'
  }
  function zoomMove(start, end, factor) {
    if (!gesture || !Number.isFinite(factor)) return
    midpoint = end
    zoomTarget = zoomAt(gesture, start, end, factor, minimum(), surface)
    if (!zoomFrame) zoomFrame = requestAnimationFrame(() => {
      zoomFrame = 0
      if (!gesture || !zoomTarget) return
      const { zoom, cx, cy, exaggeration } = zoomTarget
      preview(camera(gesture.yaw, gesture.tilt, zoom, cx, cy, exaggeration), true, 0)
    })
  }
  function interruptZoom() {
    cancelZoom()
    cancelAnimationFrame(zoomFrame)
    zoomFrame = 0
    gesture = midpoint = zoomTarget = undefined
    delete stage.dataset.moving
  }
  function settle(smooth = false) {
    if (!gesture) return
    cancelAnimationFrame(zoomFrame)
    zoomFrame = 0
    yaw = gesture.yaw
    slider.value = tilt = gesture.tilt
    gesture = undefined
    if (zoomTarget && midpoint) {
      manual = zoomTarget
      zoomTarget = undefined
      tapped = undefined
      if (manual.zoom <= minimum() + .01) manual = undefined
      tourCenter = undefined
      local = false
      // Leave the camera exactly where the fingers put it. Use the nearest
      // visible break for details only when close enough to see the coast.
      if (manual && manual.zoom >= 3) {
        const view = camera(yaw, tilt, manual.zoom, manual.cx, manual.cy, manual.exaggeration)
        const candidates = observations ? map.stations.map(s => allSpots.find(p => p.name === s.spot)) : allSpots
        const visible = candidates.filter(p => inFrame(view.project(p.xy)))
        const target = nearestSpot(view, visible, ...midpoint)
        if (target) {
          const [x, y] = view.project(target.xy)
          if (Math.hypot(x - midpoint[0], y - midpoint[1]) > 130) return render(smooth)
          local = true
          if (target !== spot) return choose(target)
        }
      }
    }
    render(smooth)
  }
  function magnify(factor) {
    if (gesture) return
    // Accumulate quick taps at the requested scale. The next transition
    // still starts on the last drawn frame, so repeated taps stay smooth.
    zoomStart(destination)
    const center = [280, 233]
    zoomMove(center, center, factor)
    settle(true)
  }
  mapHead.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey || !['-', '+', '='].includes(event.key)) return
    event.preventDefault()
    magnify(event.key === '-' ? .625 : 1.6)
  }
  const cancelZoom = enhanced && mapZoom(stage, scene, zoomStart, zoomMove, settle)
  function inFrame([x, y]) {
    return x > frame.x + 4 && y > frame.y + 4 && x < frame.x + frame.width - 4 && y < frame.y + frame.height - 4
  }
  function flyTo(target) {
    priorView ??= { local, yaw, tilt, tapped, spot, manual }
    manual = undefined
    local = Boolean(target)
    tapped = undefined
    const coast = target && shoreView(target, map.areas.find(a => a.spots.includes(target)).shore, surface)
    yaw = coast?.yaw || 0
    tilt = target ? 51 : panoramic() ? 54 : 38
    tourCenter = coast?.center
    if (target) choose(target)
    else render()
  }
  function leaveTour() {
    if (destroyed || !priorView) return
    const before = priorView
    priorView = tourCenter = undefined
    local = before.local
    manual = before.manual
    yaw = before.yaw
    slider.value = tilt = before.tilt
    tapped = before.tapped
    displayed = null
    choose(before.spot)
  }
  // The schedule and guide share one terrain buffer and animation loop.
  // Keep the reader's previous guide position separate from the day view.
  function schedule(open) {
    if (!enhanced || open === Boolean(guideState)) return
    chart.classList.toggle('schedule-map', open)
    displayed = undefined
    if (open) {
      guideState = { mode, observations, local, yaw, tilt, tapped, manual, spot }
      observations = local = false
      manual = tapped = undefined
      yaw = 0
      slider.value = tilt = 43
      changeMode(0)
    } else {
      const before = guideState
      guideState = undefined
      ;({ observations, local, yaw, tilt, tapped, manual } = before)
      slider.value = tilt
      changeMode(before.mode)
      if (spot !== before.spot) choose(before.spot)
    }
  }
  if (enhanced) {
    chart.append(tabs, panel)
    stage.append(compass, scale)
    panel.append(layers, zoom, mapHead, player.mount, summary, orbit, key, credit, player.dialog)
    if (notes) panel.append(notes.tools, notes.dialog)
    if (home) orbit.after(home.toggle)
  } else chart.append(stage)

  function requestDraw() {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; render(false) })
  }
  scene.onpointerdown = e => {
    if (!enhanced || gesture || !e.isPrimary || e.button !== 0 || e.target.closest('.map-label,.leader')) return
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
    player.stopTour()
    yaw = drag.yaw + dx * 220 / drag.width
    requestDraw()
  }
  scene.onlostpointercapture = e => {
    if (e.pointerId !== drag?.id) return
    drag = null
    if (moved) requestDraw()
  }
  scene.onclick = e => {
    if (!enhanced || moved || player.reveal() || !targets.length) return
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(scene.getScreenCTM().inverse())
    if (player.inspect(displayed, x, y, surface, coast.lastChild)) return
    const target = nearestSpot(displayed, targets, x, y)
    if (mode === 0 && !local && !manual) {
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
    if (destroyed) return
    if (gesture) interruptZoom()
    cancelAnimationFrame(animation)
    delete stage.dataset.moving
    tabs.select(mode)
    if (panel.hidden) {
      player?.update(undefined, area, spot, false, [])
      return
    }
    const surf = mode === 0, reports = surf && observations
    notes?.show(surf && !reports && surface)
    const free = surf && manual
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
    targets = close ? [] : reports || (detail && !free) ? entries.map(e => e.target) : allSpots
    const touring = player?.dialog.open
    destination = free ? camera(angle, orbiting ? tilt : 0, free.zoom, free.cx, free.cy, free.exaggeration)
      : touring ? camera(angle, orbiting ? tilt : 0, detail ? 19 : 1.24, ...(tourCenter || [248, 244]), detail ? 2 : 6)
      : guideState && !detail ? camera(angle, orbiting ? tilt : 0, 1.24, 248, 244)
      : close ? driveCamera(driving.roads, route, focus)
      : detail ? localCamera(entries, angle, orbiting ? tilt : 0, tapped)
      : camera(angle, orbiting ? tilt : 0, orbiting ? .96 : .91, 248, 244)
    stage.classList.toggle('surf', surf)
    stage.classList.toggle('road-map', !surf)
    stage.classList.toggle('overview', !detail && !close && enhanced)
    chart.dataset.view = surf ? 'surf' : 'drive'
    layers.hidden = !surf
    controls.hidden = !surf
    smaller.disabled = destination.zoom <= minimum()
    larger.disabled = destination.zoom >= 24
    if (home) home.toggle.hidden = !surf
    layers.select(+observations)
    zoom.hidden = mode !== 1
    zoom.select(focus)
    compass.hidden = orbit.hidden = !orbiting
    north.setAttribute('visibility', orbiting ? 'hidden' : 'visible')
    backButton.hidden = !detail && !free
    if (route) {
      const wave = reports ? beachWave(report, spot.observer, report?.checked) : modelWave(model, spot)
      const place = reports ? spot.reportAt : spot.pinName
      selection.textContent = !surf ? `${route.miles} mi · ~${route.minutes.join('–')} min to ${route.stop}`
        : !detail ? free ? 'Slide two fingers to pan' : 'Pinch to zoom · Tap a coast'
        : wave ? `${place} · from ${wave.direction} · ${Math.round(wave.seconds)} s` : `${place} · ${area.shore} shore`
    }
    title.classList.toggle('archived', Boolean(surf && !reports && saved))
    canvas.hidden = !surface || close
    base.replaceChildren()
    const times = [...new Set(entries.map(e => e.wave?.when).filter(Boolean))]
    const exaggeration = +destination.exaggeration.toFixed(1)
    if (guideState) credit.textContent = [
      surface && `Terrain ×${exaggeration}`, surface?.seafloor && 'Seafloor: UH HMRG / PacIOOS',
      model && 'Illustrated waves',
    ].filter(Boolean).join(' · ')
    let playerTitle
    keySummary.hidden = !surf
    if (!surf) key.open = true
    else if (key.dataset.mode !== 'surf') key.open = false
    key.dataset.mode = surf ? 'surf' : 'roads'
    if (surf) {
      if (reports || model) {
        const source = reports ? 'NWS · Observed surf' : `PacIOOS · ${saved ? 'Saved example' : 'Forecast'}`
        const when = !reports ? stamp(model.at) : times.length === 1 ? times[0] : times.length ? 'Times in HST' : 'No recent reports'
        title.replaceChildren(source, ' ', el('span', '', when))
        playerTitle = `${source} · ${when}`
      } else title.textContent = report === undefined ? 'Loading hourly wave model…' : 'Hourly wave model unavailable'
      keySummary.textContent = reports ? 'Map key · Reported wave faces' :
        model ? 'Map key · Significant height, illustrated waves' : 'Map key & sources'
      const legend = reports
        ? 'Fill shows the upper reported wave face. Reports are unverified snapshots up to 24 h old.'
        : 'Fill shows the modeled average height of the highest third of waves. Breaking surf can differ.'
      caption.textContent = `${legend} Arrows show travel. Pins are approximate. Symbols enlarged, fill capped at 12 ft. ` +
        (entries.some(e => !e.wave) ? 'Dash = no data. ' : '') +
        (!reports && model ? 'Overview motion blends coastal samples. Spacing, sets and breaking foam are illustrative. ' : '') +
        (!reports && model?.seaV1 ? 'Height and Period show the same model hour. Tap water to sample the nearest grid cell. Tap the active layer to return. ' : '') +
        'Weather illustrates recent station reports and district forecasts. Cloud shapes, heights and shower locations are artistic estimates. ' +
        'Pinch to zoom. Slide two fingers to pan. ' + (surface ? `Drag to rotate. Tap N for north-up. Terrain height ×${exaggeration}.` : 'Flat map.')
    } else if (route) {
      title.textContent = `${driving.start} → ${spot.pinName}`
      caption.textContent = (close ? '' : 'Tap the map to see the arrival area. ') +
        `Orange shows the drive to ${route.stop}. Gold marks the beach. Roads and pins are approximate.`
    }
    if (surf && surface?.seafloor) caption.append(' Shaded seafloor: ',
      Object.assign(el('a', '', 'UH HMRG · PacIOOS'), {
        href: 'https://www.pacioos.hawaii.edu/metadata/hmrg_bathy_50m_mhi.html', target: '_blank', rel: 'noreferrer',
      }), ' · 50 m grid, exaggerated for visibility. For orientation only.')
    player?.update(surf && !reports ? model : undefined, area, spot, detail, entries, surf ? surface : undefined,
      playerTitle, destination, surf && !reports, report)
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
    const selected = (guideState || touring) && !detail ? undefined :
      reports ? entries.find(p => p.active)?.target : spot
    if (!selected && surf && !reports) {
      for (const p of pins) p.leader.classList.remove('active')
    }
    pin.setAttribute('visibility', selected ? 'visible' : 'hidden')

    function paint(view, moving, opacity = 1) {
      displayed = view
      const { project, yaw, zoom, pitch, cx, cy } = view
      const bounds = wideMap() ? landscapeFrame(stage.clientWidth, stage.clientHeight, pitch) : mapFrame
      if (bounds.width !== frame.width || bounds.height !== frame.height || bounds.y !== frame.y) {
        const box = [bounds.x, bounds.y, bounds.width, bounds.height].join(' ')
        for (const layer of [scene, back]) layer.setAttribute('viewBox', box)
        previous = undefined
      }
      frame = view.frame = bounds
      scale.hidden = !surf || !gesture
      if (!scale.hidden) scale.textContent = `${(zoom / minimum()).toFixed(1)}×`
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
        compass.classList.toggle('shifted', Boolean(free && !touring && !guideState && Math.hypot(x - 50, y - 121) < 52))
      } else {
        compass.classList.remove('shifted')
      }
      const points = entries.map(e => project(e.target.xy))
      const shown = points.map(p => !free || inFrame(p))
      const visible = points.filter((_, i) => shown[i])
      const active = points[entries.findIndex(e => e.active)]
      const places = touring || guideState ? [] :
        detail || free ? localLabels(visible, visible.indexOf(active)) : reports ? towerSlots : slots
      const count = places.length
      const shift = detail || free ? 0 : Math.round(yaw * count / 360)
      const avoid = compass.classList.contains('shifted') ? [...points, [149, 121]] : points
      const slotsUsed = places.slice(0, visible.length).filter(Boolean)
      const homeLabel = touring ? undefined : home?.draw(view, surface, avoid, slotsUsed)
      player?.show(view, moving, visible, slotsUsed, homeLabel)
      leaders.setAttribute('opacity', opacity)
      labels.setAttribute('opacity', opacity)
      let visibleIndex = 0
      if (!close) points.forEach((p, i) => {
        pins[i].leader.setAttribute('visibility', shown[i] ? 'visible' : 'hidden')
        if (!shown[i]) return pins[i].label.setAttribute('visibility', 'hidden')
        const index = free ? visibleIndex++ : !detail && !reports && i < 2 ? 1 - i : i
        const slot = count && places[((index + shift) % count + count) % count]
        pins[i].label.setAttribute('visibility', slot ? 'visible' : 'hidden')
        pins[i].place(p, slot || [], yaw)
      })
      notes?.place(!moving && surf && !reports ? view : null, surface, wideMap())
    }

    preview = paint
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
      const t = Math.max(0, (now - start) / (touring && zooming ? 1450 : zooming ? 380 : 240))
      if (t >= 1) {
        delete stage.dataset.moving
        paint(destination, false)
        return
      }
      const eased = t * t * (3 - 2 * t)
      paint((touring ? flightPath : between)(from, destination, eased), true, zooming ? Math.max(0, (t - .65) / .35) : 1)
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
      if (destroyed) return result.seafloor?.image.close()
      surface = result
      render(false)
    }).catch(() => {
      tabs.firstChild.textContent = 'Surf map'
      render()
    })
  }
  function destroy() {
    destroyed = true
    notes?.dialog.close()
    if (observer) observer.disconnect()
    if (enhanced) interruptZoom()
    cancelAnimationFrame(pending)
    cancelAnimationFrame(animation)
    player?.destroy()
    surface?.seafloor?.image.close()
  }
  function closeTour() {
    notes?.dialog.close()
    if (gesture) render(false)
    player?.close()
  }
  return { chart, select, pick, showNearby: () => changeMode(2), schedule, destroy, closeTour,
    hold: value => player?.hold(value),
    selectedArea: () => local ? area.name : undefined }
}
