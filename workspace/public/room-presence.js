const time = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format
const states = {
  connecting: 'Checking sensor…', unavailable: 'Sensor unavailable', unknown: 'Presence unknown',
  clear: 'No presence detected', present: 'Presence detected', still: 'Presence detected', moving: 'Presence detected',
}

function roomCard(element) {
  const card = element('section'), name = element('h3'), status = element('strong'), health = element('small')
  const motion = element('b'), direction = element('b'), movement = element('b'), gauge = element('div')
  const bar = element('span')
  card.className = 'presence-room'
  status.role = 'status'
  gauge.className = 'presence-gauge'
  gauge.setAttribute('aria-hidden', 'true')
  gauge.append(bar)
  card.append(name, status, element('span', 'Motion'), motion, element('span', 'Direction'), direction,
    element('span', 'Movement'), movement, gauge, health)
  function set(node, text) {
    if (node.textContent !== text) node.textContent = text
  }
  function update({ label, state, age, movement: score, direction: travel }) {
    if (!Object.hasOwn(states, state)) throw new Error()
    if (card.dataset.state !== state) card.dataset.state = state
    if (name.textContent !== label || status.textContent !== states[state]) {
      set(name, label)
      status.setAttribute('aria-label', `${label}: ${states[state]}`)
      set(status, states[state])
    }
    set(motion, state === 'moving' ? 'Moving' : state === 'still' ? 'Still' : '—')
    set(direction, travel === 'toward' ? 'Toward sensor' : travel === 'away' ? 'Away from sensor' : '—')
    const measured = Number.isInteger(score)
    set(movement, measured ? `${score} / 100` : '—')
    gauge.classList.toggle('no-score', !measured)
    bar.style.width = measured ? `${score}%` : ''
    set(health, Number.isInteger(age) ? `Sensor signal · ${age === 0 ? 'just now' : `${age}s ago`}`
      : state === 'connecting' ? 'Waiting for a fresh signal' : 'No reliable signal · Retrying')
  }
  return { card, name, update }
}

// Project only the matched rooms onto the reviewed still, using the same
// coordinates and room numbers as the 3D guide. Never plot a person's location.
function floorPlan(element, request, model, panel, cards, signal) {
  const toggle = element('button', 'Show floor plan'), notice = element('small')
  toggle.type = 'button'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', panel.id)
  notice.role = 'status'
  let loading, marks
  function hide() {
    loading?.abort()
    loading = marks = undefined
    for (const { name } of cards) delete name.dataset.number
    panel.replaceChildren()
    panel.hidden = true
    notice.textContent = ''
    toggle.textContent = 'Show floor plan'
    toggle.setAttribute('aria-expanded', 'false')
  }
  function update() {
    if (!marks) return
    if (marks.some(({ label }, i) => label !== cards[i].name.textContent)) return hide()
    for (const [i, { area, pin }] of marks.entries()) {
      const state = cards[i].card.dataset.state
      if (pin.dataset.state !== state) pin.dataset.state = area.dataset.state = state
    }
  }
  async function show() {
    loading = new AbortController()
    const job = loading.signal
    toggle.textContent = 'Cancel plan'
    notice.textContent = 'Opening floor plan…'
    try {
      const read = async asset => {
        const response = await request('/preview', { id: asset.id }, job)
        if (!response.ok || job.aborted) throw new Error()
        return response
      }
      const guide = await (await read(model.guide)).json()
      job.throwIfAborted()
      const plan = guide.stills.plan
      function project([x, z]) {
        const point = plan.origin.map((n, i) => 100 * (n + plan.x[i] * x + plan.z[i] * z))
        if (point.length !== 2 || !point.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) throw new Error()
        return point
      }
      const frame = element('div'), image = element('img')
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 100 100')
      svg.setAttribute('preserveAspectRatio', 'none')
      frame.className = 'presence-floor'
      frame.setAttribute('aria-hidden', 'true')
      image.alt = ''
      frame.append(image, svg)
      const markers = cards.map(({ name }) => {
        const label = name.textContent
        const matches = guide.rooms.filter(r => r.name.toLowerCase() === label.toLowerCase())
        if (matches.length !== 1 || matches[0].outline.length < 3) throw new Error()
        const [room] = matches, number = String(guide.rooms.indexOf(room) + 1)
        const area = document.createElementNS(svg.namespaceURI, 'polygon')
        area.setAttribute('points', room.outline.map(p => project(p).join(',')).join(' '))
        const pin = element('span', number), [x, y] = project(room.center)
        pin.style.left = `${x}%`
        pin.style.top = `${y}%`
        svg.append(area)
        frame.append(pin)
        return { label, number, area, pin }
      })
      if (markers[0].number === markers[1].number) throw new Error()
      const blob = await (await read(model.plan)).blob()
      job.throwIfAborted()
      const url = URL.createObjectURL(blob)
      job.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
      image.src = url
      await image.decode()
      job.throwIfAborted()
      marks = markers
      marks.forEach(({ number }, i) => { cards[i].name.dataset.number = number })
      toggle.textContent = 'Hide floor plan'
      toggle.setAttribute('aria-expanded', 'true')
      notice.textContent = ''
      panel.replaceChildren(frame, element('small', 'Numbers match the main-floor guide. Each radar covers part of its room.'))
      panel.hidden = false
      update()
    } catch {
      if (job.aborted) return
      hide()
      notice.textContent = 'Floor plan unavailable for these rooms.'
    }
  }
  toggle.onclick = () => loading ? hide() : show()
  signal.addEventListener('abort', () => { hide(); toggle.remove(); notice.remove() }, { once: true })
  return { toggle, notice, update }
}

export function bindRoomPresence({ element, icon, request, signal, model }) {
  const dialog = element('dialog')
  dialog.id = 'room-presence'
  dialog.className = 'home-device'
  dialog.setAttribute('aria-label', 'Room presence')
  document.getElementById('workspace').append(dialog)
  let controller
  function close() {
    controller?.abort()
    controller = undefined
    dialog.close()
    dialog.replaceChildren()
  }
  dialog.onclose = () => { if (!dialog.open) close() }
  signal.addEventListener('abort', close, { once: true })
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })

  function open() {
    if (signal.aborted || document.hidden || dialog.open) return
    const header = element('div'), heading = element('div'), done = element('button')
    done.type = 'button'
    done.setAttribute('aria-label', 'Close room presence')
    done.append(icon('close'))
    done.onclick = close
    heading.append(element('small', 'HOME / RADAR'), element('h2', 'Room presence'))
    header.className = 'dialog-top'
    header.append(heading, done)
    const content = element('div'), summary = element('div'), status = element('strong'), clock = element('small')
    const toggle = element('button'), pair = element('div'), view = element('div'), plan = element('div')
    content.className = 'home-device-body'
    summary.className = 'home-device-actions presence-summary'
    pair.className = 'presence-pair'
    view.className = 'presence-view'
    plan.id = 'presence-plan'
    plan.hidden = true
    view.append(plan, pair)
    status.role = 'status'
    toggle.type = 'button'
    toggle.onclick = () => controller ? stop('Live view stopped') : watch()
    summary.append(status, clock, toggle)
    content.append(summary, view, element('small', 'Higher scores mean stronger movement. A dash means no reading. Inner Sanctum keeps no history.'))
    dialog.append(header, content)
    dialog.showModal()
    dialog.scrollTop = 0
    watch()

    function stop(message) {
      controller?.abort()
      controller = undefined
      pair.replaceChildren()
      clock.textContent = ''
      status.textContent = message
      toggle.textContent = 'View live'
    }
    async function watch() {
      if (document.hidden || !dialog.open || signal.aborted) return
      controller = new AbortController()
      const job = controller.signal
      status.textContent = 'Connecting…'
      toggle.textContent = 'Stop'
      const cards = [roomCard(element), roomCard(element)]
      let floor
      const lost = () => stop('Live view interrupted')
      let expiry = setTimeout(lost, 10_000)
      job.addEventListener('abort', () => clearTimeout(expiry), { once: true })
      try {
        const response = await request('/room-presence', { action: 'watch' }, job)
        if (job.aborted) return
        if (response.status === 404) return stop('Connection changed. Reopen Inner Sanctum.')
        if (!response.ok) throw new Error()
        const reader = response.body.getReader(), decoder = new TextDecoder()
        // Compare timestamps with the server clock, independent of the
        // phone's time zone or any difference between the two clocks.
        const offset = Date.parse(response.headers.get('date')) - Date.now()
        if (!Number.isFinite(offset)) throw new Error()
        let pending = ''
        while (!job.aborted) {
          const { done, value } = await reader.read()
          if (job.aborted) return
          if (done) break
          pending += decoder.decode(value, { stream: true })
          if (pending.length > 8192) throw new Error()
          const lines = pending.split('\n')
          pending = lines.pop()
          if (!lines.length) continue
          const { checked, rooms } = JSON.parse(lines.at(-1))
          if (!Number.isSafeInteger(checked) || Math.abs(Date.now() + offset - checked) > 8000
              || !Array.isArray(rooms) || rooms.length !== 2) throw new Error()
          clearTimeout(expiry)
          expiry = setTimeout(lost, 8000)
          if (!pair.childElementCount) {
            pair.append(...cards.map(({ card }) => card))
            if (model?.guide && model.plan) {
              floor = floorPlan(element, request, model, plan, cards, job)
              toggle.before(floor.toggle)
              view.before(floor.notice)
            }
          }
          const message = rooms.some(room => Number.isInteger(room.age)) ? 'Live'
            : rooms.some(room => room.state === 'connecting') ? 'Connecting…' : 'Retrying…'
          if (status.textContent !== message) status.textContent = message
          clock.textContent = time(checked)
          cards.forEach((card, i) => card.update(rooms[i]))
          floor?.update()
        }
      } catch {
        // Never display partial results or raw transport errors.
      }
      if (!job.aborted) lost()
    }
  }
  return { open, close }
}
