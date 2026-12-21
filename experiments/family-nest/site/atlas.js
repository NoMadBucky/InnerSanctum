import { terrain } from './terrain.js?v=1'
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

// Geographic coordinates and odometer distance are intentionally separate.
// The radar retains the pin's bearing but uses road miles for its radius.
export function radarPoint(start, spot, miles, range) {
  const angle = Math.atan2(spot[1] - start[1], spot[0] - start[0])
  return [280 + 192 * miles / range * Math.cos(angle), 233 + 192 * miles / range * Math.sin(angle)]
}

function radarRings(range) {
  const rings = svg('g', { class: 'range-rings', transform: move(280, 233) })
  for (let i = 0; i < 12; i++) {
    rings.append(svg('path', { d: 'M0 0V-195', transform: `rotate(${i * 30})` }))
  }
  for (const miles of range === 10 ? [2, 4, 6, 8, 10] : [10, 20, 30, 40, 50, 60]) {
    const r = 192 * miles / range
    rings.append(svg('circle', { r }), svg('text', { y: -r + 6 }, miles))
  }
  rings.append(svg('circle', { r: 7, class: 'origin' }))
  return rings
}

// Projection shared by the terrain renderer, route overlays and beach pins.
function camera(yaw, tilt, zoom, cx, cy, exaggeration = 6) {
  const cos = Math.cos(yaw * radians), sin = Math.sin(yaw * radians)
  const pitch = Math.cos(tilt * radians)
  // 141 ground metres per map unit.
  const lift = zoom * Math.sin(tilt * radians) * exaggeration * 6.4 / 141
  function project([x, y], z = 0) {
    const u = x - cx, v = y - cy
    return [280 + zoom * (cos * u - sin * v), 233 + zoom * pitch * (sin * u + cos * v) - z * lift]
  }
  return { cx, cy, zoom, sin, cos, pitch, lift, project }
}

// Fit the whole group even after rotation. Enlarging the coast never
// interpolates new conditions or changes which cell represents a beach.
function localCamera(entries, angle, tilt) {
  const xs = entries.map(e => e.target.xy[0]), ys = entries.map(e => e.target.xy[1])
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
  const leader = svg('g', { class: 'leader' })
  const label = svg('g', { class: 'map-label' })
  let target
  if (choose) {
    label.setAttribute('role', 'button')
    label.setAttribute('tabindex', '0')
    leader.onclick = label.onclick = () => choose(target)
    label.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        choose(target)
      }
    }
  }
  function draw(spot, name, pos, [x, y], active, wave, line, angle, extra) {
    target = spot
    const h = extra ? 78 : line ? 64 : 44
    leader.classList.toggle('active', active)
    leader.replaceChildren(svg('line', { x1: pos[0], y1: pos[1], x2: x, y2: y }),
      svg('circle', { cx: pos[0], cy: pos[1], r: 5 }))
    label.setAttribute('transform', move(x, y))
    label.setAttribute('aria-label', name)
    if (choose) {
      label.setAttribute('aria-pressed', active)
      label.setAttribute('aria-description', wave
        ? `${line} from ${wave.direction}, ${wave.seconds.toFixed(1)} seconds. ${wave.when || extra || ''}` : `${line} ${extra || ''}`)
    }
    label.replaceChildren(svg('rect', { x: -59, y: -35, width: 118, height: 70, fill: 'transparent' }),
      svg('rect', { x: -58, y: -h / 2, width: 116, height: h, rx: line ? 15 : 21, class: 'label-bg' }))
    if (wave) {
      // Symbolic fill height, with a fixed scale across the island. Never
      // assign a condition or "safe" colour based on wave size.
      const top = 26 - Math.min(12, wave.height) * 3.6
      const group = svg('g', { transform: extra ? 'translate(0 -5)' : '' })
      group.append(svg('path', { class: 'wave-fill',
        d: `M-55 ${top}q14 -7 28 0t28 0t28 0t26 0V18Q55 29 43 29H-43Q-55 29 -55 18Z` }),
      svg('path', { class: 'wave-arrow', transform: `${move(-36, extra ? 7 : 13)} rotate(${angle + wave.fromDegrees})`,
        d: 'M0 -10V10M-7 3L0 10L7 3' }))
      label.append(group)
    }
    label.append(svg('text', { y: extra ? -16 : line ? -7 : 7, class: 'pin-name' }, name))
    if (line) label.append(svg('text', { y: extra ? 8 : 21, x: wave ? 10 : 0,
      class: wave && line.length > 6 ? 'pin-stat wide' : 'pin-stat' }, line))
    if (extra) label.append(svg('text', { y: 29, class: 'pin-extra' }, extra))
  }
  return { label, leader, draw }
}

export function island(map, choose, loadTerrain, onNearby) {
  const { driving } = map
  const enhanced = Boolean(choose && driving)
  const chart = el('div', 'atlas')
  const canvas = el('canvas', 'relief')
  const base = svg('g', {})
  const leaders = svg('g', {}), labels = svg('g', {})
  const pin = svg('circle', { class: 'pin', r: 9 })
  const scene = svg('svg', { viewBox: '0 0 560 465', class: 'island', role: choose ? 'group' : 'img',
    'aria-label': `${map.name} · coastal areas` }, base, leaders, labels)
  const back = svg('svg', { viewBox: '0 0 560 465', class: 'sea', 'aria-hidden': 'true' })
  const stage = el('div', 'map-stage', back, canvas, scene)
  if (choose) scene.append(pin)
  const pins = map.areas.map(() => marker(choose && pick))
  const allSpots = map.areas.flatMap(a => a.spots)
  const title = el('div', 'map-key')
  const caption = el('p', 'caption map-caption')
  let area, spot, report, model, saved, surface, previous
  let mode = enhanced ? 0 : 1, observations = false, focus = 0, near = false, local = false
  let yaw = 0, tilt = 46, drag, pending = 0
  const views = ['3D surf', 'Roads', 'Drive radar']
  if (onNearby) views.push('Nearby')
  const tabs = options(views, 'Guide view', changeMode)
  const panel = el('div', 'map-panel')
  function changeMode(n) {
    mode = n
    panel.hidden = mode === 3
    onNearby?.(panel.hidden)
    render()
  }
  const layers = options(['Wave model', 'Beach reports'], 'Wave data source', n => {
    observations = n === 1
    if (observations && !spot.observer) setLocal(false)
    render()
  })
  const zoom = options(['Island', 'Whole drive', 'Arrival'], 'Road map detail', n => { focus = n; render() })
  const range = options(['Island-wide', 'Within 10 mi'], 'Driving distance range', n => {
    near = n === 1
    render()
  })
  const slider = el('input', '')
  slider.type = 'range'
  slider.min = 0
  slider.max = 68
  slider.value = tilt
  slider.oninput = () => { tilt = +slider.value; requestDraw() }
  function setLocal(value) {
    local = value
    yaw = 0
    slider.value = tilt = value ? 28 : 46
  }
  function pick(target, fromComparison = false) {
    if (fromComparison && mode === 0) observations = false
    if (near && driving.routes[target.drive].miles > 10) near = false
    if (mode === 0 && !local) setLocal(true)
    choose(target)
  }
  const backButton = button(`← All ${map.name}`, () => { setLocal(false); render() })
  const selection = el('strong', '')
  const summary = el('div', 'map-selection', backButton, selection)
  const orbit = el('div', 'orbit',
    button('↶', () => { yaw -= 30; render() }, 'Rotate left'),
    button('↷', () => { yaw += 30; render() }, 'Rotate right'),
    el('label', '', 'Tilt', slider), button('Reset', () => { setLocal(local); render() }))
  if (enhanced) {
    chart.append(tabs, panel)
    panel.append(layers, zoom, range, title, stage, summary, orbit, caption)
  } else chart.append(stage)

  function requestDraw() {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; render() })
  }
  scene.onpointerdown = e => {
    if (mode !== 0 || !surface || e.target.closest('.map-label,.leader') || e.button !== 0) return
    drag = { x: e.clientX, yaw, id: e.pointerId }
    scene.setPointerCapture(e.pointerId)
  }
  scene.onpointermove = e => {
    if (e.pointerId !== drag?.id) return
    yaw = drag.yaw + (e.clientX - drag.x) * 220 / scene.clientWidth
    requestDraw()
  }
  scene.onlostpointercapture = () => { drag = null; requestDraw() }

  function render() {
    tabs.select(mode)
    if (panel.hidden) return
    const surf = mode === 0, radar = mode === 2, reports = surf && observations
    const detail = surf && local
    const close = mode === 1 && focus > 0
    const orbiting = surf && surface
    const angle = orbiting ? yaw : 0
    const route = spot && driving?.routes[spot.drive]
    const radius = near ? 10 : 65
    const outside = radar && route.miles > radius
    const targets = detail ? area.spots : map.areas.map(a => a === area ? spot : a.spots[0])
    let entries = reports ? map.stations.map(s => ({
      target: allSpots.find(p => p.name === s.spot), name: s.name,
      wave: beachWave(report, s.observer, report?.checked), active: s.observer === spot.observer,
    })) : targets.map((target, i) => ({
      target, name: surf || radar ? target.pinName : map.areas[i].name, active: target === spot,
      wave: surf && modelWave(model, target),
    }))
    if (detail && reports) {
      entries = entries.filter(e => e.active || Math.hypot(e.target.xy[0] - spot.xy[0], e.target.xy[1] - spot.xy[1]) < 70)
    }
    const view = close ? driveCamera(driving.roads, route, focus)
      : detail ? localCamera(entries, angle, orbiting ? tilt : 0)
      : camera(angle, orbiting ? tilt : 0, orbiting ? .96 : .91, 248, 244)
    const project = view.project
    stage.className = `map-stage ${radar ? 'radar' : surf ? 'surf' : 'road-map'}`
    chart.dataset.view = surf ? 'surf' : 'drive'
    layers.hidden = !surf
    layers.select(+observations)
    zoom.hidden = mode !== 1
    zoom.select(focus)
    range.hidden = !radar
    range.select(+near)
    orbit.hidden = !orbiting
    summary.hidden = surf && !detail
    backButton.hidden = !detail
    if (route) {
      const wave = reports ? beachWave(report, spot.observer, report?.checked) : modelWave(model, spot)
      const place = reports ? spot.reportAt : spot.pinName
      selection.textContent = surf ? (wave ? `${place} · from ${wave.direction} at ${Math.round(wave.seconds)} s` : `${place} · ${area.shore} shore`)
        : outside ? `${spot.pinName} is outside this view · ${route.miles} mi to ${route.stop}`
        : `${route.miles} mi · ~${route.minutes.join('–')} min to ${route.stop}`
    }
    title.classList.toggle('archived', Boolean(surf && !reports && saved))
    canvas.hidden = !surface || radar || close
    back.replaceChildren()
    base.replaceChildren()
    let mixedTimes = false
    if (radar) {
      base.append(radarRings(radius))
      title.textContent = `Miles & estimated minutes from ${driving.start}`
      caption.textContent = 'Rings show road miles from the blue dot. Angles point toward beaches. Driving stops can be short of the beach. No live traffic.'
    } else {
      const outline = `translate(280 233) scale(${view.zoom} ${view.zoom * view.pitch}) rotate(${angle}) translate(${-view.cx} ${-view.cy})`
      back.append(svg('path', { class: 'shallows', d: map.outline, transform: outline }),
        svg('path', { class: 'land', d: map.outline, transform: outline }))
      if (!canvas.hidden) {
        const key = [angle, view.pitch, view.zoom, view.cx, view.cy, Boolean(drag)].join()
        if (key !== previous) surface.paint(view, Boolean(drag))
        previous = key
      }
      if (driving && !surf) base.append(roadOverlay(driving, route, view, surface, close))
      if (surf) {
        const times = [...new Set(entries.map(e => e.wave?.when).filter(Boolean))]
        mixedTimes = times.length > 1
        title.textContent = reports
          ? `NWS · Observed surf · ${times.length === 1 ? times[0] : times.length ? 'Local times shown in HST' : 'No recent reports available'}`
          : model ? `${saved ? 'Saved example · ' : ''}PacIOOS forecast for ${stamp(model.at)}` : 'Hourly wave model unavailable'
        const key = reports
          ? 'Fill shows the upper reported wave face. Reports are unverified snapshots up to 24 h old.'
          : 'Fill shows modeled significant wave height, not breaking surf.'
        caption.textContent = `${detail ? '' : 'Tap a label to zoom. '}${key} Arrows show wave travel. ` +
          `Symbols enlarged, fill capped at 12 ft. ${entries.some(e => !e.wave) ? 'Dash = no data. ' : ''}` +
          (surface ? `Terrain height ×${detail ? 2 : 6}. Drag to rotate.` : 'Flat map.')
      } else if (route) {
        title.textContent = `${driving.start} → ${spot.pinName}`
        caption.textContent = `Orange shows the drive to ${route.stop}. Gold marks the beach. Roads and pins are approximate.`
      }
    }
    base.append(svg('g', { class: 'compass', transform: `translate(30 122) rotate(${angle})` },
      svg('path', { d: 'M0 -12L9 13 0 8 -9 13Z' }), svg('text', { y: -17 }, 'N')))
    const places = detail ? localLabels(entries.map(e => project(e.target.xy))) : reports ? towerSlots : slots
    const count = places.length
    const shift = detail ? 0 : Math.round(angle * count / 360)
    const position = s => radar ? radarPoint(driving.xy, s.xy, driving.routes[s.drive].miles, radius) : project(s.xy)
    if (radar) {
      for (const s of allSpots) {
        if (driving.routes[s.drive].miles > radius) continue
        const [cx, cy] = position(s)
        base.append(svg('circle', { cx, cy, r: 4, class: 'range-spot' }))
      }
    }
    pins.forEach(({ draw, leader, label }, i) => {
      const item = entries[i]
      if (close || !item || (radar && driving.routes[item.target.drive].miles > radius)) {
        leader.remove()
        label.remove()
        return
      }
      if (label.parentNode !== labels) {
        leaders.append(leader)
        labels.append(label)
      }
      const { target, name, wave, active } = item
      const index = !detail && !reports && i < 2 ? 1 - i : i
      let slot = places[((index + shift) % count + count) % count]
      const value = surf ? wave?.value || '—' : radar ? `${driving.routes[target.drive].miles} mi` : ''
      let extra
      if (radar) {
        extra = `${driving.routes[target.drive].minutes.join('–')} min`
        if (near) slot = [[139, 342], [65, 178], [393, 116], [494, 284]][i] || slot
      } else if (mixedTimes && wave) {
        const at = new Date(wave.at)
        extra = at.toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
          hourCycle: 'h23', timeZone: 'Pacific/Honolulu' })
      } else if (surf && driving.routes[target.drive].checkClosure) {
        extra = 'Check closure'
      }
      draw(target, name, position(target), slot, active, wave, value, angle, extra)
    })
    if (spot) {
      const selected = reports ? entries.find(p => p.active)?.target : spot
      if (selected) {
        const [x, y] = position(selected)
        pin.setAttribute('cx', x)
        pin.setAttribute('cy', y)
      }
      pin.setAttribute('visibility', selected && !outside ? 'visible' : 'hidden')
    }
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
      render()
    }).catch(() => {
      tabs.firstChild.textContent = 'Surf map'
      render()
    })
  }
  return { chart, select, pick, showNearby: () => changeMode(3) }
}
