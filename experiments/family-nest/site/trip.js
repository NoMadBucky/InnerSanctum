import { el, guideView, paperGuide, reservation, placeCard } from './guide.js?v=swell1a'
import { dayEntries, nextEvent, planClock, scheduleEntries, tripDay, islandIdeas } from './itinerary.js?v=swell1'
import { chatView } from './chat.js?v=swell1a'
import { familyMap } from './family-map.js?v=swell1a'
import { familyAlbumView } from './album.js?v=swell1a'
import { games } from './games.js?v=swell1'
import { svg } from './atlas.js?v=swell1a'

const $ = id => document.getElementById(id)
const gate = $('gate'), page = $('trip'), editor = $('editor'), status = $('status')
const plan = $('plan').elements, checkin = $('checkin').elements
const dayLength = 86400_000
let data, selected, editing, expiry, syncedAt, busy, generation = 0, forecastAt = 0, guide, chat
let download, downloadUrl, family, play, album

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
const wallTime = time => new Date(`2000-01-01T${time}Z`).toLocaleTimeString('en-US',
  { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' })
const today = () => {
  const day = tripDay(data)
  return day < data.trip.start ? data.trip.start : day > data.through ? data.through : day
}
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

function journey({ label, legs }, printing) {
  const { departs } = legs[0], { arrives } = legs.at(-1)
  const start = departs.slice(0, 10)
  const card = el('article', 'flight panel')
  const heading = el('div', '',
    el('div', 'flight-head', el('h3', '', label), el('span', '', duration(departs, arrives))),
    el('div', 'caption', `${data.trip.flights.airline} · Local airport times`))
  const details = el('div', 'legs')
  if (printing || legs.length === 1) card.append(heading, details)
  else {
    const overview = el('div', 'leg', legEnd(legs[0].from, departs, start),
      el('div', 'route', `${legs.length - 1} change${legs.length > 2 ? 's' : ''}`, el('span', 'line', '✈')),
      legEnd(legs.at(-1).to, arrives, start))
    const toggle = el('summary', '', el('span', 'closed-label', `See all ${legs.length} flights`),
      el('span', 'open-label', 'Hide flights'))
    card.append(heading, overview, el('details', 'flight-details', toggle, details))
  }
  legs.forEach(({ from, to, flight, departs, arrives, note }, i) => {
    if (i) {
      const gap = duration(legs[i - 1].arrives, departs)
      const tight = Date.parse(departs) - Date.parse(legs[i - 1].arrives) < 3600_000
      details.append(el('div', tight ? 'connection tight' : 'connection',
        el('span', '', `Change planes in ${data.trip.airports[from].city} · ${gap}`)))
    }
    details.append(el('div', 'leg', legEnd(from, departs, start),
      el('div', 'route', flight, el('span', 'line', '✈')), legEnd(to, arrives, start)))
    if (note) details.append(el('p', 'note', note))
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
      navigate('itinerary')
      showDays(true)
      for (const detail of $('agenda').querySelectorAll('.flight-details')) detail.open = true
      $('itinerary').scrollIntoView()
    }))
}

function planCard(item, sidebar = false) {
  const { kind, title, day, time } = item
  const label = kind === 'Pending' ? 'Details pending' : kind
  const when = [sidebar && day && readable(day), time && wallTime(time),
    time && sidebar && planClock(data.trip, day).label].filter(Boolean).join(' · ')
  const heading = [label, when].filter(Boolean).join(' · ')
  const card = sidebar ? reservation(title, heading) :
    el('article', 'plan panel', el('div', 'eyebrow', heading), el('h3', '', title))
  if (kind === 'Pending') card.classList.add('pending')
  appendDetails(card, item, sidebar)
  return card
}

function appendDetails(card, item, sidebar) {
  const { day, title, place, notes, confirmation: code } = item
  if (place) {
    const link = el('a', 'place', `${place} ↗`)
    link.href = `https://maps.apple.com/?q=${encodeURIComponent(place)}`
    link.rel = 'noreferrer'
    link.target = '_blank'
    card.append(link)
  }
  if (notes) card.append(el('p', 'notes', notes))
  if (code) card.append(confirmation(code))
  const controls = el('div', 'entry-actions', button('Edit', () => edit(item)))
  if (!sidebar && item.id === data.passPlanId) controls.append(button('Get passes', () => {
    navigate('bookings')
    $('save-passes').focus()
  }))
  if (!sidebar) controls.append(button('Discuss', () => {
    // Prepare a topic only. Keep notes, addresses and codes out of the draft.
    const topic = `${readable(day)} · ${title}: `
    const draft = $('draft')
    navigate('chat')
    if (!draft.value && $('replying').hidden) draft.value = topic
    draft.focus()
  }))
  card.append(controls)
}

function scheduleRow({ plan, leg, at, arrival }) {
  if (leg) {
    const code = arrival ? leg.to : leg.from
    const airport = data.trip.airports[code]
    return el('article', 'schedule-row flight-stop',
      el('div', 'schedule-time', el('strong', '', clock(at, airport.zone)),
        el('small', '', `${leg.flight} · ${leg.from} → ${leg.to}`)),
      el('h3', '', `${arrival ? 'Arrive in' : 'Depart'} ${airport.city}`))
  }
  const details = el('details', 'schedule-row plan',
    el('summary', '', el('div', 'schedule-time', el('strong', '', plan.time ? wallTime(plan.time) : 'Time not set'),
      el('small', '', plan.kind === 'Pending' ? 'Details pending' : plan.kind)), el('h3', '', plan.title)))
  details.dataset.id = plan.id
  appendDetails(details, plan, false)
  return details
}

function showSchedule() {
  const list = $('timeline'), dates = days(), index = dates.indexOf(selected)
  const sameDay = list.dataset.day === selected
  const open = new Set([...list.querySelectorAll('details[open]')].map(node => node.dataset.id))
  const rows = scheduleEntries(data, selected)
  $('schedule-title').textContent = `Schedule · Day ${index + 1} of ${dates.length}`
  $('schedule-date').value = selected
  $('previous-day').disabled = index === 0
  $('next-day').disabled = index === dates.length - 1
  $('schedule-today').hidden = $('today').hidden
  $('schedule-ideas').hidden = !hasIdeas()
  const local = planClock(data.trip, selected).label
  $('schedule-zone').textContent = `${local} time` + (rows.some(r => r.leg) ? ' · Flights in airport local time' : '')
  list.replaceChildren(...rows.map(scheduleRow))
  if (!rows.length) list.append(el('p', '', 'No plans yet.'),
    button('Explore the island guide →', () => navigate('guide')))
  list.dataset.day = selected
  if (!sameDay) list.scrollTop = 0
  else for (const item of list.querySelectorAll('details')) item.open = open.has(item.dataset.id)
}

const hasIdeas = () => data.trip.guide?.map?.name === 'Kauaʻi' && data.trip.guide.nearby
function showIdeas(day, coast) {
  const dialog = $('ideas'), region = $('idea-area'), content = $('suggestions')
  const time = m => wallTime(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  const current = { ...data, now: data.now + (Date.now() - syncedAt) / 1000 }
  const { area, areas, trivia, source, note, ideas } = islandIdeas(current, day, coast)
  if (!trivia) return
  $('ideas-day').textContent = `${readable(day, { weekday: 'short', month: 'short', day: 'numeric' })} · ${source}`
  region.replaceChildren(...areas.map(a => new Option(a, a)))
  region.value = area
  region.onchange = () => showIdeas(day, region.value)
  content.replaceChildren(el('details', 'trivia', el('summary', '', 'Island trivia · ', trivia[0]), el('p', '', trivia[1])))
  content.append(button('Play Kauaʻi Stories →', () => { dialog.close(); play.open(area) }))
  if (note) content.append(el('p', '', note))
  else {
    content.append(el('p', 'caption', 'Possible windows in Hawaiʻi time, based on plan starts. Check end times, driving, access and holiday hours.'))
    for (const { place, minutes, from, to } of ideas.slice(0, 3)) {
      const card = placeCard(place)
      card.prepend(el('strong', 'idea-time', `${time(from)}–${time(to)} · ~${minutes} min stop`))
      card.append(button('Draft a plan', () => {
        dialog.close()
        edit(null)
        plan.day.value = day
        plan.title.value = place.name
        plan.place.value = place.where
        updateFields()
      }))
      content.append(card)
    }
  }
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function renderDays() {
  const list = $('days')
  const current = tripDay(data)
  list.replaceChildren()
  const format = { weekday: 'long', month: 'short', day: 'numeric' }
  $('schedule-date').replaceChildren(...days().map(d => new Option(readable(d, format), d)))
  for (const day of days()) {
    const choice = button('', () => {
      selected = day
      showDays(false)
    })
    choice.append(el('span', '', readable(day, { weekday: 'short' })), el('strong', '', day.slice(-2)),
      el('span', '', readable(day, { month: 'short' })))
    choice.dataset.day = day
    const count = dayEntries(data, day, false).length
    choice.classList.toggle('scheduled', count > 0)
    choice.setAttribute('aria-label', fullDay(day) + (count ? `, ${count} scheduled` : ''))
    if (day === current) choice.setAttribute('aria-current', 'date')
    list.append(choice)
  }
  showDays(list.hidden)
}

function showDays(all) {
  $('all').textContent = all ? 'By day' : 'All days'
  $('all').setAttribute('aria-pressed', all)
  $('days').hidden = all
  $('today').hidden = tripDay(data) !== today() || (!all && today() === selected)
  renderClock()
  for (const choice of $('days').children) {
    const active = choice.dataset.day === selected
    choice.setAttribute('aria-pressed', active)
    if (active && !all) {
      const box = choice.getBoundingClientRect(), list = $('days').getBoundingClientRect()
      if (box.left < list.left || box.right > list.right) $('days').scrollLeft += box.left - list.left - 28
    }
  }
  const expanded = new Set(Array.from($('agenda').querySelectorAll('.flight:has(details[open])'), node => node.dataset.key))
  $('agenda').replaceChildren(...agenda(all))
  for (const detail of $('agenda').querySelectorAll('.flight-details')) {
    if (expanded.has(detail.closest('.flight').dataset.key)) detail.open = true
  }
  if (page.dataset.view === 'day-map') showSchedule()
}

function agenda(all, printing = false) {
  const results = []
  for (const day of all ? days() : [selected]) {
    const title = el('div', 'day-title', fullDay(day))
    if (!printing && !all && hasIdeas()) title.append(button('Island ideas', () => showIdeas(day, guide?.selectedArea())))
    const items = []
    let previousPlan = false
    for (const entry of dayEntries(data, day, all)) {
      if (entry.start && entry.start !== day) items.push(el('p', 'caption', `Overnight flight from ${readable(entry.start)}`))
      if (entry.plan && !previousPlan) {
        const caption = `Plans in ${planClock(data.trip, day).label} local time`
        if (!printing) items.push(el('p', 'caption', caption))
        else if (!title.childElementCount) title.append(el('small', '', caption))
      }
      previousPlan = Boolean(entry.plan)
      const card = entry.plan ? planCard(entry.plan) : journey(entry.journey, printing)
      card.dataset.key = entry.key
      card.tabIndex = -1
      items.push(card)
    }
    if (!items.length && printing) continue
    if (!items.length) {
      const empty = el('div', 'empty panel', 'No plans for this day yet.')
      if (data.trip.guide) empty.append(button('Explore the island guide →', () => navigate('guide')))
      items.push(empty)
    }
    results.push(title, ...items)
  }
  return results
}

function renderClock() {
  const city = !$('days').hidden && data.trip.dayZones?.[selected]
  const now = data.now * 1000 + Date.now() - syncedAt
  $('local-time').replaceChildren(el('small', '', `${city?.label || data.trip.destination} now`),
    el('strong', '', clock(now, city?.zone || data.trip.zone)))
}

function renderUpcoming() {
  const now = data.now * 1000 + Date.now() - syncedAt
  const event = nextEvent(data, now)
  renderClock()
  $('next').hidden = !event
  if (!event) return
  const { plan, leg, airborne, instant, zone } = event
  const day = readable(plan ? plan.day : instant, { weekday: 'short', month: 'short', day: 'numeric' })
  const when = plan ? `${wallTime(plan.time)} · ${planClock(data.trip, plan.day).label}` : clock(instant, zone)
  $('next-when').replaceChildren(`${airborne ? 'Scheduled arrival' : 'Up next'} · ${day} `, el('span', '', when))
  $('next-title').textContent = plan ? plan.title : `${leg.from} → ${leg.to} · ${leg.flight}`
}

$('next').onclick = () => {
  const event = nextEvent(data, data.now * 1000 + Date.now() - syncedAt)
  if (!event) return renderUpcoming()
  selected = event.day
  showDays(false)
  const card = $('agenda').querySelector(`[data-key="${event.key}"]`)
  const legs = card.querySelector('details')
  if (legs) legs.open = true
  card.focus({ preventScroll: true })
  card.scrollIntoView({ block: 'start' })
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

// Only section names go in history. Selecting a date or opening a booking
// never adds the itinerary, a confirmation or a person's name to the URL.
function navigate(view, push = true) {
  if (!data) return
  if (!['bookings', 'guide', 'day-map', 'chat', 'family-panel'].includes(view) ||
      (view === 'guide' && !data.trip.guide) || (view === 'day-map' && $('day-map-link').hidden)) view = 'itinerary'
  if (push && location.hash !== `#${view}`) history.pushState(null, '', `#${view}`)
  guide?.closeTour()
  play?.close()
  album?.close()
  $('ideas').close()
  page.dataset.view = view
  for (const link of $('sections').children) {
    if (link.hash === `#${view}`) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  if (view === 'guide' || view === 'day-map') openGuide()
  guide?.schedule(view === 'day-map')
  if (view === 'day-map') showDays(false)
  chat.show(view === 'chat')
  family?.show(view === 'family-panel')
  if (view === 'itinerary') showDays($('days').hidden)
  if (push) $(view).focus({ preventScroll: true })
  if (location.hash === '#getting-around' && $('getting-around')) $('getting-around').scrollIntoView()
  else window.scrollTo(0, 0)
}

for (const link of $('sections').children) link.onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate(link.hash.slice(1))
}
const fromHash = () => navigate(location.hash === '#getting-around' ? 'guide' : location.hash.slice(1), false)
window.addEventListener('hashchange', fromHash)

function openGuide() {
  if (!guide) {
    guide = guideView(data.trip.guide, async () => {
      const response = await post('terrain', {})
      if (!response.ok) throw new Error('Terrain unavailable')
      return response.json()
    }, undefined, play)
    $('resources').replaceChildren(guide.body)
    $('conditions-refresh').disabled = false
    getConditions()
  } else if (forecastDue()) getConditions()
}

function forecastDue() {
  const hour = 3600_000
  return Date.now() - forecastAt >= 600_000 || Math.floor(Date.now() / hour) !== Math.floor(forecastAt / hour)
}

function clearDownload() {
  download = null
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = null
  $('save-passes').disabled = false
  $('pass-status').textContent = ''
}

$('save-passes').onclick = async () => {
  if (!data?.passPlanId || download) return
  clearDownload()
  const request = download = { id: data.passPlanId }
  $('save-passes').disabled = true
  $('pass-status').textContent = 'Preparing your PDF…'
  try {
    const res = await post('passes', request)
    if (request !== download) return
    if (res.status === 401) return forget('Please sign in again.')
    if (!res.ok || res.headers.get('content-type') !== 'application/pdf') throw new Error()
    const pdf = await res.blob()
    if (request !== download) return
    const link = document.createElement('a')
    const url = downloadUrl = URL.createObjectURL(pdf)
    link.href = url
    link.download = 'trip-passes.pdf'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => { if (url === downloadUrl) { URL.revokeObjectURL(url); downloadUrl = null } }, 60_000)
    $('pass-status').textContent = 'Check Downloads or save to Files. Keep the PDF private.'
  } catch {
    if (request === download) $('pass-status').textContent = 'Couldn’t get passes. Try again online or use your original tickets.'
  } finally {
    if (request === download) { download = null; $('save-passes').disabled = false }
  }
}

function expandLabel() {
  const open = !$('reservations').querySelector('details:not([open])')
  $('expand').setAttribute('aria-expanded', open)
  $('expand').textContent = open ? 'Close all' : 'Open all'
}

$('expand').onclick = () => {
  const open = $('expand').getAttribute('aria-expanded') === 'false'
  for (const card of $('reservations').children) card.open = open
  expandLabel()
}
$('reservations').addEventListener('toggle', expandLabel, true)

function renderBookings() {
  const open = new Set(Array.from($('reservations').querySelectorAll('[open]'), node => node.dataset.key))
  const cards = [flightBooking()]
  cards[0].dataset.key = 'flights'
  for (const item of data.plans.filter(item => booking(item.kind))) {
    const card = planCard(item, true)
    card.dataset.key = String(item.id)
    cards.push(card)
  }
  for (const card of cards) card.open = open.has(card.dataset.key)
  $('reservations').replaceChildren(...cards)
  expandLabel()
  const ticket = data.plans.find(item => item.id === data.passPlanId)
  $('passes').hidden = $('separate-passes').hidden = !ticket
  $('pass-title').textContent = ticket ? `${readable(ticket.day)} · ${ticket.title}` : ''
  if (ticket && !$('pass-status').textContent) $('pass-status').textContent = 'Save before you lose service. For your group only.'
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
    if ((!report.swell && data.trip.guide.map.areas.some(a => a.spots.some(s => s.cell))) ||
        (report.districts && Object.keys(report.districts).length < 5)) forecastAt = started - 9 * 60_000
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
  const first = !data
  const tripChanged = !data || JSON.stringify(data.trip) !== JSON.stringify(next.trip)
  const dayChanged = data && tripDay(data) !== tripDay(next)
  const follow = dayChanged && selected === today()
  const changed = tripChanged || dayChanged || data.passPlanId !== next.passPlanId ||
    JSON.stringify(data.plans) !== JSON.stringify(next.plans)
  if (data?.passPlanId !== next.passPlanId) clearDownload()
  data = next
  clearTimeout(expiry)
  syncedAt = Date.now()
  expiry = setTimeout(() => forget('Please sign in again.'), (data.expires - data.now) * 1000)
  gate.hidden = true
  page.hidden = $('account').hidden = $('sections').hidden = false
  $('alert').textContent = ''
  renderMembers()
  renderUpcoming()
  connection()
  if (first) chat = chatView(data, post, () => forget('Please sign in again.'))
  else chat.update(data.unread)
  family?.update(data.checkRequest, data.now)
  if (!changed) return
  const { trip } = data
  if (!selected || follow) selected = today()
  $('identity').textContent = nameOf(data.me)
  $('family').textContent = `${trip.family} · ${trip.region}`
  $('destination').textContent = trip.destination
  const format = { month: 'short', day: 'numeric', year: 'numeric' }
  $('dates').textContent = `${readable(trip.start, format)} – ${readable(data.through, format)}`
  const home = trip.flights.journeys.at(-1).legs.at(-1)
  $('home').textContent = `Home ${readable(home.arrives, { weekday: 'short', month: 'short', day: 'numeric' })} · ${clock(home.arrives, trip.airports[home.to].zone)}`
  $('guide').hidden = $('guide-link').hidden = !trip.guide
  $('day-map-link').hidden = !trip.guide?.map.driving
  if (tripChanged) {
    album?.destroy()
    album = data.album ? familyAlbumView(data.me, post, () => forget('Please sign in again.')) : null
    family?.destroy()
    family = data.locationSharing && trip.guide?.map?.driving ?
      familyMap(data, post, () => forget('Please sign in again.'), checks => {
        for (const member of data.members) member.checkIn = checks.find(c => c.person === member.person)
        renderMembers()
      }) : null
    guide?.destroy()
    guide = null
    play?.close()
    play = hasIdeas() ? games(el, svg, open => guide?.hold(open)) : null
    $('guide-title').textContent = trip.guide?.title || ''
    $('resources').replaceChildren()
  }
  renderDays()
  renderBookings()
  if (first || tripChanged) fromHash()
}

function forget(message = '') {
  generation++
  forecastAt = 0
  clearTimeout(expiry)
  clearDownload()
  chat?.destroy()
  album?.destroy()
  album = null
  family?.destroy()
  play?.close()
  play = null
  guide?.destroy()
  data = selected = editing = guide = chat = family = busy = null
  for (const dialog of [editor, status, $('ideas')]) dialog.close()
  $('idea-area').onchange = null
  for (const form of document.forms) form.reset()
  plan.day.replaceChildren()
  delete $('timeline').dataset.day
  for (const id of ['identity', 'family', 'destination', 'dates', 'home', 'days', 'agenda', 'reservations',
    'timeline', 'schedule-date', 'schedule-title', 'schedule-zone', 'ideas-day', 'idea-area', 'suggestions',
    'members', 'updated', 'paper', 'alert', 'zone', 'guide-title', 'resources', 'next-when', 'next-title',
    'local-time', 'pass-title', 'connection']) $(id).replaceChildren()
  $('days').hidden = false
  $('account').hidden = $('sections').hidden = page.hidden = true
  gate.hidden = $('login').disabled = false
  $('notice').textContent = message
}

function post(route, input) {
  // A different tab can change the browser's cookie under an open draft.
  const payload = data?.viewId ? { ...input, viewId: data.viewId } : input
  return fetch(`/blonien/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    keepalive: route === 'locations' && input.action === 'stop',
    cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(route === 'album' ? 40000 : 15000),
  })
}

function connection() {
  if (!data) return
  $('connection').hidden = navigator.onLine
  $('connection').textContent = navigator.onLine ? '' :
    `Offline · Last trip update ${clock(data.now * 1000, data.trip.zone)}. Keep this tab open. Reconnect to save edits or send messages.`
}

window.addEventListener('offline', connection)
window.addEventListener('online', () => {
  connection()
  refresh()
  if (page.dataset.view === 'chat') chat?.show(true)
})

async function request(route, input = {}) {
  if (busy && route !== 'logout' && (busy !== 'session' || route === 'session')) return
  busy = route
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
      message.textContent = 'Someone else changed this entry. Your edits haven’t been saved. Copy anything you want to keep before loading the latest version.'
      $('reload-entry').hidden = false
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
    if (route === 'save') selected = input.day || selected
    if (route !== 'session') dialog?.close()
    render(result)
    return result
  } catch {
    if (version !== generation) return
    message.textContent = route === 'logout' ? 'Sign-out failed. Reconnect and try again.' :
      'Couldn’t reach Family Nest. Check your connection and try again.'
  } finally {
    if (version === generation) {
      busy = null
      $('login').disabled = false
    }
  }
}

function updateFields() {
  const isBooking = booking(plan.kind.value)
  $('zone').textContent = plan.day.value ? `(${planClock(data.trip, plan.day.value).label})` : ''
  $('code-field').hidden = !isBooking
  plan.day.required = !isBooking || !!plan.time.value
  $('pass-warning').hidden = !editing || editing.id !== data.passPlanId ||
    (plan.kind.value === editing.kind && plan.confirmation.value.trim() === editing.confirmation && plan.day.value === editing.day)
}

function edit(item, kind = 'Plan') {
  editing = item
  $('plan').reset()
  $('editor-title').textContent = item ? 'Edit entry' : booking(kind) ? 'Add reservation' : 'Add plan'
  plan.day.replaceChildren(new Option('Choose day', ''), ...days().map(day => new Option(readable(day), day)))
  plan.day.value = selected
  plan.kind.value = kind
  if (item) for (const field of plan) if (field.name) field.value = item[field.name]
  $('delete').hidden = !item || !admin()
  $('reload-entry').hidden = true
  editor.querySelector('.error').textContent = ''
  updateFields()
  if (!editor.open) editor.showModal()
  else plan.title.focus()
}

$('login').onclick = () => request('login')
$('logout').onclick = () => { family?.stop(); request('logout') }
$('refresh').onclick = () => request('session')
$('check-prompt').onclick = () => navigate('family-panel')
$('conditions-refresh').onclick = getConditions
$('all').onclick = () => showDays(!$('days').hidden)
$('today').onclick = () => { selected = today(); showDays(false) }
$('add').onclick = () => edit(null)
$('schedule-add').onclick = () => edit(null)
$('schedule-ideas').onclick = () => showIdeas(selected, guide?.selectedArea())
$('schedule-today').onclick = $('today').onclick
$('schedule-date').onchange = event => { selected = event.target.value; showDays(false) }
for (const [id, step] of [['previous-day', -1], ['next-day', 1]]) {
  $(id).onclick = () => {
    const dates = days()
    selected = dates[dates.indexOf(selected) + step] || selected
    showDays(false)
  }
}
$('add-booking').onclick = () => edit(null, 'Reservation')
$('plan').oninput = updateFields
$('reload-entry').onclick = async () => {
  const old = editing
  const result = await request('session')
  if (!result || !editor.open || old !== editing) return
  const current = result.plans.find(p => p.id === old.id)
  if (current) edit(current)
  else {
    $('reload-entry').hidden = true
    editor.querySelector('.error').textContent = 'This entry has been deleted. Copy anything you want to keep before closing.'
  }
}
$('plan').onsubmit = event => {
  event.preventDefault()
  const input = Object.fromEntries(new FormData(event.target))
  if (!booking(input.kind)) input.confirmation = ''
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
  if (data.trip.guide) $('paper').append(...paperGuide(data.trip.guide))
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
  if (!document.hidden && ['guide', 'day-map'].includes(page.dataset.view) && forecastDue()) getConditions()
  if (!document.hidden) renderUpcoming()
  if (!document.hidden && !editor.open && !status.open) request('session')
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refresh()
    if (page.dataset.view === 'chat') chat?.show(true)
  }
})
setInterval(refresh, 60_000)
request('session')
