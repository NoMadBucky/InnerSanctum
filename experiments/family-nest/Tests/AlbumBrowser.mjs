// Standalone like TripBrowser.mjs. All requests stay inside the mock origin.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'

const { chromium, webkit } = createRequire(new URL('../../../workspace/package.json', import.meta.url))('playwright-core')
const site = join(import.meta.dirname, '../site')
const chunk = 512 * 1024
const photo = seq => ({ id: `sample-${seq}`, seq, person: 'sam', sent: 1930300000 + seq, kind: 'photo', removable: true })

async function album(t, items = [photo(1)]) {
  const browser = process.env.WEBKIT
    ? await webkit.launch({ executablePath: process.env.WEBKIT })
    : await chromium.launch({ executablePath: process.env.CHROMIUM })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 640 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(4000)
  const state = { items }, calls = [], errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const req = route.request(), { origin, pathname, protocol } = new URL(req.url())
    if (origin === 'https://album.invalid') {
      // WebKit also intercepts reads of our in-memory previews.
      if (protocol === 'blob:') return route.continue()
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
        <link rel="stylesheet" href="/trip.css"><button class="album-open" hidden>Album</button>` })
      if (/^\/(?:[\w-]+\.js|trip\.css|assets\/fonts\/[\w-]+\.woff2)$/.test(pathname)) {
        return route.fulfill({ path: join(site, pathname) })
      }
      if (pathname === '/blonien/album' && req.method() === 'POST') {
        const { data, ...input } = req.postDataJSON()
        const { action, before, id } = input
        calls.push(input)
        if (input.as !== 'sam') errors.push('Wrong member')
        if (action === 'part' && Buffer.from(data, 'base64').length !== Math.min(chunk, input.size - input.offset)) {
          errors.push('Wrong upload part size')
        }
        if (state[action]) return state[action](route, input)
        if (action === 'list') {
          const rows = state.items.filter(item => !before || item.seq < before)
          return route.fulfill({ json: { more: rows.length > 12,
            items: rows.slice(0, 12).map(item => ({ ...item, thumbnail })) } })
        }
        if (action === 'get') return route.fulfill({ contentType: 'image/jpeg', body: Buffer.from(thumbnail, 'base64'),
          headers: id === state.tagged ? { 'x-photo-location': 'included' } : {} })
        if (action === 'remove') {
          state.items = state.items.filter(item => item.id !== id)
          return route.fulfill({ json: {} })
        }
      }
    }
    errors.push(`Unexpected request: ${pathname}`)
    return route.abort()
  })
  await page.goto('https://album.invalid/')
  const thumbnail = await page.evaluate(async () => {
    const { familyAlbumView } = await import('/album.js')
    const { createObjectURL, revokeObjectURL } = URL
    window.live = new Set()
    URL.createObjectURL = blob => {
      const url = createObjectURL(blob)
      live.add(url)
      return url
    }
    URL.revokeObjectURL = url => { live.delete(url); revokeObjectURL(url) }
    window.album = familyAlbumView('sam', (route, body) => fetch(`/blonien/${route}`, {
      method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
    }), () => album.destroy())
    const pixel = document.createElement('canvas')
    pixel.width = pixel.height = 2
    return pixel.toDataURL('image/jpeg').split(',')[1]
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const tiles = page.locator('.album-grid button')
  const choose = (padding = 0) => page.locator('.album-add input').last().setInputFiles({
    name: 'sample.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from(thumbnail, 'base64'), Buffer.alloc(padding)]),
  })
  await button('Album').click()
  await tiles.first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  t.after(() => assert.deepEqual(errors, []))
  return { page, state, button, tiles, choose, requests: action => calls.filter(call => call.action === action),
    status: () => page.innerText('.album-status'), urls: () => page.evaluate(() => live.size) }
}

async function remove(page, kind, accept = true) {
  const prompt = page.waitForEvent('dialog')
  const click = page.getByRole('button', { name: 'Remove from album' }).click()
  const dialog = await prompt
  await (accept ? dialog.accept() : dialog.dismiss())
  await click
  assert.equal(dialog.message(), `Remove this ${kind} for everyone?`)
}

async function finishLate(page, route, response) {
  await Promise.all([page.waitForEvent('requestfinished', req => req === route.request()), route.fulfill(response)])
}

test('a full tagged photo warns about location only while viewing that item', async t => {
  const { page, state, tiles, button, status, requests, choose } = await album(t, [photo(2), photo(1)])
  state.tagged = 'sample-2'
  await tiles.first().click()
  await page.locator('.album-view').waitFor()
  assert.match(await status(), /includes its location/)
  await button('‹ All photos & videos').click()
  await tiles.last().click()
  await page.locator('.album-view').waitFor()
  assert.equal(await status(), '')
  await button('‹ All photos & videos').click()
  await choose()
  state.part = (route, part) => route.fulfill({ json: { next: part.size } })
  await button('Share with family').click()
  await tiles.first().waitFor()
  assert.equal(requests('part').length, 1)
  assert.equal(Object.hasOwn(requests('part')[0], 'cameraGPS'), false)
})

test('the sender can cancel, retry and complete removal after a failed download', async t => {
  const { page, state, tiles, button, requests, urls } = await album(t)
  state.get = route => route.abort()
  await tiles.first().click()
  await button('Retry download').waitFor()
  assert.equal(await urls(), 0)
  await remove(page, 'photo', false)
  assert.equal(requests('remove').length, 0)
  state.remove = route => route.abort()
  await remove(page, 'photo')
  await page.getByText(/confirm removal/).waitFor()
  delete state.remove
  await remove(page, 'photo')
  await page.getByText(/Share the first moment/).waitFor()
  assert.deepEqual(requests('remove').map(r => r.id), ['sample-1', 'sample-1'])
  assert.equal(requests('get').length, 1)
})

test('a lost removal reply followed by a missing item clears the private preview', async t => {
  const { page, state, tiles, button, requests, urls } = await album(t)
  await tiles.first().click()
  await page.locator('.album-view').waitFor()
  assert.equal(await urls(), 1)
  state.remove = route => { state.items = []; return route.abort() }
  await remove(page, 'photo')
  await page.getByText(/confirm removal/).waitFor()
  state.remove = route => route.fulfill({ status: 404 })
  await remove(page, 'photo')
  await button('Refresh album').waitFor()
  assert.equal(await urls(), 0)
  assert.equal(await page.locator('.album-view').count(), 0)
  assert.equal(await button('Remove from album').count(), 0)
  assert.equal(requests('remove').length, 2)
  assert.equal(requests('list').length, 2)
})

test('removal can finish before another member’s video downloads; the late response is ignored', async t => {
  const { page, state, tiles, urls } = await album(t, [{ ...photo(1), person: 'lee', kind: 'video' }])
  const pending = Promise.withResolvers()
  state.get = route => pending.resolve(route)
  await tiles.first().click()
  const route = await pending.promise
  await remove(page, 'video')
  await page.getByText(/Share the first moment/).waitFor()
  await finishLate(page, route, { contentType: 'video/mp4', body: 'late' })
  assert.equal(await urls(), 0)
  assert.equal(await page.locator('.album-view').count(), 0)
})

test('a viewer can retry the download but cannot remove; expiry clears the preview', async t => {
  const { page, state, tiles, button, requests, urls } = await album(t, [{ ...photo(1), person: 'lee', removable: false }])
  state.get = route => route.fulfill({ status: 503 })
  await tiles.first().click()
  await button('Retry download').waitFor()
  assert.equal(await button('Remove from album').count(), 0)
  state.get = route => route.fulfill({ contentType: 'image/jpeg', body: 'truncated' })
  await button('Retry download').click()
  await page.getByText(/couldn’t open the photo/).waitFor()
  assert.equal(await urls(), 0)
  delete state.get
  await button('Retry download').click()
  await page.locator('.album-view').waitFor()
  assert.deepEqual(requests('get').map(r => r.id), ['sample-1', 'sample-1', 'sample-1'])
  assert.equal(await button('Remove from album').count(), 0)
  assert.equal(await urls(), 1)
  state.list = route => route.fulfill({ status: 401 })
  await button('‹ All photos & videos').click()
  await page.locator('.family-album').waitFor({ state: 'detached' })
  assert.ok(await page.locator('.album-open').isHidden())
  assert.equal(await urls(), 0)
})

test('only a lost final reply is uncertain; same-ID confirmation survives a failed gallery refresh', async t => {
  const { page, state, choose, button, requests, status, urls } = await album(t)
  await choose(chunk)
  assert.equal(requests('part').length, 0)
  state.part = route => route.abort()
  await button('Share with family').click()
  await button('Retry sharing').waitFor()
  assert.match(await status(), /Upload interrupted/)
  const final = Promise.withResolvers()
  state.part = (route, part) => part.offset ? final.resolve(route) : route.fulfill({ json: { next: chunk } })
  await button('Retry sharing').click()
  const last = await final.promise
  assert.ok(await button('Stop upload').isHidden() && await button('Done').isDisabled())
  await last.abort()
  await page.getByText(/may already be in the album/).waitFor()
  assert.doesNotMatch(await status(), /Upload interrupted/)
  // Conversion could still be underway. An interrupted retry cannot rule
  // out delivery of the original request either.
  state.part = route => route.fulfill({ status: 409 })
  await button('Retry sharing').click()
  await page.getByText(/still be finishing/).waitFor()
  state.part = route => route.abort()
  await button('Retry sharing').click()
  await page.getByText(/may already be in the album/).waitFor()
  const refresh = Promise.withResolvers()
  state.part = (route, part) => route.fulfill({ json: { next: part.size } })
  state.list = route => refresh.resolve(route)
  await button('Retry sharing').click()
  const list = await refresh.promise
  assert.match(await status(), /Shared with family/)
  assert.equal(await urls(), 0)
  await list.abort()
  await page.getByText(/Shared with family.*Couldn’t load/).waitFor()
  assert.equal(await button('Retry sharing').count(), 0)
  delete state.list
  await button('Refresh album').click()
  await page.locator('.album-grid button').waitFor()
  assert.deepEqual(requests('part').map(r => r.offset), [0, 0, chunk, 0, 0, 0])
  assert.ok(requests('part')[0].id)
  assert.equal(new Set(requests('part').map(r => r.id)).size, 1)
})

test('a rejected upload keeps the service advice; malformed acknowledgement cannot confirm sharing', async t => {
  const { page, state, choose, button, tiles, status } = await album(t)
  await choose()
  state.part = route => route.fulfill({ status: 415 })
  await button('Share with family').click()
  await page.getByText(/Try a JPEG/).waitFor()
  state.part = route => route.fulfill({ json: { next: chunk } })
  await button('Retry sharing').click()
  await page.getByText(/may already be in the album/).waitFor()
  state.part = (route, part) => route.fulfill({ json: { next: part.size } })
  await button('Retry sharing').click()
  await tiles.first().waitFor()
  assert.match(await status(), /Shared with family/)
})

test('stop and teardown invalidate pending parts and revoke all previews', async t => {
  const { page, state, choose, button, tiles, requests, urls } = await album(t)
  for (const stop of [true, false]) {
    const pending = Promise.withResolvers()
    state.part = route => pending.resolve(route)
    await choose(chunk)
    await button('Share with family').click()
    const part = await pending.promise
    if (stop) {
      await button('Stop upload').click()
      await tiles.first().waitFor()
    } else await page.evaluate(() => album.destroy())
    await finishLate(page, part, { json: { next: chunk } })
    assert.equal(await urls(), stop ? 1 : 0)
  }
  assert.equal(await page.locator('.family-album').count(), 0)
  assert.deepEqual(requests('part').map(r => r.offset), [0, 0])
})

test('Back reloads only the selected page, restores the tile position and drops stale thumbnails', async t => {
  const { page, state, button, tiles, requests, urls } = await album(t, Array.from({ length: 28 }, (_, i) => photo(28 - i)))
  await button('Load older').click()
  const tile = tiles.nth(18)
  const top = await tile.evaluate(node => {
    node.scrollIntoView({ block: 'center' })
    return node.getBoundingClientRect().top
  })
  await tile.click()
  await page.locator('.album-view').waitFor()
  assert.equal(await urls(), 1)
  state.items = state.items.filter(item => item.seq !== 16)
  state.list = route => route.abort()
  await button('‹ All photos & videos').click()
  await button('Retry older items').waitFor()
  assert.equal(await urls(), 0)
  delete state.list
  await button('Retry older items').click()
  const focused = page.locator('.album-grid button:focus')
  await focused.waitFor()
  assert.ok(Math.abs(await focused.evaluate(node => node.getBoundingClientRect().top) - top) < 2)
  assert.equal(await urls(), 12)
  assert.deepEqual(requests('list').map(r => r.before), [0, 17, 17, 17])
  await focused.click()
  await page.locator('.album-view').waitFor()
  assert.deepEqual(requests('get').map(r => r.id), ['sample-10', 'sample-10'])
  await button('Done').click()
  assert.equal(await urls(), 0)
})
