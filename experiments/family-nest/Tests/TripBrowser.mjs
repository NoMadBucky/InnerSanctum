// Run separately from the service tests. Intercept every request, including
// scripts and fonts, so the planner never connects to a real trip or provider.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'

const { chromium, webkit } = createRequire(new URL('../../../workspace/package.json', import.meta.url))('playwright-core')
const site = join(import.meta.dirname, '../site')
const start = Date.parse('2031-03-03T07:35:00Z') / 1000
const passFile = Buffer.from('%PDF-sample')
const sample = {
  now: start, expires: start + 7200, through: '2031-03-03', me: 'sam', viewId: 'sample',
  members: [{ person: 'sam', role: 'member', checkIn: { message: 'Sample check-in', expires: start + 3600 } }],
  plans: [{ id: 1, version: 1, kind: 'Reservation', day: '2031-03-01', time: '09:00',
    title: 'Trail shuttle', confirmation: 'EXAMPLE', place: 'Park', notes: 'Meet at the bus stop.' }],
  passPlanId: 1, unread: 0, album: true, locationSharing: true,
  trip: {
    destination: 'Kauaʻi', family: 'Example family', region: 'Hawaiʻi', zone: 'Pacific/Honolulu',
    start: '2031-02-22', end: '2031-03-02', dayZones: { '2031-03-03': { label: 'Home', zone: 'America/New_York' } },
    airports: {
      AAA: { city: 'Island', zone: 'Pacific/Honolulu' }, BBB: { city: 'Transfer', zone: 'America/Chicago' },
      CCC: { city: 'Home', zone: 'America/New_York' },
    },
    flights: {
      airline: 'Sample Air', passengers: ['Sam Example'], confirmation: 'SAMPLE', booked: '2030-10-03',
      journeys: [
        { label: 'To the island', legs: [
          { flight: 'FN10', from: 'CCC', to: 'AAA', departs: '2031-02-22T07:00:00-05:00', arrives: '2031-02-22T14:00:00-10:00' },
        ] },
        { label: 'Homeward', legs: [
          { flight: 'FN20', from: 'AAA', to: 'BBB', departs: '2031-03-02T16:30:00-10:00', arrives: '2031-03-03T01:10:00-06:00' },
          { flight: 'FN21', from: 'BBB', to: 'CCC', departs: '2031-03-03T02:45:00-06:00', arrives: '2031-03-03T05:00:00-05:00' },
        ] },
      ],
    },
    guide: { title: 'Island', safety: 'Example guide', links: [], sections: [], surfGuides: [],
      map: { name: 'Island', outline: 'M100 120L270 185L190 300Z', areas: [],
        driving: { xy: [190, 200], roads: [], primary: 0, routes: {}, start: 'Example', note: 'Sample routes only' } } },
  },
}

async function planner(t, options = {}) {
  const browser = process.env.WEBKIT
    ? await webkit.launch({ executablePath: process.env.WEBKIT })
    : await chromium.launch({ executablePath: process.env.CHROMIUM })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo',
    reducedMotion: 'reduce', serviceWorkers: 'block' })
  page.setDefaultTimeout(4000)
  const state = { data: structuredClone(sample), status: 200, requests: [], errors: [] }
  Object.assign(state.data, options)
  page.on('pageerror', e => state.errors.push(e.stack || e.message))
  await page.addInitScript(() => {
    // Never request a device permission, even if a regression starts sharing.
    window.fixes = 0
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition(success) {
      window.fixes++
      success({ timestamp: Date.now(), coords: { latitude: 22.12345, longitude: -159.45678, accuracy: 10 } })
    } } })
  })
  await page.route('**/*', route => {
    const req = route.request(), { origin, pathname } = new URL(req.url())
    if (origin === 'https://trip.invalid') {
      if (pathname === '/blonien') return route.fulfill({ path: join(site, 'trip.html') })
      if (/^\/(?:[\w-]+\.(?:js|css|svg)|assets\/(?:\w+\.png|fonts\/[\w-]+\.woff2))$/.test(pathname)) {
        return route.fulfill({ path: join(site, pathname) })
      }
      if (req.method() === 'POST') {
        state.requests.push(pathname)
        if (pathname === '/blonien/session') return route.fulfill({ json: state.data, status: state.status })
        if (pathname === '/blonien/logout') return route.fulfill({ json: {} })
        if (pathname === '/blonien/save' && state.conflict) return route.fulfill({ status: 409, json: {} })
        if (pathname === '/blonien/locations' && state.locations) {
          state.locations.push(req.postDataJSON())
          return route.fulfill({ json: { me: 'sam', now: start, token: 'fixture', until: start + 3600, checkins: [], pins: [] } })
        }
        if (pathname === '/blonien/passes' && req.postDataJSON().id === 1) {
          if (state.passes) return state.passes(route)
          return route.fulfill({ contentType: 'application/pdf', body: passFile })
        }
      }
    }
    state.errors.push(`Unexpected request: ${pathname}`)
    return route.abort()
  })
  await page.clock.install()
  await page.goto('https://trip.invalid/blonien')
  await page.locator('#trip').waitFor()
  await page.evaluate(() => document.fonts.ready)
  t.after(() => assert.deepEqual(state.errors, []))
  return { page, state }
}

test('a connection after midnight opens the right day and focuses the next leg', async t => {
  const { page } = await planner(t)
  assert.match(await page.innerText('#next'), /FN21/)
  await page.click('#next')
  assert.equal(await page.getAttribute('#days [aria-pressed=true]', 'data-day'), '2031-03-03')
  assert.equal(await page.getAttribute('#days [aria-current]', 'data-day'), '2031-03-03')
  assert.match(await page.innerText('.legs .leg:focus'), /FN21/)
  assert.match(await page.innerText('#local-time'), /BBB now/)
  assert.match(await page.innerText('.legs .leg:first-child'), /Mar 2/)
  await page.click('#all')
  const morning = await page.innerText('#agenda .overnight')
  assert.match(morning, /Arrive BBB · FN20/)
  assert.match(morning, /Depart BBB · FN21/)
  assert.equal(await page.locator('#agenda .flight').count(), 2)
})

test('phone and desktop offer separate travel copies, with a dated private itinerary', async t => {
  const { page, state } = await planner(t)
  await page.click('#offline-link')
  assert.equal(new URL(page.url()).hash, '#bookings')
  assert.equal(await page.locator('#pdf').isVisible(), true)
  assert.equal(state.requests.includes('/blonien/passes'), false)
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save-passes')])
  assert.equal(file.suggestedFilename(), 'trip-passes.pdf')
  assert.deepEqual(await readFile(await file.path()), passFile)
  assert.match(await page.getAttribute('#pass-retry', 'href'), /^blob:/)
  const [copy] = await Promise.all([page.waitForEvent('download'), page.click('#pass-retry')])
  assert.deepEqual(await readFile(await copy.path()), passFile)
  assert.equal(state.requests.filter(p => p === '/blonien/passes').length, 1)
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const paper = await page.textContent('#paper')
  assert.match(paper, /Updated.*Mar 2.*HST/)
  assert.match(paper, /separate PDF/i)
  assert.match(paper, /EXAMPLE/)
  assert.match(paper, /Monday, March 3/)
  assert.doesNotMatch(paper, /Sample check-in/)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  assert.equal(await page.textContent('#paper'), '')
  await page.setViewportSize({ width: 1200, height: 840 })
  await page.click('[href="#itinerary"]')
  assert.ok(await page.isVisible('#pdf') && await page.isVisible('#save-passes'))
  delete state.data.passPlanId
  await page.clock.fastForward(61000)
  await page.locator('#pass-missing').waitFor()
  assert.ok(await page.isHidden('#passes'))
  assert.equal(await page.getAttribute('#pass-retry', 'href'), null)
  await page.click('#logout')
  await page.locator('#gate').waitFor()
  assert.doesNotMatch(await page.textContent('body'), /EXAMPLE|Trail shuttle|Sam Example|FN21/)
})

test('passes can return after a failed read, and detaching them cancels a late download on a phone', async t => {
  const { page, state } = await planner(t)
  const downloads = []
  page.on('download', file => downloads.push(file))
  await page.click('#offline-link')
  state.passes = route => route.fulfill({ status: 404 })
  await page.click('#save-passes')
  await page.getByText(/Passes unavailable/).waitFor()
  assert.ok(await page.isHidden('#pass-retry') && await page.isEnabled('#save-passes'))
  assert.ok(await page.isEnabled('#pdf'))
  // Start just before the next minute's refresh so the late reply still
  // arrives within the planner's 15-second request timeout.
  await page.clock.fastForward(55000)
  const pending = Promise.withResolvers()
  state.passes = route => pending.resolve(route)
  await page.click('#save-passes')
  const late = await pending.promise
  await page.click('[href="#itinerary"]')
  delete state.data.passPlanId
  state.data.now += 61
  await page.clock.fastForward(6000)
  await page.locator('#pass-missing').waitFor()
  await Promise.all([page.waitForEvent('requestfinished', req => req === late.request()),
    late.fulfill({ contentType: 'application/pdf', body: passFile })])
  await page.click('#offline-link')
  assert.ok(await page.isHidden('#passes'))
  assert.equal(await page.getAttribute('#pass-retry', 'href'), null)
  assert.equal(downloads.length, 0)
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  assert.match(await page.textContent('#paper'), /Passes no longer attached/)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  state.data.passPlanId = 1
  state.data.now += 61
  delete state.passes
  await page.clock.fastForward(61000)
  await page.locator('#save-passes').waitFor()
  assert.ok(await page.isHidden('#pass-missing'))
  await Promise.all([page.waitForEvent('download'), page.click('#save-passes')])
  assert.equal(downloads.length, 1)
  await page.context().setOffline(true)
  await page.locator('#connection').waitFor()
  assert.ok(await page.isDisabled('#save-passes') && await page.isVisible('#pass-retry'))
  await page.clock.fastForward(61000)
  assert.equal(await page.getAttribute('#pass-retry', 'href'), null)
  assert.ok(await page.isEnabled('#pdf'))
})

test('an open offline tab advances to the layover day and keeps a manually chosen day', async t => {
  const { page, state } = await planner(t, { now: start - 26 * 60 })
  await page.context().setOffline(true)
  await page.locator('#connection').waitFor()
  assert.match(await page.innerText('#connection'), /Session ends/)
  const active = '#days [aria-pressed=true]'
  assert.equal(await page.getAttribute(active, 'data-day'), '2031-03-02')
  await page.clock.fastForward(65000)
  assert.equal(await page.getAttribute(active, 'data-day'), '2031-03-03')
  assert.match(await page.innerText('#next'), /FN21/)
  for (const width of [1200, 320]) await page.setViewportSize({ width, height: 720 })
  await page.waitForFunction(() => {
    const day = document.querySelector('#days [aria-pressed=true]').getBoundingClientRect()
    return day.left >= 0 && day.right <= innerWidth
  })
  await page.click('[data-day="2031-03-01"]')
  await page.clock.fastForward(61000)
  assert.equal(await page.getAttribute(active, 'data-day'), '2031-03-01')
  assert.deepEqual(state.requests, ['/blonien/session'])
})

test('stale plans stay readable until expiry and a retry only refreshes the session', async t => {
  const { page, state } = await planner(t, { passPlanId: undefined })
  state.status = 503
  await page.clock.fastForward(61000)
  await page.locator('#connection').waitFor()
  assert.match(await page.innerText('#connection'), /Mar 2/)
  await page.click('[href="#bookings"]')
  assert.ok(await page.isVisible('#pdf') && await page.isHidden('#passes'))
  assert.match(await page.innerText('.travel-copies'), /No pass PDF attached/)
  state.status = 200
  state.data.now += 61
  await page.click('#retry-trip')
  await page.locator('#connection').waitFor({ state: 'hidden' })
  assert.ok(state.requests.every(p => p === '/blonien/session'))
  await page.context().setOffline(true)
  await page.locator('#connection').waitFor()
  await page.clock.fastForward(7200000)
  await page.locator('#gate').waitFor()
  assert.doesNotMatch(await page.textContent('body'), /EXAMPLE|Trail shuttle|Sam Example|FN21/)
})

test('a failed refresh keeps a conflicting draft private until a deliberate reload or sign-out', async t => {
  const { page, state } = await planner(t)
  await page.click('[href="#bookings"]')
  await page.click('#expand')
  await page.click('#reservations .entry-actions button')
  await page.fill('#plan [name=title]', 'My revised shuttle')
  state.conflict = true
  await page.click('#plan button.primary')
  await page.locator('#reload-entry').waitFor()
  state.status = 503
  await page.click('#reload-entry')
  await page.locator('#plan .error').filter({ hasText: 'connection' }).waitFor()
  assert.equal(await page.inputValue('#plan [name=title]'), 'My revised shuttle')
  state.status = 200
  state.data.plans[0].title = 'Changed by someone else'
  await page.click('#reload-entry')
  await page.waitForFunction(() => document.querySelector('#plan [name=title]').value === 'Changed by someone else')
  assert.ok(await page.isHidden('#connection'))
  assert.equal(state.requests.filter(p => p === '/blonien/save').length, 1)
  await page.click('#plan .cancel')
  state.status = 401
  await page.clock.fastForward(61000)
  await page.locator('#gate').waitFor()
  assert.equal(await page.inputValue('#plan [name=title]'), '')
  assert.doesNotMatch(await page.textContent('body'), /My revised shuttle|Changed by someone else/)
})

test('offline Stop from the itinerary stops fixes immediately and confirms removal on reconnect', async t => {
  const { page, state } = await planner(t)
  state.locations = []
  await page.click('[href="#family-panel"]')
  assert.equal(await page.evaluate(() => window.fixes), 0)
  await page.click('#share-location')
  await page.locator('#location-status').filter({ hasText: 'Sharing on' }).waitFor()
  await page.click('[href="#itinerary"]')
  await page.context().setOffline(true)
  await page.locator('#connection').waitFor()
  await page.click('#share-stop')
  const pending = page.locator('#trip > .warning').filter({ hasText: 'unconfirmed' })
  await pending.waitFor()
  assert.ok(await page.isHidden('#sharing'))
  assert.ok(!state.locations.some(r => r.action === 'stop'))
  await page.emulateMedia({ media: 'print' })
  assert.ok(await pending.isHidden())
  await page.emulateMedia({ media: 'screen' })
  await page.context().setOffline(false)
  await pending.waitFor({ state: 'hidden' })
  await page.clock.fastForward(30000)
  assert.equal(await page.evaluate(() => window.fixes), 1)
  assert.deepEqual(state.locations.filter(r => r.action === 'stop'), [{ action: 'stop', token: 'fixture', viewId: 'sample' }])
  assert.ok(!state.locations.some(r => r.action === 'clear'))
})
