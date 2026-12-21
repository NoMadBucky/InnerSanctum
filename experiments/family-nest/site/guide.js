// The map, places and advice come from the private guide. No map SDK,
// third-party tiles, GPS permission or client-side storage are needed.
export function el(tag, cls, ...children) {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  item.append(...children)
  return item
}

export function reservation(title, label, ...info) {
  return el('details', 'booking', el('summary', '', el('strong', '', title), el('span', '', label)), ...info)
}

function links(entries) {
  const row = el('div', 'links')
  for (const [name, url] of entries) {
    const phone = /^tel:\+\d{10,15}$/.test(url)
    if (!phone && !url?.startsWith('https://')) continue
    const link = el('a', '', phone ? name : `${name} ↗`)
    link.href = url
    if (!phone) link.target = '_blank'
    link.rel = 'noreferrer'
    row.append(link)
  }
  return row
}

function notes(sections, printing = false) {
  return sections.map(({ title, subtitle, text, links: urls }) => {
    const item = reservation(title, subtitle, el('p', '', text), links(urls))
    item.open = printing
    return item
  })
}

function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  node.append(...children)
  return node
}

const zone = 'Pacific/Honolulu'
const stamp = at => new Date(at).toLocaleString('en-US',
  { month: 'short', day: 'numeric', timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
const dateAt = at => new Date(at).toLocaleDateString('sv-SE', { timeZone: zone })
const feet = range => `${range.replace('-', '–')} ft`
const recent = (reading, now, hours) => reading && now >= Date.parse(reading.at) &&
  now - Date.parse(reading.at) < hours * 3600_000

// Use the appropriate half of the bulletin's first period. After midnight
// in Hawaiʻi, the AM column under "Tonight" still belongs to that night.
export function shoreForecast(surf, shore, now) {
  const row = surf?.rows.find(r => r[0] === shore)
  if (!row || now - Date.parse(surf.issued) >= 18 * 3600_000) return
  const sameDay = dateAt(surf.issued) === dateAt(now)
  const pm = new Date(now).getUTCHours() >= 22 || new Date(now).getUTCHours() < 10
  const night = surf.days[0] === 'Tonight'
  if ((night && sameDay !== pm) || (!night && !sameDay)) return
  const index = night ? Number(!sameDay) : Number(pm)
  if (surf.times[index] !== (pm ? 'PM' : 'AM')) return
  const day = new Date(now).toLocaleDateString('en-US', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' })
  return { value: feet(row[index + 1]), period: `${day} · ${surf.times[index]}` }
}

function island(map, choose) {
  const chart = svg('svg', { viewBox: '0 0 560 465', class: 'island', role: choose ? 'group' : 'img',
    'aria-label': `${map.name} · coastal areas` })
  chart.append(svg('path', { class: 'shallows', d: map.outline }),
    svg('path', { class: 'land', d: map.outline }),
    svg('path', { class: 'compass', d: 'M43 41L54 76 43 69 32 76Z' }),
    svg('text', { x: 43, y: 34, class: 'north' }, 'N'))
  for (const [x, y] of [[51, 217], [382, 49], [445, 390], [444, 402], [92, 96]]) {
    chart.append(svg('path', { class: 'ripple', d: `M${x} ${y}q7 7 14 0q7 7 14 0q7 7 14 0` }))
  }
  const heading = svg('text', { x: 264, y: 214, class: 'coast-title' })
  const value = svg('text', { x: 264, y: 264, class: 'coast-value' }, map.name)
  const period = svg('text', { x: 264, y: 294, class: 'coast-period' })
  chart.append(svg('path', { class: 'ridge', d: 'M211 186l30-23 12 8 20-21 12 13 9-4 23 27M239 186l20-21m15-14 2 16 11 10' }),
    heading, value, period)
  const labels = map.areas.map(area => {
    const [x, y] = area.label
    const [px, py] = area.spots[0].xy
    const leader = svg('g', { class: 'leader' },
      svg('line', { x1: px, y1: py, x2: x, y2: y }),
      svg('circle', { cx: px, cy: py, r: 5 }))
    const label = svg('g', { class: 'map-label' },
      svg('rect', { x: x - 52, y: y - 34, width: 104, height: 68, fill: 'transparent' }),
      svg('rect', { x: x - 52, y: y - 21, width: 104, height: 42, rx: 21, class: 'label-bg' }),
      svg('text', { x, y: y + 7 }, area.name))
    if (choose) {
      label.setAttribute('role', 'button')
      label.setAttribute('tabindex', 0)
      label.setAttribute('aria-label', area.name)
      leader.onclick = label.onclick = () => choose(area.spots[0])
      label.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          choose(area.spots[0])
        }
      }
    }
    chart.append(leader, label)
    return { label, leader }
  })
  const pin = svg('circle', { class: 'pin', r: 9 })
  if (choose) chart.append(pin)
  function select(area, spot, outlook) {
    const [x, y] = spot.xy
    labels.forEach(({ label, leader }, i) => {
      const active = map.areas[i] === area
      label.setAttribute('aria-pressed', active)
      leader.classList.toggle('active', active)
      const line = leader.firstChild
      const [px, py] = active ? spot.xy : map.areas[i].spots[0].xy
      line.setAttribute('x1', px)
      line.setAttribute('y1', py)
    })
    pin.setAttribute('cx', x)
    pin.setAttribute('cy', y)
    heading.textContent = outlook ? `${area.shore} forecast` : `${area.shore} shore`
    value.textContent = outlook?.value || map.name
    period.textContent = outlook?.period || ''
  }
  return { chart, select }
}

function readings(area, spot, report, now) {
  const observation = report.observations?.[spot.observer]
  const wind = area.wind.map(id => report.wind?.[id]).find(item => recent(item, now, 2))
  const rows = []
  if (recent(observation, now, 24)) {
    const { at, direction, seconds } = observation
    const when = dateAt(now) !== dateAt(at) ? 'Yesterday · ' : ''
    rows.push(el('div', '', el('strong', '', `${spot.reportAt} surf · ${feet(observation.feet)} ${direction} at ${seconds} s`),
      el('small', '', `${when}Observed ${stamp(at)}`)))
  } else rows.push(el('div', '', 'No recent beach observation here.'))
  if (wind) {
    const direction = wind.degrees === null || wind.speed === 0 ? '' :
      ` from ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(wind.degrees / 45) % 8]}`
    const gust = wind.gust > wind.speed ? `, gusts ${wind.gust} kt` : ''
    rows.push(el('div', '', el('strong', '', `Wind · ${wind.speed} kt${direction}${gust}`),
      el('small', '', `${wind.name} station · ${stamp(wind.at)}`)))
  } else rows.push(el('div', '', 'No recent wind reading nearby.'))
  const tide = report.tides?.[area.tide]
  const next = tide?.events.find(e => Date.parse(e.at) > now)
  if (next) {
    rows.push(el('div', 'tide', el('strong', '', `${tide.name} · ${next.high ? 'High' : 'Low'} tide ${next.feet.toFixed(1)} ft`),
      el('small', '', `NOAA prediction · ${stamp(next.at)} · MLLW`)))
  }
  return el('div', 'readings', ...rows)
}

// The saved high/low calendar is independent of the live report. Changing
// this date must never change the time attached to a wind or surf reading.
function tideCalendar({ first, last, stations }) {
  const input = el('input', '')
  input.type = 'date'
  input.min = first
  input.max = last
  const today = dateAt(Date.now())
  input.value = today >= first && today <= last ? today : first
  const table = el('div', 'tide-events')
  const title = el('strong', ''), subtitle = el('span', '')
  const card = el('details', 'booking tide-calendar', el('summary', '', title, subtitle),
    el('label', '', 'Tide date in Hawaiʻi', input), table,
    el('small', '', 'Saved NOAA predictions in feet above or below mean lower low water. This date applies only to tides.'))
  let station
  function show() {
    const entries = station.days[input.value] || []
    table.replaceChildren(...entries.map(([time, type, height]) => {
      const hour = +time.slice(0, 2)
      return el('div', '', el('strong', '', `${hour % 12 || 12}:${time.slice(3)} ${hour >= 12 ? 'PM' : 'AM'}`),
        el('span', '', `${type === 'H' ? 'High' : 'Low'} · ${height.toFixed(1)} ft`))
    }))
    if (!entries.length) table.textContent = 'Choose a date within the saved range.'
  }
  input.onchange = show
  function select(id) {
    station = stations[id]
    card.hidden = !station
    if (station) {
      title.textContent = `${station.name} tide calendar`
      const format = date => new Date(date).toLocaleDateString('en-US',
        { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
      subtitle.textContent = `Saved for offline use · ${format(first)} – ${format(last)}`
      show()
    }
  }
  return { card, select }
}

function forecasts(guide, { weather, surf, checked }) {
  const content = []
  if (surf) {
    const table = el('table', 'waves')
    table.append(el('caption', '', `NWS forecast · Wave faces in feet · ${stamp(surf.issued)}`))
    const days = surf.days.map(day => el('th', '', day))
    for (const th of days) th.colSpan = 2
    if (dateAt(checked) !== dateAt(surf.issued)) days[0].textContent = surf.days[0] === 'Tonight' ? 'Overnight' : 'Yesterday'
    table.append(el('thead', '', el('tr', '', el('th', ''), ...days),
      el('tr', '', el('th', '', 'Shore'), ...surf.times.map(time => el('th', '', time)))))
    table.append(el('tbody', '', ...surf.rows.map(([shore, ...values]) =>
      el('tr', '', el('th', '', shore), ...values.map(value => el('td', '', value))))))
    content.push(table)
    if (surf.discussion) content.push(reservation('NWS swell outlook', 'Hawaiian Islands', el('p', '', surf.discussion)))
  } else content.push(el('p', '', 'Surf forecast unavailable. Check the NWS report below.'))
  content.push(el('div', 'eyebrow', guide.area))
  if (weather) {
    for (const period of weather.periods) {
      content.push(el('p', '', el('strong', '', `${period.name}. `), period.detailedForecast))
    }
    content.push(el('small', '', `NWS weather · Issued ${stamp(weather.issued)}`))
  } else content.push(el('p', '', 'Weather unavailable. Check the weather link below.'))
  return content
}

export function guideView(guide) {
  const { map } = guide
  const warnings = el('div', 'warnings')
  warnings.setAttribute('role', 'status')
  const conditions = el('div', 'forecasts')
  const spotInfo = el('div', 'spot-info')
  spotInfo.setAttribute('aria-live', 'polite')
  const picker = el('select', 'spot-picker')
  picker.setAttribute('aria-label', 'Choose a beach or break')
  const calendar = guide.calendar && tideCalendar(guide.calendar)
  const choices = []
  for (const area of map.areas) {
    const group = el('optgroup', '')
    group.label = `${area.shore} · ${area.name}`
    for (const spot of area.spots) {
      group.append(new Option(spot.name, String(choices.length)))
      choices.push({ area, spot })
    }
    picker.append(group)
  }
  let report
  const { chart, select } = island(map, spot => {
    picker.value = String(choices.findIndex(c => c.spot === spot))
    showSpot()
  })
  function showSpot() {
    const { area, spot } = choices[picker.value]
    const outlook = shoreForecast(report?.surf, area.shore, report?.checked)
    select(area, spot, outlook)
    calendar?.select(area.tide)
    const details = [el('p', '', spot.note)]
    if (report) {
      details.push(readings(area, spot, report, report.checked))
      const region = outlook ? `${area.shore}-facing shores: ${outlook.value} · ${outlook.period} HST. ` : ''
      details.push(el('small', '', `${region}Beach reports are snapshots. Conditions vary within each bay.`))
    }
    const urls = [[spot.url.startsWith('https://safebeachday.com/') ? 'Beach hazards' : 'Spot guide', spot.url]]
    if (spot.hazard && spot.hazard !== spot.url) urls.push(['Beach hazards', spot.hazard])
    urls.push(['Tide chart', `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${area.tide}`],
      ['Water quality', guide.waterQuality])
    spotInfo.replaceChildren(...details, links(urls))
    for (const tr of conditions.querySelectorAll('tbody tr')) tr.classList.toggle('selected', tr.firstChild.textContent === area.shore)
  }
  function update(next, message) {
    report = next
    const notices = report ? [...(report.alerts || []), ...(report.surf?.notices || [])] : []
    if (report && !report.alerts) notices.unshift('Alerts unavailable. Check NWS warnings before heading out.')
    warnings.replaceChildren(...notices.map(text => el('p', 'warning', text)),
      report ? el('small', '', `NWS & NOAA · Checked ${stamp(report.checked)}`) : el('small', '', message))
    if (notices.length) warnings.append(links([['Check NWS warnings', 'https://www.weather.gov/hfo/watchwarn']]))
    conditions.replaceChildren(...(report ? forecasts(guide, report) : []))
    showSpot()
  }
  picker.onchange = showSpot
  const body = el('div', 'panel guide-body', warnings, chart,
    el('p', 'caption', 'Tap an area or choose a spot. Forecasts cover a whole shore. Dots show approximate locations.'),
    picker, spotInfo, calendar?.card || '', el('p', 'safety', guide.safety), ...notes(guide.surfGuides), conditions, links(guide.links))
  if (guide.sections.length) {
    const rides = el('h3', '', 'Getting around')
    rides.id = 'getting-around'
    const jump = el('a', '', 'Rides & hiking ↓')
    jump.href = '#getting-around'
    warnings.before(el('div', 'guide-heading', el('h3', '', 'Surf map'), jump))
    body.append(rides, ...notes(guide.sections))
  }
  update(null, 'Checking the National Weather Service…')
  return { body, update }
}

// Keep printed copies useful offline. Readings, warnings and check-ins
// expire; the map and direct links to the sources travel with the family.
export function paperGuide(guide) {
  const map = guide.map
  const first = el('section', 'paper-guide', el('h2', '', `${map.name} surf map`),
    island(map).chart, el('p', 'safety', guide.safety), links(guide.links), ...notes(guide.surfGuides, true))
  const index = el('section', 'paper-guide', el('h2', '', 'Beaches & breaks'),
    el('p', '', 'Approximate locations for orientation. Check access, lifeguard coverage and current conditions before leaving.'))
  if (!guide.sections.length) {
    for (const area of map.areas) {
      const { name, shore, spots } = area
      const group = reservation(name, `${shore} shore`, el('p', '', spots[0].note),
        links(spots.map(s => [s.name, s.url])))
      group.open = true
      index.append(group)
    }
    return [first, index]
  }
  for (const shore of ['North', 'East', 'South', 'West']) {
    const places = map.areas.filter(a => a.shore === shore).flatMap(a => a.spots.map(s => [s.name, s.url]))
    index.append(el('h3', '', `${shore} shore`), links(places))
  }
  index.append(el('h2', '', 'Getting around'), ...notes(guide.sections, true))
  return [first, index]
}
