import { el, svg } from './atlas.js?v=swell1a'

const maxAge = 15000

// Round on this device, before constructing a request. Allow for up to
// ~80 m of rounding in addition to the browser's reported uncertainty.
function roundedFix(position, now) {
  const { latitude, longitude, accuracy } = position?.coords || {}
  const timestamp = position?.timestamp
  if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite) ||
      accuracy < 0 || accuracy > 4920 || timestamp > now + 1000) return
  if (latitude < 21.84 || latitude > 22.26 || longitude < -159.82 || longitude > -159.27) return
  return { lat: +latitude.toFixed(3), lon: +longitude.toFixed(3),
    accuracy: Math.ceil((accuracy + 80) / 100) * 100 }
}

export function familyFix(position, now) {
  if (position?.timestamp >= now - maxAge) return roundedFix(position, now)
}

function familyChart(map) {
  const chart = svg('svg', { class: 'family-chart', viewBox: '0 0 500 370', role: 'img',
    'aria-label': 'Approximate family locations on Kauaʻi. North is up. Details below.' })
  const roads = map.driving.roads.slice(0, map.driving.primary).map(path => `M${path.join(' ')}`).join('')
  const land = svg('g', {}, svg('path', { d: map.outline, class: 'family-land' }),
    svg('path', { d: roads, class: 'family-roads', 'vector-effect': 'non-scaling-stroke' }))
  const labels = svg('g', {}), markers = svg('g', {})
  chart.append(land, labels, markers)
  const towns = [['Hanalei', 277, 123], ['Kīlauea', 347, 119], ['Kapaʻa', 413, 219],
    ['Līhuʻe', 368, 296], ['Poʻipū', 306, 379], ['Waimea', 154, 328], ['Hanapēpē', 211, 357],
    ['Hāʻena', 230, 109], ['Princeville', 290, 113], ['Kōloa', 298, 363], ['Wailua', 399, 249]]
  function draw(pins, selected) {
    const points = pins.map(p => [730 * (159.88 + p.lon), 788 * (22.36 - p.lat)])
    const focus = pins.findIndex(p => p.person === selected)
    const scale = focus < 0 ? 1 : 8
    const [cx, cy] = points[focus] || [248, 244]
    const project = ([x, y]) => [250 + (x - cx) * scale, 185 + (y - cy) * scale]
    land.setAttribute('transform', `translate(250 185) scale(${scale}) translate(${-cx} ${-cy})`)
    labels.replaceChildren()
    markers.replaceChildren()
    const occupied = points.map(project)
    const captions = []
    for (const [i, [name, u, v]] of towns.entries()) {
      const [x, y] = project([u, v])
      if (focus < 0 && i >= 6 || x < 0 || x > 500 || y < 0 || y > 370) continue
      const tx = Math.min(443, Math.max(57, x))
      const ty = [y + (v < 200 ? -18 : 24), y + (v < 200 ? 24 : -18)].find(b =>
        b > 16 && b < 365 && !occupied.some(([a, c]) => Math.abs(tx - a) < 73 && Math.abs(b - c) < 37) &&
        !captions.some(([a, c]) => Math.abs(tx - a) < 100 && Math.abs(b - c) < 22))
      if (!ty) continue
      captions.push([tx, ty])
      labels.append(svg('circle', { cx: x, cy: y, r: 3 }), svg('text', { x: tx, y: ty }, name))
    }
    // Keep the true dot in place even when several initials share a pixel.
    const badges = []
    pins.forEach(({ person, stale, accuracy }, i) => {
      const [x, y] = occupied[i]
      if (x < 0 || x > 500 || y < 0 || y > 370) return
      const [a, b] = [[0, -25], [32, 7], [-32, 7], [0, 39], [45, -30], [-45, -30], [42, 44], [-42, 44]]
        .map(([dx, dy]) => [x + dx, y + dy])
        .find(([u, v]) => u > 16 && u < 484 && v > 16 && v < 354 &&
          badges.every(([s, t]) => Math.hypot(u - s, v - t) > 32)) || [x, y]
      badges.push([a, b])
      const group = svg('g', { class: stale ? 'past-fix' : 'fresh-fix' },
        svg('circle', { cx: x, cy: y, r: accuracy / 141 * scale, opacity: .2 }),
        svg('path', { d: `M${x} ${y}L${a} ${b}` }), svg('circle', { cx: x, cy: y, r: 5 }),
        svg('circle', { cx: a, cy: b, r: 16 }), svg('text', { x: a, y: b + 6 }, person[0].toUpperCase()))
      markers.append(group)
    })
  }
  return { chart, draw }
}

export function familyMap(data, post, expired, checkins) {
  const $ = id => document.getElementById(id)
  const { chart, draw } = familyChart(data.trip.guide.map)
  const start = $('share-location'), stop = $('stop-location'), banner = $('sharing')
  const message = $('location-status'), list = $('family-pins'), reset = $('all-pins')
  // The header's Stop button also works outside the Family panel.
  const stopNotice = el('p', 'warning')
  stopNotice.setAttribute('role', 'status')
  stopNotice.hidden = true
  $('check-prompt').before(stopNotice)
  const names = data.members.map(m => m.person)
  const allowed = window.isSecureContext && Boolean(navigator.geolocation)
  let active, stopping, visible = false, disposed = false, reading, selected, lastRead = 0, missed = false
  let pins = [], clockOffset = data.now * 1000 - Date.now(), round, sending, once, sharingUntil
  const seconds = () => Math.floor((Date.now() + clockOffset) / 1000)
  const viewEnd = Date.now() + (data.expires - data.now) * 1000
  const live = () => !disposed && Date.now() < viewEnd
  $('family-locations').hidden = false
  $('pin-map').append(chart)
  start.disabled = !allowed
  if (!allowed) message.textContent = 'Sharing needs a secure browser with location access.'

  function update(request, now) {
    round = request?.expires > now ? request : undefined
    const by = round && round.person[0].toUpperCase() + round.person.slice(1)
    const waiting = names.filter(person => !round?.answers.some(a => a.person === person))
    const reply = round && waiting.includes(data.me)
    const prompt = $('check-prompt')
    prompt.hidden = !reply
    prompt.textContent = reply ? `${by} requested a family check-in · Reply →` : ''
    $('request-title').textContent = round ? `${by} asked everyone to check in` : 'Family check-in'
    const deadline = round && new Date(round.expires * 1000).toLocaleTimeString('en-US', {
      timeZone: data.trip.zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    })
    $('request-info').textContent = round ? (waiting.length ?
      `Waiting for ${waiting.map(p => p[0].toUpperCase() + p.slice(1)).join(', ')} · Until ${deadline}` :
      'Everyone checked in.') : 'Ask everyone, including yourself, to reply within four hours. Sends a message in trip chat.'
    $('request-check').hidden = Boolean(round && (waiting.length || now - round.sent < 60))
    $('end-check').hidden = round?.person !== data.me
    $('check-answers').hidden = !reply
    $('answer-pin').hidden = !allowed || Boolean(active || stopping) || sharingUntil > now || pins.some(p => p.person === data.me && !p.once)
    if (once && (once.id !== round?.id || !reply || $('answer-pin').hidden)) cancelOnce()
  }
  function cancelOnce() {
    if (!once) return
    once = undefined
    $('check-result').textContent = 'One-time pin cancelled.'
  }
  function receive(result, before) {
    if (result.me !== data.me) return expired()
    clockOffset = result.now * 1000 - before
    sharingUntil = result.sharingUntil
    pins = visible ? result.pins.filter(p => names.includes(p.person)) : []
    missed = false
    checkins(result.checkins)
    update(result.checkRequest, seconds())
  }
  async function change(input) {
    if (sending || disposed) return
    sending = true
    reading = once = undefined
    const before = Date.now()
    const info = $('check-result')
    info.textContent = 'Sending…'
    try {
      const r = await post('locations', { ...input, as: data.me })
      if (disposed) return
      if (r.status === 401) return expired()
      if (!r.ok) throw Error()
      const result = await r.json()
      if (disposed) return
      receive(result, before)
      if (disposed) return
      if (visible) paint()
      info.textContent = ({ request: 'Request sent.', answer: 'Checked in for an hour.', once: 'One pin sent.',
        clear: 'Pin removed.', close: 'Request closed.' })[input.action]
    } catch {
      if (!disposed) info.textContent = 'Couldn’t confirm. Check your connection and the latest request.'
    } finally {
      sending = false
      read()
    }
  }
  $('request-check').onclick = () => change({ action: 'request' })
  $('answer-ok').onclick = () => change({ action: 'answer', message: 'I’m okay', id: round.id })
  $('answer-text').onclick = () => { cancelOnce(); $('check').click() }
  $('end-check').onclick = () => change({ action: 'close', id: round.id })
  $('clear-pin').onclick = () => change({ action: 'clear', as: data.me })
  $('answer-pin').onclick = () => {
    if (once || sending || !round || !visible || active || stopping || !live()) return
    const pending = once = { id: round.id }
    const info = $('check-result')
    info.textContent = 'Finding a one-time pin…'
    const failed = () => {
      if (once !== pending) return
      once = undefined
      info.textContent = 'No fresh Kauaʻi position available. You can check in by text.'
    }
    try {
      navigator.geolocation.getCurrentPosition(position => {
        if (once !== pending || !live()) return
        const fix = familyFix(position, Date.now())
        if (!fix || document.hidden || !navigator.onLine) return failed()
        change({ action: 'once', id: pending.id, as: data.me, ...fix, at: Math.floor((position.timestamp + clockOffset) / 1000) })
      }, failed, { maximumAge: 0, timeout: 12000 })
    } catch { failed() }
  }
  update(data.checkRequest, data.now)

  function paint() {
    const now = seconds()
    pins = pins.filter(p => p.expires > now)
    if (!pins.some(p => p.person === selected)) selected = undefined
    reset.hidden = !selected
    $('clear-pin').hidden = Boolean(active || stopping) || !(sharingUntil > now || pins.some(p => p.person === data.me))
    update(round, now)
    const old = missed || !navigator.onLine
    for (const pin of pins) pin.stale = old || now - pin.at >= 45
    draw(pins, selected)
    $('pin-status').textContent = old ? 'Updates paused. Last pins expire within two minutes.' :
      !lastRead ? 'Looking for shared pins…' : pins.length ? 'Tap a name to zoom in. Approximate positions only.' : 'No recent shared locations.'
    for (const row of [...list.children]) if (!pins.some(p => p.person === row.dataset.person)) row.remove()
    for (const pin of pins) {
      const { person, stale, accuracy, at } = pin
      let row = [...list.children].find(b => b.dataset.person === person)
      if (!row) {
        row = el('button', '', el('strong', '', person === data.me ? 'You' : person[0].toUpperCase() + person.slice(1)), el('small', ''))
        row.type = 'button'
        row.dataset.person = person
        row.onclick = () => { selected = selected === person ? undefined : person; paint() }
        list.append(row)
      }
      row.setAttribute('aria-pressed', selected === person)
      row.lastChild.textContent = `${pin.once ? 'One pin · ' : stale ? 'Last seen · ' : ''}${Math.max(0, now - at)}s ago · ±${accuracy} m`
    }
  }
  reset.onclick = () => { selected = undefined; paint() }
  async function read() {
    if (sending || reading || !visible || !live() || document.hidden || !navigator.onLine) return
    const request = reading = {}
    const before = Date.now()
    try {
      const response = await post('locations', { action: 'list' })
      if (reading !== request) return
      if (response.status === 401) return expired()
      if (!response.ok) throw Error()
      const result = await response.json()
      if (reading !== request) return
      receive(result, before)
    } catch { if (reading === request) missed = true }
    if (reading !== request) return
    lastRead = Date.now()
    reading = undefined
    paint()
  }
  function finishStop(text) {
    stopping = undefined
    start.disabled = !allowed
    status(text)
    if (visible) paint()
  }
  // Only retry this view's grant. An account-wide clear could stop a
  // newer share on another device.
  async function retryStop() {
    const share = stopping
    if (!share) return
    if (!live() || seconds() >= share.until) return finishStop('Location sharing expired.')
    if (!share.token || share.revoking || !navigator.onLine || Date.now() < share.retryAt) return
    share.revoking = true
    share.retryAt = Date.now() + 15000
    try {
      const r = await post('locations', { action: 'stop', token: share.token })
      if (stopping !== share || !live()) return
      if (r.status === 401) return expired()
      if (!r.ok && r.status !== 409) return
      reading = undefined
      // A poll during the outage may have restored the old pin. A 409
      // could instead mean the displayed pin belongs to another device.
      if (r.ok) {
        sharingUntil = undefined
        pins = pins.filter(p => p.person !== data.me)
      }
      finishStop(r.ok ? share.reason : 'This device’s share is no longer active.')
      read()
    } catch { /* Keep the warning and retry on the next interval or reconnect. */ }
    finally { share.revoking = false }
  }
  function end(text = 'Sharing stopped on this device.') {
    const old = active
    if (!old) return
    active = undefined
    sharingUntil = undefined
    banner.hidden = stop.hidden = true
    start.hidden = false
    reading = undefined
    pins = pins.filter(p => p.person !== data.me)
    if (old.token || old.starting) {
      stopping = old
      old.reason = text
      start.disabled = true
      text += ' Pin removal unconfirmed. Retrying when connected. Your last pin may remain for up to two minutes.'
    }
    status(text)
    if (visible) paint()
    retryStop()
  }
  function status(text) {
    message.textContent = text
    $('share-state').textContent = text
    stopNotice.textContent = stopping ? text : ''
    stopNotice.hidden = visible || !stopping
  }
  async function publish(share, position) {
    const now = Date.now()
    if (active !== share || document.hidden || !navigator.onLine || now >= share.end) return
    const fix = roundedFix(position, now)
    if (!fix) return end('Sharing stopped. A valid position in the Kauaʻi area is required.')
    const waiting = 'Waiting for a fresh location · Retrying'
    if (position.timestamp < now - maxAge) return status(waiting)
    try {
      if (!share.token) {
        share.starting = true
        const result = await post('locations', { action: 'start', as: data.me })
        if (!live()) return
        if (result.status === 401 || result.status === 409) return expired()
        if (!result.ok) throw Error()
        const started = await result.json()
        if (!live()) return
        share.token = started.token
        share.until = started.until
        share.end = Math.min(share.end, now + (started.until - started.now) * 1000)
        share.offset = started.now * 1000 - Date.now()
        if (active !== share) return retryStop()
      }
      if (document.hidden || !navigator.onLine || Date.now() >= share.end) return
      const at = Math.floor((position.timestamp + share.offset) / 1000)
      // A delayed grant can age the fix. A quick resume can yield another
      // sample in the same second, even if the last reply was lost.
      if (position.timestamp < Date.now() - maxAge || at <= share.lastAt) return status(waiting)
      share.lastAt = at
      const response = await post('locations', { action: 'update', token: share.token, ...fix, at })
      if (active !== share || !live()) return
      if (response.status === 401) return expired()
      if ([400, 409].includes(response.status)) return end('Sharing ended. Start again for a fresh pin.')
      if (!response.ok) throw Error()
      status('Sharing on · Stop any time')
      reading = undefined
      read()
    } catch {
      if (active === share) status('No connection · Retrying')
      else if (stopping === share && !share.token) finishStop('Stopped on this device. Start unconfirmed. No pin was sent.')
    } finally { share.starting = false }
  }
  function locate(share) {
    share.next = Date.now() + 20000
    share.busy = true
    const failure = error => {
      share.busy = false
      if (active !== share) return
      if (error.code === 1) end('Location blocked. Allow this site in your browser settings to share.')
      else status('Waiting for location · Retrying')
    }
    try {
      navigator.geolocation.getCurrentPosition(position => {
        publish(share, position).finally(() => { share.busy = false })
      }, failure, { maximumAge: 0, timeout: 12000, enableHighAccuracy: false })
    } catch { failure({ code: 1 }) }
  }
  function tick() {
    if (active && Date.now() >= active.end) end('Location sharing expired.')
    else if (stopping) retryStop()
    if (document.hidden || !live()) return
    if (active) {
      if (!navigator.onLine) status('Offline · Sharing paused')
      else if (!active.busy && Date.now() >= active.next) locate(active)
    }
    if (!visible) return
    if (Date.now() - lastRead >= 15000) read()
    paint()
  }
  function resume() {
    if (document.hidden || !navigator.onLine) {
      cancelOnce()
      missed = true
      reading = undefined
    }
    lastRead = 0
    if (active) active.next = 0
    if (stopping && navigator.onLine && !document.hidden) stopping.retryAt = 0
    tick()
  }
  start.onclick = () => {
    if (active || stopping || !live() || !allowed || document.hidden || once || sending) return
    if (!navigator.onLine) {
      message.textContent = 'Reconnect to start sharing.'
      return
    }
    active = { end: Math.min(Date.now() + 3600000, viewEnd) }
    banner.hidden = stop.hidden = false
    start.hidden = true
    status('Finding your location…')
    paint()
    locate(active)
  }
  stop.onclick = $('share-stop').onclick = () => end()
  const interval = setInterval(tick, 5000)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('online', resume)
  window.addEventListener('offline', resume)
  return {
    update,
    show(open) {
      visible = open
      stopNotice.hidden = visible || !stopping
      if (open) { lastRead = 0; tick() }
      else {
        reading = selected = once = undefined
        $('check-result').textContent = ''
        pins = []
        list.replaceChildren()
        draw([], undefined)
      }
    },
    stop() { cancelOnce(); if (active) end() },
    destroy() {
      visible = false
      end()
      disposed = true
      stopping = reading = once = undefined
      stopNotice.remove()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('offline', resume)
      $('family-locations').hidden = true
      $('check-prompt').hidden = true
      $('check-prompt').textContent = ''
      for (const node of [start, stop, reset, $('share-stop'), $('clear-pin'), ...$('check-round').querySelectorAll('button')]) node.onclick = null
      for (const id of ['request-title', 'request-info', 'check-result']) $(id).textContent = ''
      for (const node of [list, message, $('pin-map'), $('pin-status'), $('share-state')]) node.replaceChildren()
      pins = []
    },
  }
}
