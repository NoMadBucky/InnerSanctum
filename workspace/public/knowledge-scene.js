// 3d-force-graph owns the simulation, WebGL nodes, camera and orbit controls.
// Project the strands onto a transparent layer behind the spheres so a whole
// fan of links can share a bend and still meet its individual endpoints.
const tau = Math.PI * 2
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))

function arrange(view, depth, aspect) {
  const groups = new Map()
  for (const item of view.nodes) {
    const key = view.nodes.length >= 16 ? item.type : ''
    if (!groups.has(key)) groups.set(key, { items: [] })
    groups.get(key).items.push(item)
  }
  const clusters = [...groups.values()].sort((a, b) => b.items.length - a.items.length)
  const ring = clusters.length >= 5 && clusters.length < 10
  const nodes = [], byItem = new Map()
  const radius = 165 * Math.max(1, Math.cbrt(view.nodes.length / 180))
  const stretch = clamp(aspect, .68, 1.9)
  for (const [i, group] of clusters.entries()) {
    const angle = Math.PI + (i - Number(ring)) * tau / (clusters.length - Number(ring)) + (ring ? -.29 : .12)
    const scale = clusters.length === 1 || (ring && !i) ? 0 : clusters.length > 9 ? Math.sqrt((i + 1) / clusters.length) : 1
    const a = clusters.length > 9 ? i * 2.4 : angle
    group.x = Math.cos(a) * scale * radius * stretch
    group.y = Math.sin(a) * scale * radius
    group.z = Math.sin(a * 2 + .4) * radius * .38
    group.order = i
    group.items.sort((a, b) => b.neighbors.size - a.neighbors.size || a.id.localeCompare(b.id))
    for (const [j, item] of group.items.entries()) {
      const t = j * 2.4 + i, spread = 12 * Math.sqrt(j)
      const node = {
        id: nodes.length, item, group,
        x: group.x + Math.cos(t) * spread, y: group.y + Math.sin(t) * spread, z: group.z + Math.sin(j * 4.8) * spread * .64,
        r: 1.4 + Math.min(5, .65 * Math.pow(item.neighbors.size, .68)),
      }
      if (depth && clusters.length === 1 && item === view.nodes[0]) node.fx = node.fy = node.fz = 0
      nodes.push(node)
      byItem.set(item, node)
    }
  }
  const links = view.links.map(({ from, to }) => ({ source: byItem.get(from), target: byItem.get(to) }))
  return { nodes, links, byItem, clusters }
}

function strand(ctx, source, target, active, bundled, faint) {
  const a = source.point, b = target.point
  if (!a || !b) return
  const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy)
  const across = source.group !== target.group
  const ink = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
  ink.addColorStop(0, source.item.color)
  ink.addColorStop(1, target.item.color)
  ctx.strokeStyle = ink
  ctx.lineWidth = active ? 1.35 : .86
  ctx.globalAlpha = active ? .86 : faint ? .075 : across ? .38 : .24
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  const p = source.group.point, q = target.group.point
  if (across && bundled && !active && p && q) {
    // Reverse links share the same waist. Retain a little of each endpoint's
    // offset there so the individual threads remain visible through the bend.
    const x = q.x - p.x, y = q.y - p.y
    const bend = (source.group.order < target.group.order ? 1 : -1) * .13
    const mx = (p.x + q.x) * .46 + (a.x + b.x) * .04 - y * bend
    const my = (p.y + q.y) * .46 + (a.y + b.y) * .04 + x * bend
    ctx.bezierCurveTo(a.x + x * .14 - y * bend, a.y + y * .14 + x * bend, mx - x * .22, my - y * .22, mx, my)
    ctx.bezierCurveTo(mx + x * .22, my + y * .22, b.x - x * .14 - y * bend, b.y - y * .14 + x * bend, b.x, b.y)
    ctx.stroke()
    return
  }
  // Unbundle incident links. A shallow curve separates reciprocal arrows.
  const x = (a.x + b.x) / 2 - dy * .11, y = (a.y + b.y) / 2 + dx * .11
  ctx.quadraticCurveTo(x, y, b.x, b.y)
  ctx.stroke()
  if (distance < a.r + b.r + 12 || (!active && bundled) || faint) return
  const t = Math.min(.78, 1 - (b.r + 4) / distance), s = 1 - t
  const u = s * (x - a.x) + t * (b.x - x), v = s * (y - a.y) + t * (b.y - y)
  const size = active ? 6 : 4
  ctx.save()
  ctx.translate(s * s * a.x + 2 * s * t * x + t * t * b.x, s * s * a.y + 2 * s * t * y + t * t * b.y)
  ctx.rotate(Math.atan2(v, u))
  ctx.fillStyle = target.item.color
  ctx.globalAlpha = active ? 1 : .66
  ctx.beginPath()
  ctx.moveTo(size * .65, 0)
  ctx.lineTo(-size * .6, size * .52)
  ctx.lineTo(-size * .6, -size * .52)
  ctx.fill()
  ctx.restore()
}

function glow(ctx, { x, y }, r, color, opacity) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  ctx.globalAlpha = opacity
  ctx.fillStyle = gradient
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

export function knowledgeScene(host, signal, select, unavailable) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let layout, selected, hover, width, height, fitDistance, frame, pause, ready = false
  let start, stopped = false
  const labels = document.createElement('div')
  labels.className = 'kg-labels'
  const graph = new window.ForceGraph3D(host, { controlType: 'orbit' })
    .backgroundColor('rgba(0,0,0,0)').showNavInfo(false).enableNodeDrag(false)
    .enablePointerInteraction(false).nodeLabel(null).linkLabel(null)
    .nodeColor(node => node.item.color).nodeOpacity(1).nodeRelSize(1).nodeVal(node => node.r ** 3)
    .optimizeNodeRendering(true).linkVisibility(false)
    .warmupTicks(75).cooldownTicks(0).onEngineStop(() => {
      if (stopped || !layout) return
      ready = true
      fit()
    })
  // three-render-objects exposes the most recent scene on window by default.
  if (window.scene === graph.scene()) delete window.scene
  const controls = graph.controls(), camera = graph.camera(), renderer = graph.renderer()
  controls.minDistance = 28
  controls.rotateSpeed = .72
  controls.zoomSpeed = .85
  canvas.className = 'kg-strands'
  host.prepend(canvas)
  host.append(labels)
  graph.d3Force('center', null)
  graph.d3Force('charge').strength(-38).distanceMax(125)
  graph.d3Force('link').distance(28).strength(({ source, target }) => source.group === target.group ? .13 : .004)
  graph.d3Force('cluster', alpha => {
    for (const node of layout.nodes) {
      const k = alpha * .064
      node.vx += (node.group.x - node.x) * k
      node.vy += (node.group.y - node.y) * k
      node.vz += (node.group.z - node.z) * k
    }
  })

  // A settled graph is a still picture. Wake only while the camera is in use.
  function wake() {
    if (stopped || document.hidden) return
    clearTimeout(pause)
    pause = setTimeout(() => graph.pauseAnimation(), 650)
    graph.resumeAnimation()
    repaint()
  }
  function repaint() {
    if (!frame && !stopped) frame = requestAnimationFrame(paint)
  }
  function position(center, offset, animate = false) {
    const end = offset.clone().add(center)
    graph.cameraPosition(end, center, animate && !reduced.matches ? 400 : 0)
    wake()
  }
  function fit() {
    if (!ready || !width || !height) return
    const center = camera.position.clone()
    for (const key of ['x', 'y', 'z']) {
      const values = layout.nodes.map(node => node[key])
      center[key] = (Math.min(...values) + Math.max(...values)) / 2
    }
    const f = height * .5 / Math.tan(camera.fov * Math.PI / 360)
    const horizontal = Math.max(width * .34, width * .5 - 48), vertical = Math.max(height * .26, height * .5 - 74)
    fitDistance = Math.max(135, ...layout.nodes.map(n => n.z - center.z +
      f * Math.max((Math.abs(n.x - center.x) + n.r) / horizontal, (Math.abs(n.y - center.y) + n.r) / vertical)))
    position(center, center.clone().set(0, 0, fitDistance))
  }
  function move(action) {
    if (!ready) return
    if (action === 'fit') return fit()
    const target = controls.target
    const offset = camera.position.clone().sub(target)
    if (action === 'in' || action === 'out') offset.multiplyScalar(action === 'in' ? .76 : 1 / .76)
    else {
      const vertical = ['ArrowUp', 'ArrowDown'].includes(action)
      const axis = vertical ? offset.clone().cross(camera.up).normalize() : camera.up
      offset.applyAxisAngle(axis, ['ArrowUp', 'ArrowLeft'].includes(action) ? .18 : -.18)
    }
    position(target, offset)
  }
  function resize() {
    if (!host.clientWidth || !host.clientHeight || stopped) return
    const w = host.clientWidth, h = host.clientHeight
    if (width === w && height === h) return
    width = w
    height = h
    const ratio = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    graph.width(width).height(height)
    fit()
    wake()
  }

  function drawLabels() {
    const candidates = new Set([hover, selected, ...layout.clusters.map(g => g.items[0]), ...selected.neighbors, ...layout.byItem.keys()])
    const rects = []
    const limit = Math.min(20, Math.max(4, Math.round(width * height / 45500)))
    for (const item of candidates) {
      const p = layout.byItem.get(item)?.point
      if (!p || p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue
      const main = item === selected, active = main || item === hover
      const h = main ? 30 : 24, d = Math.ceil(p.r) + (active ? 10 : 4)
      const name = item.title.length > 24 ? item.title.slice(0, 23) + '…' : item.title
      ctx.font = `${main ? 650 : 550} ${main ? 14 : 13}px "DM Sans", sans-serif`
      const w = Math.min(width - 16, Math.ceil(ctx.measureText(name).width) + (main ? 24 : 12))
      const spots = [[-w / 2, -h - d], [-w / 2, d], [d, -h / 2], [-w - d, -h / 2]]
      let rect
      for (const [dx, dy] of spots) {
        const x = Math.round(clamp(p.x + dx, 6, width - w - 6)), y = Math.round(p.y + dy)
        if (y < 6 || y + h > height - 6 || (y < 66 && (x < 230 || x + w > width - 70))
          || (y + h > height - 173 && x + w > width - 65) || (y + h > height - 47 && x < 410)) continue
        if (rects.some(r => x < r.x + r.w + 9 && x + w + 9 > r.x && y < r.y + r.h + 5 && y + h + 5 > r.y)) continue
        if (!active && layout.nodes.some(({ point: other }) => other && other !== p && other.x > x - 4
          && other.x < x + w + 4 && other.y > y - 3 && other.y < y + h + 3)) continue
        rect = { x, y, w, h }
        break
      }
      if (!rect) continue
      let label = labels.children[rects.length]
      if (!label) {
        label = document.createElement('button')
        labels.append(label)
      }
      label.className = main ? 'current' : active ? 'lit' : ''
      label.style.translate = `${rect.x}px ${rect.y}px`
      label.style.width = `${w}px`
      label.style.height = `${h}px`
      label.style.setProperty('--tint', item.color)
      if (label.textContent !== name) label.textContent = name
      label.title = item.title
      label.onclick = () => select(item)
      rects.push(rect)
      if (rects.length >= limit) break
    }
    while (labels.childElementCount > rects.length) labels.lastElementChild.remove()
  }
  function paint() {
    frame = 0
    if (!ready || stopped || !width) return
    camera.updateMatrixWorld()
    const matrix = camera.matrixWorldInverse.elements
    const focal = height * .5 / Math.tan(camera.fov * Math.PI / 360)
    function project({ x, y, z, r }) {
      const distance = -(matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14])
      if (distance < camera.near) return
      return { ...graph.graph2ScreenCoords(x, y, z), r: (r || 1) * focal / distance }
    }
    ctx.clearRect(0, 0, width, height)
    for (const node of layout.nodes) node.point = project(node)
    for (const group of layout.clusters) {
      group.point = project(group)
      if (group.point) glow(ctx, group.point, Math.min(width, height) * .39, group.items[0].color, .085)
    }
    const focus = hover || selected
    const incident = []
    for (const link of layout.links) {
      if (link.source.item === focus || link.target.item === focus) incident.push(link)
      else strand(ctx, link.source, link.target, false, layout.nodes.length >= 16, !!hover)
    }
    for (const { source, target } of incident) strand(ctx, source, target, true, false, false)
    for (const { item, point: p } of layout.nodes) {
      if (!p) continue
      const active = item === focus || item === selected
      glow(ctx, p, Math.max(7, p.r * (active ? 5.6 : 3.6)), item.color, active ? .52 : .31)
      if (active) {
        ctx.globalAlpha = .95
        ctx.strokeStyle = item.color
        ctx.lineWidth = 1.3
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r + 5, 0, tau)
        ctx.stroke()
      }
    }
    drawLabels()
  }
  function hit(event) {
    const rect = host.getBoundingClientRect()
    let best, limit = event.pointerType === 'touch' ? 20 : 9
    for (const { item, point: p } of layout.nodes) {
      if (!p) continue
      const d = Math.hypot(event.clientX - rect.left - p.x, event.clientY - rect.top - p.y) - p.r
      if (d < limit) { best = item; limit = d }
    }
    return best
  }
  function highlight(item) {
    hover = layout?.byItem.has(item) ? item : null
    renderer.domElement.style.cursor = hover ? 'pointer' : ''
    repaint()
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  controls.addEventListener('change', wake)
  host.addEventListener('keydown', event => {
    if (event.target !== host || event.altKey || event.ctrlKey || event.metaKey) return
    const action = ({ '+': 'in', '=': 'in', '-': 'out', '0': 'fit' })[event.key] ?? event.key
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'in', 'out', 'fit'].includes(action)) return
    event.preventDefault()
    move(action)
  }, options)
  const surface = renderer.domElement
  surface.addEventListener('pointerdown', event => {
    start = event.button === 0 && event.isPrimary ? event : null
    host.focus({ preventScroll: true })
    highlight(null)
  }, options)
  surface.addEventListener('pointermove', event => {
    if (!event.buttons && event.pointerType !== 'touch') highlight(hit(event))
  }, options)
  surface.addEventListener('pointerleave', () => highlight(null), options)
  surface.addEventListener('pointercancel', () => { start = null }, options)
  surface.addEventListener('pointerup', event => {
    if (start && start.pointerId === event.pointerId && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 5) {
      const item = hit(event)
      if (item) select(item)
    }
    start = null
  }, options)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  document.fonts.ready.then(repaint)
  document.addEventListener('visibilitychange', () => document.hidden ? graph.pauseAnimation() : wake(), options)
  function stop() {
    if (stopped) return
    stopped = true
    observer.disconnect()
    clearTimeout(pause)
    cancelAnimationFrame(frame)
    events.abort()
    controls.removeEventListener('change', wake)
    graph._destructor()
    renderer.forceContextLoss()
    host.replaceChildren()
  }
  signal.addEventListener('abort', stop, { once: true })
  surface.addEventListener('webglcontextlost', () => { stop(); unavailable() }, options)
  return {
    move, highlight,
    show(view, item, depth, refocus) {
      selected = item
      highlight(null)
      // Keep positions and orbit stable while following links in the overview.
      if (refocus && ready && !depth && !view.limited && layout.nodes.length === view.nodes.length && layout.byItem.has(item)) {
        const p = layout.byItem.get(item)
        const target = controls.target.clone().set(p.x, p.y, p.z)
        const offset = camera.position.clone().sub(controls.target)
        position(target, offset.clampLength(70, fitDistance * .72), true)
        return
      }
      ready = false
      layout = arrange(view, depth, width / height)
      graph.graphData({ nodes: layout.nodes, links: layout.links })
      wake()
    },
  }
}
