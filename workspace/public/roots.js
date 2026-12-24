// A small, deterministic 3D scene. Keep the route into the active level.
// The glass and labels stay facing the camera; a canvas underneath carries
// the filaments, depth cues and directed links. No filenames on the canvas.
const tau = Math.PI * 2
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x))
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t))
const mix = (a, b, t) => a + (b - a) * t
const colors = {
  emerald: ['#66dcc0', '#bcf8cc', '#f8ce8b'],
  amber: ['#eda650', '#ffe8ae', '#adebd5'],
  blue: ['#72bcf2', '#aff9fa', '#ecc597'],
}
// A fixed visual vocabulary across projects. The chosen project accent
// affects ambient lighting only. Never infer strength from file recency.
const ties = {
  contains: ['Contains', '#71e9bf', 1.25, .52, []],
  requires: ['Requires', '#ffc46b', 3.8, 1, []],
  uses: ['Uses', '#76caff', 2.7, .93, [10, 4]],
  used: ['Recorded use', '#76caff', 2.7, .93, [10, 4]],
  references: ['References', '#76caff', 1.7, .78, [4, 4]],
  derived: ['Derived from', '#e6a5ff', 2.8, .97, [11, 4, 2, 4]],
  revision: ['Revision of', '#e6a5ff', 2.8, .97, [11, 4, 2, 4]],
  companion: ['Companion', '#e6a5ff', 1.9, .8, [3, 4]],
  related: ['Related', '#76caff', 1.7, .78, [4, 4]],
  host: ['Shared host', '#c5d0d9', 1.5, .7, [2, 5]],
  checkout: ['Shared checkout', '#c5d0d9', 1.5, .7, [2, 5]],
}
export function connectionStyle(kind, count = 1) {
  if (Object.hasOwn(ties, kind)) {
    const [label, tint, width, alpha, dash] = ties[kind]
    return { label, tint, width, alpha, dash }
  }
  if (kind) return { label: 'Other', tint: '#c5d0d9', width: 1, alpha: .65, dash: [1, 5] }
  const decades = Math.min(4, Math.log10(Math.max(1, count)))
  return { label: 'Contains', tint: '#71e9bf', width: 1.25 + .69 * decades, alpha: .52 + .12 * decades, dash: [] }
}
// Compose the opening view in perspective, then unproject into world space.
// Depth follows containment: project, open branch, subgroup, contents.
// Vary the radius within a layer to avoid a wall of identical thumbnails.
function positions(buttons) {
  if (buttons[0].matches('.map-world')) {
    // An oblique arrangement leaves room for the material between worlds.
    // A file on each side stays on the inside edge of its own project.
    const pair = [[.174, .66, -.29], [.82, buttons.length === 4 ? .32 : .285, .28]]
    if (buttons.length === 3) pair.push([.505, .48, .43])
    if (buttons.length === 4) pair.push([.354, .59, .07], [.652, .377, .42])
    return pair.map(world)
  }
  if (buttons[0].closest('.wide-orbit')) return overview(buttons)
  const branch = buttons.findIndex(node => node.matches('.map-branch'))
  const hub = i => buttons[i].matches('.map-hub')
  const peers = [], hubs = [], direct = [], children = []
  const layout = []
  for (let i = 1; i < buttons.length; i++) {
    if (i === branch) continue
    const parent = Number(buttons[i].dataset.parent || 0)
    if (buttons[i].matches('.map-peer')) peers.push(i)
    else if (hub(i)) hubs.push(i)
    else if (parent && hub(parent)) children.push(i)
    else direct.push(i)
  }
  const nested = branch > 0
  layout[0] = buttons.length === 1 ? [.5, .45, 0] : [nested ? .13 : .187, .47, -.76]
  if (nested) layout[branch] = [.346, .49, -.058]
  peers.forEach((i, n) => { layout[i] = [.158 + .031 * n, n ? .769 : .147, -.26] })
  const fork = (i, count) => (i + .5) / count
  // Keep descendants of each common container next to one another even
  // when the companion list is sorted by date across the whole project.
  children.sort((a, b) => buttons[a].dataset.parent - buttons[b].dataset.parent)
  hubs.forEach((i, n) => {
    const y = .03 + .87 * fork(n, hubs.length)
    layout[i] = [(nested ? .52 : .446) + .033 * Math.sin(n * 4), y, nested ? .29 : -.07]
  })
  const outer = hubs.length ? children : direct
  if (hubs.length) {
    const side = [[.126, .139], [.113, .759], [.321, .806], [.322, .12],
      hubs.length === 2 ? [.402, .47] : [.518, .146],
      [.512, .757], [.49, .322], [.413, .63], [.635, .604], [.638, .226], [.678, .794]]
    direct.forEach((i, n) => {
      const [x, y] = side[n % side.length]
      layout[i] = [nested ? .28 + x * .56 : x, y, .12 + .15 * Math.sin(n * 2)]
    })
  }
  // Stagger tips on curved arcs. When a branch opens, there is space
  // behind the tips for the project, the selected group and its siblings.
  const count = outer.length
  const left = hubs.length ? nested ? .644 : .604 : nested ? .483 : .394
  const bands = count > 8 ? 3 : count > 3 ? 2 : 1
  const lanes = Math.ceil(count / bands)
  outer.forEach((i, n) => {
    const col = n % bands
    const row = Math.floor(n / bands)
    const across = bands === 1 ? .67 : col / (bands - 1)
    const height = col < count % bands ? lanes : Math.floor(count / bands)
    const fraction = fork(row, height)
    const x = left + (.835 - left) * across + (bands === 1 ? .11 : .048) * Math.sin(row * 2.7 + col * 1.9 + .7)
    const y = .035 + .845 * fraction + .05 * Math.cos(n * 3.7 + col * .25)
    const z = (hubs.length || nested ? .68 : .35) + .17 * Math.sin(n * 2.24) + .15 * (across - .5)
    layout[i] = [x, y, z]
  })
  return layout.map(world)
}

function overview(buttons) {
  // Keep projects with a common resource near it, then give the remaining
  // projects the open positions furthest from the established clusters.
  const layout = [[.493, .47, -.52]]
  const groups = [], loose = []
  for (let i = 1; i < buttons.length; i++) {
    if (buttons[i].matches('.map-junction')) groups.push(i)
    else if (!buttons[i].dataset.parent) loose.push(i)
  }
  const sites = [[.27, .28], [.72, .69], [.69, .21], [.25, .717], [.86, .46]]
  for (const [n, i] of groups.entries()) {
    const [x, y] = sites[n]
    layout[i] = [x, y, -.24]
    const children = buttons.flatMap((button, j) => Number(button.dataset.parent) === i ? [j] : [])
    const phase = Math.atan2(y - .5, x - .5)
    children.forEach((j, k) => {
      const a = phase + (k - (children.length - 1) / 2) * Math.min(1.8, tau / children.length)
      layout[j] = [x + .17 * Math.cos(a), y + .174 * Math.sin(a), .39 + .22 * Math.sin(j * 2.7)]
    })
  }
  for (const i of loose) {
    let best = -1
    for (let k = 0; k < 160; k++) {
      const angle = k * 2.4, radius = .44 * Math.sqrt(k / 160)
      const x = .5 + radius * Math.cos(angle), y = .466 + radius * Math.sin(angle) * .89
      const distance = Math.min(...layout.filter(Boolean).map(p => Math.hypot((x - p[0]) * 1.17, y - p[1])))
      if (distance > best) {
        best = distance
        layout[i] = [x, y, .2 * Math.sin(i * 1.8)]
      }
    }
  }
  return layout.map(world)
}
function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}
function world([u, v, z]) {
  const x = u * 2 - 1, y = v * 2 - 1
  // Keep the contents in the same glass volume as the camera turns.
  const radius = Math.hypot(x, y)
  z *= .74
  const factor = Math.min(1 - z / 3, Math.sqrt(.97 - z * z) / (radius || 1))
  return { x: x * factor, y: y * factor, z }
}
function project(point, camera) {
  const { cos, sin, up, down, depth, pivot } = camera
  const dx = point.x - pivot.x, dy = point.y - pivot.y, dz = point.z - pivot.z
  const x = dx * cos + dz * sin
  const away = dz * cos - dx * sin
  const y = dy * up - away * down
  const z = (away * up + dy * down) * depth
  const scale = 1 / Math.max(.45, 1 - z / 3)
  return { x: x * scale, y: y * scale, scale, z }
}

// The rim and reflected light stay fixed to the glass, while its contents
// rotate underneath. Leave the central artwork clear of reflected light.
function glass(node) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = node.classList.contains('map-core') ? 384 : 184
  canvas.className = 'glass-coil'
  canvas.setAttribute('aria-hidden', 'true')
  node.append(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const r = canvas.width / 2
  ctx.translate(r, r)
  ctx.scale(r, r)
  for (const [radius, a, b, stroke, weight] of [
    [.94, 3.45, 5.42, '#d9fffa99', .013], [.9, 3.7, 4.36, '#faffffc0', .028],
    [.92, .22, 1.88, '#ffe5a791', .016], [.84, .82, 1.69, '#ffebb450', .032],
  ]) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, a, b)
    ctx.strokeStyle = stroke
    ctx.lineWidth = weight
    ctx.stroke()
  }
}

// Draw a single enclosing shell. Its bright limb, dim rear surface and
// refracted lower edge are separate from the colors of relationships.
function vessel(ctx, x, y, r, palette) {
  if (r < 1) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r, r)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  const glass = ctx.createRadialGradient(-.1, -.13, 0, 0, 0, 1)
  for (const [at, color] of [[0, '#0310205e'], [.63, '#03141b50'], [.865, palette[0] + '18'],
    [.935, '#0516287c'], [.976, palette[0] + '35'], [.99, '#08102688'], [1, '#b6ecda70']]) glass.addColorStop(at, color)
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, tau)
  ctx.fillStyle = glass
  ctx.fill()
  ctx.clip()
  const rim = ctx.createLinearGradient(-.5, -1, .37, 1)
  for (const [at, color] of [[0, '#eefff6dc'], [.18, palette[0] + '92'], [.52, '#bea0ff3f'],
    [.78, palette[1] + 'a3'], [1, '#ffc976dc']]) rim.addColorStop(at, color)
  ctx.strokeStyle = rim
  ctx.lineWidth = .01
  ctx.stroke()
  ctx.globalCompositeOperation = 'lighter'
  light(ctx, -.4, -.8, .5, '#cdfff5', .12)
  light(ctx, .5, -.62, .55, '#c674fc', .105)
  light(ctx, .08, 1.04, .47, '#ffba63', .26)
  ctx.lineCap = 'round'
  for (const [radius, a, b, weight, alpha] of [
    [.978, 3.46, 5.22, .003, .7], [.96, 3.94, 4.43, .011, .43], [.95, 4.08, 4.22, .017, .57],
    [.982, 5.67, 6.33, .004, .6], [.963, .87, 2.26, .005, .52], [.921, 1.36, 1.95, .008, .24],
  ]) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, a, b)
    ctx.globalAlpha = alpha
    ctx.strokeStyle = rim
    ctx.lineWidth = weight
    ctx.stroke()
  }
  ctx.restore()
}

// Each group has a bounded sample of member points in its own local
// volume. No connections between dots are inferred from proximity.
function members(count, seed) {
  const rnd = random(1873 + seed * 773)
  return Array.from({ length: Math.min(count, 96) }, () => {
    const a = rnd() * tau, z = rnd() * 2 - 1
    const r = Math.sqrt(1 - z * z) * (.59 + .41 * rnd())
    return { x: r * Math.cos(a), y: r * Math.sin(a), z, size: .47 + rnd() * .68 }
  })
}
function cluster(ctx, p, dots, camera, intensity, color) {
  const radius = p.size * (.69 + dots.length / 520)
  light(ctx, p.x, p.y, radius * 1.2, color, intensity * .24)
  const rotation = { ...camera, pivot: { x: 0, y: 0, z: 0 } }
  for (const dot of dots) {
    const v = project(dot, rotation)
    ctx.globalAlpha = clamp((.46 + v.z * .32) * intensity)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(p.x + radius * v.x, p.y + radius * v.y, dot.size * v.scale, 0, tau)
    ctx.fill()
  }
}

// All strands from one parent leave along a shared tangent. Two gentle
// bends separate the branches; each file contributes only to its own group.
function strand(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y
  const bend = Math.min(.34, Math.hypot(dx, dy) * .51)
  const c = { x: a.x + (dx < -.1 ? -bend : bend), y: a.y + dy * .1, z: a.z + .09 }
  const d = { x: b.x - dx * .4, y: b.y, z: b.z - .27 }
  const curve = []
  for (let j = 0; j <= 40; j++) {
    const t = j / 40, r = 1 - t
    const axis = key => a[key] * r ** 3 + 3 * c[key] * r * r * t + 3 * d[key] * r * t * t + b[key] * t ** 3
    curve.push({ x: axis('x'), y: axis('y'), z: axis('z') })
  }
  return curve
}
function stroke(ctx, path, tint, thickness, alpha) {
  ctx.strokeStyle = tint
  ctx.globalAlpha = alpha
  ctx.lineWidth = thickness
  ctx.stroke(path)
}
function light(ctx, x, y, r, color, alpha) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r)
  halo.addColorStop(0, color)
  halo.addColorStop(1, color + '00')
  ctx.fillStyle = halo
  ctx.globalAlpha = alpha
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function trace(ctx, points, t, scale, style, intensity) {
  const last = Math.min(points.length - 1, Math.floor(t * (points.length - 1)))
  if (last < 1) return
  const { tint, width, alpha } = style
  intensity *= alpha
  const main = new Path2D()
  for (let k = 0; k <= last; k++) main.lineTo(points[k].x, points[k].y)
  stroke(ctx, main, tint, (5 + width) * scale, .065 * intensity)
  stroke(ctx, main, tint, width * scale, .67 * intensity)
  const half = Math.round((width - 1.25) * 2)
  const dx = points.at(-1).x - points[0].x, dy = points.at(-1).y - points[0].y
  const length = Math.hypot(dx, dy) || 1
  for (let j = -half; j <= half; j++) {
    if (!j) continue
    const line = new Path2D()
    for (let k = 0; k <= last; k++) {
      const p = points[k]
      const offset = j * scale * (1 - Math.cos(k / 40 * tau)) * 1.58 / length
      line.lineTo(p.x - dy * offset, p.y + dx * offset)
    }
    stroke(ctx, line, tint, .67 * scale, .39 * intensity)
  }
}

function available(reserved, x, y, w, h) {
  return !reserved.some(([l, u, r, b]) => x < r && x + w > l && y < b && y + h > u)
}

// For a pair of projects, leave the middle clear for the relationship.
// A name can slide along its thumbnail, but must still cover its centerline.
function placeName(tag, x, y, gap, w, h, reserved, width, height) {
  const center = x - w / 2
  const starts = [clamp(center, 3, width - w - 3)]
  for (const [left, , right] of reserved) starts.push(left - w - 3, right + 3)
  starts.sort((a, b) => Math.abs(a - center) - Math.abs(b - center))
  for (const above of [y < height / 2, y >= height / 2]) {
    const top = above ? y - gap - h : y + gap
    if (top < 0 || top + h > height) continue
    for (const left of starts) {
      if (left < 3 || left + w > width - 3 || left + 8 > x || left + w - 8 < x) continue
      if (!available(reserved, left, top, w, h)) continue
      tag.classList.toggle('above', above)
      tag.style.left = `calc(50% + ${left - center}px)`
      reserved.push([left, top, left + w, top + h])
      return true
    }
  }
  return false
}

// Try both sides of the band before omitting a label. Full sentences
// always remain available through Key and the panel beside the graph.
function placeVerb(edge, points, nx, ny, span, reserved, width, height) {
  const { verb, w, h } = edge
  if (span < 16) return
  for (const distance of [Math.min(60, span * .48 + 18), -42, 71, -70]) {
    for (const point of [points[32], points[21], points[43]]) {
      const x = clamp(point.x + nx * distance - w / 2, 2, width - w - 2)
      const y = point.y + ny * distance - h / 2
      if (y < 1 || y + h > height || !available(reserved, x, y, w, h)) continue
      verb.style.transform = `translate(${x}px,${y}px)`
      verb.style.visibility = 'visible'
      reserved.push([x, y, x + w, y + h])
      return
    }
  }
}

// A band opens into a fan at the glass and narrows as it crosses the gap.
// Its folds share one spine and one target. The direction is readable at rest.
function evidence(ctx, edge, a, b, intensity, cloth, phase, reserved) {
  const { tint, width, alpha, dash } = edge.style
  const dx = b.x - a.x, dy = b.y - a.y
  const length = Math.hypot(dx, dy) || 1
  const nx = -dy / length, ny = dx / length
  const pull = cloth && !['checkout', 'host'].includes(edge.kind)
  const span = Math.max(0, length - (a.size + b.size) / 2)
  const fold = Math.min(span * .39, 82)
  const points = []
  const path = new Path2D()
  for (let i = 0; i <= 64; i++) {
    const t = i / 64
    const u = (a.size / 2 + span * t) / length
    const bend = Math.sin(t * Math.PI) * (cloth ? fold * (.63 + .34 * Math.cos(t * Math.PI)) : Math.min(24, length * .07))
    const x = a.x + dx * u + nx * bend, y = a.y + dy * u + ny * bend
    points.push({ x, y })
    path.lineTo(x, y)
  }
  edge.points = points
  if (pull) {
    const spread = Math.min(1, span / 98) * (width + 2.6) * 6.5
    for (let j = -9; j <= 9; j++) {
      const thread = new Path2D()
      for (let k = 0; k <= 64; k++) {
        const t = k / 64
        const fan = .68 + .32 * Math.cos(Math.PI * t)
        const twist = Math.cos(4.35 * t - .52 + j * .018)
        const offset = spread * (j / 9) * (fan * twist + .29 * Math.sin(Math.PI * t))
        thread.lineTo(points[k].x + nx * offset, points[k].y + ny * offset)
      }
      stroke(ctx, thread, tint, j % 3 ? .82 : 1.35, (.16 + .29 * (1 - Math.abs(j) / 10)) * intensity)
    }
    for (const [p, tip] of [[a, points[0]], [b, points.at(-1)]]) {
      const angle = Math.atan2(tip.y - p.y, tip.x - p.x)
      const arc = Math.min(.52, spread * 2.6 / p.size)
      light(ctx, tip.x, tip.y, spread * 2.8 + 8, tint, .38 * intensity)
      for (let i = 0; i < 4; i++) {
        const rim = new Path2D()
        const w = arc * (1 - i / 6)
        rim.arc(p.x, p.y, p.size / 2 + 2 + i * 2.8, angle - w, angle + w)
        stroke(ctx, rim, tint, i ? .86 : 2.4, (.82 - i * .2) * intensity)
      }
    }
  }
  ctx.setLineDash(dash)
  stroke(ctx, path, '#031923', width + 2.5, .45 * intensity)
  stroke(ctx, path, tint, width, alpha * intensity)
  ctx.setLineDash([])
  if (pull && phase < 1 && edge.directed) {
    const p = points[Math.round(phase * 64)]
    light(ctx, p.x, p.y, 18, tint, .58 * Math.sin(phase * Math.PI))
  }
  if (edge.verb && intensity >= .5) {
    const scale = ctx.getTransform().a
    placeVerb(edge, points, nx, ny, span, reserved, ctx.canvas.width / scale, ctx.canvas.height / scale)
  }
  if (!edge.directed) return
  const tip = points.findLast(p => Math.hypot(p.x - b.x, p.y - b.y) >= b.size / 2 + Math.min(9, span / 4))
  if (!tip) return
  const earlier = points[Math.max(0, points.indexOf(tip) - 5)]
  const angle = Math.atan2(tip.y - earlier.y, tip.x - earlier.x)
  const { x, y } = tip
  const size = Math.min(cloth ? 16 : 12, span * .54)
  ctx.globalAlpha = intensity
  ctx.fillStyle = tint
  ctx.beginPath()
  ctx.moveTo(x, y)
  for (const delta of [-.48, .48]) ctx.lineTo(x - size * Math.cos(angle + delta), y - size * Math.sin(angle + delta))
  ctx.fill()
}

// Keep controls selectable as one passes in front of another. Compute a
// small screen-space offset, never alter the underlying world coordinates.
function separate(nodes, width, height, fit, shell, pinned) {
  for (let n = 0; n < 20; n++) {
    if (fit) for (const p of nodes) {
      if (shell) {
        const x = p.x - shell.x, y = p.y - shell.y
        const d = Math.hypot(x, y)
        const limit = shell.r - p.size / 2 - 7
        if (d > limit && d) {
          p.x = shell.x + x * limit / d
          p.y = shell.y + y * limit / d
        }
      }
      p.x = clamp(p.x, p.size / 2 + 6, width - p.size / 2 - 6)
      p.y = clamp(p.y, p.size / 2 + 4, height - p.size / 2 - 28)
    }
    for (let i = 1; i < nodes.length; i++) {
      const b = nodes[i]
      for (let j = 0; j < i; j++) {
        const a = nodes[j], dx = b.x - a.x || .01, dy = b.y - a.y
        const dist = Math.hypot(dx, dy)
        const gap = (a.size + b.size) / 2 + 8 + Math.abs(dy) / dist * 19
        if (dist > gap) continue
        const share = (gap - dist) / dist / (j === pinned || i === pinned ? 1 : 2)
        if (j !== pinned) { a.x -= dx * share; a.y -= dy * share }
        if (i !== pinned) { b.x += dx * share; b.y += dy * share }
      }
    }
  }
  if (fit) for (const p of nodes) {
    p.x = clamp(p.x, p.size / 2 + 6, width - p.size / 2 - 6)
    p.y = clamp(p.y, p.size / 2 + 4, height - p.size / 2 - 28)
  }
}

export function rootScene(plane) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  const rnd = random(2703)
  const dust = Array.from({ length: 290 }, () => ({
    x: rnd() * 2.7 - 1.35, y: rnd() * 2.7 - 1.35, z: rnd() * 1.5 - .92, r: .24 + rnd() ** 4 * 1.35,
  }))
  let nodes = [], links = [], accent, from, focus, opening, selectedEdge, between, overview
  function build(edges, origin, schedule) {
    const buttons = Array.from(plane.querySelectorAll('.map-node'))
    if (!buttons.length) return
    plane.prepend(canvas)
    between = plane.classList.contains('between')
    overview = plane.classList.contains('wide-orbit')
    const layout = positions(buttons)
    opening = Math.max(0, buttons.findIndex(node => node.matches('.map-branch')))
    accent = colors[plane.dataset.accent] || colors.emerald
    links = edges
    selectedEdge = focus = undefined
    from = origin
    nodes = buttons.map((control, i) => {
      const parent = Number(control.dataset.parent || 0)
      const point = layout[i]
      if (control.matches('.map-glass')) glass(control)
      const tag = control.querySelector('.map-tag')
      const hover = () => { focus = i; schedule() }
      const leave = () => { if (focus === i) { focus = undefined; schedule() } }
      control.addEventListener('mouseenter', hover)
      control.addEventListener('focus', hover)
      control.addEventListener('mouseleave', leave)
      control.addEventListener('blur', leave)
      return { control, point, parent, tag, width: Math.min(210, tag.firstChild.textContent.length * 7.3 + 20),
        glass: control.matches('.map-glass'),
        dots: control.dataset.count && members(Number(control.dataset.count), i),
        peer: control.matches('.map-peer'), hub: control.matches('.map-hub'),
        branch: links.find(edge => edge.member && edge.b === i),
        curve: i ? strand(layout[parent], point) : null }
    })
  }
  function neighborhood(index) {
    const path = new Set([index])
    if (!overview && !between) {
      for (let i = index; i > 0; i = nodes[i].parent) path.add(nodes[i].parent)
      for (const [i, node] of nodes.entries()) if (node.parent === index) path.add(i)
    }
    for (const { a, b, member } of links) {
      if (member) continue
      if (a === index) path.add(b)
      if (b === index) path.add(a)
    }
    if (overview || between) {
      for (const { a, b } of links) if (path.has(b) && nodes[b].hub) path.add(a)
    }
    return path
  }
  function pick(x, y) {
    let best = 10, hit
    for (const edge of links) {
      const points = edge.points
      if (!points) continue
      for (let k = 1; k < points.length; k++) {
        const a = points[k - 1], b = points[k]
        const dx = b.x - a.x, dy = b.y - a.y
        const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))
        const distance = Math.hypot(x - a.x - t * dx, y - a.y - t * dy)
        if (distance < best) { best = distance; hit = edge }
      }
    }
    return hit
  }
  function target(control) {
    const index = nodes.findIndex(node => node.control === control)
    if (index !== -1) return { index, ...nodes[index].point }
  }
  function draw(width, height, pose, t) {
    if (!nodes.length || !width || !height) return
    // Measure the two project names, subject labels and verbs together,
    // before changing any styles. Their type and maximum width vary by device.
    if (between) {
      for (const node of nodes) {
        node.width = node.tag.offsetWidth + 4
        node.height = node.tag.offsetHeight + 3
      }
      for (const edge of links) if (edge.verb) {
        edge.w = edge.verb.offsetWidth
        edge.h = edge.verb.offsetHeight
      }
    }
    const dpr = Math.min(2, devicePixelRatio || 1)
    const min = Math.min(width, height)
    const compact = min < 390
    const scale = clamp(min / 510, .65, 1.32) * Math.sqrt(pose.zoom)
    const { yaw, pitch, tilt, zoom } = pose
    const radius = min * .491 * zoom
    const pivot = pose.pivot ?? { x: 0, y: 0, z: 0 }
    const camera = { cos: Math.cos(yaw), sin: Math.sin(yaw), up: Math.cos(pitch), down: Math.sin(pitch), depth: tilt ? 1 : 0, pivot }
    const followed = pivot.index
    const selected = nodes.findLastIndex(node => node.control.hasAttribute('aria-current'))
    const route = focus ?? followed ?? (selected >= 0 ? selected : undefined)
    const path = selectedEdge ? new Set([selectedEdge.a, selectedEdge.b]) : route == null ? null : neighborhood(route)
    const neighbors = followed == null ? null : neighborhood(followed)
    const interior = !overview && !between
    const screen = point => {
      const p = project(point, camera)
      p.x = width / 2 + pose.x + p.x * (interior ? radius : width / 2 * zoom)
      p.y = height / 2 + pose.y + p.y * (interior ? radius : height / 2 * zoom)
      return p
    }
    const shell = interior && { ...screen({ x: 0, y: 0, z: 0 }), r: radius }
    const size = nodes.length > 13 ? .098 : nodes.length > 10 ? .116 : nodes.length > 6 ? .138 : .18
    const places = nodes.map(({ point, peer, hub }, i) => {
      const p = screen(point)
      const fraction = between ? i < 2 ? compact ? .274 : .297 : .145
        : overview ? !i ? .224 : hub ? .092 : nodes.length > 13 ? .122 : .18
        : !i ? opening ? .215 : nodes.length > 11 ? .247 : .302 : opening === i ? .201
        : peer ? .101 : hub ? Math.max(.117, size) : size
      const diameter = clamp(min * fraction, 39, between && i < 2 ? 316 : !i ? 203 : i === opening ? 139 : 102)
      const d = Math.max(i ? 44 : 62, diameter * clamp(p.scale, .71, 1.34) * Math.pow(zoom, .67))
      return { ...p, sx: p.x, sy: p.y, size: d }
    })
    separate(places, width, height, zoom <= 1 && !pose.x && !pose.y, shell, followed ?? 0)
    const core = places[opening]
    if (!between && from && t < .55) {
      const phase = smooth(t / .55)
      core.x = mix(from.x, core.x, phase)
      core.y = mix(from.y, core.y, phase)
      core.size = mix(from.width, core.size, phase)
    }
    if (ctx) {
      if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr)
      if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'
      for (const dot of dust) {
        const p = project(dot, camera)
        p.x = width / 2 + p.x * width / 2
        p.y = height / 2 + p.y * height / 2
        ctx.globalAlpha = clamp(.06 + .09 * (p.z + 1))
        ctx.fillStyle = dot.r > .9 ? accent[2] : accent[1]
        ctx.beginPath()
        ctx.arc(p.x, p.y, dot.r * p.scale, 0, tau)
        ctx.fill()
      }
      if (shell) {
        const f = smooth(t / .72)
        vessel(ctx, mix(core.x, shell.x, f), mix(core.y, shell.y, f), mix(core.size / 2, radius, f), accent)
      }
      for (const p of between ? places.slice(0, 2) : [core]) {
        light(ctx, p.x, p.y, p.size * 1.3, accent[0], .26)
        light(ctx, p.x, p.y, p.size * .74, accent[1], .36)
        if (between) vessel(ctx, p.x, p.y, p.size * .56, accent)
      }
      if (shell) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(shell.x, shell.y, radius - 1, 0, tau)
        ctx.clip()
      }
    }
    const reserved = places.map((p, i) => {
      const h = nodes[i].glass ? p.size : Math.max(44, .82 * p.size)
      return [p.x - p.size / 2, p.y - h / 2, p.x + p.size / 2, p.y + h / 2]
    })
    nodes.forEach(({ control, parent, curve, tag, width: labelWidth, peer, branch, dots }, i) => {
      const p = places[i], a = places[parent]
      const endpoint = selectedEdge?.a === i || selectedEdge?.b === i
      const current = endpoint || control.hasAttribute('aria-current') || focus === i || followed === i
      const distant = neighbors && !neighbors.has(i) && !current
      const phase = between || !i || i === opening || peer ? 1 : smooth((t - (parent === opening ? .095 : .26) - (i % 4) * .033) / .61)
      if (ctx && branch) {
        const points = curve.map((pt, k) => {
          const w = smooth(k / (curve.length - 1))
          const v = screen(pt)
          v.x += mix(a.x - a.sx, p.x - p.sx, w)
          v.y += mix(a.y - a.sy, p.y - p.sy, w)
          return v
        })
        const lit = selectedEdge ? selectedEdge === branch : !path || path.has(i)
        const intensity = distant ? .08 : lit ? 1 : .25
        branch.points = t === 1 && !distant ? points : null
        trace(ctx, points, phase, scale, branch.style, intensity)
        if (phase > .7 && dots) cluster(ctx, p, dots, camera, (phase - .7) * 3.3 * intensity, branch.style.tint)
      }
      const shown = smooth((phase - .55) / .45)
      const x = mix(a.x, p.x, phase), y = mix(a.y, p.y, phase)
      control.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${.12 + .88 * shown})`
      control.style.setProperty('--diameter', `${p.size}px`)
      control.style.opacity = String(distant ? shown * .16 : shown)
      control.style.setProperty('--haze', clamp(-p.z * .45, 0, .48))
      control.classList.toggle('map-pivot', followed === i)
      control.classList.toggle('map-endpoint', endpoint)
      control.style.zIndex = current ? '200' : String(Math.round(50 + p.z * 25))
      const gap = (nodes[i].glass ? p.size : Math.max(44, p.size * .82)) / 2 + (between && i < 2 ? 10 : 3)
      if (between) {
        const shown = !distant && placeName(tag, x, y, gap, labelWidth, nodes[i].height, reserved, width, height)
        tag.style.visibility = shown ? 'visible' : 'hidden'
        return
      }
      const w = Math.min(width * (i ? .26 : compact ? .32 : .44), labelWidth)
      const left = clamp(x - w / 2, 3, width - w - 3)
      tag.style.left = `calc(50% + ${left + w / 2 - x}px)`
      const h = (compact ? 20 : 25) + (zoom > 1.22 ? 16 : 0)
      const fits = top => top >= 0 && top + h <= height && available(reserved, left, top, w, h)
      const below = fits(y + gap)
      const above = !below && fits(y - gap - h)
      tag.classList.toggle('above', i > 0 && above)
      const visible = !distant && (current || below || above || !i || i === opening)
      tag.hidden = !visible
      const top = !i ? y + p.size * .27 : above ? y - gap - h : y + gap
      if (visible) reserved.push([left, top, left + w, top + h])
    })
    if (ctx && shell) ctx.restore()
    if (ctx && (t > .67 || between)) {
      ctx.globalCompositeOperation = 'source-over'
      for (const edge of links) {
        if (edge.member) continue
        const { a, b } = edge
        edge.points = null
        if (edge.verb) edge.verb.style.visibility = 'hidden'
        if (neighbors && !neighbors.has(a) && !neighbors.has(b) && edge !== selectedEdge) continue
        const lit = selectedEdge ? selectedEdge === edge : route == null || route === a || route === b
        const intensity = (lit ? 1 : .27) * (between ? 1 : smooth((t - .67) / .2))
        if (places[a] && places[b]) evidence(ctx, edge, places[a], places[b], intensity, between || edge === selectedEdge, t, reserved)
      }
    }
  }
  function clear() {
    nodes = links = []
    selectedEdge = undefined
    canvas.width = canvas.height = 0
  }
  return { build, draw, clear, target, pick, highlight(edge) { selectedEdge = edge } }
}
