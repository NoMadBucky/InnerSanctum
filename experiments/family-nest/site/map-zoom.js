// Ease from island to coastal relief without covering the bays with tall
// ridges. Compensate for the changing height at the gesture's starting pixel.
export function zoomAt(view, start, end, factor, minimum, surface) {
  const zoom = Math.max(minimum, Math.min(24, view.zoom * factor))
  const [x, y] = view.ground(...start)
  const [a, b] = view.ground(...end)
  const ratio = view.zoom / zoom
  const relief = z => Math.max(2, 6 * (minimum / z) ** .8)
  const exaggeration = surface ? Math.max(2, Math.min(6, view.exaggeration + relief(zoom) - relief(view.zoom))) :
    view.exaggeration
  const change = 1 - exaggeration / view.exaggeration
  // Keep water and low-lying beach pins fixed even when a ridge projects
  // across them at the starting tilt. Inland, follow the visible slope.
  const [u, v] = change && surface.elevation(x, y) > 4 ? view.ground(...start, surface) : [x, y]
  // Ease back to the whole island as the fingers close; allow a little
  // open water beyond the coast, but don't lose the island indefinitely.
  const room = Math.min(1, 2.4 * (zoom / minimum - 1))
  const clamp = (v, c, r) => c + Math.max(-r * room, Math.min(r * room, v - c))
  return { zoom, cx: clamp(x + (view.cx - a) * ratio + (u - x) * change, 248, 212),
    cy: clamp(y + (view.cy - b) * ratio + (v - y) * change, 244, 175), exaggeration }
}

// Only own two-finger gestures inside the surf map. Single-finger vertical
// swipes and ordinary wheel events must still scroll the guide.
export function mapZoom(stage, scene, begin, move, finish) {
  let pinch, trackpad, wheel, timeout
  const options = { passive: false, capture: true }
  const active = () => stage.classList.contains('surf')
  const point = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(scene.getScreenCTM().inverse())
    return [p.x, p.y]
  }
  const fingers = e => [...e.touches].filter(t => pinch ? pinch.ids.includes(t.identifier) : stage.contains(t.target))
  function measure([a, b]) {
    return { point: point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) }
  }
  stage.addEventListener('touchstart', e => {
    if (!active()) return
    const touches = fingers(e)
    if (touches.length !== 2) return
    e.preventDefault()
    if (pinch || wheel || trackpad) return
    pinch = { ...measure(touches), ids: touches.map(t => t.identifier) }
    begin()
  }, options)
  stage.addEventListener('touchmove', e => {
    if (!pinch) return
    e.preventDefault()
    const touches = fingers(e)
    if (touches.length !== 2) return
    const next = measure(touches)
    move(pinch.point, next.point, next.distance / pinch.distance)
  }, options)
  function end(e) {
    if (!pinch) return
    if (e.cancelable) e.preventDefault()
    if (fingers(e).length >= 2) return
    pinch = undefined
    finish()
  }
  stage.addEventListener('touchend', end, options)
  stage.addEventListener('touchcancel', end, options)
  // Safari sends GestureEvents for a trackpad, Chromium sends Ctrl+wheel.
  stage.addEventListener('gesturestart', e => {
    if (!active()) return
    e.preventDefault()
    if (pinch || navigator.maxTouchPoints || wheel) return
    trackpad = point(e.clientX, e.clientY)
    begin()
  }, options)
  stage.addEventListener('gesturechange', e => {
    if (!trackpad) return
    e.preventDefault()
    move(trackpad, point(e.clientX, e.clientY), e.scale)
  }, options)
  stage.addEventListener('gestureend', () => {
    if (!trackpad) return
    trackpad = undefined
    finish()
  })
  stage.addEventListener('wheel', e => {
    if (!active() || !e.ctrlKey || pinch || trackpad) return
    e.preventDefault()
    const anchor = point(e.clientX, e.clientY)
    if (!wheel) {
      begin()
      wheel = { anchor, scale: 1 }
    }
    wheel.scale *= Math.exp(-e.deltaY * .012)
    move(wheel.anchor, anchor, wheel.scale)
    clearTimeout(timeout)
    timeout = setTimeout(() => { wheel = undefined; finish() }, 140)
  }, options)
  return () => {
    clearTimeout(timeout)
    pinch = wheel = trackpad = undefined
  }
}
