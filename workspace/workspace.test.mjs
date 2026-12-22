import assert from 'node:assert/strict'
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from './server.mjs'
import { catalog } from './catalog.mjs'
import { readPreview } from './previews.mjs'

async function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-test-'))
  let { server, origin } = await start(directory, 0, options)
  const stop = () => new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
  t.after(async () => {
    if (server.listening) await stop()
    rmSync(directory, { force: true, recursive: true })
  })
  async function restart() {
    await stop()
    server = (await start(directory, Number(new URL(origin).port), options)).server
  }
  return { origin, server, restart, launcher: join(directory, options.tailnet ?? '', 'Setup.html') }
}

function post(origin, path, body, source = origin) {
  return fetch(origin + path, {
    method: 'POST', headers: { Origin: source, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('the locked server exposes only the entry and public assets', async t => {
  const { origin, launcher, server } = await fixture(t)
  assert.equal(server.address().address, '127.0.0.1')
  assert.equal(statSync(launcher).mode & 0o777, 0o600)
  const page = await fetch(origin)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  for (const response of [page, await fetch(origin + '/app.js'), await fetch(origin + '/app.css')]) {
    assert.doesNotMatch(await response.text(), /matterkeep\.com|#setup=|project-registry\.md|musky|bijou|subkey|\bbho\b/i)
  }
  assert.equal((await fetch(origin.replace('localhost', '127.0.0.1'))).status, 403)
  for (const path of ['/Setup.html', '/owner.sqlite', '/project-registry.md', '/catalog', '/auth/finish',
    '/preview', '/preview?id=bijou:icon', '/experiments/lounge/party/art/synth.webp']) {
    assert.equal((await fetch(origin + path)).status, 404)
  }
  for (const path of ['/preview', '/active', '/lock']) {
    assert.equal((await post(origin, path, { id: 'bijou:icon', grant: 'unknown' })).status, 403)
  }
  for (const action of ['register', 'unlock']) {
    const res = await post(origin, '/auth/begin', { action, setup: 'x'.repeat(43) })
    assert.equal(res.status, 403)
  }
  assert.equal((await post(origin, '/auth/finish', { challenge: 'missing' })).status, 403)
})

test('the catalog keeps distinct projects in a shared checkout and lists only approved documents', () => {
  const { projects, files } = catalog()
  const byAlias = new Map(projects.map(project => [project.alias, project]))
  assert.equal(byAlias.size, 12)
  for (const project of projects) {
    assert.match(project.date, /^\d{4}-\d\d-\d\d$/)
    assert.ok(project.note)
    assert.ok(project.guidance)
    assert.ok(project.source)
    assert.ok(project.summary)
  }
  assert.match(byAlias.get('family-nest').source, /experiments\/family-nest/)
  assert.equal(byAlias.get('family-nest').links.length, 3)
  assert.deepEqual(byAlias.get('milestones').links, [])
  assert.equal(byAlias.get('milestones').socket, 'wss://milestones.lounge.fyi/play')
  assert.deepEqual(byAlias.get('musky-theory').links, ['https://muskytheory.com/'])
  assert.equal(byAlias.get('musky-theory').name, 'Musky Theory')
  assert.match(byAlias.get('musky-theory').source, /\.\.\/MuskyTheory/)
  assert.deepEqual(byAlias.get('bijou').links, [])
  assert.ok(byAlias.get('bijou').locations.includes('experiments/barrys-bijou/run.md'))
  assert.match(byAlias.get('bijou').source, /experiments\/barrys-bijou/)
  assert.deepEqual(byAlias.get('subkey').links, ['https://subkey.party/'])
  assert.match(byAlias.get('subkey').source, /experiments\/lounge\/party/)
  assert.deepEqual(files.map(file => file.path), [
    'project-registry.md', 'README.md', 'docs/roadmap.md', 'docs/operator-guide.md',
  ])
})

test('only named local assets are readable, with a scoped Subkey guide', async () => {
  const assets = catalog().projects.flatMap(project => project.assets)
  assert.equal(new Set(assets.map(asset => asset.id)).size, 18)
  for (const asset of assets) {
    assert.match(asset.path, /^(?:\.\.\/MuskyTheory\/(?:assets\/home\/|docs\/pilot\.md)|experiments\/(?:barrys-bijou\/|lounge\/(?:party\/art\/|README\.md)))/)
    if (asset.alias === 'musky-theory' && !existsSync(join(import.meta.dirname, '../../MuskyTheory'))) continue
    const result = await readPreview(asset.id)
    assert.equal(result?.type, asset.type, asset.path)
    assert.ok(result.content.length)
    if (asset.id === 'subkey:guide') {
      assert.match(result.content.toString(), /### First meeting/)
      assert.doesNotMatch(result.content.toString(), /Barry’s Lounge|AT Protocol Spaces pilot/)
    }
  }
  for (const id of ['__proto__', null, ['bijou:icon'], 'subkey:../README.md', 'bijou:../../OKF', 'README.md']) {
    assert.equal(await readPreview(id), null)
  }
})

test('a missing checkout, linked directory or linked file cannot redirect an approved preview', async t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-link-')))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const directory = join(base, 'experiments/barrys-bijou')
  const source = join(base, 'README.md')
  const file = join(directory, 'README.md')
  writeFileSync(source, 'test')
  mkdirSync(join(base, 'experiments'))
  assert.equal(await readPreview('bijou:guide', base), null)
  symlinkSync(base, directory)
  assert.equal(await readPreview('bijou:guide', base), null)
  rmSync(directory)
  mkdirSync(directory)
  symlinkSync(source, file)
  assert.equal(await readPreview('bijou:guide', base), null)
  rmSync(file)
  linkSync(source, file)
  assert.equal(await readPreview('bijou:guide', base), null)
})

const executablePath = process.env.CHROMIUM || chromium.executablePath()
const browserOptions = {
  skip: !existsSync(executablePath) && 'Set CHROMIUM to a local Chrome or Chromium executable',
  timeout: 30_000,
}

async function withAuthenticator(t) {
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
  return page
}

test('owner enrollment, verified unlock, replay rejection, lock and restart', browserOptions, async t => {
  const { origin, launcher, restart } = await fixture(t)
  const page = await withAuthenticator(t)
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const finish = () => page.waitForResponse(response => response.url() === origin + '/auth/finish')
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  const enrollment = finish()
  await click('Create passkey')
  assert.deepEqual(await (await enrollment).json(), { registered: true })
  assert.equal(existsSync(launcher), false)
  assert.equal((await post(origin, '/auth/begin', { action: 'register' })).status, 403)
  assert.equal((await post(origin, '/auth/begin', { action: 'unlock' }, 'http://localhost:9999')).status, 403)
  const options = await (await post(origin, '/auth/begin', { action: 'unlock' })).json()
  assert.equal(options.userVerification, 'required')
  assert.equal((await post(origin, '/auth/finish', { challenge: options.challenge, credential: {} })).status, 403)
  const signIn = finish()
  await click('Unlock with passkey')
  const signed = await signIn
  assert.equal(signed.status(), 200)
  assert.equal(signed.headers()['cache-control'], 'no-store')
  assert.equal((await post(origin, '/auth/finish', signed.request().postDataJSON())).status, 403)
  await page.getByText('Milestones', { exact: true }).waitFor()
  await page.getByRole('searchbox').fill('family-nest')
  assert.equal(await page.locator('#results a').count(), 1)
  await page.locator('#results a').click()
  await page.getByRole('heading', { name: 'Family Nest' }).waitFor()
  assert.equal(await page.locator('#links a').count(), 3)
  await page.goBack()
  assert.equal(await page.getByRole('searchbox').inputValue(), 'family-nest')
  await page.getByRole('searchbox').clear()
  await page.getByRole('button', { name: /^Files/ }).click()
  await page.getByText('Project registry', { exact: true }).click()
  await page.locator('dialog pre').waitFor()
  await page.keyboard.press('Escape')
  await click('Lock')
  assert.equal(await page.locator('#workspace').count(), 0)
  await restart()
  await page.goto(origin)
  assert.equal(existsSync(launcher), false)
  await click('Unlock with passkey')
  await page.getByText('Milestones', { exact: true }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'Unlock with passkey' }).waitFor()
  assert.equal(await page.locator('#workspace').count(), 0)
  await click('Unlock with passkey')
  await page.getByText('Milestones', { exact: true }).waitFor()
  // Simulate returning from a suspended tab, where interval timers were paused.
  await page.evaluate(() => {
    const later = Date.now() + 16 * 60_000
    Date.now = () => later
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.equal(await page.locator('#workspace').count(), 0)
})

test('private project links, artwork, a film, guides and search work on a phone', browserOptions, async t => {
  const { origin, launcher } = await fixture(t)
  const other = await fixture(t)
  const page = await withAuthenticator(t)
  await page.setViewportSize({ width: 375, height: 812 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const requests = []
  page.on('request', req => { if (req.url().startsWith('http')) requests.push(req.url()) })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  await click('Create passkey')
  await page.getByRole('button', { name: 'Unlock with passkey' }).waitFor()
  await page.goto(origin + '/#project=bijou')
  assert.equal(await page.locator('#project').count(), 0)
  const signed = page.waitForResponse(response => response.url() === origin + '/auth/finish')
  await click('Unlock with passkey')
  const { grant } = await (await signed).json()
  const access = { grant, id: 'bijou:icon' }
  assert.equal((await post(other.origin, '/preview', access)).status, 403)
  assert.equal((await post(origin, '/preview', access, other.origin)).status, 403)
  assert.equal((await post(origin, '/preview', { grant, id: '../README.md' })).status, 404)
  const image = await post(origin, '/preview', access)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal(image.headers.get('cache-control'), 'no-store')
  assert.equal((await post(origin, '/active', { grant })).status, 204)
  await page.getByRole('heading', { name: 'Bijou', exact: true }).waitFor()
  assert.equal(await page.locator('#links a').count(), 0)
  await page.waitForFunction(() => document.querySelector('#cover img')?.naturalWidth > 0)
  assert.equal(await page.locator('#asset-list button').count(), 6)
  await click('Watch opening reel')
  await page.locator('dialog video[controls]').waitFor()
  const movie = await page.locator('dialog video').getAttribute('src')
  assert.ok(movie.startsWith('blob:'))
  await click('Close')
  await page.locator('dialog video').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), movie), false)
  await page.locator('#back').click()
  await page.getByRole('link', { name: /Subkey/ }).click()
  await page.getByRole('heading', { name: 'Subkey', exact: true }).waitFor()
  assert.equal(await page.locator('#links a').getAttribute('href'), 'https://subkey.party/')
  await page.getByRole('button', { name: /^First meeting guide/ }).click()
  await page.locator('#detail pre').waitFor()
  assert.match(await page.locator('#detail pre').textContent(), /### First meeting/)
  await page.keyboard.press('Escape')
  await page.locator('#back').click()
  await page.getByRole('searchbox').fill('Lure Atlas')
  await page.getByRole('link', { name: /Musky Theory/ }).click()
  await page.getByRole('heading', { name: 'Musky Theory', exact: true }).waitFor()
  assert.equal(await page.locator('#links a').getAttribute('href'), 'https://muskytheory.com/')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#back').click()
  await page.getByRole('button', { name: /^Assets/ }).click()
  await page.getByRole('searchbox').fill('disco.webp')
  assert.equal(await page.locator('#cards button').count(), 1)
  await page.locator('#cards button').click()
  await page.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth === 1920)
  await page.keyboard.press('Escape')
  const locked = page.waitForResponse(response => response.url() === origin + '/lock')
  await click('Lock')
  assert.equal((await locked).status(), 204)
  assert.equal((await post(origin, '/preview', access)).status, 403)
  assert.equal((await post(origin, '/active', { grant })).status, 403)
  assert.ok(requests.every(url => url.startsWith(origin + '/') && !url.includes(grant)))
  assert.deepEqual(errors, [])
})

const tailnet = 'test-mac.example.ts.net'
const remote = `https://${tailnet}:8765`

// Simulate Serve's forwarding to the loopback backend, without configuring a
// tailnet or sending test passkeys or traffic to an external hostname.
function forward(server, host, path, payload, origin) {
  return new Promise((resolve, reject) => {
    const headers = { host }
    if (origin) Object.assign(headers, { origin, 'content-type': 'application/json' })
    const req = request({
      hostname: '127.0.0.1', port: server.address().port, method: payload ? 'POST' : 'GET',
      path, headers,
    }, async res => {
      const chunks = []
      for await (const chunk of res) chunks.push(chunk)
      resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) })
    })
    req.on('error', reject)
    req.end(payload)
  })
}

test('the Mac shortcut only redirects the root and the proxy pins its own origin', async t => {
  const local = await fixture(t, { redirectTo: tailnet })
  const proxy = await fixture(t, { tailnet })
  const short = `matterkeep:${local.server.address().port}`
  const host = new URL(remote).host
  const result = await forward(local.server, short, '/')
  assert.equal(result.status, 302)
  assert.equal(result.headers.location, remote + '/#')
  assert.equal((await forward(local.server, short, '/auth/begin', '{}', remote)).status, 403)
  assert.equal((await forward(local.server, host, '/')).status, 403)
  assert.equal((await forward(proxy.server, new URL(local.origin).host, '/')).status, 403)
  assert.equal((await forward(proxy.server, host, '/auth/begin', '{}', local.origin)).status, 403)
  assert.equal((await forward(proxy.server, host, '/Setup.html')).status, 404)
  assert.equal((await forward(proxy.server, host, '/auth/begin', '{"action":"register"}', remote)).status, 403)
})

test('the HTTPS hostname can enroll and unlock with its own passkey', browserOptions, async t => {
  const { server, origin, launcher } = await fixture(t, { tailnet })
  const page = await withAuthenticator(t)
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.protocol === 'file:') return route.continue()
    if (url.origin !== remote) return route.abort()
    const result = await forward(server, url.host, url.pathname, req.postDataBuffer(), req.headers().origin)
    await route.fulfill(result)
  })
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  const begin = page.waitForResponse(response => response.url() === origin + '/auth/begin')
  await page.getByRole('button', { name: 'Create passkey' }).click()
  assert.equal((await (await begin).json()).rp.id, tailnet)
  const signed = page.waitForResponse(response => response.url() === origin + '/auth/finish')
  await page.getByRole('button', { name: 'Unlock with passkey' }).click()
  const { grant, idle } = await (await signed).json()
  await page.getByText('Milestones', { exact: true }).waitFor()
  await page.getByText('Private tailnet', { exact: true }).last().waitFor()
  await page.waitForFunction(() => document.querySelector('#cards a[href="#project=bijou"] img')?.naturalWidth > 0)
  const later = Date.now() + idle + 1
  t.mock.method(Date, 'now', () => later)
  const stale = await forward(server, new URL(remote).host, '/preview', JSON.stringify({ grant, id: 'bijou:icon' }), remote)
  assert.equal(stale.status, 403)
})
