import { responseJSON } from './response-json.mjs'

// Public city and lake forecast points, paired with the first station listed
// by NWS for each grid. Never send a property address or browser location.
const locations = {
  house: { area: 'Madison', station: 'KMSN', airport: 'Dane County Regional', latitude: 43.07, longitude: -89.4 },
  cabin: { area: 'Lake Laura', station: 'KEGV', airport: 'Eagle River Union', latitude: 46.06, longitude: -89.44 },
}
const minute = 60_000, hour = 60 * minute
const valid = (n, min, max) => Number.isFinite(n) && n >= min && n <= max

async function read(url) {
  const response = await fetch(url, {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'InnerSanctumDashboard/1.0 (private weather display)' },
  })
  return responseJSON(response, 128 * 1024)
}

function observation(p, time) {
  function measurement(value, unit, min, max, convert = n => n) {
    if (value?.unitCode !== `wmoUnit:${unit}` || ['Z', 'X', 'Q'].includes(value.qualityControl)
        || !valid(value.value, min, max)) return null
    return Math.round(convert(value.value))
  }
  const fahrenheit = field => measurement(field, 'degC', -90, 60, n => n * 1.8 + 32)
  const temperature = fahrenheit(p.temperature)
  if (temperature === null) return null
  return {
    time, temperature, dewpoint: fahrenheit(p.dewpoint),
    description: typeof p.textDescription === 'string' ? p.textDescription.trim().slice(0, 80) : '',
    humidity: measurement(p.relativeHumidity, 'percent', 0, 100),
    wind: measurement(p.windSpeed, 'km_h-1', 0, 500, n => n / 1.609344),
    direction: measurement(p.windDirection, 'degree_(angle)', 0, 360),
    pressure: measurement(p.seaLevelPressure, 'Pa', 85000, 110000, n => n / 100),
  }
}

// Some station reports omit temperature. Keep a complete observation at
// its actual time rather than mixing measurements from different reports.
function newestReading({ features }, station, now) {
  if (!Array.isArray(features) || features.length > 8) throw new Error('Unexpected station reports')
  let latest = -Infinity, reading
  for (const feature of features) {
    const p = feature?.properties
    if (p?.station !== `https://api.weather.gov/stations/${station}`) continue
    const time = Date.parse(p.timestamp)
    if (!valid(time, now - 6 * hour, now + 5 * minute)) continue
    latest = Math.max(latest, time)
    if (!reading || time > reading.time) reading = observation(p, time) ?? reading
  }
  return reading && { ...reading, stale: reading.time < latest }
}

function forecastURL({ latitude, longitude }) {
  const params = new URLSearchParams({
    latitude, longitude, hourly: 'temperature_2m,precipitation_probability,pressure_msl',
    temperature_unit: 'fahrenheit', timeformat: 'unixtime', forecast_hours: 26,
  })
  return `https://api.open-meteo.com/v1/forecast?${params}`
}

function forecast({ hourly_units: units, hourly }, now) {
  const { time, temperature_2m: temperatures, precipitation_probability: chances, pressure_msl: pressures } = hourly
  if (units.time !== 'unixtime' || units.temperature_2m !== '°F' || units.pressure_msl !== 'hPa'
      || units.precipitation_probability !== '%' || !Array.isArray(time) || time.length < 24 || time.length > 26
      || ![temperatures, chances, pressures].every(list => Array.isArray(list) && list.length === time.length)) {
    throw new Error('Unexpected forecast units or size')
  }
  const start = time[0] * 1000
  if (!valid(start, now - 2 * hour, now + 5 * minute) || start % hour) throw new Error('Old forecast')
  const rows = time.map((seconds, i) => {
    if (!Number.isInteger(seconds) || seconds * 1000 !== start + i * hour) throw new Error('Invalid hour')
    return {
      time: seconds * 1000,
      temperature: valid(temperatures[i], -120, 150) ? Math.round(temperatures[i]) : null,
      chance: valid(chances[i], 0, 100) ? Math.round(chances[i]) : null,
      pressure: valid(pressures[i], 850, 1100) ? Math.round(pressures[i]) : null,
    }
  })
  if (!rows.some(row => row.temperature !== null)) throw new Error('Missing forecast')
  return { rows, checked: now }
}

// The listeners share a short public-data cache. Each source can fail or
// recover independently. No background polling in the absence of Home tabs.
export function weatherSource({ get = read, now = Date.now } = {}) {
  const saved = new Map()
  let pending, last
  async function location(key, site) {
    const { area, station, airport } = site
    const [current, outlook] = await Promise.allSettled([
      get(`https://api.weather.gov/stations/${station}/observations?limit=8`).then(json => newestReading(json, station, now())),
      get(forecastURL(site)).then(json => forecast(json, now())),
    ])
    const previous = saved.get(key)
    const best = current.value && !(previous?.observed?.time > current.value.time)
    const observed = best ? current.value : previous?.observed
    const model = outlook.value ?? previous?.model
    saved.set(key, { observed, model })
    return { area, station, airport, observed, model, best, previousForecast: !outlook.value }
  }
  function snapshot({ area, station, airport, observed, model, best, previousForecast }, checked) {
    const first = Math.floor(checked / hour) * hour
    return {
      area, station, airport,
      observed: observed && checked - observed.time < 6 * hour
        ? { ...observed, stale: !best || observed.stale || checked - observed.time > 90 * minute } : null,
      forecastAt: model?.checked ?? null, previousForecast,
      hours: model && checked - model.checked < 2 * hour
        ? model.rows.filter(row => row.time >= first).slice(0, 24) : [],
    }
  }
  return async () => {
    if (last && now() - last.checked < minute && Math.floor(now() / hour) === Math.floor(last.checked / hour)) return last
    pending ??= Promise.all(Object.entries(locations).map(([key, site]) => location(key, site)))
      .then(([house, cabin]) => {
        const checked = now()
        last = { checked, house: snapshot(house, checked), cabin: snapshot(cabin, checked) }
        return last
      })
      .finally(() => { pending = undefined })
    return pending
  }
}
