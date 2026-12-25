import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { weatherSource } from './weather.mjs'
import { responseJSON } from './response-json.mjs'

const hour = 3600000
const start = Date.UTC(2026, 10, 1, 6) // The next two hours both start at 1 AM locally.
function reading(url) {
  if (url.includes('/stations/')) return { features: [{ properties: {
    station: url.split('/observations')[0], timestamp: new Date(start).toISOString(),
    temperature: { unitCode: 'wmoUnit:degC', value: -10 },
    relativeHumidity: { unitCode: 'wmoUnit:percent', value: null },
    windSpeed: { unitCode: 'wmoUnit:km_h-1', value: 16.09 }, windDirection: { unitCode: 'wmoUnit:degree_(angle)', value: 230 },
    seaLevelPressure: { unitCode: 'wmoUnit:Pa', value: 100060 },
    dewpoint: { unitCode: 'wmoUnit:degC', value: 4, qualityControl: 'X' },
    textDescription: 'Snow', rawMessage: 'omit this',
  } }] }
  return {
    hourly_units: { time: 'unixtime', temperature_2m: '°F', precipitation_probability: '%', pressure_msl: 'hPa' },
    hourly: { time: Array.from({ length: 26 }, (_, i) => (start + hour * i) / 1000),
      temperature_2m: Array(26).fill(11.2), precipitation_probability: Array(26).fill(0), pressure_msl: Array(26).fill(1025.5) },
  }
}

test('weather uses only regional coordinates and stations, converts units, shares work and rolls the hour', async () => {
  let time = start + hour - 10000
  const calls = []
  const source = weatherSource({ now: () => time, get: async url => {
    calls.push(new URL(url))
    return reading(url)
  } })
  const [a, b] = await Promise.all([source(), source()])
  assert.equal(a, b)
  assert.equal(a, await source())
  assert.equal(calls.length, 4)
  assert.deepEqual(calls.filter(url => url.origin === 'https://api.weather.gov').map(url => url.pathname + url.search),
    ['/stations/KMSN/observations?limit=8', '/stations/KEGV/observations?limit=8'])
  assert.deepEqual(calls.filter(url => url.origin === 'https://api.open-meteo.com')
    .map(url => [url.searchParams.get('latitude'), url.searchParams.get('longitude')]), [['43.07', '-89.4'], ['46.06', '-89.44']])
  assert.deepEqual(a.house.observed, { time: start, temperature: 14, description: 'Snow', humidity: null,
    wind: 10, direction: 230, pressure: 1001, dewpoint: null, stale: false })
  assert.equal(a.house.hours.length, 24)
  assert.equal(a.cabin.hours.length, 24)
  assert.deepEqual(a.house.hours[0], { time: start, temperature: 11, pressure: 1026, chance: 0 })
  assert.equal(a.cabin.hours[1].time, start + hour)
  time += 20000
  assert.equal((await source()).house.hours[0].time, start + hour)
  assert.equal(calls.length, 8)
})

test('weather uses the newest valid report from the same station and labels a fallback with its original time', async () => {
  const result = await weatherSource({ now: () => start, get: async url => {
    const data = reading(url)
    if (!data.features) return data
    const base = data.features[0].properties
    const report = (minutes, value, qualityControl = 'V') => ({ properties: {
      ...base, timestamp: new Date(start - minutes * 60_000).toISOString(),
      temperature: { ...base.temperature, value, qualityControl }, textDescription: `${minutes} minutes ago`,
    } })
    data.features = [report(60, -15), report(0, null), report(10, -2, 'Q'), report(20, -9.8), report(40, -11)]
    data.features.push({ properties: { ...base, station: 'other' } }, report(-60, 10))
    if (url.includes('KMSN')) data.features.push(report(0, -6))
    return data
  } })()
  assert.equal(result.cabin.observed.temperature, 14)
  assert.equal(result.cabin.observed.description, '20 minutes ago')
  assert.equal(result.cabin.observed.time, start - 20 * 60_000)
  assert.equal(result.cabin.observed.stale, true)
  assert.equal(result.house.observed.temperature, 21)
  assert.equal(result.house.observed.stale, false)
})

test('weather distinguishes missing, stale and expired values; observation and model failures are independent', async () => {
  let time = start, broken = false
  const source = weatherSource({ now: () => time, get: async url => {
    if (broken) throw new Error('Unavailable')
    const data = reading(url)
    if (url.includes('KMSN')) data.features[0].properties.temperature.value = null
    if (url.includes('latitude=46.06')) data.hourly_units.temperature_2m = '°C'
    if (data.hourly) data.hourly.precipitation_probability[1] = -1
    return data
  } })
  const a = await source()
  assert.equal(a.house.observed, null)
  assert.equal(a.house.hours[1].chance, null)
  assert.equal(a.cabin.observed.temperature, 14)
  assert.deepEqual(a.cabin.hours, [])
  broken = true
  time += 5 * 60_000
  const b = await source()
  assert.equal(b.cabin.observed.stale, true)
  assert.equal(b.house.previousForecast, true)
  assert.equal(b.house.forecastAt, start)
  time += 6 * hour
  const c = await source()
  assert.equal(c.cabin.observed, null)
  assert.deepEqual(c.house.hours, [])
})

test('weather rejects incorrect stations, stale forecasts and non-hourly series', async () => {
  const result = await weatherSource({ now: () => start, get: async url => {
    const data = reading(url)
    if (url.includes('/KEGV/')) data.features[0].properties.timestamp = new Date(start - 2 * hour).toISOString()
    if (url.includes('/KMSN/')) data.features[0].properties.station = 'other'
    if (url.includes('latitude=46.06')) data.hourly.time[1] = data.hourly.time[0]
    if (url.includes('latitude=43.07')) data.hourly.time = data.hourly.time.map(time => time - 4 * 3600)
    return data
  } })()
  assert.deepEqual(result.cabin.hours, [])
  assert.deepEqual(result.house.hours, [])
  assert.equal(result.cabin.observed.stale, true)
  assert.equal(result.house.observed, null)
})

test('response reader bounds decoded bodies and checks content type and status', async () => {
  const response = new Response('{"success":true}', { headers: { 'content-type': 'application/geo+json; charset=UTF-8' } })
  assert.deepEqual(await responseJSON(response, 50), { success: true })
  await assert.rejects(responseJSON(new Response('{}'), 1024))
  await assert.rejects(responseJSON(Response.json({}, { status: 403 }), 1024))
  await assert.rejects(responseJSON(Response.json({ title: 'long' }), 5))
})

for (const engine of [chromium, webkit]) {
  const executablePath = process.env[engine.name().toUpperCase()] || engine.executablePath()
  test(`offline Home: branches, person search and synchronized weather in ${engine.name()}`,
    { skip: !existsSync(executablePath), timeout: 30000 }, async t => {
      const directory = mkdtempSync(join(tmpdir(), 'sanctum-home-'))
      t.after(() => rmSync(directory, { recursive: true, force: true }))
      const file = execFileSync(process.execPath, [join(import.meta.dirname, 'systems-preview.mjs'), '--genealogy'], {
        cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
      }).trim()
      const browser = await engine.launch({ executablePath })
      t.after(() => browser.close())
      const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true })
      page.setDefaultTimeout(6000)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.route(/^https?:/, route => { errors.push(route.request().url()); return route.abort() })
      await page.goto(pathToFileURL(file).href + '#genealogy')
      const selected = page.locator('.tree-focus strong')
      await selected.waitFor()
      for (const width of [1440, 1024, 820, 390, 360, 320]) {
        await page.setViewportSize({ width, height: 830 })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        assert.equal(await page.locator('.tree-pair .tree-person strong').count(), 6)
      }
      await page.locator('.tree-pair .tree-pair button').first().tap()
      assert.equal(await selected.innerText(), 'Isaac Ross')
      await page.getByRole('searchbox').fill('I0003')
      await page.locator('.tree-results button').press('Enter')
      assert.equal(await selected.innerText(), 'June Reed')
      assert.match(await page.locator('.tree-depth').innerText(), /6 generations back\s+Browse 15 ancestors/)
      assert.equal(await page.locator('.tree-research').isVisible(), false)
      await page.locator('.tree-depth').tap()
      assert.equal(await page.locator('.tree-list strong').innerText(), 'James Day')
      await page.getByLabel('Parent branch').selectOption('0')
      assert.equal(await page.locator('.tree-list strong').innerText(), 'Alma Finch')
      assert.match(await page.locator('.tree-explorer [role=status]').innerText(), /4 generations back/)
      assert.match(await page.locator('.tree-line-birth').innerText(), /1771/)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await page.locator('.tree-line-birth').tap()
      assert.equal(await selected.innerText(), 'Alma Finch')
      assert.equal(await page.locator('.tree-chart [aria-current] small').innerText(), '4')
      const trail = page.locator('.tree-trail')
      assert.deepEqual(await trail.locator('button').allTextContents(), ['June Reed', 'Hazel Reed', 'Isaac Ross', 'Owen Ross'])
      await trail.getByText('Hazel Reed').tap()
      assert.equal(await selected.innerText(), 'Hazel Reed')
      await page.locator('.tree-earliest').press('Enter')
      assert.equal(await selected.innerText(), 'James Day')
      assert.equal(await trail.locator('button').count(), 6)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await page.getByRole('button', { name: 'Starting person' }).tap()
      assert.equal(await selected.innerText(), 'June Reed')
      await page.locator('.tree-chart button').nth(2).tap()
      assert.equal(await page.locator('.tree-list strong').count(), 4)
      await page.getByRole('button', { name: 'Close list' }).click()
      assert.equal(await page.locator('.tree-list').count(), 0)
      await page.getByRole('button', { name: 'Close tree' }).click()
      await page.getByRole('button', { name: 'Explore sample tree' }).click()
      await selected.waitFor()
      await page.locator('.system-modes button').first().click()
      const cursor = page.getByLabel('Weather hour')
      await cursor.press('End')
      assert.equal(await cursor.inputValue(), '23')
      await page.locator('.weather-picker button').last().click()
      assert.equal(await cursor.inputValue(), '23')
      assert.deepEqual(errors, [])
    })
}
