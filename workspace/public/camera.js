import { connectionStyle, rootScene } from './roots.js'

// One camera for the glass, strands and hit targets. No source requests
// or image decoding on the camera path. The stored pose belongs to the view.
const fit = { x: 0, y: 0, zoom: 1, tilt: true, yaw: 0, pitch: 0 }
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value))

export function bindCamera({ frame, plane, controls, signal, element }) {
  const angle = controls.querySelector('[data-camera=tilt]')
  const scale = controls.querySelector('output')
  const board = frame.closest('.map-board')
  const focus = board.querySelector('#map-focus')
  const expand = board.querySelector('#map-expand')
  const caption = board.querySelector('#map-caption')
  const key = board.querySelector('#map-lines')
  const lines = board.querySelector('#map-line-list')
  const evidence = board.querySelector('#map-evidence')
  const pointers = new Map()
  const scene = rootScene(plane)
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let pose = { ...fit }, width = 0, height = 0, request, drag, pinch, moved, opening, turn
  let saved, flight, picking
  const blocked = []
  function sample(style, text) {
    const line = element('span', text)
    line.className = 'line-name'
    line.style.setProperty('--tint', style.tint)
    line.style.setProperty('--stroke', `${style.width}px`)
    line.style.setProperty('--visibility', style.alpha)
    line.style.setProperty('--pattern', style.dash.length ? style.dash[0] === 2 ? 'dotted' : 'dashed' : 'solid')
    return line
  }
  for (const count of [1, 10, 100, 1000, 10000]) {
    board.querySelector('#map-weights').append(sample(connectionStyle('', count), count.toLocaleString()))
  }
  const keyButton = board.querySelector('#map-key')
  keyButton.onclick = () => key.showModal()
  key.querySelector('button').onclick = () => key.close()
  function highlight(edge) {
    scene.highlight(edge)
    evidence.hidden = !edge
    const text = evidence.firstElementChild
    text.replaceChildren()
    if (edge) {
      text.append(sample(edge.style, edge.style.label), element('strong', edge.title), element('small', edge.reason))
      if (edge.open) {
        const trace = element('button', 'Trace between projects')
        trace.onclick = edge.open
        text.append(trace)
      }
      evidence.scrollTop = 0
      evidence.scrollIntoView({ block: 'nearest' })
    }
    schedule()
  }
  evidence.querySelector('button').onclick = () => { highlight(); frame.focus({ preventScroll: true }) }
  function explain(edges) {
    key.close()
    highlight()
    lines.replaceChildren()
    for (const edge of edges) {
      if (plane.classList.contains('between') && !edge.internal) {
        const verb = element('button', edge.style.label)
        verb.className = 'map-verb'
        verb.style.visibility = 'hidden'
        verb.setAttribute('aria-label', `${edge.style.label} · ${edge.title}`)
        verb.style.setProperty('--tint', edge.style.tint)
        verb.onclick = () => highlight(edge)
        edge.verb = verb
        plane.append(verb)
      }
      const choice = element('button')
      choice.append(sample(edge.style, edge.style.label), element('strong', edge.title), element('small', edge.reason))
      choice.onclick = () => {
        key.close()
        if (saved || picking) restore()
        highlight(edge)
        evidence.querySelector('button').focus({ preventScroll: true })
      }
      lines.append(choice)
    }
    if (!edges.length) lines.append(element('p', 'No connections in this view.'))
  }
  function enlarge(on) {
    board.classList.toggle('expanded', on)
    expand.setAttribute('aria-label', expand.title = on ? 'Close expanded graph' : 'Expand graph')
    expand.querySelector('use').setAttribute('href', on ? '#close' : '#expand')
    if (on) {
      // Keep the graph and its ordinary DOM buttons in place. Keyboard
      // navigation belongs to the graph until the owner returns or locks.
      for (let node = board; node !== document.body; node = node.parentElement) {
        for (const other of node.parentElement.children) {
          if (other === node || other.inert || !(other instanceof HTMLElement) || other.matches('dialog,script')) continue
          blocked.push(other)
          other.inert = true
        }
      }
    } else for (const other of blocked.splice(0)) other.inert = false
  }
  expand.onclick = () => enlarge(!board.classList.contains('expanded'))
  function pick(on) {
    picking = on
    board.classList.toggle('picking', on)
    focus.classList.toggle('active', on || !!saved)
    focus.title = on ? 'Cancel focus selection' : saved ? 'Return to the previous view' : 'Center a branch and highlight its neighbors'
    focus.querySelector('span').textContent = on ? 'Cancel' : saved ? 'Return' : 'Focus'
    caption.textContent = on ? 'Choose an item to center' : plane.dataset.caption ?? ''
  }
  function restore() {
    flight = turn = null
    if (saved) Object.assign(pose, saved, { pivot: undefined })
    saved = null
    pick(false)
    schedule()
  }
  // Traveling changes only the camera. The list, inspected record and
  // branch stay put. Moving by hand always interrupts an automatic trip.
  function travel(node) {
    const to = scene.target(node)
    if (!to) return
    highlight()
    saved ??= { ...pose }
    turn = opening = null
    flight = { to, start: performance.now(), from: { ...pose } }
    pick(false)
    caption.textContent = node.title
    schedule()
  }
  focus.onclick = () => {
    if (saved || picking) restore()
    else pick(true)
  }
  board.addEventListener('keydown', event => {
    if (key.open) return
    if (event.key === 'Escape' && (picking || saved || blocked.length || !evidence.hidden)) {
      event.preventDefault()
      event.stopPropagation()
      if (!evidence.hidden) evidence.querySelector('button').click()
      else if (picking || saved) restore()
      else { enlarge(false); expand.focus() }
    }
    const node = event.target.closest('.map-node')
    if (node && event.key.toLowerCase() === 'f' && !event.metaKey && !event.altKey && !event.ctrlKey) {
      event.preventDefault()
      travel(node)
    }
  }, { capture: true, signal })
  function draw() {
    request = undefined
    const now = performance.now()
    if (still.matches) opening = null
    if (flight) {
      const { from, to, start } = flight
      const t = still.matches ? 1 : Math.min(1, (now - start) / 460)
      const f = t * t * (3 - 2 * t)
      pose.pivot = { index: to.index }
      for (const axis of ['x', 'y', 'z']) pose.pivot[axis] = (from.pivot?.[axis] ?? 0) * (1 - f) + to[axis] * f
      pose.x = from.x * (1 - f)
      pose.y = from.y * (1 - f)
      pose.zoom = from.zoom * (1 - f) + 1.46 * f
      if (t < 1) schedule()
      else flight = null
    }
    if (turn) {
      const t = still.matches ? 1 : Math.min(1, (now - turn.start) / 235)
      pose.yaw = turn.to - (turn.to - turn.from) * (1 - t) ** 3
      if (t < 1) schedule()
      else turn = null
    }
    const { zoom, tilt } = pose
    pose.x = clamp(pose.x, width * zoom / 2)
    pose.y = clamp(pose.y, height * zoom / 2)
    const t = opening == null ? 1 : Math.min(1, (now - opening) / 815)
    // Detail lines change the label bounds. Measure them in the new state,
    // including when Reduce Motion or Return draws just one frame.
    if (zoom > 1.32) plane.classList.add('close-up')
    if (zoom < 1.22) plane.classList.remove('close-up')
    scene.draw(width, height, pose, t)
    if (t < 1) schedule()
    else opening = null
    const text = `${Math.round(zoom * 100)}%`
    if (text !== scale.textContent) scale.textContent = text
    // The label names the next action, so announce the current view separately.
    const nextView = tilt ? 'Overhead' : '3D view'
    if (angle.textContent !== nextView) {
      angle.textContent = nextView
      angle.setAttribute('aria-description', tilt ? 'Current view: 3D' : 'Current view: overhead')
    }
  }
  function schedule() {
    request ??= requestAnimationFrame(draw)
  }
  const resize = new ResizeObserver(entries => {
    const size = entries[0].contentRect
    if (!size.width || !size.height) return
    if (width && height) {
      pose.x *= size.width / width
      pose.y *= size.height / height
      if (saved) {
        saved.x *= size.width / width
        saved.y *= size.height / height
      }
    }
    width = size.width
    height = size.height
    schedule()
  })
  resize.observe(frame)
  function zoom(factor, x = 0, y = 0) {
    flight = opening = null
    const next = Math.max(.8, Math.min(3.5, pose.zoom * factor))
    const change = next / pose.zoom
    pose.x = x - (x - pose.x) * change
    pose.y = y - (y - pose.y) * change
    pose.zoom = next
    schedule()
  }
  function point(e) {
    const rect = frame.getBoundingClientRect()
    return { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 }
  }
  function move(x, y) {
    flight = opening = null
    pose.x += x
    pose.y += y
    schedule()
  }
  function action(key) {
    flight = opening = null
    const end = turn?.to ?? pose.yaw
    turn = null
    if (key === 'reset') { restore(); highlight(); Object.assign(pose, fit) }
    if (key === 'tilt') Object.assign(pose, { tilt: !pose.tilt, yaw: 0, pitch: 0 })
    if (key === 'left' || key === 'right') {
      pose.tilt = true
      turn = { from: pose.yaw, to: end + (key === 'left' ? -.35 : .35), start: performance.now() }
    }
    if (key === 'plus' || key === 'minus') {
      const target = plane.querySelector('.map-pivot') || plane.querySelector(':focus-visible, [aria-current], .map-branch')
      const rect = target?.getBoundingClientRect()
      const origin = rect && point({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 })
      zoom(key === 'plus' ? 1.2 : 1 / 1.2, origin?.x, origin?.y)
    }
    schedule()
  }
  for (const button of controls.querySelectorAll('button')) button.onclick = () => action(button.dataset.camera)
  function release() {
    pointers.clear()
    pinch = drag = null
    frame.classList.remove('engaged', 'moving')
  }
  frame.onfocusin = event => {
    const item = event.target
    if (item === frame || !item.matches(':focus-visible')) return
    if (opening != null) { opening = null; schedule() }
    // Bring keyboard focus back inside the clipped viewport, even at 350%.
    const rect = item.getBoundingClientRect()
    const bounds = frame.getBoundingClientRect()
    if (rect.left < bounds.left || rect.top < bounds.top || rect.right > bounds.right || rect.bottom > bounds.bottom) {
      move(bounds.left + bounds.width / 2 - rect.left - rect.width / 2,
        bounds.top + bounds.height / 2 - rect.top - rect.height / 2)
    }
  }
  frame.onfocusout = event => { if (!frame.contains(event.relatedTarget)) release() }
  frame.onkeydown = event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const commands = { '+': 'plus', '=': 'plus', '-': 'minus', '0': 'reset' }
    const pan = { ArrowUp: [0, 36], ArrowDown: [0, -36], ArrowLeft: [36, 0], ArrowRight: [-36, 0] }
    if (event.key === 'Escape') { release(); frame.blur() }
    else if (Object.hasOwn(commands, event.key)) action(commands[event.key])
    else if (event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) action(event.key === 'ArrowLeft' ? 'left' : 'right')
    else if (Object.hasOwn(pan, event.key)) move(...pan[event.key])
    else if (event.key === 'Enter' && event.target === frame) frame.classList.add('engaged')
    else return
    event.preventDefault()
  }
  frame.addEventListener('wheel', event => {
    if (!frame.classList.contains('engaged') || event.metaKey) return
    event.preventDefault()
    const { x, y } = point(event)
    zoom(Math.exp(-clamp(event.deltaY * (event.deltaMode ? .055 : event.ctrlKey ? .009 : .002), .25)), x, y)
  }, { passive: false, signal })
  function pair() {
    const [a, b] = pointers.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  frame.ondragstart = e => e.preventDefault()
  frame.onpointerdown = event => {
    if (event.button || pointers.size >= 2) return
    if (!pointers.size) moved = false
    if (!pointers.size && event.target.closest('a,button') && event.pointerType !== 'touch') return
    flight = turn = opening = null
    schedule()
    const position = point(event)
    pointers.set(event.pointerId, position)
    if (pointers.size === 2) {
      for (const id of pointers.keys()) frame.setPointerCapture(id)
      pinch = pair()
      moved = true
      return
    }
    drag = position
    if (!event.target.closest('a,button')) {
      frame.focus({ preventScroll: true })
      frame.classList.add('engaged')
      frame.setPointerCapture(event.pointerId)
    }
  }
  frame.onpointermove = event => {
    if (!pointers.has(event.pointerId)) return
    const position = point(event)
    pointers.set(event.pointerId, position)
    if (pinch) {
      const next = pair()
      zoom(next.span / pinch.span, pinch.x, pinch.y)
      move(next.x - pinch.x, next.y - pinch.y)
      pinch = next
    } else {
      const dx = position.x - drag.x, dy = position.y - drag.y
      if (!moved && Math.hypot(dx, dy) < 5) return
      if (!moved) frame.setPointerCapture(event.pointerId)
      moved = true
      frame.classList.add('moving')
      if (pose.tilt && !event.shiftKey) {
        pose.yaw += dx * 3.1 / width
        pose.pitch = clamp(pose.pitch - dy * 2.2 / height, .81)
        schedule()
      } else move(dx, dy)
      drag = position
    }
  }
  frame.onpointerup = frame.onpointercancel = frame.onlostpointercapture = event => {
    if (!pointers.delete(event.pointerId)) return
    drag = pointers.values().next().value
    pinch = null
    if (!pointers.size) frame.classList.remove('moving')
  }
  frame.addEventListener('click', event => {
    const node = event.target.closest('.map-node')
    const dragged = moved && event.detail
    if (!dragged && !node && !picking && !event.target.closest('.map-verb')) {
      const rect = frame.getBoundingClientRect()
      highlight(scene.pick(event.clientX - rect.left, event.clientY - rect.top))
    }
    if (!dragged && !(node && picking)) return
    event.preventDefault()
    event.stopPropagation()
    if (!dragged) travel(node)
  }, { signal, capture: true })
  window.addEventListener('blur', release, { signal })
  signal.addEventListener('abort', () => {
    resize.disconnect()
    cancelAnimationFrame(request)
    enlarge(false)
    release()
    scene.clear()
  }, { once: true })
  return {
    set(next) {
      if (saved || picking) restore()
      release()
      turn = opening = null
      pose = Object.assign(next, { ...fit, ...next })
      plane.classList.remove('close-up')
      schedule()
    },
    build(edges, origin, unfold) {
      if (saved || picking) restore()
      explain(edges)
      const rect = frame.getBoundingClientRect()
      const from = origin && {
        x: Math.min(rect.width, Math.max(0, origin.left + origin.width / 2 - rect.left)),
        y: Math.min(rect.height, Math.max(0, origin.top + origin.height / 2 - rect.top)),
        width: origin.width,
      }
      scene.build(edges, from, schedule)
      opening = unfold && !still.matches ? performance.now() : null
      schedule()
    },
    clear(leave = false) {
      if (leave) enlarge(false)
      explain([])
      if (saved || picking) restore()
      release()
      turn = opening = null
      scene.clear()
      if (leave) {
        cancelAnimationFrame(request)
        request = undefined
      }
    },
    redraw: schedule,
  }
}
