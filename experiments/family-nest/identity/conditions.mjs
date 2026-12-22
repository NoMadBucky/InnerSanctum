// Only fixed public NWS, NOAA and PacIOOS queries leave the server. No
// browser headers, trip details, addresses or device coordinates go upstream.
async function publicData(path) {
  const url = path.startsWith('tides?')
    ? `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter${path.slice(5)}`
    : path.startsWith('swan?')
      ? `https://pae-paha.pacioos.hawaii.edu/erddap/griddap/swan_kauai_lon180.json${path.slice(4)}`
      : `https://api.weather.gov/${path}`
  const response = await fetch(url, {
    headers: { 'User-Agent': 'FamilyNestForecast/1.0 (https://familynest.lounge.fyi/)' },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(path.startsWith('swan?') ? 9000 : 5500),
  })
  if (!response.ok) throw new Error('Forecast unavailable')
  return response.json()
}

function fresh(issued, now, hours = 18) {
  const age = now - Date.parse(issued)
  return age >= 0 && age < hours * 3600_000
}

async function bulletin(read, now, code, hours) {
  const list = await read(`products/types/${code}/locations/HFO`)
  const latest = list['@graph'][0]
  if (!/^[0-9a-f-]{36}$/.test(latest.id) || !fresh(latest.issuanceTime, now, hours)) return null
  const product = await read(`products/${latest.id}`)
  if (product.issuingOffice !== 'PHFO' || product.productCode !== code ||
      !fresh(product.issuanceTime, now, hours)) return null
  const text = product.productText.replaceAll('\r', '')
  return { issued: product.issuanceTime, text, section: text.split(/^Kauai- *$/im)[1]?.split('$$')[0] }
}

async function surf(read, now) {
  const { issued, section, text } = await bulletin(read, now, 'SRF') || {}
  const days = section?.match(/^ +(Today|Tonight) +(\w+)\s*$/im)
  const times = section?.match(/^ +([AP]M) +([AP]M) +([AP]M) +([AP]M) *$/m)
  const rows = [...(section || '').matchAll(/^(North|West|South|East) Facing +([^\n]+)/gm)]
    .map(([, shore, values]) => [shore, ...values.trim().split(/\s+/)])
  if (!days || !times || rows.length !== 4 || new Set(rows.map(r => r[0])).size !== 4 ||
      rows.some(row => row.length !== 5 ||
      row.slice(1).some(value => !/^\d+(?:-\d+)?$/.test(value)))) return null
  return {
    issued, days: days.slice(1), times: times.slice(1), rows,
    discussion: text.match(/^\.DISCUSSION\.\.\.([\s\S]+?)^HIZ\d/m)?.[1].trim().replace(/\s+/g, ' '),
    notices: [...section.matchAll(/^\.\.\.([^.]+)\.\.\./gm)].map(match => match[1].replace(/\s+/g, ' ')),
  }
}

// OMR is a daily collection of full-face observations. Some editions skip
// Kauaʻi entirely; a blank station row is a missing observation, never zero.
async function beaches(read, now) {
  const { section, issued } = await bulletin(read, now, 'OMR', 24) || {}
  if (!section?.includes('SURF HEIGHT')) return null
  const day = new Date(issued).toLocaleDateString('sv-SE', { timeZone: 'Pacific/Honolulu' })
  const result = {}
  for (const row of section.split('\n')) {
    const fields = row.trim().match(/^([A-Z]+(?: [A-Z]+)*) +(\d{1,2})([0-5]\d) ([AP])M +(\d+(?:-\d+)?\+?) +([NESW]{1,3}) +(\d{1,2}) *$/)
    if (!fields) continue
    const [, name, hour, minutes, half, feet, direction, seconds] = fields
    if (+hour < 1 || +hour > 12 || +seconds < 1) continue
    const h = +hour % 12 + (half === 'P' ? 12 : 0)
    const at = `${day}T${String(h).padStart(2, '0')}:${minutes}:00-10:00`
    if (fresh(at, now, 24) && Date.parse(at) <= Date.parse(issued)) {
      result[name] = { at, feet, direction, seconds: +seconds }
    }
  }
  return result
}

// OSO has its own local date per station, including around New Year.
async function wind(read, now) {
  const product = await bulletin(read, now, 'OSO', 2)
  if (!product || !/IN KNOTS/i.test(product.text)) return null
  const result = {}
  for (const row of product.text.split('\n')) {
    const fields = row.trim().match(/^0000(\w+) +(.+?) +Kauai +(\d\d)([A-Za-z]{3})(\d\d) +([0-2]\d:[0-5]\d) +(\d{1,3}|MSG) +(\d{1,3}) +(\d{1,3}|MSG)$/)
    if (!fields) continue
    const [, id, name, day, mon, year, time, degrees, speed, gust] = fields
    const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(mon) + 1
    const date = `20${year}-${String(month).padStart(2, '0')}-${day}`
    const at = `${date}T${time}:00-10:00`
    if (!fresh(at, now, 2) || +degrees > 360 || Date.parse(at) > Date.parse(product.issued) ||
        new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Pacific/Honolulu' }) !== date) continue
    result[id] = { name, at, degrees: degrees === 'MSG' ? null : +degrees,
      speed: +speed, gust: gust === 'MSG' ? null : +gust }
  }
  return result
}

const tideStations = {
  1611683: 'Hanalei Bay', 1611443: 'Hanamāʻulu Bay', 1611400: 'Nāwiliwili',
  1611347: 'Port Allen', 1611401: 'Waimea Bay',
}

// High/low predictions rarely change. Query once per UTC day and let each
// view select upcoming events. UTC avoids ambiguity at midnight in Hawaiʻi.
async function tides(read, now) {
  const date = time => new Date(time).toISOString().slice(0, 10).replaceAll('-', '')
  const result = {}
  await Promise.allSettled(Object.entries(tideStations).map(async ([station, name]) => {
    const params = new URLSearchParams({ product: 'predictions', application: 'FamilyNest',
      begin_date: date(now), end_date: date(now + 2 * 86400_000), datum: 'MLLW', station,
      time_zone: 'gmt', units: 'english', interval: 'hilo', format: 'json' })
    const { predictions } = await read(`tides?${params}`)
    const events = predictions.filter(({ t, v, type }) =>
      /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(t) && /^-?\d+(\.\d+)?$/.test(v) && ['L', 'H'].includes(type))
      .map(({ t, v, type }) => ({ at: `${t.replace(' ', 'T')}:00Z`, feet: +v, high: type === 'H' }))
    if (events.some(e => Date.parse(e.at) > now)) result[station] = { name, events }
  }))
  return result
}

// Fixed forecast districts. Keep the wording, including the distinction
// between coastal temperatures and the cooler inland elevations.
async function islandForecasts(read, now) {
  const zones = ['HIZ029', 'HIZ030', 'HIZ031', 'HIZ003', 'HIZ004']
  const results = await Promise.allSettled(zones.map(async id => {
    const { properties } = await read(`zones/forecast/${id}/forecast`)
    const { zone, updated, periods } = properties
    if ((zone && zone !== `https://api.weather.gov/zones/forecast/${id}`) ||
        !fresh(updated, now) || !Array.isArray(periods)) return
    const entries = periods.slice(0, 14).map(({ name, detailedForecast }) => ({ name, detailedForecast }))
    if (entries.length && entries.every(p => typeof p.name === 'string' && typeof p.detailedForecast === 'string')) {
      return [id, { issued: updated, periods: entries }]
    }
  }))
  return Object.fromEntries(results.flatMap(r => r.value ? [r.value] : []))
}

// Some stations report only temperature. A missing ceiling or zero rain
// over a previous hour says nothing about the sky at the observation time.
async function skyReadings(read, now) {
  const results = await Promise.allSettled(['HLIH1', 'PHLI', '044HI', 'PHBK'].map(async id => {
    const { properties: p } = await read(`stations/${id}/observations/latest`)
    if (p.station !== `https://api.weather.gov/stations/${id}` || !fresh(p.timestamp, now, 1.5)) return
    const { value, unitCode, qualityControl } = p.temperature || {}
    const fahrenheit = unitCode === 'wmoUnit:degC' && Number.isFinite(value) && value >= -10 && value <= 45 &&
      ['C', 'S', 'V', 'G'].includes(qualityControl) ? Math.round(value * 1.8 + 32) : undefined
    const description = typeof p.textDescription === 'string' ? p.textDescription.trim().slice(0, 100) : ''
    const layers = Array.isArray(p.cloudLayers) ? p.cloudLayers.map(l => l?.amount) : []
    const cover = ['OVC', 'BKN', 'SCT', 'FEW', 'CLR', 'SKC'].find(code => layers.includes(code))
    if (fahrenheit != null || description || cover) return [id, { at: p.timestamp, fahrenheit, description, cover }]
  }))
  return Object.fromEntries(results.flatMap(r => r.value ? [r.value] : []))
}

// Fetch a single model hour for the island, independent of the viewer's
// selection. The guide assigns each pin a fixed, nearby water cell on the
// 0.005° grid. Never silently substitute a more distant cell or another hour.
export function waveCells(guide) {
  return new Set(guide?.map?.areas?.flatMap(a => a.spots.map(s => s.cell)).filter(Boolean))
}

async function swan(read, hour, wanted) {
  const at = new Date(hour).toISOString().replace('.000Z', 'Z')
  const query = ['shgt', 'pper', 'pdir'].map(name =>
    `${name}[(${at})][0][(21.74):(22.345)][(-159.95):(-159.205)]`).join(',')
  const { table } = await read(`swan?${encodeURIComponent(query)}`)
  if (table.columnNames.join() !== 'time,depth,latitude,longitude,shgt,pper,pdir' ||
      table.columnUnits.join() !== 'UTC,m,degrees_north,degrees_east,meters,second,degrees') return null
  const cells = {}
  // V1: 150 × 122, north first. Big-endian cm, tenths of a second,
  // degrees FROM. A missing sample has a zero period, including on land.
  // Keep the guide's configured cells at full precision, separately.
  const field = new DataView(new ArrayBuffer(150 * 122 * 6))
  let samples = 0
  for (const [time, depth, lat, lon, metres, seconds, fromDegrees] of table.rows) {
    if (time !== at || depth !== 0 || ![lat, lon, metres, seconds, fromDegrees].every(Number.isFinite)) continue
    // ERDDAP coordinates have small single-precision errors. Do not
    // reinterpret another grid as the configured 0.005-degree grid.
    const y = Math.round(lat * 200), x = Math.round(lon * 200)
    if (Math.abs(lat * 200 - y) > .005 || Math.abs(lon * 200 - x) > .005) continue
    const key = `${y}:${x}`
    if (metres < 0 || metres > 30 || seconds <= 0 || seconds > 40 || fromDegrees < 0 || fromDegrees > 360) continue
    if (wanted.has(key)) cells[key] = { metres, seconds, fromDegrees }
    const col = x + 31990, row = 4469 - y
    if (col < 0 || col >= 150 || row < 0 || row >= 122) continue
    const offset = 6 * (row * 150 + col)
    if (!field.getUint16(offset + 2)) samples++
    field.setUint16(offset, Math.round(metres * 100))
    field.setUint16(offset + 2, Math.max(1, Math.round(seconds * 10)))
    field.setUint16(offset + 4, Math.round(fromDegrees))
  }
  if (!Object.keys(cells).length) return null
  if (!samples) return { at, cells }
  // Also used by the standalone browser build; no Node-only Buffer.
  let binary = ''
  const bytes = new Uint8Array(field.buffer)
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return { at, cells, seaV1: btoa(binary) }
}

export function conditionsReader(read = publicData, clock = Date.now, cells = new Set()) {
  let cached, until = 0, tideTable, tideDay, waveModel, waveHour
  return () => {
    const now = clock()
    const hour = Math.floor(now / 3600_000) * 3600_000
    if (cached && now < until) return cached
    until = Math.min(now + 10 * 60_000, hour + 3600_000)
    if (cells.size && hour !== waveHour) {
      waveHour = hour
      waveModel = swan(read, hour, cells)
    }
    const day = Math.floor(now / 86400_000)
    if (day !== tideDay) {
      tideDay = day
      tideTable = tides(read, now)
    }
    cached = Promise.allSettled([
      surf(read, now), islandForecasts(read, now), read('alerts/active?zone=HIZ029,HIZ030,HIZ031,HIZ003,HIZ004'),
      beaches(read, now), wind(read, now), tideTable, waveModel, skyReadings(read, now),
    ]).then(([waves, forecast, active, reports, stations, tide, model, sky]) => {
      const districts = forecast.value || {}
      const weather = districts.HIZ029
      const alerts = Array.isArray(active.value?.features) && fresh(active.value.updated, now, 1)
        ? active.value.features.map(f => f.properties?.headline || f.properties?.event).filter(Boolean) : null
      if (!waves.value || Object.keys(districts).length !== 5 || !alerts || stations.status === 'rejected' || reports.status === 'rejected' ||
          (cells.size && !model.value)) {
        until = Math.min(until, now + 60_000)
      }
      if (Object.keys(tide.value || {}).length < Object.keys(tideStations).length) tideDay = undefined
      if (!model.value) waveHour = undefined
      return {
        checked: now, surf: waves.value || null, alerts: alerts || null,
        swell: model.value || null, skyReports: sky.value || {},
        observations: reports.value || {}, wind: stations.value || {}, tides: tide.value || {},
        districts, weather: weather ? { issued: weather.issued, periods: weather.periods.slice(0, 2) } : null,
      }
    })
    return cached
  }
}
