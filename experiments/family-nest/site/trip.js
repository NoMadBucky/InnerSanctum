import { el, guideView, paperGuide, reservation } from './guide.js?v=coast4'

const $ = id => document.getElementById(id)
const gate = $('gate'), page = $('trip'), editor = $('editor'), status = $('status')
const plan = $('plan').elements, checkin = $('checkin').elements
const dayLength = 86400_000
let data, selected, editing, expiry, syncedAt, busy = false, generation = 0, forecastAt = 0, guide

function button(text, action) {
  const item = el('button', '', text)
  item.type = 'button'
  item.onclick = action
  return item
}

const nameOf = person => person[0].toUpperCase() + person.slice(1)
const booking = kind => kind === 'Reservation' || kind === 'Pending'
const self = () => data.members.find(m => m.person === data.me)
const admin = () => self().role === 'admin'
const readable = (day, options = { month: 'short', day: 'numeric' }) =>
  new Date(day.slice(0, 10)).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
const fullDay = day => readable(day, { weekday: 'long', month: 'long', day: 'numeric' })
const clock = (date, timeZone) => new Date(date).toLocaleTimeString('en-US',
  { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
const localDay = () => new Date(data.now * 1000).toLocaleDateString('sv-SE', { timeZone: data.trip.zone })
const today = () => localDay() < data.trip.start ? data.trip.start : localDay() > data.through ? data.through : localDay()
const days = () => Array.from({ length: 1 + (Date.parse(data.through) - Date.parse(data.trip.start)) / dayLength },
  (_, i) => new Date(Date.parse(data.trip.start) + i * dayLength).toISOString().slice(0, 10))

function duration(start, end) {
  const minutes = (Date.parse(end) - Date.parse(start)) / 60000
  return [minutes >= 60 && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ')
}

function legEnd(code, date, firstDay) {
  const airport = data.trip.airports[code]
  const time = clock(date, airport.zone)
  const end = el('div', 'airport', el('strong', '', code), el('span', '', airport.city),
    el('b', '', time.slice(0, time.lastIndexOf(' ')), el('small', '', ` ${time.split(' ').at(-1)}`)))
  if (!date.startsWith(firstDay)) end.append(el('small', 'next-day', readable(date, { weekday: 'short', month: 'short', day: 'numeric' })))
  return end
}

function journey({ label, legs }) {
  const { departs } = legs[0], { arrives } = legs.at(-1)
  const start = departs.slice(0, 10)
  const card = el('article', 'flight panel',
    el('div', 'flight-head', el('h3', '', label), el('span', '', duration(departs, arrives))),
    el('div', 'caption', `${data.trip.flights.airline} · Local airport times`))
  legs.forEach(({ from, to, flight, departs, arrives, note }, i) => {
    if (i) {
      const gap = duration(legs[i - 1].arrives, departs)
      const tight = Date.parse(departs) - Date.parse(legs[i - 1].arrives) < 3600_000
      card.append(el('div', tight ? 'connection tight' : 'connection',
        el('span', '', `Change planes in ${data.trip.airports[from].city} · ${gap}`)))
    }
    card.append(el('div', 'leg', legEnd(from, departs, start),
      el('div', 'route', flight, el('span', 'line', '✈')), legEnd(to, arrives, start)))
    if (note) card.append(el('p', 'note', note))
  })
  return card
}

function confirmation(code) {
  const value = el('strong', 'code', code)
  const copy = button('Copy', async () => {
    try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied' }
    catch { copy.textContent = 'Select code to copy' }
  })
  return el('div', 'confirmation', value, copy)
}

function flightBooking() {
  const { airline, confirmation: code, passengers, booked } = data.trip.flights
  return reservation(airline, `Flights · ${passengers.length} travelers`,
    el('p', 'caption', `Confirmation · Booked ${readable(booked, { dateStyle: 'medium' })}`), confirmation(code),
    el('p', 'travellers', ...passengers.map(person => el('span', '', `${person}\n`))), button('View flights', () => {
      showDays(true)
      $('itinerary').scrollIntoView()
    }))
}

function planCard(item, sidebar = false) {
  const { kind, title, day, time, place, notes, confirmation: code } = item
  const label = kind === 'Pending' ? 'Details pending' : kind
  const when = [sidebar && day && readable(day), time && new Date(`2000-01-01T${time}Z`)
    .toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(' · ')
  const heading = [label, when].filter(Boolean).join(' · ')
  const card = sidebar ? reservation(title, heading) :
    el('article', 'plan panel', el('div', 'eyebrow', heading), el('h3', '', title))
  if (kind === 'Pending') card.classList.add('pending')
  if (place) {
    const link = el('a', 'place', `${place} ↗`)
    link.href = `https://maps.apple.com/?q=${encodeURIComponent(place)}`
    link.rel = 'noreferrer'
    link.target = '_blank'
    card.append(link)
  }
  if (notes) card.append(el('p', 'notes', notes))
  if (code) card.append(confirmation(code))
  if (admin()) card.append(button('Edit', () => edit(item)))
  return card
}

function renderDays() {
  const list = $('days')
  list.replaceChildren()
  for (const day of days()) {
    const choice = button('', () => {
      selected = day
      showDays(false)
    })
    choice.append(el('span', '', readable(day, { weekday: 'short' })), el('strong', '', day.slice(-2)),
      el('span', '', readable(day, { month: 'short' })))
    choice.dataset.day = day
    choice.setAttribute('aria-label', fullDay(day))
    if (day === localDay()) choice.setAttribute('aria-current', 'date')
    list.append(choice)
  }
  showDays(list.hidden)
}

function showDays(all) {
  $('all').textContent = all ? 'By day' : 'All days'
  $('all').setAttribute('aria-pressed', all)
  $('days').hidden = all
  for (const choice of $('days').children) {
    const active = choice.dataset.day === selected
    choice.setAttribute('aria-pressed', active)
    if (active && !all) {
      const box = choice.getBoundingClientRect(), list = $('days').getBoundingClientRect()
      if (box.left < list.left || box.right > list.right) $('days').scrollLeft += box.left - list.left - 28
    }
  }
  $('agenda').replaceChildren(...agenda(all))
}

function agenda(all, printing = false) {
  const results = []
  for (const day of all ? days() : [selected]) {
    const items = []
    for (const flight of data.trip.flights.journeys) {
      const start = flight.legs[0].departs.slice(0, 10)
      const end = flight.legs.at(-1).arrives.slice(0, 10)
      if (day === start || (!all && day > start && day <= end)) {
        if (day !== start) items.push(el('p', 'caption', `Overnight flight from ${readable(start)}`))
        items.push(journey(flight))
      }
    }
    const plans = data.plans.filter(item => item.day === day)
    if (plans.length) {
      const zone = data.trip.region || data.trip.destination
      items.push(el('p', 'caption', `Plans in ${zone} local time`), ...plans.map(item => planCard(item)))
    }
    if (!items.length && printing) continue
    if (!items.length) items.push(el('p', 'empty panel', 'No plans for this day yet.'))
    results.push(el('div', 'day-title', fullDay(day)), ...items)
  }
  return results
}

function renderMembers() {
  $('members').replaceChildren(...data.members.map(({ person, role, checkIn }) => {
    const label = `${nameOf(person)}${person === data.me ? ' (you)' : ''}`
    const details = el('div', '', el('strong', '', label), role === 'admin' ? el('small', 'admin', 'Admin') : '')
    if (checkIn && checkIn.expires > data.now) {
      details.append(el('p', '', checkIn.message),
        el('small', '', `Until ${clock(checkIn.expires * 1000, data.trip.zone)}`))
    } else details.append(el('small', '', 'No check-in'))
    const initial = el('span', 'initial', label[0])
    initial.setAttribute('aria-hidden', 'true')
    return el('div', 'member', initial, details)
  }))
  $('check').textContent = self().checkIn ? 'Update my check-in' : 'Check in'
  $('updated').textContent = `Updated ${clock(data.now * 1000, data.trip.zone)}`
}

async function getConditions() {
  if (!guide || $('conditions-refresh').disabled) return
  $('conditions-refresh').disabled = true
  const view = guide
  const started = forecastAt = Date.now()
  try {
    const result = await post('conditions', {})
    if (view !== guide) return
    if (result.status === 401) return forget('Please sign in again.')
    if (!result.ok) throw new Error()
    const report = await result.json()
    if (view !== guide) return
    // A partial response can be retried after the reader's one-minute cache.
    if (!report.swell && data.trip.guide.map.areas.some(a => a.spots.some(s => s.cell))) forecastAt = started - 9 * 60_000
    view.update(report)
  } catch {
    if (view === guide) {
      forecastAt = started - 9 * 60_000
      view.update(null, 'Conditions unavailable. Check the NWS and beach links below.')
    }
  } finally {
    if (view === guide) $('conditions-refresh').disabled = false
  }
}

function render(next) {
  if (data && data.me !== next.me) forget()
  const tripChanged = !data || JSON.stringify(data.trip) !== JSON.stringify(next.trip)
  const changed = tripChanged || JSON.stringify(data.plans) !== JSON.stringify(next.plans) ||
    localDay() !== new Date(next.now * 1000).toLocaleDateString('sv-SE', { timeZone: next.trip.zone })
  data = next
  clearTimeout(expiry)
  syncedAt = Date.now()
  expiry = setTimeout(() => forget('Please sign in again.'), (data.expires - data.now) * 1000)
  gate.hidden = true
  page.hidden = $('account').hidden = false
  $('alert').textContent = ''
  renderMembers()
  if (!changed) return
  const { trip, plans } = data
  selected ??= today()
  $('identity').textContent = nameOf(data.me)
  $('family').textContent = `${trip.family} · ${trip.region}`
  $('destination').textContent = trip.destination
  const format = { month: 'short', day: 'numeric', year: 'numeric' }
  $('dates').textContent = `${readable(trip.start, format)} – ${readable(trip.end, format)}`
  const home = trip.flights.journeys.at(-1).legs.at(-1)
  $('home').textContent = `Home ${readable(home.arrives, { weekday: 'short', month: 'short', day: 'numeric' })} · ${clock(home.arrives, trip.airports[home.to].zone)}`
  $('add').hidden = $('add-booking').hidden = !admin()
  $('guide').hidden = $('guide-link').hidden = !trip.guide
  if (tripChanged) {
    guide = trip.guide && guideView(trip.guide, async () => {
      const response = await post('terrain', {})
      if (!response.ok) throw new Error('Terrain unavailable')
      return response.json()
    })
    $('guide-title').textContent = trip.guide?.title || ''
    $('resources').replaceChildren(...(guide ? [guide.body] : []))
    $('conditions-refresh').disabled = false
    if (guide) getConditions()
  }
  renderDays()
  const open = Array.from($('reservations').children).map(detail => detail.open)
  $('reservations').replaceChildren(flightBooking(), ...plans.filter(item => booking(item.kind)).map(item => planCard(item, true)))
  Array.from($('reservations').children).forEach((detail, i) => { detail.open = open[i] || false })
}

function forget(message = '') {
  generation++
  forecastAt = 0
  clearTimeout(expiry)
  data = selected = editing = guide = null
  for (const dialog of [editor, status]) dialog.close()
  for (const form of document.forms) form.reset()
  plan.day.replaceChildren()
  for (const id of ['identity', 'family', 'destination', 'dates', 'home', 'days', 'agenda', 'reservations',
    'members', 'updated', 'paper', 'alert', 'zone', 'guide-title', 'resources']) $(id).replaceChildren()
  $('days').hidden = false
  $('account').hidden = page.hidden = true
  gate.hidden = $('login').disabled = false
  $('notice').textContent = message
}

function post(route, input) {
  return fetch(`/blonien/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(15000),
  })
}

async function request(route, input = {}) {
  if (busy && route !== 'logout') return
  busy = true
  const version = ++generation
  const dialog = document.querySelector('dialog[open]')
  const message = dialog?.querySelector('.error') || (page.hidden ? $('notice') : $('alert'))
  message.textContent = ''
  $('login').disabled = true
  try {
    const response = await post(route, input)
    if (version !== generation) return
    if (response.status === 401) return forget(data ? 'Please sign in again.' : location.hash === '#denied'
      ? 'We couldn’t verify that account. Try the Google account on your invitation.' : '')
    if (response.status === 409) {
      message.textContent = 'This entry changed. Cancel and refresh the trip before editing again.'
      return
    }
    if (response.status === 400) {
      message.textContent = 'Check the day, time and other fields, then try again.'
      return
    }
    if (!response.ok) throw new Error()
    const result = await response.json()
    if (version !== generation) return
    if (route === 'login') return location.assign(result.url)
    if (route === 'logout') return forget('Signed out.')
    if (route !== 'session') dialog?.close()
    render(result)
  } catch {
    if (version !== generation) return
    message.textContent = route === 'logout' ? 'Sign-out failed. Reconnect and try again.' :
      'Couldn’t reach Family Nest. Check your connection and try again.'
  } finally {
    busy = false
    $('login').disabled = false
  }
}

function updateFields() {
  const isBooking = booking(plan.kind.value)
  $('code-field').hidden = !isBooking
  plan.day.required = !isBooking || !!plan.time.value
}

function edit(item, kind = 'Plan') {
  editing = item
  $('plan').reset()
  $('editor-title').textContent = item ? 'Edit entry' : booking(kind) ? 'Add reservation' : 'Add plan'
  $('zone').textContent = `(${data.trip.region})`
  plan.day.replaceChildren(new Option('Choose day', ''), ...days().map(day => new Option(readable(day), day)))
  plan.day.value = selected
  plan.kind.value = kind
  if (item) for (const field of plan) if (field.name) field.value = item[field.name]
  $('delete').hidden = !item
  editor.querySelector('.error').textContent = ''
  updateFields()
  editor.showModal()
}

$('login').onclick = () => request('login')
$('logout').onclick = () => request('logout')
$('refresh').onclick = () => request('session')
$('conditions-refresh').onclick = getConditions
$('all').onclick = () => showDays(!$('days').hidden)
$('add').onclick = () => edit(null)
$('add-booking').onclick = () => edit(null, 'Reservation')
plan.kind.onchange = plan.time.oninput = updateFields
$('plan').onsubmit = event => {
  event.preventDefault()
  const input = Object.fromEntries(new FormData(event.target))
  if (!booking(input.kind)) input.confirmation = ''
  selected = input.day || selected
  request('save', { ...input, id: editing?.id ?? 0, version: editing?.version ?? 0 })
}
$('delete').onclick = () => {
  if (confirm('Delete this entry for everyone?')) request('delete', { id: editing.id, version: editing.version })
}
$('check').onclick = () => {
  $('checkin').reset()
  status.querySelector('.error').textContent = ''
  checkin.message.value = self().checkIn?.message || ''
  $('clear').hidden = !self().checkIn
  status.showModal()
}
$('checkin').onsubmit = event => {
  event.preventDefault()
  if (checkin.message.value.trim()) request('check-in', { message: checkin.message.value, hours: +checkin.hours.value })
}
$('clear').onclick = () => request('check-in', { message: '', hours: 1 })
for (const cancel of document.querySelectorAll('.cancel')) cancel.onclick = () => cancel.closest('dialog').close()

$('pdf').onclick = () => window.print()
window.addEventListener('beforeprint', () => {
  if (!data) return
  const tickets = [flightBooking(), ...data.plans.filter(p => booking(p.kind) && !p.day).map(p => planCard(p, true))]
  for (const item of tickets) item.open = true
  $('paper').replaceChildren(...tickets, ...agenda(true, true))
  if (guide) $('paper').append(...paperGuide(data.trip.guide))
})
window.addEventListener('afterprint', () => $('paper').replaceChildren())
window.addEventListener('pagehide', () => forget())
window.addEventListener('pageshow', event => { if (event.persisted) request('session') })
function refresh() {
  if (!data) return
  const now = data.now + Math.floor((Date.now() - syncedAt) / 1000)
  if (now >= data.expires) return forget('Please sign in again.')
  if (data.members.some(m => m.checkIn && m.checkIn.expires <= now)) {
    for (const m of data.members) if (m.checkIn?.expires <= now) delete m.checkIn
    renderMembers()
  }
  const checked = Math.floor(forecastAt / 3600_000)
  if (!document.hidden && (Date.now() - forecastAt >= 600_000 || Math.floor(Date.now() / 3600_000) !== checked)) getConditions()
  if (!document.hidden && !editor.open && !status.open) request('session')
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
setInterval(refresh, 60_000)
request('session')
