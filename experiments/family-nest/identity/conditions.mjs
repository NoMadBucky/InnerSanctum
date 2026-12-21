// Only fixed public NWS and NOAA queries leave the server. No browser headers, trip
// details, addresses or device coordinates are passed upstream.
async function publicData(path) {
  const url = path.startsWith('tides?')
    ? `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter${path.slice(5)}`
    : `https://api.weather.gov/${path}`
  const response = await fetch(url, {
    headers: { 'User-Agent': 'FamilyNestForecast/1.0 (https://familynest.lounge.fyi/)' },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5500),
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

export function conditionsReader(read = publicData, clock = Date.now) {
  let cached, until = 0, tideTable, tideDay
  return () => {
    const now = clock()
    if (cached && now < until) return cached
    until = now + 10 * 60_000
    const day = Math.floor(now / 86400_000)
    if (day !== tideDay) {
      tideDay = day
      tideTable = tides(read, now)
    }
    cached = Promise.allSettled([
      surf(read, now), read('zones/forecast/HIZ029/forecast'), read('alerts/active?zone=HIZ029,HIZ030,HIZ031,HIZ003'),
      beaches(read, now), wind(read, now), tideTable,
    ]).then(([waves, forecast, active, reports, stations, tide]) => {
      const weather = forecast.value?.properties
      const periods = fresh(weather?.updated, now) && weather.periods?.length && weather.periods.slice(0, 2)
      const alerts = Array.isArray(active.value?.features) && fresh(active.value.updated, now, 1)
        ? active.value.features.map(f => f.properties?.headline || f.properties?.event).filter(Boolean) : null
      if (!waves.value || !periods || !alerts || stations.status === 'rejected' || reports.status === 'rejected') {
        until = now + 60_000
      }
      if (Object.keys(tide.value || {}).length < Object.keys(tideStations).length) tideDay = undefined
      return {
        checked: now, surf: waves.value || null, alerts: alerts || null,
        observations: reports.value || {}, wind: stations.value || {}, tides: tide.value || {},
        weather: periods ? { issued: weather.updated, periods } : null,
      }
    })
    return cached
  }
}
