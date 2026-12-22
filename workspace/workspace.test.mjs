import assert from 'node:assert/strict'
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from './server.mjs'
import { catalog } from './catalog.mjs'
import { createChat } from './chat.mjs'
import { buildConnections } from './connections.mjs'
import { preferences, updatePreferences } from './preferences.mjs'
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
  for (const response of [page, await fetch(origin + '/app.js'), await fetch(origin + '/app.css'),
    await fetch(origin + '/chat.js'), await fetch(origin + '/desk.js'), await fetch(origin + '/trusted.js'),
    await fetch(origin + '/connections.js')]) {
    assert.equal(response.status, 200)
    assert.doesNotMatch(await response.text(),
      /matterkeep\.com|#setup=|project-registry\.md|musky|bijou|subkey|\bbho\b|familynest|milestones|docker|notes save/i)
  }
  assert.equal((await fetch(origin.replace('localhost', '127.0.0.1'))).status, 403)
  for (const path of ['/Setup.html', '/owner.sqlite', '/project-registry.md', '/catalog', '/auth/finish',
    '/connections', '/connections.mjs', '/catalog.mjs',
    '/preferences.json', '/preferences', '/chat/status', '/chat/connect', '/chat/stop', '/chat',
    '/preview', '/preview?id=bijou:icon', '/experiments/lounge/party/art/synth.webp']) {
    assert.equal((await fetch(origin + path)).status, 404)
  }
  for (const path of ['/preview', '/active', '/check', '/close', '/lock', '/lock-all', '/preferences',
    '/chat/status', '/chat/connect', '/chat/stop', '/chat']) {
    assert.equal((await post(origin, path, { id: 'bijou:icon', grant: 'unknown' })).status, 403)
  }
  for (const action of ['register', 'unlock']) {
    const res = await post(origin, '/auth/begin', { action, setup: 'x'.repeat(43) })
    assert.equal(res.status, 403)
  }
  assert.equal((await post(origin, '/auth/finish', { challenge: 'missing' })).status, 403)
})

test('workspace settings only accept private shortcuts and known project aliases; unsafe files stay intact', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-settings-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'preferences.json')
  const source = join(directory, 'other')
  const aliases = new Set(['bijou'])
  const save = change => updatePreferences(directory, { revision: 0, ...change }, aliases).status
  for (const nas of ['javascript:alert(1)', 'http://nas.local/', 'https://example.com/',
    'https://login:password@nas.local/', 'https://nas.local/?key=secret', 'https://nas.local/#token',
    'https://nas.local.example.org', 'https://127.0.0.1:8989', 'https://100.128.0.1', 'https://172.32.0.1']) {
    assert.equal(save({ action: 'nas', nas }), 400, nas)
  }
  const area = { name: 'Test', note: '', projects: [], paused: false }
  for (const invalid of [{ name: '  ' }, { note: 'a'.repeat(1001) }, { projects: ['unknown'] }, { paused: 1 }]) {
    assert.equal(save({ action: 'area', area: { ...area, ...invalid } }), 400)
  }
  assert.equal(existsSync(file), false)
  for (const nas of ['https://nas.local:5001/', 'https://test.example.ts.net/', 'https://10.0.0.2/',
    'https://192.168.1.253/', 'https://100.64.1.2/', 'https://172.31.255.255/', 'https://[fd00::1]/']) {
    assert.equal(save({ action: 'nas', nas }), 200)
    assert.equal(preferences(directory).nas, nas)
    rmSync(file)
  }
  writeFileSync(source, 'private', { mode: 0o600 })
  for (const link of [symlinkSync, linkSync]) {
    link(source, file)
    assert.equal(preferences(directory), null)
    assert.equal(save({ action: 'nas', nas: '' }), 503)
    rmSync(file)
  }
  writeFileSync(file, 'broken', { mode: 0o600 })
  assert.equal(save({ action: 'area', area }), 503)
  assert.equal(readFileSync(file, 'utf8'), 'broken')
  assert.equal(readFileSync(source, 'utf8'), 'private')
})

test('the HTTP exception requires a separately confirmed Tailscale IP and port and ends on replacement', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-tailnet-nas-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const address = 'http://100.101.102.103:5000/'
  function set(nas, confirmedHTTP) {
    const revision = preferences(directory).revision
    return updatePreferences(directory, { action: 'nas', revision, nas, confirmedHTTP: nas },
      new Set(), { confirmedHTTP }).status
  }
  for (const bad of ['http://100.63.255.255:5000/', 'http://100.128.0.0:5000/', 'http://nas.example.ts.net:5000/',
    'http://192.168.0.2:5000/', 'http://localhost:5000/', 'http://100.101.102.103.example.org:5000/',
    'http://user@100.101.102.103:5000/', address + '?token=secret', address + '#login', address + 'files',
    address + 'files/..', 'http://0x64.101.102.103:5000/']) {
    assert.equal(set(bad, bad), 400, bad)
  }
  assert.equal(set(address), 400)
  assert.equal(set(address, address), 200)
  assert.equal(set(address.slice(0, -1)), 200)
  assert.equal(set('http://100.101.102.104:5000/'), 400)
  assert.equal(set('http://100.101.102.103:5001/'), 400)
  assert.equal(set('http://100.101.102.103/'), 400)
  assert.equal(preferences(directory).nas, address)
  assert.equal(set('https://nas.local:5001/'), 200)
  assert.equal(set(address), 400)
  assert.equal(set(address, address), 200)
  assert.equal(set(''), 200)
  assert.equal(set(address), 400)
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

test('connections preserve project, component and route identities across shared locations', () => {
  const { projects, connections } = catalog()
  assert.equal(new Set(connections.map(item => item.id)).size, connections.length)
  const parts = projects.flatMap(project => project.components.map(part => `${project.alias}:${part.key}`))
  assert.equal(parts.length, 17)
  assert.equal(new Set(parts).size, parts.length)
  assert.ok(projects.every(project => project.components.length))
  const hosts = connections.filter(item => item.kind === 'host')
  assert.deepEqual(hosts.map(item => item.name), ['matterkeep.com'])
  assert.deepEqual(hosts[0].entries.map(entry => [entry.alias, entry.detail]), [
    ['landing', '/'], ['barry', '/barry/'], ['litigation', '/litigation/'], ['bho', '/bho/'], ['cove', '/bloniencove/'],
  ])
  const checkouts = connections.filter(item => item.kind === 'checkout')
  assert.deepEqual(checkouts.map(item => item.entries.map(entry => entry.alias)), [
    ['landing', 'barry', 'design'], ['milestones', 'family-nest', 'bijou', 'subkey'],
  ])
  const operating = connections.filter(item => item.kind === 'operation')
  assert.equal(operating.length, 6)
  for (const entry of operating.flatMap(item => item.entries)) {
    assert.ok(parts.includes(`${entry.alias}:${entry.component}`))
    assert.equal(entry.date, projects.find(project => project.alias === entry.alias).date)
    assert.ok(!['bijou', 'subkey', 'litigation'].includes(entry.alias))
  }
  const session = operating.find(item => item.id === 'mac-session')
  assert.deepEqual(session.entries.map(entry => [entry.alias, entry.component, entry.relation]), [
    ['family-nest', 'web', 'requires'], ['milestones', 'game', 'used'],
  ])
  const game = projects.find(project => project.alias === 'milestones')
  const neighbor = { alias: 'neighbor', source: '', links: ['https://milestones.lounge.fyi/other', 'https://[invalid'] }
  const [shared] = buildConnections([game, neighbor]).filter(item => item.kind === 'host')
  assert.deepEqual(shared.entries.map(entry => entry.detail), ['/play', '/other'])
})

test('changed evidence drops the affected operating links while keeping other uses and shared locations', () => {
  const { projects } = catalog()
  const site = projects.find(project => project.alias === 'family-nest')
  const game = projects.find(project => project.alias === 'milestones')
  for (const change of [{ date: '2026-12-22' }, { note: site.note.replace('Hosting requires', 'Hosting no longer requires') },
    { components: [] }, { note: undefined }]) {
    const records = buildConnections([{ ...site, ...change }, game])
    assert.deepEqual(records.filter(item => item.kind === 'operation').map(item => item.id), ['mac-session', 'game-tunnel'])
    assert.deepEqual(records.find(item => item.id === 'mac-session').entries.map(entry => entry.alias), ['milestones'])
    assert.equal(records.find(item => item.kind === 'checkout').entries.length, 2)
  }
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
  const context = await browser.newContext()
  const page = await context.newPage()
  await addAuthenticator(page)
  return page
}

async function addAuthenticator(page) {
  page.setDefaultTimeout(8000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
}

async function enrolledPage(t, options = {}) {
  const setup = await fixture(t, options)
  const { origin, launcher } = setup
  const page = await withAuthenticator(t)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))
  const click = name => page.getByRole('button', { name, exact: true }).click()
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  await click('Create passkey')
  const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish'
    && res.request().postDataJSON().credential?.type === 'public-key'
    && !!res.request().postDataJSON().credential.response?.signature)
  await click('Unlock with passkey')
  const { grant } = await (await signed).json()
  return { ...setup, page, click, grant }
}

test('connections link back to the exact component and registry evidence and preserve both searches', browserOptions, async t => {
  const { page, click, launcher } = await enrolledPage(t)
  const library = page.getByRole('searchbox', { name: /Search projects/ })
  await library.fill('Hosted site and planner')
  assert.equal(await page.locator('#results a').count(), 1)
  await page.getByRole('link', { name: 'Connections' }).click()
  await click('Operations')
  const search = page.getByRole('searchbox', { name: 'Search connections' })
  const results = page.locator('#connection-results')
  await search.fill('family DOCKER')
  assert.deepEqual(await results.locator('h3').allTextContents(), ['Docker'])
  await results.getByRole('link').click()
  await results.getByText('2026-12-21').waitFor()
  assert.match(await page.locator('#connection-intro').textContent(), /availability hasn’t been checked/)
  await results.getByText('Read registry evidence').click()
  assert.match(await results.locator('details[open] p').textContent(), /Hosting requires .*Docker/)
  await click('View registry')
  await page.locator('#detail pre').waitFor()
  assert.equal(await page.locator('#detail code').textContent(), 'project-registry.md')
  await click('Close')
  await results.getByRole('link', { name: 'Family Nest' }).click()
  await page.getByRole('heading', { name: 'Family Nest' }).waitFor()
  const parts = page.locator('#project-parts')
  assert.deepEqual(await parts.locator('h3').allTextContents(), ['Hosted site and planner', 'Trip API', 'iPhone app'])
  assert.equal(await parts.locator('small').textContent(), 'Hosting requirements · 2026-12-21')
  assert.equal(await parts.locator('> div:has(a)').count(), 1)
  await parts.getByRole('link', { name: 'Mac session' }).click()
  await results.getByText('2026-12-17').waitFor()
  assert.deepEqual(await results.locator('strong').allTextContents(), [
    'Hosted site and planner · Hosting requirements', 'Game server · Recorded use',
  ])
  await page.goBack()
  await page.locator('#project').waitFor()
  assert.equal(await page.locator('#back').getAttribute('href'), '#connection=docker')
  await page.locator('#back').click()
  await page.getByRole('heading', { name: 'Docker' }).waitFor()
  await page.locator('#connections-back').click()
  assert.equal(await search.inputValue(), 'family DOCKER')
  assert.equal(await page.locator('#connection-filters [aria-pressed=true]').textContent(), 'Operations')
  await click('Shared locations')
  await results.getByText(/No connections match/).waitFor()
  await page.locator('#connections-back').click()
  assert.equal(await library.inputValue(), 'Hosted site and planner')
  assert.equal(existsSync(join(dirname(launcher), 'preferences.json')), false)
})

test('phone connections support private bookmarks and shared checkouts without visiting other services', browserOptions, async t => {
  const { page, origin, click } = await enrolledPage(t)
  const outbound = []
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    outbound.push(url.origin)
    return route.abort()
  })
  await page.setViewportSize({ width: 320, height: 700 })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  await page.goto(origin + '/#connections')
  await click('Components')
  await page.getByRole('searchbox').fill('Bijou Mac')
  await page.locator('#connection-results').getByRole('link', { name: /Mac app/ }).click()
  await page.locator('#project-connections').waitFor()
  assert.equal(await page.locator('#project-parts a').count(), 0)
  assert.ok(await fits())
  await page.locator('#shared-locations a').click()
  await page.locator('#connection-results article').first().waitFor()
  const bookmark = page.url()
  assert.match(bookmark, /#connection=checkout-/)
  await page.reload()
  assert.equal(await page.locator('#workspace').count(), 0)
  assert.doesNotMatch(await page.content(), /bijou|subkey|experiments\//i)
  await click('Unlock with passkey')
  const results = page.locator('#connection-results')
  await results.getByRole('link', { name: 'Subkey' }).waitFor()
  assert.equal(page.url(), bookmark)
  assert.equal(await results.locator('article').count(), 4)
  assert.match(await page.locator('#connection-intro').textContent(), /Shared checkout/)
  assert.match(await results.textContent(), /experiments\/barrys-bijou\//)
  assert.ok(await fits())
  await page.goto(origin + '/#connection=missing')
  await page.getByText(/missing from the current catalog/).waitFor()
  assert.ok(await fits())
  await click('Lock')
  assert.equal(page.url(), origin + '/')
  assert.doesNotMatch(await page.content(), /bijou|subkey|experiments\//i)
  assert.deepEqual(outbound, [])
})

test('areas, original project links and the NAS shortcut survive a restart; competing edits fail safely', browserOptions, async t => {
  const { page, origin, grant, click, launcher, restart } = await enrolledPage(t)
  const file = join(dirname(launcher), 'preferences.json')
  assert.equal(existsSync(file), false)
  const note = 'Which films are silent? <img src="https://example.invalid/">'
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByText('Home Hub', { exact: true }).waitFor()
  assert.equal(await page.locator('#nas-name a').count(), 0)
  assert.ok(await fits())
  await click('Add area')
  await page.getByLabel('Area of interest').fill('Cinema')
  await page.getByLabel(/Question or note/).fill(note)
  await page.getByLabel('Bijou').check()
  await page.getByLabel('Subkey').check()
  await click('Save area')
  await click('Cinema')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const settings = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(settings.areas[0].projects.sort(), ['bijou', 'subkey'])
  assert.equal((await post(origin, '/preferences', { grant, revision: 0, action: 'nas', nas: '' })).status, 409)
  assert.equal((await post(origin, '/preferences', { grant, revision: 1, action: 'nas', nas: '' }, 'https://wrong.example')).status, 403)
  assert.equal(await page.locator('#areas article p').textContent(), note)
  assert.equal(await page.locator('#areas img').count(), 0)
  await page.locator('#areas a[href="#project=bijou"]').click()
  await page.getByText('Active areas: Cinema').waitFor()
  await page.locator('#back').click()
  await page.getByRole('searchbox').fill('silent')
  assert.equal(await page.locator('#areas article').count(), 1)
  await page.getByRole('searchbox').clear()
  await click('Edit')
  await page.locator('#area-name').fill('Film history')
  await click('Save area')
  await page.locator('#areas h3').getByText('Film history').waitFor()
  await click('Pause')
  await page.locator('#paused-areas article').waitFor()
  await page.locator('[data-view=projects]').click()
  await page.getByText('All areas are paused.').waitFor()
  await page.locator('[data-view=areas]').click()
  await click('Resume')
  await page.locator('#active-areas article').waitFor()
  await page.locator('[data-view=projects]').click()
  await click('Set up')
  await page.locator('#nas-url').fill('https://public.example/')
  await click('Save shortcut')
  await page.getByText(/Enter a private HTTPS/).waitFor()
  await page.locator('#nas-url').fill('https://nas.local:5001/files')
  await click('Save shortcut')
  const nas = page.locator('#nas-name a')
  assert.equal(await nas.getAttribute('href'), 'https://nas.local:5001/files')
  assert.equal(await nas.getAttribute('rel'), 'noopener noreferrer')
  await page.setViewportSize({ width: 320, height: 680 })
  assert.ok(await fits())
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Film history|nas\.local:5001/)
  await restart()
  await page.reload()
  await click('Unlock with passkey')
  await click('Film history')
  await click('Edit')
  page.once('dialog', dialog => dialog.accept())
  await click('Remove area')
  await page.getByText('Add a topic or question to get started.').waitFor()
  assert.equal(preferences(dirname(launcher)).areas.length, 0)
  assert.equal(preferences(dirname(launcher)).nas, 'https://nas.local:5001/files')
})

test('a confirmed NAS link is private, has a Tailscale reminder and never connects automatically', browserOptions, async t => {
  const { origin, launcher, page, click, grant } = await enrolledPage(t)
  const directory = dirname(launcher)
  const nas = 'http://100.101.102.103:5000/'
  const outbound = []
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    outbound.push(url.origin)
    return route.abort()
  })
  const set = { grant, action: 'nas', nas, revision: 0, confirmedHTTP: nas }
  assert.equal((await post(origin, '/preferences', set)).status, 400)
  assert.equal(updatePreferences(directory, set, new Set(), { confirmedHTTP: nas }).status, 200)
  await page.reload()
  assert.doesNotMatch(await page.content(), /100\.101\.102\.103/)
  await page.setViewportSize({ width: 320, height: 680 })
  await click('Unlock with passkey')
  const link = page.getByRole('link', { name: 'Synology NAS' })
  assert.equal(await link.getAttribute('href'), nas)
  assert.equal(await link.getAttribute('target'), '_blank')
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
  await page.getByText('HTTP · Connect Tailscale first').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#edit-nas').click()
  await page.getByText(/This HTTP exception ends/).waitFor()
  await page.locator('#nas-url').fill('http://100.101.102.105:5000/')
  await click('Save shortcut')
  await page.getByText(/HTTP is limited/).waitFor()
  assert.equal(preferences(directory).nas, nas)
  await page.keyboard.press('Escape')
  await click('Lock')
  assert.doesNotMatch(await page.content(), /100\.101\.102\.103/)
  assert.deepEqual(outbound, [])
})

const fakeKey = 'sk-unsloth-disposable-key-for-tests'
const localModel = { id: 'sample/Example', owned_by: 'unsloth-studio', loaded: true, context_length: 8192 }
const eventStream = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`
const finished = 'data: [DONE]\n\n'

function studioFixture() {
  const studio = {
    saved: null, requests: [], models: [localModel], status: 200,
    answer: () => new Response(eventStream('A local answer.') + finished),
  }
  studio.chat = createChat({
    keychain: {
      read: async () => studio.saved,
      save: async key => { studio.saved = key },
    },
    async transport(url, options) {
      studio.requests.push({ url, ...options })
      if (studio.status !== 200) return new Response('private Studio error', { status: studio.status })
      if (url.endsWith('/models')) return Response.json({ data: studio.models })
      return studio.answer(options.signal)
    },
  })
  return studio
}

test('chat checks the key, refuses unloaded models, and forwards only bounded local text turns', browserOptions, async t => {
  const studio = studioFixture()
  const { origin, page, click, grant, launcher } = await enrolledPage(t, { chat: studio.chat })
  const other = await fixture(t, { chat: studio.chat })
  const api = (path, fields = {}) => post(origin, path, { grant, ...fields })
  const connect = key => api('/chat/connect', { key }).then(res => res.json())
  assert.equal((await post(other.origin, '/chat/status', { grant })).status, 403)
  assert.equal((await post(origin, '/chat/connect', { grant, key: fakeKey }, other.origin)).status, 403)
  assert.deepEqual(await connect(fakeKey + '\nhelp'), { error: 'key' })
  assert.equal(studio.requests.length, 0)
  studio.status = 401
  assert.deepEqual(await connect(fakeKey), { error: 'key' })
  assert.equal(studio.saved, null)
  studio.status = 200
  studio.models = [{ ...localModel, loaded: false }, { ...localModel, task: 'image' },
    { ...localModel, id: 'external::cloud::name' }, { ...localModel, owned_by: 'third-party' }]
  assert.deepEqual(await connect(fakeKey), { connected: true, model: null, context: null })
  const user = { role: 'user', content: 'Synthetic prompt' }
  assert.deepEqual(await (await api('/chat', { messages: [user] })).json(), { error: 'model' })
  studio.models = [localModel]
  const count = studio.requests.length
  for (const messages of [[], [null], [{ role: 'system', content: 'bad' }], [user, user, user],
    [{ ...user, content: [{ type: 'image_url' }] }], [{ ...user, content: 'a'.repeat(4097) }]]) {
    assert.match((await (await api('/chat', { messages })).json()).error, /invalid|length/)
  }
  assert.equal(studio.requests.length, count)
  const data = await api('/chat', {
    messages: [{ ...user, extra: 1 }], tools: [{}], model: 'external::cloud::name',
    provider_id: 'external', url: 'https://example.com/', enable_tools: true,
  })
  assert.equal(data.headers.get('cache-control'), 'no-store')
  assert.match(await data.text(), /A local answer/)
  const last = studio.requests.at(-1)
  assert.equal(last.url, 'http://127.0.0.1:8989/v1/chat/completions')
  assert.deepEqual(JSON.parse(last.body), {
    messages: [user], stream: true, max_tokens: 1024, enable_tools: false, mcp_enabled: false,
    enable_thinking: false, context_overflow: 'error',
  })
  assert.ok(studio.requests.every(req => req.redirect === 'error'
    && req.headers.Authorization === `Bearer ${fakeKey}` && req.url.startsWith('http://127.0.0.1:8989/v1/')))
  assert.equal(existsSync(join(dirname(launcher), 'preferences.json')), false)
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  await locked
  for (const path of ['/chat/status', '/chat/connect', '/chat', '/preferences']) {
    assert.equal((await api(path)).status, 403)
  }
})

test('phone chat streams plain text, remembers recent turns, clears and cancels on stop or lock', browserOptions, async t => {
  const studio = studioFixture()
  const { origin, page, click } = await enrolledPage(t, { chat: studio.chat })
  await page.setViewportSize({ width: 375, height: 812 })
  const outgoing = []
  page.on('request', req => outgoing.push(req.url()))
  const open = () => page.getByRole('link', { name: 'Chat', exact: true }).click()
  await open()
  await page.locator('#studio-key').fill(fakeKey)
  await click('Save to Keychain')
  await page.getByText(/Unsloth · Example · 8,192 tokens/).waitFor()
  assert.equal(studio.saved, fakeKey)
  assert.equal(await page.locator('#studio-key').inputValue(), '')
  const reply = 'A private reply: <b>café</b>.'
  studio.answer = () => {
    const bytes = new TextEncoder().encode('data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}\r\n\r\n'
      + eventStream(reply) + finished)
    return new Response(new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      },
    }))
  }
  async function send(text) {
    await page.locator('#prompt').fill(text)
    await click('Send')
  }
  await send('A first question')
  await page.getByText(reply, { exact: true }).waitFor()
  assert.equal(await page.locator('#messages b').count(), 0)
  assert.doesNotMatch(await page.locator('#messages').textContent(), /hidden/)
  await send('Next question')
  await page.locator('#messages > div:nth-child(4) p').getByText(reply).waitFor()
  assert.deepEqual(JSON.parse(studio.requests.at(-1).body).messages.map(turn => turn.content),
    ['A first question', reply, 'Next question'])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('New chat')
  assert.equal(await page.locator('#messages > div').count(), 0)
  studio.answer = signal => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(eventStream('Working…')))
      signal.addEventListener('abort', () => controller.error(signal.reason), { once: true })
    },
  }))
  await send('Pause this')
  await page.getByText('Working…').waitFor()
  const stopped = studio.requests.at(-1)
  assert.equal(JSON.parse(stopped.body).messages.length, 1)
  const cancelled = page.waitForResponse(res => res.url() === origin + '/chat/stop')
  await click('Stop')
  assert.equal((await cancelled).status(), 204)
  await page.getByText('Reply stopped.').waitFor()
  assert.equal(await page.locator('#prompt').inputValue(), 'Pause this')
  assert.ok(stopped.signal.aborted)
  await click('New chat')
  await send('Lock during this reply')
  await page.getByText('Working…').waitFor()
  const pending = studio.requests.at(-1)
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  await locked
  assert.ok(pending.signal.aborted)
  assert.doesNotMatch(await page.content(), /Lock during this reply|Working…|A private reply|disposable-key/)
  assert.deepEqual(outgoing.filter(url => new URL(url).origin !== origin), [])
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0])
  await click('Unlock with passkey')
  await open()
  await page.locator('#compose').waitFor()
  assert.equal(await page.locator('#messages > div').count(), 0)
})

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

test('remembering a browser requires a passkey, survives refresh and idle, and ends on explicit lock', browserOptions, async t => {
  const studio = studioFixture()
  studio.saved = fakeKey
  const { page, click, grant: original, origin } = await enrolledPage(t, { chat: studio.chat })
  const finish = () => page.waitForResponse(res => res.url() === origin + '/auth/finish')
  const lock = async () => {
    const response = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    assert.equal((await response).status(), 204)
  }
  await lock()
  const remember = page.getByRole('checkbox', { name: /Keep me signed in/ })
  assert.equal(await remember.isChecked(), false)
  await remember.check()
  const signIn = finish()
  await click('Unlock with passkey')
  const signed = await signIn
  const { grant, remembered } = await signed.json()
  assert.ok(remembered)
  assert.notEqual(grant, original)
  const { id } = signed.request().postDataJSON().remember
  const begin = () => post(origin, '/auth/begin', { action: 'resume', id })
  const forged = await (await begin()).json()
  const invalid = { action: 'resume', challenge: forged.challenge, signature: Buffer.alloc(64).toString('base64') }
  assert.equal((await post(origin, '/auth/finish', invalid)).status, 403)
  await page.locator('#open-chat').click()
  await page.locator('#prompt').fill('This message should disappear on refresh')
  await click('Send')
  await page.getByText('A local answer.').waitFor()
  const resumed = finish()
  await page.reload()
  const next = await resumed
  const proof = next.request().postDataJSON()
  assert.equal(proof.action, 'resume')
  assert.notEqual((await next.json()).grant, grant)
  assert.equal((await post(origin, '/auth/finish', proof)).status, 403)
  assert.equal((await page.context().cookies()).length, 0)
  await page.locator('#compose').waitFor()
  assert.equal(await page.locator('#messages > div').count(), 0)
  assert.equal(await page.locator('#prompt').inputValue(), '')
  await page.locator('#chat .back').click()
  assert.equal(await page.evaluate(async () => {
    const db = await new Promise(resolve => {
      const open = indexedDB.open('inner-sanctum')
      open.onsuccess = () => resolve(open.result)
    })
    const key = db.transaction('browser').objectStore('browser').get('current')
    db.close()
    return new Promise(resolve => { key.onsuccess = () => resolve(key.result.key.extractable) })
  }), false)
  await page.evaluate(() => {
    const later = Date.now() + 48 * 60 * 60_000
    Date.now = () => later
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.locator('#workspace').waitFor()
  const otherTab = await page.context().newPage()
  await otherTab.goto(origin + '/#project=bijou')
  await otherTab.getByRole('heading', { name: 'Bijou', exact: true }).waitFor()
  const outstanding = await (await begin()).json()
  await click('Add area')
  await page.keyboard.press('Escape')
  await lock()
  await otherTab.locator('#workspace').waitFor({ state: 'detached' })
  assert.equal((await begin()).status, 403)
  assert.equal((await post(origin, '/auth/finish', { ...proof, challenge: outstanding.challenge })).status, 403)
  await page.reload()
  await page.waitForFunction(() => !document.querySelector('#authenticate').disabled)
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

async function simulateProxy(page, server) {
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.protocol === 'file:') return route.continue()
    if (url.origin !== remote) return route.abort()
    const result = await forward(server, url.host, url.pathname, req.postDataBuffer(), req.headers().origin)
    await route.fulfill(result)
  })
}

test('a trusted profile reopens after browser and app restarts; a separate HTTPS browser can revoke it', browserOptions, async t => {
  const { origin, launcher, restart } = await fixture(t)
  const profile = mkdtempSync(join(tmpdir(), 'sanctum-browser-'))
  const launch = () => chromium.launchPersistentContext(profile, { executablePath })
  let context = await launch()
  const proxy = await start(dirname(launcher), 0, { tailnet })
  t.after(async () => {
    await context.close()
    await new Promise(resolve => proxy.server.close(resolve))
    rmSync(profile, { recursive: true, force: true })
  })
  const page = context.pages()[0]
  await addAuthenticator(page)
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  await page.getByRole('button', { name: 'Create passkey' }).click()
  await page.locator('#remember').check()
  const enrolled = page.waitForResponse(res => res.url() === origin + '/auth/finish'
    && !!res.request().postDataJSON().remember)
  await page.getByRole('button', { name: 'Unlock with passkey' }).click()
  const { id } = (await enrolled).request().postDataJSON().remember
  await page.locator('#workspace').waitFor()
  await context.close()
  await restart()
  context = await launch() // Fresh browser process, no virtual authenticator attached.
  const restored = context.pages()[0]
  restored.setDefaultTimeout(6000)
  const resumed = restored.waitForResponse(res => res.url() === origin + '/auth/finish')
  await restored.goto(origin)
  await restored.locator('#workspace').waitFor()
  const { grant } = await (await resumed).json()

  const independent = await withAuthenticator(t)
  await independent.goto(origin)
  await independent.waitForFunction(() => !document.querySelector('#authenticate').disabled)
  assert.equal(await independent.locator('#workspace').count(), 0)
  const host = new URL(remote).host
  const resumeBody = JSON.stringify({ action: 'resume', id })
  assert.equal((await forward(proxy.server, host, '/auth/begin', resumeBody, remote)).status, 403)
  await simulateProxy(independent, proxy.server)
  await independent.goto(pathToFileURL(join(dirname(launcher), tailnet, 'Setup.html')).href, { waitUntil: 'commit' })
  await independent.waitForURL(remote + '/')
  await independent.getByRole('button', { name: 'Create passkey' }).click()
  await independent.locator('#remember').check()
  await independent.getByRole('button', { name: 'Unlock with passkey' }).click()
  await independent.locator('#workspace').waitFor()
  const remoteResume = independent.waitForResponse(res => res.url() === remote + '/auth/finish')
  await independent.reload()
  assert.ok((await (await remoteResume).json()).remembered)
  const locked = independent.waitForResponse(res => res.url() === remote + '/lock-all')
  independent.once('dialog', dialog => dialog.accept())
  await independent.getByRole('button', { name: 'Lock all browsers' }).click()
  assert.equal((await locked).status(), 204)
  assert.equal((await post(origin, '/check', { grant })).status, 403)
  assert.equal((await post(origin, '/auth/begin', { action: 'resume', id })).status, 403)
  await restored.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await restored.locator('#workspace').waitFor({ state: 'detached' })
  await restored.reload()
  await restored.waitForFunction(() => !document.querySelector('#authenticate').disabled)
  assert.equal(await restored.locator('#workspace').count(), 0)
})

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
  await simulateProxy(page, server)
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
