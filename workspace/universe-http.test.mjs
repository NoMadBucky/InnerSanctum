import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { createLibrary } from './library.mjs'
import { start } from './server.mjs'

const executablePath = process.env.CHROMIUM || chromium.executablePath()
const options = {
  skip: process.platform !== 'darwin' ? 'Cover thumbnails require macOS' :
    !existsSync(executablePath) && 'Set CHROMIUM to a local Chromium executable',
  timeout: 60_000,
}

async function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-universe-http-')))
  const directory = join(root, 'state'), home = join(root, 'mac')
  const open = port => start(directory, port, { library: createLibrary(home), reading: null })
  let { server, origin } = await open(0)
  const stop = () => new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
  t.after(async () => {
    if (server.listening) await stop()
    rmSync(root, { recursive: true, force: true })
  })
  async function restart() {
    const { port } = server.address()
    await stop()
    server = (await open(port)).server
  }
  function write(name, bytes) {
    const path = join(home, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, bytes)
    return path
  }
  async function post(path, input, expected = 200) {
    // The listener restarts on the same origin. Do not pool a socket across it.
    const response = await fetch(origin + path, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify(input),
    })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.ok([expected].flat().includes(response.status), `${path} ${input.action}: expected ${expected}, got ${response.status}`)
    const body = await response.text()
    if (path === '/universe' || path === '/library') assert.doesNotMatch(body, /"(key|stamp)":|[a-f0-9]{64}/)
    if (response.status === 200) return JSON.parse(body)
    assert.equal(body, '')
  }

  // Keep the page locked. Only the WebAuthn ceremonies use Chromium; Node
  // handles the signed responses and the grant, so Home never starts readers.
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
  await page.goto(origin)
  async function authenticate(action, setup) {
    const optionsJSON = await post('/auth/begin', { action, setup })
    const credential = await page.evaluate(optionsJSON => {
      const { startAuthentication, startRegistration } = window.SimpleWebAuthnBrowser
      return (optionsJSON.user ? startRegistration : startAuthentication)({ optionsJSON })
    }, optionsJSON)
    return post('/auth/finish', { challenge: optionsJSON.challenge, credential })
  }
  const setup = readFileSync(join(directory, 'Setup.html'), 'utf8').match(/#setup=([\w-]+)/)[1]
  assert.deepEqual(await authenticate('register', setup), { registered: true })
  return { write, restart, post, unlock: () => authenticate('unlock') }
}

const project = cover => ({
  accent: 'blue', start: 'assets', purpose: 'Movie journal', cover,
  relations: [{ to: 'subkey', kind: 'related', reason: 'Shared demo' }],
})
const file = cover => ({
  role: 'guide', version: '2', note: 'Print proof', featured: true,
  projects: [{ to: 'bijou', kind: 'requires', reason: 'Release notes' }],
  relations: cover ? [{ to: cover, kind: 'references', reason: 'Illustration' }] : [],
})

test('universe requires a grant and restores covers and file links only for unchanged files', options, async t => {
  const { write, restart, post, unlock } = await fixture(t)
  const png = readFileSync(new URL('./public/touch.png', import.meta.url))
  const folder = 'GitHub/InnerSanctum/experiments/barrys-bijou'
  const coverPath = write(`${folder}/Cover.png`, png)
  write(`${folder}/Broken.png`, 'invalid image data')
  write('GitHub/InnerSanctum/experiments/lounge/party/Other.png', png)
  const guidePath = write('Documents/Guide.md', 'Movie guide')

  let grant
  const universe = (input, expected) => post('/universe', { ...input, grant }, expected)
  const list = { action: 'list' }
  const artwork = (cover, revision) => ({ action: 'project', alias: 'bijou', revision, display: project(cover) })
  const guide = (id, cover, revision) => ({ action: 'file', revision, id, display: file(cover) })
  async function scan() {
    const { items } = await post('/library', { grant, view: 'files', refresh: true })
    const id = name => items.find(item => item.name === name).id
    return { cover: id('Cover.png'), guide: id('Guide.md'), broken: id('Broken.png'), other: id('Other.png') }
  }
  function check(data, { cover, guide }) {
    assert.equal(data.revision, 2)
    assert.deepEqual(data.projects.map(entry => [entry.alias, entry.display]), [['bijou', project(cover)]])
    assert.deepEqual(data.files.map(entry => [entry.item.id, entry.display]), [[guide, file(cover)]])
    assert.deepEqual(data.targets.map(entry => entry.item.id), cover ? [cover] : [])
  }

  await universe(list, 403)
  grant = (await unlock()).grant
  const first = await scan()
  await universe(artwork(first.other, 0), 400)
  await universe(artwork(first.cover, 0))
  const saved = await universe(guide(first.guide, first.cover, 1))
  check(saved, first)
  await universe({ action: 'reset-project', alias: 'bijou', revision: 1 }, 409)
  assert.deepEqual(await universe(list), saved)
  await post('/lock', { grant }, 204)
  await universe(list, 403)

  await restart()
  const reopened = await unlock()
  grant = reopened.grant
  assert.deepEqual(reopened.universe, await universe(list))
  assert.deepEqual(reopened.universe.projects[0].display, project(''))
  assert.deepEqual(reopened.universe.files, [])
  assert.deepEqual(reopened.universe.targets, [])
  const current = await scan()
  assert.notEqual(current.cover, first.cover)
  assert.notEqual(current.guide, first.guide)
  check(await universe(list), current)
  await universe(artwork(first.cover, 2), [400, 409])
  await universe(guide(first.guide, current.cover, 2), [400, 409])
  await universe(guide(current.guide, first.cover, 2), [400, 409])

  // Replace with identical bytes at the same path while the old ID is still
  // indexed. Both a cover and an outgoing edge must recheck the target.
  renameSync(write('replacement.png', png), coverPath)
  await universe(artwork(current.cover, 2), [400, 409])
  await universe(guide(current.guide, current.cover, 2), [400, 409])
  const changed = await scan()
  assert.notEqual(changed.guide, current.guide)
  await universe({ action: 'reset-file', id: current.guide, revision: 2 }, [400, 409])
  check(await universe(list), { guide: changed.guide, cover: '' })
  renameSync(write('replacement.md', 'Movie guide'), guidePath)
  await universe({ action: 'reset-file', id: changed.guide, revision: 2 }, [400, 409])
  const latest = await scan()
  assert.deepEqual(await universe(list), reopened.universe)
  await universe(artwork(latest.broken, 2), 400)
  assert.deepEqual(await universe(list), reopened.universe)
})
