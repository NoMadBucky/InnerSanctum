import { el, svg, island, options } from './atlas.js?v=swell1a'
import { games } from './games.js?v=swell1'
import { beachWave, dateAt, feet, modelWave, recent, stamp, waveMotion, zone } from './waves.js?v=1'
export { el }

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

function readings(area, spot, report, now) {
  const observation = beachWave(report, spot.observer, now)
  const wind = area.wind.map(id => report.wind?.[id]).find(item => recent(item, now, 2))
  const rows = []
  if (observation) {
    const { value, direction, seconds, when } = observation
    rows.push(el('div', '', el('strong', '', `${spot.reportAt} report · ${value} from ${direction} at ${seconds} s`),
      el('small', '', `Observed · ${when}`)))
  } else rows.push(el('div', '', 'No recent local surf report available.'))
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

function shoreStrip(report, active) {
  const row = el('div', 'shore-strip')
  let period
  for (const shore of ['North', 'East', 'South', 'West']) {
    const forecast = shoreForecast(report?.surf, shore, report?.checked)
    period ||= forecast?.period
    row.append(el('div', shore === active ? 'active' : '', shore, el('strong', '', forecast?.value || '—')))
  }
  return period ? [el('small', '', `NWS surf forecast · ${period} HST`), row] : []
}

function modelCard(model, spot, saved, shared) {
  const wave = modelWave(model, spot)
  if (!wave) return el('p', 'caption', 'No hourly wave estimate for this spot.')
  const offset = spot.offset ? `about ${spot.offset} m from the pin` : 'within 50 m of the pin'
  return el('div', 'wave-card',
    el('small', '', `PacIOOS · ${saved ? 'Saved example' : 'Forecast'} · ${stamp(model.at)}`),
    el('strong', '', `${wave.value} significant height · from ${wave.direction} · ${wave.seconds.toFixed(1)} s peak`),
    el('small', '', `Daily model · ~500 m grid · Point ${offset}.${shared ? ' Shared by multiple spots.' : ''} ` +
      'Breaking surf can differ.'),
    waveMotion(wave, el))
}

const travelTime = r => `${r.minutes.join('–')} min`

function driveCard(driving, spot) {
  const route = driving.routes[spot.drive]
  const text = el('div', 'drive-card',
    el('small', '', `One way from ${driving.start} · estimated`),
    el('strong', '', `${route.miles} mi · ${travelTime(route)} to ${route.stop}`),
    el('div', 'via', route.via))
  if (spot.approach) text.append(el('div', '', spot.approach))
  const urls = []
  if (route.destination) {
    const params = new URLSearchParams({ api: 1, origin: driving.origin.join(','),
      destination: route.destination.join(','), travelmode: 'driving' })
    urls.push(['Directions in Google Maps', `https://www.google.com/maps/dir/?${params}`])
  }
  if (!route.limit && route.more) urls.push(route.more)
  text.append(links(urls), el('small', '', 'No live traffic. Allow extra time for delays, parking, walks and shuttles.'))
  return text
}

function attribution() {
  return links([['Roads © OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'],
    ['USGS 3DEP', 'https://www.usgs.gov/3d-elevation-program'], ['PacIOOS SWAN', 'https://www.pacioos.hawaii.edu/waves/model-kauai/']])
}

function comparison(choices, driving, pick) {
  const source = el('small', '')
  const rows = el('div', 'compare-rows')
  const list = el('details', 'compare', el('summary', '', `Compare ${choices.length} spots`), source,
    el('div', 'compare-row', el('span', '', 'Beach'), el('span', '', 'Model'), el('span', '', 'From · peak'), el('span', '', 'Drive')), rows)
  const buttons = choices.map(({ spot }) => {
    const route = driving.routes[spot.drive]
    const row = el('button', 'compare-row', el('span', '', spot.pinName + (route.limit ? ' *' : '')), el('span', ''), el('span', ''),
      el('span', '', `${route.minutes.join('–')} min`))
    row.type = 'button'
    row.onclick = () => {
      list.open = false
      pick(spot)
    }
    rows.append(row)
    return row
  })
  function update(spot, model, saved, loading) {
    source.textContent = (model ? `${saved ? 'Saved example · ' : ''}PacIOOS ${stamp(model.at)} · Significant wave height. `
      : loading ? 'Loading wave model… ' : 'Wave model unavailable. ') +
      `Drive minutes from ${driving.start} to listed stops. * Check access or closure.`
    choices.forEach(({ spot: target }, i) => {
      const wave = modelWave(model, target)
      const row = buttons[i]
      row.setAttribute('aria-pressed', target === spot)
      row.children[1].textContent = wave?.value || '—'
      row.children[2].textContent = wave ? `${wave.direction} · ${Math.round(wave.seconds)}s` : '—'
    })
  }
  return { list, update }
}

// Public listings are bundled with the guide. A Maps link shares only the
// chosen destination when opened; no GPS, venue lookup or third-party tiles.
export function placeCard(place) {
  const { kind, name, where, hours, special, note, url, phone, more } = place
  const params = new URLSearchParams({ api: 1, query: `${place.query || `${name}, ${where}`}, Kauai, HI` })
  const urls = [['Website', url], ['Map', `https://www.google.com/maps/search/?${params}`]]
  if (phone) urls.push([phone, `tel:+1${phone.replaceAll('-', '')}`])
  if (more) urls.push(more)
  const card = el('article', 'place-card', el('div', 'eyebrow', [kind, place.also].filter(Boolean).join(' · ')),
    el('h4', '', name), el('small', '', where), el('strong', '', hours))
  if (special) card.append(el('div', 'restriction', special))
  card.append(el('p', '', note), links(urls))
  return card
}

function nearbyView(data, beachSelector) {
  const kinds = ['All', 'Coffee', 'Food', 'On land', 'Water']
  const regions = data.pages.flatMap(page => page.sections)
  const regionFor = new Map(regions.flatMap(([name, ids]) => ids.map(id => [id, name])))
  const island = { ...data.island, ids: [...regionFor.keys()] }
  let location = 1, filter = 0, current
  const places = el('div', 'place-list')
  const title = el('h3', '')
  title.setAttribute('aria-live', 'polite')
  const idea = el('p', '')
  const tip = el('div', 'outing', title, idea)
  const water = el('p', 'safety', data.water)
  const scope = options([data.home.name, 'By beach', island.name], 'Where to look', n => { location = n; render() })
  const filters = options(kinds, 'Types of stops', n => { filter = n; render() })
  const back = el('button', 'back-to-filters', '↑ Back to area & filters')
  back.type = 'button'
  back.onclick = () => {
    scope.scrollIntoView({ block: 'start' })
    scope.querySelector('[aria-pressed=true]').focus({ preventScroll: true })
  }
  const panel = el('section', 'nearby', tip, filters, el('small', '', data.note), places, back, links(data.links))
  scope.hidden = panel.hidden = true
  function render() {
    const group = [data.home, data.areas[current.name], island][location]
    scope.select(location)
    beachSelector.hidden = location !== 1
    filters.select(filter)
    title.textContent = group.name
    idea.textContent = group.tips?.[kinds[filter]] || group.tip
    const matches = id => !filter || [data.places[id].kind, data.places[id].also].includes(kinds[filter])
    let visible = group.ids.filter(matches)
    places.replaceChildren()
    let byRegion = location !== 1
    if (!visible.length) {
      places.append(el('p', '', `No ${kinds[filter].toLowerCase()} options listed here. These are in other towns.`))
      visible = island.ids.filter(matches)
      byRegion = true
    }
    let previous = group.name
    for (const id of visible) {
      const item = data.places[id]
      if (item.kind === 'Water' && !water.parentNode) places.append(water)
      const region = regionFor.get(id)
      if (byRegion && region !== previous) places.append(el('h3', '', region))
      previous = region
      places.append(placeCard(item))
    }
    back.hidden = visible.length < 3
  }
  function select(area, follow = false) {
    if (area === current && !follow) return
    if (follow) location = 1
    current = area
    if (!panel.hidden) render()
  }
  function show(open) {
    scope.hidden = panel.hidden = !open
    if (open) render()
    else beachSelector.hidden = false
  }
  function base() {
    location = 0
    filter = 0
  }
  return { panel, scope, select, show, base }
}

export function guideView(guide, loadTerrain, savedModel, tripGames) {
  const { map } = guide
  const warnings = el('div', 'warnings')
  warnings.setAttribute('role', 'status')
  const conditions = el('div', 'forecasts')
  const shores = el('div', 'shore-forecast')
  const sample = el('button', 'example')
  sample.hidden = true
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
  let report, example = false
  const access = el('div', 'access-note')
  const beachSelector = el('div', 'beach-selector', picker, access)
  const nearby = guide.nearby && nearbyView(guide.nearby, beachSelector)
  const beachInfo = el('div', 'beach-info')
  const resources = el('div', 'guide-resources')
  const outlook = el('div', 'outlook', shores)
  const setNearby = nearby && (open => {
    resources.hidden = beachInfo.hidden = outlook.hidden = open
    nearby.show(open)
  })
  const { chart, select, pick, showNearby, schedule, destroy, closeTour, selectedArea, hold } = island(map, spot => {
    picker.value = String(choices.findIndex(c => c.spot === spot))
    showSpot(true)
  }, loadTerrain, setNearby, guide.nearby?.home.name)
  const play = tripGames || (map.name === 'Kauaʻi' && games(el, svg, hold))
  const compare = map.driving && comparison(choices, map.driving, spot => {
    pick(spot, true)
    chart.scrollIntoView({ block: 'start' })
    chart.querySelector('.map-label[aria-pressed=true]')?.focus({ preventScroll: true })
  })
  function showSpot(follow = false) {
    const { area, spot } = choices[picker.value]
    const model = example ? savedModel : report?.swell
    select(area, spot, report, model, example)
    nearby?.select(area, follow)
    const route = map.driving?.routes[spot.drive]
    access.replaceChildren()
    if (route?.limit) {
      access.append(el('p', 'warning', `${spot.pinName} · ${route.limit}`))
      if (route.more) access.append(links([route.more]))
    }
    compare?.update(spot, model, example, report === undefined)
    calendar?.select(area.tide)
    shores.replaceChildren(...shoreStrip(report, area.shore))
    const details = []
    if (report) {
      details.push(readings(area, spot, report, report.checked))
    }
    if (model) details.push(modelCard(model, spot, example, choices.some(c => c.spot !== spot && c.spot.cell === spot.cell)))
    details.push(el('p', '', spot.note))
    const urls = [[spot.url.startsWith('https://safebeachday.com/') ? 'Beach hazards' : 'Spot guide', spot.url]]
    if (spot.hazard && spot.hazard !== spot.url) urls.push(['Beach hazards', spot.hazard])
    urls.push(['Tide chart', `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${area.tide}`],
      ['Water quality', guide.waterQuality])
    details.push(links(urls))
    if (map.driving) details.push(driveCard(map.driving, spot))
    spotInfo.replaceChildren(...details)
    for (const tr of conditions.querySelectorAll('tbody tr')) tr.classList.toggle('selected', tr.firstChild.textContent === area.shore)
  }
  function update(next, message) {
    report = next
    if (report?.swell) example = false
    sample.hidden = next === undefined || !savedModel || Boolean(report?.swell)
    if (!sample.hidden) sample.textContent = example ? 'Hide saved example' : `See saved example · ${stamp(savedModel.at)}`
    const notices = report ? [...(report.alerts || []), ...(report.surf?.notices || [])] : []
    if (report && !report.alerts) notices.unshift('Alerts unavailable. Check NWS warnings before heading out.')
    warnings.replaceChildren(...notices.map(text => el('p', 'warning', text)),
      report ? el('small', '', `Conditions checked ${stamp(report.checked)}`) : el('small', '', message))
    if (notices.length) warnings.append(links([['Check NWS warnings', 'https://www.weather.gov/hfo/watchwarn']]))
    if (!sample.hidden) warnings.append(sample)
    conditions.replaceChildren(...(report ? forecasts(guide, report) : []))
    showSpot()
  }
  sample.onclick = () => {
    example = !example
    sample.textContent = example ? 'Hide saved example' : `See saved example · ${stamp(savedModel.at)}`
    showSpot()
  }
  picker.onchange = () => pick(choices[picker.value].spot)
  beachInfo.append(compare?.list || '', spotInfo, calendar?.card || '')
  resources.append(el('p', 'safety', guide.safety),
    ...notes(guide.surfGuides), conditions, links(guide.links))
  if (map.driving) resources.append(attribution())
  const body = el('div', 'panel guide-body', warnings, chart, nearby?.scope || '', outlook, beachSelector,
    nearby?.panel || '', beachInfo, resources)
  if (guide.sections.length || nearby || play) {
    const heading = el('div', 'guide-heading')
    if (nearby) {
      const shortcut = el('button', '', `${guide.nearby.home.name} outings`)
      shortcut.title = 'Coffee, food & outings near home'
      shortcut.type = 'button'
      shortcut.onclick = () => {
        nearby.base()
        showNearby()
        chart.scrollIntoView({ block: 'start' })
        chart.querySelector('button[aria-pressed=true]').focus({ preventScroll: true })
      }
      heading.append(shortcut)
    } else heading.append(el('h3', '', 'Surf map'))
    if (play) heading.append(play.launch)
    warnings.after(heading)
    if (guide.sections.length) {
      const rides = el('h3', '', 'Getting around')
      rides.id = 'getting-around'
      const jump = el('a', '', 'Rides & hiking ↓')
      jump.href = '#getting-around'
      heading.append(jump)
      body.append(rides, ...notes(guide.sections))
    }
  }
  update(undefined, 'Checking weather and wave conditions…')
  return { body, update, schedule, destroy() { play?.close?.(); destroy() }, closeTour, selectedArea, hold }
}

// Keep printed copies useful offline. Readings, warnings and check-ins
// expire; the map and direct links to the sources travel with the family.
export function paperGuide(guide) {
  const map = guide.map
  const first = el('section', 'paper-guide', el('h2', '', `${map.name} surf map`),
    island(map).chart, el('p', 'safety', guide.safety), links(guide.links), ...notes(guide.surfGuides, true))
  if (map.driving) first.append(attribution())
  const index = el('section', 'paper-guide', el('h2', '', 'Beaches & breaks'),
    el('p', '', 'Approximate locations for orientation. Check access, lifeguard coverage and current conditions before leaving.'))
  const pages = [first, index]
  if (map.driving) pages.push(paperDrives(map))
  if (guide.nearby) pages.push(...paperPlaces(guide.nearby))
  if (!guide.sections.length) {
    for (const area of map.areas) {
      const { name, shore, spots } = area
      const group = reservation(name, `${shore} shore`, el('p', '', spots[0].note),
        links(spots.map(s => [s.name, s.url])))
      group.open = true
      index.append(group)
    }
    return pages
  }
  for (const shore of ['North', 'East', 'South', 'West']) {
    const places = map.areas.filter(a => a.shore === shore).flatMap(a => a.spots.map(s => [s.name, s.url]))
    index.append(el('h3', '', `${shore} shore`), links(places))
  }
  index.append(el('h2', '', 'Getting around'), ...notes(guide.sections, true))
  return pages
}

function paperPlaces(data) {
  return data.pages.map(({ name, sections }) => {
    const page = el('section', 'paper-guide paper-places', el('h2', '', name),
      el('p', '', data.note))
    for (const [heading, ids] of sections) {
      page.append(el('h3', '', heading))
      for (const id of ids) {
        const { name, url, phone, where, hours, note, special } = data.places[id]
        page.append(el('div', 'paper-stop',
          el('div', '', links([[name, url]]), el('span', '', where), phone ? el('span', '', phone) : ''),
          el('div', '', el('strong', '', `${hours}. `), special ? el('span', 'restriction', `${special} `) : '', note)))
      }
    }
    page.append(el('p', 'safety', data.water), links(data.links))
    return page
  })
}

function paperDrives({ areas, driving }) {
  const table = el('table', 'drive-table', el('thead', '', el('tr', '',
    ...['Beach or break', 'Miles', 'Minutes', 'Drive ends at / main roads'].map(v => el('th', '', v)))))
  const rows = el('tbody', '')
  const spots = areas.flatMap(a => a.spots)
  for (const [key, route] of Object.entries(driving.routes)) {
    const names = spots.filter(s => s.drive === key).map(s => s.pinName).join(' · ')
    rows.append(el('tr', '', el('td', '', names), el('td', '', route.miles),
      el('td', '', route.minutes.join('–')), el('td', '', el('strong', '', route.stop + (route.limit ? ' *' : '')),
        el('br', ''), route.via)))
  }
  table.append(rows)
  return el('section', 'paper-guide', el('h2', '', `Drives from ${driving.start}`),
    el('p', '', 'Approximate one-way trips by road. Allow extra time for traffic, parking and walks. * Check access before leaving.'),
    table, el('p', 'safety', driving.note),
    attribution())
}
