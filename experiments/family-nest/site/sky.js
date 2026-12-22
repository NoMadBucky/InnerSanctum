import { recent, stamp } from './waves.js?v=1'
import { weatherBank } from './clouds.js?v=swell1'

// Representative positions within NWS forecast districts, in atlas units.
// Forecasts describe a whole district. The illustrations have no storm
// coordinates, motion vectors or information about individual showers.
const districts = [
  ['HIZ029', 'North', [245, 133], 'HLIH1', 'Hanalei', [299, 126]],
  ['HIZ030', 'East', [370, 222], 'PHLI', 'Līhuʻe', [393, 296]],
  ['HIZ031', 'South', [295, 353], '044HI', 'Lāwaʻi', [270, 355]],
  ['HIZ003', 'Southwest', [149, 263], 'PHBK', 'Kekaha', [68, 255]],
  ['HIZ004', 'Mountains', [262, 243]],
]
const stationNames = { HLIH1: 'Hanalei', PHLI: 'Līhuʻe Airport', '044HI': 'Lāwaʻi NTBG', PHBK: 'Barking Sands' }

// Approximate solar elevation at the island center. Use the instant, never
// the browser's wall clock, the itinerary date or the saved model hour.
function islandSun(now) {
  const d = now / 86400000 - 10957.5 // days since noon UTC on 2000-01-01
  const rad = Math.PI / 180
  const mean = rad * (357.529 + .98560028 * d)
  const longitude = rad * (280.459 + .98564736 * d + 1.915 * Math.sin(mean) + .02 * Math.sin(2 * mean))
  const axis = rad * (23.439 - .00000036 * d)
  const dec = Math.asin(Math.sin(axis) * Math.sin(longitude))
  const ra = Math.atan2(Math.cos(axis) * Math.sin(longitude), Math.cos(longitude))
  const angle = rad * (280.16 + 360.9856235 * d - 159.53) - ra
  const lat = rad * 22.05
  const sun = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(angle)) / rad
  const light = sun < -6 ? 'Night' : sun < 5 ? Math.sin(angle) < 0 ? 'Dawn' : 'Dusk' : 'Day'
  // Compress long shadows near the horizon. Use a cool, fixed key light
  // after dark; we have no lunar observations.
  if (light === 'Night') return { light, east: -.8, south: -.45 }
  const up = Math.max(.65, Math.sin(sun * rad))
  const east = -Math.cos(dec) * Math.sin(angle) / up
  const south = (Math.sin(lat) * Math.cos(dec) * Math.cos(angle) - Math.cos(lat) * Math.sin(dec)) / up
  return { light, east: Math.round(east * 8) / 8, south: Math.round(south * 8) / 8 }
}

export function islandLight(now) {
  return islandSun(now).light
}

export function forecastSummary(text) {
  const temp = text.match(/\b(Highs?|Lows?) (around |near )?(\d{2,3})(?: to (\d{2,3}))?( near the shore| in the valleys)?(?=[., ]|$)/i)
  const chance = text.match(/\bchance of (?:rain|showers|precipitation) (near |around )?(\d{1,3}) percent/i)
  const rain = chance && +chance[2] <= 100 ? `${chance[1] || ''}${chance[2]}%` : ''
  const wet = rain ? +chance[2] > 0 : /\b(showers?|rain|drizzle|thunderstorms?)\b/i.test(text) &&
    !/\bno (?:rain|showers?)\b/i.test(text)
  const clouds = /\b(cloudy|clouds|overcast|partly sunny|fog|haze|cloud cover)\b/i.test(text)
  const breaks = /\b(partly|mostly sunny|mostly clear|sunny|clear)\b/i.test(text)
  const degrees = temp ? `${temp[2] ? '~' : ''}${temp[3]}${temp[4] ? `–${temp[4]}` : ''}°F` : ''
  const temperature = temp ? `${/^high/i.test(temp[1]) ? 'High' : 'Low'} ${degrees}${temp[5] || ''}` : ''
  return { degrees, temperature, wet, clouds, breaks, rain }
}

// A temperature-only station does not displace a district's forecast sky.
// A reported sky is drawn at the station, never across the entire coast.
export function observedSky(reading, now) {
  if (!recent(reading, now, 1.5)) return
  const { cover, description, fahrenheit, at } = reading
  const layers = { OVC: 'Overcast', BKN: 'Broken clouds', SCT: 'Scattered clouds', FEW: 'Few clouds', SKC: 'Clear', CLR: 'Clear' }
  const text = description || layers[cover] || ''
  const wet = /\b(showers?|rain|drizzle)\b/i.test(text)
  const clouds = ['OVC', 'BKN', 'SCT', 'FEW'].includes(cover) || /\b(cloudy|clouds|overcast|fog|mist)\b/i.test(text)
  const breaks = ['SKC', 'CLR', 'SCT', 'FEW'].includes(cover) || /\b(clear|fair|partly|sunny)\b/i.test(text)
  const degrees = Number.isFinite(fahrenheit) ? `${fahrenheit}°F` : ''
  if (text || degrees) return { text, at, degrees, sky: wet || clouds || breaks ? { wet, clouds, breaks } : undefined }
}

// The feed is a sequence of named periods, without start/end timestamps.
// Do not present a previous evening's "Tonight" as this evening's, or
// turn a future period into a current forecast during a coverage gap.
export function districtPeriod(forecast, now, { next = false } = {}) {
  const issued = Date.parse(forecast?.issued)
  if (!(now >= issued && now - issued < 18 * 3600000)) return
  const local = ms => new Date(ms - 10 * 3600000)
  // NWS sometimes publishes the next half-day several hours early. Look
  // it up for the outlook only, keeping the freshness check on real time.
  const target = local(now)
  if (next) {
    const h = target.getUTCHours()
    target.setUTCHours(h < 6 ? 6 : h < 18 ? 18 : 30, 0, 0, 0)
  }
  const hour = target.getUTCHours()
  const night = hour < 6 || hour >= 18
  const day = Math.floor(+target / 86400000)
  const issuedDay = Math.floor(+local(issued) / 86400000)
  const weekday = new Date(+target - (hour < 6 ? 86400000 : 0)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  if (!Array.isArray(forecast.periods)) return
  const index = forecast.periods.slice(0, 3).findIndex(({ name }, i) => {
    if (typeof name !== 'string') return false
    if (name === weekday + (night ? ' Night' : '')) return true
    if (/^(rest of )?tonight$|^overnight$/i.test(name)) {
      const overnight = i === 0 && local(issued).getUTCHours() < 6
      return night && day - Number(hour < 6) === issuedDay - Number(overnight)
    }
    if (day !== issuedDay) return false
    if (/^(early )?this morning$/i.test(name)) return hour < 12
    if (/^this afternoon$/i.test(name)) return hour >= 12 && !night
    return !night && /^(rest of )?today$/i.test(name)
  })
  const period = forecast.periods[index]
  if (typeof period?.detailedForecast !== 'string' || !period.detailedForecast.trim()) return
  return { ...period, ...forecastSummary(period.detailedForecast), issued: forecast.issued, index }
}

function skyIcon(svg, forecast, night) {
  const art = svg('svg', { class: 'sky-icon', viewBox: '0 0 64 56', 'aria-hidden': true })
  const path = (d, fill, attrs = {}) => svg('path', { d, fill, ...attrs })
  const orb = !forecast || forecast.breaks || !(forecast.wet || forecast.clouds)
  if (orb) {
    const sun = svg('g', { transform: forecast?.clouds || forecast?.wet ? 'translate(20 17)' : 'translate(32 26)' })
    if (night) sun.append(path('M5-14A15 15 0 1 0 14 7A14 14 0 0 1 5-14', '#fff5d8'))
    else sun.append(svg('circle', { r: 11, fill: '#ffd167', stroke: '#fff4bf', 'stroke-width': 2 }),
      path('M0-17v2M0 15v2M-17 0h2M15 0h2M-12-12l2 2M10 10l2 2M-12 12l2-2M10-10l2-2', 'none',
        { stroke: '#ffdc79', 'stroke-width': 3, 'stroke-linecap': 'round' }))
    art.append(sun)
  }
  if (forecast?.clouds || forecast?.wet) {
    art.append(path('M16 41a10 10 0 0 1 1-20q5-14 19-9q7 1 11 11q12-1 12 10q-1 8-12 8Z',
      forecast.wet ? '#a0c4dc' : '#c9e4ed', { stroke: '#fff', 'stroke-width': 1.5 }),
    path('M8 32q-1-10 11-10q5-14 18-8q7 2 9 12q5-2 10 3q-11-2-16 6q-9-11-19 0q-4-7-13-3', '#ffffffdb'))
    if (forecast.wet) art.append(path('M19 45l-3 6M30 45l-4 9M41 45l-3 6M51 45l-4 9', 'none',
      { stroke: '#83efff', 'stroke-width': 3.5, 'stroke-linecap': 'round' }))
  }
  return art
}

export function islandSky(stage, scene, el, svg, stopTour) {
  const overlay = el('div', 'sky-layer')
  overlay.setAttribute('aria-hidden', 'true')
  const shade = el('div', 'sky-light')
  scene.before(shade, overlay)
  const control = el('button', 'sky-button')
  control.type = 'button'
  control.setAttribute('aria-haspopup', 'dialog')
  const toggle = el('button', 'sky-toggle', 'Weather', el('span', 'sky-track'))
  toggle.type = 'button'
  toggle.setAttribute('role', 'switch')
  toggle.setAttribute('aria-label', 'Weather on map')
  const close = el('button', '', 'Done')
  const title = el('h2', '', 'Island weather')
  const switcher = el('button', 'sky-switch')
  const list = el('div', 'sky-forecast')
  const sheet = el('dialog', 'sky-sheet', el('div', 'bar', title, close), switcher,
    el('p', 'caption', 'Lighting follows the sun on Kauaʻi now. The map uses recent NWS sky reports at named stations. ' +
      'Elsewhere, clouds and rain illustrate district forecasts (H = high, L = low). Rain can mean a chance of showers ' +
      'during the period. Check radar for their location. Temperatures vary by elevation.'), list)
  sheet.setAttribute('aria-label', 'Island weather')
  close.type = switcher.type = 'button'
  close.onclick = () => sheet.close()
  sheet.onclose = () => { if (!sheet.open) sheet.remove() }
  let enabled = true, source, readings, saved, coast, view, surface, active, minute = -1, markers = []
  let obstacles
  control.onclick = () => {
    stopTour()
    refresh()
    document.body.append(sheet)
    sheet.showModal()
  }
  function visibility() {
    overlay.hidden = !enabled
    toggle.setAttribute('aria-checked', enabled)
    toggle.title = switcher.textContent = enabled ? 'Hide weather on map' : 'Show weather on map'
    switcher.setAttribute('aria-pressed', enabled)
    if (enabled) place()
  }
  toggle.onclick = switcher.onclick = () => { enabled = !enabled; visibility() }
  visibility()
  function refresh() {
    const now = Date.now()
    minute = Math.floor(now / 60000)
    const sun = islandSun(now)
    const { light } = sun
    const night = light === 'Night' || light === 'Dusk'
    stage.dataset.light = light.toLowerCase()
    const time = new Date(now).toLocaleTimeString('en-US', {
      timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    })
    const current = districts.map(([id, name, anchor, code, station, position]) => {
      const observed = code && observedSky(readings?.[code], now)
      const forecast = districtPeriod(source?.[id], now)
      const outlook = forecast || districtPeriod(source?.[id], now, { next: true })
      return { id, name, station, code, observed, point: observed?.sky ? position : anchor, forecast, outlook }
    })
    const selected = current.find(x => x.name === coast) || current[0]
    const { forecast: f, observed } = selected
    const label = `${light} · ${time}`
    const rain = f?.rain ? `${f.rain} rain` : f?.wet ? 'Showers' : ''
    const summary = observed && (observed.sky || !f) ?
      [selected.station, observed.degrees, observed.text, `Observed ${stamp(observed.at)}`].filter(Boolean).join(' · ') :
      observed?.degrees ? `${selected.station} ${observed.degrees} · ${selected.name} forecast: ${rain || f.temperature || f.name}` :
      f ? [saved ? 'Saved forecast' : 'Forecast', selected.name, f.temperature, rain].filter(Boolean).join(' · ') :
      selected.outlook ? `${saved ? 'Saved outlook' : 'Next forecast'} · ${selected.name} · ${selected.outlook.name}` :
      current.some(d => d.outlook || d.observed) ? 'Other districts →' : 'No current forecast'
    control.replaceChildren(skyIcon(svg, observed?.sky || f, night), el('span', '', el('strong', '', label), el('small', '', summary)))
    control.title = `Island weather · ${label} · ${summary}`
    control.setAttribute('aria-label', control.title)
    const open = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.zone))
    const focused = document.activeElement?.closest('.sky-forecast details')?.dataset.zone
    list.replaceChildren(el('strong', '', `${label} · ${saved ? 'Saved forecasts' : 'Island conditions'}`))
    const previous = markers
    markers = []
    for (const { id, name, point, code, station, observed, forecast, outlook } of current) {
      const heading = el('h3', '', name)
      const row = el('section', '', heading)
      list.append(row)
      if (observed) row.append(el('p', 'sky-observation',
        el('strong', '', [station, observed.degrees, observed.text].filter(Boolean).join(' · ')),
        el('small', '', `NWS · ${stationNames[code]} (${code}) · Observed ${stamp(observed.at)}`)))
      if (outlook) {
        const { name: period, rain, temperature, issued, detailedForecast } = outlook
        row.append(el('strong', '', [forecast ? 'Forecast' : 'Next forecast', period, temperature, rain && `${rain} rain`].filter(Boolean).join(' · ')),
          el('p', '', detailedForecast), el('small', '', `NWS · Issued ${stamp(issued)}`))
      } else row.append(el('p', '', 'No current forecast.'))
      const later = outlook ? source[id].periods.slice(outlook.index + 1, 14) : []
      if (later.length) {
        const more = el('details', '', el('summary', '', `Outlook for ${name}`),
          ...later.map(p => el('p', '', el('strong', '', `${p.name}. `), p.detailedForecast)))
        more.dataset.zone = id
        more.open = open.has(id)
        row.append(more)
        if (focused === id) more.firstChild.focus({ preventScroll: true })
      }
      const sky = observed?.sky || forecast
      if (!sky) continue
      const { clouds, wet, breaks } = sky
      if (clouds || wet || breaks) heading.prepend(skyIcon(svg, sky, night))
      const text = observed?.sky ? [station, observed.degrees].filter(Boolean).join(' ') :
        forecast.degrees && `${forecast.temperature.startsWith('High') ? 'H' : 'L'} ${forecast.degrees}`
      const key = [id, light, sun.east, sun.south, clouds, wet, breaks, text].join()
      const existing = previous.find(m => m.key === key)
      if (existing) { markers.push(existing); continue }
      const mark = el('div', 'sky-zone')
      mark.dataset.zone = name
      const build = clouds || wet ? () => weatherBank(el, svg, id, point, sky, sun) : undefined
      if (!build && breaks) mark.append(skyIcon(svg, sky, night))
      const label = text && el('span', observed?.sky ? 'sky-temp sky-station' : 'sky-temp', text)
      markers.push({ key, mark, point, build, label })
    }
    if (markers.length !== previous.length || markers.some((m, i) => previous[i] !== m)) {
      overlay.replaceChildren(...markers.map(m => m.mark), ...markers.map(m => m.label).filter(Boolean))
    }
    place()
  }
  function place() {
    if (!active || !enabled || !view || !markers.length || !stage.clientWidth) return
    const { frame, zoom, pitch } = view
    const pixel = frame.width / stage.clientWidth
    const scale = Math.min(2.6 * pixel, .72 * zoom * Math.sqrt(pitch))
    const size = scale / pixel
    overlay.classList.toggle('sky-small', size < .79 || zoom > 3)
    const width = stage.clientWidth, height = stage.clientHeight
    const occupied = []
    if (size >= .79 && zoom <= 3) {
      const reserve = ([x, y, w, h]) => occupied.push([(x - frame.x) / pixel, (y - frame.y) / pixel, w / pixel, h / pixel])
      for (const [x, y] of obstacles.pins) reserve([x, y, 8, 8])
      for (const [x, y] of obstacles.labels) reserve([x, y, 60, 40])
      if (obstacles.home) reserve(obstacles.home)
    }
    for (const marker of markers) {
      const { mark, point, build } = marker
      const [x, y] = view.project(point, surface?.elevation(...point))
      const u = marker.x = (x - frame.x) / pixel, v = marker.y = (y - frame.y) / pixel
      mark.hidden = u < -65 * size || u > width + 65 * size || v < -60 * size || v > height + 105 * size
      if (mark.hidden) continue
      mark.style.transform = `translate(${u}px,${v}px)`
      if (build) {
        if (!marker.bank) {
          marker.bank = build()
          mark.append(marker.bank.node)
        }
        const { bank } = marker
        bank.node.style.transform = `scale(${size})`
        bank.place(view, surface, scale)
        const rise = Math.sqrt(1 - pitch * pitch)
        occupied.push([u, v - 46 * rise * size, size * (43 - 16 * Math.abs(view.sin)), size * (25 + 15 * Math.abs(view.sin))])
      }
    }
    // Keep the high/low labels clear of other clouds when foreshortening
    // places the mountains in front of a coast. Omit crowded labels.
    for (const { label, mark, x, y } of markers) {
      if (!label) continue
      label.hidden = true
      if (mark.hidden || size < .79 || zoom > 3) continue
      const offset = Math.max(14, (31 * pitch - 5) * size + 8)
      const side = 43 * size + 45
      for (const [u, v] of [[x, y + offset], [x, y + offset + 28], [x - side, y], [x + side, y]]) {
        if (u < 45 || u > width - 45 || v < 12 || v > height - 12 ||
            occupied.some(([a, b, w, h]) => Math.abs(a - u) < w + 44 && Math.abs(b - v) < h + 10)) continue
        label.hidden = false
        label.style.transform = `translate(${u}px,${v}px) translate(-50%, -50%)`
        occupied.push([u, v, 44, 10])
        break
      }
    }
  }
  const resize = new ResizeObserver(place)
  resize.observe(stage)
  const timer = setInterval(() => {
    if (active && !document.hidden && minute !== Math.floor(Date.now() / 60000)) refresh()
  }, 30000)
  const resume = () => { if (active && !document.hidden) refresh() }
  document.addEventListener('visibilitychange', resume)
  return {
    control, toggle,
    update(show, data, area, detail, terrain, archived, observations) {
      active = show
      surface = terrain
      const district = !detail ? 'North' : area.name === 'Salt Pond' || area.shore === 'West' ? 'Southwest' : area.shore
      if (active && (coast !== district || source !== data || saved !== archived || readings !== observations ||
          minute !== Math.floor(Date.now() / 60000))) {
        coast = district
        source = data
        readings = observations
        saved = archived
        refresh()
      }
    },
    draw(next, pins, labels, home) { view = next; obstacles = { pins, labels, home }; place() },
    close() { sheet.close() },
    destroy() {
      clearInterval(timer)
      resize.disconnect()
      document.removeEventListener('visibilitychange', resume)
      sheet.close()
      sheet.remove()
      markers = []
      overlay.remove()
      shade.remove()
    },
  }
}
