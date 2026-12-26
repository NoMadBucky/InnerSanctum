import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID, X509Certificate } from 'node:crypto'
import { EventEmitter, once } from 'node:events'
import {
  chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync,
} from 'node:fs'
import { request } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { chromium, webkit } from 'playwright-core'
import { start } from './server.mjs'
import { compareHours } from './airthings.mjs'
import { auraFrame } from './aura.mjs'
import { blueskySource } from './bluesky.mjs'
import { calendarSource } from './calendar.mjs'
import { canonFixture, jpeg as fixtureJpeg, large as canonOffset } from './canon-fixture.mjs'
import { catalog } from './catalog.mjs'
import { createChat } from './chat.mjs'
import { cloudflareSource } from './cloudflare.mjs'
import { buildConnections } from './connections.mjs'
import { containerSource } from './containers.mjs'
import { FinanceRateLimit, financeSource } from './finance.mjs'
import { genealogySource, grampsStatus } from './gramps.mjs'
import { googleHomeSource } from './google-home.mjs'
import { hdHomeRunSource } from './hdhomerun.mjs'
import { homeAssistantSource } from './home-assistant.mjs'
import { houseStudy } from './house-study.mjs'
import { upcoming } from './events.mjs'
import { knowledgeSource } from './knowledge.mjs'
import { knowledgePage } from './knowledge-page.mjs'
import { createLibrary } from './library.mjs'
import { nestCredential, nestSource } from './nest.mjs'
import { networkDeviceSource } from './network-devices.mjs'
import { networkInventorySource } from './network-inventory.mjs'
import { oasisSource } from './oasis.mjs'
import { planning } from './planning.mjs'
import { plexSource } from './plex.mjs'
import { homaticsSource, projectorSource } from './projector.mjs'
import { photoSample, samplePreviews } from './photo-samples/catalog.mjs'
import { writePhotoInventory } from './public/photo-inventory.js'
import { preferences, updatePreferences } from './preferences.mjs'
import { readPreview } from './previews.mjs'
import { feeds, parseFeed, readingSource } from './reading.mjs'
import { spacesSource } from './spaces.mjs'
import { synologySource } from './synology.mjs'
import { taskService, taskSource } from './tasks.mjs'

async function fixture(t, options = {}) {
  // Opening Home checks publishers automatically. Only tests supplying a
  // simulated reader should have a provider on their disposable server.
  options = { reading: null, ...options }
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-test-'))
  if (options.dsm) options.photos = synologySource(directory, { file: join(directory, '.env'), transport: options.dsm })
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
    await fetch(origin + '/connections.js'), await fetch(origin + '/containers.js'), await fetch(origin + '/files.js'),
    await fetch(origin + '/connection-data.js'), await fetch(origin + '/network-devices.js'), await fetch(origin + '/network-inventory.js'),
    await fetch(origin + '/systems.js'), await fetch(origin + '/systems.css'), await fetch(origin + '/conditions.js'),
    await fetch(origin + '/airthings.js'), await fetch(origin + '/airthings.css'),
    await fetch(origin + '/house.js'), await fetch(origin + '/house.css'), await fetch(origin + '/home-devices.js'), await fetch(origin + '/hdhomerun.js'),
    await fetch(origin + '/room-presence.js'), await fetch(origin + '/aura.js'), await fetch(origin + '/aura-share.js'),
    await fetch(origin + '/plex.js'),
    await fetch(origin + '/oasis.js'), await fetch(origin + '/oasis.css'),
    await fetch(origin + '/genealogy.js'), await fetch(origin + '/genealogy.css'),
    await fetch(origin + '/finance.js'), await fetch(origin + '/finance-review.js'), await fetch(origin + '/finance-plan.js'),
    await fetch(origin + '/finance.css'),
    await fetch(origin + '/route-health.js'), await fetch(origin + '/packet-diagnostics.js'),
    await fetch(origin + '/explore.js'), await fetch(origin + '/camera.js'), await fetch(origin + '/roots.js'),
    await fetch(origin + '/knowledge.js'), await fetch(origin + '/knowledge-example.js'), await fetch(origin + '/knowledge-scene.js'),
    await fetch(origin + '/knowledge.css'), await fetch(origin + '/3d-force-graph.js'),
    await fetch(origin + '/bridges.js'),
    await fetch(origin + '/explore.css'), await fetch(origin + '/xray.css'), await fetch(origin + '/xray.js'),
    await fetch(origin + '/locations.css'), await fetch(origin + '/locations.js'),
    await fetch(origin + '/universe.js'), await fetch(origin + '/universe.css'),
    await fetch(origin + '/trending.js'), await fetch(origin + '/trending.css'),
    await fetch(origin + '/sources.js'), await fetch(origin + '/cloudflare.js'), await fetch(origin + '/tasks.js'),
    await fetch(origin + '/planning.css'), await fetch(origin + '/planning.js'), await fetch(origin + '/reading.js'),
    await fetch(origin + '/quick-notes.js'), await fetch(origin + '/daybook.js'),
    await fetch(origin + '/home.css'), await fetch(origin + '/home.js'), await fetch(origin + '/lake.js'), await fetch(origin + '/nas.js'),
    await fetch(origin + '/house-model.css'), await fetch(origin + '/house-model.js'), await fetch(origin + '/house-scene.js'),
    await fetch(origin + '/projector.js'), await fetch(origin + '/projector.css'), await fetch(origin + '/projector-commands.js'),
    await fetch(origin + '/photo-sample.css'), await fetch(origin + '/photo-sample.js'),
    await fetch(origin + '/photo-gather.css'), await fetch(origin + '/photo-gather.js'),
    await fetch(origin + '/photo-review.css'), await fetch(origin + '/photo-review.js'),
    await fetch(origin + '/photo-progress.js'), await fetch(origin + '/review-sources.js'), await fetch(origin + '/review-projects.js'),
    await fetch(origin + '/review-tags.js'), await fetch(origin + '/review-picker.js'), await fetch(origin + '/review-viewer.js'),
    await fetch(origin + '/photo-formats.js'),
    await fetch(origin + '/photo-files.js'), await fetch(origin + '/photo-inventory.js'), await fetch(origin + '/photo-metadata.js'),
    await fetch(origin + '/feeds.js'), await fetch(origin + '/photos.js'), await fetch(origin + '/photos.css'),
    await fetch(origin + '/spaces.js')]) {
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.doesNotMatch(text, /homeassistant\.local|home-assistant\.json|room-presence\.json|presence\/reader\.py|hdhomerun\.json|hdhr-[\da-f]{8}|DeviceAuth|TargetIP|\/lineup\.json|aura\.json/i)
    assert.doesNotMatch(text,
      /matterkeep\.com|#setup=|project-registry\.md|musky|bijou|subkey|\bbho\b|familynest|milestones|docker|notes save|bloniencove|\bcove\b|lounge\.fyi|atproto|willison|sullivan|calendar\.google\.com|house\.json|place:(?:yard|water)|\.webp\?place|sunbeams|gibbon-river|Tetons/i)
  }
  for (const [path, type] of [['/sanctum.webp', 'image/webp'], ['/sanctum.mp4', 'video/mp4'], ['/touch.png', 'image/png'],
    ['/boreal.webp', 'image/webp'], ['/boreal-small.webp', 'image/webp'], ['/waterline.webp', 'image/webp'],
    ['/sunset.svg', 'image/svg+xml'], ['/favicon.ico', 'image/x-icon']]) {
    const response = await fetch(origin + path)
    assert.equal(response.headers.get('content-type'), type)
    await response.arrayBuffer()
  }
  assert.equal((await fetch(origin.replace('localhost', '127.0.0.1'))).status, 403)
  for (const path of ['/Setup.html', '/owner.sqlite', '/project-registry.md', '/catalog', '/auth/finish',
    '/weather', '/weather.mjs', '/genealogy', '/genealogy-start.json', '/gramps.mjs', '/gramps', '/gramps/compose.yaml', '/response-json.mjs',
    '/connections', '/connections.mjs', '/catalog.mjs', '/cloudflare', '/cloudflare.mjs', '/keychain.mjs',
    '/network-inventory', '/network-inventory.mjs', '/network-inventory.json',
    '/network-devices', '/network-devices.mjs', '/route-health', '/route-health.mjs', '/gatus/config/config.yaml', '/wireshark-summary.mjs',
    '/clusters.mjs', '/universe', '/universe.json', '/universe.mjs', '/preview/Roots.html', '/preview/comparison.png',
    '/mac-images.mjs', '/mac-images.test.mjs', '/photo-progress.test.mjs', '/Photo-review.html', '/preview/Photo-review.html',
    '/mac-locations.mjs', '/locations-sample.mjs', '/preview/Locations.html', '/mailbox-check.mjs', '/connect-mailbox.sh',
    '/trending', '/trending.mjs', '/canon-ranges.mjs', '/canon-ranges.test.mjs', '/canon-stream.mjs', '/canon-fixture.mjs',
    '/canon-reader.js', '/photo-samples/canon.js', '/photo-samples/canon.css', '/photo-samples/canon.html', '/preview/Canon.html',
    '/homatics', '/homatics/device.json', '/homatics/key.pem', '/homatics/client.pem', '/oasis', '/oasis.mjs', '/oasis.json', '/oasis/catalog.json',
    '/nest', '/nest.mjs', '/nest.json', '/nest/setup.mjs', '/google-home', '/google-home.mjs', '/google-home.json', '/projector/google-home.py',
    '/home-assistant', '/home-assistant.mjs', '/home-assistant.json',
    '/room-presence', '/room-presence.mjs', '/room-presence.json', '/presence/reader.py', '/presence/uv.lock',
    '/hdhomerun', '/hdhomerun.mjs', '/hdhomerun.json', '/discover.json', '/status.json', '/lineup.json',
    '/plex', '/plex.json', '/plex.mjs', '/device-json.mjs', '/home-assistant-movie-night.yaml', '/check-movie-night.py',
    '/living-room-preview.mjs', '/preview/Inner-Sanctum-Living-Room.html', '/preview/Inner-Sanctum-Home-Assistant-options.pdf',
    '/aura', '/aura.mjs', '/aura.json',
    '/indoor-air', '/airthings.mjs', '/airthings/reader.mjs', '/airthings/Reader.swift', '/airthings/WavePlus.swift',
    '/airthings/setup.mjs', '/airthings/Info.plist', '/airthings/device.json', '/history.sqlite', '/airthings/history.sqlite',
    '/projector', '/projector.mjs', '/projector-tour.mjs', '/projector/loop.mjs', '/projector/controller.py', '/projector/device.py', '/device.json', '/key.pem',
    '/containers', '/containers.mjs', '/library.mjs', '/library.py', '/render.swift', '/library', '/library/preview',
    '/task-access.json', '/task-highlights.json', '/tasks.mjs', '/work_tasks.py', '/tasks',
    '/house.json', '/angle-outer.webp', '/plan-lower.webp', '/home-assistant.md', '/media-archive.md',
    '/house-study.mjs', '/guide.json', '/inner.glb.gz', '/outer.glb.gz', '/three/package.json', '/three/examples/jsm/',
    '/global-photos.md', '/photo-inventory.md', '/lightroom.md', '/studio-preview.mjs', '/studio-preview.swift', '/Gather-photos.html',
    '/immich/README.md', '/immich/stack.yaml', '/immich/settings.json', '/immich/check_storage.py',
    '/immich/trial-state.mjs', '/immich/trial-state.test.mjs',
    '/immich/studio.yaml', '/immich/first-run.yaml', '/immich/public.sha256', '/immich/studio-photos.service',
    '/photo-samples/catalog.mjs', '/photo-samples/offline.mjs', '/Photos-offline.html',
    '/photo-samples/Gather-photos.html', '/photo-samples/Canon-comparison.html',
    '/photo-samples/sunbeams.webp', '/photo-samples/gibbon-river.mp4',
    '/workspace/photo-samples/gibbon-river.webm', '/preview?id=sample:sunbeams',
    '/archive-catalog.md', '/archive-register.csv', '/library-design.md', '/data-sources.md',
    '/graph-research.md', '/finance.md', '/finance', '/finance.mjs', '/sure.json', '/sure/compose.yaml',
    '/sure/manage.mjs', '/sure/ledger.rb', '/sure/persistent.yaml', '/sure/connection.mjs', '/sure/backup.mjs',
    '/sure/gateway.conf', '/sure/reader.cnf', '/sure/service.mjs', '/sure/rehearse.mjs', '/sure/instance.json',
    '/sure/household.rb', '/sure/trial.mjs', '/sure/recovery.rb', '/sure/statements.mjs', '/preview/Finance.html', '/atproto-spaces.md',
    '/knowledge', '/knowledge.mjs', '/knowledge-access.json', '/knowledge-archive-access.json', '/knowledge-archive.mjs',
    '/knowledge-page.mjs', '/knowledge-sample.mjs', '/preview/Knowledge.html',
    '/knowledge-sources.md', '/mailbox.md', '/logic-pro.md',
    '/local-llm.md', '/docs/home-design.md', '/docs/3d-home.md',
    '/planning-preview.html', '/barry-feeds.opml', '/planning.json', '/planning', '/reading', '/calendar', '/events.mjs',
    '/inbox', '/mailbox.mjs', '/mailbox.py', '/MailboxSetup.swift',
    '/bluesky', '/bluesky.mjs', '/calendar.mjs', '/.env', '/workspace/.env', '/photos', '/nas', '/synology.mjs', '/file-station.mjs',
    '/spaces', '/spaces/worker.mjs', '/spaces/provider.mjs', '/spaces.mjs',
    '/preferences.json', '/preferences', '/photo-review-progress.json', '/photo-progress', '/chat/status', '/chat/connect', '/chat/stop', '/chat',
    '/preview', '/preview?id=bijou:icon', '/experiments/lounge/party/art/synth.webp', '/posters/barry.webp',
    '/workspace/posters/barry.webp', '/preview?id=gallery:poster', '/italic.woff2']) {
    assert.equal((await fetch(origin + path)).status, 404)
  }
  for (const path of ['/projector', '/homatics', '/indoor-air', '/oasis', '/nest', '/google-home', '/home-assistant', '/preview', '/active', '/check', '/close', '/lock', '/lock-all', '/preferences', '/photo-progress',
    '/genealogy', '/gramps', '/weather', '/finance', '/knowledge', '/hdhomerun', '/plex', '/room-presence',
    '/tasks', '/planning', '/reading', '/calendar', '/inbox', '/bluesky', '/cloudflare', '/photos', '/nas', '/spaces', '/containers', '/library', '/library/preview', '/universe',
    '/network-inventory', '/network-devices', '/route-health', '/trending', '/chat/status', '/chat/connect', '/chat/stop', '/chat']) {
    assert.equal((await post(origin, path, { id: 'bijou:icon', grant: 'unknown' })).status, 403)
  }
  for (const path of ['/library/begin', '/library/verify']) {
    assert.equal((await post(origin, path, {})).status, 404)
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
  assert.equal(byAlias.size, 11)
  assert.equal(byAlias.has('cove'), false)
  assert.equal(byAlias.get('gallery').name, 'Blonien Cove')
  assert.deepEqual(byAlias.get('gallery').links, ['https://bloniencove.com/'])
  assert.match(byAlias.get('gallery').source, /BlonienCove-passkeys · repository root · feature\/invite-passkeys/)
  assert.equal(byAlias.get('gallery').poster.path, '../BlonienCove-passkeys/assets/sunset_rainbow.jpg')
  for (const project of projects) {
    assert.match(project.date, /^\d{4}-\d\d-\d\d$/)
    assert.ok(project.note)
    assert.ok(project.guidance)
    assert.ok(project.source)
    assert.ok(project.summary)
    assert.equal(project.poster.alias, project.alias)
    assert.match(project.poster.type, /^image\//)
    assert.equal((project.poster.fallback ?? project.poster).path, `workspace/posters/${project.alias}.webp`)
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
    'docs/knowledge.md', 'workspace/synology-photos.md', 'workspace/file-station.md', 'workspace/atproto-spaces.md',
    'workspace/global-photos.md', 'workspace/immich/README.md', 'workspace/photo-inventory.md', 'workspace/lightroom.md',
    'workspace/media-archive.md', 'workspace/archive-catalog.md',
    'workspace/library-design.md', 'workspace/data-sources.md',
    'workspace/graph-research.md', 'workspace/finance.md',
    'workspace/knowledge-sources.md', 'workspace/mailbox.md', 'workspace/logic-pro.md',
    'workspace/local-llm.md', 'workspace/home-assistant.md', 'workspace/oasis/README.md', 'workspace/nest/README.md',
    'docs/3d-home.md', 'docs/home-design.md', 'docs/subkey-storage.md',
    '../MuskyTheory/docs/pilot.md', 'experiments/barrys-bijou/README.md', 'experiments/lounge/README.md',
  ])
})

test('connections preserve project, component and route identities across shared locations', () => {
  const { projects, connections } = catalog()
  assert.equal(new Set(connections.map(item => item.id)).size, connections.length)
  const parts = projects.flatMap(project => project.components.map(part => `${project.alias}:${part.key}`))
  assert.equal(parts.length, 17)
  assert.ok(parts.includes('barry:archive'))
  assert.equal(new Set(parts).size, parts.length)
  assert.ok(projects.every(project => project.components.length))
  const hosts = connections.filter(item => item.kind === 'host')
  assert.deepEqual(hosts.map(item => item.name), ['matterkeep.com'])
  assert.deepEqual(hosts[0].entries.map(entry => [entry.alias, entry.detail]), [
    ['landing', '/'], ['barry', '/barry/'], ['litigation', '/litigation/'], ['bho', '/bho/'],
  ])
  const checkouts = connections.filter(item => item.kind === 'checkout')
  assert.deepEqual(checkouts.map(item => item.entries.map(entry => entry.alias)), [
    ['landing', 'barry', 'design'], ['milestones', 'family-nest', 'bijou', 'subkey'],
  ])
  const operating = connections.filter(item => item.kind === 'operation')
  assert.equal(operating.length, 5)
  assert.ok(!operating.some(item => item.id === 'game-tunnel'))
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
  assert.match(game.note, /The milestones-lounge tunnel and its DNS record were deleted\./)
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
    assert.deepEqual(records.filter(item => item.kind === 'operation').map(item => item.id), ['mac-session'])
    assert.deepEqual(records.find(item => item.id === 'mac-session').entries.map(entry => entry.alias), ['milestones'])
    assert.equal(records.find(item => item.kind === 'checkout').entries.length, 2)
  }
})

const samplePNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')
function sampleMac(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-library-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const write = (file, text = 'Sample text') => {
    const path = join(home, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
    return path
  }
  for (const root of ['Desktop', 'Documents', 'Downloads', 'GitHub', 'Movies', 'Pictures', 'Music']) {
    mkdirSync(join(home, root))
  }
  const journal = 'GitHub/InnerSanctum/experiments/barrys-bijou'
  const note = write('Documents/Research/Field notes.md', 'A line of text. <img src=https://example.invalid/>')
  write(`${journal}/Design/Camera.png`, samplePNG)
  write(`${journal}/Manual.md`, 'A project guide.')
  write(`${journal}/App.swift`)
  write('GitHub/InnerSanctum/experiments/lounge/party/Album.mp3')
  write('GitHub/InnerSanctum/experiments/lounge/den/Sibling.png')
  write('GitHub/MatterKeep/Guide/design-site/Font.woff2')
  write('GitHub/MatterKeep/Guide/public-site/Logo.svg')
  write('GitHub/MatterKeep-Litigation/Demo/Sample.md')
  write('GitHub/MatterKeep-Litigation/website/Home.webp')
  return { home, write, library: createLibrary(home), note, journal }
}

test('Mac library lists originals once, keeps component boundaries, and rechecks file identity on preview', async t => {
  const { library, write, note, home } = sampleMac(t)
  const privateFile = write('Outside/Private.md')
  for (const name of ['.env', '.ssh/id_rsa', 'Archive.p12', 'Private.key', 'names.sqlite-wal', 'API-key.txt',
    'App.app/Info.md', 'My Photos.photoslibrary/Original.png', 'Backups/old.txt', 'SynologyDrive/old.md',
    'credentials.json', 'owner.sqlite', '.config/file.md', 'Test.xcresult/output.jpg', 'Secret.txt',
    'Login Data', 'Session Storage/file', 'OAuth.json', '~$Draft.docx', 'Signing-key.txt']) {
    write(`Desktop/${name}`)
  }
  for (const name of ['OKF', 'SourceFiles', 'okf-before-migration', '.git', 'node_modules', 'workspace/photo-samples', 'workspace/preview']) {
    write(`GitHub/InnerSanctum/${name}/Sample.md`)
  }
  write('GitHub/InnerSanctum/workspace/photo-samples/sunbeams.webp')
  linkSync(privateFile, join(home, 'Desktop', 'Linked.md'))
  symlinkSync(privateFile, join(home, 'Documents', 'Linked.md'))
  symlinkSync(dirname(privateFile), join(home, 'Desktop', 'Linked'))
  const files = await library.list({ view: 'files' })
  assert.equal(files.files, 10)
  assert.equal(files.assets, 5)
  assert.equal(files.totals.bijou.files, 3)
  assert.equal(files.totals.bijou.assets, 1)
  assert.equal(files.totals.subkey.assets, 1)
  assert.equal(files.totals.litigation.assets, 1)
  assert.equal(files.totals.landing.assets, 1)
  assert.equal(files.totals.design.assets, 1)
  assert.equal(files.totals.cove, undefined)
  assert.equal(files.totals.gallery.available, false)
  assert.equal(files.items.find(item => item.name === 'Sibling.png').alias, undefined)
  assert.equal((await library.list({ view: 'assets', kind: 'image', alias: 'bijou' })).count, 1)
  assert.equal((await library.list({ view: 'files', folder: '../Outside' })).count, 0)
  assert.equal(await library.list({ view: 'files', page: -1 }), null)
  assert.equal(await library.list({ view: 'assets', alias: 'unknown' }), null)
  const { items: [record] } = await library.list({ view: 'files', query: 'notes FIELD' })
  assert.equal(record.path, 'Documents/Research/Field notes.md')
  assert.equal(await library.preview({ id: record.path }), null)
  assert.equal((await library.preview({ id: record.id, path: privateFile })).content.toString(), readFileSync(note, 'utf8'))
  assert.equal(await library.preview({ id: record.id, thumbnail: true }), null)
  writeFileSync(note, 'New version')
  assert.equal(await library.preview(record), null)
  const updated = await library.list({ view: 'files', query: 'Field notes', refresh: true })
  assert.notEqual(updated.items[0].id, record.id)
  assert.equal(await library.preview(record), null)
  rmSync(dirname(note), { recursive: true })
  symlinkSync(dirname(privateFile), dirname(note))
  assert.equal(await library.preview(updated.items[0]), null)
})

test('only reviewed gallery files cross the passkey name filter, with the reader archived under Barry', async t => {
  const { library, write, home } = sampleMac(t)
  const root = 'GitHub/BlonienCove-passkeys'
  const included = ['assets/loony.jpg', 'guide-images/sna-lake.webp', 'guide-images/local/comparison-wide.jpg',
    'public/loon.svg', 'public/fonts/newsreader-latin-wght-italic.woff2', 'public/fonts/newsreader-OFL.txt', 'water-995200.csv']
  for (const name of included) write(`${root}/${name}`)
  for (const name of ['assets/private.jpg', 'assets/brotherly_love.jpg', 'assets/willfrog.jpg', 'assets/eagle-bw.jpg',
    'assets/loony.jpg.json', 'assets/other/loony.jpg', 'assets/passkey.txt', 'public/other.svg', 'public/site.js',
    'guide-images/local/comparison-wide-card.jpg', 'guide-images/local/extra.jpg', 'guide-images/unknown.webp',
    'logs/error.log', 'settings.json', 'main.py', 'data/photos/photo.jpg', 'guestbook/photo.jpg', 'secret.csv',
    'users.sqlite', '.env', 'passkeys.json', 'OKF/item.md', 'SourceFiles/file.jpg', 'simlake/collection.json']) {
    write(`${root}/${name}`)
  }
  for (const other of ['GitHub/BlonienCove', 'GitHub/Other/BlonienCove-passkeys', 'GitHub/Test-passkeys',
    'Documents/BlonienCove-passkeys', 'GitHub/BlonienCove-passkeys-copy']) write(`${other}/assets/loony.jpg`)
  write('GitHub/MatterKeepCove/cove/static/eagle.gif')
  write('GitHub/InnerSanctum/workspace/posters/cove.webp')
  write('GitHub/MatterKeep/Personal/Cove/static/eagle.gif')
  write('GitHub/MatterKeep/Personal/Cove/static/eagle-lake.webp')
  const outside = write('Outside/Original.jpg')
  linkSync(outside, join(home, root, 'assets/free-rider.jpg'))
  symlinkSync(outside, join(home, root, 'assets/ice_rescue.jpg'))
  const result = await library.list({ view: 'files', alias: 'gallery' })
  assert.deepEqual(result.items.map(i => i.path).sort(), included.map(name => `${root}/${name}`).sort())
  assert.equal(result.files, 10 + included.length + 2)
  assert.deepEqual(result.totals.gallery, { files: 7, assets: 6, available: true })
  assert.equal(result.totals.barry.assets, 2)
  assert.equal(await library.list({ view: 'assets', alias: 'cove' }), null)
  assert.equal((await library.list({ view: 'files', query: 'loony.jpg' })).count, 1)
  const photos = await library.list({ view: 'assets', alias: 'gallery', folder: 'assets' })
  assert.deepEqual(photos.items.map(i => i.name), ['loony.jpg'])
  const record = result.items.find(i => i.kind === 'font')
  assert.equal((await library.preview(record)).type, 'font/woff2')
  rmSync(dirname(join(home, record.path)), { recursive: true })
  symlinkSync(dirname(outside), dirname(join(home, record.path)))
  assert.equal(await library.preview(record), null)
  assert.equal((await library.list({ view: 'files', alias: 'gallery', refresh: true })).count, 5)
})

test('gallery previews return original bytes, resize only thumbnails and recheck the allowlist',
  { skip: process.platform !== 'darwin' }, async t => {
    const { home, library, write } = sampleMac(t)
    const root = 'GitHub/BlonienCove-passkeys/assets/'
    const bytes = readFileSync(join(import.meta.dirname, '../experiments/milestones/Milestones/Assets.xcassets/hourglass-still.imageset/hourglass-still.jpg'))
    const source = write(root + 'o-asleep.jpg', bytes)
    write(root + 'other.jpg', bytes)
    const [photo] = (await library.list({ view: 'assets', alias: 'gallery' })).items
    assert.equal(photo.type, 'image/jpeg')
    assert.deepEqual((await library.preview(photo)).content, bytes)
    const thumbnail = await library.preview({ id: photo.id, thumbnail: true })
    assert.equal(thumbnail.type, 'image/png')
    assert.ok(thumbnail.content.readUInt32BE(16) <= 540)
    for (const mode of ['raw', 'image']) {
      const path = root + 'other.jpg'
      const info = statSync(join(home, path), { bigint: true })
      const stamp = [info.dev, info.ino, info.size, info.ctimeNs].join(':')
      const input = JSON.stringify({ home, roots: ['GitHub'], path, mode, page: 1, stamp, limit: bytes.length })
      assert.throws(() => execFileSync('/usr/bin/python3', ['-IBS', join(import.meta.dirname, 'library.py')], { input }),
        error => error.status === 1 && !error.stdout.length)
    }
    assert.deepEqual(readFileSync(source), bytes)
    writeFileSync(source, samplePNG)
    assert.equal(await library.preview(photo), null)
  })

test('TXT and MD stay previewable documents in Files and never enter gallery results or counts', async t => {
  const { library, write, journal } = sampleMac(t)
  for (const name of ['idea.TXT', 'notes.txt', 'brief.Md']) write(`${journal}/Notes/${name}`, name)
  write(`${journal}/Report.pdf`)
  write(`${journal}/notes.txt.png`, samplePNG)
  const files = await library.list({ view: 'files', alias: 'bijou', kind: 'document' })
  assert.equal(files.count, 5)
  assert.equal(files.matchingAssets, 1)
  assert.equal(files.totals.bijou.files, 8)
  assert.equal(files.totals.bijou.assets, 3)
  for (const item of files.items.filter(item => item.path.includes('/Notes/'))) {
    const result = await library.preview(item)
    assert.equal(result.type, 'text/plain')
    assert.equal(result.content.toString(), item.name)
  }
  const gallery = await library.list({ view: 'assets', alias: 'bijou', order: 'source' })
  assert.deepEqual(gallery.items.map(item => item.kind), ['image', 'image', 'document'])
  assert.deepEqual(gallery.folders, [['Design', 1]])
  assert.equal((await library.list({ view: 'assets', query: 'idea.txt' })).count, 0)
  assert.equal((await library.list({ view: 'files', query: 'idea.txt' })).matchingAssets, 0)
})

test('a project gallery keeps local working copies visible and can filter them out', async t => {
  const { library, write } = sampleMac(t)
  write('GitHub/MuskyTheory/Artwork/Poster.jpg')
  write('GitHub/MuskyTheory/LocalData/Testing/Posters/Poster.jpg')
  const params = { view: 'assets', alias: 'musky-theory', order: 'source' }
  const all = await library.list(params)
  assert.equal(all.count, 2)
  assert.equal(all.working, 1)
  assert.deepEqual(all.folders, [['Artwork', 1], ['LocalData', 1]])
  assert.match(all.items[0].path, /Artwork/)
  const filtered = await library.list({ ...params, hideWorking: true })
  assert.equal(filtered.count, 1)
  assert.deepEqual(filtered.items, all.items.slice(0, 1))
  assert.equal((await library.list({ ...params, folder: 'LocalData/Testing' })).count, 1)
})

test('gallery thumbnails use checked originals and never turn text or SVG into renderer input',
  { skip: process.platform !== 'darwin' }, async t => {
    const { library, write, journal } = sampleMac(t)
    const file = write(`${journal}/Artwork.png`, readFileSync(join(import.meta.dirname, 'public/touch.png')))
    const { items } = await library.list({ view: 'assets', order: 'source', alias: 'bijou' })
    assert.deepEqual(items.map(item => item.kind), ['image', 'image'])
    const { id } = items.find(item => item.name === 'Artwork.png')
    const thumb = await library.preview({ id, thumbnail: true })
    assert.equal(thumb.type, 'image/png')
    assert.ok(thumb.content.readUInt32BE(16) <= 540)
    assert.deepEqual((await library.preview({ id })).content, readFileSync(file))
    assert.equal(await library.preview({ id, thumbnail: 'yes' }), null)
    const [svg] = (await library.list({ view: 'assets', alias: 'landing' })).items
    assert.equal(await library.preview({ id: svg.id, thumbnail: true }), null)
    writeFileSync(file, samplePNG)
    assert.equal(await library.preview({ id, thumbnail: true }), null)
  })

test('Mac previews extract Office text and rasterize each PDF page without modifying originals',
  { skip: process.platform !== 'darwin' }, async t => {
    const { library, write } = sampleMac(t)
    const doc = write('Desktop/Report.docx')
    const pdf = write('Desktop/Sheet.pdf')
    execFileSync('/usr/bin/python3', ['-I', '-B', '-c', `
import zipfile,sys
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('word/document.xml','<doc><p><r><t>Sample report</t></r></p></doc>')
 z.writestr('ignored.txt','unrelated data')
x=b'%PDF-1.4\\n'
text='BT /F1 10 Tf 20 100 Td (Page two) Tj ET'
offset=[]
for i,s in enumerate(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
                      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 200] /Resources << >> >>',
                      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 150 400] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
                      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
                      '<< /Length %d >>\\nstream\\n%s\\nendstream'%(len(text),text)]):
 offset.append(len(x))
 x+=(str(i+1)+' 0 obj\\n'+s+'\\nendobj\\n').encode()
start=len(x)
x+=('xref\\n0 7\\n0000000000 65535 f \\n'+''.join('%010d 00000 n \\n'%n for n in offset)
    +'trailer\\n<< /Size 7 /Root 1 0 R >>\\nstartxref\\n'+str(start)+'\\n%%EOF\\n').encode()
open(sys.argv[2],'wb').write(x)
`, doc, pdf])
    const originals = [readFileSync(doc), readFileSync(pdf)]
    const { items } = await library.list({ view: 'files', folder: 'Desktop', order: 'name' })
    const text = await library.preview(items[0])
    assert.equal(text.content.toString(), 'Sample report')
    const page = await library.preview({ id: items[1].id, page: 2 })
    assert.equal(page.pages, 2)
    assert.equal(page.content.readUInt32BE(), 0x89504e47)
    const thumb = await library.preview({ id: items[1].id, thumbnail: true })
    assert.equal(thumb.pages, 2)
    assert.equal(Math.max(thumb.content.readUInt32BE(16), thumb.content.readUInt32BE(20)), 540)
    assert.equal(await library.preview({ id: items[1].id, pdfText: true, thumbnail: true }), null)
    const excerpt = await library.preview({ id: items[1].id, page: 2, pdfText: true })
    assert.equal(excerpt.type, 'text/plain')
    assert.equal(excerpt.content.toString().trim(), 'Page two')
    assert.equal(await library.preview({ id: items[0].id, pdfText: true }), null)
    assert.deepEqual([readFileSync(doc), readFileSync(pdf)], originals)
  })

test('local container listing fixes the socket, requests all states and ignores ambient Docker settings', async () => {
  let calls = 0
  const list = containerSource(async (command, args, options) => {
    calls++
    assert.equal(command, '/usr/local/bin/docker')
    assert.equal(args[0], '--host')
    assert.match(args[1], /^unix:\/\/\/.*\/\.docker\/run\/docker\.sock$/)
    assert.deepEqual(args.slice(2, 6), ['container', 'ls', '--all', '--format'])
    assert.doesNotMatch(args[6], /Command|Labels|Mounts|Env/)
    assert.deepEqual(Object.keys(options.env), ['HOME', 'PATH'])
    return { stdout: JSON.stringify(['123', 'name', 'image', 'exited', 'Exited (0)', '', '', '']) }
  })
  const [a, b] = await Promise.all([list(), list()])
  assert.equal(calls, 1)
  assert.equal(a, b)
  assert.equal(a.containers[0].state, 'exited')
  await assert.rejects(containerSource(async () => ({ stdout: 'bad response' }))())
})

test('only named local assets are readable, with a scoped Subkey guide', async () => {
  const { projects, files } = catalog()
  const assets = projects.flatMap(project => project.assets)
  assert.equal(assets.length, 15)
  assert.ok(assets.every(item => !/\.(txt|md)$/i.test(item.path)))
  const previews = [...assets, ...files.filter(file => file.id)]
  assert.equal(new Set(previews.map(asset => asset.id)).size, 18)
  for (const asset of previews) {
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

test('each project has independent poster art and changing a reviewed source cannot grant new access', async t => {
  const { projects } = catalog()
  assert.equal(new Set(projects.map(p => p.poster.id)).size, 11)
  assert.equal(projects.filter(p => p.poster.id.endsWith(':poster')).length, 7)
  assert.equal(projects.find(p => p.alias === 'barry').poster.id, 'barry:illustration')
  for (const { poster, assets } of projects) {
    if (assets.length) assert.equal(poster.id, assets[0].id)
    const illustration = await readPreview((poster.fallback ?? poster).id)
    assert.equal(illustration.type, 'image/webp')
    assert.equal(illustration.content.toString('ascii', 8, 12), 'WEBP')
  }
  const { home, write } = sampleMac(t)
  const base = join(home, 'GitHub/InnerSanctum')
  const source = write('GitHub/BlonienCove-passkeys/assets/sunset_rainbow.jpg', samplePNG)
  assert.equal(await readPreview('gallery:poster', base), null)
  rmSync(source)
  symlinkSync(join(import.meta.dirname, 'public/touch.png'), source)
  assert.equal(await readPreview('gallery:poster', base), null)
  for (const id of ['../barry:illustration', 'barry:poster', 'gallery:original', 'cove:poster', 'cove:illustration', 'unknown:illustration']) {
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

test('sample photos: complete local preview set with distinct resources and valid album covers', async () => {
  const { items, albums, cover } = photoSample
  const ids = new Set(items.map(item => item.id))
  assert.equal(ids.size, items.length)
  assert.ok(ids.has(cover))
  const expected = new Map()
  for (const { id, credit, video } of items) {
    assert.ok(credit)
    expected.set(`sample:${id}:thumb`, 'image/webp')
    if (video) {
      expected.set(`sample:${id}:mp4`, 'video/mp4')
      expected.set(`sample:${id}:webm`, 'video/webm')
      expected.set(`sample:${id}:poster`, 'image/webp')
    } else expected.set(`sample:${id}`, 'image/webp')
  }
  assert.equal(samplePreviews.size, expected.size)
  for (const [id, type] of expected) {
    const preview = await readPreview(id)
    assert.equal(preview?.type, type, id)
    const { content } = preview
    if (type === 'image/webp') assert.equal(content.toString('ascii', 8, 12), 'WEBP')
    if (type === 'video/mp4') assert.equal(content.toString('ascii', 4, 8), 'ftyp')
    if (type === 'video/webm') assert.equal(content.readUInt32BE(), 0x1a45dfa3)
    assert.ok(content.length < (id.endsWith(':thumb') ? 100_000 : 2_000_000))
  }
  for (const album of albums) {
    assert.ok(album.ids.includes(album.cover))
    assert.ok(album.ids.every(id => ids.has(id)))
    assert.equal(new Set(album.ids).size, album.ids.length)
  }
  for (const id of ['sample:../sunbeams', 'sample:sunbeams.webp', 'sample:gibbon-river:mov', 'sample:catalog']) {
    assert.equal(await readPreview(id), null)
  }
})

const executablePath = process.env.CHROMIUM || chromium.executablePath()
const browserOptions = {
  skip: !existsSync(executablePath) && 'Set CHROMIUM to a local Chrome or Chromium executable',
  timeout: 30_000,
}

test('sample photos: standalone build opens offline with only bundled resources and resets on reload', browserOptions, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-offline-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = execFileSync(process.execPath, [join(import.meta.dirname, 'photo-samples/offline.mjs')], {
    cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
  }).trim()
  assert.equal(dirname(dirname(file)), directory)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /@@|SimpleWebAuthnBrowser|\/Users\/|file:\/\/|\/auth\/|\/connections|project-registry\.md/)
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  await page.goto(pathToFileURL(file).href)
  await page.waitForFunction(() => [...document.querySelectorAll('.sample-tiles img')].filter(img => img.naturalWidth).length === 23)
  await page.getByRole('button', { name: 'Guide' }).click()
  await page.getByRole('button', { name: 'Close guide' }).click()
  await page.locator('#sample-search').fill('Canon bird')
  await page.locator('#sample-grid button').click()
  await page.locator('#sample-frame img[alt="Mountain bluebird"]').waitFor()
  await page.getByRole('checkbox', { name: 'By the water' }).check()
  await page.getByRole('button', { name: 'Set cover · By the water' }).click()
  await page.keyboard.press('Escape')
  const water = page.locator('#sample-albums').getByText('By the water')
  assert.match(await water.innerText(), /8/)
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await page.locator('#sample-search').waitFor()
  assert.match(await water.innerText(), /7/)
  assert.equal(await page.locator('#sample-grid button').count(), 23)
  assert.deepEqual(errors, [])
})

for (const engine of [chromium, webkit]) {
  const path = process.env[engine.name().toUpperCase()] || engine.executablePath()
  test(`Knowledge graph: offline camera, navigation, fallback and reset in ${engine.name()}`,
    { skip: !existsSync(path), timeout: 30_000 }, t => checkKnowledgeSample(t, engine, path))
}

async function checkKnowledgeSample(t, engine, executablePath) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-graph-offline-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = execFileSync(process.execPath, [join(import.meta.dirname, 'knowledge-sample.mjs')], {
    cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
  }).trim()
  assert.equal(dirname(dirname(file)), directory)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /@@ENROLLED@@|@@CONNECTION@@|SimpleWebAuthnBrowser|\/Users\/|file:\/\/|\/auth\/|project-registry\.md/)
  const browser = await engine.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, offline: engine === chromium })
  await page.route(/^https?:/, route => route.abort())
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
  page.on('request', req => { if (!req.url().startsWith('data:') && req.url() !== pathToFileURL(file).href) errors.push(req.url()) })
  await page.goto(pathToFileURL(file).href)
  const label = page.locator('.kg-labels .current')
  const title = page.locator('#kg-detail h2')
  await label.waitFor()
  assert.equal(await label.textContent(), 'The night survey')
  assert.equal(await page.locator('#kg-personal').isVisible(), false)
  assert.match(await page.locator('#kg-stats').innerText(), /169 concepts · 459 links/)
  const scene = page.locator('#kg-scene')
  const projected = () => scene.locator('.kg-strands').evaluate(canvas => canvas.toDataURL().slice(-15000))
  await scene.focus()
  const position = await projected()
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(last => document.querySelector('.kg-strands').toDataURL().slice(-15000) !== last, position)
  await page.keyboard.press('0')
  await page.locator('#kg-depth [data-depth="1"]').click()
  const whale = scene.getByRole('button', { name: 'Whale song', exact: true })
  await whale.waitFor()
  assert.match(await page.locator('#kg-count').innerText(), /17 points · 16 links/)
  await whale.click()
  assert.equal(await title.textContent(), 'Whale song')
  assert.equal(await page.locator('#kg-count').innerText(), '11 points · 10 links')
  await page.locator('.kg-back').click()
  assert.equal(await title.textContent(), 'The night survey')
  await page.locator('#kg-depth [data-depth="2"]').click()
  assert.match(await page.locator('#kg-count').innerText(), /100 points · 219 links/)
  await page.locator('#kg-browse').click()
  assert.equal(await page.locator('#kg-matches .kg-row').count(), 40)
  await page.locator('#kg-matches .kg-more').click()
  assert.equal(await page.locator('#kg-matches .kg-row').count(), 80)
  const input = page.locator('#kg-query')
  await input.fill('no matching title')
  assert.match(await page.locator('#kg-match').innerText(), /No matches/)
  await input.fill('unsent')
  await input.press('Enter')
  assert.equal(await title.textContent(), 'Unsent letter')
  assert.match(await page.locator('#kg-detail').innerText(), /no links/)
  assert.equal(await page.locator('#kg-count').innerText(), '1 point · 0 links')
  await page.locator('.kg-back').click()
  await page.locator('#kg-expand').click()
  await page.locator('#kg-expanded[open] #kg-scene').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#kg-expanded').waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#kg-expand').click()
  await page.locator('#kg-details').click()
  assert.equal(await title.evaluate(node => node === document.activeElement && node.getBoundingClientRect().bottom < innerHeight), true)
  await page.locator('.kg-return').click()
  assert.equal(await scene.evaluate(node => node === document.activeElement && node.getBoundingClientRect().top === 0), true)
  await page.keyboard.press('Escape')
  const inView = node => {
    const { top, bottom } = node.getBoundingClientRect()
    return top >= 0 && bottom <= innerHeight
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('#kg-legend').getByText('Species', { exact: true }).click()
  assert.equal(await page.locator('#kg-type').inputValue(), 'Species')
  assert(await page.locator('#kg-matches .kg-row').first().evaluate(inView))
  await input.fill('jelly')
  await input.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert.match(await page.locator(':focus').innerText(), /Moon jelly/)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  assert.equal(await title.textContent(), 'Comb jelly')
  assert(await title.evaluate(inView))
  await page.evaluate(() => window.scrollTo(0, 0))
  await input.fill('comb jelly')
  assert(await page.locator('#kg-matches .kg-row').first().evaluate(inView))
  await input.press('Enter')
  assert(await title.evaluate(inView))
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 390)
  await page.locator('#kg-expand').click()
  await scene.locator('canvas:not(.kg-strands)').evaluate(canvas =>
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await page.locator('#kg-fallback').waitFor()
  assert.equal(await page.locator('#kg-expanded').isVisible(), false)
  assert.equal(await scene.locator('canvas').count(), 0)
  assert.equal(await title.textContent(), 'Comb jelly')
  await page.locator('.kg-links .kg-row').first().focus()
  await page.keyboard.press('ArrowDown')
  assert.match(await page.locator(':focus').innerText(), /Blue mussel/)
  await page.keyboard.press('Enter')
  assert.equal(await title.textContent(), 'Blue mussel')
  await page.locator('#reset').click()
  await label.waitFor()
  assert.equal(await title.textContent(), 'The night survey')
  await input.fill('/notebooks/unsent-letter.md')
  await input.press('Enter')
  assert.equal(await title.textContent(), 'Unsent letter')
  await page.reload()
  await label.waitFor()
  assert.equal(await title.textContent(), 'The night survey')
  assert.deepEqual(errors, [])
}

async function withAuthenticator(t, args) {
  const browser = await chromium.launch({ executablePath, args })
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

async function enrolledPage(t, { loopbackTLS, ...options } = {}, prepare) {
  const setup = await fixture(t, options)
  const { origin, launcher } = setup
  // Browser cancellation must propagate to the listener for command tests.
  // Playwright's buffered route.fulfill() proxy cannot forward a disconnect.
  const args = options.tailnet && loopbackTLS ? await streamProxy(t, setup.server, dirname(launcher), {}) : undefined
  const page = await withAuthenticator(t, args)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))
  const click = name => page.getByRole('button', { name, exact: true }).click()
  if (options.tailnet && !args) await simulateProxy(page, setup.server)
  await prepare?.(page, origin)
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  await click('Create passkey')
  const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish'
    && res.request().postDataJSON().credential?.type === 'public-key'
    && !!res.request().postDataJSON().credential.response?.signature)
  await click('Unlock with passkey')
  const snapshot = await (await signed).json()
  return { ...setup, page, click, grant: snapshot.grant, snapshot }
}

test('Knowledge graph: the signed-in, explicitly opened fixture refreshes both directions and clears on exit',
  { ...browserOptions, skip: browserOptions.skip || !existsSync(join(import.meta.dirname, '../.venv/bin/python')) }, async t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-graph-test-')))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    writeFileSync(join(root, 'index.md'), '---\nokf_version: "0.3"\n---\n\n# Sample\n')
    const file = join(root, 'notes.md')
    const summary = '---\ntitle: "Hidden tide <img src=x>"\ntype: Note\ntags: [secret-tag]\n---\n'
    writeFileSync(file, summary + 'Hidden body [one](/beach.md) [two](moon.md) [future](future.md)')
    writeFileSync(join(root, 'beach.md'), '---\ntitle: Salt beach\ntype: Place\n---\n')
    writeFileSync(join(root, 'moon.md'), '---\ntitle: Moon chart\ntype: Chart\n---\n[notes](notes.md)')
    const requests = [], violations = []
    const knowledge = knowledgeSource(root, root)
    const { page, origin, grant, snapshot } = await enrolledPage(t, { knowledge }, async page => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      page.on('request', r => { if (/\/(?:knowledge|3d-force-graph\.js)$/.test(r.url())) requests.push(new URL(r.url()).pathname) })
      page.on('console', msg => { if (/content security policy/i.test(msg.text())) violations.push(msg.text()) })
    })
    assert.equal(snapshot.knowledge, true)
    assert.doesNotMatch(JSON.stringify(snapshot), /Hidden tide|Hidden body|secret-tag/)
    assert.deepEqual(requests, [])
    for (const input of [{ action: 'save' }, { action: 'load', path: 'other' }, { action: 'load', checkout: root }]) {
      assert.equal((await post(origin, '/knowledge', { grant, ...input })).status, 400)
    }
    await page.locator('#palantir').click()
    await page.locator('#compass .knowledge-door').click()
    await page.locator('.kg-labels .current').waitFor()
    assert.equal(page.url(), origin + '/#knowledge')
    assert.deepEqual(requests, ['/3d-force-graph.js'])
    const loading = page.waitForResponse(res => res.url() === origin + '/knowledge')
    await page.locator('#kg-personal').click()
    const response = await loading
    assert.equal(response.headers()['cache-control'], 'no-store')
    assert.doesNotMatch(await response.text(), /Hidden body|future|<a href/)
    const heading = page.locator('#kg-detail h2')
    await heading.waitFor()
    assert.equal(await heading.textContent(), 'Hidden tide <img src=x>')
    assert.equal(await page.locator('#kg-detail img').count(), 0)
    assert.equal(await page.locator('#kg-depth [aria-pressed=true]').innerText(), '1 hop')
    assert.match(await page.locator('#kg-detail').innerText(), /1 Markdown target unavailable/)
    assert.equal(await page.locator('.kg-links .kg-row').count(), 2)
    await page.locator('[data-side="incoming"]').click()
    assert.equal(await page.locator('.kg-links .kg-row').count(), 1)
    await page.locator('.kg-links .kg-row').click()
    assert.equal(await heading.textContent(), 'Moon chart')
    await page.locator('[data-side="incoming"]').click()
    assert.match(await page.locator('.kg-links').innerText(), /Hidden tide/)
    writeFileSync(file, summary + '[one](/beach.md)')
    await page.locator('#kg-personal').click()
    await heading.waitFor()
    assert.equal(await heading.textContent(), 'Moon chart')
    await page.locator('[data-side="incoming"]').click()
    assert.match(await page.locator('.kg-links').innerText(), /No incoming/)
    await page.locator('[data-side="outgoing"]').click()
    await page.locator('.kg-links .kg-row').click()
    assert.equal(await page.locator('.kg-links .kg-row').count(), 1)
    assert.equal(page.url(), origin + '/#knowledge')
    assert.doesNotMatch(await page.content(), /Hidden body/)
    await page.locator('#kg-query').fill('secret-tag')
    await page.locator('#go-home').click()
    assert.equal(await page.locator('#kg-scene canvas').count(), 0)
    assert.equal(await page.locator('#kg-query').inputValue(), '')
    assert.doesNotMatch(await page.content(), /Hidden tide|secret-tag|Moon chart/)
    assert.equal(await page.evaluate(() => 'scene' in window), false)
    await page.locator('.library-tools input').fill('knowledge graph')
    await page.locator('#tool-matches').getByText('Knowledge graph', { exact: true }).click()
    await page.locator('.kg-labels .current').waitFor()
    assert.equal(await heading.textContent(), 'The night survey')
    assert.deepEqual(requests, ['/3d-force-graph.js', '/knowledge', '/knowledge'])
    await page.locator('#kg-personal').click()
    await heading.waitFor()
    rmSync(join(root, 'moon.md'))
    rmSync(file)
    await page.locator('#kg-personal').click()
    await heading.waitFor()
    assert.equal(await heading.textContent(), 'Salt beach')
    assert.match(await page.locator('#kg-message').innerText(), /previous concept is no longer available/)
    assert.doesNotMatch(await page.content(), /Hidden tide|secret-tag|Moon chart/)
    rmSync(join(root, 'beach.md'))
    await page.locator('#kg-personal').click()
    await page.locator('#kg-message').getByText(/No concepts found/).waitFor()
    assert.equal(await page.locator('#kg-scene canvas').count(), 0)
    await page.locator('#kg-example').click()
    assert.doesNotMatch(await page.content(), /Hidden tide|secret-tag|Moon chart/)
    await page.locator('#relock').click()
    await page.locator('#workspace').waitFor({ state: 'detached' })
    assert.deepEqual(violations, [])
  })

test('Knowledge graph: the private HTTPS listener checks its own access, clears failed reads and revokes grants', browserOptions, async t => {
  const requests = []
  let permitted = true
  const knowledge = async (signal, isRemote) => {
    requests.push(isRemote)
    if (!permitted) throw new Error('private reader diagnostic')
    return { nodes: [{ id: 'sea', type: 'Place', title: 'Protected inlet', tags: [] }], links: [] }
  }
  knowledge.available = isRemote => isRemote
  const { page, server, grant, snapshot } = await enrolledPage(t, { tailnet, knowledge })
  assert.equal(snapshot.knowledge, true)
  const read = (body, origin = remote) => forward(server, new URL(remote).host, '/knowledge', JSON.stringify(body), origin)
  const load = { grant, action: 'load' }
  assert.equal((await read(load, 'http://localhost:8765')).status, 403)
  assert.equal((await read({ action: 'load' })).status, 403)
  assert.deepEqual(requests, [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => { location.hash = 'connections' })
  await page.locator('#connections a[href="#knowledge"]').click()
  await page.locator('#kg-personal').click()
  await page.locator('#kg-detail h2').getByText('Protected inlet').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(requests, [true])
  permitted = false
  await page.locator('#kg-personal').click()
  await page.locator('#kg-message').getByText(/Couldn’t read/).waitFor()
  assert.doesNotMatch(await page.content(), /Protected inlet|private reader diagnostic/)
  assert.equal(await page.locator('#kg-scene canvas').count(), 0)
  permitted = true
  await page.locator('#kg-personal').click()
  await page.locator('#kg-detail h2').getByText('Protected inlet').waitFor()
  const locked = page.waitForResponse(res => res.url() === remote + '/lock')
  await page.locator('#relock').click()
  assert.equal((await locked).status(), 204)
  assert.doesNotMatch(await page.content(), /Protected inlet/)
  assert.equal((await read(load)).status, 403)
  assert.deepEqual(requests, [true, true, true])
  await page.unrouteAll({ behavior: 'wait' })
})

function archiveFixture() {
  const record = { source: 'Obsidian', id: 'o1234567890abcdef', title: 'Orchard', kind: 'Note', group: 'Garden',
    aliases: ['Pommes'], tags: ['spring'], date: '2025-02-25', dateFrom: 'Journal filename' }
  const root = { id: 'index', type: 'Archive index', title: 'Personal archive', virtual: true, tags: [] }
  const source = { id: 'source', type: 'Archive source', title: 'Obsidian', virtual: true, tags: [] }
  const book = { id: 'books/1234567', type: 'Book', title: 'An orchard guide', tags: [], archive: record }
  const page = { id: 'notion', type: 'Notion', title: '</script><img src=x> orchard', virtual: true, tags: [],
    archive: { source: 'Notion', id: 'p4:r2', kind: 'CSV row', group: 'Garden', title: 'Orchard' } }
  return { archive: { root: root.id, date: '2025-05-08', matched: 1, stale: 0, possible: 1, sources: { Obsidian: 1, Notion: 1 } },
    nodes: [root, source, book, page], links: [
      { source: root.id, target: source.id, via: ['Source'] },
      { source: source.id, target: book.id, via: ['Collection member'] },
      { source: book.id, target: page.id, via: ['Page link'] },
    ] }
}

for (const scope of ['local', 'tailnet']) {
  test(`Knowledge graph: ${scope} archive search, source navigation, revocation and lock`, browserOptions, async t => {
    const isRemote = scope === 'tailnet'
    let allowed = true
    const knowledge = async (signal, remote) => {
      assert.equal(remote, isRemote)
      return allowed ? archiveFixture() : { nodes: [{ id: 'lake', type: 'Place', title: 'Lake', tags: [] }], links: [] }
    }
    const { page, snapshot } = await enrolledPage(t, { knowledge, ...(isRemote && { tailnet }) })
    assert.doesNotMatch(JSON.stringify(snapshot), /Pommes|books\/1234567/)
    if (isRemote) await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => { location.hash = 'knowledge' })
    await page.locator('#kg-personal').click()
    const title = page.locator('#kg-detail h2')
    await title.getByText('Personal archive').waitFor()
    await page.locator('.kg-links .kg-row').click()
    await page.getByRole('button', { name: 'Browse all Obsidian records' }).click()
    assert.equal(await page.locator('#kg-origin').inputValue(), 'Obsidian')
    assert.equal(await page.locator('#kg-match').innerText(), '1 result')
    const query = page.locator('#kg-query')
    await query.fill('pommes 2025-02 spring')
    await query.press('Enter')
    assert.equal(await title.textContent(), 'An orchard guide')
    assert.match(await page.locator('#kg-detail').innerText(), /books\/1234567.md/)
    assert.equal(await page.locator('.kg-record a').count(), 0)
    await page.locator('.kg-links .kg-row').click()
    assert.equal(await title.textContent(), '</script><img src=x> orchard')
    assert.equal(await page.locator('#kg-detail img').count(), 0)
    assert.doesNotMatch(await page.locator('#kg-detail').innerText(), /\.md/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true)
    await page.locator('#kg-archive').click()
    assert.equal(await title.textContent(), 'Personal archive')
    await query.fill('orchard')
    await page.locator('#kg-origin').selectOption('Notion')
    assert.equal(await page.locator('#kg-matches .kg-row').count(), 1)
    assert.match(await page.locator('#kg-matches').innerText(), /p4:r2/)
    allowed = false
    await page.locator('#kg-personal').click()
    await title.getByText('Lake').waitFor()
    assert.equal(await page.locator('#kg-archive').isVisible(), false)
    assert.equal(await page.locator('#kg-origin option').count(), 0)
    assert.doesNotMatch(await page.content(), /Pommes|p4:r2|2025-05-08/)
    allowed = true
    await page.locator('#kg-personal').click()
    await title.getByText('Personal archive').waitFor()
    await query.fill('Pommes')
    await page.locator('#relock').click()
    await page.locator('#workspace').waitFor({ state: 'detached' })
    assert.doesNotMatch(await page.content(), /Pommes|p4:r2|2025-05-08/)
    if (isRemote) await page.unrouteAll({ behavior: 'wait' })
  })
}

test('Knowledge graph: standalone archive opens exact local cards without fetching or interpreting source content',
  browserOptions, async t => {
    const home = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-archive-fixture-')))
    t.after(() => rmSync(home, { recursive: true, force: true }))
    const archive = join(home, 'Knowledge archive - 2025-05-08'), output = join(home, 'viewer')
    mkdirSync(archive)
    mkdirSync(output)
    const viewer = join(output, 'Start here.html'), source = join(archive, 'Start here.html')
    writeFileSync(viewer, knowledgePage(archiveFixture()))
    writeFileSync(source, '<title>Card viewer</title>')
    const browser = await chromium.launch({ executablePath })
    t.after(() => browser.close())
    const page = await browser.newPage({ offline: true })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => { if (/^https?:/.test(request.url())) errors.push(request.url()) })
    await page.goto(pathToFileURL(viewer).href)
    await page.locator('#kg-detail h2').getByText('Personal archive').waitFor()
    const input = page.locator('#kg-query')
    await input.fill('p4:r2')
    await input.press('Enter')
    assert.equal(await page.locator('#kg-detail h2').textContent(), '</script><img src=x> orchard')
    assert.equal(await page.locator('#kg-detail img').count(), 0)
    const next = page.context().waitForEvent('page')
    await page.locator('.kg-record a').click()
    const card = await next
    await card.waitForLoadState()
    assert.equal(card.url(), `${pathToFileURL(source).href}#p4:r2`)
    assert.equal(await card.evaluate(() => window.opener === null), true)
    await page.locator('#reset').click()
    await page.locator('#kg-detail h2').getByText('Personal archive').waitFor()
    assert.deepEqual(errors, [])
  })

test('Knowledge graph: closing the graph cancels the pending reader and the example remains available without WebGL',
  browserOptions, async t => {
    const started = Promise.withResolvers()
    const knowledge = signal => new Promise(resolve => {
      started.resolve(signal)
      signal.addEventListener('abort', () => resolve(), { once: true })
    })
    const { page } = await enrolledPage(t, { knowledge }, async page => {
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (name, ...args) {
          return name.startsWith('webgl') ? null : get.call(this, name, ...args)
        }
      })
    })
    await page.evaluate(() => { location.hash = 'knowledge' })
    await page.locator('#kg-fallback').waitFor()
    await page.locator('.kg-links').getByText('Lantern Sound').click()
    assert.equal(await page.locator('#kg-detail h2').textContent(), 'Lantern Sound')
    await page.locator('#kg-personal').click()
    const reading = await started.promise
    const cancelled = new Promise(resolve => reading.addEventListener('abort', () => resolve(), { once: true }))
    await page.locator('#kg-example').click()
    await cancelled
    assert.equal(await page.locator('#kg-source').innerText(), 'Fictional example')
    await page.locator('#kg-fallback').waitFor()
  })

// Keep the real passkey exchange. Substitute only browser fixtures, before
// Home requests any posters, without changing the server's artwork pins.
function homePage(t, { mockMedia = false, ...options } = {}, customize) {
  return enrolledPage(t, options, async (page, origin) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route(/^https?:/, async route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (!mockMedia && url.pathname === '/preview' && route.request().postDataJSON().id?.startsWith('sample:')) return route.continue()
      if (['/preview', '/sanctum.webp'].includes(url.pathname) || (mockMedia && route.request().resourceType() === 'image')) {
        return route.fulfill({ contentType: 'image/png', body: samplePNG })
      }
      if (customize && url.pathname === '/auth/finish') {
        const response = await route.fetch()
        const json = await response.json()
        if (json.grant) customize(json)
        return route.fulfill({ response, json })
      }
      return route.continue()
    })
  })
}

function homeOrder(page) {
  return page.locator('#daybook > :visible, #home-library > :visible, #home-planning:visible, #project-shelf:visible')
    .evaluateAll(nodes => nodes.map(node => node.id))
}

function visibility(page, hidden) {
  return page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('Home projector: explicit open, scoped commands, accessible controls and private usage', browserOptions, async t => {
  const calls = []
  const session = 'a'.repeat(24)
  const projector = projectorSource(async command => {
    calls.push(command)
    const tour = command.action === 'tour'
    return {
      address: '192.0.2.11', remote: { maker: 'Sample', model: 'Beam', power: true,
        features: ['KEY', 'IME', 'APP_LINK'], app: 'org.example.player', volume: { level: 3, max: 10, muted: false } },
      cast: command.action === 'DPAD_CENTER' ? undefined : { session, app: 'Music', actions: ['volume', 'pause', 'seek'], volume: 30,
        media: { title: tour ? 'Sample film' : 'Sample track', state: 'PLAYING', position: 17, duration: 203,
          repeat: tour ? 'Repeat all' : undefined } },
      tourUsage: tour ? { sent: 15000000, size: 100000000 } : undefined,
      privacy: { statistics: false, securePairing: false, cloud: true, ethernet: true },
      usage: { remote: { sent: 125, received: 310 } },
    }
  })
  projector.tour = true
  projector.winter = true
  const networkDevices = async () => ({ devices: [], checked: Date.now() })
  networkDevices.internet = networkDevices.lan = async () => ({ checked: Date.now(), rows: [],
    totals: [{ label: 'Ethernet Port 1', sent: '150000', received: '550' }] })
  const { page, origin, grant } = await homePage(t, { projector, networkDevices })
  const open = page.locator('#hub .pj-launch')
  assert.equal(await open.isVisible(), false)
  assert.equal((await post(origin, '/projector', { grant, action: 'POWER' })).status, 400)
  assert.equal((await post(origin, '/homatics', { grant, action: 'status' })).status, 404)
  assert.equal((await post(origin, '/indoor-air', { grant })).status, 404)
  assert.equal((await post(origin, '/home-assistant', { grant, action: 'status' })).status, 404)
  assert.equal(await page.locator('#home-assistant').count(), 0)
  assert.equal((await post(origin, '/hdhomerun', { grant, action: 'lineup' })).status, 404)
  assert.equal(await page.locator('#hdhomerun').count(), 0)
  assert.equal((await post(origin, '/projector', { grant, action: 'status' }, 'https://example.org')).status, 403)
  await page.locator('#hub [data-place=house]').click()
  assert.deepEqual(calls, [])
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Home projector' })
  const press = name => dialog.getByRole('button', { name, exact: true }).click()
  await dialog.getByText('Sample track').waitFor()
  assert.deepEqual(calls, [{ action: 'status' }])
  page.once('dialog', confirm => confirm.dismiss())
  await press('Toggle power')
  assert.equal(calls.length, 1)
  await press('OK')
  await dialog.getByText(/Sent at/).waitFor()
  assert.equal(calls.at(-1).action, 'DPAD_CENTER')
  await press('Cast')
  await dialog.getByText(/Cast is unavailable/).waitFor()
  await press('Refresh')
  await press('Pause')
  await page.waitForFunction(() => !document.querySelector('#projector fieldset[disabled]'))
  assert.deepEqual(calls.at(-1), { action: 'pause', session })
  page.once('dialog', confirm => confirm.dismiss())
  await press('Loop drone lake tour')
  assert.equal(calls.at(-1).action, 'pause')
  page.once('dialog', confirm => confirm.accept())
  await press('Loop drone lake tour')
  await dialog.getByText('Sample film').waitFor()
  assert.deepEqual(calls.at(-1), { action: 'tour', session, confirm: true })
  assert.match(await dialog.innerText(), /Repeat all/)
  page.once('dialog', confirm => confirm.dismiss())
  await press('Loop winter holiday')
  assert.equal(calls.at(-1).value, undefined)
  page.once('dialog', confirm => {
    assert.match(confirm.message(), /winter holiday/)
    return confirm.accept()
  })
  await press('Loop winter holiday')
  await page.waitForFunction(() => !document.querySelector('#projector fieldset[disabled]'))
  assert.deepEqual(calls.at(-1), { action: 'tour', value: 'winter', session, confirm: true })
  await press('Usage')
  await dialog.getByText('↑ 750 B').waitFor()
  await dialog.getByText('15 MB sent from the Mac').waitFor()
  await press('Read gateway counters')
  await dialog.getByText('↑ 150 KB').first().waitFor()
  await press('Privacy')
  assert.match(await dialog.innerText(), /Cloud IPC/)
  await page.setViewportSize({ width: 360, height: 720 })
  for (const tab of ['Remote', 'Cast', 'Usage', 'Privacy']) {
    await press(tab)
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), tab)
  }
  await visibility(page, true)
  assert.ok(await dialog.isHidden())
  assert.doesNotMatch(await page.content(), /Sample track|Sample film|org\.example\.player/)
  await visibility(page, false)
  await page.locator('#hub [data-place=cabin]').click()
  assert.ok(await open.isHidden())
  await post(origin, '/lock', { grant })
  assert.equal((await post(origin, '/projector', { grant, action: 'status' })).status, 403)
})

test('Home Homatics: separate controls, Netflix, live Wi-Fi intervals and cleanup', browserOptions, async t => {
  const config = { target: 'homatics', host: '192.168.0.42', peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }
  const calls = []
  const projector = projectorSource(async () => assert.fail('A Homatics command reached the projector'))
  projector.wake = projector.tour = true
  const homatics = homaticsSource({
    readConfig: () => config, resolve: async () => [{ address: config.host }],
    run: async (command, signal, stream, target) => {
      calls.push({ command, target })
      return { address: config.host, remote: { maker: 'Sample', model: 'Dongle Q', power: true,
        features: ['KEY', 'IME', 'APP_LINK'], app: 'com.netflix.ninja' }, usage: { remote: { sent: 45, received: 60 } } }
    },
  })
  const networkDevices = async () => ({ devices: [], checked: Date.now() })
  let reads = 0
  networkDevices.lan = { wifi: async address => {
    assert.equal(address, config.host)
    const checked = 1700000000000 + ++reads * 45000
    if (reads === 3) return { checked, client: null }
    if (reads === 4) throw new Error('Gateway offline')
    return { checked, client: { sent: '3000000', received: '60000000',
      interval: reads === 1 ? null : { start: checked - 45000, received: '22500000', sent: '0' } } }
  } }
  const { page, origin, grant } = await homePage(t, { projector, homatics, networkDevices })
  await page.clock.install()
  assert.equal((await post(origin, '/homatics', { grant, action: 'traffic', address: '192.0.2.3' })).status, 400)
  assert.equal((await post(origin, '/homatics', { grant, action: 'status' }, 'https://example.org')).status, 403)
  const open = page.locator('#hub').getByRole('button', { name: 'Homatics remote' })
  await page.locator('#hub [data-place=house]').click()
  assert.deepEqual(await page.locator('#hub .pj-launch strong').allTextContents(), ['Projector remote', 'Homatics remote'])
  assert.deepEqual(calls, [])
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Home Homatics' })
  const press = name => dialog.getByRole('button', { name, exact: true }).click()
  await dialog.locator('.pj-now').getByText('Netflix', { exact: true }).waitFor()
  assert.deepEqual(calls, [{ target: 'homatics', command: { action: 'status' } }])
  assert.match(await dialog.innerText(), /Netflix may ignore Android TV commands/)
  assert.doesNotMatch(await dialog.textContent(), /HDMI and picture|Wake over Ethernet|Loop drone lake tour|Input menu/)
  assert.doesNotMatch(await page.content(), /11111111-aaaa|a{64}/)
  await press('Play / pause')
  await dialog.getByText(/Sent at/).waitFor()
  assert.deepEqual(calls.at(-1), { target: 'homatics', command: { action: 'MEDIA_PLAY_PAUSE' } })
  page.once('dialog', confirm => {
    assert.match(confirm.message(), /Homatics Dongle Q\nOpen Netflix/)
    assert.match(confirm.message(), /Netflix may resume playback/)
    return confirm.accept()
  })
  await press('Netflix')
  await page.waitForFunction(() => !document.querySelector('#homatics fieldset').disabled)
  assert.deepEqual(calls.at(-1), { target: 'homatics', command: { action: 'launch', value: 'com.netflix.ninja', confirm: true } })
  assert.equal(reads, 0)
  await press('Traffic')
  await dialog.getByText(/Waiting for a second reading/).waitFor()
  assert.equal(await dialog.getByText('Waiting', { exact: true }).count(), 2)
  await page.clock.fastForward(5100)
  await dialog.getByText('4 Mbps').waitFor()
  const cards = dialog.locator('.pj-directions > div')
  assert.match(await cards.first().textContent(), /DownloadActive4 Mbps22.5 MB in 45sTotal: 60 MB/)
  assert.match(await cards.last().textContent(), /UploadIdle0 bps0 B in 45sTotal: 3 MB/)
  assert.match(await dialog.innerText(), /Mac ↔ Homatics/)
  await page.setViewportSize({ width: 360, height: 740 })
  assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  await page.clock.fastForward(5100)
  await dialog.getByText(/No unique Wi-Fi counter/).waitFor()
  assert.equal(await cards.count(), 0)
  await page.clock.fastForward(5100)
  await dialog.getByText(/Wi-Fi readings unavailable/).waitFor()
  await press('Stop sampling')
  await page.clock.fastForward(31000)
  assert.equal(reads, 4)
  await press('Start sampling')
  await dialog.getByText('4 Mbps').waitFor()
  await press('Remote')
  await page.clock.fastForward(5100)
  assert.equal(reads, 5)
  await press('Close Homatics')
  await page.locator('#hub [data-place=cabin]').click()
  assert.ok(await open.isHidden())
  await page.locator('#palantir').click()
  await page.locator('#jump').fill('Netflix')
  await page.locator('#jump').press('Enter')
  await dialog.locator('.pj-now').getByText('Netflix', { exact: true }).waitFor()
  await press('Traffic')
  await dialog.getByText('4 Mbps').waitFor()
  await visibility(page, true)
  await page.clock.fastForward(5100)
  assert.equal(reads, 6)
  assert.ok(await dialog.isHidden())
  assert.doesNotMatch(await page.content(), /4 Mbps|192\.168\.0\.42|22\.5 MB/)
  await post(origin, '/lock', { grant })
  assert.equal((await post(origin, '/homatics', { grant, action: 'traffic' })).status, 403)
})

test('Home Wave Plus: private indoor readings, units, gaps, history, offline status and cleanup', browserOptions, async t => {
  const checked = Date.now()
  const values = { temperature: 20.5, humidity: 45.5, pressure: 990.4, radon: 74, radonLong: 37, co2: 720, voc: 0 }
  let reads = 0, failed = false, stale = false, empty = false
  const airthings = view => {
    if (view !== 'latest') reads++
    if (failed) throw new Error('Private monitor details')
    return { checked, stale, error: stale ? 'permission' : null, rows: empty ? [] : [
      { time: checked - 100_000_000, ...values, co2: 570 },
      { time: checked - 1_500_000, ...values, co2: 680, radon: null },
      { time: checked - 450_000, ...values, co2: 730 },
      { time: checked - 150_000, ...values },
    ] }
  }
  const { page, click, origin, grant } = await homePage(t, { airthings, weather: weatherFixture })
  const open = page.locator('#hub').getByRole('button', { name: 'Indoor air' })
  const panel = page.getByRole('dialog', { name: 'Indoor air' })
  await page.locator('#hub [data-place=house]').click()
  await open.waitFor()
  assert.equal((await post(origin, '/indoor-air', { grant, action: 'read' })).status, 400)
  assert.equal((await post(origin, '/indoor-air', { grant, binding: 'another' })).status, 400)
  assert.equal((await post(origin, '/indoor-air', { grant }, 'https://example.org')).status, 403)
  assert.equal(reads, 0)
  await open.click()
  await panel.getByText('2.00 pCi/L', { exact: true }).waitFor()
  assert.equal(reads, 1)
  const text = await panel.innerText()
  for (const item of ['74 Bq/m³', '1.00 pCi/L', '720 ppm', '0 ppb', '68.9 °F', '45.5 %', '990.4 hPa',
    'cannot detect carbon monoxide (CO) or particulates']) assert.ok(text.includes(item), item)
  await panel.getByRole('button', { name: /Carbon dioxide/ }).click()
  assert.match(await panel.innerText(), /Low 680 ppm · High 730 ppm · 3 readings/)
  const line = await panel.locator('.air-chart svg path').last().getAttribute('d')
  assert.equal(line.split('M').length - 1, 2)
  await panel.getByLabel('History period').selectOption('1')
  const graph = panel.locator('.air-chart svg')
  const bounds = await graph.boundingBox()
  await graph.click({ position: { x: bounds.width * .58, y: bounds.height / 2 } })
  assert.match(await panel.locator('output').textContent(), /680 ppm/)
  await panel.getByRole('slider').press('ArrowRight')
  assert.match(await panel.locator('output').textContent(), /730 ppm/)
  await panel.getByRole('button', { name: /Radon · 24 h/ }).click()
  await panel.getByRole('slider').press('Home')
  assert.match(await panel.locator('output').textContent(), /—$/)
  assert.ok(await graph.locator('circle').isHidden())
  await panel.getByRole('button', { name: /Carbon dioxide/ }).click()
  await panel.getByLabel('History period').selectOption('168')
  assert.match(await panel.innerText(), /Low 570 ppm · High 730 ppm · 4 readings/)
  await panel.getByRole('slider').press('Home')
  assert.match(await panel.locator('output').textContent(), /570 ppm/)
  assert.equal(reads, 1)
  await page.setViewportSize({ width: 360, height: 720 })
  assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  const refresh = () => panel.getByRole('button', { name: 'Refresh' }).click()
  stale = true
  await refresh()
  await panel.getByText(/Allow Bluetooth.*Previous reading/).waitFor()
  failed = true
  await refresh()
  await panel.getByText(/history unavailable/).waitFor()
  assert.doesNotMatch(await panel.innerText(), /720 ppm|Private monitor details/)
  failed = stale = false
  empty = true
  await refresh()
  await panel.getByText(/Waiting for the first reading/).waitFor()
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  empty = false
  await page.locator('#hub [data-place=cabin]').click()
  assert.ok(await open.isHidden())
  await page.locator('#palantir').click()
  await page.locator('#jump').fill('radon')
  await page.locator('#jump').press('Enter')
  await panel.getByText('720 ppm', { exact: true }).waitFor()
  await visibility(page, true)
  assert.ok(await panel.isHidden())
  assert.doesNotMatch(await page.content(), /720 ppm|2\.00 pCi\/L/)
  await visibility(page, false)
  await page.evaluate(() => { location.hash = 'conditions' })
  const conditions = page.locator('.system-weather')
  await conditions.locator('#house-air').waitFor()
  await conditions.getByRole('button', { name: /^Cabin/ }).click()
  assert.ok(await conditions.locator('#house-air').isHidden())
  await conditions.locator('.weather-picker button').first().click()
  await conditions.locator('#house-air').click()
  await panel.getByText('720 ppm', { exact: true }).waitFor()
  await click('Close indoor air')
  const locked = page.waitForResponse(response => response.url() === origin + '/lock')
  await click('Lock')
  await locked
  assert.doesNotMatch(await page.content(), /720 ppm|2\.00 pCi\/L/)
  assert.equal((await post(origin, '/indoor-air', { grant })).status, 403)
})

test('Home Hub: air comparisons show evidence, gaps and station context on both addresses', browserOptions, async t => {
  const slot = 300_000, end = Math.floor(Date.now() / slot) * slot
  const base = Array.from({ length: 25 }, (_, i) => ({
    time: end - (24 - i) * slot, co2: i === 24 ? 983 : i < 12 ? 650 : 710, voc: i < 12 ? 60 : 0,
    humidity: i < 12 ? 36.5 : 35, temperature: i < 12 ? 19 : 20, pressure: 998, radon: 74, radonLong: 37,
  }))
  for (const secure of [false, true]) {
    let stale = false, gaps = false, missing = false, lag = 900_000
    const airthings = view => {
      const rows = base.filter((_, i) => !gaps || ![10, 11].includes(i))
      if (missing) rows[24] = { ...rows[24], co2: null }
      return { checked: end, stale, rows: view === 'latest' ? rows.slice(-1) : rows, comparison: compareHours(rows, end, stale) }
    }
    const weather = () => {
      const result = weatherFixture()
      result.checked = Date.now()
      result.house.observed.time = end - lag
      return result
    }
    const { page, click, snapshot } = await enrolledPage(t, { airthings, weather, tailnet: secure ? tailnet : undefined },
      page => page.route('**/preview', route => route.fulfill({ contentType: 'image/png', body: samplePNG })))
    assert.doesNotMatch(JSON.stringify(snapshot), /"co2"|983 ppm|hourly medians/i)
    const hub = page.locator('#hub'), panel = page.locator('#indoor-air')
    const change = hub.getByRole('button', { name: 'Compare hours' })
    const compare = panel.getByRole('region', { name: 'How the readings changed' })
    await change.getByText('CO₂ median up 60 ppm').waitFor()
    assert.match(await change.innerText(), /24\/24 readings/)
    await hub.getByText('Station 4°F warmer than indoors').waitFor()
    await change.click()
    await compare.getByText('CO₂ up 60 ppm').waitFor()
    assert.equal(await panel.getByLabel('History period').inputValue(), '2')
    assert.match(await compare.innerText(), /Previous hour · 12\/12[\s\S]*650 ppm[\s\S]*Last hour · 12\/12[\s\S]*710 ppm/)
    assert.match(await panel.locator('.air-grid').innerText(), /983 ppm/)
    assert.match(await panel.locator('.air-chart').innerText(), /High 710 ppm · 24 readings/)
    assert.equal(await panel.locator('.air-chart line').count(), 1)
    await panel.getByLabel('History period').selectOption('24')
    assert.match(await panel.locator('.air-chart').innerText(), /High 983 ppm · 25 readings/)
    assert.equal(await panel.locator('.air-chart line').count(), 0)
    for (const [name, message] of [
      [/Temperature/, 'Temperature up 1.8 °F'], [/Humidity/, 'Humidity down 1.5 points'],
      [/Total VOCs/, 'Total VOCs down 60 ppb'], [/Pressure/, 'Pressure unchanged'],
    ]) {
      await panel.getByRole('button', { name }).click()
      await compare.getByText(message).waitFor()
    }
    for (const [name, average] of [[/Radon · 24 h/, 'rolling 24-hour'], [/Radon · long term/, 'long-term']]) {
      await panel.getByRole('button', { name }).click()
      assert.ok((await compare.innerText()).includes(average))
      assert.doesNotMatch(await compare.innerText(), /median|ppm|points/i)
    }
    const refresh = () => panel.getByRole('button', { name: 'Refresh', exact: true }).click()
    await panel.getByRole('button', { name: /Carbon dioxide/ }).click()
    gaps = true
    await refresh()
    await compare.getByText('Comparison paused').waitFor()
    assert.match(await compare.innerText(), /10\/12[\s\S]*no consecutive gaps/)
    await panel.getByText('1 gap between readings · Longest 15 min').waitFor()
    assert.equal((await panel.locator('.air-chart path').last().getAttribute('d')).split('M').length - 1, 2)
    gaps = false
    missing = true
    await refresh()
    await compare.getByText(/latest reading has no value/).waitFor()
    missing = false
    stale = true
    await refresh()
    await compare.getByText(/Waiting for a fresh monitor/).waitFor()
    assert.doesNotMatch(await compare.innerText(), /up 60|650 ppm|710 ppm/)
    await visibility(page, true)
    assert.doesNotMatch(await page.content(), /983 ppm|Station 4°F|median up 60|24\/24 readings/)
    await visibility(page, false)
    await hub.getByText(/Previous ·/).first().waitFor()
    assert.ok(await change.isHidden())
    assert.doesNotMatch(await hub.innerText(), /warmer than indoors/)
    stale = false
    missing = true
    lag = 31 * 60_000
    await page.reload()
    await click('Unlock with passkey')
    await change.getByText('Humidity median down 1.5 points').waitFor()
    await hub.getByText(/KABC/).waitFor()
    assert.doesNotMatch(await hub.innerText(), /warmer than indoors/)
    await change.click()
    await compare.getByText('Humidity down 1.5 points').waitFor()
    await click('Close indoor air')
    const locked = page.waitForResponse(response => response.url().endsWith('/lock'))
    await click('Lock')
    await locked
    await page.locator('#gate').waitFor()
    assert.doesNotMatch(await page.content(), /Humidity median|35 %|24\/24 readings/)
  }
})

test('Home Hub: house overview shares sources, opens the chosen reading or Wi-Fi, and keeps Cabin separate', browserOptions, async t => {
  let inventories = 0, forecasts = 0, samples = 0
  const refreshing = Promise.withResolvers(), release = Promise.withResolvers()
  const views = [], commands = []
  const airthings = view => {
    views.push(view)
    const checked = Date.now()
    return { checked, stale: false, rows: [{ time: checked - 30000, temperature: 20, humidity: 32,
      pressure: 985, radon: 37, radonLong: 74, co2: 712, voc: 145 }] }
  }
  const networkDevices = async () => {
    if (++inventories === 2) {
      refreshing.resolve()
      await release.promise
      throw new Error('Private gateway diagnostic')
    }
    return { checked: Date.now(), devices: [
      { name: 'Google Home', status: 'on' }, { name: 'Google-Home-Mini', status: 'on' },
      { name: 'Hidden name', address: '192.0.2.12 / ST123456789', status: 'on' },
      { name: 'WeMo', status: 'off' }, { name: 'Aura-DemoFamily', status: 'on' },
    ] }
  }
  networkDevices.lan = { wifi: async () => {
    samples++
    const checked = Date.now()
    return { checked, client: { received: '18000000', sent: '900000',
      interval: { received: '5000000', sent: '25000', start: checked - 40000 } } }
  } }
  const homatics = homaticsSource({
    readConfig: () => ({ target: 'homatics', host: '192.168.0.42', peer: 'd'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }),
    resolve: async () => [{ address: '192.168.0.42' }],
    run: async command => {
      commands.push(command)
      return { address: '192.168.0.42', remote: { features: ['KEY'], app: 'org.example.fixture' } }
    },
  })
  const projector = projectorSource(assert.fail)
  const weather = () => { forecasts++; return weatherFixture() }
  const task = { id: 'personal:1234567', title: 'Example priority', status: 'Pending' }
  const tasks = () => ({ status: 200, result: { items: [task], order: { ids: [task.id] }, unavailable: [], writable: [] } })
  const { page, click, origin } = await homePage(t, { homatics, projector, airthings, networkDevices, weather,
    tasks, calendar: () => ({ events: [] }) }, data => {
    data.places.house = { name: 'Meadow Street House', city: 'Example' }
    data.places.cabin.views = { angle: { outer: { id: 'fixture:angle-outer', type: 'image/png' } } }
  })
  const hub = page.locator('#hub'), board = page.locator('#house-board'), place = page.locator('#place')
  const sources = place.locator('#house-sources')
  const fits = el => el.evaluate(node => node.scrollWidth <= node.clientWidth + 1)
  await board.getByText('712 ppm').waitFor()
  await board.getByText('4 online').waitFor()
  await board.getByText('72°F').waitFor()
  assert.equal(await hub.locator('[data-place=house]').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await board.locator('.house-readings strong').allTextContents(), ['68.0 °F', '32 %', '712 ppm', '1.00 pCi/L'])
  assert.deepEqual(views, ['latest'])
  assert.equal(await sources.isVisible(), false)
  for (const width of [1440, 1340, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 })
    assert.ok(await fits(hub) && await fits(board), `Home Hub at ${width}`)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Page at ${width}`)
  }
  await board.getByRole('button', { name: /CO₂/ }).click()
  const chart = page.locator('#indoor-air .air-chart')
  await chart.getByText('Carbon dioxide').waitFor()
  assert.equal(await chart.locator('.air-axis small').count(), 2)
  assert.ok(await chart.getByRole('slider').isHidden())
  assert.deepEqual(views, ['latest', undefined])
  await click('Close indoor air')
  await hub.getByRole('button', { name: 'Devices & plans for Meadow Street House' }).click()
  await sources.getByText('Google Home × 2').waitFor()
  assert.match(await sources.innerText(), /Possible Oasis table/)
  assert.doesNotMatch(await sources.textContent(), /Hidden name|DemoFamily|WeMo|192\.0\.2|ST123456789/)
  assert.equal(await sources.locator('a, input').count(), 0)
  assert.ok(await fits(place) && await fits(sources) && await fits(board))
  assert.equal(await place.locator('#house-board').count(), 1)
  assert.deepEqual([inventories, forecasts, samples, commands.length, views.length], [1, 1, 0, 0, 2])
  const refresh = sources.getByRole('button', { name: 'Refresh device list' })
  await refresh.click()
  await sources.getByText(/Checking gateway/).waitFor()
  assert.equal(await refresh.isDisabled(), true)
  await refreshing.promise
  release.resolve()
  await sources.getByText(/Refresh failed · Previous/).waitFor()
  assert.ok(await refresh.isEnabled())
  assert.match(await board.innerText(), /4 online/)
  assert.doesNotMatch(await page.content(), /Private gateway diagnostic/)
  await refresh.click()
  await sources.getByText(/^Gateway ·/).waitFor()
  assert.equal(inventories, 3)
  await place.locator('[data-place=cabin]').click()
  assert.ok(await board.isHidden() && await sources.isHidden())
  assert.doesNotMatch(await place.innerText(), /Homatics|Wave Plus|712 ppm|Google Home ×/)
  assert.equal(await page.locator('#structure').getAttribute('data-asset'), 'fixture:angle-outer')
  await click('Close place')
  await page.evaluate(() => { location.hash = 'house' })
  await hub.locator('#house-board').getByText('712 ppm').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'hub')
  await board.getByRole('button', { name: 'Homatics Wi-Fi' }).click()
  const traffic = page.locator('#homatics')
  await traffic.getByText('1 Mbps').waitFor()
  await traffic.getByText('org.example.fixture').waitFor()
  assert.deepEqual(commands, [{ action: 'status' }])
  assert.equal(samples, 1)
  await click('Close Homatics')
  await board.getByRole('button', { name: /^Outside/ }).click()
  await page.waitForURL(origin + '/#conditions')
  const conditions = page.locator('.system-weather')
  await conditions.getByRole('button', { name: /^Cabin/ }).click()
  await hub.locator('#expand-place').click()
  await board.getByRole('button', { name: /^Outside/ }).click()
  await conditions.getByText('NWS · Test field (KABC)').waitFor()
  await board.getByRole('link', { name: /^Network/ }).click()
  await page.waitForURL(origin + '/#connection=network-devices')
  await page.locator('#network-inventory').waitFor()
  assert.ok(await board.isHidden())
  assert.doesNotMatch(await board.textContent(), /712 ppm/)
  assert.equal(samples, 1)
  await click('Lock')
  await page.locator('#gate').waitFor()
  assert.equal(await board.count(), 0)
  assert.doesNotMatch(await page.content(), /Meadow Street House|DemoFamily|ST123456789|712 ppm|org\.example\.fixture/)
})

test('Home Hub: missing sources, stale readings, late replies, visibility and lock', browserOptions, async t => {
  let reads = 0
  const loading = Promise.withResolvers(), finish = Promise.withResolvers()
  const airthings = async view => {
    assert.equal(view, 'latest')
    const checked = Date.now()
    const snapshot = { checked, stale: true, error: 'missing', rows: [{ time: checked - 1_000_000, co2: 669, radon: null }] }
    if (++reads === 1) return snapshot
    if (reads === 2) throw new Error('Private sensor error')
    if (reads === 3) {
      loading.resolve()
      await finish.promise
    }
    return { checked, rows: [{ time: checked, co2: reads === 3 ? 931 : 595 }] }
  }
  const weather = () => { const data = weatherFixture(); data.house.observed = null; return data }
  const networkDevices = () => { throw new Error('Private inventory error') }
  const { page, click, origin, grant } = await homePage(t, { airthings, weather, networkDevices })
  const hub = page.locator('#hub'), board = hub.locator('#house-board')
  await board.getByText(/Previous · /).waitFor()
  await board.getByText('Station unavailable').waitFor()
  await board.getByText('Gateway unavailable').waitFor()
  assert.deepEqual(await board.locator('.house-readings strong').allTextContents(), ['—', '—', '669 ppm', '—'])
  assert.equal(await board.locator('.house-remotes').count(), 0)
  for (const input of [{ view: 'other' }, { view: 'latest', hours: 1 }]) {
    assert.equal((await post(origin, '/indoor-air', { grant, ...input })).status, 400)
  }
  await page.clock.install()
  await visibility(page, true)
  assert.doesNotMatch(await page.content(), /669 ppm/)
  await page.clock.fastForward(61000)
  assert.equal(reads, 1)
  await visibility(page, false)
  await board.getByText('Wave Plus unavailable').waitFor()
  assert.doesNotMatch(await page.content(), /669 ppm|Private sensor error|Private inventory error/)
  await page.clock.fastForward(61000)
  await loading.promise
  await hub.locator('[data-place=cabin]').click()
  finish.resolve()
  await page.clock.fastForward(125000)
  assert.equal(reads, 3)
  assert.doesNotMatch(await page.content(), /931 ppm/)
  await hub.locator('[data-place=house]').click()
  await board.getByText('595 ppm').waitFor()
  await click('Lock')
  await page.locator('#gate').waitFor()
  await page.clock.fastForward(125000)
  assert.equal(reads, 4)
  assert.doesNotMatch(await page.content(), /595 ppm/)
})

test('Home Hub: Home Assistant shows the last check, opens only local links and clears stale results', browserOptions, async t => {
  const address = 'http://homeassistant.local:8123/'
  const loading = Promise.withResolvers(), finish = Promise.withResolvers()
  let checks = 0
  const homeAssistant = async (signal, remote) => {
    assert.equal(remote, false)
    assert.ok(signal instanceof AbortSignal)
    const n = ++checks
    if (n === 2) throw new Error('Private controller diagnostic')
    if (n === 6) return
    if (n === 3) {
      loading.resolve()
      await finish.promise
    }
    return { checked: Date.now(), version: `2026.7.${n}`, address }
  }
  homeAssistant.available = remote => !remote
  const { page, origin, grant, snapshot, click } = await homePage(t, { homeAssistant })
  assert.equal(snapshot.homeAssistant, true)
  assert.doesNotMatch(JSON.stringify(snapshot), /homeassistant\.local|2026\.7\.1\b/)
  const card = page.locator('#home-assistant')
  const refresh = card.getByRole('button', { name: 'Refresh Home Assistant' })
  const status = card.getByRole('status', { includeHidden: true })
  await card.getByText(/Reached .* · Core 2026\.7\.1/).waitFor()
  assert.match(await card.innerText(), /This Mac · Localhost/)
  assert.equal(await page.locator('#hub [data-place=house]').getAttribute('aria-pressed'), 'true')
  const links = await card.locator('a').evaluateAll(nodes => nodes.map(a => [a.textContent, a.href, a.target, a.rel]))
  assert.deepEqual(links, [
    ['Overview', `${address}lovelace/0`, '_blank', 'noopener noreferrer'],
    ['Automations', `${address}config/automation/dashboard`, '_blank', 'noopener noreferrer'],
    ['ESPHome', `${address}config/integrations/integration/esphome`, '_blank', 'noopener noreferrer'],
  ])
  for (const width of [1366, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 810 })
    assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const route = '/home-assistant'
  for (const fields of [{}, { action: 'run' }, { action: 'status', host: 'example.org' },
    { action: 'status', homeWifi: true },
    { action: 'status', entity: 'sensor.example' }, { action: 'status', token: 'example' }]) {
    assert.equal((await post(origin, route, { grant, ...fields })).status, 400)
  }
  const input = { grant, action: 'status' }
  assert.equal((await post(origin, route, input, 'https://example.org')).status, 403)
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('Home Assistant')
  await page.locator('#jump').press('Enter')
  await page.locator('#place #home-assistant').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'home-assistant')
  assert.match(await page.locator('#house-sources').innerText(), /Core version/)
  assert.equal(checks, 1)
  await refresh.click()
  await card.getByText(/Couldn’t verify/).waitFor()
  assert.doesNotMatch(await page.content(), /Private controller diagnostic|2026\.7\.1\b|homeassistant\.local/)
  await refresh.click()
  await loading.promise
  assert.ok(await refresh.isDisabled())
  await page.locator('#place [data-place=cabin]').click()
  finish.resolve()
  assert.ok(await card.isHidden())
  assert.equal(await status.textContent(), '')
  await click('Close place')
  await page.locator('#hub [data-place=house]').click()
  await card.getByText(/Core 2026\.7\.4/).waitFor()
  await visibility(page, true)
  assert.doesNotMatch(await page.content(), /2026\.7\.[34]\b|homeassistant\.local/)
  await visibility(page, false)
  await card.getByText(/Core 2026\.7\.5/).waitFor()
  await refresh.click()
  await card.getByText(/Connection changed/).waitFor()
  assert.equal(await card.locator('a').count(), 0)
  assert.doesNotMatch(await card.innerText(), /Core/)
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  assert.equal((await locked).status(), 204)
  assert.equal(await card.count(), 0)
  assert.doesNotMatch(await page.content(), /2026\.7\.5\b|homeassistant\.local/)
  assert.equal((await post(origin, route, input)).status, 403)
  assert.equal(checks, 6)
})

test('Home Hub: locking aborts an in-flight Home Assistant check', browserOptions, async t => {
  const started = Promise.withResolvers(), aborted = Promise.withResolvers()
  const homeAssistant = signal => new Promise(resolve => {
    signal.addEventListener('abort', () => { aborted.resolve(); resolve() }, { once: true })
    started.resolve()
  })
  homeAssistant.available = () => true
  const { page, click } = await homePage(t, { homeAssistant })
  await started.promise
  await click('Lock')
  await aborted.promise
  await page.locator('#gate').waitFor()
  assert.equal(await page.locator('#home-assistant').count(), 0)
})

test('Home Hub: HDHomeRun checks on open, keeps saved channels separate and drops failed or hidden results', browserOptions, async t => {
  const calls = []
  const hdHomeRun = (signal, remote, action) => {
    assert.ok(signal instanceof AbortSignal)
    assert.equal(remote, false)
    calls.push(action)
    const checked = Date.now()
    if (calls.length === 2 || calls.length === 4) throw new Error('Private tuner diagnostic')
    if (calls.length === 6) return
    if (action === 'lineup') return { checked, channels: [{ number: '8.1', name: 'SAMPLE8' }] }
    return { checked, model: 'FLEX DUO', tuners: [{ state: 'idle' }, { state: 'unknown' }] }
  }
  hdHomeRun.available = remote => !remote
  const networkDevices = () => ({ checked: Date.now(), devices: [
    { name: 'HDHR-1033CAFE', status: 'on' }, { name: 'Google-Home-Mini', status: 'on' },
  ] })
  const { page, click, origin, grant, snapshot } = await homePage(t, { hdHomeRun, networkDevices })
  const card = page.locator('#hdhomerun')
  const board = page.locator('#house-board')
  const open = board.getByRole('button', { name: 'HDHomeRun' })
  assert.equal(snapshot.hdHomeRun, true)
  assert.ok(!/SAMPLE8|1033CAFE/.test(JSON.stringify(snapshot)))
  await board.getByText('2 online').waitFor()
  assert.ok(await open.isVisible())
  for (const fields of [{}, { action: 'tune' }, { action: 'scan' }, { action: 'reboot' }, { action: 'watch' },
    { action: 'status', host: 'example.org' }, { action: 'lineup', number: '3.1' }, { action: 'lineup', url: '/other' }]) {
    assert.equal((await post(origin, '/hdhomerun', { grant, ...fields })).status, 400)
  }
  assert.equal((await post(origin, '/hdhomerun', { grant, action: 'status' }, 'https://example.org')).status, 403)
  assert.equal((await post(origin, '/hdhomerun', { grant, action: 'status', note: 'x'.repeat(2048) })).status, 403)
  await page.locator('#expand-place').click()
  const sources = page.locator('#house-sources')
  await sources.getByText(/Tuner availability/).waitFor()
  assert.equal(await sources.getByText('HDHomeRun', { exact: true }).count(), 1)
  assert.ok(await sources.getByText('Google Home', { exact: true }).isVisible())
  assert.deepEqual(calls, [])
  await open.click()
  await card.getByText('Availability uncertain').waitFor()
  assert.deepEqual(calls, ['status'])
  await click('Show channels')
  await card.getByText(/Couldn’t read saved channels/).waitFor()
  await click('Show channels')
  await card.getByText('1 saved channel').waitFor()
  await card.getByText('SAMPLE8').waitFor()
  await click('Refresh tuners')
  await card.getByText(/Couldn’t verify the tuner/).waitFor()
  assert.doesNotMatch(await page.content(), /SAMPLE8|Private tuner diagnostic/)
  assert.doesNotMatch(await card.innerText(), /unknown|FLEX DUO|Show channels/i)
  await click('Refresh tuners')
  await card.getByText('Availability uncertain').waitFor()
  await click('Show channels')
  await card.getByText(/Connection changed/).waitFor()
  assert.doesNotMatch(await card.innerText(), /FLEX DUO|Show channels/)
  await click('Close HDHomeRun')
  await page.locator('#place [data-place=cabin]').click()
  assert.ok(await open.isHidden())
  await click('Close place')
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('HomeRun')
  await page.locator('#jump').press('Enter')
  await card.getByText('Unknown', { exact: true }).waitFor()
  await click('Show channels')
  await card.getByText('SAMPLE8').waitFor()
  await visibility(page, true)
  assert.equal(await card.innerHTML(), '')
  assert.ok(await card.isHidden())
  await visibility(page, false)
  assert.deepEqual(calls, ['status', 'lineup', 'lineup', 'status', 'status', 'lineup', 'status', 'lineup'])
})

test('Home Hub: hiding channels, closing HDHomeRun and locking abort pending reads without late results', browserOptions, async t => {
  const jobs = []
  const starts = Array.from({ length: 3 }, () => Promise.withResolvers())
  const hdHomeRun = (signal, remote, action) => {
    if (action === 'status' && jobs.length < 2) return { checked: Date.now(), model: 'FLEX DUO', tuners: [{ state: 'idle' }, { state: 'idle' }] }
    const aborted = Promise.withResolvers()
    starts[jobs.length].resolve()
    jobs.push(aborted.promise)
    return new Promise(resolve => signal.addEventListener('abort', () => {
      aborted.resolve()
      resolve({ checked: Date.now(), channels: [{ number: '8.1', name: 'LATE8' }] })
    }, { once: true }))
  }
  hdHomeRun.available = () => true
  const { page, click, origin } = await homePage(t, { hdHomeRun })
  const card = page.locator('#hdhomerun')
  await click('HDHomeRun')
  await card.getByText('2 of 2 tuners idle').waitFor()
  for (const label of ['Hide channels', 'Close HDHomeRun']) {
    const started = starts[jobs.length].promise
    await click('Show channels')
    await started
    await card.getByText('Reading saved channels…').waitFor()
    await click(label)
    await jobs.at(-1)
    assert.doesNotMatch(await page.content(), /LATE8/)
  }
  assert.equal(await card.innerHTML(), '')
  await click('HDHomeRun')
  await starts[2].promise
  await card.getByText('Checking tuners…').waitFor()
  const locking = page.waitForResponse(res => res.url() === origin + '/lock')
  await page.evaluate(() => document.querySelector('#relock').click())
  await locking
  assert.equal(jobs.length, 3)
  await Promise.all(jobs)
  assert.equal(await card.count(), 0)
  assert.doesNotMatch(await page.content(), /LATE8/)
})

test('Home Hub: Oasis opens one confirmed table and controls the queue and lighting', browserOptions, async t => {
  const mac = '02:00:00:00:00:19', host = '192.168.1.73'
  const calls = [], writes = []
  let queue = [24, 630001], status = 4, bottomBrightness = 36
  const oasis = oasisSource(null, {
    readConfig: () => ({ mac, host, control: true }),
    run: async url => {
      const [command, value] = [...url.searchParams][0]
      calls.push(command)
      if (command === 'GETMAC') return mac
      if (command === 'GETSTATUS') {
        return `${status};0;225;${queue};0;100;0;0;15;120;#aabbff;0;0;200;1;0;0;1;3.74;1;0;3;${bottomBrightness};#ffffff`
      }
      writes.push([command, value])
      if (command === 'ADDJOBLIST') queue.push(Number(value))
      if (command === 'CMDSTOP') status = 2
      if (command === 'WRIJOBLIST') queue = value.split(',').map(Number)
      if (command === 'WRILED2') bottomBrightness = Number(value.split(';').at(-1))
      return 'OK'
    },
  })
  const { page, click, origin, grant, snapshot } = await homePage(t, { oasis })
  assert.equal(snapshot.oasis, true)
  assert.doesNotMatch(JSON.stringify(snapshot), /192\.168\.1\.73|02:00:00:00:00:19|630001/)
  assert.equal((await post(origin, '/oasis', { grant, action: 'play' }, 'https://outside.example')).status, 403)
  assert.deepEqual(calls, [])
  await page.setViewportSize({ width: 320, height: 720 })
  await page.locator('#expand-place').click()
  const place = page.locator('#place'), panel = page.getByRole('dialog', { name: 'Oasis Side Table' })
  const link = place.getByRole('link', { name: 'Open Oasis Control' })
  assert.equal(await link.getAttribute('href'), 'https://app.grounded.so/')
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
  assert.deepEqual(calls, [])
  await place.getByRole('button', { name: 'Oasis Side Table', exact: true }).click()
  await panel.getByText('Drawing · Penguin', { exact: true }).waitFor()
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  assert.ok(await panel.getByRole('link', { name: 'Open Oasis Control' }).isVisible())
  assert.deepEqual(calls, ['GETMAC', 'GETSTATUS'])
  assert.deepEqual(writes, [])

  await panel.getByLabel('Find a pattern').fill('#24')
  await panel.getByLabel('Matching patterns').selectOption('24')
  await click('Add to queue')
  const list = panel.getByLabel('Queued pattern')
  await list.locator('option').filter({ hasText: /^3\. Penguin$/ }).waitFor({ state: 'attached' })
  await list.selectOption('1')
  page.once('dialog', dialog => dialog.accept())
  await click('Remove selected')
  await list.locator('option').filter({ hasText: /^2\. Penguin$/ }).waitFor({ state: 'attached' })
  const bottom = panel.getByRole('group', { name: 'Bottom lighting' })
  await bottom.getByLabel('Brightness').fill('67')
  await bottom.getByRole('button', { name: 'Apply lighting' }).click()
  await panel.getByText(/Command sent/).waitFor()
  assert.equal(await bottom.getByLabel('Brightness').inputValue(), '67')
  assert.deepEqual(writes, [
    ['ADDJOBLIST', '24'], ['CMDSTOP', ''], ['WRIJOBLIST', '24,24'], ['WRILED2', '1;0;#ffffff;3;67'],
  ])
  await click('Close Oasis Side Table')
  assert.equal(await page.locator('#oasis-remote').textContent(), '')
  await place.locator('[data-place=cabin]').click()
  assert.ok(await place.getByRole('button', { name: 'Oasis Side Table', exact: true }).isHidden())
  assert.ok(await link.isHidden())
  await click('Close place')
  await click('Lock')
  assert.equal((await post(origin, '/oasis', { grant, action: 'status' })).status, 403)
  assert.doesNotMatch(await page.content(), /Pattern #630001|192\.168\.1\.73|02:00:00:00:00:19/)
})

test('Home Hub: Nest reads and sets the confirmed target and Google Home selects a local speaker', browserOptions, async t => {
  const project = 'aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb', device = 'house-fixture'
  const trait = 'sdm.devices.traits.'
  const nestCalls = [], castCalls = []
  let heat = 20, volume = 19
  const nest = nestSource(null, { readConfig: () => ({ project, device, control: true }),
    key: { read: async () => nestCredential({ project, client: '1234-example.apps.googleusercontent.com',
      secret: 'fixture-secret', refresh: 'fixture-refresh' }) },
    get: async (url, init) => {
      nestCalls.push(url)
      if (url.endsWith('/token')) return Response.json({ access_token: 'fixture-access', expires_in: 3500 })
      if (url.endsWith(':executeCommand')) {
        const { command, params } = JSON.parse(init.body)
        assert.equal(command, 'sdm.devices.commands.ThermostatTemperatureSetpoint.SetHeat')
        heat = params.heatCelsius
        return Response.json({})
      }
      return Response.json({ name: `enterprises/${project}/devices/${device}`, type: 'sdm.devices.types.THERMOSTAT', traits: {
        [trait + 'Connectivity']: { status: 'ONLINE' }, [trait + 'Settings']: { temperatureScale: 'FAHRENHEIT' },
        [trait + 'Temperature']: { ambientTemperatureCelsius: 20 }, [trait + 'Humidity']: { ambientHumidityPercent: 35 },
        [trait + 'ThermostatMode']: { mode: 'HEAT', availableModes: ['HEAT', 'OFF'] },
        [trait + 'ThermostatTemperatureSetpoint']: { heatCelsius: heat },
      } })
    },
  })
  const googleHome = googleHomeSource(null, { readConfig: () => [
    { id: 'speaker', label: 'Parlor speaker', host: '192.168.1.28', control: true, instance: 'Google-Home-Fixture',
      receiver: '11111111-aaaa-bbbb-cccc-222222222228' },
    { id: 'display', label: 'Entry display', host: '192.168.1.29', control: false, instance: 'Google-Nest-Hub-Fixture',
      receiver: '11111111-aaaa-bbbb-cccc-222222222229' },
  ], run: async ({ action, host, value }) => {
    castCalls.push([host, action])
    if (action === 'volume') volume = value
    return { volume, muted: false, adjustable: true }
  } })
  const { page, click, origin, grant, snapshot } = await homePage(t, { nest, googleHome })
  assert.doesNotMatch(JSON.stringify(snapshot), /house-fixture|192\.168\.1\.2[89]|fixture-secret|11111111-aaaa/)
  assert.deepEqual([nestCalls, castCalls], [[], []])
  await page.setViewportSize({ width: 320, height: 720 })
  await click('Nest thermostat')
  const climate = page.getByRole('dialog', { name: 'Nest thermostat' })
  await climate.getByText('68 °F', { exact: true }).waitFor()
  assert.ok(await climate.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await climate.getByLabel('Heating target (°F)').fill('70')
  await climate.getByRole('button', { name: 'Apply target temperature' }).click()
  await climate.getByText(/Command sent/).waitFor()
  assert.equal(heat, 21.11)
  await click('Close Nest thermostat')

  await click('Google Home')
  const sound = page.getByRole('dialog', { name: 'Google Home' })
  await sound.getByLabel('Volume (%)').fill('25')
  await click('Apply volume')
  await sound.getByText(/Command sent/).waitFor()
  await sound.getByLabel('Device').selectOption('display')
  await sound.getByText(/Read only/).waitFor()
  assert.ok(await sound.getByRole('button', { name: 'Apply volume' }).isDisabled())
  assert.deepEqual(castCalls, [['192.168.1.28', 'status'], ['192.168.1.28', 'volume'], ['192.168.1.29', 'status']])
  await click('Close Google Home')
  await click('Lock')
  for (const path of ['/nest', '/google-home']) assert.equal((await post(origin, path, { grant, action: 'status' })).status, 403)
  assert.doesNotMatch(await page.content(), /Parlor speaker|68 °F/)
})

test('Home: the Orb tooltip, moving birds and lake follow playback, visibility, reduced motion and lock',
  browserOptions, async t => {
    const { page, click } = await enrolledPage(t)
    const orb = page.locator('#palantir')
    const tip = orb.getByRole('tooltip', { includeHidden: true })
    await page.locator('.lake.painted').waitFor()
    assert.ok(await tip.isHidden())
    await orb.hover()
    await tip.waitFor()
    assert.match(await tip.textContent(), /Explore (?:Ctrl|⌘) K/)
    await page.keyboard.press('Escape')
    assert.ok(await tip.isHidden())
    await page.mouse.move(1, 1)
    await page.locator('#go-home').focus()
    await page.keyboard.press('Tab')
    await tip.waitFor()
    await page.keyboard.press('Enter')
    await page.getByRole('dialog', { name: 'Orb of the Secret Fire' }).waitFor()
    await page.waitForFunction(() => document.querySelector('#sunset img').naturalWidth === 720)
    const sunset = await page.locator('#sunset img').getAttribute('src')
    assert.ok(sunset.startsWith('blob:'))
    await page.keyboard.press('Escape')
    await page.locator('#palantir:focus').waitFor()

    // Inspect real canvas pixels above and below the fixed horizon. Keep
    // the header in view when operating the playback button in the footer.
    await page.evaluate(() => {
      const canvas = document.querySelector('.lake canvas')
      const glass = document.querySelector('#palantir img')
      const ctx = canvas.getContext('2d')
      const line = Math.ceil(canvas.height * .605)
      window.scene = () => {
        const sky = ctx.getImageData(0, 0, canvas.width, line).data
        let birds = 0
        for (let i = 3; i < sky.length; i += 4) birds += sky[i] * i
        const water = ctx.getImageData(0, line, canvas.width, canvas.height - line).data
        let waves = 0
        for (let i = 0; i < water.length; i += 16) waves += water[i] * i
        return { birds, waves, top: glass.getBoundingClientRect().top }
      }
    })
    const moving = async () => {
      const sample = await page.evaluate(() => window.scene())
      await page.waitForFunction(({ birds, waves }) => {
        const frame = window.scene()
        return frame.birds && frame.birds !== birds && frame.waves !== waves
      }, sample)
    }
    const still = async () => {
      const frames = await page.evaluate(async () => {
        const before = window.scene()
        for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
        return [before, window.scene()]
      })
      assert.deepEqual(...frames)
    }
    const toggle = () => page.locator('footer [data-motion]').evaluate(button => button.click())
    await moving()
    await toggle()
    await page.locator('header video:not(.playing)').waitFor()
    await still()
    await toggle()
    await moving()
    await visibility(page, true)
    await page.waitForFunction(() => document.querySelector('header video').paused)
    await still()
    await visibility(page, false)
    await moving()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForFunction(() => document.querySelector('.lake img').currentSrc.endsWith('/boreal-small.webp'))
    await page.waitForFunction(prior => {
      const image = document.querySelector('#sunset img')
      return image.src !== prior && image.naturalWidth === 720
    }, sunset)
    await moving()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => document.querySelector('header video').paused)
    await still()
    assert.ok(await orb.locator('.inset').evaluate(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      const opaque = pixels.filter((v, i) => i % 4 === 3 && v > 128).length
      return opaque > canvas.width * canvas.height * .05 && opaque < canvas.width * canvas.height * .3
    }))
    // Explicit Play under Reduce Motion moves only the film and its inset.
    await toggle()
    await page.locator('header video.playing').waitFor()
    await still()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await moving()
    await click('Lock')
    await page.locator('#gate video.playing').waitFor()
    await still()
    assert.equal(await page.locator('.lake').count(), 0)
  })

test('Home: the glass rides the lake, the sunset repeats and the wet rim stays local', browserOptions, async t => {
  const { page } = await enrolledPage(t)
  await page.locator('.lake.painted').waitFor()
  await page.locator('#palantir video.playing').waitFor()
  await page.locator('footer [data-motion]').evaluate(button => button.click())
  const frames = await page.evaluate(async () => {
    await document.fonts.ready
    const orb = document.querySelector('#palantir')
    const film = orb.querySelector('video')
    const lens = orb.querySelector('.inset')
    const rim = orb.querySelector('.wake')
    await rim.decode()
    const frames = []
    for (const time of [0, 1.5, 12, 28.5, film.duration - .001]) {
      await new Promise(resolve => {
        film.addEventListener('seeked', resolve, { once: true })
        film.currentTime = time
      })
      const { y, width } = orb.getBoundingClientRect()
      const glass = film.getBoundingClientRect().y
      // The original film's solar disc sits here in the opening frame.
      const sky = lens.getContext('2d').getImageData(.53 * lens.width, .43 * lens.height, 1, 1).data
      frames.push({ y, height: (glass - y) / width, sky: sky[3],
        inset: lens.getBoundingClientRect().y - glass, rim: rim.getBoundingClientRect().y - glass })
    }
    return frames
  })
  const [start] = frames
  assert.equal(start.sky, 255, 'the recursive view covers the film’s separate sun')
  for (const frame of frames) {
    assert.equal(frame.y, start.y, 'the click target stays put')
    assert.ok(Math.abs(frame.height - start.height) < .01)
    assert.ok(Math.abs(frame.inset) < .01 && Math.abs(frame.rim - start.rim) < .01)
  }
  assert.ok(frames.some(frame => frame.height > start.height + .003))
  assert.ok(frames.some(frame => frame.height < start.height - .003))
  assert.ok(Math.abs(frames.at(-1).height - start.height) < .0001)

  // Removing the wet edge cannot change open water beside the Orb, even
  // where the original artwork has large concentric rings.
  const { x, y, width } = await page.locator('#palantir').boundingBox()
  const clip = { x: x + 1.08 * width, y: y + .73 * width, width: .48 * width, height: .2 * width }
  const lake = await page.screenshot({ clip })
  await page.locator('#palantir .wake').evaluate(async image => {
    image.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="960" height="184"/>'
    await image.decode()
  })
  assert.ok(lake.equals(await page.screenshot({ clip })))
})

test('Home: the still lake, sunset marble and map all hide the original solar disc', browserOptions, async t => {
  const { page } = await enrolledPage(t, {}, async page => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // Mark the disc in the poster so even a faint copy in the water is
    // distinguishable from the amber light of the surrounding sky.
    await page.route('**/sanctum.webp', route => route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1120">
        <rect width="100%" height="100%" fill="#096"/>
        <ellipse cx="597" cy="520" rx="85" ry="70" fill="#f0f"/>
      </svg>`,
    }))
  })
  await page.locator('.lake.painted').waitFor()
  await page.waitForFunction(() => document.querySelector('#sunset img').naturalWidth === 720)
  const marked = await page.evaluate(() => {
    function hasDisc(selector) {
      const art = document.querySelector(selector)
      const ctx = document.createElement('canvas').getContext('2d')
      const width = ctx.canvas.width = art.naturalWidth || art.width
      const height = ctx.canvas.height = art.naturalHeight || art.height
      ctx.drawImage(art, 0, 0)
      const data = ctx.getImageData(0, 0, width, height).data
      for (let i = 0; i < data.length; i += 4) {
        if (Math.min(data[i], data[i + 2]) > data[i + 1] + 40 && data[i + 3] > 128) return true
      }
      return false
    }
    return ['#palantir img', '.lake canvas', '#palantir .inset', '#sunset img'].filter(hasDisc)
  })
  assert.deepEqual(marked, ['#palantir img'])
})

test('Home: Sections follows layout order, restores focus and reflows only the selected panels',
  browserOptions, async t => {
    const reading = readingSource(async () => sampleFeed(3))
    const bluesky = () => ({ posts: [], checked: Date.now() })
    const mailbox = () => ({ error: 'setup' })
    const { page, click } = await homePage(t, { calendar: () => ({ events: [] }), reading, bluesky, mailbox })
    await page.locator('#headline-list li').first().waitFor()
    await page.setViewportSize({ width: 1440, height: 800 })
    const dialog = page.locator('#section-index')
    const order = () => dialog.locator('#section-list button').allTextContents()
    const choose = name => dialog.getByRole('button', { name, exact: true }).click()
    await page.locator('#home-sections').click()
    assert.ok((await order()).indexOf('Calendar') < (await order()).indexOf('Project shelf'))
    await page.keyboard.press('Escape')
    await page.locator('#home-sections:focus').waitFor()
    await click('Show Gallery layout')
    await page.locator('#home-sections').click()
    assert.ok((await order()).indexOf('Calendar') > (await order()).indexOf('Project shelf'))
    await dialog.getByLabel('Show Bluesky on Home').uncheck()
    await dialog.getByLabel('Show Active areas & connections on Home').uncheck()
    await choose('Headlines')
    await page.locator('#headlines-panel:focus').waitFor()
    await page.locator('#scroll-sections').waitFor()
    assert.ok(await page.locator('#bluesky-panel').isHidden())
    assert.ok(await page.locator('#desk').isHidden())
    assert.ok(await page.locator('#headlines-panel').evaluate(node => {
      const inbox = document.querySelector('#inbox-panel').getBoundingClientRect()
      const bounds = node.getBoundingClientRect()
      return bounds.x >= inbox.right && bounds.top >= document.querySelector('#scroll-top').getBoundingClientRect().bottom
    }))
    await page.locator('#scroll-explore').click()
    await page.locator('#jump').fill('Bluesky · Home')
    await page.keyboard.press('Enter')
    await page.locator('#bluesky-panel:focus').waitFor()
    assert.ok(await page.locator('#desk').isHidden())
    await page.setViewportSize({ width: 320, height: 568 })
    await page.locator('#scroll-sections').click()
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth))
    await choose('Show all')
    assert.equal(await dialog.locator('input:not(:checked)').count(), 0)
    await choose('Close sections')
    assert.ok(await page.locator('#desk').isVisible())
    await page.locator('#scroll-top').click()
    await page.locator('#go-home:focus').waitFor()
    assert.equal(await page.evaluate(() => scrollY), 0)
    assert.ok(await page.locator('#home-rail').isHidden())
    assert.equal(await page.locator('#collection').getAttribute('data-layout'), 'gallery')
    await page.locator('#day-link').click()
    await page.locator('#planner-title:focus').waitFor()
    assert.equal(await page.locator('#trail span').textContent(), 'Looking ahead')
    await page.locator('#trail a').click()
    await page.locator('#daybook').waitFor()
    await page.locator('.library-tools input').fill('Nothing matches this phrase')
    assert.equal(await page.locator('#trail span').textContent(), 'Search results')
    await page.locator('#open-inbox').click()
    await page.locator('#inbox-panel:focus').waitFor()
    assert.equal(await page.locator('.library-tools input').inputValue(), '')
  })

test('Home: Daily reflows at 1340px and Gallery and Agenda reorder the same sources', browserOptions, async t => {
  const task = { id: 'personal:1234567', title: 'First priority', status: 'Pending' }
  const tasks = () => ({ status: 200, result: { items: [task], order: { ids: [task.id] }, unavailable: [], writable: [] } })
  const calendar = () => ({ events: [] })
  const { page, click } = await homePage(t, { tasks, calendar }, data => { data.settings.nas = 'https://fixture.local/' })
  await page.locator('#home-tasks').getByText(task.title).waitFor()
  const daily = ['hub', 'home-tasks', 'home-planning', 'photos-row', 'home-calendar', 'project-shelf']
  assert.deepEqual(await homeOrder(page), daily)
  const calendarLink = page.locator('#calendar-ahead')
  await calendarLink.focus()
  await page.setViewportSize({ width: 1340, height: 840 })
  await page.locator('#daybook #calendar-panel').waitFor()
  assert.ok(await calendarLink.evaluate(link => link === document.activeElement))
  assert.ok(await page.locator('#daybook').evaluate(row => {
    const [hub, tasks, calendar] = [...row.children].map(node => node.getBoundingClientRect())
    return hub.right <= tasks.left && tasks.right <= calendar.left && calendar.right <= innerWidth
  }))
  for (const [layout, order] of [
    ['Gallery', ['hub', 'photos-row', 'project-shelf', 'home-planning', 'home-tasks', 'home-calendar']],
    ['Agenda', ['home-tasks', 'home-calendar', 'home-planning', 'hub', 'photos-row', 'project-shelf']],
    ['Daily', ['hub', 'home-tasks', 'home-calendar', 'photos-row', 'project-shelf', 'home-planning']],
  ]) {
    await page.locator('#palantir').click()
    await click(layout)
    assert.deepEqual(await homeOrder(page), order, layout)
  }
  const lastPoster = page.locator('#project-shelf a.tile').last()
  await lastPoster.focus()
  await page.setViewportSize({ width: 1339, height: 840 })
  await page.locator('#home-library #calendar-panel').waitFor()
  assert.deepEqual(await homeOrder(page), daily)
  assert.ok(await lastPoster.evaluate(tile => {
    const shelf = tile.closest('#cards').getBoundingClientRect()
    const poster = tile.getBoundingClientRect()
    return tile === document.activeElement && poster.left >= shelf.left && poster.right <= shelf.right
  }))
  await click('Show Gallery layout')
  assert.equal(await page.locator('#collection').getAttribute('data-layout'), 'gallery')
  assert.ok(await page.locator('#sample-spot').isHidden())
  await page.locator('#photos-row [href="#photos=sample"]').click()
  await page.locator('#sample-title:focus').waitFor()
  assert.ok(await page.locator('#quick-layout').isHidden())
  await page.locator('.sample-home').click()
  await page.locator('#quick-layout [aria-pressed=true]').filter({ hasText: 'Gallery' }).waitFor()
})

test('Home: layout priorities come before services, optional panels can be hidden together and Finance stays accessible',
  browserOptions, async t => {
    const task = { id: 'personal:1234567', title: 'Morning priority', status: 'Pending' }
    const tasks = () => ({ status: 200, result: { items: [task], order: { ids: [task.id] }, unavailable: [], writable: [] } })
    const calendar = () => ({ events: [] })
    let reads = 0
    const finance = () => { reads++; return { setup: true, today: '2026-01-01' } }
    const { page, click } = await homePage(t, { tasks, calendar, finance, mailbox: () => ({ error: 'setup' }) })
    await page.locator('#home-tasks').getByText(task.title).waitFor()
    const sections = page.locator('#section-index')
    const order = () => page.locator('#collection [data-section]:visible').evaluateAll(nodes => nodes.map(n => n.id))
    const priorities = ['hub', 'home-tasks', 'home-calendar']
    const services = ['home-systems', 'home-finance']
    const gallery = ['sample-spot', 'project-shelf']
    for (const width of [1440, 1200, 761, 760, 540, 320]) {
      await page.setViewportSize({ width, height: 740 })
      for (const [name, expected] of [
        ['Daily', width >= 1340 ? [...priorities, ...services, ...gallery, 'home-planning']
          : ['hub', 'home-tasks', ...services, 'home-planning', 'sample-spot', 'home-calendar', 'project-shelf']],
        ['Gallery', [...(width > 760 ? ['hub', ...gallery] : [...gallery, 'hub']),
          ...services, 'home-planning', 'home-tasks', 'home-calendar']],
        ['Agenda', ['home-tasks', 'home-calendar', 'home-planning', 'home-finance', 'hub', 'sample-spot', 'home-systems', 'project-shelf']],
      ]) {
        await click(`Show ${name} layout`)
        assert.deepEqual((await order()).slice(0, expected.length), expected, `${name} at ${width}`)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
    }
    await page.setViewportSize({ width: 320, height: 568 })
    assert(await page.locator('#home-tasks li').first().evaluate(node => node.getBoundingClientRect().bottom < innerHeight))
    await page.locator('#home-sections').click()
    assert.deepEqual(await sections.locator('#section-list h3').allTextContents(), ['Jump to', 'Optional sections'])
    assert(await sections.getByText('Show all').isDisabled())
    await click('Hide optional')
    assert(await sections.getByText('Hide optional').isDisabled())
    assert(await sections.locator('#show-everything:focus').isVisible())
    assert.match(await sections.locator('#section-count').innerText(), /^0 of \d+ optional panels in this tab\./)
    assert.equal(await sections.locator('input:checked').count(), 0)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#collection [data-optional]:visible').count(), 0)
    assert(await page.locator('#home-feeds').isHidden())
    assert(await page.locator('#open-finance').isVisible())
    await click('Show Daily layout')
    await page.locator('#home-sections').click()
    await sections.getByRole('button', { name: 'Household finance' }).click()
    await page.locator('#home-finance:focus').waitFor()
    assert.deepEqual(await page.locator('[data-optional]:visible').evaluateAll(nodes => nodes.map(n => n.id)), ['home-finance'])
    await page.locator('#home-sections').click()
    await click('Show all')
    assert(await sections.locator('#hide-optional:focus').isVisible())
    assert.equal(await sections.locator('input:not(:checked)').count(), 0)
    await click('Close sections')
    assert(await page.locator('#desk').isVisible())
    assert.equal(reads, 0)
  })

test('Home: a late task panel joins Sections without moving focus and is reachable by name only',
  browserOptions, async t => {
    const loading = Promise.withResolvers()
    const { page, click } = await homePage(t, { tasks: () => loading.promise })
    const sections = page.locator('#section-index')
    const search = page.locator('.library-tools input')
    await page.locator('#home-sections').click()
    assert.equal(await sections.getByText('Highlighted tasks').count(), 0)
    await click('Hide optional')
    const checkbox = sections.getByLabel('Show Active areas & connections on Home')
    await checkbox.focus()
    const task = { id: 'personal:1234567', title: 'Private lavender errand', status: 'Pending' }
    loading.resolve({ status: 200, result: { items: [task], order: { ids: [task.id] }, unavailable: [], writable: [] } })
    await sections.getByText('Highlighted tasks').waitFor()
    assert(await checkbox.evaluate(node => node === document.activeElement && !node.checked))
    await page.keyboard.press('Escape')
    await search.fill(task.title)
    assert.equal(await page.locator('#tool-matches button').count(), 0)
    await search.fill('Highlighted tasks')
    assert.equal(await page.locator('#tool-matches button').first().textContent(), 'Highlighted tasks · Home')
    await search.press('Enter')
    await page.locator('#home-tasks:focus').waitFor()
    assert.equal(await search.inputValue(), '')
    assert(await page.locator('#desk').isHidden())
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Highlighted tasks')
    await page.locator('#jump').press('Enter')
    await page.locator('#home-tasks:focus').waitFor()
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('finance')
    assert.equal(await page.locator('#jump-list button:not([aria-label^="Guide:"])').count(), 0)
  })

test('Home: search and Orb share enabled tool names, prioritize titles, move focus and exclude private records',
  browserOptions, async t => {
    const reads = []
    const finance = month => { reads.push(month); return { setup: true, today: '2026-01-01' } }
    const { page, origin } = await homePage(t, { finance, calendar: () => ({ events: [] }) })
    const search = page.locator('.library-tools input'), results = page.locator('#tool-matches button')
    const jump = page.locator('#jump')
    await search.fill('Sure manual CSV')
    await page.locator('#guide-matches').getByRole('button', { name: 'Household finance with Sure', exact: true }).click()
    assert.match(await page.locator('#detail pre').textContent(), /Manual Imports\.noindex\/[\s\S]*Accounts\.csv[\s\S]*Transactions\.csv/)
    await page.keyboard.press('Escape')
    await search.fill('f')
    assert.equal(await results.count(), 0)
    await search.fill('finance')
    const tools = await results.allTextContents()
    assert.deepEqual(tools, ['Finance', 'Finance · Transactions', 'Finance · Accounts', 'Finance · Spending',
      'Finance · Check a statement', 'Finance · Spending limit', 'Finance · Retirement'])
    assert(await page.locator('#guide-matches h2').isVisible())
    assert.equal(await page.locator('#guide-matches button').first().textContent(), 'Household finance with Sure')
    assert.doesNotMatch(await page.locator('#results').innerText(), /No projects/)
    await search.press('Control+k')
    await jump.fill('finance')
    assert.deepEqual((await page.locator('#jump-list button').allTextContents()).slice(0, tools.length), tools)
    assert(await page.locator('#compass .map-door').isHidden())
    await jump.fill('files')
    assert.equal(await page.locator('#jump-list button').first().textContent(), 'Files')
    await jump.fill('daily')
    assert.equal(await page.locator('#jump-list button').first().textContent(), 'Daily layout')
    await jump.press('Escape')
    await search.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#tool-matches :focus').textContent(), tools[1])
    await page.keyboard.press('ArrowUp')
    assert.equal(await page.locator('#tool-matches :focus').textContent(), tools[0])
    await page.keyboard.press('Escape')
    await page.locator('.library-tools input:focus').waitFor()
    await search.fill('Indoor air')
    assert.equal(await results.count(), 0)
    await search.fill('Calendar')
    await results.getByText('Calendar · Home').click()
    await page.locator('#home-calendar:focus').waitFor()
    assert.equal(await search.inputValue(), '')
    await search.fill('optional panels')
    await results.first().click()
    await page.locator('#section-index').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#home-sections:focus').waitFor()
    await search.fill('retirement finance')
    assert.equal(await results.count(), 1)
    await search.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.locator('#finance-retirement[open]').waitFor()
    assert.equal(page.url(), origin + '/#finance=retirement')
    await page.locator('[data-plan=savings]').fill('987006.22')
    await page.keyboard.press('Control+k')
    await jump.fill('987006.22')
    assert.equal(await page.locator('#jump-list button').count(), 0)
    await jump.fill('calendar')
    await jump.press('Enter')
    await page.locator('#home-calendar:focus').waitFor()
    assert.equal(await page.locator('[data-plan=savings]').inputValue(), '')
    await search.fill('finance')
    await page.locator('[data-view=projects]').click()
    assert.equal(await results.count(), 0)
    assert.deepEqual(reads, [])
  })

test('Home: phone Orb keeps search and matches in reach and preserves the map, focus and guide labels',
  browserOptions, async t => {
    const { page } = await homePage(t, { finance: assert.fail })
    const dialog = page.locator('#compass'), search = page.locator('#jump'), orbit = page.locator('#orbit')
    const results = page.locator('#jump-list')
    await page.setViewportSize({ width: 320, height: 568 })
    await page.locator('#palantir').click()
    assert((await search.boundingBox()).y < (await orbit.boundingBox()).y)
    await search.fill('finance')
    assert(await orbit.isHidden())
    assert.equal(await dialog.locator('a:visible').count(), 0)
    assert(await results.getByRole('button', { name: 'Guide: Household finance with Sure' }).isVisible())
    assert(await results.evaluate(list => {
      const first = list.firstElementChild.getBoundingClientRect()
      const field = document.querySelector('#jump').getBoundingClientRect()
      return first.top >= field.bottom && first.bottom < innerHeight / 2 && list.scrollWidth <= list.clientWidth &&
        list.scrollHeight <= list.clientHeight
    }))
    await search.fill('no such destination')
    assert(await results.isHidden())
    assert(await dialog.getByText(/No destinations found/).isVisible())
    await search.fill('bijou')
    const match = orbit.getByRole('button', { name: 'Bijou' })
    assert(await match.isEnabled())
    assert((await results.boundingBox()).y < (await orbit.boundingBox()).y)
    await match.focus()
    await page.setViewportSize({ width: 1280, height: 860 })
    // Phone search also puts the focused map directly under .compass-body,
    // but after the results. Wait for the desktop media query to move it.
    await page.locator('.compass-body > #orbit:first-child :focus').waitFor()
    assert((await orbit.boundingBox()).x < (await search.boundingBox()).x)
    await search.clear()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.destinations > #orbit').waitFor()
    assert.equal(await orbit.locator('.marble:enabled').count(), 12)
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth))
    await search.press('Escape')
    await page.locator('#palantir:focus').waitFor()
  })

test('Home: Enter opens a named destination, broad searches stay put and long lists fold after the first matches',
  browserOptions, async t => {
    const { page, origin } = await homePage(t, { finance: assert.fail, calendar: () => ({ events: [] }),
      mailbox: () => ({ error: 'setup' }), bluesky: () => ({ posts: [], checked: Date.now() }) })
    const search = page.locator('.library-tools input')
    const tools = page.locator('#tool-matches')
    const guides = page.locator('#guide-matches')
    await page.setViewportSize({ width: 320, height: 640 })
    await search.fill('project')
    await search.press('Enter')
    assert.equal(page.url(), origin + '/')
    assert(await search.evaluate(el => el === document.activeElement))
    assert(await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      return box('#go-home').right <= box('#palantir').left && box('.session-actions').left >= box('#palantir').right &&
        box('#tool-matches button').bottom < 400
    }))
    assert.equal(await guides.locator('button:visible').count(), 5)
    await guides.locator('summary').click()
    assert(await guides.locator('button:visible').count() > 5)
    await search.fill('home')
    assert.equal(await tools.locator('button:visible').count(), 8)
    await search.press('ArrowDown')
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown')
    await tools.locator('summary:focus').waitFor()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    await tools.locator('details button:focus').waitFor()
    await page.keyboard.press('Escape')
    assert(await search.evaluate(el => el === document.activeElement))
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await search.press('Escape')
    assert.equal(await search.inputValue(), '')
    assert(await tools.isHidden())
    await search.fill('File Station CopyMove')
    await search.press('ArrowDown')
    await guides.locator('button:focus').waitFor()
    await page.keyboard.press('Escape')
    await search.fill('agenda')
    await search.press('Enter')
    await page.locator('#collection[data-layout=agenda] #home-calendar').waitFor()
    assert.equal(await search.inputValue(), '')
    await search.fill('Bijou')
    assert.equal(await tools.locator('button').first().textContent(), 'Bijou')
    await search.press('Enter')
    await page.locator('#project-title:focus').waitFor()
    assert.equal(page.url(), origin + '/#project=bijou')
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('project shelf')
    await page.locator('#jump').press('Enter')
    await page.locator('#project-shelf:focus').waitFor()
    for (const query of ['retirement', 'Finance · Retirement', 'Finance retirement', 'Statement', 'Finance statement',
      'Household finance', 'Google Calendar', 'Gather photos', 'Sample photos', 'Sections']) {
      await search.fill(query)
      assert.equal(await tools.locator('button').first().getAttribute('aria-keyshortcuts'), 'Enter', query)
    }
    await search.fill('No dashboard match 718Z')
    await page.locator('#scope').filter({ hasText: /No matching destinations, projects or guides/ }).waitFor()
    await search.fill('budget')
    await search.press('Enter')
    assert.equal(page.url(), origin + '/')
    assert.equal(await tools.locator('[aria-keyshortcuts]').count(), 0)
    await search.fill('retirement')
    await search.press('Enter')
    await page.locator('#finance-retirement[open]').waitFor()
    assert.equal(page.url(), origin + '/#finance=retirement')
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('files')
    await page.locator('#jump').press('Enter')
    await page.locator('.library-title h1:focus').waitFor()
    assert.equal(await page.locator('.library-title h1').textContent(), 'Files')
    await search.fill('finance')
    await search.press('Enter')
    assert.equal(page.url(), origin + '/#files')
  })

test('Home: header and Orb select the same layout and Gallery returns to posters', browserOptions, async t => {
  let reads = 0
  const calendar = () => { reads++; return { events: [] } }
  const { page, click, origin } = await homePage(t, { calendar })
  const active = async name => {
    await page.locator('#hub').waitFor()
    assert.equal(page.url(), origin + '/')
    assert.equal(await page.locator('#collection').getAttribute('data-layout'), name.toLowerCase())
    for (const group of ['#quick-layout', '.layout-picker']) {
      const selected = page.locator(`${group} button[aria-pressed=true]`)
      assert.equal((await selected.textContent()).trim(), name)
    }
  }
  const choose = async name => {
    await page.keyboard.press('Control+k')
    const jump = page.locator('#jump')
    await jump.fill(name.toLowerCase())
    assert.equal(await page.locator('#jump-list button').first().textContent(), `${name} layout`)
    await jump.press('Enter')
    await active(name)
  }
  await active('Daily')
  await click('Updates')
  await page.locator('#project-updates').waitFor()
  await click('Show Gallery layout')
  await active('Gallery')
  await page.locator('#project-shelf #cards').waitFor()
  assert.equal(await page.locator('#show-updates').getAttribute('aria-pressed'), 'false')
  await choose('Agenda')
  assert.equal((await homeOrder(page))[0], 'home-calendar')
  await page.setViewportSize({ width: 390, height: 844 })
  await active('Agenda')
  assert.equal(reads, 1)
  await page.locator('#open-sample').click()
  await page.locator('#sample-title').waitFor()
  await choose('Gallery')
  assert.ok(await page.locator('#photo-sample').isHidden())
  await page.locator('[data-view=projects]').click()
  const brief = page.locator('#project-briefs button').filter({ hasText: 'Designing Home' })
  assert.match(await brief.innerText(), /Home starts in Daily[\s\S]+Approved/)
  await choose('Daily')
})

test('Home: Daily starts each signed-in tab, including remembered visits and fresh unlocks', browserOptions, async t => {
  const { page, click, origin } = await homePage(t)
  await click('Show Gallery layout')
  await click('Lock')
  await page.setViewportSize({ width: 1024, height: 500 })
  await page.locator('#remember').check()
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  assert.ok(await page.evaluate(() => scrollY > 0))
  await click('Unlock with passkey')
  const selected = (tab, name) => tab.locator('#quick-layout [aria-pressed=true]').filter({ hasText: name }).waitFor()
  await selected(page, 'Daily')
  assert.equal(await page.evaluate(() => scrollY), 0)
  await click('Show Agenda layout')
  const second = await page.context().newPage()
  await second.goto(origin)
  await selected(second, 'Daily')
  await selected(page, 'Agenda')
  await second.close()
  await page.reload()
  await selected(page, 'Daily')
  assert.match(await page.locator('#sign-in-policy').textContent(), /until you lock/)
})

test('Home: phone layouts keep plans and posters usable without providers or artwork', browserOptions, async t => {
  const { page, click } = await homePage(t)
  await page.setViewportSize({ width: 320, height: 700 })
  for (const [layout, order] of [
    ['Gallery', ['sample-spot', 'project-shelf', 'hub', 'home-planning']],
    ['Agenda', ['home-planning', 'hub', 'sample-spot', 'project-shelf']],
    ['Daily', ['hub', 'home-planning', 'sample-spot', 'project-shelf']],
  ]) {
    await page.locator('#palantir').click()
    assert.ok(await page.locator('#compass').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth))
    await click(layout)
    assert.deepEqual(await homeOrder(page), order, layout)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.locator('#palantir').click()
  await page.locator('#orbit').getByRole('button', { name: 'Home Hub' }).click()
  await page.locator('#place-briefs button').first().waitFor()
  assert.match(await page.locator('#study-kind').textContent(), /Model pending/)
  assert.equal(await page.locator('#place :is(.projection, .place-view, .level-picker, #xray):visible').count(), 0)
})

test('Home: phone Gallery leads with photos and posters; its controls and Sections follow a resize', browserOptions, async t => {
  const { page, click } = await homePage(t)
  const viewport = width => page.setViewportSize({ width, height: 740 })
  await viewport(390)
  await click('Show Gallery layout')
  const picture = page.locator('#sample-spot')
  assert(await picture.evaluate(el => el.getBoundingClientRect().top < innerHeight))
  const shelf = page.locator('#project-shelf')
  for (const width of [320, 375, 390, 540, 760]) {
    await viewport(width)
    for (const row of ['.shelf-maps', '.shelf-actions']) {
      assert(await shelf.locator(row).evaluate(el => {
        const children = [...el.children].map(node => node.getBoundingClientRect())
        return el.scrollWidth <= el.clientWidth && children.every(rect =>
          rect.left >= 0 && rect.right <= innerWidth && Math.abs(rect.y - children[0].y) < 5)
      }), `${row} at ${width}`)
    }
  }
  const poster = shelf.locator('a.tile').last()
  await poster.focus()
  await viewport(761)
  await page.locator('#collection > #project-shelf').waitFor()
  assert(await poster.evaluate(el => el === document.activeElement))
  assert.deepEqual((await homeOrder(page)).slice(0, 3), ['hub', 'sample-spot', 'project-shelf'])
  await page.locator('#home-sections').click()
  const main = page.locator('#section-list > div:first-child button')
  assert.equal(await main.first().textContent(), 'Home Hub')
  await main.filter({ hasText: 'Project shelf' }).focus()
  await viewport(390)
  await page.locator('#daybook > #project-shelf').waitFor()
  assert.deepEqual((await main.allTextContents()).slice(0, 3), ['Sample photos', 'Project shelf', 'Home Hub'])
  assert.equal(await page.locator('#section-list button:focus').textContent(), 'Project shelf')
  await page.keyboard.press('Enter')
  await page.locator('#project-shelf:focus').waitFor()
  await click('Updates')
  await viewport(1440)
  await page.locator('#collection > #project-shelf #project-updates').waitFor()
  await click('Show Daily layout')
  await page.locator('#home-library #project-shelf #project-updates').waitFor()
})

test('Home: Orb mirrors all twelve destinations, restores focus and returns home from a project', browserOptions, async t => {
  const { page, click, origin } = await homePage(t)
  const search = page.getByRole('searchbox', { name: /Search projects/ })
  await search.press('Control+k')
  await page.locator('#jump:focus').waitFor()
  const names = ['Home Hub', ...await page.locator('#cards a.tile strong').allTextContents()]
  assert.equal(new Set(names).size, 12)
  assert.deepEqual(await page.locator('#orbit .marble').evaluateAll(nodes => nodes.map(node => node.ariaLabel)), names)
  assert.deepEqual(await page.locator('#jump-list button:visible').allTextContents(), names)
  await page.keyboard.press('Escape')
  await search.and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Meta+k')
  await page.keyboard.type('bijou')
  await page.keyboard.press('Enter')
  await page.locator('#project-title').waitFor()
  assert.equal(page.url(), origin + '/#project=bijou')
  await page.getByRole('button', { name: 'Explore with the Orb of the Secret Fire' }).click()
  await page.getByRole('dialog', { name: 'Orb of the Secret Fire' }).waitFor()
  await click('Return home')
  await page.locator('#hub').waitFor()
  assert.equal(page.url(), origin + '/')
})

test('Home: Orb opens Media assets and searchable briefs without creating project routes', browserOptions, async t => {
  const { page, origin, click } = await homePage(t)
  await page.setViewportSize({ width: 320, height: 720 })
  async function jump(query) {
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill(query)
    await page.locator('#jump').press('Enter')
  }
  await jump('media assets')
  await page.waitForURL(origin + '/#assets')
  await page.getByRole('heading', { name: 'Media assets' }).waitFor()
  assert.ok(await page.getByRole('searchbox', { name: 'Search media assets' }).isVisible())
  await jump('USB drives')
  await page.locator('#detail pre').getByText(/USB-001/).waitFor()
  assert.match(await page.locator('#detail pre').textContent(), /^# Cataloging drives/)
  const metadata = page.locator('#detail details div')
  assert.ok(await metadata.isHidden())
  await page.getByText('Sources and metadata', { exact: true }).click()
  assert.match(await metadata.innerText(), /type: Playbook/)
  assert.equal(page.url(), origin + '/#assets')
  await page.keyboard.press('Escape')
  await page.locator('[data-view=projects]').click()
  const search = page.getByRole('searchbox', { name: /Search projects/ })
  const matches = page.locator('#project-briefs button:visible')
  for (const [query, file, status = 'Future'] of [
    ['Obsidian Logseq', 'knowledge-sources'], ['mailbox.org credentials', 'mailbox', 'Optional'],
    ['graph zoom', 'library-design', 'Guide'], ['source boundaries', 'data-sources', 'Guide'],
    ['Graphiti Gephi', 'graph-research', 'Research'], ['Sure budget', 'finance', 'Manual setup'],
    ['Sure manual CSV', 'finance', 'Manual setup'],
    ['Airspace Colibri', 'atproto-spaces', 'Research'],
    ['logic pro', 'logic-pro'], ['network TV', 'home-assistant', 'Optional'],
    ['Aura frame', 'home-assistant', 'Optional'], ['Oasis side table', 'home-assistant', 'Optional'],
    ['HDHomeRun', 'home-assistant', 'Optional'], ['Cast speakers', 'home-assistant', 'Optional'],
    ['Green ESPHome', 'home-assistant', 'Optional'],
  ]) {
    await search.fill(query)
    assert.equal(await matches.count(), 1, query)
    assert.ok((await matches.textContent()).includes(status))
    assert.equal(await page.locator('#cards a, #results li').count(), 0)
    await matches.click()
    assert.equal(await page.locator('#detail code').textContent(), `workspace/${file}.md`)
    assert.equal(page.url(), origin + '/#projects')
    await page.keyboard.press('Escape')
  }
  await search.clear()
  assert.equal(await page.locator('#cards a.tile').count(), 11)
  assert.ok(await page.locator('#cards').evaluate(cards =>
    cards.getBoundingClientRect().bottom <= document.querySelector('#project-briefs').getBoundingClientRect().top))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await jump('overview')
  await page.locator('#plan-briefs').getByText('Logic Pro projects and recordings').waitFor()
  assert.equal(await page.locator('#plan-briefs button').count(), await page.locator('#project-briefs button').count())
  await click('Lock')
  assert.doesNotMatch(await page.content(), /USB-001|Obsidian|mailbox\.org|Logic Pro|Exploring projects and files|Data sources and access/)
})

test('Home: the global photos plan and its guides open without a connected library', browserOptions, async t => {
  const { page, origin, click } = await homePage(t)
  assert.ok(await page.locator('#photos-row').isHidden())
  await page.locator('[data-view=projects]').click()
  const first = page.locator('#project-briefs button').first()
  assert.match(await first.innerText(), /Global photos plan[\s\S]*Active/)
  assert.match(await first.innerText(), /Synology NAS.*Gather photos.*Mac Studio.*Canon CR2s.*File Station over Tailscale.*LightCraft.*Immich trial is paused/)
  await first.click()
  assert.match(await page.locator('#detail pre').innerText(), /## Organize once/)
  assert.match(await page.locator('#detail pre').innerText(), /### SFTP over Tailscale/)
  assert.match(await page.locator('#detail pre').innerText(), /Targeted tiles \| 15 \| 120,341 .*151,892/)
  assert.match(await page.locator('#detail pre').innerText(), /Reopening alone missed edits/)
  assert.match(await page.locator('#detail pre').innerText(), /stopped before the password change/)
  assert.match(await page.locator('#detail pre').innerText(), /First 80 KiB per thumbnail \| 5 \| 409,600/)
  await page.keyboard.press('Escape')
  for (const [search, file, section] of [
    ['HEIC RAW', 'global-photos', 'Photos and video playback'],
    ['SFTP Tailscale', 'global-photos', 'SFTP over Tailscale'],
    ['SMB Canon', 'global-photos', 'Encrypted SMB for Canon previews'],
    ['Canon CR2 Synology', 'global-photos', 'Canon CR2 on Synology'],
    ['DSM recovery', 'global-photos', 'DSM recovery after sign-out'],
    ['LightCraft Canon', 'global-photos', 'Canon RAW editor trial'],
    ['Immich Mac Studio', 'immich/README', 'Storage and processing'],
    ['Photo inventory', 'photo-inventory', 'Portable records'],
    ['Lightroom bulk export', 'lightroom', 'Bulk export'],
    ['graph zoom', 'library-design', 'Movement and framing'],
    ['source boundaries', 'data-sources', 'Existing readers and limits'],
    ['Graphiti Gephi', 'graph-research', 'Gephi: keep the map recognizable'],
    ['Sure budget', 'finance', 'What Sure offers'], ['Airspace Colibri', 'atproto-spaces', 'Airspace and Colibri'],
  ]) {
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill(search)
    assert.ok(await page.locator('#jump-list button').count(), `No guide found for ${search}`)
    await page.locator('#jump').press('Enter')
    assert.equal(await page.locator('#detail code').innerText(), `workspace/${file}.md`, search)
    assert.ok((await page.locator('#detail pre').innerText()).includes(`## ${section}`))
    await page.keyboard.press('Escape')
    assert.equal(page.url(), origin + '/#projects')
  }
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Global photos plan|photo-inventory\.md|Portable records|Immich on the Mac Studio|studiopilotread/)
})

test('Finance: Home links stay private, retirement works without a ledger read and setup advances on refresh', browserOptions, async t => {
  let setup = true
  const reads = []
  const finance = (month, signal, span, remote) => {
    reads.push([month, span, remote])
    const today = '2026-01-08'
    if (setup) return { today, setup: true, localEditor: true }
    return {
      today, localEditor: true, checked: Date.now(), start: '2026-01-01', end: today,
      assets: 73025, liabilities: 0, netWorth: 73025, income: 0, spending: 350,
      accounts: [{ name: 'Private bank', type: 'depository', balance: 73025, liability: false }],
      transactions: [{ name: 'Private fare', date: today, account: 0, amount: -350, group: 'spending', category: 'Travel' }],
    }
  }
  const { page, origin, click } = await homePage(t, { finance })
  const home = page.locator('#home-finance')
  const panel = page.locator('#finance-retirement')
  const saved = panel.locator('[data-plan=savings]')
  const editor = page.locator('#finance-editor')
  const assertPrivate = async () => {
    await home.waitFor()
    assert.doesNotMatch(await home.innerText(), /\$|\d|Private bank|Private fare/)
    assert.equal(await saved.inputValue(), '')
    assert.equal(await editor.getAttribute('href'), null)
    assert.doesNotMatch(await page.content(), /730\.25|Private bank|Private fare|195003\.10/)
  }
  await assertPrivate()
  for (const width of [1440, 1024, 768, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(await home.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && document.body.scrollWidth <= innerWidth), `Home at ${width}`)
  }
  await home.getByRole('link', { name: 'Retirement' }).click()
  await saved.fill('195003.10')
  assert.equal(page.url(), origin + '/#finance=retirement')
  assert(await page.locator('#finance-body').isHidden())
  assert(await editor.isHidden())
  assert.deepEqual(reads, [])
  await page.locator('#finance-summary').click()
  await page.locator('#finance-setup').waitFor()
  assert.match(await page.locator('#finance-setup').innerText(), /recovery key[\s\S]*bank sync off[\s\S]*Sure manual CSV[\s\S]*verified backup[\s\S]*manage\.mjs select/)
  assert(await saved.isVisible())
  assert.equal(await saved.inputValue(), '195003.10')
  assert.equal(await editor.getAttribute('href'), 'http://127.0.0.1:3077/')
  assert.equal(await editor.getAttribute('rel'), 'noopener noreferrer')
  assert.deepEqual(reads, [[0, 1, false]])
  assert(await page.locator('#finance-worth').isHidden())
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await panel.locator(':scope > summary').click()
  await page.waitForFunction(() => !document.querySelector('[data-plan=savings]').value)
  await panel.locator(':scope > summary').click()
  await saved.fill('195003.10')
  setup = false
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-body').waitFor()
  assert(await page.locator('#finance-setup').isHidden())
  assert.equal(await saved.inputValue(), '')
  assert.match(await page.locator('#finance-worth').innerText(), /\$730\.25/)
  assert.match(await page.locator('#finance-cash').innerText(), /\$3\.50/)
  await page.locator('#go-home').click()
  await assertPrivate()
  await home.getByRole('link', { name: 'Transactions' }).click()
  await page.locator('#finance-transactions:focus').waitFor()
  assert.equal(page.url(), origin + '/#finance=transactions')
  assert.match(await page.locator('#finance-rows').innerText(), /Private fare/)
  await page.locator('#finance-top').click()
  await page.locator('#finance-title:focus').waitFor()
  await page.locator('#go-home').click()
  await assertPrivate()
  await home.getByRole('link', { name: 'Open household finance summary' }).click()
  await page.locator('#finance-body').waitFor()
  assert.equal(page.url(), origin + '/#finance')
  assert.equal(reads.length, 4)
  await page.locator('#go-home').click()
  await assertPrivate()
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('retirement')
  await page.locator('#jump').press('Enter')
  await saved.fill('195003.10')
  assert.equal(reads.length, 4)
  const handle = await saved.elementHandle()
  await click('Lock')
  assert(await handle.evaluate(el => !el.isConnected && !el.value))
})

test('Finance: a standalone plan survives a cancelled, unavailable or successful first household read',
  browserOptions, async t => {
    const began = Promise.withResolvers(), cancelled = Promise.withResolvers()
    let reads = 0
    const finance = (_, signal) => {
      reads++
      if (reads === 1) return new Promise(resolve => {
        signal.addEventListener('abort', () => { cancelled.resolve(); resolve(null) }, { once: true })
        began.resolve()
      })
      if (reads === 2) throw new FinanceRateLimit()
      if (reads === 3 || reads === 4) throw new Error('Offline')
      return { checked: Date.now(), today: '2025-12-31', start: '2025-12-01', end: '2025-12-31',
        assets: 12500, liabilities: 0, netWorth: 12500, income: 0, spending: 0,
        accounts: [{ name: 'Private account', type: 'depository', balance: 12500, liability: false }], transactions: [] }
    }
    const { page, origin, click } = await homePage(t, { finance })
    const sent = []
    page.on('request', request => sent.push([request.url(), request.postData()]))
    const savings = page.locator('[data-plan=savings]'), status = page.locator('#finance-plan-status')
    await page.locator('#home-finance a[href="#finance=retirement"]').click()
    const values = { savings: '15783.42', saved: '50', spending: '100', income: '50', benefitsAfter: '1',
      first: '0', second: '1', horizon: '3', annualReturn: '2.5', inflation: '2.5' }
    for (const [name, value] of Object.entries(values)) await page.locator(`[data-plan=${name}]`).fill(value)
    await click('Compare dates')
    const result = await status.innerText()
    assert.match(result, /3 annual periods/)
    assert.equal(reads, 0)
    await page.locator('#finance-summary').click()
    await began.promise
    await page.goBack()
    await cancelled.promise
    await savings.waitFor()
    assert.equal(await savings.inputValue(), values.savings)
    for (const message of [/request limit/, /Couldn’t verify/]) {
      await page.goForward()
      await page.locator('#finance-status').filter({ hasText: message }).waitFor()
      assert(await savings.isVisible())
      assert.equal(await status.innerText(), result)
      await page.goBack()
      await page.waitForURL(origin + '/#finance=retirement')
      await page.locator('#finance-retirement > summary:focus').waitFor()
      assert(await page.locator('#finance-summary').isVisible())
      assert(await page.locator('#finance-refresh').isHidden())
      assert.equal(await page.locator('#finance-status').textContent(), '')
    }
    await page.goForward()
    await page.locator('#finance-status').filter({ hasText: /Couldn’t verify/ }).waitFor()
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('finance accounts')
    await page.locator('#jump').press('Enter')
    await page.locator('#finance-body').waitFor()
    await page.locator('#finance-accounts-title:focus').waitFor()
    await page.locator('#finance-nav [data-target=retirement]').click()
    assert.equal(await savings.inputValue(), values.savings)
    assert.equal(await status.innerText(), result)
    await click('Compare dates')
    assert.equal(await status.innerText(), result)
    assert.equal(reads, 5)
    assert.doesNotMatch(JSON.stringify(sent), /15783\.42|benefitsAfter/)
    await page.locator('#go-home').click()
    assert.equal(await savings.inputValue(), '')
    assert.equal(await status.textContent(), '')
  })

test('Finance: on-demand household view, local filters, months, failures and clear on leave or lock', browserOptions, async t => {
  const reads = []
  let failed = false
  const finance = month => {
    reads.push(month)
    if (failed) throw new Error('Private upstream error')
    return {
      checked: Date.now(), today: '2026-01-09', start: month ? '2025-12-01' : '2026-01-01', end: month ? '2025-12-31' : '2026-01-09',
      assets: 134566, liabilities: 2000, netWorth: 132566, income: 0, spending: month ? 0 : 2000,
      accounts: [
        { name: 'Secret checking', type: 'depository', balance: 134566, liability: false, through: '2026-01-03' },
        { name: 'Household card', type: 'credit_card', balance: 2000, liability: true, through: null },
      ],
      worthHistory: month ? { problem: 'history', missing: [1] } : {
        opening: 135316, closing: 132566, change: -2750, values: [
          { initial: 135816, last: 134566, asOf: '2026-01-05', effect: -1250 },
          { initial: 500, last: 2000, asOf: '2026-01-08', effect: -1500 },
        ],
      },
      upcoming: month ? undefined : { start: '2026-01-10', end: '2026-02-08', entries: [
        { date: '2026-01-12', account: 0, name: 'Phone bill', amount: -7999 },
        { date: '2026-02-01', account: 0, name: '<i>Expected pay</i>', amount: 400000 },
      ] },
      transactions: month ? [] : [
        { date: '2026-01-08', account: 1, name: '<b>Produce</b>', category: 'Food', group: 'spending', amount: -1500 },
        { date: '2026-01-05', account: 0, name: 'Unknown vendor', category: '', group: 'spending', amount: -500 },
        { date: '2026-01-04', account: 0, name: 'Transfer out', category: '', group: 'card', amount: -750 },
      ],
    }
  }
  const { page, click, origin, grant } = await homePage(t, { finance })
  await page.locator('#open-finance').waitFor()
  for (const invalid of [{}, { month: 12 }, { month: -1 }, { month: '0' }, { month: 0, id: 'account' },
    { month: 0, span: 0 }, { month: 0, span: '2' }, { month: 0, span: null }, { month: 11, span: 2 },
    { month: 0, upcoming: true }, { month: 0, netWorthHistory: true }, { month: 0, span: 3 },
    { month: 1, span: 2, lines: 'private' }]) {
    assert.equal((await post(origin, '/finance', { grant, ...invalid })).status, 400)
  }
  assert.equal((await post(origin, '/finance', { grant, month: 0 }, 'https://example.org')).status, 403)
  assert.deepEqual(reads, [])
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('net worth')
  const loaded = page.waitForResponse(res => res.url() === origin + '/finance')
  await page.locator('#jump').press('Enter')
  assert.equal((await loaded).headers()['cache-control'], 'no-store')
  const rows = page.locator('#finance-rows')
  await rows.getByText('<b>Produce</b>').waitFor()
  assert.equal(page.url(), origin + '/#finance')
  assert.match(await page.locator('#finance-worth').innerText(), /\$1,325\.66/)
  assert.match(await page.locator('#finance-accounts').innerText(), /Coverage unknown/)
  assert(await page.locator('#finance-statement').isHidden())
  assert.equal(await rows.locator('b').count(), 0)
  const worth = page.locator('#finance-worth-change')
  await worth.locator('summary').click()
  assert.match(await worth.innerText(), /Net worth change · Jan 1–9 · -\$27\.50[\s\S]*\$1,353\.16 opening → \$1,325\.66 closing/)
  assert.match(await worth.innerText(), /Household card[\s\S]*\$5\.00 → \$20\.00[\s\S]*Last balance: Jan 8, 2026[\s\S]*-\$15\.00/)
  const upcoming = page.locator('#finance-upcoming')
  await upcoming.locator('summary').click()
  assert.match(await upcoming.innerText(), /Next 30 days · 2 entries[\s\S]*Phone bill[\s\S]*-\$79\.99[\s\S]*<i>Expected pay<\/i>[\s\S]*\+\$4,000\.00/)
  assert.equal(await upcoming.locator('i').count(), 0)
  assert.doesNotMatch(await rows.innerText(), /Phone bill|Expected pay/)
  assert.deepEqual(await page.locator('#finance-cash dd').allTextContents(), ['$0.00', '$20.00', '-$20.00'])
  await page.locator('#finance-kind').selectOption('review')
  assert.equal(await rows.locator('li').count(), 1)
  assert.match(await rows.innerText(), /Unknown vendor/)
  await page.locator('#finance-kind').selectOption('')
  await page.locator('#finance-account').selectOption('0')
  assert.equal(await rows.locator('li').count(), 2)
  await page.locator('#finance-search').fill('vendor')
  assert.equal(await rows.locator('li').count(), 1)
  assert.deepEqual(reads, [0])
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])), /Secret checking|vendor/)
  await page.setViewportSize({ width: 320, height: 700 })
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.locator('#finance-month').selectOption('1')
  await page.getByText('No transactions recorded this month.').waitFor()
  assert.match(await page.locator('#finance-worth').innerText(), /Current net worth[\s\S]*\$1,325\.66/)
  assert(!await worth.evaluate(el => el.open))
  await worth.locator('summary').click()
  assert.match(await worth.innerText(), /Unavailable[\s\S]*Check balances and activity in Sure for: Household card/)
  assert.doesNotMatch(await worth.innerText(), /\$/)
  assert(await upcoming.isHidden())
  assert.equal(await page.locator('#finance-upcoming-rows').textContent(), '')
  assert.deepEqual(reads, [0, 1])
  assert.equal(await rows.locator('li').count(), 0)
  await page.locator('#go-home').click()
  assert.equal((await worth.textContent()).trim(), '')
  assert.doesNotMatch(await page.content(), /Secret checking|Unknown vendor/)
  await page.locator('#open-finance').click()
  await rows.getByText('Unknown vendor').waitFor()
  failed = true
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-status').getByText(/Couldn’t verify/).waitFor()
  assert.doesNotMatch(await page.content(), /Secret checking|Unknown vendor|Private upstream error|Expected pay|Phone bill/)
  failed = false
  await page.locator('#finance-refresh').click()
  await rows.getByText('Unknown vendor').waitFor()
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Secret checking|Unknown vendor|Phone bill|Expected pay/)
  assert.equal((await post(origin, '/finance', { grant, month: 0 })).status, 403)
})

test('Finance: day, category and review filters; statements stay local and clear with the view', browserOptions, async t => {
  const reads = [], sent = []
  const previous = '2025-12-31', first = '2026-01-01', today = '2026-01-02'
  const finance = (month, _, span) => {
    reads.push([month, span])
    const both = span === 2
    return {
      checked: Date.now(), today, start: both ? '2025-12-01' : first, end: today,
      assets: 389350, liabilities: 1400, netWorth: 387950, income: both ? 10100 : 100, spending: 2150, refunds: 500,
      accounts: [
        { name: 'Test account', type: 'depository', balance: 89350, liability: false, through: first,
          owner: 'Sample owner', source: 'CSV', uncertain: [], history: [
            ...both ? [{ date: previous, opening: 80000, closing: 90000 }] : [],
            { date: first, opening: 90000, closing: 89350 }, { date: today, opening: 89350, closing: 89350 },
          ] },
        { name: 'Test account', type: 'credit_card', balance: 1400, liability: true, through: today,
          uncertain: [], history: [{ date: today, opening: 0, closing: 1400 }] },
        { name: 'Sample car', type: 'vehicle', balance: 300000, liability: false, through: null },
      ],
      transactions: [
        { date: today, account: 0, name: 'Fare authorization', group: 'spending', amount: -900, category: 'Travel', outside: true },
        { date: today, account: 1, name: 'Meal', group: 'spending', amount: -2000, category: 'Travel meals' },
        { date: today, account: 1, name: 'Meal return', group: 'refund', amount: 500, category: 'Travel meals' },
        { date: today, account: 1, name: 'Card credit', group: 'income', amount: 100, category: 'Other', credit: true, suggested: true },
        ...[1, 2].map(() => ({ date: first, account: 0, name: 'Bus fare', category: 'Travel', group: 'spending', amount: -325, repeat: true })),
        ...both ? [{ date: previous, account: 0, name: 'Travel grant', group: 'income', amount: 10000, category: 'Other' }] : [],
      ],
    }
  }
  const { page, origin, click } = await homePage(t, { finance })
  page.on('request', request => sent.push([request.url(), request.postData()]))
  const field = name => page.locator(`#finance-${name}`)
  const rows = field('rows').locator('li')
  const summary = field('statement').locator('summary')
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie, history.state]))
  const blank = async () => {
    for (const name of ['opening', 'closing', 'lines']) assert.equal(await field(name).inputValue(), '')
    assert.equal(await field('result').textContent(), '')
  }
  const enter = async (both = false) => {
    await summary.click()
    if (both) await field('start').fill(previous)
    await field('opening').fill(both ? '800.00' : '900.00')
    await field('closing').fill('893.50')
    await field('lines').fill(`${both ? `${previous},100.00\n` : ''}${first},-3.25\n${first},-3.25`)
    await click('Compare')
    assert.match(await field('result').innerText(), /Balances and entries agree/)
  }
  await page.locator('#open-finance').click()
  await field('body').waitFor()
  assert.equal(page.url(), origin + '/#finance')
  assert.match(await field('accounts').innerText(), /Sample owner · CSV/)
  assert.match(await field('coverage').innerText(), /1 of 3 checked through Jan 2 · 1 earlier · 1 unknown/)
  assert(await field('worth-change').isHidden())
  assert.match(await field('flows').innerText(), /\$26\.50.*\$5\.00 in refunds/)
  assert.match(await field('change-title').innerText(), /Bank accounts -\$6\.50/)
  await field('change-title').click()
  assert.match(await field('change-list').innerText(), /\$900\.00 opening → \$893\.50 closing/)
  assert.match(await field('change-list').innerText(), /Card debt[\s\S]*no opening balance/)
  await click('Bank accounts: Net spending, -$6.50')
  assert.equal(page.url(), origin + '/#finance=transactions')
  assert.equal(await field('account').inputValue(), 'banks')
  assert.equal(await field('kind').inputValue(), 'spending')
  assert.equal(await rows.count(), 2)
  assert.match(await field('count').innerText(), /Spending \$6\.50/)
  assert.doesNotMatch(await field('rows').innerText(), /Meal|authorization|credit/)
  await click('Clear filters')
  assert.deepEqual(await field('ledger').locator('option').allTextContents(), ['#1 · Test account', '#2 · Test account'])
  assert.match(await field('rows').innerText(), /#2 · Test account/)
  assert(await field('comparison').isHidden())
  assert.equal(await field('recent').locator('button').count(), 3)
  assert.match(await field('recent').innerText(), /Today · Jan 2[\s\S]*\$15\.00 spending · \$1\.00 income/)
  const before = await storage()
  await field('recent').getByRole('button', { name: /4 flagged entries/ }).click()
  assert.equal(await field('kind').inputValue(), 'review')
  assert.equal(await rows.count(), 4)
  assert.equal(await field('shortcuts').locator('[aria-pressed=true]').textContent(), 'Needs review (4)')
  await click('Today · Jan 2')
  assert.equal(await rows.count(), 4)
  assert.match(await field('count').innerText(), /Income \$1\.00 · Spending \$15\.00 · 1 outside balance/)
  await click('Needs review (4)')
  assert.equal(await rows.count(), 4)
  assert.match(await field('rows').innerText(), /Possible transfer · Check credit/)
  await click('Possible repeats (2)')
  assert.equal(await rows.count(), 2)
  await field('day').selectOption(today)
  assert.equal(await rows.count(), 0)
  await click('Check posting (1)')
  assert.equal(await rows.count(), 1)
  assert.match(await field('rows').innerText(), /Outside balance/)
  assert.doesNotMatch(await field('count').innerText(), /Spending/)
  await click('View transactions for #1 · Test account')
  await click('Needs review (3)')
  assert.equal(await rows.count(), 3)
  assert.equal(await field('account').inputValue(), '0')
  await field('search').fill('bus')
  await click('Possible repeats (2)')
  assert.equal(await field('search').inputValue(), 'bus')
  assert.equal(await field('account').inputValue(), '0')
  assert.equal(await rows.count(), 2)
  await click('Possible repeats (2)')
  assert.equal(await field('kind').inputValue(), '')
  await click('Latest · Jan 1')
  assert.equal(await field('day').inputValue(), first)
  assert.equal(await field('account').inputValue(), '0')
  assert.equal(await field('shortcuts').locator('[aria-pressed=true]').innerText(), 'Latest · Jan 1')
  assert.doesNotMatch(await field('shortcuts').innerText(), /Check posting/)
  await click('Travel')
  assert.equal(await rows.count(), 2)
  assert.match(await field('count').innerText(), /Spending \$6\.50/)
  await click('Travel meals')
  assert.equal(await rows.count(), 2)
  assert.match(await field('count').innerText(), /Spending \$15\.00/)
  await field('kind').selectOption('spending')
  assert.equal(await rows.count(), 4)
  assert.match(await field('count').innerText(), /Spending \$21\.50/)
  assert.doesNotMatch(await field('rows').innerText(), /authorization/)
  await field('kind').selectOption('refund')
  assert.equal(await rows.count(), 1)
  assert.match(await field('count').innerText(), /Refunds \$5\.00/)
  await click('Clear filters')
  assert.equal(await rows.count(), 6)
  await enter()
  assert.match(await field('result').innerText(), /1 outside[\s\S]*2 matched/)
  assert(await field('example').isHidden())
  await field('closing').fill('893.51')
  assert.equal(await field('result').textContent(), '')
  await click('Compare')
  assert.match(await field('result').innerText(), /Differences to review[\s\S]*\$0\.01 closing/)
  await field('lines').fill(`${first},-3.25\n${first},-3.26`)
  await click('Compare')
  assert.match(await field('result').innerText(), /Only on statement \(1\)[\s\S]*-\$3\.26[\s\S]*Only in Sure \(1\)/i)
  await field('ledger').selectOption('1')
  await blank()
  assert.match(await field('instructions').innerText(), /debt as positive/)
  await field('opening').fill('98547.23')
  await click('Clear statement')
  await blank()
  await field('lines').fill('sample-private-value')
  await summary.click()
  await page.waitForFunction(() => !document.getElementById('finance-lines').value)
  await blank()
  assert.deepEqual(reads, [[0, 1]])
  assert.equal(await storage(), before)
  assert.equal(page.url(), origin + '/#finance=transactions')
  await field('span').click()
  await field('months').getByRole('button', { name: 'December 2025' }).click()
  assert.equal(await field('changes').evaluate(element => element.open), false)
  assert.equal(await rows.count(), 1)
  assert.match(await field('rows').innerText(), /Travel grant/)
  assert.deepEqual(reads, [[0, 1], [0, 2]])
  await field('recent').getByRole('button', { name: /Dec 27 – Jan 2/ }).click()
  assert.equal(await rows.count(), 7)
  assert.match(await field('count').innerText(), /Income \$101\.00 · Spending \$21\.50/)
  await field('comparison-title').click()
  assert.match(await field('comparison-title').innerText(), /\$21\.50 more over the first 2 days/)
  assert.equal(await field('earlier').innerText(), 'Dec 1–2')
  assert.equal(await field('later').innerText(), 'Jan 1–2')
  await click('Travel meals, Jan 1–2: $15.00')
  assert.equal(await rows.count(), 2)
  assert.doesNotMatch(await field('rows').innerText(), /Travel grant|credit|Bus fare|authorization/)
  assert.match(await field('count').innerText(), /Spending \$15\.00/)
  await field('recent').getByRole('button', { name: /View all 7/ }).click()
  assert.equal(await rows.count(), 7)
  assert.deepEqual(reads, [[0, 1], [0, 2]])
  await enter(true)
  assert.match(await field('result').innerText(), /3 matched/)
  for (const width of [1280, 940, 830, 580, 390, 320]) {
    await page.setViewportSize({ width, height: 740 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth
      && ['finance', 'finance-recent', 'finance-comparison', 'finance-statement', 'finance-result', 'finance-rows'].every(id => {
        const panel = document.getElementById(id)
        return panel.scrollWidth <= panel.clientWidth + 1
      })), `width ${width}`)
  }
  await field('refresh').click()
  await field('body').waitFor()
  await blank()
  assert.deepEqual(reads.at(-1), [0, 2])
  await enter(true)
  await page.locator('#go-home').click()
  await blank()
  assert.equal(await field('groups').locator('option').count(), 0)
  assert.equal(await field('change-list').textContent(), '')
  assert.equal(await field('bank').textContent(), '')
  assert.equal(await field('differences').textContent(), '')
  assert.equal(await field('recent').textContent(), '')
  assert.doesNotMatch(await page.content(), /Sample owner|Bus fare|Meal return|893\.50/)
  await page.locator('#open-finance').click()
  await enter()
  const controls = await field('statement').elementHandle()
  assert.equal(await storage(), before)
  assert.equal(page.url(), origin + '/#finance')
  await click('Lock')
  assert(await controls.evaluate(node => !node.isConnected && [...node.querySelectorAll('input, textarea, select')].every(el => !el.value)))
  assert.doesNotMatch(JSON.stringify(sent), /sample-private-value|98547\.23|893\.51|2026-01-01|-3\.26|Travel meals/)
  for (const [url, body] of sent) {
    if (url === origin + '/finance') assert.deepEqual(Object.keys(JSON.parse(body)).sort(), ['grant', 'month', 'span'])
  }
})

test('Finance: all jumps reuse the active month, filters and unfinished forms; new statements follow the selected account',
  browserOptions, async t => {
    const reads = []
    const finance = (month, _, span) => {
      reads.push([month, span])
      const day = month ? '2025-12-01' : '2026-01-01'
      return { today: '2026-01-02', start: day, end: day, checked: Date.now(),
        assets: 2500000000, liabilities: 13250, netWorth: 2499986750, income: 0, spending: 13250,
        accounts: [
          { name: 'Pine trust', type: 'depository', balance: 2500000000, liability: false, through: day,
            uncertain: [], history: [{ date: day, opening: 2500000000, closing: 2500000000 }] },
          { name: 'Birch card', type: 'credit_card', balance: 13250, liability: true, through: day,
            uncertain: [], history: [{ date: day, opening: 0, closing: 13250 }] },
        ],
        transactions: [{ date: day, account: 1, name: 'Violet garden', category: 'Garden', group: 'spending', amount: -13250 }],
      }
    }
    const { page, origin, click } = await homePage(t, { finance })
    const field = name => page.locator(`#finance-${name}`)
    const jump = async query => {
      await page.keyboard.press('Control+k')
      await page.locator('#jump').fill(query)
      await page.locator('#jump').press('Enter')
    }
    const focus = async selector => {
      const target = page.locator(`#finance-${selector}:focus`)
      await target.waitFor()
      assert(await target.evaluate(el => {
        const bounds = el.getBoundingClientRect()
        return bounds.top >= document.querySelector('#finance-nav').getBoundingClientRect().bottom - 1 && bounds.bottom < innerHeight
      }), selector)
    }
    await page.setViewportSize({ width: 320, height: 700 })
    await jump('finance transactions')
    await focus('transactions')
    await click('Change months')
    await focus('month')
    assert.equal(page.url(), origin + '/#finance')
    await field('month').selectOption('1')
    await page.locator('#finance-dates').getByText(/Dec 1/).waitFor()
    await field('nav').getByText('Accounts').click()
    await focus('accounts-title')
    assert.equal(page.url(), origin + '/#finance=accounts')
    assert.equal(await field('nav').locator('[aria-current=location]').innerText(), 'Accounts')
    await click('View transactions for Birch card')
    await focus('transactions')
    assert.equal(page.url(), origin + '/#finance=transactions')
    assert.equal(await field('nav').locator('[aria-current=location]').innerText(), 'Transactions')
    await field('search').fill('garden')
    await field('nav').getByText('Statement').click()
    await focus('statement > summary')
    assert.equal(page.url(), origin + '/#finance=statement')
    assert.equal(await field('ledger').inputValue(), '1')
    await field('opening').fill('7321.29')
    await page.goBack()
    await focus('transactions')
    assert.equal(await field('account').inputValue(), '1')
    await page.goBack()
    await focus('accounts-title')
    assert.equal(await field('search').inputValue(), 'garden')
    await page.goForward()
    await focus('transactions')
    await page.goForward()
    await focus('statement > summary')
    assert.equal(await field('opening').inputValue(), '7321.29')
    assert.equal(await page.evaluate(() => history.state), null)
    await field('account').selectOption('0')
    await jump('check a statement')
    await focus('statement > summary')
    assert.equal(await field('ledger').inputValue(), '1')
    assert.equal(await field('opening').inputValue(), '7321.29')
    await jump('spending limit')
    await focus('limit > summary')
    await field('limit-amount').fill('6145.32')
    await field('nav').getByText('Spending').click()
    await focus('spending-title')
    await jump('retirement')
    await focus('retirement > summary')
    await page.locator('[data-plan=savings]').fill('14372.12')
    await jump('finance transactions')
    await focus('transactions')
    assert.equal(page.url(), origin + '/#finance=transactions')
    assert.equal(await field('account').inputValue(), '0')
    assert.equal(await field('search').inputValue(), 'garden')
    assert.equal(await field('month').inputValue(), '1')
    await field('top').click()
    assert.equal(await page.evaluate(() => scrollY), 0)
    assert.equal(page.url(), origin + '/#finance')
    assert.equal(await field('nav').locator('[aria-current=location]').innerText(), 'Summary ↑')
    await jump('finance transactions')
    await focus('transactions')
    assert.equal(await field('opening').inputValue(), '7321.29')
    assert.equal(await field('limit-amount').inputValue(), '6145.32')
    assert.equal(await page.locator('[data-plan=savings]').inputValue(), '14372.12')
    assert.deepEqual(reads, [[0, 1], [1, 1]])
    const summary = page.locator('#finance-statement > summary')
    await summary.click()
    await page.waitForFunction(() => !document.querySelector('#finance-opening').value)
    await summary.click()
    assert.equal(await field('ledger').inputValue(), '0')
    for (const width of [320, 375, 540, 631, 761, 1121, 1440]) {
      await page.setViewportSize({ width, height: 720 })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('#finance-worth dd, #finance-cash dd, #finance-nav button')].every(el =>
          el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().height <= Math.max(45, parseFloat(getComputedStyle(el).lineHeight) + 1)
        )), `Finance controls and amounts at ${width}`)
    }
    await page.keyboard.press('Control+k')
    for (const query of ['Birch card', 'Violet garden', '7321.29']) {
      await page.locator('#jump').fill(query)
      assert.equal(await page.locator('#jump-list button').count(), 0)
    }
    await page.keyboard.press('Escape')
    await page.locator('#go-home').click()
    assert.doesNotMatch(await page.content(), /Violet garden|Birch card|Pine trust|7321\.29|14372\.12/)
    assert.equal(await field('limit-amount').inputValue(), '')
    assert.equal(await field('search').inputValue(), '')
  })

test('Finance: a long list reveals complete categories and focuses the next page without losing the filters',
  browserOptions, async t => {
    const today = '2026-02-08'
    const transactions = Array.from({ length: 53 }, (_, i) => ({
      date: today, account: 0, name: `Fare ${i + 1}`, group: 'spending', amount: -100,
      category: `Route ${i % 10}`, repeat: i % 2 === 0,
    }))
    let reads = 0
    const finance = () => {
      reads++
      return { today, start: '2026-02-01', end: today, checked: Date.now(),
        assets: 10000, liabilities: 0, netWorth: 10000, income: 0, spending: 5300,
        accounts: [{ name: 'Test bank', type: 'depository', balance: 10000, liability: false }], transactions }
    }
    const { page, origin, click } = await homePage(t, { finance })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.locator('#open-finance').click()
    await page.locator('#finance-nav [data-target=spending]').click()
    const categories = page.locator('#finance-categories')
    assert.equal(await categories.locator('button:visible').count(), 8)
    await categories.getByText('2 more categories').click()
    assert.equal(await categories.locator('button:visible').count(), 10)
    assert(await categories.evaluate(el => el.scrollHeight === el.clientHeight))
    await click('Route 9')
    assert.equal(await page.locator('#finance-rows li').count(), 5)
    assert.equal(page.url(), origin + '/#finance=transactions')
    await page.goBack()
    await page.locator('#finance-spending-title:focus').waitFor()
    assert.equal(await categories.locator('button:visible').count(), 10)
    await page.goForward()
    await page.locator('#finance-transactions:focus').waitFor()
    assert.equal(await page.locator('#finance-kind').inputValue(), 'category:Route 9')
    await click('Clear filters')
    const search = page.locator('#finance-search')
    await search.fill('Fare')
    await click('Possible repeats (27)')
    assert.match(await page.locator('#finance-count').innerText(), /25 of 27 · Spending \$27\.00/)
    await click('Show more transactions')
    const first = page.locator('#finance-rows li:focus')
    assert.equal(await first.locator('div').evaluate(el => el.firstChild.textContent), 'Fare 51')
    assert(await first.evaluate(el => el.getBoundingClientRect().top >= document.querySelector('#finance-nav').getBoundingClientRect().bottom))
    assert.equal(await search.inputValue(), 'Fare')
    assert.equal(await page.locator('#finance-kind').inputValue(), 'repeat')
    assert(await page.locator('#finance-more').isHidden())
    assert.equal(reads, 1)
  })

test('Finance: scrolling in either direction updates the section and Back returns to the source of a breakdown',
  browserOptions, async t => {
    const today = '2026-02-08'
    let reads = 0
    const finance = () => {
      reads++
      return { today, start: '2026-02-01', end: today, checked: Date.now(),
        assets: 10000, liabilities: 0, netWorth: 10000, income: 0, spending: 1200,
        accounts: [{ name: 'Private bank', type: 'depository', balance: 10000, liability: false }],
        transactions: Array.from({ length: 12 }, (_, i) => ({
          date: today, account: 0, name: `Fare ${i}`, group: 'spending', amount: -100, category: `Route ${i % 6}`,
        })) }
    }
    const { page, origin, click } = await homePage(t, { finance })
    const active = name => page.locator('#finance-nav [aria-current=location]').filter({ hasText: name }).waitFor()
    await page.setViewportSize({ width: 390, height: 730 })
    await page.locator('#open-finance').click()
    await active('Summary')
    await page.locator('#finance-nav [data-target=transactions]').click()
    await active('Transactions')
    // Leave just the top edge of the list on screen. Its heading is below
    // the fold, with Spending still filling the useful part of the viewport.
    await page.locator('.finance-review').evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 8))
    await active('Spending')
    await click('Route 3')
    assert.equal(page.url(), origin + '/#finance=transactions')
    await active('Transactions')
    await page.goBack()
    await page.locator('#finance-spending-title:focus').waitFor()
    assert.equal(page.url(), origin + '/#finance=spending')
    await page.goForward()
    await page.locator('#finance-transactions:focus').waitFor()
    assert.equal(await page.locator('#finance-kind').inputValue(), 'category:Route 3')
    await page.locator('#finance-accounts-title').evaluate(el => el.scrollIntoView())
    await active('Accounts')
    await click('View transactions for Private bank')
    await page.goBack()
    await page.locator('#finance-accounts-title:focus').waitFor()
    assert.equal(page.url(), origin + '/#finance=accounts')
    await page.evaluate(() => scrollTo(0, 0))
    await active('Summary')
    assert.equal(await page.evaluate(() => history.state), null)
    assert.equal(reads, 1)
  })

test('Finance: a later destination during loading reuses the read, explains missing sections and offers an offline plan',
  browserOptions, async t => {
    const first = Promise.withResolvers(), began = Promise.withResolvers()
    let reads = 0
    const finance = async () => {
      if (reads++) throw new FinanceRateLimit()
      began.resolve()
      await first.promise
      return { today: '2026-01-02', start: '2026-01-01', end: '2026-01-02', checked: Date.now(),
        assets: 13400, liabilities: 0, netWorth: 13400, income: null, spending: null,
        accounts: [{ name: 'Private equipment', type: 'other_asset', balance: 13400, liability: false, uncertain: ['2026-01-01'] }],
        transactions: [] }
    }
    const { page, origin } = await homePage(t, { finance })
    await page.locator('#open-finance').click()
    await began.promise
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('finance statement')
    await page.locator('#jump').press('Enter')
    await page.waitForURL(origin + '/#finance=statement')
    first.resolve()
    await page.locator('#finance-status:focus').getByText(/include a bank, card or loan/).waitFor()
    assert(await page.locator('#finance-nav [data-target=statement]').isHidden())
    assert(await page.locator('#finance-paused').isVisible())
    await page.evaluate(() => { location.hash = 'finance=limit' })
    await page.locator('#finance-status:focus').getByText(/limits are paused/).waitFor()
    assert.equal(reads, 1)
    await page.locator('#finance-refresh').click()
    await page.locator('#finance-offline').click()
    await page.locator('[data-plan=savings]').fill('31572')
    assert.equal(reads, 2)
    assert.doesNotMatch(await page.content(), /Private equipment|134\.00/)
  })

test('Finance: a monthly limit stays local, checks each month and opens only the counted transactions', browserOptions, async t => {
  const sent = [], reads = []
  const finance = (month, _, span) => {
    reads.push([month, span])
    const both = span === 2
    return {
      checked: Date.now(), today: '2026-01-02', start: both ? '2025-12-01' : '2026-01-01', end: '2026-01-02',
      assets: 0, liabilities: 3900, netWorth: -3900, income: 0, spending: both ? 3000 : 1000, refunds: 250,
      accounts: [{ name: 'Private card', type: 'credit_card', balance: 3900, liability: true, through: null }],
      worthHistory: both ? { problem: 'quota' } : { opening: -4900, closing: -3900, change: 1000,
        values: [{ initial: 4900, last: 3900, asOf: '2026-01-02', effect: 1000 }] },
      upcoming: { start: '2026-01-03', end: '2026-02-01', problem: 'quota' },
      transactions: [
        { date: '2026-01-02', account: 0, name: 'Grocery credit', category: 'Food', group: 'refund', amount: 250 },
        { date: '2026-01-02', account: 0, name: 'Authorization', category: 'Food', group: 'spending', amount: -500, outside: true },
        { date: '2026-01-01', account: 0, name: 'Card payment', group: 'transfer', amount: 2000 },
        { date: '2026-01-01', account: 0, name: 'Produce', category: 'Food', group: 'spending', amount: -1250 },
        ...both ? [{ date: '2025-12-31', account: 0, name: 'Travel pass', category: 'Travel', group: 'spending', amount: -2000 }] : [],
      ],
    }
  }
  const { page, click, origin } = await homePage(t, { finance })
  const field = name => page.locator(`#finance-${name}`)
  const toggle = field('limit').locator('summary'), amount = field('limit-amount')
  const category = field('limit-category'), result = field('limit-result')
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie, history.state]))
  const blank = async () => {
    assert.equal(await amount.inputValue(), '')
    assert.equal(await category.inputValue(), '')
    assert.equal(await result.textContent(), '')
  }
  page.on('request', request => sent.push([request.url(), request.postData()]))
  await page.locator('#open-finance').click()
  await field('worth-title').click()
  assert.match(await field('worth-detail').innerText(), /Private card[\s\S]*\$49\.00 → \$39\.00[\s\S]*\+\$10\.00/)
  assert.match(await field('upcoming-title').innerText(), /API limit reached/)
  const initial = await storage()
  await toggle.click()
  await amount.fill('-10')
  await click('Check limit')
  assert.match(await result.innerText(), /zero or a positive/)
  await amount.fill('1426.73')
  await click('Check limit')
  assert.match(await result.innerText(), /Jan 1–2 · \$10\.00 net spending · \$1,416\.73 below limit/)
  await click('Clear limit')
  await blank()
  await amount.fill('10.00')
  await click('Check limit')
  assert.match(await result.innerText(), /At limit/)
  await field('span').check()
  await field('body').waitFor()
  await blank()
  await field('worth-title').click()
  assert.match(await field('worth-detail').innerText(), /API limit reached/)
  assert.doesNotMatch(await field('worth-detail').innerText(), /\$/)
  assert.match(await field('worth').innerText(), /-\$39\.00/)
  await toggle.click()
  await amount.fill('15')
  await click('Check limit')
  assert.match(await result.innerText(), /\$5\.00 below limit[\s\S]*Dec 1–31 · \$20\.00 net spending · \$5\.00 over limit/)
  await category.selectOption('Food')
  assert.equal(await result.textContent(), '')
  await click('Check limit')
  assert.match(await result.innerText(), /Dec 1–31 · No spending or refunds recorded/)
  await click('View Food, Jan 1–2: $10.00')
  assert.equal(await field('rows').locator('li').count(), 2)
  assert.match(await field('count').innerText(), /Spending \$10\.00/)
  assert.doesNotMatch(await field('rows').innerText(), /Travel pass|Card payment|Authorization/)
  await amount.fill('1426.73')
  assert.equal(await result.textContent(), '')
  await toggle.click()
  await page.waitForFunction(() => !document.getElementById('finance-limit-amount').value)
  await blank()
  await toggle.click()
  await amount.fill('1426.73')
  assert.equal(await storage(), initial)
  assert.equal(page.url(), origin + '/#finance=transactions')
  assert.deepEqual(reads, [[0, 1], [0, 2]])
  await page.locator('#go-home').click()
  await blank()
  assert.equal(await category.locator('option').count(), 0)
  await page.locator('#open-finance').click()
  await toggle.click()
  await amount.fill('1426.73')
  await click('Check limit')
  const handle = await field('limit').elementHandle()
  await click('Lock')
  assert(await handle.evaluate(el => !el.isConnected && !el.querySelector('input').value && !el.querySelector('[role=status]').textContent))
  assert.doesNotMatch(JSON.stringify(sent), /1426\.73|Grocery credit|Travel pass|1,416\.73/)
})

test('Finance: mixed posting withholds activity, oldest month limits the span, API throttling clears balances', browserOptions, async t => {
  const calls = []
  let limited = false
  const finance = (month, _, span) => {
    calls.push([month, span])
    if (limited) throw new FinanceRateLimit('Private usage details')
    const date = month === 11 ? '2025-02-01' : '2026-01-01'
    return {
      checked: Date.now(), today: '2026-01-01', start: date, end: date,
      assets: 81302, liabilities: 0, netWorth: 81302, income: null, spending: null, refunds: null,
      accounts: [{ name: 'Uncertain bank', type: 'depository', balance: 81302, liability: false, through: null,
        uncertain: [date], history: [{ date, opening: 81502, closing: 81302 }] }],
      transactions: [{ date, account: 0, name: 'Uncertain purchase', group: 'spending', category: 'Test', amount: -500, uncertain: true }],
    }
  }
  const { page, origin, click } = await homePage(t, { finance })
  await page.locator('#open-finance').click()
  await page.locator('#finance-body').waitFor()
  assert.deepEqual(await page.locator('#finance-cash dd').allTextContents(), ['—', '—', '—'])
  assert.match(await page.locator('#finance-categories').innerText(), /Totals paused/)
  assert(await page.locator('#finance-limit').isHidden())
  assert.doesNotMatch(await page.locator('#finance-recent').innerText(), /[€$]/)
  assert.match(await page.locator('#finance-accounts').innerText(), /Check posting: Jan 1/)
  assert.match(await page.locator('#finance-change-list').textContent(), /pending purchases/)
  assert.equal(await page.locator('#finance-bank').textContent(), '')
  await click('Check posting (1)')
  assert.doesNotMatch(await page.locator('#finance-count').innerText(), /Spending/)
  await page.locator('#finance-month').selectOption('11')
  await page.locator('#finance-body').waitFor()
  assert(await page.locator('#finance-span').isDisabled())
  assert.deepEqual(calls, [[0, 1], [11, 1]])
  limited = true
  const response = page.waitForResponse(res => res.url() === origin + '/finance')
  await page.locator('#finance-refresh').click()
  assert.equal((await response).status(), 429)
  await page.locator('#finance-status').getByText(/limit to reset/).waitFor()
  assert.doesNotMatch(await page.content(), /Uncertain bank|Uncertain purchase|Private usage details|813\.02/)
  limited = false
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-body').waitFor()
  assert.deepEqual(calls.at(-1), [0, 1])
  assert(await page.locator('#finance-span').isEnabled())
})

test('Finance: retirement figures stay in the tab, never use household equity and clear on changes, leave and lock', browserOptions, async t => {
  const reads = [], sent = []
  const finance = month => {
    reads.push(month)
    return { checked: Date.now(), today: '2026-01-01', start: '2026-01-01', end: '2026-01-01',
      assets: 30000000, liabilities: 0, netWorth: 30000000, income: 0, spending: 0, refunds: 0,
      accounts: [{ name: 'Home equity', type: 'property', balance: 30000000, liability: false, through: null }], transactions: [] }
  }
  const { page, click } = await homePage(t, { finance })
  page.on('request', request => sent.push([request.url(), request.postData()]))
  await page.locator('#open-finance').click()
  const panel = page.locator('#finance-retirement'), summary = panel.locator(':scope > summary')
  const status = page.locator('#finance-plan-status'), results = page.locator('#finance-plan-output')
  const input = name => panel.locator(`[data-plan="${name}"]`)
  const state = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie, location.href]))
  await summary.click()
  const initial = await state()
  assert(await page.locator('#finance-changes').isHidden())
  assert(await page.locator('#finance-plan-example').isHidden())
  assert(await panel.locator('input').evaluateAll(nodes => nodes.every(node => !node.value && node.autocomplete === 'off')))
  await click('Compare dates')
  assert.match(await status.innerText(), /Starting savings/)
  const values = { savings: '1500.00', saved: '50', spending: '100', income: '50', benefitsAfter: '1', first: '0',
    second: '1', horizon: '3', annualReturn: '2.5', inflation: '2.5', firstReturn: '-100' }
  for (const [name, value] of Object.entries(values)) await input(name).fill(value)
  await click('Compare dates')
  assert.match(await status.innerText(), /3 annual periods.*first-year/)
  const body = results.locator(':scope > .finance-table tbody')
  assert.deepEqual(await body.locator('tr').first().locator('td').allTextContents(), ['$1,500.00', '$2,100.00'])
  assert.deepEqual(await body.locator('tr').nth(3).locator('td').allTextContents(), ['$1,200.00', '$600.00'])
  assert.match(await status.innerText(), /100% loss/)
  assert.deepEqual(await body.locator('tr').nth(5).locator('td').allTextContents(), ['No finite amount', 'No finite amount'])
  assert.doesNotMatch(await results.innerText(), /300,000|Home equity/)
  await results.locator('summary').first().click()
  assert.equal(await results.locator('details').first().locator('tbody tr').count(), 3)
  await page.setViewportSize({ width: 320, height: 700 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await input('firstReturn').fill('')
  assert.equal(await results.textContent(), '')
  await click('Compare dates')
  assert.deepEqual(await body.locator('tr').nth(3).locator('td').allTextContents(), ['$900.00', '$0.00'])
  assert.deepEqual(await body.locator('tr').nth(5).locator('td').allTextContents(), ['$2,400.00', '$1,200.00'])
  assert.deepEqual(await body.locator('tr').nth(6).locator('td').allTextContents(), ['Retiring now', '$0.00'])
  await click('Clear plan')
  assert.equal(await input('first').inputValue(), '')
  await input('savings').fill('98765.43')
  await summary.click()
  await page.waitForFunction(() => !document.querySelector('[data-plan=savings]').value)
  await summary.click()
  await input('savings').fill('98765.43')
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-body').waitFor()
  assert.equal(await input('savings').inputValue(), '')
  await summary.click()
  await input('savings').fill('98765.43')
  await page.locator('#go-home').click()
  assert.equal(await input('savings').inputValue(), '')
  await page.locator('#open-finance').click()
  await summary.click()
  await input('savings').fill('98765.43')
  assert.equal(await state(), initial)
  assert.deepEqual(reads, [0, 0, 0])
  const saved = await input('savings').elementHandle()
  await click('Lock')
  assert(await saved.evaluate(node => !node.value && !node.isConnected))
  assert.doesNotMatch(JSON.stringify(sent), /98765\.43|1500\.00|firstReturn|benefitsAfter/)
})

test('Finance: leaving while Sure is loading cancels the read', browserOptions, async t => {
  const began = Promise.withResolvers(), cancelled = Promise.withResolvers()
  const finance = (_, signal) => new Promise(resolve => {
    began.resolve()
    signal.addEventListener('abort', () => { cancelled.resolve(); resolve(null) }, { once: true })
  })
  const { page } = await homePage(t, { finance })
  await page.locator('#open-finance').click()
  await began.promise
  await page.locator('#go-home').click()
  await cancelled.promise
  assert.equal(await page.locator('#finance-status').textContent(), '')
})

test('Finance: a remembered localhost tab uses the protected reader on demand and loses access when disconnected', browserOptions, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-sure-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const settings = join(directory, 'sure.json'), id = randomUUID(), key = 'd'.repeat(64)
  writeFileSync(settings, JSON.stringify({ key, netWorthHistory: true, accounts: [{ id, owner: 'Sample household' }] }), { mode: 0o600 })
  const reads = []
  const finance = financeSource({ directory, now: () => new Date(2026, 11, 25, 12).getTime(), transport(url, options) {
    const { pathname, searchParams } = new URL(url)
    reads.push(pathname)
    assert.equal(options.headers['X-Api-Key'], key)
    assert.equal(options.method, 'GET')
    if (pathname === `/api/v1/accounts/${id}`) return Response.json({ id, status: 'active', currency: 'USD',
      classification: 'asset', account_type: 'vehicle', name: 'Fictional van', balance_cents: 1890000, exclude_from_reports: false })
    if (pathname === '/api/v1/transactions') return Response.json({ transactions: [],
      pagination: { page: 1, per_page: 100, total_count: 0, total_pages: 1 } })
    assert.equal(pathname, '/api/v1/balances')
    assert.equal(searchParams.get('account_id'), id)
    const date = searchParams.get('end_date')
    return Response.json({ balances: [{ date, account: { id }, currency: 'USD', flows_factor: 1,
      end_balance_cents: date === '2026-11-30' ? 1900000 : 1890000 }],
    pagination: { page: 1, per_page: 1, total_count: 10, total_pages: 10 } })
  } })
  const { page, click, origin } = await homePage(t, { finance })
  await click('Lock')
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  await page.locator('#open-finance').waitFor()
  const resumed = page.waitForResponse(response => response.url() === origin + '/auth/finish')
  await page.reload()
  const snapshot = await (await resumed).json()
  assert(snapshot.remembered && snapshot.finance)
  assert.doesNotMatch(JSON.stringify(snapshot), /Fictional van|Sample household/)
  assert.deepEqual(reads, [])
  const loaded = page.waitForResponse(response => response.url() === origin + '/finance')
  await page.locator('#open-finance').click()
  const body = await (await loaded).text()
  assert(!body.includes(key) && !body.includes(id))
  await page.getByText('Fictional van', { exact: true }).first().waitFor()
  assert.equal(reads.length, 4)
  assert.match(await page.locator('#finance-worth-title').innerText(), /-\$100\.00/)
  rmSync(settings)
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-status').getByText(/Couldn’t verify/).waitFor()
  assert.equal(reads.length, 4)
  assert.doesNotMatch(await page.content(), /Fictional van|Sample household|18,900\.00/)
  assert.equal((await post(origin, '/finance', { grant: snapshot.grant, month: 0 })).status, 503)
  await click('Lock')
})

test('sample photos: signed-in catalog, local search, format and date filters, review and grid sizes', browserOptions, async t => {
  const { page, origin, grant, click } = await homePage(t)
  const reads = []
  page.on('request', req => {
    if (req.method() === 'POST') reads.push([new URL(req.url()).pathname, req.postDataJSON().id])
  })
  const preview = { grant, id: 'sample:bluebird' }
  assert.equal((await post(origin, '/preview', { ...preview, grant: 'unknown' })).status, 403)
  assert.equal((await post(origin, '/preview', preview, 'https://other.example')).status, 403)
  const response = await post(origin, '/preview', preview)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('content-type'), 'image/webp')
  assert.equal((await post(origin, '/preview', { grant, id: 'sample:bluebird:original' })).status, 404)
  await page.locator('#sample-spot').click()
  await page.waitForURL(origin + '/#photos=sample')
  const tiles = page.locator('.sample-tiles button')
  const first = tiles.first()
  await page.waitForFunction(() => [...document.querySelectorAll('.sample-tiles img')].filter(img => img.naturalWidth).length === 23)
  assert.deepEqual(await page.locator('#sample-grid h2').allTextContents(), ['September 2026', 'July 2026', 'January 2025', 'Undated'])
  assert.equal(await tiles.count(), 23)
  assert.ok(await page.locator('#photo-library').isHidden())
  assert.equal(reads.some(([url, id]) => url === '/preview' && id.startsWith('sample:') && !id.endsWith(':thumb')), false)
  const width = (await first.boundingBox()).width
  await click('Larger thumbnails')
  assert.ok((await first.boundingBox()).width > width)
  await click('Smaller thumbnails')
  assert.equal((await first.boundingBox()).width, width)
  await page.locator('#sample-year').selectOption('2026')
  await page.locator('#sample-month').selectOption('09')
  await page.locator('#sample-format').selectOption('RAW + JPEG')
  assert.equal(await tiles.count(), 2)
  await page.locator('#sample-search').fill('canon bird')
  assert.equal(await tiles.count(), 1)
  assert.match(await first.getAttribute('aria-label'), /Mountain bluebird/)
  await page.locator('#sample-search').fill('September canon bird')
  assert.equal(await tiles.count(), 1)
  await page.locator('#sample-search').fill('not in this collection')
  await page.locator('#sample-grid').getByText(/No matches/).waitFor()
  await click('Clear filters')
  await page.locator('#sample-search').fill('July backup pending')
  assert.equal(await tiles.count(), 1)
  assert.match(await first.getAttribute('aria-label'), /Clements Mountain/)
  await click('Clear filters')
  await page.locator('#sample-year').selectOption('undated')
  assert.ok(await page.locator('#sample-month').isDisabled())
  assert.equal(await tiles.count(), 1)
  assert.match(await first.getAttribute('aria-label'), /TIFF/)
  await page.locator('#sample-views').getByText('Needs review').click()
  assert.equal(await tiles.count(), 5)
  await page.locator('#sample-storage').selectOption('NAS verified')
  assert.equal(await tiles.count(), 1)
  assert.match(await first.innerText(), /Backup: Pending/)
  await page.locator('#sample-storage').selectOption('NAS incomplete')
  assert.equal(await tiles.count(), 4)
  await page.locator('#sample-format').selectOption('Live Photo')
  await first.click()
  await page.locator('#sample-info').getByText('WebP · Still only').waitFor()
  assert.match(await page.locator('#sample-info').innerText(), /Motion missing/)
  await page.keyboard.press('Escape')
  assert.ok(!reads.some(([path]) => ['/photos', '/nas', '/preferences', '/library', '/chat'].includes(path)))
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Mountain bluebird|Eagle Mountain|IMG_8106/)
  assert.equal((await post(origin, '/preview', preview)).status, 403)
})

test('sample photos: comparison, zoom, keyboard and filmstrip, album membership and favorite reset', browserOptions, async t => {
  const { page, origin, click } = await homePage(t)
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('sample library')
  await page.locator('#jump').press('Enter')
  await page.waitForURL(origin + '/#photos=sample')
  const grid = page.locator('#sample-grid')
  const views = page.locator('#sample-views')
  const frame = page.locator('#sample-frame')
  const info = page.locator('#sample-info')
  const strip = page.locator('#sample-strip')
  const keys = key => page.keyboard.press(key)
  await grid.getByRole('button', { name: /Last light/ }).click()
  await frame.locator('img').first().waitFor()
  assert.ok(await page.locator('#viewer-prev').isDisabled())
  assert.match(await info.innerText(), /Nikon Z 8/)
  assert.match(await info.innerText(), /Source files and copy status are simulated/)
  assert.match(await info.innerText(), /This sample displays a WebP preview/)
  await keys('c')
  assert.equal(await frame.locator('img:visible').count(), 2)
  assert.match(await frame.locator('img').last().evaluate(img => getComputedStyle(img).filter), /grayscale/)
  await keys('z')
  assert.equal(await frame.locator('img:visible').count(), 1)
  const left = await frame.evaluate(node => node.scrollLeft)
  await keys('ArrowRight')
  await page.waitForFunction(x => document.querySelector('#sample-frame').scrollLeft > x, left)
  await keys('z')
  await keys('ArrowRight')
  await frame.locator('img[alt="Mountain bluebird"]').waitFor()
  assert.ok(await strip.locator('[aria-current]:focus').isVisible())
  assert.equal(await strip.locator('[tabindex="0"]').count(), 1)
  assert.match(await info.innerText(), /IMG_8101\.CR3 · IMG_8101\.JPG/)
  await keys('f')
  await info.getByRole('checkbox', { name: 'By the water' }).check()
  await info.getByRole('button', { name: /Set cover · By the water/ }).click()
  await keys('ArrowRight')
  await frame.locator('img[alt="Autumn on the range"]').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'sample-info')
  await strip.getByLabel('Mountain bluebird').click()
  await keys('Escape')
  await grid.locator('button:focus').waitFor()
  assert.match(await grid.locator('button:focus').getAttribute('aria-label'), /Mountain bluebird.*Favorite/)
  await views.getByText('Albums').click()
  const water = grid.getByRole('button', { name: /By the water/ })
  assert.match(await water.innerText(), /8 items/)
  const cover = await water.locator('img').getAttribute('src')
  await water.click()
  const bird = grid.getByRole('button', { name: /Mountain bluebird/ })
  assert.equal(await bird.locator('img').getAttribute('src'), cover)
  await bird.click()
  await info.getByRole('checkbox', { name: 'By the water' }).uncheck()
  await keys('Escape')
  assert.equal(await bird.count(), 0)
  await views.getByText('Favorites').click()
  assert.equal(await bird.count(), 1)
  await page.reload()
  await click('Unlock with passkey')
  await views.getByText('Favorites').click()
  assert.equal(await bird.count(), 0)
  await views.getByText('Albums').click()
  assert.match(await water.innerText(), /7 items/)
})

test('sample photos: video plays, releases its blob on navigation and closes on remote lock', browserOptions, async t => {
  const { page } = await homePage(t)
  await page.locator('#open-sample').click()
  const clip = page.locator('#sample-grid').getByRole('button', { name: /Gibbon River/ })
  async function play() {
    await clip.click()
    const video = await page.waitForSelector('#sample-frame video')
    assert.ok(await video.evaluate(v => v.controls && v.playsInline && v.paused && v.src.startsWith('blob:')))
    await video.evaluate(v => v.play())
    await page.waitForFunction(() => document.querySelector('#sample-frame video').currentTime > 0)
    assert.match(await page.locator('#sample-info').innerText(), /MP4 · H\.264|WebM · VP9/)
    assert.ok(await page.locator('#sample-compare').isHidden())
    return video
  }
  const video = await play()
  const url = await video.evaluate(v => v.src)
  await page.locator('#viewer-next').click()
  await page.locator('#sample-frame img').first().waitFor()
  assert.ok(await video.evaluate(v => v.paused && !v.hasAttribute('src')))
  assert.ok(await page.evaluate(url => fetch(url).then(() => false, () => true), url))
  await page.keyboard.press('Escape')
  const again = await play()
  await page.evaluate(() => new BroadcastChannel('inner-sanctum-lock').postMessage('all'))
  await page.locator('#gate').waitFor()
  assert.ok(await again.evaluate(v => v.paused && !v.hasAttribute('src')))
  assert.equal(await page.locator('#sample-viewer').count(), 0)
})

test('sample photos: WebM playback and seeking work when the MP4 is unavailable', browserOptions, async t => {
  const { page } = await homePage(t)
  await page.route('**/preview', route => route.request().postDataJSON().id === 'sample:gibbon-river:mp4'
    ? route.fulfill({ status: 404 }) : route.fallback())
  await page.locator('#open-sample').click()
  await page.locator('#sample-views').getByText('Videos').click()
  await page.locator('#sample-grid button').click()
  await page.locator('#sample-info').getByText('WebM · VP9').waitFor()
  const video = page.locator('#sample-frame video')
  assert.ok(await video.evaluate(v => v.paused && v.duration >= 8 && v.videoWidth === 1280))
  await video.evaluate(v => { v.currentTime = 6; return v.play() })
  await page.waitForFunction(() => document.querySelector('#sample-frame video').currentTime > 6.1)
  await page.keyboard.press('Escape')
  assert.equal(await video.count(), 0)
})

test('sample photos: failed decodes stay visible as exceptions and a clip retains its poster', browserOptions, async t => {
  const { page } = await homePage(t)
  await page.route('**/preview', route => {
    const { id } = route.request().postDataJSON()
    if (id === 'sample:bluebird') return route.fulfill({ contentType: 'image/webp', body: 'invalid' })
    if (/^sample:gibbon-river:(mp4|webm)$/.test(id)) return route.fulfill({ status: 404 })
    return route.fallback()
  })
  await page.locator('#open-sample').click()
  await page.locator('#sample-grid').getByRole('button', { name: /Mountain bluebird/ }).click()
  const frame = page.locator('#sample-frame')
  await frame.getByText('Preview unavailable.').waitFor()
  assert.ok(await page.locator('#sample-compare').isDisabled())
  await page.locator('#sample-strip').getByLabel('Along the Gibbon River').click()
  await frame.getByText(/could not play/).waitFor()
  await frame.locator('img').waitFor()
  assert.match(await page.locator('#sample-info').innerText(), /Still frame only/)
  await page.keyboard.press('ArrowLeft')
  await frame.locator('img[alt="Jackson Lake at dusk"]').waitFor()
  assert.ok(await page.locator('#sample-zoom').isEnabled())
  await page.goBack()
  await page.locator('#open-sample').waitFor()
  assert.equal(await frame.locator('img').count(), 0)
})

test('sample photos: narrow screens keep the grid, filters, viewer and info sheet usable', browserOptions, async t => {
  const { page, click } = await homePage(t)
  await page.locator('#open-sample').click()
  const grid = page.locator('#sample-grid')
  for (const width of [320, 390, 520, 521, 760, 761, 1049, 1050, 1340, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.ok(await grid.evaluate(node => node.scrollWidth <= node.clientWidth && document.documentElement.scrollWidth <= innerWidth))
    assert.ok(await page.evaluate(() => {
      const rect = name => document.querySelector(name).getBoundingClientRect()
      const globe = rect('#palantir')
      return Math.abs(globe.left + globe.width / 2 - innerWidth / 2) < 1 &&
        rect('#go-home').right <= globe.left && rect('.session-actions').left >= globe.right &&
        (innerWidth > 760 || rect('.sample-tiles').top < 450)
    }), `Photo header at ${width}px`)
  }
  await page.setViewportSize({ width: 320, height: 650 })
  await page.locator('#sample-refine').click()
  await page.locator('#sample-format').selectOption('RAW + JPEG')
  await page.locator('#sample-storage').selectOption('Backup unverified')
  assert.ok(await page.locator('#sample-tools').evaluate(node => node.scrollWidth <= node.clientWidth))
  assert.equal(await grid.locator('button').count(), 1)
  await click('Clear filters')
  await page.locator('#sample-refine').click()
  await grid.locator('button').first().click()
  await page.locator('#sample-frame img').first().waitFor()
  await click('Compare')
  const figures = await page.locator('#sample-frame figure').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()))
  assert.ok(figures[0].bottom <= figures[1].top && figures[1].bottom < 650)
  await click('Photo info')
  await page.locator('#sample-info:focus').waitFor()
  assert.ok(await page.locator('#sample-strip').evaluate(node => node.inert))
  await page.keyboard.press('Escape')
  await page.locator('#sample-details:focus').waitFor()
  assert.ok(await page.locator('#sample-viewer').isVisible())
  await page.locator('#sample-frame').evaluate(frame => {
    for (const [type, x] of [['touchstart', 220], ['touchend', 60]]) {
      const point = new Touch({ identifier: 1, target: frame, clientX: x, clientY: 200 })
      frame.dispatchEvent(new TouchEvent(type, { touches: type === 'touchstart' ? [point] : [], changedTouches: [point] }))
    }
  })
  await page.locator('#sample-frame img[alt="Mountain bluebird"]').waitFor()
  await click('Close viewer')
  assert.ok(await grid.locator('button:focus').isVisible())
})

test('Home: Orb finds interests beyond the first four by current name and focuses the selected area', browserOptions, async t => {
  const { page, origin, click, launcher } = await homePage(t)
  await click('Lock')
  const names = ['Coastal geology', 'Drawing', 'Orchards', 'Drums', 'Film history']
  for (const [revision, name] of names.entries()) {
    const area = { name, terms: 'unlisted keyword', note: 'private observation', projects: [], paused: false, highlight: true }
    assert.equal(updatePreferences(dirname(launcher), { action: 'area', revision, area }, new Set()).status, 200)
  }
  await click('Unlock with passkey')
  await page.locator('#highlights').getByText('+1 more').waitFor()
  assert.doesNotMatch(await page.locator('#highlights').innerText(), /Coastal/)
  await page.locator('[data-view=projects]').click()
  await page.getByRole('searchbox', { name: /Search projects/ }).fill('unrelated filter')
  await page.keyboard.press('Control+k')
  const jump = page.locator('#jump')
  const results = page.locator('#jump-list button')
  for (const query of ['unlisted keyword', 'private observation']) {
    await jump.fill(query)
    assert.equal(await results.count(), 0)
  }
  await jump.fill('interest')
  assert.deepEqual(await results.allTextContents(), names.toReversed().map(name => `Interest · ${name}`))
  await jump.fill('GEOLOGY coastal')
  await jump.press('ArrowDown')
  assert.equal(await page.locator('#jump-list :focus').textContent(), 'Interest · Coastal geology')
  await page.keyboard.press('Enter')
  const selected = page.locator('#active-areas article:focus')
  await selected.getByText('Coastal geology').waitFor()
  assert.equal(page.url(), origin + '/#areas')
  assert.equal(await page.getByRole('searchbox', { name: 'Search areas' }).inputValue(), '')
  await selected.getByText('Edit', { exact: true }).click()
  await page.locator('#area-name').fill('Coastal landforms')
  await click('Save area')
  const area = page.locator('#active-areas article').filter({ hasText: 'Coastal landforms' })
  await area.waitFor()
  await page.locator('#go-home').click()
  await page.locator('#cards a[href="#project=bijou"]').click()
  await page.locator('#project-title').waitFor()
  await page.keyboard.press('Control+k')
  await jump.fill('coastal')
  assert.deepEqual(await results.allTextContents(), ['Interest · Coastal landforms'])
  await jump.press('Enter')
  await selected.getByText('Coastal landforms').waitFor()
  await area.getByText('Pause', { exact: true }).click()
  await page.locator('#paused-areas').getByText('Coastal landforms').waitFor()
  await page.keyboard.press('Control+k')
  await jump.fill('coastal')
  assert.equal(await results.count(), 0)
  await page.keyboard.press('Escape')
  // The native close event clears the search after the dialog becomes hidden.
  await page.waitForFunction(() => !document.querySelector('#compass').open && !document.querySelector('#jump').value)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Coastal landforms|private observation|unlisted keyword/)
})

test('Home: Local LLM is an optional independent area with a guide and no automatic inference', browserOptions, async t => {
  const { page, click, launcher } = await homePage(t)
  const calls = []
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/chat')) calls.push(request.url()) })
  const directory = dirname(launcher)
  await click('+ Local LLM')
  assert.equal(preferences(directory).areas.length, 0)
  assert.match(await page.locator('#area-terms').inputValue(), /Unsloth/)
  await click('Save area')
  await click('Local LLM')
  const [area] = preferences(directory).areas
  assert.deepEqual(area.projects, [])
  assert.equal(area.revisit, '')
  assert.ok(area.highlight && !area.paused)
  await click('Integration plan')
  assert.equal(await page.locator('#detail code').textContent(), 'workspace/local-llm.md')
  assert.match(await page.locator('#detail pre').textContent(), /inference-only/)
  await page.keyboard.press('Escape')
  await page.locator('#go-home').click()
  assert.equal(await page.getByRole('button', { name: '+ Local LLM' }).count(), 0)
  assert.deepEqual(calls, [])
})

test('Home: the shelf pages both ways and shows dated registry updates newest first', browserOptions, async t => {
  const { page, click } = await homePage(t)
  await page.locator('#previous-posters:disabled').waitFor()
  await click('Next projects')
  await page.locator('#previous-posters:enabled').waitFor()
  assert.ok(await page.locator('#cards').evaluate(row => row.scrollLeft > row.firstElementChild.clientWidth))
  await click('Previous projects')
  await page.locator('#previous-posters:disabled').waitFor()
  // Daily and Gallery use the same shelf width here. Reparenting can
  // reset the scroll position without triggering a resize or scroll event.
  const shelf = page.locator('#cards')
  await shelf.evaluate(row => { row.scrollLeft = row.scrollWidth })
  await page.locator('#next-posters:disabled').waitFor()
  await click('Show Gallery layout')
  const atStart = await shelf.evaluate(row => row.scrollLeft < 1)
  assert.equal(await page.locator('#previous-posters').isDisabled(), atStart)
  await click(atStart ? 'Next projects' : 'Previous projects')
  await page.locator('#next-posters:enabled').waitFor()
  await click('Updates')
  assert.ok(await page.locator('#cards').isHidden())
  const projects = catalog().projects.sort((a, b) => b.date.localeCompare(a.date))
  const links = page.locator('#project-updates a')
  const updates = await links.evaluateAll(nodes => nodes.map(link =>
    [link.hash, link.querySelector('time').dateTime, link.querySelector('span').textContent]))
  assert.deepEqual(updates, projects.map(item => [`#project=${item.alias}`, item.date, item.note]))
  await links.first().click()
  await page.locator('#project-title').waitFor()
  assert.equal(await page.locator('#note').textContent(), projects[0].note)
})

test('Home: unreviewed renders stay unavailable and the private house label disappears on lock', browserOptions, async t => {
  const artworkDirectory = mkdtempSync(join(tmpdir(), 'sanctum-places-'))
  t.after(() => rmSync(artworkDirectory, { recursive: true, force: true }))
  const label = { name: 'Test House', city: 'Paper Town' }
  const file = join(artworkDirectory, 'house.json')
  writeFileSync(file, JSON.stringify(label), { mode: 0o600 })
  for (const projection of ['angle', 'plan']) for (const level of ['outer', 'upper', 'lower']) {
    writeFileSync(join(artworkDirectory, `${projection}-${level}.webp`), samplePNG, { mode: 0o600 })
  }
  const { page, origin, grant, click, restart } = await homePage(t, { artworkDirectory })
  await page.locator('#hub [data-place=house]').click()
  assert.ok(await page.locator('#open-house-model').isHidden())
  assert.equal((await post(origin, '/preview', { grant, id: 'place:home-guide' })).status, 404)
  await page.locator('#hub [data-place=cabin]').click()
  assert.doesNotMatch(await (await fetch(origin)).text(), /Test House|Paper Town/)
  assert.equal((await post(origin, '/preview', { grant, id: 'place:angle-outer' })).status, 404)
  await page.getByRole('button', { name: /^View plans for/ }).click()
  assert.match(await page.locator('#study-kind').textContent(), /Model pending/)
  await page.locator('#place [data-place=house]').click()
  assert.equal(await page.locator('#place-title').textContent(), label.name)
  assert.equal(await page.locator('#study-kind').textContent(), `${label.city} · Model pending`)
  assert.equal(await page.locator('#visit-place').getAttribute('href'), null)
  assert.equal((await post(origin, '/lock', { grant })).status, 204)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.locator('#workspace').waitFor({ state: 'detached' })
  assert.doesNotMatch(await page.content(), /Test House|Paper Town/)
  linkSync(file, join(artworkDirectory, 'linked.json'))
  await restart()
  await click('Unlock with passkey')
  await page.locator('#hub [data-place=house]').click()
  assert.equal(await page.locator('.place-name').textContent(), 'Home')
  assert.doesNotMatch(await page.content(), /Test House|Paper Town/)
})

// Exercise the actual loader with a synthetic triangle and two fictional
// rooms. No owner models, room identifiers or private pixels in the fixture.
function modelFixture(t, names = ['Map room', 'Hidden <em>studio</em>']) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-model-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  function glb(names) {
    const bytes = Buffer.from(new Float32Array([-2, 0, -2, 0, 0, 2, 2, 0, -2]).buffer)
    const json = JSON.stringify({
      asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: names.map((_, i) => i) }],
      nodes: names.map((name, i) => ({ name, mesh: 0, translation: [0, i * .2, 0] })),
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-2, 0, -2], max: [2, 0, 2] }],
      bufferViews: [{ buffer: 0, byteLength: bytes.length }], buffers: [{ byteLength: bytes.length }],
    })
    const header = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4))
    return Buffer.concat([
      Buffer.from(new Uint32Array([0x46546c67, 2, 28 + header.length + bytes.length, header.length, 0x4e4f534a]).buffer),
      header, Buffer.from(new Uint32Array([bytes.length, 0x004e4942]).buffer), bytes,
    ])
  }
  const transform = { origin: [.5, .5], x: [.25, 0], z: [0, .25] }
  const guide = Buffer.from(JSON.stringify({
    elevation: 0, exterior: { summary: 'Triangle study', note: 'Paper town' },
    floor: { summary: 'Two triangles', note: 'Geometric example' }, stills: { floor: transform, plan: transform },
    dimensions: [{ name: 'Sample clearance', start: [-2, 0], end: [2, 0], display: 'Test length', derived: true }],
    rooms: names.map((name, i) => ({
      name, summary: 'Private guide', note: 'Synthetic example', center: [2 * i - 1, 0],
      outline: [[-2, -2], [0, -2], [0, 2], [-2, 2]].map(([x, z]) => [x + 2 * i, z]),
    })),
  }))
  const webp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvF8AEAAfQ1opWsf+BiOh/AAA=', 'base64')
  const inner = glb(['both', 'cut', 'tall']), outer = glb(['outer'])
  const files = {
    'cover.webp': webp, 'floor.webp': webp, 'plan.webp': webp, 'exterior.webp': webp,
    'guide.json': guide, 'inner.glb.gz': gzipSync(inner), 'outer.glb.gz': gzipSync(outer),
  }
  const pins = {}
  for (const [name, bytes] of Object.entries(files)) {
    writeFileSync(join(directory, name), bytes, { mode: 0o600 })
    pins[name] = createHash('sha256').update(bytes).digest('hex')
  }
  return { directory, pins, inner, outer, guide, study: houseStudy(directory, pins) }
}

test('Home Hub: the complete house revision must match its pins and use private, bounded files', t => {
  const { directory, pins, study, guide } = modelFixture(t)
  const file = join(directory, 'guide.json')
  assert.equal(study.assets.size, 7)
  assert.equal(houseStudy(directory), undefined)
  writeFileSync(file, 'changed')
  assert.equal(houseStudy(directory, pins), undefined)
  assert.deepEqual(study.assets.get(study.model.guide.id).content, guide)
  writeFileSync(file, guide)
  chmodSync(file, 0o644)
  assert.equal(houseStudy(directory, pins), undefined)
  chmodSync(file, 0o600)
  linkSync(file, join(directory, 'copy'))
  assert.equal(houseStudy(directory, pins), undefined)
  rmSync(file)
  assert.equal(houseStudy(directory, pins), undefined)
  symlinkSync(join(directory, 'copy'), file)
  assert.equal(houseStudy(directory, pins), undefined)
  rmSync(file)
  const large = Buffer.alloc(64_001)
  writeFileSync(file, large, { mode: 0o600 })
  pins['guide.json'] = createHash('sha256').update(large).digest('hex')
  assert.equal(houseStudy(directory, pins), undefined)
})

async function modelPage(t, options = {}, prepare) {
  const testModel = modelFixture(t)
  const requests = [], violations = []
  const setup = await enrolledPage(t, { study: testModel.study, ...options }, async (page, origin) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    page.on('console', msg => { if (/content security policy/i.test(msg.text())) violations.push(msg.text()) })
    await page.route(/^https?:/, route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/preview') {
        const { id } = req.postDataJSON()
        if (!id?.startsWith('place:')) return route.fulfill({ contentType: 'image/png', body: samplePNG })
        requests.push(id)
      } else if (/^\/(?:three\/|house-scene\.js)/.test(url.pathname)) requests.push(url.pathname)
      return route.continue()
    })
    await prepare?.(page)
  })
  t.after(() => assert.deepEqual(violations, []))
  await setup.page.locator('#open-house-model img[src]').waitFor()
  assert.deepEqual(requests, ['place:home-cover'])
  assert.doesNotMatch(JSON.stringify(setup.snapshot), /Private guide|Map room|Sample clearance|Triangle study/)
  return { ...setup, ...testModel, requests }
}

test('Home Hub: authenticated house previews, stills, keyboard room guide and responsive plans', browserOptions, async t => {
  const { page, origin, grant, click, snapshot, inner, outer, guide, requests } = await modelPage(t, {}, page =>
    page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : original.call(this, kind, ...args)
      }
      window.revoked = []
      const revoke = URL.revokeObjectURL
      URL.revokeObjectURL = url => { window.revoked.push(url); revoke(url) }
    }))
  assert.equal(snapshot.places.cabin.model, undefined)
  for (const [key, asset] of Object.entries(snapshot.places.house.model)) {
    const { id, type } = asset
    assert.deepEqual(Object.keys(asset), ['id', 'type'])
    assert.equal((await post(origin, '/preview', { id })).status, 403)
    assert.equal((await post(origin, '/preview', { id, grant }, 'https://example.org')).status, 403)
    assert.equal((await fetch(origin + '/' + id)).status, 404)
    const res = await post(origin, '/preview', { id, grant })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    assert.equal(res.headers.get('content-type'), type)
    assert.equal(res.headers.get('content-encoding'), type === 'model/gltf-binary' ? 'gzip' : null)
    const bytes = Buffer.from(await res.arrayBuffer())
    if (['inner', 'outer', 'guide'].includes(key)) assert.deepEqual(bytes, { inner, outer, guide }[key])
  }
  for (const id of ['place:home-../guide.json', 'place:home-floor.webp', 'place:home-notes']) {
    assert.equal((await post(origin, '/preview', { grant, id })).status, 404)
  }
  const still = page.locator('.model-still')
  await page.locator('#open-house-model').click()
  await still.waitFor()
  const first = await still.getAttribute('src')
  await page.locator('.model-rooms button').last().press('Enter')
  await still.waitFor()
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Hidden <em>studio</em>')
  assert.equal(await page.locator('#house-model em').count(), 0)
  assert.ok(await page.evaluate(url => window.revoked.includes(url), first))
  await click('Plan')
  await still.waitFor()
  assert.equal(await page.locator('.model-rooms [aria-pressed=true]').count(), 1)
  await page.getByLabel('Dimensions', { exact: true }).check()
  assert.equal(await page.locator('.model-dimensions .derived').innerText(), 'Test length')
  await page.locator('.model-readings summary').press('Enter')
  assert.match(await page.locator('.model-readings').innerText(), /Sample clearance/)
  for (const width of [1360, 940, 390, 320]) {
    await page.setViewportSize({ width, height: 720 })
    assert.ok(await page.locator('#place, #hub, .model-guide, .model-views').evaluateAll(nodes =>
      nodes.every(e => e.scrollWidth <= e.clientWidth + 1)), `House study at ${width}`)
  }
  assert.deepEqual(requests, ['place:home-cover', 'place:home-guide', 'place:home-exterior', 'place:home-floor', 'place:home-plan'])
  const last = await still.getAttribute('src')
  await page.locator('#place [data-place=cabin]').click()
  assert.equal(await page.locator('#house-model').innerHTML(), '')
  assert.ok(await page.evaluate(url => window.revoked.includes(url), last))
  assert.ok(await page.locator('#switch-house-model').isHidden())
  await page.locator('#place [data-place=house]').click()
  await page.locator('#switch-house-model').click()
  await still.waitFor()
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Exterior')
  await page.evaluate(() => document.getElementById('relock').click())
  await page.locator('#workspace').waitFor({ state: 'detached' })
  assert.doesNotMatch(await page.content(), /Map room|Private guide|Triangle study/)
  assert.equal((await post(origin, '/preview', { grant, id: 'place:home-inner' })).status, 403)
})

test('Home Hub: on-demand 3D, room and camera controls, device independence and context loss', browserOptions, async t => {
  const { page, click, requests } = await modelPage(t, { projector: projectorSource(assert.fail) })
  if (!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) return t.skip('WebGL 2 unavailable')
  const canvas = page.locator('#house-model canvas')
  await page.locator('#open-house-model').click()
  await canvas.waitFor()
  assert.ok(requests.includes('/three/three.module.js'))
  assert.equal(requests.at(-1), 'place:home-outer')
  await click('Rotate right')
  await click('Zoom in')
  await click('Pan mode')
  await click('Pan left')
  await click('Reset')
  assert.equal(await page.locator('.model-views [aria-pressed=true]').textContent(), 'Exterior')
  await click('Main floor')
  await canvas.waitFor()
  await page.getByLabel('Full walls').check()
  await page.locator('.model-pins button').first().click()
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Map room')
  await click('Plan')
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Map room')
  await canvas.press('Home')
  const badges = page.locator('.model-pins button')
  const before = await badges.last().boundingBox()
  await canvas.press('ArrowLeft')
  await page.waitForFunction(x => document.querySelector('.model-pins button:last-child').getBoundingClientRect().x !== x, before.x)
  await canvas.press('+')
  await click('Reset')
  await page.getByLabel('Room numbers').uncheck()
  const rect = await canvas.boundingBox()
  await canvas.click({ position: { x: rect.width * .57, y: rect.height / 2 } })
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Hidden <em>studio</em>')
  await click('All rooms')
  assert.equal(requests.filter(id => id === 'place:home-inner').length, 1)
  await page.setViewportSize({ width: 320, height: 680 })
  await click('Main floor')
  assert.ok(await page.locator('.model-navigation').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await canvas.evaluate(el => el.dispatchEvent(new Event('webglcontextlost')))
  await page.locator('.model-still').waitFor()
  assert.ok(await canvas.isHidden())
  assert.equal(requests.at(-1), 'place:home-floor')
  await page.locator('#switch-house-model').click()
  assert.equal(await page.locator('#house-model').innerHTML(), '')
  await page.locator('#house-board').getByRole('button', { name: /Projector remote/ }).waitFor()
  await page.locator('#switch-house-model').click()
  await canvas.waitFor()
  const handle = await canvas.elementHandle()
  await page.keyboard.press('Escape')
  await page.locator('#place').waitFor({ state: 'hidden' })
  assert.ok(await handle.evaluate(el => el.getContext('webgl2').isContextLost()))
  assert.equal(await page.locator('#house-model').innerHTML(), '')
})

test('Home Hub: property changes, close and lock abort a pending study and ignore a late guide', browserOptions, async t => {
  const { page } = await modelPage(t, {}, page => page.addInitScript(() => {
    const original = window.fetch
    window.fetch = async (url, init) => {
      const reply = await original(url, init)
      if (url !== '/preview' || JSON.parse(init.body).id !== 'place:home-guide') return reply
      const copy = new Response(await reply.arrayBuffer())
      await new Promise(resolve => { window.held = { signal: init.signal, resolve } })
      return copy
    }
  }))
  for (const action of ['switch', 'close', 'lock']) {
    await page.locator('#open-house-model').click()
    await page.waitForFunction(() => window.held !== undefined)
    if (action === 'switch') await page.locator('#place [data-place=cabin]').click()
    if (action === 'close') await page.keyboard.press('Escape')
    if (action === 'lock') await page.evaluate(() => document.getElementById('relock').click())
    assert.ok(await page.evaluate(() => {
      const { resolve, signal } = window.held
      delete window.held
      resolve()
      return signal.aborted
    }))
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
    assert.equal(await page.locator('.model-rooms, #house-model canvas').count(), 0)
    if (action === 'switch') {
      await page.keyboard.press('Escape')
      await page.locator('#hub [data-place=house]').click()
    }
  }
})

test('Home Hub: the Orb opens the same study on private HTTPS with a separate grant', browserOptions, async t => {
  const { study, inner } = modelFixture(t)
  const local = await enrolledPage(t, { study })
  const { page, server, grant, snapshot } = await enrolledPage(t, { study, tailnet })
  assert.deepEqual(snapshot.places.house.model, local.snapshot.places.house.model)
  const id = study.model.inner.id
  const preview = (token, origin = remote) =>
    forward(server, new URL(remote).host, '/preview', JSON.stringify({ id, grant: token }), origin)
  assert.equal((await preview(local.grant)).status, 403)
  assert.equal((await preview(grant, local.origin)).status, 403)
  assert.equal((await post(local.origin, '/preview', { grant, id })).status, 403)
  const file = await preview(grant)
  assert.equal(file.status, 200)
  assert.equal(file.headers['content-encoding'], 'gzip')
  assert.deepEqual(gunzipSync(file.body), inner)
  await page.locator('#open-house-model').waitFor()
  await page.keyboard.press('Control+k')
  await page.locator('#jump').fill('Explore in 3D')
  await page.locator('#jump').press('Enter')
  await page.locator('#house-model .model-rooms button').first().click()
  await page.locator('.model-loading').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.model-selection strong').textContent(), 'Map room')
  await page.keyboard.press('Escape')
  await page.locator('#place').waitFor({ state: 'hidden' })
  const locked = page.waitForResponse(res => res.url() === remote + '/lock')
  await page.locator('#relock').click()
  await locked
  assert.equal((await preview(grant)).status, 403)
  assert.equal((await post(local.origin, '/preview', { id, grant: local.grant })).status, 200)
  await page.unrouteAll({ behavior: 'wait' })
})

test('Home: cutaways blend the matching exterior and clear both layers when switching places', browserOptions, async t => {
  const views = projection => Object.fromEntries(['outer', 'upper', 'lower'].map(level =>
    [level, { id: `fixture:${projection}-${level}`, type: 'image/png' }]))
  const { page, click } = await homePage(t, {}, data => {
    data.places.cabin.views = { angle: views('angle'), plan: views('plan') }
  })
  const painted = (selector, asset) => page.locator(`${selector}[data-asset="fixture:${asset}"][src]`)
    .evaluate(async img => { await img.decode(); return img.src })
  const exterior = await painted('#expand-place img', 'angle-outer')
  await page.locator('#expand-place').click()
  assert.equal(await painted('#structure', 'angle-outer'), exterior)
  assert.ok(await page.locator('#xray').isHidden())
  await click('Upper level')
  await painted('#structure', 'angle-upper')
  assert.equal(await painted('#outline', 'angle-outer'), exterior)
  await page.locator('#shell-opacity').press('End')
  assert.equal(await page.locator('#outline').evaluate(img => getComputedStyle(img).opacity), '1')
  await click('Top down')
  await painted('#structure', 'plan-upper')
  assert.notEqual(await painted('#outline', 'plan-outer'), exterior)
  await click('Lower level')
  await painted('#structure', 'plan-lower')
  await click('Angled')
  await painted('#structure', 'angle-lower')
  await page.locator('#place [data-place=house]').click()
  assert.equal(await page.locator('#structure[src], #outline[src], #expand-place img[src]').count(), 0)
  assert.ok(await page.locator('#xray').isHidden())
  await click('Close place')
  await click('Lock')
  assert.equal(await page.evaluate(async url => {
    const img = new Image()
    img.src = url
    return img.decode().then(() => true, () => false)
  }, exterior), false)
})

test('all containers are searchable, grouped and refreshable independently of registry evidence', browserOptions, async t => {
  let called = 0
  const containers = async () => {
    if (++called > 1) throw new Error('sensitive diagnostic')
    return { checked: Date.now(), containers: [
      { id: 'a1', group: 'alpha', service: 'web', name: 'demo-web', image: 'server', ports: '8000/tcp', state: 'running', status: 'Up' },
      { id: 'b2', group: '', service: '', name: 'example-db', image: 'db', ports: '', state: 'exited', status: 'Exited (0)' },
    ] }
  }
  const { page, click, origin, grant } = await enrolledPage(t, { containers })
  const shortcut = page.locator('#open-containers')
  await shortcut.focus()
  for (const [width, parent] of [[540, '.overview'], [541, 'nav']]) {
    await page.setViewportSize({ width, height: 800 })
    await page.locator(`${parent} #open-containers`).waitFor()
    assert.ok(await shortcut.evaluate(link => link === document.activeElement))
  }
  assert.equal(called, 0)
  await shortcut.press('Enter')
  await page.getByText(/2 of 2 containers/).waitFor()
  assert.equal(await page.locator('.container-entry').count(), 2)
  assert.equal(await page.locator('#inventory h3').count(), 2)
  await page.getByRole('searchbox').fill('8000')
  assert.equal(await page.locator('.container-entry strong').first().textContent(), 'demo-web')
  await page.getByRole('searchbox').clear()
  await page.getByLabel('Container state').selectOption('exited')
  assert.equal(await page.locator('.container-entry').count(), 1)
  await click('Refresh')
  await page.getByText(/Showing the previous check/).waitFor()
  assert.doesNotMatch(await page.content(), /sensitive diagnostic/)
  await page.setViewportSize({ width: 320, height: 700 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  await locked
  assert.equal((await post(origin, '/containers', { grant })).status, 403)
  assert.doesNotMatch(await page.content(), /demo-web|example-db/)
})

test('Locations: project guide paths stay separate from the Locations panel', browserOptions, async t => {
  const paths = ['guides/start.md', 'guides/run.md']
  const { page } = await homePage(t, {}, data => {
    data.projects.find(project => project.alias === 'bijou').locations = paths
  })
  await page.locator('#cards a[href="#project=bijou"]').click()
  await page.getByText('Show guide paths').click()
  await page.locator('#project-map').click()
  await page.locator('[data-lens=locations]').click()
  await page.locator('#explorer #locations').waitFor()
  assert.equal(await page.locator('#locations').count(), 1)
  assert.equal(await page.locator('#guide-paths').count(), 1)

  await page.locator('[data-lens=map]').click()
  await page.locator('#map-brief').getByText('Project details').click()
  const guides = page.locator('#project details#guide-paths')
  await guides.waitFor()
  assert.equal(await page.locator('#locations').count(), 0)
  assert.equal(await guides.evaluate(details => details.open), false)
  await guides.getByText('Show guide paths').click()
  assert.deepEqual(await guides.locator('code:visible').allTextContents(), paths)
})

test('Locations: a grant reads only the existing index and current project links', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, origin, grant, click } = await homePage(t, { library: { locations: library.locations } })
  const request = extra => post(origin, '/library', { view: 'locations', grant, ...extra })
  assert.deepEqual(await (await request()).json(), { checked: 0 })
  assert.equal(library.checked(), undefined)
  assert.equal((await request({ refresh: true })).status, 404)
  assert.equal((await request({ alias: 'not-permitted' })).status, 404)
  assert.equal((await request({ grant: 'wrong' })).status, 403)
  const { items, checked } = await library.list({ view: 'files' })
  const reply = await request({ alias: 'bijou' })
  assert.equal(reply.headers.get('x-library-checked'), String(checked))
  assert.equal(reply.headers.get('cache-control'), 'no-store')
  const result = await reply.json()
  assert.equal(result.total, 10)
  assert.equal(result.count, 3)
  assert.equal(result.revision, 0)
  assert.doesNotMatch(JSON.stringify(result), /"stamp"|"key"|[a-f0-9]{64}/)
  assert.ok(result.items.every(row => items.some(i => i.id === row.id)))
  await page.evaluate(() => { location.hash = '#explore/locations' })
  await page.locator('.loc-matrix').waitFor()
  await click('Lock')
  assert.equal((await request()).status, 403)
})

test('Locations: an unavailable folder makes linked project counts partial without exposing Mac rows to Gather',
  browserOptions, async t => {
    const { home, library } = sampleMac(t)
    rmSync(join(home, 'GitHub/MatterKeep/Guide/public-site/Logo.svg'))
    const { origin, grant } = await homePage(t, { library })
    const { items: [file] } = await library.list({ view: 'files', query: 'Field notes' })
    const display = { role: 'proof', version: '', note: '', featured: false, relations: [],
      projects: [{ to: 'landing', kind: 'uses', reason: 'Private link' }] }
    assert.equal((await post(origin, '/universe', { action: 'file', grant, revision: 0, id: file.id, display })).status, 200)
    async function coverage() {
      const result = await (await post(origin, '/library', { view: 'locations', grant, countsOnly: true })).json()
      assert.equal(result.revision, 1)
      assert.deepEqual(Object.keys(result).sort(), ['checked', 'counts', 'incomplete', 'linked', 'revision', 'roots', 'total'])
      assert.doesNotMatch(JSON.stringify(result), /Field notes|Private link|Camera\.png|[a-f0-9]{64}/)
      assert.ok(!JSON.stringify(result).includes(file.id))
      return result.counts
    }
    assert.deepEqual((await coverage()).landing, { count: 1, incomplete: false })
    rmSync(join(home, 'Documents'), { recursive: true })
    await library.list({ view: 'coverage', refresh: true })
    const counts = await coverage()
    assert.deepEqual(counts.landing, { count: 0, incomplete: true })
    assert.deepEqual(counts.design, { count: 1, incomplete: false })
  })

test('Locations: a session check retires expired or replaced Mac results without loading files or covers',
  browserOptions, async t => {
    const { library, home } = sampleMac(t)
    const inactive = createLibrary(home)
    let cache = library
    const { page, click, origin, grant } = await homePage(t, { library: {
      ...library, locations: (...args) => cache.locations(...args), checked: () => cache.checked(),
    } })
    await page.locator('#file-shortcuts button').first().waitFor()
    const fromAnotherTab = () => library.list({ view: 'files', query: 'Camera.png', refresh: true })
    const { items: [item] } = await fromAnotherTab()
    const saved = await post(origin, '/universe', { grant, action: 'project', revision: 0, alias: 'bijou',
      display: { accent: 'amber', start: 'files', purpose: 'Invitation', cover: item.id, relations: [] } })
    assert.equal(saved.status, 200)
    const seen = []
    page.on('request', req => {
      if (req.url().startsWith(origin + '/library')) seen.push(req.postDataJSON().view ?? 'preview')
    })
    await page.evaluate(() => { location.hash = '#explore=bijou/locations' })
    await page.getByRole('searchbox', { name: /Search Mac names/ }).fill('Camera.png')
    const file = page.locator('.loc-file')
    await file.locator('h2').getByText('Camera.png').waitFor()
    assert.ok(seen.length && seen.every(view => view === 'locations'))
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    await fromAnotherTab()
    await visibility(page, false)
    await file.getByText(/No replacement was selected/).waitFor()
    assert.equal(await file.locator('code').count(), 0)
    await page.locator('.loc-results button').click()
    assert.equal(await page.locator('.loc-left [role=status]').textContent(), '1 record · Page 1 of 1')
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    cache = inactive
    await visibility(page, false)
    await page.locator('.loc-scope').getByText(/No current Mac index/).waitFor()
    assert.equal(await page.locator('.loc-results button').count(), 0)
    assert.equal(await file.locator('code').count(), 0)
    assert.equal(seen.filter(view => view === 'preview').length, 2)
    assert.equal(cache.checked(), undefined)
    cache = library
    await fromAnotherTab()
    await visibility(page, false)
    await page.locator('.loc-results button').getByText('Camera.png', { exact: true }).waitFor()
    assert.equal(await file.locator('code').count(), 0)
    assert.equal(seen.filter(view => view === 'preview').length, 2)
  })

test('Locations: compare renamed files across projects, then clear checks when leaving Locations',
  browserOptions, async t => {
    const { library, write } = sampleMac(t)
    write('GitHub/InnerSanctum/experiments/lounge/party/Invitation.png', samplePNG)
    const { page, click } = await homePage(t, { library })
    await page.locator('#recent-files button').first().waitFor()
    await page.evaluate(() => { location.hash = '#explore=bijou/locations' })
    const result = name => page.locator('.loc-results button').getByText(name, { exact: true })
    const file = page.locator('.loc-file')
    await result('Camera.png').click()
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    const pending = Promise.withResolvers()
    await page.route('**/library', route => pending.resolve(route), { times: 1 })
    await page.getByRole('button', { name: /Subkey · This Mac/ }).click()
    const lookup = await pending.promise
    const resumed = page.waitForResponse(response => response.url().endsWith('/check'))
    await visibility(page, false)
    await (await resumed).finished()
    await lookup.continue()
    await result('Invitation.png').click()
    await click('Check bytes')
    await file.getByText('Verified match').waitFor()
    assert.match(await file.locator('.loc-peer code').first().textContent(), /Design\/Camera.png$/)
    await page.locator('[data-lens=progress]').click()
    await page.locator('.progress-row.current').waitFor()
    await page.locator('[data-lens=locations]').click()
    await file.getByText(/Bytes unchecked/).waitFor()
    assert.equal(await file.locator('h2').textContent(), 'Invitation.png')
    assert.equal(await file.locator('.loc-peer').count(), 0)
  })

test('Locations: an unavailable map cannot confirm an earlier check and X-Ray can restore the links',
  browserOptions, async t => {
    const { library } = sampleMac(t)
    const { page, click, launcher, origin, grant } = await homePage(t, { library })
    await page.locator('#recent-files button').first().waitFor()
    const map = join(dirname(launcher), 'universe.json')
    writeFileSync(map, '{}', { mode: 0o600 })
    await page.evaluate(() => { location.hash = '#explore=bijou/locations' })
    const camera = page.locator('.loc-results button').getByText('Camera.png', { exact: true })
    const file = page.locator('.loc-file')
    await page.locator('.loc-scope').getByText(/Project links unavailable/).waitFor()
    await camera.click()
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    await page.getByRole('button', { name: /All files · This Mac/ }).click()
    await page.getByText('All files · This Mac', { exact: true }).waitFor()
    await camera.click()
    assert.equal(await file.getByText('Check again').count(), 0)
    rmSync(map)
    const { items: [{ id }] } = await library.list({ view: 'files', query: 'Camera.png' })
    const display = { role: 'proof', version: '', note: '', featured: false, relations: [],
      projects: [{ to: 'subkey', kind: 'uses', reason: 'Recovered link' }] }
    assert.equal((await post(origin, '/universe', { action: 'file', grant, revision: 0, id, display })).status, 200)
    await file.getByText('File X-Ray').click()
    await page.locator('#file-xray').getByText('Recovered link').waitFor()
    await page.keyboard.press('Escape')
    await file.getByText(/Bijou · Subkey/).waitFor()
    assert.doesNotMatch(await page.locator('.loc-scope').textContent(), /Project links unavailable/)
  })

test('Locations: a newer passive revision prevents a delayed save from restoring a retired cover',
  browserOptions, async t => {
    const { library } = sampleMac(t)
    const { page, click, origin, grant } = await homePage(t, { library })
    await page.evaluate(() => { location.hash = '#explore=bijou' })
    await page.locator('#map-items button').filter({ hasText: 'Camera.png' }).click()
    await click('Use as project cover')
    await page.getByLabel('Purpose in the larger project').fill('Outdated purpose')
    const delay = Promise.withResolvers()
    await page.route('**/universe', async route => delay.resolve({ route, response: await route.fetch() }), { times: 1 })
    await click('Save details')
    const { route, response } = await delay.promise
    assert.equal((await response.json()).revision, 1)
    const reset = await post(origin, '/universe', { grant, alias: 'bijou', action: 'reset-project', revision: 1 })
    assert.equal((await reset.json()).revision, 2)
    await page.evaluate(() => { location.hash = '#explore=bijou/locations' })
    await page.locator('.loc-results button').first().waitFor()
    const thumbnails = []
    page.on('request', req => {
      if (req.url().endsWith('/library/preview') && req.postDataJSON().thumbnail) thumbnails.push(req.postDataJSON().id)
    })
    const map = page.waitForResponse(reply => reply.url().endsWith('/universe') && reply.request().postDataJSON().action === 'list')
    await route.fulfill({ response })
    assert.equal((await (await map).json()).revision, 2)
    assert.deepEqual(thumbnails, [])
    await page.locator('[data-lens=map]').click()
    await click('Edit map')
    assert.equal(await page.getByLabel('Purpose in the larger project').inputValue(), '')
    assert.equal(await page.getByLabel('Project cover', { exact: true }).inputValue(), '')
  })

test('Locations: X-Ray keeps the exact occurrence, shows project uses and retires stale checks',
  { ...browserOptions, timeout: 45_000 }, async t => {
    const { library, write, journal } = sampleMac(t)
    const path = write(`${journal}/Design/Exact.png`, samplePNG)
    utimesSync(path, 1000, 1000)
    // With the three existing files, keep a full last page of repeated names.
    for (let i = 0; i < 32; i++) utimesSync(write(`${journal}/Set ${i}/Exact.png`, `Different ${i}`), 1001, 1001)
    const { page, click, origin, grant } = await homePage(t, { library })
    await page.evaluate(() => { location.hash = '#explore=bijou' })
    await page.locator('#map-items button').first().waitFor()
    const listed = await library.list({ view: 'files', alias: 'bijou', query: 'design exact' })
    const { id } = listed.items[0]
    const display = { role: 'proof', version: '3', note: '', featured: false, relations: [],
      projects: [{ to: 'subkey', kind: 'requires', reason: 'Proof for another project' }] }
    assert.equal((await post(origin, '/universe', { action: 'file', grant, revision: 0, id, display })).status, 200)
    await page.locator('#map-filter').fill('design exact')
    await page.locator(`#map-items [data-record="${id}"]`).click()
    const xray = page.locator('#file-xray')
    await xray.getByText('Locations and copies').click()
    assert.equal(page.url(), origin + '/#explore=bijou/locations')
    const file = page.locator('.loc-file')
    const selected = page.locator('.loc-results [aria-pressed=true]')
    await file.getByText('Exact.png', { exact: true }).waitFor()
    assert.equal(await file.locator('.loc-path').textContent(), `~/${journal}/Design/Exact.png`)
    await file.getByRole('button', { name: 'Show more' }).press('Enter')
    await file.locator('.loc-peer:focus').waitFor()
    assert.equal(await file.locator('.loc-peer').count(), 11)
    assert.match(await selected.textContent(), /Design\/Exact.png/)
    assert.equal(await page.locator('.loc-matrix tbody tr').filter({ hasText: /Subkey/ }).locator('button').textContent(), '2')
    assert.ok(Number(await page.getByLabel('File page').inputValue()) >= 2)
    assert.ok(!(await file.innerText()).includes('Verified match'))
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    const hash = createHash('sha256').update(samplePNG).digest('hex')
    assert.match(await file.textContent(), new RegExp(hash))
    assert.ok(!page.url().includes(id))
    await file.getByText('File X-Ray').click()
    await xray.getByText('Proof for another project', { exact: true }).waitFor()
    await xray.getByText('Locations and copies').click()
    assert.match(await file.textContent(), new RegExp(hash))
    assert.equal((await post(origin, '/universe', { action: 'reset-file', grant, revision: 1, id })).status, 200)
    await click('Reload view')
    await file.getByText(/Bytes unchecked/).first().waitFor()
    assert.equal(await file.locator('.loc-path').textContent(), `~/${journal}/Design/Exact.png`)
    assert.doesNotMatch(await file.textContent(), new RegExp(hash))
    assert.equal(await page.locator('.loc-matrix tbody tr').filter({ hasText: /Subkey/ }).locator('button').textContent(), '1')
    await click('Check bytes')
    await file.getByText('Full file checked.').waitFor()
    rmSync(path)
    await click('Check again')
    await file.getByText(/Couldn’t verify/).waitFor()
    assert.ok(!(await file.textContent()).includes(hash))
    write(`${journal}/Design/Exact.png`, samplePNG)
    await library.list({ view: 'coverage', refresh: true })
    await click('Reload view')
    await file.getByText(/No replacement was selected/).waitFor()
    assert.equal(await selected.count(), 0)
    await page.locator('[data-lens=sources]').click()
    await page.locator('.source-cards a[href="#explore=bijou/locations"]').click()
    await file.getByText(/No replacement was selected/).waitFor()
    assert.equal(await selected.count(), 0)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Exact\.png/)
  })

test('Locations: saved lists, fresh Gather and Mac checks, grouping, private searches and removal',
  { ...browserOptions, timeout: 45_000 }, async t => {
    const { library } = sampleMac(t)
    const { page, click, origin, grant } = await homePage(t, { library })
    const digest = createHash('sha256').update(samplePNG).digest('hex')
    const name = 'Private-snapshot.png'
    const ledger = writePhotoInventory([{ id: randomUUID(), label: 'Trial-drive', kind: 'folder',
      added: '2025-11-12T12:34:00Z', items: [{ id: randomUUID(), path: `Saved/${name}`, name,
        size: samplePNG.length, modified: null, meta: {}, favorite: false, sha256: digest }] }])
    const lines = ledger.trim().split('\n').map(JSON.parse)
    Object.assign(lines.at(-1), { attached: true, checkedAt: '2026-11-01T12:00:00Z', projects: ['bijou'], local: true })
    const saved = { name: 'photos.jsonl', mimeType: 'text/plain', buffer: Buffer.from(lines.map(row => JSON.stringify(row)).join('\n')) }
    const calls = []
    page.on('request', req => calls.push(req.url() + (req.postData() ?? '')))
    await page.evaluate(() => { location.hash = '#photos=gather' })
    await page.locator('#gather-start').waitFor()
    await page.setInputFiles('#gather-ledger', saved)
    await page.locator('#gather-grid button').waitFor()
    await page.setInputFiles('#gather-files', { name: 'Chosen-elsewhere.png', mimeType: 'image/png', buffer: samplePNG })
    await click('Add to view')
    await page.locator('#gather-check:enabled').click()
    await click('Check files')
    await page.locator('#gather-message').getByText(/Checked 1 of 1/).waitFor()
    await page.locator('#gather-locations').click()
    const file = page.locator('.loc-file')
    await file.getByText('Saved match').waitFor()
    assert.equal(await file.getByText('Verified match').count(), 0)
    assert.match(await file.textContent(), /Unassigned/)
    await click('Find offline')
    const search = page.getByRole('searchbox', { name: 'Search names and paths in this tab' })
    await search.fill('unique-private-search')
    await page.locator('#locations').getByText(/No records in this view/).waitFor()
    await search.fill('private-snapshot')
    await file.getByText('Private-snapshot.png', { exact: true }).waitFor()
    assert.equal(await page.locator('.loc-results button').count(), 1)
    assert.equal(await file.getByRole('button', { name: 'Check bytes' }).count(), 0)
    await page.locator('.loc-matrix tbody tr:first-child button').nth(1).press('Enter')
    await page.locator('.loc-scope summary').click()
    await page.locator('.loc-choices input').first().check()
    await page.locator('.loc-choices input').nth(1).check()
    await click('Apply to this tab')
    assert.equal(await page.locator('.loc-matrix tbody tr').nth(1).locator('button').nth(1).textContent(), '1')
    assert.equal(await page.locator('.loc-matrix tbody tr').nth(2).locator('button').nth(1).textContent(), '1')
    assert.match(await page.locator('#locations > .loc-line').textContent(), /12 records/)
    await page.getByLabel('File source').selectOption('mac')
    await page.getByRole('searchbox', { name: /Search Mac names/ }).fill('Camera.png')
    await file.getByText('Camera.png', { exact: true }).waitFor()
    await click('Check bytes')
    await file.getByText('Verified match').waitFor()
    await file.getByText('Saved match').waitFor()
    assert.equal(await file.locator('[data-match=historical]').count(), 1)
    assert.equal(await file.locator('[data-match=verified]').count(), 1)
    for (const width of [1440, 936, 768, 430, 375, 320]) {
      await page.setViewportSize({ width, height: 740 })
      assert.ok(await page.evaluate(() => ['#explorer', '.explore-views', '#locations', '.loc-matrix', '.loc-file']
        .every(s => document.querySelector(s).scrollWidth <= document.querySelector(s).clientWidth + 1)), `width ${width}`)
    }
    await page.locator('.loc-results button').press('Enter')
    await page.locator('.loc-file:focus').waitFor()
    await page.getByRole('button', { name: 'Back to files' }).press('Enter')
    await page.locator('.loc-results button:focus').waitFor()
    // Editing a Gather filter during a reload must not restore a Mac
    // match without rechecking its map revision. Only the filter is local.
    await page.getByLabel('File source').selectOption('gather')
    await page.locator('.loc-results button').getByText('Chosen-elsewhere.png', { exact: true }).click()
    await file.getByText('Verified match').waitFor()
    const change = await post(origin, '/universe', { grant, alias: 'bijou', action: 'project', revision: 0,
      display: { accent: 'amber', start: 'files', purpose: 'Updated elsewhere', cover: '', relations: [] } })
    assert.equal(change.status, 200)
    const held = Promise.withResolvers()
    await page.route('**/library', route => held.resolve(route), { times: 1 })
    await click('Reload view')
    const refreshing = await held.promise
    await search.fill('chosen-elsewhere')
    await refreshing.continue()
    await file.getByText('Saved match').waitFor()
    assert.equal(await file.locator('[data-match=verified]').count(), 0)
    assert.equal(page.url(), origin + '/#explore/locations')
    const history = await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage]))
    const sensitive = /private-snapshot|unique-private-search|trial-drive|chosen-elsewhere/i
    assert.doesNotMatch(history, sensitive)
    assert.doesNotMatch(calls.join('\n'), sensitive)
    assert.ok(calls.every(call => !call.includes(digest)))
    const locationLinks = page.locator('#locations > .loc-line')
    assert.equal(await locationLinks.getByRole('link', { name: 'Photo review' }).getAttribute('href'), '#photos=review')
    await locationLinks.getByRole('link', { name: 'Gather photos' }).click()
    await click('Clear all')
    await click('Clear view')
    await page.locator('#gather-locations').click()
    await page.locator('.loc-matrix').waitFor()
    assert.doesNotMatch(await page.content(), sensitive)
    await locationLinks.getByRole('link', { name: 'Gather photos' }).click()
    await page.locator('#gather-start').waitFor()
    await page.setInputFiles('#gather-ledger', saved)
    await page.locator('#gather-grid button').waitFor()
    await page.locator('#gather-locations').click()
    await file.getByText('Unassigned').waitFor()
    await click('Lock')
    assert.doesNotMatch(await page.content(), sensitive)
  })

test('Locations: a late preview cannot survive cancellation, departure or revocation', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, click, origin, grant } = await homePage(t, { library })
  const find = async () => {
    await page.evaluate(() => { location.hash = '#explore=bijou/locations' })
    await page.getByRole('searchbox', { name: /Search Mac names/ }).fill('Camera.png')
    await page.locator('.loc-file h2').getByText('Camera.png').waitFor()
  }
  const hold = async () => {
    const received = Promise.withResolvers()
    await page.route('**/library/preview', route => received.resolve(route), { times: 1 })
    await click('Check bytes')
    const active = await received.promise
    return () => active.fulfill({ contentType: 'image/png', body: samplePNG })
  }
  await find()
  const first = await hold()
  await click('Cancel check')
  await first()
  await page.locator('.loc-file').getByText('Check cancelled.').waitFor()
  const second = await hold()
  await page.locator('[data-lens=progress]').click()
  await page.locator('.progress-row.current').waitFor()
  await second()
  await find()
  const last = await hold()
  assert.equal((await post(origin, '/lock', { grant })).status, 204)
  await click('Reload view')
  await page.locator('#gate').waitFor()
  await last()
  assert.equal(await page.locator('#locations').count(), 0)
  assert.doesNotMatch(await page.content(), /Camera\.png|Full file checked/)
})

function weatherFixture() {
  const checked = Date.UTC(2026, 0, 31, 15, 12)
  function location(area, station, temperature) {
    return {
      area, station, airport: 'Test field',
      observed: { time: checked - 600000, temperature, humidity: 50, wind: 0, dewpoint: null },
      forecastAt: checked, hours: Array.from({ length: 24 }, (_, i) => ({
        time: checked - 720000 + i * 3600000, temperature: temperature + i + 1, chance: i * 3, pressure: 1031 - i,
      })),
    }
  }
  return { checked, house: location('Test city', 'KABC', 72), cabin: location('Test lake', 'KDEF', -9) }
}

test('Home: station readings, synchronized forecasts, opt-in traffic and stale checks before drill-down', browserOptions, async t => {
  let samples = 0, lists = 0, checks = 0
  const networkDevices = async () => {
    lists++
    return { checked: Date.now(), devices: [
      { name: 'Demo thermostat', status: 'on', connection: 'Wi-Fi', address: '192.0.2.1' },
      { name: 'Demo printer', status: 'off', connection: 'Ethernet' },
    ] }
  }
  networkDevices.internet = () => {
    samples++
    return { checked: Date.now(), rows: [{ sending: 125000, receiving: 8250000 }] }
  }
  networkDevices.lan = () => ({ checked: Date.now(), rows: [
    { label: '192.0.2.1', sending: 5000, receiving: 20000 },
    { label: 'Ethernet Port 2', sending: 14000, receiving: 0 },
  ] })
  const routeHealth = () => {
    checks++
    return { readAt: Date.now(), checks: [
      { name: 'Route A', state: 'stale' }, { name: 'Route B', state: 'up' },
    ] }
  }
  const tasks = () => ({ status: 200, result: { items: [
    { id: 'personal:1234567', title: 'Check the family tree', status: 'Pending' },
    { id: 'work:1234568', title: 'Genealogy project', status: 'Pending' },
    { id: 'personal:1234569', title: 'Genealogy archive', status: 'Completed' },
  ], order: { ids: [] }, unavailable: [], writable: [] } })
  const { page, click, grant, origin } = await homePage(t, { networkDevices, routeHealth, tasks, weather: weatherFixture,
    gramps: () => ({ address: 'http://127.0.0.1:5055/' }) })
  assert.equal((await post(origin, '/weather', { grant, latitude: 0 })).status, 400)
  const home = page.locator('#home-systems')
  const mode = name => home.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await home.getByText(/1 on .* 2 known/).waitFor()
  assert.equal(lists, 1)
  await page.setViewportSize({ width: 320, height: 740 })
  await mode('Conditions')
  await home.getByText('NWS · Test field (KABC)').waitFor()
  assert.doesNotMatch(await home.textContent(), /Simulated weather|Winter day|Utility room/)
  const slider = home.getByLabel('Weather hour')
  await slider.press('ArrowRight')
  await mode('Cabin')
  assert.match(await slider.getAttribute('aria-valuetext'), /10 AM CST · -7°F · 3% precip\. · 1030 hPa/)
  assert.ok(await home.getByText('-9°F', { exact: true }).isVisible())
  assert.match(await home.locator('.weather-dial').innerText(), /at this hour · 74°F/)
  assert.equal(await home.locator('.weather-dial svg rect').count(), 24)
  assert.doesNotMatch(await home.locator('.weather-dial svg').evaluate(e => e.innerHTML), /NaN|Infinity/)
  const fits = () => home.evaluate(node => node.scrollWidth <= node.clientWidth + 1)
  assert.ok(await fits())
  await mode('Traffic')
  assert.equal(samples, 0)
  await home.getByText(/Possible IoT ·/).first().waitFor()
  assert.equal(await home.locator('.system-lane .smart').count(), 1)
  await mode('Start live traffic')
  await home.getByText(/Download · 8.25 Mbps/).waitFor()
  const first = home.locator('.system-rates strong').first()
  assert.match(await first.innerText(), /Demo thermostat/)
  await home.getByLabel('Rank traffic by').selectOption('sending')
  assert.match(await first.innerText(), /Ethernet Port 2/)
  assert.ok(await fits())
  assert.equal(checks, 0)
  await mode('Services')
  await home.getByText('Route A · stale').waitFor()
  assert.equal(checks, 1)
  await home.locator('summary').filter({ hasText: 'Monitored routes' }).click()
  await home.getByText('Route B', { exact: true }).waitFor()
  assert.ok(await fits())
  await mode('Traffic')
  assert.ok(await home.getByRole('button', { name: 'Start live traffic' }).isVisible())
  assert.equal(samples, 1)
  await mode('Genealogy')
  await home.getByRole('heading', { name: 'Verified Wisconsin' }).waitFor()
  await home.getByText('Check the family tree').waitFor()
  assert.doesNotMatch(await home.textContent(), /Genealogy (project|archive)/)
  assert.ok(await fits())
  await home.getByRole('link', { name: /Gramps Web status/ }).click()
  await page.getByRole('link', { name: 'Open Gramps Web' }).waitFor()
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Verified Wisconsin|Demo thermostat|Route A|Test lake/)
})

test('Home: weather refresh follows visible Home and handles partial or unavailable sources', browserOptions, async t => {
  let reads = 0
  const weather = async () => {
    reads++
    if (reads === 2) throw new Error('Provider diagnostic')
    const sample = weatherFixture()
    sample.house.observed = null
    sample.house.hours = []
    sample.cabin.observed.stale = true
    return sample
  }
  const { page, click } = await homePage(t, { weather })
  const home = page.locator('#home-systems')
  await home.getByText(/House —/).waitFor()
  await page.evaluate(() => { location.hash = 'conditions' })
  await home.getByText(/Hourly forecast unavailable/).waitFor()
  await home.getByText(/Station observation unavailable/).waitFor()
  await home.getByRole('button', { name: /^Cabin/ }).click()
  await home.getByText(/Previous reading/).waitFor()
  await click('Refresh weather')
  await home.getByText(/Refresh failed · Showing previous/).waitFor()
  assert.doesNotMatch(await home.innerText(), /Provider diagnostic|Simulated/)
  await page.evaluate(() => { location.hash = 'connections' })
  await page.locator('#connections-title').waitFor()
  await visibility(page, true)
  await visibility(page, false)
  assert.equal(reads, 2)
  await page.locator('#go-home').click()
  await home.getByText(/Checked Sat/).waitFor()
  assert.equal(reads, 3)
})

const treeFixture = () => ({
  checked: Date.now(), home: 2, sources: 2, citations: 12,
  people: ['Reed, Ada', 'Reed, Ján', 'June Reed', 'May Reed', 'Wren Hill', 'Child Hill', 'Robin Doe']
    .map((name, i) => ({ id: `I001${i}`, name, birth: { type: 'Birth', date: `about ${1850 + i * 10}` } })),
  families: [{ parents: [0, 1], children: [2, 3] }, { parents: [2, 4], children: [5] }, { parents: [6], children: [0] }],
})

test('Home: Gramps sign-in is manual, branch navigation and search stay in the tab and closing clears the tree', browserOptions, async t => {
  let reads = 0
  const genealogy = async credentials => {
    assert.deepEqual(credentials, { username: 'test', password: 'fixture-only' })
    return ++reads === 1 ? { error: 'login' } : treeFixture()
  }
  const { page, click, origin, grant } = await homePage(t, { genealogy, gramps: () => ({ address: 'http://127.0.0.1:5055/' }) })
  for (const invalid of [{}, { username: 'test' }, { username: 'test', password: 'x', path: 'people' }, { username: '  ', password: 'z' }]) {
    assert.equal((await post(origin, '/genealogy', { grant, ...invalid })).status, 400)
  }
  await page.setViewportSize({ width: 320, height: 720 })
  await page.evaluate(() => { location.hash = 'genealogy' })
  const home = page.locator('#home-systems')
  await home.getByLabel('Gramps username').waitFor()
  assert.equal(reads, 0)
  const login = async () => {
    await home.getByLabel('Gramps username').fill('test')
    await home.getByLabel('Gramps password').fill('fixture-only')
    await click('Sign in to Gramps')
  }
  await login()
  await home.getByText(/Gramps could not sign you in/).waitFor()
  assert.equal(await home.getByLabel('Gramps password').inputValue(), '')
  await login()
  const selected = home.locator('.tree-focus')
  await selected.getByText('June Reed').waitFor()
  assert.match(await selected.innerText(), /Birth: about 1870/)
  assert.equal(await selected.locator('span').textContent(), 'JR')
  assert.match(await home.locator('.tree-pair .tree-pair').textContent(), /GrandparentRobin Doe/)
  assert.equal(await home.locator('.tree-related .tree-person strong').textContent(), 'May Reed')
  assert.equal(await home.locator('.tree-children strong').textContent(), 'Child Hill')
  assert.equal(await home.locator('.tree-totals strong').last().textContent(), '12')
  assert.ok(await home.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  await home.getByRole('button', { name: /Reed, Ada/ }).click()
  await selected.getByText('Reed, Ada').waitFor()
  await home.getByRole('button', { name: /Robin Doe/ }).click()
  await selected.getByText('Robin Doe').waitFor()
  await click('← Previous person')
  await selected.getByText('Reed, Ada').waitFor()
  await click('Starting person')
  await selected.getByText('June Reed').waitFor()
  await home.getByRole('searchbox').fill('jan reed')
  await home.locator('.tree-results button').click()
  await selected.getByText('Reed, Ján').waitFor()
  await home.getByRole('searchbox').fill('I0014')
  await home.locator('.tree-results button').click()
  await selected.getByText('Wren Hill').waitFor()
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])),
    /fixture-only|Reed|Wren|I0014/)
  assert.equal(reads, 2)
  await click('Close tree')
  assert.doesNotMatch(await page.content(), /June Reed|fixture-only/)
  assert.equal(await home.locator('.tree-related, .tree-totals').evaluateAll(items => items.every(item => !item.childElementCount)), true)
  await login()
  await selected.getByText('June Reed').waitFor()
  await click('Lock')
  assert.doesNotMatch(await page.content(), /June Reed|Verified Wisconsin|fixture-only/)
})

test('Home: Gramps opens automatically on selection with a saved sign-in, shared with remembered HTTPS and removable from either dashboard', browserOptions, async t => {
  const events = []
  let value = null, now = Date.now()
  const genealogy = genealogySource({
    now: () => now += 2000,
    keychain: {
      async has() { events.push('status'); return !!value },
      async add(item) { events.push('save'); value = item },
      async read() { events.push('read'); return value },
      async remove() { events.push('remove'); value = null },
    },
    transport: async (url, options) => {
      if (url.endsWith('/token/')) {
        events.push('auth')
        assert.deepEqual(JSON.parse(options.body), { username: 'mock-viewer', password: 'fixture-only' })
        return Response.json({ access_token: 'hidden-token' })
      }
      if (url.endsWith('/metadata/')) return Response.json({
        database: { name: 'Verified Wisconsin' }, object_counts: { people: 1, families: 0 },
      })
      assert.ok(url.includes('/people/'))
      return Response.json([{ handle: 'secret-handle', profile: { name_display: 'June Reed' } }])
    },
  })
  const local = await homePage(t, { genealogy })
  for (const invalid of [{ action: 'forget' }, { action: 'forget', confirm: 'true' }, { action: 'status', password: 'x' },
    { action: 'open', path: 'other' }, { action: 'save' }, { username: 'test', password: 'x', remember: 1 },
    { username: 'test', password: 'x', action: 'open' }]) {
    assert.equal((await post(local.origin, '/genealogy', { grant: local.grant, ...invalid })).status, 400)
  }
  for (const fields of [{ action: 'status' }, { action: 'open' }, { action: 'forget', confirm: true }]) {
    assert.equal((await post(local.origin, '/genealogy', fields)).status, 403)
    assert.equal((await post(local.origin, '/genealogy', { grant: local.grant, ...fields }, remote)).status, 403)
  }
  assert.deepEqual(events, [])
  await local.page.setViewportSize({ width: 320, height: 720 })
  await local.page.locator('.system-tree').click()
  const panel = local.page.locator('.system-genealogy')
  const remember = panel.getByRole('checkbox', { name: /Remember in Mac Keychain/ })
  assert.equal(await remember.isChecked(), false)
  assert.deepEqual(events.splice(0), ['status'])
  assert.match(await panel.innerText(), /including remembered browsers/)
  assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  await panel.getByLabel('Gramps username').fill('mock-viewer')
  await panel.getByLabel('Gramps password').fill('fixture-only')
  await remember.check()
  const signIn = local.page.waitForResponse(res => res.url().endsWith('/genealogy'))
  await local.click('Sign in to Gramps')
  const response = await signIn
  assert.equal(response.headers()['cache-control'], 'no-store')
  assert.doesNotMatch(await response.text(), /mock-viewer|fixture-only|hidden-token|secret-handle/)
  await panel.getByText(/Sign-in saved in Mac Keychain/).waitFor()
  assert.ok(value)
  assert.deepEqual(events.splice(0), ['auth', 'status', 'save'])
  await local.click('Close tree')
  assert.doesNotMatch(await local.page.content(), /mock-viewer|fixture-only|June Reed/)
  await local.click('Sign in once')
  assert.equal(await remember.isVisible(), false)
  assert.equal(await panel.getByLabel('Gramps username').inputValue(), '')
  await local.click('Use saved sign-in')
  await panel.getByText(/Signed in with Mac Keychain/).waitFor()
  assert.deepEqual(events.splice(0), ['read', 'auth'])
  await local.click('Close tree')
  await local.click('Forget sign-in')
  await panel.getByRole('button', { name: 'Cancel' }).click()
  assert.deepEqual(events, [])
  assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1))

  const { server, origin, launcher } = await fixture(t, { tailnet, genealogy })
  const page = await withAuthenticator(t)
  await simulateProxy(page, server)
  const click = name => page.getByRole('button', { name, exact: true }).click()
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  await click('Create passkey')
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  const ready = () => page.waitForFunction(() => {
    const posters = [...document.querySelectorAll('#cards a.tile img')]
    return posters.length === 11 && posters.every(image => image.naturalWidth > 0)
  })
  await ready()
  const resumed = page.waitForResponse(res => res.url().endsWith('/auth/finish'))
  await page.reload()
  const snapshot = await (await resumed).json()
  assert.ok(snapshot.remembered && snapshot.genealogyKeychain && !snapshot.gramps)
  assert.doesNotMatch(JSON.stringify(snapshot), /mock-viewer|fixture-only|hidden-token|June Reed/)
  await ready()
  assert.deepEqual(events, [])
  const opening = page.waitForResponse(res => res.url().endsWith('/genealogy') && res.request().postDataJSON().action === 'open')
  await page.locator('.system-tree').click()
  const opened = await opening
  assert.deepEqual(opened.request().postDataJSON(), { grant: snapshot.grant, action: 'open' })
  assert.equal(opened.headers()['cache-control'], 'no-store')
  assert.doesNotMatch(await opened.text(), /mock-viewer|fixture-only|hidden-token|secret-handle/)
  await page.locator('.tree-focus').getByText('June Reed').waitFor()
  assert.equal(await page.getByLabel('Gramps password').count(), 0)
  assert.deepEqual(events.splice(0), ['status', 'read', 'auth'])
  for (const tab of [page, local.page]) {
    const storage = await tab.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))
    assert.doesNotMatch(storage, /mock-viewer|fixture-only|hidden-token|June Reed/)
    assert.equal(storage.includes(value), false)
  }
  await click('Close tree')
  await click('Forget sign-in')
  await click('Forget on both dashboards')
  await page.getByText(/Saved sign-in removed/).waitFor()
  assert.equal(value, null)
  await local.click('Open my tree')
  await panel.getByText(/No saved sign-in/).waitFor()
  assert.equal(await remember.isChecked(), false)
  assert.deepEqual(events, ['remove', 'read'])
  await page.unrouteAll({ behavior: 'wait' })
  await page.close()
})

test('Home: Gramps opens from its local shortcut, keeps a closed or expired tree private and cancels a pending open', browserOptions, async t => {
  const actions = [], started = Promise.withResolvers(), stopped = Promise.withResolvers()
  let pending = false
  const genealogy = async ({ action }, signal) => {
    actions.push(action)
    if (action === 'status') return { saved: true }
    assert.equal(action, 'open')
    if (pending) {
      started.resolve()
      signal.addEventListener('abort', () => stopped.resolve(), { once: true })
      await stopped.promise
    }
    return treeFixture()
  }
  genealogy.supportsKeychain = true
  const { page, click } = await homePage(t, { genealogy, gramps: () => ({ address: 'http://127.0.0.1:5055/' }) })
  const tree = page.locator('.system-tree'), panel = page.locator('.system-genealogy')
  const shortcut = page.getByRole('link', { name: 'Open Genealogy' })
  const focus = panel.locator('.tree-focus')
  await page.evaluate(() => { location.hash = 'connection=gramps' })
  await shortcut.waitFor()
  assert.ok(await page.getByRole('link', { name: 'Open Gramps Web' }).isVisible())
  assert.deepEqual(actions, [])
  await shortcut.click()
  await focus.waitFor()
  await click('Whole tree')
  assert.equal(await panel.locator('.tree-map-person').count(), treeFixture().people.length)
  assert.deepEqual(actions.splice(0), ['status', 'open'])
  await click('Close tree')
  await page.getByRole('link', { name: /Gramps Web status/ }).click()
  await shortcut.waitFor()
  await page.locator('#go-home').click()
  await panel.getByRole('button', { name: 'Open my tree' }).waitFor()
  assert.equal(await focus.count(), 0)
  assert.deepEqual(actions, [])
  await tree.click()
  await tree.click()
  await focus.waitFor()
  await page.evaluate(() => {
    const now = Date.now
    try {
      // Keep the dashboard active while the tree's fixed lifetime elapses.
      Date.now = () => now() + 8 * 60_000
      document.dispatchEvent(new Event('scroll'))
      Date.now = () => now() + 16 * 60_000
      document.dispatchEvent(new Event('visibilitychange'))
    } finally { Date.now = now }
  })
  await panel.getByText(/Tree closed/).waitFor()
  assert.doesNotMatch(await page.content(), /June Reed|I0012/)
  assert.deepEqual(actions.splice(0), ['status', 'open'])
  pending = true
  await tree.click()
  await tree.click()
  await started.promise
  await tree.click()
  await stopped.promise
  assert.deepEqual(actions.splice(0), ['status', 'open'])
  assert.doesNotMatch(await panel.textContent(), /June Reed/)
  pending = false
  await tree.click()
  await focus.waitFor()
  await click('Lock')
  assert.doesNotMatch(await page.content(), /June Reed|Verified Wisconsin/)
  assert.deepEqual(actions, ['status', 'open'])
})

test('Home: Gramps keeps manual sign-in and retry available when Keychain or the saved account fails', browserOptions, async t => {
  const actions = []
  let available = false, rejected = true
  const genealogy = async ({ action, username, remember }) => {
    actions.push(action ?? 'manual')
    if (action === 'status') return available ? { saved: true } : { error: 'keychain' }
    if (action === 'open') return rejected ? { error: 'login' } : treeFixture()
    assert.equal(username, 'guest')
    assert.equal(remember, undefined)
    return treeFixture()
  }
  genealogy.supportsKeychain = true
  const { page, click } = await homePage(t, { genealogy })
  const panel = page.locator('.system-genealogy')
  await page.locator('.system-tree').click()
  await panel.getByText(/Couldn’t check Mac Keychain/).waitFor()
  assert.equal(await panel.getByRole('checkbox').count(), 0)
  available = true
  await click('Check Keychain')
  await panel.getByText(/Gramps rejected the saved sign-in/).waitFor()
  assert.equal(await panel.getByLabel('Gramps password').count(), 0)
  assert.deepEqual(actions.splice(0), ['status', 'status', 'open'])
  await click('Sign in once')
  await panel.getByLabel('Gramps username').fill('guest')
  await panel.getByLabel('Gramps password').fill('fixture-only')
  await click('Sign in to Gramps')
  await panel.locator('.tree-focus').waitFor()
  assert.doesNotMatch(await panel.innerText(), /Signed in with Mac Keychain/)
  await click('Close tree')
  rejected = false
  await click('Open my tree')
  await panel.getByText(/Signed in with Mac Keychain/).waitFor()
  assert.deepEqual(actions, ['manual', 'open'])
})

test('Home: verified ancestry starts with the private match and asks instead of guessing when ambiguous or missing', browserOptions, async t => {
  let starts = [2], reads = 0
  const genealogy = () => {
    reads++
    const result = { ...treeFixture(), starts, home: 4 }
    result.people[3].name = 'Reed, June'
    return result
  }
  const { page, click } = await homePage(t, { genealogy })
  await page.locator('.system-tree').click()
  const panel = page.locator('.system-genealogy')
  const focus = panel.locator('.tree-focus')
  const search = panel.getByRole('searchbox')
  const open = async () => {
    await panel.getByLabel('Gramps username').fill('viewer')
    await panel.getByLabel('Gramps password').fill('fixture-only')
    await click('Sign in to Gramps')
    await search.waitFor()
  }
  await open()
  assert.match(await focus.innerText(), /June Reed/)
  assert.ok(await focus.evaluate(e => e.getBoundingClientRect().bottom <= innerHeight + 1))
  assert.match(await panel.locator('.tree-depth').innerText(), /2 generations back\s+Browse 3 ancestors/)
  assert.equal(await panel.locator('.tree-research').isVisible(), false)
  await panel.locator('.tree-depth').click()
  await panel.locator('.tree-list button').click()
  assert.match(await focus.innerText(), /Robin Doe/)
  assert.deepEqual(await panel.locator('.tree-trail button').allTextContents(), ['June Reed', 'Reed, Ada'])
  await click('Back to me')
  assert.match(await focus.innerText(), /June Reed/)
  await click('Close tree')
  assert.equal(await panel.locator('.tree-research').isVisible(), true)
  assert.doesNotMatch(await page.content(), /June Reed|Robin Doe|I0012/)
  starts = [2, 3]
  await open()
  assert.equal(await focus.count(), 0)
  assert.equal(await panel.locator('.tree-results button').count(), 2)
  await panel.locator('.tree-results button').filter({ hasText: 'I0013' }).click()
  assert.match(await focus.innerText(), /Reed, June/)
  await click('Change start')
  await click('Cancel')
  assert.match(await focus.innerText(), /Reed, June/)
  await click('Close tree')
  starts = []
  await open()
  await panel.getByText(/No matching record is visible/).waitFor()
  assert.equal(await focus.count(), 0)
  await search.fill('I0012')
  await panel.locator('.tree-results button').press('Enter')
  assert.match(await focus.innerText(), /June Reed/)
  assert.equal(reads, 3)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /June Reed|Robin Doe|I0012/)
})

test('Home: a large tree keeps households separate, record counts legible and the last person searchable', browserOptions, async t => {
  const genealogy = () => ({
    checked: Date.now(), home: 0, sources: 2050, citations: 12540,
    people: Array.from({ length: 5000 }, (_, i) => ({ id: `I${i + 1}`, name: `Sample ${i + 1}` })),
    families: [
      { parents: [0, 1], children: [2, 3, 4, 5, 6] },
      { parents: [0, 7], children: [8, 9] },
      { parents: [0], children: [10] },
    ],
  })
  const { page, click } = await homePage(t, { genealogy })
  await page.locator('.system-tree').click()
  const user = page.getByLabel('Gramps username'), password = page.getByLabel('Gramps password')
  await user.fill('fixture')
  await password.fill('fixture-only')
  assert.equal((await user.boundingBox()).y, (await password.boundingBox()).y)
  await click('Sign in to Gramps')
  const panel = page.locator('.system-genealogy')
  await panel.locator('.tree-focus').waitFor()
  const groups = panel.locator('.tree-descendants > div')
  assert.deepEqual(await groups.evaluateAll(items => items.map(item => item.querySelectorAll('.tree-children button').length)), [5, 2, 1])
  for (const width of [1280, 820, 320]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    assert.ok(await panel.locator('.tree-totals strong').evaluateAll(items => items.every(item => item.getClientRects().length === 1)))
  }
  await panel.getByRole('searchbox').fill('I5000')
  await panel.locator('.tree-results button').click()
  await panel.locator('.tree-focus').getByText('Sample 5000', { exact: true }).waitFor()
  assert.equal(await groups.count(), 0)
})

test('Home: leaving the tree while signing in cancels the private read and clears the form', browserOptions, async t => {
  const started = Promise.withResolvers(), stopped = Promise.withResolvers()
  const genealogy = async (_, signal) => {
    started.resolve()
    signal.addEventListener('abort', () => stopped.resolve(), { once: true })
    await stopped.promise
    return treeFixture()
  }
  const { page, click } = await homePage(t, { genealogy })
  const tree = page.locator('.system-tree')
  await tree.click()
  await page.getByLabel('Gramps username').fill('fixture-user')
  await page.getByLabel('Gramps password').fill('fixture-only')
  await click('Sign in to Gramps')
  await started.promise
  await tree.click()
  await stopped.promise
  await tree.click()
  assert.equal(await page.getByLabel('Gramps username').inputValue(), '')
  assert.equal(await page.getByLabel('Gramps password').inputValue(), '')
  assert.doesNotMatch(await page.content(), /June Reed|fixture-only/)
})

for (const secure of [false, true]) test(`Network inventory: saved summary, components and access on ${secure ? 'private HTTPS' : 'localhost'}`,
  browserOptions, async t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-register-')))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const date = '2025-04-08'
    const sample = {
      schema: 1, access: 'both', gateway: { checked: Date.parse(date), devices: [
        { id: 'IF-001', name: 'Example Birch', status: 'on', address: '192.168.4.3', connection: 'Ethernet', role: 'Computer' },
        { id: 'IF-002', name: 'Example Alder', status: 'off', address: '', connection: 'Wi-Fi', role: 'Unidentified' },
      ] },
      equipment: ['Notebook', 'Offline disk', 'Example Birch', 'Speaker', 'Controller'].map((name, i) => ({
        name, model: `Model C-${i}`, role: 'Test equipment', date, source: 'Lab record',
      })),
      storage: [
        { name: 'Notebook', kind: 'studio', detail: 'Local SSD', date, next: 'Keep space free',
          volumes: [{ name: 'Main', total: 2 ** 41, free: 2 ** 37, use: 'Projects' }] },
        { name: 'Offline disk', kind: 'capsule', detail: 'Access blocked', date, next: 'Identify owner', volumes: [] },
      ],
      review: [{ name: 'Samples', date, bytes: 1234, detail: 'Hold for review' }],
      versions: [
        { asset: 'Example Birch', component: 'Boot firmware', basis: 'Installed', version: '4.11.5', source: 'Host check', date },
        { asset: 'Speaker', component: 'Firmware', basis: 'Historical', version: '7.5', source: 'Old inventory', date },
        { asset: 'Controller', component: 'OS', basis: 'Unknown', version: null, source: 'Unavailable', date },
      ],
      backups: [
        { name: 'Example copy', state: 'Local copy', date, evidence: 'Presence only', next: 'Test restore' },
        { name: 'Office laptop', state: 'Not configured', date, evidence: 'No target', next: 'Choose a disk' },
        { name: 'Old storage', state: 'Blocked', date, evidence: 'Disk unavailable', next: 'Confirm access' },
      ],
    }
    const file = join(root, 'network-inventory.json')
    const save = () => writeFileSync(file, JSON.stringify(sample), { mode: 0o600 })
    save()
    let live = 0, loads = 0
    const networkDevices = () => { live++; return { checked: Date.now(), devices: [] } }
    const networkInventory = networkInventorySource(root)
    const { page, server, origin, snapshot, grant, click } = await enrolledPage(t,
      { networkInventory, networkDevices, tailnet: secure ? tailnet : undefined }, async page => {
        if (secure) await page.setViewportSize({ width: 375, height: 820 })
        page.on('request', r => { if (r.url().endsWith('/network-inventory')) loads++ })
      })
    const send = (payload, source = origin) => forward(server, new URL(origin).host, '/network-inventory', JSON.stringify(payload), source)
    assert.equal((await send({})).status, 403)
    assert.equal((await send({ grant }, secure ? 'http://localhost:8765' : remote)).status, 403)
    assert.equal((await send({ grant, file: 'another.json' })).status, 400)
    const other = await fixture(t, { networkInventory, tailnet: secure ? undefined : tailnet })
    assert.equal((await forward(other.server, new URL(other.origin).host, '/network-inventory',
      JSON.stringify({ grant }), other.origin)).status, 403)
    assert.equal(snapshot.networkInventory.records, 2)
    assert.doesNotMatch(JSON.stringify(snapshot), /Example Birch|Example Alder|4\.11\.5|Example copy|Model C-2/)
    assert.equal(loads, 0)
    const summary = page.locator('#home-systems .system-inventory')
    await summary.getByText(/1 on \/ 2 records/).waitFor()
    assert.match(await summary.innerText(), /128.00 GiB Studio free/)
    assert.equal(await page.locator('.system-services a', { hasText: 'Saved storage' }).getAttribute('href'),
      '#connection=network-inventory&view=storage')
    assert.equal(await page.locator('.system-services a', { hasText: 'Component versions' }).getAttribute('href'),
      '#connection=network-inventory&view=versions')
    const response = page.waitForResponse(r => r.url() === origin + '/network-inventory')
    await summary.click()
    assert.equal((await response).headers()['cache-control'], 'no-store')
    assert.equal(await page.locator('#trail span').textContent(), 'Network inventory')
    const panel = page.locator('#asset-register')
    const tab = name => panel.getByRole('button', { name, exact: true }).click()
    const fits = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await panel.getByText('Capacity unknown', { exact: true }).waitFor()
    await panel.getByText('10% free or less', { exact: true }).waitFor()
    await fits()
    await panel.getByRole('button', { name: /Not configured.*Office laptop/ }).click()
    assert.equal(await panel.getByLabel('Recovery evidence').inputValue(), 'Not configured')
    await panel.getByText(/No target/).waitFor()
    assert.doesNotMatch(await panel.textContent(), /Presence only|Disk unavailable/)
    assert.equal(page.url(), origin + '/#connection=network-inventory&view=backups')
    await tab('Overview')
    await panel.getByRole('button', { name: /Blocked.*Old storage/ }).click()
    await panel.getByText(/Disk unavailable/).waitFor()
    assert.doesNotMatch(await panel.textContent(), /Presence only|No target/)
    await tab('Equipment')
    await panel.getByRole('searchbox').fill('Model C-2')
    await panel.getByText('1 of 5 equipment records').waitFor()
    await fits()
    await tab('Versions for Example Birch')
    await panel.getByText('1 of 3 component records').waitFor()
    assert.equal(await panel.getByLabel('Equipment name').inputValue(), 'Example Birch')
    assert.equal(page.url(), origin + '/#connection=network-inventory&view=versions')
    await tab('Interfaces')
    await panel.getByText('Example Birch', { exact: true }).waitFor()
    assert.equal(await panel.getByText('Example Alder').count(), 0)
    await panel.getByLabel('Saved gateway status').selectOption('')
    await panel.getByLabel('Likely role').selectOption('?')
    await panel.getByText('Example Alder', { exact: true }).waitFor()
    await panel.getByLabel('Likely role').selectOption('')
    await panel.getByRole('searchbox').fill('birch 192.168.')
    await panel.getByText(/1 of 2 saved records/).waitFor()
    assert.doesNotMatch(page.url(), /Birch|192\.168/i)
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])), /Birch|192\.168/i)
    await fits()
    await tab('Storage')
    await panel.getByText('128.00 GiB free').waitFor()
    await fits()
    await tab('Backups')
    await panel.getByLabel('Recovery evidence').selectOption('Local copy')
    await panel.getByText(/Presence only/).waitFor()
    await fits()
    await tab('Versions')
    await panel.getByText('4.11.5').waitFor()
    await panel.getByLabel('Version evidence').selectOption('Historical')
    await panel.getByText('Old inventory', { exact: true }).waitFor()
    assert.doesNotMatch(await panel.textContent(), /4\.11\.5/)
    await panel.getByLabel('Version evidence').selectOption('Unknown')
    const components = panel.getByRole('region', { name: 'Component versions' })
    await components.getByText('Controller', { exact: true }).waitFor()
    assert.equal(await components.getByRole('cell', { name: /Unknown$/ }).count(), 2)
    await fits()
    assert.deepEqual([live, loads], [1, 1])
    await tab('Overview')
    await panel.getByRole('link', { name: 'Live gateway' }).click()
    await page.getByRole('link', { name: 'Saved network inventory' }).click()
    await panel.getByText('Capacity unknown', { exact: true }).waitFor()
    assert.deepEqual([live, loads], [1, 2])
    await page.locator('#connections-back').click()
    await page.getByRole('searchbox', { name: 'Search connections' }).fill('firmware')
    await page.locator('#connection-results a[href="#connection=network-inventory"]').click()
    await tab('Interfaces')
    await page.locator('#go-home').click()
    assert.doesNotMatch(await page.content(), /Example Birch|Example Alder/)
    await page.locator('#palantir').click()
    await page.locator('#jump').fill('firmware')
    await page.locator('#jump').press('Enter')
    await panel.getByText('4.11.5').waitFor()
    assert.equal(page.url(), origin + '/#connection=network-inventory&view=versions')
    sample.versions[0].version = '4.11.6'
    save()
    await tab('Reload saved report')
    await panel.getByText('4.11.6').waitFor()
    if (secure) { sample.access = 'local'; save() } else chmodSync(file, 0o644)
    await tab('Reload saved report')
    await panel.getByText(/Saved inventory unavailable/).waitFor()
    assert.doesNotMatch(await page.content(), /Example Birch|Example Alder|4\.11\.6/)
    assert.equal((await send({ grant })).status, 404)
    assert.equal(live, 1)
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    assert.equal((await locked).status(), 204)
    assert.equal((await send({ grant })).status, 403)
    assert.equal(await page.locator('#asset-register, .system-inventory').count(), 0)
    const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    await click('Unlock with passkey')
    const blocked = await (await signed).json()
    assert.equal(blocked.networkInventory, undefined)
    assert.equal((await send({ grant: blocked.grant })).status, 404)
    await page.evaluate(() => { location.hash = 'connection=network-inventory&view=versions' })
    await page.getByText(/missing from the current catalog/).waitFor()
    assert.equal(await page.locator('#asset-register, .system-inventory').count(), 0)
    const finished = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    assert.equal((await finished).status(), 204)
    if (secure) await page.unrouteAll({ behavior: 'wait' })
  })

for (const secure of [false, true]) test(`Network inventory: remembered reload, exit, expiry and lock on ${secure ? 'private HTTPS' : 'localhost'}`,
  browserOptions, async t => {
    const report = {
      summary: { checked: Date.parse('2025-04-08'), records: 2, on: 1, space: [] },
      equipment: [], storage: [], backups: [], review: [], versions: [],
      devices: ['on', 'unknown'].map((status, i) => ({
        id: `IF-00${i + 1}`, name: 'Example Willow', status, address: '', connection: 'Other', role: 'Unidentified',
      })),
    }
    const { page, click, origin, server, grant, snapshot } = await enrolledPage(t,
      { networkInventory: () => report, tailnet: secure ? tailnet : undefined }, async page => {
        if (!secure) await page.setViewportSize({ width: 375, height: 820 })
      })
    const send = grant => forward(server, new URL(origin).host, '/network-inventory', JSON.stringify({ grant }), origin)
    assert.equal(snapshot.networkDevices, false)
    await page.evaluate(() => { location.hash = 'explore/sources' })
    await page.locator('#explore-alternative a[href="#connection=network-inventory"]').click()
    const panel = page.locator('#asset-register')
    await panel.getByRole('button', { name: /Active interfaces to identify/ }).click()
    assert.equal(await panel.getByLabel('Likely role').inputValue(), '?')
    await panel.getByLabel('Saved gateway status').selectOption('')
    await panel.getByLabel('Likely role').selectOption('*')
    await panel.getByText(/2 with repeated labels/).waitFor()
    assert.equal(await panel.getByText('Example Willow', { exact: true }).count(), 2)
    const expired = page.waitForResponse(res => res.url() === origin + '/lock')
    await page.evaluate(() => {
      const now = Date.now
      try {
        Date.now = () => now() + 16 * 60_000
        document.dispatchEvent(new Event('visibilitychange'))
      } finally { Date.now = now }
    })
    assert.equal((await expired).status(), 204)
    assert.equal((await send(grant)).status, 403)
    assert.doesNotMatch(await page.content(), /Example Willow/)

    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await page.locator('.system-inventory').click()
    await panel.getByRole('button', { name: 'Interfaces', exact: true }).click()
    await panel.getByRole('searchbox').fill('willow')
    const resumed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    await page.reload()
    const next = await (await resumed).json()
    assert.equal(next.remembered, true)
    await panel.getByText('Example Willow', { exact: true }).waitFor()
    assert.equal(await panel.getByRole('searchbox').inputValue(), '')
    assert.equal(await panel.getByRole('link', { name: 'Live gateway' }).count(), 0)
    // Hold one response in the tab after the server has released it. Leaving
    // the panel must cancel its reader and discard even a late completion.
    await page.evaluate(() => {
      const original = window.fetch
      window.fetch = async (...args) => {
        const response = await original(...args)
        if (args[0] !== '/network-inventory') return response
        window.fetch = original
        const transfer = Promise.withResolvers()
        window.pendingInventory = { signal: args[1].signal, finish: () => transfer.resolve(response) }
        return transfer.promise
      }
    })
    await panel.getByRole('button', { name: 'Reload saved report' }).click()
    await page.waitForFunction(() => window.pendingInventory)
    await page.locator('#go-home').click()
    assert.equal(await page.evaluate(() => {
      window.pendingInventory.finish()
      return window.pendingInventory.signal.aborted
    }), true)
    assert.equal(await panel.count(), 0)
    assert.doesNotMatch(await page.content(), /Example Willow/)
    await page.locator('.system-inventory').click()
    await panel.getByRole('button', { name: 'Interfaces', exact: true }).click()
    await panel.getByText('Example Willow', { exact: true }).waitFor()
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    assert.equal((await locked).status(), 204)
    assert.equal((await send(next.grant)).status, 403)
    assert.doesNotMatch(await page.content(), /Example Willow/)
    if (secure) await page.unrouteAll({ behavior: 'wait' })
  })

test('Network Devices live traffic is opt-in, authenticated and stops on navigation', browserOptions, async t => {
  let reads = 0
  const networkDevices = async () => ({ checked: Date.now(), devices: [
    { address: '192.0.2.1 / Demo tablet', status: 'on' },
  ] })
  networkDevices.internet = async () => {
    reads++
    return { checked: Date.now(), rows: [{ sending: 2000, receiving: 3500000 }] }
  }
  networkDevices.lan = async () => ({ checked: Date.now(), rows: [
    { label: '192.0.2.1', sending: 1000, receiving: 0 },
  ] })
  const { page, origin, grant } = await enrolledPage(t, { networkDevices })
  assert.equal((await post(origin, '/network-devices', { action: 'lan' })).status, 403)
  assert.equal((await post(origin, '/network-devices', { grant, action: 'internet', url: 'x' })).status, 400)
  await page.goto(origin + '/#connection=network-devices')
  const start = page.getByRole('button', { name: 'Start live traffic' })
  await page.getByText('1 of 1 interface · Checked', { exact: false }).waitFor()
  assert.equal(reads, 0)
  await start.click()
  await page.getByText('3.5 Mbps').waitFor()
  await page.getByRole('region', { name: 'Live traffic' }).getByText('Demo tablet · 192.0.2.1').waitFor()
  await page.evaluate(() => { location.hash = 'connections' })
  await page.getByRole('link', { name: /Network Devices/ }).click()
  await start.waitFor()
  assert.equal(reads, 1)
})

test('Network Devices checks on unlock and remembered reload, and keeps the snapshot on refresh failure', browserOptions, async t => {
  let checks = 0
  let unavailable = false
  const networkDevices = async () => {
    checks++
    if (unavailable) throw new Error('Private diagnostic')
    return { checked: Date.now(), devices: [
      { name: 'Demo Mac', status: 'on', connection: 'Ethernet', activity: 'Today' },
      { name: 'Demo Printer', status: 'off', connection: 'Wi-Fi', activity: 'Yesterday' },
    ] }
  }
  const { page, click, origin } = await enrolledPage(t, { networkDevices })
  await post(origin, '/network-devices', {}).then(response => assert.equal(response.status, 403))
  await page.goto(origin + '/#connections')
  await page.getByText('1 on · 2 interfaces', { exact: true }).waitFor()
  await page.getByRole('link', { name: /Network Devices/ }).click()
  const panel = page.locator('#network-inventory')
  await panel.getByText('Demo Mac').waitFor()
  assert.equal(checks, 1)
  assert.equal(await panel.getByText('Demo Printer').count(), 0)
  await panel.getByLabel('Gateway status').selectOption('')
  await panel.getByText('Demo Printer').waitFor()
  unavailable = true
  await panel.getByRole('button', { name: 'Refresh' }).click()
  await panel.getByText(/Showing the previous snapshot/).waitFor()
  assert.equal(checks, 2)
  assert.ok(await panel.getByText('Demo Printer').isVisible())
  assert.doesNotMatch(await panel.textContent(), /Private diagnostic/)

  unavailable = false
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Demo Mac|Demo Printer/)
  await page.locator('#remember').check()
  const check = () => page.waitForResponse(response => response.url() === origin + '/network-devices')
  const unlock = check()
  await click('Unlock with passkey')
  assert.ok((await unlock).ok())
  const reload = check()
  await page.reload()
  assert.ok((await reload).ok())
  assert.equal(checks, 4)
})

test('Gramps checks only the fixed local app shell and discards its contents', async () => {
  const signal = new AbortController().signal
  const html = body => new Response(body, { headers: { 'Content-Type': 'text/html' } })
  assert.deepEqual(await grampsStatus(signal, (url, options) => {
    assert.equal(url, 'http://127.0.0.1:5055/')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    return html('<gramps-js></gramps-js>private')
  }), { address: 'http://127.0.0.1:5055/' })
  await assert.rejects(grampsStatus(signal, () => html('Another app')))
  await assert.rejects(grampsStatus(signal, () => html('x'.repeat(65536) + '<gramps-js>')))
})

test('Gramps opens from the unlocked local dashboard and hides its link on failure', browserOptions, async t => {
  let reads = 0
  const gramps = async () => {
    if (++reads > 1) throw new Error('Private diagnostic')
    return { address: 'http://127.0.0.1:5055/' }
  }
  const { page, origin, grant } = await enrolledPage(t, { gramps })
  assert.equal((await post(origin, '/gramps', {})).status, 403)
  assert.equal((await post(origin, '/gramps', { grant, url: 'https://test.example' })).status, 400)
  await page.goto(origin + '/#connections')
  await page.locator('#connection-search').fill('genealogy')
  assert.equal(reads, 0)
  await page.getByRole('link', { name: /Gramps Web/ }).click()
  const panel = page.locator('#connection-results')
  const link = panel.getByRole('link', { name: 'Open Gramps Web' })
  await link.waitFor()
  assert.equal(await link.getAttribute('href'), 'http://127.0.0.1:5055/')
  await panel.getByRole('button', { name: 'Check again' }).click()
  await panel.getByText(/Gramps Web unavailable/).waitFor()
  assert.ok(await link.isHidden())
  assert.doesNotMatch(await panel.textContent(), /Private diagnostic/)
})

test('Route Health reads Gatus only from an unlocked view and retains results on failure', browserOptions, async t => {
  let reads = 0
  const routeHealth = async () => {
    if (++reads > 1) throw new Error('Private Gatus diagnostic')
    return { readAt: Date.now(), checks: [
      { name: 'test.example/landing', location: 'Test probe', lastCheck: Date.now(), state: 'up' },
      { name: 'test.example/old', location: 'Test probe', lastCheck: Date.now() - 16 * 60_000, state: 'stale' },
    ] }
  }
  const { page, origin, grant, click } = await enrolledPage(t, { routeHealth })
  assert.equal((await post(origin, '/route-health', {})).status, 403)
  assert.equal((await post(origin, '/route-health', { grant, url: 'https://test.example' })).status, 400)
  assert.equal(reads, 0)
  await page.goto(origin + '/#connections')
  await page.getByRole('link', { name: /Route Health/ }).click()
  const panel = page.locator('#route-health')
  await panel.getByText('test.example/landing').waitFor()
  assert.equal(reads, 1)
  assert.ok(await panel.getByRole('cell', { name: 'Stale', exact: true }).isVisible())
  await panel.getByRole('button', { name: 'Refresh' }).click()
  await panel.getByText(/Showing the previous snapshot/).waitFor()
  assert.equal(reads, 2)
  assert.ok(await panel.getByText('test.example/landing').isVisible())
  assert.doesNotMatch(await panel.textContent(), /Private Gatus diagnostic/)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /test\.example/)
})

test('Wireshark summaries open locally in Packet Diagnostics and can be cleared', browserOptions, async t => {
  const { page, origin, click } = await enrolledPage(t)
  await page.goto(origin + '/#connections')
  await page.getByRole('link', { name: /Packet Diagnostics/ }).click()
  const panel = page.locator('#packet-diagnostics')
  const traffic = []
  page.on('request', req => {
    if (req.method() !== 'GET' && !['/active', '/check', '/lock', '/close', '/preview'].includes(new URL(req.url()).pathname)) {
      traffic.push(req.url())
    }
  })
  const picker = panel.getByLabel('Open packet summary')
  await picker.setInputFiles({ name: 'capture.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, frames: 2, bytes: 100, durationMs: 200, resets: 1, retransmissions: 0,
      pairs: [{ a: '192.0.2.1', b: '192.0.2.2', frames: 2, bytes: 100 }],
    })) })
  await panel.getByText(/192\.0\.2\.1/).waitFor()
  assert.deepEqual(traffic, [])
  await click('Clear summary')
  assert.doesNotMatch(await panel.textContent(), /192\.0\.2/)
  await picker.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await panel.getByText(/Choose a valid JSON summary/).waitFor()
  await click('Lock')
  assert.equal(await panel.count(), 0)
})

test('Project map: trace registry evidence and switch shared locations without a Mac inventory', browserOptions, async t => {
  const { page, click, origin } = await homePage(t)
  await page.locator('#palantir').click()
  await page.locator('#compass .map-door').click()
  await page.locator('#map-plane.wide-orbit .map-junction').first().waitFor()
  await page.waitForFunction(() => {
    const orb = document.querySelector('#map-plane .map-core > img')
    return orb?.naturalWidth === 720 && orb.src === document.querySelector('#sunset img').src
  })
  assert.equal(page.url(), origin + '/#explore')
  assert.equal(await page.locator('#map-items > a').count(), 11)
  const projection = page.locator('[data-camera=tilt]')
  assert.equal(await projection.getAttribute('aria-description'), 'Current view: 3D')
  await click('Overhead')
  await page.getByRole('button', { name: '3D view', exact: true }).waitFor()
  assert.equal(await projection.getAttribute('aria-description'), 'Current view: overhead')
  await click('3D view')
  await click('Next steps')
  await click('Zoom in')
  await page.getByText('120%', { exact: true }).waitFor()
  await page.locator('[data-tab=activity]').click()
  await click('Next steps')
  await page.getByText('120%', { exact: true }).waitFor()
  await click('Key')
  await page.locator('#map-line-list button').filter({ hasText: /Requires.*Mac session/ }).click()
  await page.locator('.map-endpoint').first().waitFor()
  assert.equal(await page.locator('.map-endpoint').count(), 2)
  assert.match(await page.locator('#map-evidence').innerText(), /2026-12-23.*logged-in/)
  await page.setViewportSize({ width: 320, height: 650 })
  await page.locator('.map-board').evaluate(node => node.scrollIntoView({ block: 'center' }))
  assert.ok(await page.locator('#map-evidence').evaluate(panel => {
    if (panel.getBoundingClientRect().top < document.querySelector('#map-camera').getBoundingClientRect().bottom) return false
    if (panel.firstElementChild.getBoundingClientRect().top < panel.getBoundingClientRect().top) return false
    return [...panel.querySelectorAll('button')].every(button => {
      const { left, top, width, height } = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    })
  }))
  await click('Trace between projects')
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const facts = page.locator('.bridge-facts')
  assert.match(await facts.textContent(), /Family Nest · Requires.*Milestones · Recorded use.*2026-12-22.*playtest/)
  // A pointer can select the actual spine of the gold ribbon, without its text button.
  const a = await page.locator('.map-world').first().boundingBox()
  const b = await page.locator('.map-object').boundingBox()
  const dx = b.x + b.width / 2 - (a.x + a.width / 2), dy = b.y + b.height / 2 - (a.y + a.height / 2)
  const distance = Math.hypot(dx, dy)
  const gap = distance - (a.width + b.width) / 2
  const mid = (a.width + gap) / 2, bend = Math.min(gap * .39, 82) * .63
  await page.mouse.click(a.x + a.width / 2 + (dx * mid - dy * bend) / distance,
    a.y + a.height / 2 + (dy * mid + dx * bend) / distance)
  await page.locator('#map-evidence').waitFor()
  assert.match(await page.locator('#map-evidence').textContent(), /Requires.*Family Nest → Mac session/)
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#map-evidence').isHidden())
  await page.locator('#map-brief').getByText('Next').click()
  assert.match(await facts.textContent(), /Notes Save.*Personal notes.*BHO Notes/)
  await page.locator('#map-items button').filter({ hasText: /matterkeep\.com/ }).click()
  assert.match(await facts.innerText(), /shared location alone establishes no dependency or access/)
  const second = facts.getByLabel('Second project')
  const other = await second.locator('option').last().textContent()
  await second.selectOption({ label: other })
  assert.equal(await page.locator('.map-world').last().getAttribute('aria-label'), other)
  assert.ok(await second.evaluate(node => node === document.activeElement))
  await page.locator('#map-items button').filter({ hasText: /InnerSanctumShared checkout/ }).click()
  assert.match(await facts.textContent(), /Shared checkout/)
  await click('Back to map')
  await page.getByText('120%', { exact: true }).waitFor()
  assert.equal(await page.locator('#map-tabs [aria-pressed=true]').textContent(), 'Next steps')
  await page.locator('#map-items a[href="#explore=bijou"]').click()
  await page.getByText(/Pinned items only/).waitFor()
  assert.ok(await page.locator('#map-inventory').isHidden())
  await page.locator('#map-items button').first().click()
  await page.locator('#detail img, #detail pre').first().waitFor()
  await click('Close')
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Family Nest → Mac session|playtest|Notes Save/)
})

test('Project map: filter and refresh nested groups, keep the correct branch and restore the camera', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let n = 0; n < 29; n++) write(`${journal}/Tables/Lake ${n}.csv`, `Sample ${n}`)
  const { page, click, origin } = await homePage(t, { library })
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await page.locator('#map-status').getByText(/32 files/).waitFor()
  const tables = page.locator('.map-node[aria-label^="Tables ·"]')
  const trail = page.locator('#map-trail')
  const mapPage = page.getByLabel('Map page', { exact: true })
  await tables.focus()
  await page.keyboard.press('f')
  await page.locator('.map-pivot').waitFor()
  assert.equal(await page.locator('#map-scale').textContent(), '146%')
  await click('Expand graph')
  assert.ok(await page.locator('.map-panel').evaluate(el => el.inert))
  await page.keyboard.press('Escape')
  await page.locator('.map-pivot').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('.map-panel').evaluate(el => !el.inert))
  await click('Zoom in')
  await page.getByText('120%', { exact: true }).waitFor()
  await tables.click()
  const range = page.locator('[data-group=range]')
  await range.first().waitFor()
  assert.deepEqual(await range.locator('.map-count').allTextContents(), ['12', '12', '5'])
  await range.last().click()
  await page.locator('#map-items button').first().waitFor()
  assert.equal(await mapPage.inputValue(), '3')
  assert.equal(await page.locator('#map-items button').count(), 5)
  await page.locator('#map-items button').first().click()
  await page.locator('#file-preview pre').waitFor()
  await page.locator('.xray-heading a').click()
  await page.locator('#preview').waitFor({ state: 'hidden' })
  const selected = page.locator('#map-items [aria-current=true]')
  const id = await selected.getAttribute('data-record')
  await page.locator('[data-lens=progress]').click()
  await page.locator('.progress-row.current').waitFor()
  const projects = page.locator('.progress-row a')
  assert.equal(await projects.first().getAttribute('href'), '#explore=bijou')
  assert.equal(await projects.first().getAttribute('aria-current'), 'true')
  const paths = await projects.evaluateAll(links => links.map(link => link.hash))
  assert.equal(new Set(paths).size, 11)
  assert.equal(paths.length, 11)
  await page.locator('[data-lens=sources]').click()
  await page.locator('.source-cards').getByText(/Latest file change/).waitFor()
  await page.locator('[data-lens=map]').click()
  assert.equal(await selected.getAttribute('data-record'), id)
  await page.locator('[data-tab=links]').click()
  await page.locator('[data-tab=files]').click()
  assert.equal(await selected.getAttribute('data-record'), id)
  assert.equal(await mapPage.inputValue(), '3')
  write(`${journal}/Tables/Lake 29.csv`)
  await click('Refresh Mac inventory')
  await range.first().waitFor()
  assert.deepEqual(await range.locator('.map-count').allTextContents(), ['12', '12', '6'])
  assert.equal(await selected.count(), 0)
  assert.doesNotMatch(await page.content(), new RegExp(`data-record="${id}"`))
  assert.doesNotMatch(await trail.innerText(), /25–29/)
  await page.locator('#map-filter').fill('Lake 28')
  await page.locator('#map-status').getByText(/1 file ·/).waitFor()
  assert.equal(await page.locator('.map-peer').count(), 0)
  assert.equal(await page.locator('#map-items strong').textContent(), 'Lake 28.csv')
  assert.equal(page.url(), origin + '/#explore=bijou')
  await trail.getByText('Back').click()
  await page.getByText('120%', { exact: true }).waitFor()
  assert.equal(await page.locator('#map-filter').inputValue(), '')
  await tables.click()
  await range.first().waitFor()
  await page.locator('[data-tab=links]').click()
  await page.locator('[data-tab=assets]').click()
  await page.locator('#map-status').getByText(/31 media assets/).waitFor()
  assert.ok(await trail.isHidden())
  await mapPage.fill('3')
  await mapPage.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('#map-items button').length === 7)
  assert.deepEqual(await page.locator('#map-plane [data-record]').evaluateAll(xs => xs.map(x => x.dataset.record)),
    await page.locator('#map-items button').evaluateAll(xs => xs.map(x => x.dataset.record)))
  await page.locator('#explore-out').click()
  await page.locator('#map-items a[href="#explore=gallery"]').click()
  await page.locator('#map-status').getByText(/missing or partially accessible/).waitFor()
  assert.equal(await page.locator('#map-items button').count(), 0)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Lake 28|Camera\.png|Tables\/Lake/)
})

test('Project map: leaving or locking cancels all active thumbnails and discards the queue', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let n = 1; n <= 11; n++) write(`${journal}/Design/Frame ${n}.png`, samplePNG)
  let batch
  function watch() {
    const started = Promise.withResolvers(), aborted = Promise.withResolvers()
    batch = { started, aborted, jobs: [], stopped: 0 }
    return batch
  }
  const { page, click } = await homePage(t, { library: {
    ...library,
    preview(input, signal) {
      if (!batch) return library.preview(input, signal)
      const current = batch
      current.jobs.push(input.id)
      if (current.jobs.length === 3) current.started.resolve()
      return new Promise(resolve => signal.addEventListener('abort', () => {
        if (++current.stopped === 3) current.aborted.resolve()
        resolve(null)
      }, { once: true }))
    },
  } })
  const first = watch()
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await first.started.promise
  await page.locator('[data-lens=progress]').click()
  await first.aborted.promise
  assert.equal(first.jobs.length, 3)
  assert.equal(new Set(first.jobs).size, 3)
  const second = watch()
  await page.locator('[data-lens=map]').click()
  await second.started.promise
  await click('Lock')
  await second.aborted.promise
  await page.locator('#gate').waitFor()
  assert.equal(second.jobs.length, 3)
  assert.doesNotMatch(await page.content(), /Frame \d+\.png|Camera\.png|barrys-bijou/)
})

test('Project map: every shared file is reachable across connection pages without losing the inventory page', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let n = 1; n <= 14; n++) write(`${journal}/Notes/Print ${n}.md`)
  const { page, origin, grant } = await homePage(t, { library })
  const result = await post(origin, '/library', { grant, view: 'files', alias: 'bijou', query: 'Print' })
  const { items } = await result.json()
  assert.equal(items.length, 14)
  for (const [revision, { id, name }] of items.entries()) {
    const response = await post(origin, '/universe', { grant, revision, action: 'file', id, display: {
      role: 'guide', version: '', note: '', featured: true, relations: [],
      projects: [{ to: 'subkey', kind: 'uses', reason: `Read ${name} before the screening` }],
    } })
    assert.equal(response.status, 200)
  }
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await page.locator('#map-refresh:enabled').click()
  await page.locator('#map-between').filter({ hasText: /1[4-9]/ }).waitFor()
  const input = page.getByLabel('Map page', { exact: true })
  const next = page.locator('#map-pages').getByLabel('Next page')
  await next.click()
  await page.locator('#map-status').getByText(/17 files/).waitFor()
  const expected = await page.locator('#map-items strong').allTextContents()
  assert.equal(expected.length, 5)
  await page.locator('#map-between').click()
  assert.equal(await input.inputValue(), '1')
  const first = await page.locator('#map-items strong').allTextContents()
  await next.click()
  await page.locator('#map-status').getByText(/Connection 13 of/).waitFor()
  const last = await page.locator('#map-items strong').allTextContents()
  assert.deepEqual([...first, ...last].slice(0, 14), items.map(item => item.name))
  await page.locator('#map-items button').nth(1).click()
  await page.locator('.bridge-facts').getByText(`Read ${items[13].name} before the screening`, { exact: false }).waitFor()
  await page.locator('#map-between').click()
  await page.locator('#map-status').getByText(/17 files/).waitFor()
  assert.equal(await input.inputValue(), '2')
  assert.deepEqual(await page.locator('#map-items strong').allTextContents(), expected)
  await page.locator('[data-tab=links]').click()
  await next.click()
  assert.equal(await input.inputValue(), '2')
  assert.match(await page.locator('#map-groups').innerText(), /Bijou · Print .*Featured file/s)
  await page.locator('#explore-out').click()
  await page.locator('#map-items a[href="#explore=subkey"]').click()
  await page.locator('[data-tab=links]').click()
  await next.click()
  assert.match(await page.locator('#map-groups').innerText(), /Subkey → Print .*Uses · Read .*before the screening/s)
})

test('Project map: File X-Ray waits for a rescan to restore existing notes and links before editing', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, click, origin, grant } = await homePage(t, { library })
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  const row = page.locator('#map-items button').filter({ hasText: 'Camera.png' })
  await row.click()
  await page.getByText('Edit file details', { exact: true }).waitFor()
  await click('Close')
  const { items } = await library.list({ view: 'files', alias: 'bijou' })
  const id = name => items.find(item => item.name === name).id
  const display = {
    role: 'proof', note: 'Selected by the family', version: 'v2', featured: true,
    projects: [{ to: 'subkey', kind: 'requires', reason: 'Print invitation' }],
    relations: [{ to: id('Manual.md'), kind: 'references', reason: 'Printing instructions' }],
  }
  const write = await post(origin, '/universe', { grant, action: 'file', revision: 0, id: id('Camera.png'), display })
  assert.equal(write.status, 200)
  const held = Promise.withResolvers()
  await page.route('**/universe', route => held.resolve(route), { times: 1 })
  await click('Refresh Mac inventory')
  const read = await held.promise
  assert.equal(read.request().postDataJSON().action, 'list')
  await row.click()
  const details = page.locator('#file-metadata')
  await details.getByText(/Checking the latest map details/).waitFor()
  assert.equal(await details.locator('button').count(), 0)
  await read.continue()
  await click('Edit file details')
  assert.equal(await page.getByLabel('How this file is used').inputValue(), display.note)
  await page.getByLabel('Version label').fill('v3')
  await click('Save details')
  await details.getByText('Proof · v3 · Featured').waitFor()
  const saved = await (await post(origin, '/universe', { grant, action: 'list' })).json()
  const guide = saved.targets.find(target => target.item.name === 'Manual.md').item
  assert.notEqual(guide.id, id('Manual.md'))
  assert.notEqual(saved.files[0].item.id, id('Camera.png'))
  assert.deepEqual(saved.files[0].display, { ...display, version: 'v3', relations: [{ ...display.relations[0], to: guide.id }] })
})

test('Project map: a rescan retires the old cover immediately and cancels an obsolete thumbnail', browserOptions, async t => {
  const { library, home, journal } = sampleMac(t)
  const started = Promise.withResolvers(), stopped = Promise.withResolvers()
  const cover = readFileSync(new URL('./public/touch.png', import.meta.url))
  let hold = false
  const { page, click, origin, grant } = await homePage(t, { library: {
    ...library,
    preview(input, signal) {
      if (!input.thumbnail) return library.preview(input, signal)
      if (!hold) return { type: 'image/png', pages: 1, content: cover }
      started.resolve()
      return new Promise(resolve => signal.addEventListener('abort', () => {
        stopped.resolve()
        resolve(null)
      }, { once: true }))
    },
  } })
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await page.locator('#map-refresh:enabled').waitFor()
  const { items: [item] } = await (await post(origin, '/library', { grant, view: 'files', query: 'Camera.png' })).json()
  const saved = await post(origin, '/universe', { grant, action: 'project', revision: 0, alias: 'bijou',
    display: { accent: 'amber', start: 'files', purpose: 'Invitation', cover: item.id, relations: [] } })
  assert.equal(saved.status, 200)
  await click('Refresh Mac inventory')
  const loaded = () => page.waitForFunction(() => document.querySelector('#orbit img[data-poster=bijou]')?.naturalWidth > 1)
  await loaded()
  const first = await page.locator('#orbit img[data-poster=bijou]').getAttribute('src')
  const pending = Promise.withResolvers()
  await page.route('**/universe', route => pending.resolve(route), { times: 1 })
  await click('Refresh Mac inventory')
  const read = await pending.promise
  assert.equal(read.request().postDataJSON().action, 'list')
  assert.equal(await page.evaluate(src => [...document.images].some(img => img.src === src), first), false)
  hold = true
  await read.continue()
  await started.promise
  hold = false
  await click('Refresh Mac inventory')
  await stopped.promise
  await loaded()
  assert.notEqual(await page.locator('#orbit img[data-poster=bijou]').getAttribute('src'), first)
  await click('Edit map')
  await page.getByLabel('Purpose in the larger project').fill('Invitation artwork')
  await click('Save details')
  await page.locator('#map-brief').getByText('Invitation artwork').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'edit-map')
  // Leave Files after the service has replaced the index, but before the tab
  // gets its response. Connections must drop the retired IDs and receive the
  // new ones without another click on Refresh.
  const guide = (await library.list({ view: 'files', query: 'Manual.md' })).items[0]
  const file = await post(origin, '/universe', { grant, action: 'file', id: guide.id, revision: 2,
    display: { role: 'guide', note: '', version: '', projects: [], relations: [], featured: true } })
  assert.equal(file.status, 200)
  rmSync(join(home, journal, 'Design', 'Camera.png'))
  const delayed = Promise.withResolvers()
  await page.route('**/library', async route => {
    if (!route.request().postDataJSON().refresh) return route.continue()
    delayed.resolve({ route, response: await route.fetch() })
  })
  await click('Refresh Mac inventory')
  const { route, response } = await delayed.promise
  const fresh = (await response.json()).items.find(item => item.name === 'Manual.md')
  assert.notEqual(fresh.id, guide.id)
  await page.locator('[data-tab=links]').click()
  assert.doesNotMatch(await page.locator('#map-items').innerText(), /Camera.png|Manual.md/)
  await click('Edit map')
  assert.deepEqual(await page.getByLabel('Project cover', { exact: true }).locator('option').allTextContents(), ['Reviewed artwork'])
  await page.keyboard.press('Escape')
  await route.fulfill({ response })
  await page.locator(`#map-items [data-record="${fresh.id}"]`).waitFor()
  assert.doesNotMatch(await page.locator('#map-items').innerText(), /Camera.png/)
  assert.equal(await page.locator('#orbit img[data-poster=bijou]').evaluate(node => node.naturalWidth), 1)
})

test('Project map: a delayed save cannot restore a cover removed by a newer revision', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, click, origin, grant } = await homePage(t, { library: {
    ...library,
    preview: () => ({ type: 'image/png', pages: 1, content: readFileSync(new URL('./public/touch.png', import.meta.url)) }),
  } })
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await page.locator('#map-refresh:enabled').waitFor()
  const [image] = (await library.list({ view: 'files', query: 'Camera.png' })).items
  const project = { grant, alias: 'bijou' }
  const save = await post(origin, '/universe', { ...project, action: 'project', revision: 0,
    display: { accent: 'amber', start: 'files', purpose: 'First description', cover: image.id, relations: [] } })
  assert.equal(save.status, 200)
  await click('Refresh Mac inventory')
  await page.locator('#map-brief').getByText('First description').waitFor()
  const held = Promise.withResolvers(), delayed = Promise.withResolvers()
  await page.route('**/universe', async route => {
    if (route.request().postDataJSON().action === 'list') return held.resolve(route)
    delayed.resolve({ route, response: await route.fetch() })
  })
  await click('Refresh Mac inventory')
  const list = await held.promise
  await click('Edit map')
  await page.getByLabel('Purpose in the larger project').fill('Obsolete save')
  await click('Save details')
  const { route, response } = await delayed.promise
  const older = await response.json()
  assert.equal(older.revision, 2)
  assert.ok(older.projects[0].display.cover)
  const reset = await post(origin, '/universe', { ...project, action: 'reset-project', revision: 2 })
  assert.equal((await reset.json()).revision, 3)
  await list.continue()
  await page.locator('#map-brief').getByText('First description').waitFor({ state: 'detached' })
  await route.fulfill({ response })
  await page.locator('#metadata-editor').waitFor({ state: 'hidden' })
  assert.doesNotMatch(await page.locator('#map-brief').innerText(), /Obsolete save/)
  await click('Edit map')
  assert.equal(await page.getByLabel('Purpose in the larger project').inputValue(), '')
  assert.equal(await page.getByLabel('Project cover', { exact: true }).inputValue(), '')
})

test('Project map: a cover saved during navigation must resolve against the latest inventory', browserOptions, async t => {
  const { library, home, journal } = sampleMac(t)
  const png = readFileSync(new URL('./public/touch.png', import.meta.url))
  const thumbnails = []
  const { page, click, origin } = await homePage(t, { library: {
    ...library,
    preview(input, signal) {
      if (!input.thumbnail) return library.preview(input, signal)
      thumbnails.push(input.id)
      return { type: 'image/png', pages: 1, content: png }
    },
  } })
  await page.locator('#palantir').click()
  await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
  await page.locator('#map-items button').filter({ hasText: 'Camera.png' }).click()
  await click('Use as project cover')
  await page.getByLabel('Purpose in the larger project').fill('Reviewed during refresh')
  const delay = Promise.withResolvers(), list = Promise.withResolvers()
  await page.route('**/universe', async route => {
    if (route.request().postDataJSON().action === 'list') return list.resolve(route)
    delay.resolve({ route, response: await route.fetch() })
  })
  await click('Save details')
  const { route, response } = await delay.promise
  const saved = await response.json()
  assert.equal(saved.revision, 1)
  const id = saved.projects[0].display.cover
  assert.deepEqual(thumbnails, [id]) // server-side check before saving
  await page.evaluate(() => { location.hash = '#files=bijou' })
  await page.locator('#refresh-files:enabled').waitFor()
  rmSync(join(home, journal, 'Design', 'Camera.png'))
  const refreshed = page.waitForResponse(r => r.url() === origin + '/library' && r.request().postDataJSON().refresh === true)
  await page.locator('#refresh-files').click()
  const newest = await refreshed
  await page.locator('#refresh-files:enabled').waitFor()
  assert.ok(Number(newest.headers()['x-library-checked']) > Number(response.headers()['x-library-checked']))
  assert.equal(library.resolve(id), undefined)
  await route.fulfill({ response })
  await (await list.promise).continue()
  await page.evaluate(() => { location.hash = '#project=bijou' })
  await page.locator('#project-metadata').getByText('Reviewed during refresh').waitFor()
  assert.match(await page.locator('#project-metadata').innerText(), /Cover: Reviewed artwork/)
  assert.deepEqual(thumbnails, [id])
})

test('Project map: File X-Ray saves a private cover, project uses and exact file lineage, then invalidates replacements',
  { ...browserOptions, timeout: 60_000, skip: browserOptions.skip || process.platform !== 'darwin' }, async t => {
    const { library, write, journal } = sampleMac(t)
    const content = readFileSync(new URL('./public/touch.png', import.meta.url))
    const original = write(`${journal}/Design/Proof.png`, content)
    write('GitHub/InnerSanctum/experiments/lounge/party/Source.png', content)
    const { page, click, origin, grant } = await homePage(t, { library })
    const urls = []
    page.on('request', req => { if (/^https?:/.test(req.url())) urls.push(req.url()) })
    await page.locator('#palantir').click()
    await page.locator('#orbit .marble:has(img[data-asset^="bijou:"])').click()
    const record = page.locator('#map-items button').filter({ hasText: 'Proof.png' })
    await record.click()
    await page.locator('#file-preview img').waitFor()
    const field = label => page.locator('#metadata-editor').getByLabel(label, { exact: true })
    const save = async () => {
      const saved = page.waitForResponse(res => res.url() === origin + '/universe' && res.request().postDataJSON().action !== 'list')
      await click('Save details')
      assert.equal((await saved).status(), 200)
      await page.locator('#metadata-editor').waitFor({ state: 'hidden' })
    }
    await click('Edit file details')
    await field('File role').selectOption('proof')
    await field('Version label').fill('v3')
    await field('How this file is used').fill('Lake illustration <b>private</b>')
    await page.getByLabel('Feature on the project map').check()
    await click('Link a project')
    await field('Relationship').selectOption('requires')
    await field('Related project').selectOption('subkey')
    await field('Why are they connected?').fill('Needed for the invitation')
    await click('Link a file')
    await field('Find a Mac file').fill('Source.png')
    await field('Related file').selectOption({ label: 'GitHub/InnerSanctum/experiments/lounge/party/Source.png' })
    await field('Why are they connected?').last().fill('Cropped for print')
    await save()
    const details = page.locator('#file-metadata')
    await details.getByText('Proof · v3 · Featured').waitFor()
    assert.equal(await details.locator('button:focus').textContent(), 'Edit file details')
    assert.equal(await details.locator('b').count(), 0)
    await click('Use as project cover')
    await field('Purpose in the larger project').fill('The illustrated journal')
    await field('Map color').selectOption('blue')
    await field('Open project with').selectOption('assets')
    await click('Link a project')
    await field('Relationship').selectOption('uses')
    await field('Related project').selectOption('subkey')
    await field('Why are they connected?').fill('Private screening invitation')
    await save()
    await details.getByText(/Cover of/).waitFor()
    assert.equal(await details.locator('button:focus').textContent(), 'Edit file details')
    await page.waitForFunction(() => ['#map-plane', '#cards', '#orbit'].every(root =>
      document.querySelector(`${root} img[data-poster=bijou]`)?.naturalWidth > 1))
    const covers = await page.locator('img[data-poster=bijou]').evaluateAll(nodes => nodes.map(node => node.src))
    assert.equal(new Set(covers).size, 1)
    assert.ok(covers[0].startsWith('blob:'))
    await details.getByRole('button', { name: /Derived from Source\.png/ }).click()
    await page.locator('#detail-title').getByText('Source.png').waitFor()
    assert.equal(await page.locator('#preview :focus').getAttribute('aria-label'), 'Close')
    await details.getByRole('button', { name: /Source for Proof\.png/ }).click()
    await page.locator('#detail-title').getByText('Proof.png').waitFor()
    await click('Close')
    await page.waitForFunction(() => !document.querySelector('#file-xray'))
    assert.deepEqual(await page.evaluate(() => ({
      focus: document.activeElement.closest('#map-items,#map-camera,dialog')?.id ?? document.activeElement.tagName,
      selected: document.querySelector('#map-items [aria-current=true] strong')?.textContent,
      restored: document.activeElement.getAttribute('aria-current'),
    })), { focus: 'map-items', selected: 'Proof.png', restored: 'true' })
    assert.equal(await page.locator('#map-plane').getAttribute('data-accent'), 'blue')
    await page.locator('#map-between').click()
    await page.locator('.bridge-facts').getByText(/Needed for the invitation/).waitFor()
    await page.locator('#map-brief').getByText('Next').click()
    await page.locator('.bridge-facts').getByText(/Cropped for print/).waitFor()
    assert.equal(await page.locator('.map-object').count(), 2)
    await page.setViewportSize({ width: 375, height: 812 })
    const labelsFit = () => {
      const names = [...document.querySelectorAll('.between .map-tag')]
      // The previous desktop positions can still be disjoint for one frame
      // while ResizeObserver schedules the first phone projection.
      const plane = document.querySelector('#map-plane').getBoundingClientRect()
      return names.length === 4 && names.every((node, i) => {
        const label = node.getBoundingClientRect()
        if (label.left < plane.left || label.right > plane.right || label.top < plane.top || label.bottom > plane.bottom) return false
        return getComputedStyle(node).visibility === 'visible' && names.slice(0, i).every(other => {
          const box = other.getBoundingClientRect()
          return label.right <= box.left || label.left >= box.right || label.bottom <= box.top || label.top >= box.bottom
        })
      })
    }
    await page.waitForFunction(labelsFit)
    const labelPositions = () => page.locator('.between .map-tag').evaluateAll(tags => tags.map(tag => {
      const { x, y } = tag.getBoundingClientRect()
      const origin = tag.closest('#map-plane').getBoundingClientRect()
      return [x - origin.x, y - origin.y]
    }))
    const beforeFocus = await labelPositions()
    await page.locator('#map-focus').click()
    await page.locator('.map-object').first().click()
    await page.locator('.map-pivot .map-tag small').waitFor()
    await page.locator('#map-focus').click()
    await page.locator('.map-pivot').waitFor({ state: 'detached' })
    await page.waitForFunction(labelsFit)
    assert.deepEqual(await labelPositions(), beforeFocus)
    await click('Key')
    await page.locator('#map-line-list button').filter({ hasText: 'Cropped for print' }).click()
    const evidenceVisible = () => {
      const graph = document.querySelector('#map-camera').getBoundingClientRect()
      const card = document.querySelector('#map-evidence').getBoundingClientRect()
      return card.width && card.top >= 0 && card.bottom <= innerHeight + 1 && (card.top >= graph.bottom || card.left >= graph.right)
    }
    await page.waitForFunction(evidenceVisible)
    assert.deepEqual(await labelPositions(), beforeFocus)
    await click('Expand graph')
    await page.waitForFunction(evidenceVisible)
    await page.setViewportSize({ width: 812, height: 375 })
    await page.waitForFunction(evidenceVisible)
    await page.keyboard.press('Escape')
    await page.locator('#map-evidence').waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await page.locator('.map-board.expanded').waitFor({ state: 'detached' })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.waitForFunction(labelsFit)
    await page.locator('.bridge-facts button').last().click()
    await page.locator('#file-preview img').waitFor()
    await page.locator('#file-preview').getByText('Zoom in').click()
    await click('File X-Ray')
    await details.getByText(/Source for Proof/).waitFor()
    await click('Edit file details')
    await field('Version label').fill('Original')
    await save()
    await details.getByText('Other · Original').waitFor()
    await click('Preview')
    await page.locator('#file-preview img.zoom').waitFor()
    await click('Close')
    await page.locator('.bridge-facts button:focus').filter({ hasText: 'Source.png' }).waitFor()
    await page.locator('#map-brief').getByText('Next').click()
    await page.locator('.bridge-facts').getByText(/Private screening invitation/).waitFor()
    await click('Back to map')
    await page.locator('#map-brief').getByText('Project details').click()
    await click('View Proof.png')
    await page.locator('#detail-title').getByText('Proof.png').waitFor()
    await click('Close')
    assert.deepEqual(readFileSync(original), content)
    await page.locator('#project-map').click()
    await record.waitFor()
    rmSync(original)
    write(`${journal}/Design/Proof.png`, content)
    await click('Refresh Mac inventory')
    await page.waitForFunction(url => ![...document.querySelectorAll('img')].some(img => img.src === url), covers[0])
    await record.click()
    await click('File X-Ray')
    assert.doesNotMatch(await details.textContent(), /Cover of|private|v3|Derived from/)
    assert.equal(page.url(), origin + '/#explore=bijou')
    assert.deepEqual(urls.filter(url => new URL(url).origin !== origin || /Proof|Source\.png|illustrated/.test(url)), [])
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
      /Proof\.png|Source\.png|Cropped for print|The illustrated journal/)
    await click('Close')
    await click('Lock')
    assert.equal((await post(origin, '/universe', { action: 'list', grant })).status, 403)
    assert.doesNotMatch(await page.content(), /Proof\.png|Source\.png|illustrated journal|Cropped for print/)
  })

test('Files and Media assets browse folders, filter, page and open project originals in a narrow tab', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let i = 0; i < 26; i++) write(`${journal}/Design/Study ${i}.csv`)
  const { page, click, origin, grant } = await enrolledPage(t, { library })
  const outgoing = []
  page.on('request', req => outgoing.push(req.url()))
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.locator('[data-view=files]').click()
  await page.getByText(/36 files · Checked/).waitFor()
  assert.ok(await fits())
  await page.getByLabel('Browse subfolders').selectOption('Documents')
  await page.getByText(/1 file · Checked/).waitFor()
  await page.locator('#file-items button').click()
  await page.locator('.local-preview pre').waitFor()
  assert.match(await page.locator('.local-preview pre').textContent(), /<img src=/)
  assert.equal(await page.locator('.local-preview img').count(), 0)
  await click('Close')
  await click('Clear filters')
  await page.getByRole('searchbox').fill('Camera.png')
  await page.locator('#file-items button').click()
  await page.waitForFunction(() => document.querySelector('.local-preview img')?.naturalWidth === 1)
  await page.locator('.preview-tools a').click()
  await page.getByRole('link', { name: /^All media assets/ }).click()
  await page.getByText(/27 media assets · Checked/).waitFor()
  await page.getByRole('heading', { name: 'Media assets' }).waitFor()
  assert.equal(page.url(), origin + '/#assets=bijou')
  assert.ok(await page.getByRole('searchbox', { name: 'Search media assets' }).isVisible())
  assert.equal(await page.locator('#file-project').inputValue(), 'bijou')
  assert.equal(await page.locator('#file-items button').count(), 24)
  assert.ok(await fits())
  await click('Next')
  await page.waitForFunction(() => document.querySelectorAll('#file-items button').length === 3)
  await page.getByRole('combobox', { name: 'File type', exact: true }).selectOption('image')
  await page.waitForFunction(() => document.querySelector('#file-items img')?.naturalWidth === 1)
  assert.equal(await page.locator('#file-items button').count(), 1)
  await page.locator('#file-project-link').click()
  await page.locator('#project-files').click()
  await page.getByText(/29 files · Checked/).waitFor()
  await page.getByRole('searchbox').fill('App.swift')
  await page.getByText(/1 file · Checked/).waitFor()
  assert.deepEqual(outgoing.filter(url => new URL(url).origin !== origin || /Camera|Field|Study/.test(url)), [])
  assert.equal((await post(origin, '/library/preview', { grant, id: '../../Documents/file' })).status, 404)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Camera.png|Field notes|Study 1/)
})

test('project posters link to complete galleries; the embedded sample and counts follow the project', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let i = 0; i < 25; i++) write(`${journal}/Design/Study ${i}.png`, samplePNG)
  write(`${journal}/Budget.csv`)
  write('GitHub/MatterKeep/Personal/Index.md', 'Notebook')
  const { page, click } = await enrolledPage(t, { library })
  await page.getByText('27 media assets', { exact: true }).waitFor()
  await page.locator('[data-view=projects]').click()
  await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor()
  assert.equal(await page.locator('#desk').isVisible(), false)
  assert.equal(await page.locator('#file-shortcuts').isVisible(), false)
  assert.equal(await page.locator('#cards a.tile img').count(), 11)
  assert.equal(await page.locator('#cards .asset-link').count(), 11)
  assert.equal(await page.locator('#results a').count(), 0)
  await page.locator('#cards a[href="#assets=bijou"]').click()
  await page.getByText(/27 media assets · Checked/).waitFor()
  const type = page.getByRole('combobox', { name: 'File type', exact: true })
  await type.selectOption('document')
  await page.getByText(/1 media asset · Checked/).waitFor()
  await page.locator('#file-project-link').click()
  await page.locator('#project-samples img').first().waitFor()
  assert.equal(await page.locator('#project-samples button').count(), 24)
  assert.ok(await page.locator('#project-samples img').count() < 24)
  assert.equal(await page.locator('#project-assets span').textContent(), '27')
  await page.locator('#project-samples button').first().click()
  await page.locator('.local-preview img').waitFor()
  await click('Close')
  await page.locator('#browse-assets').click()
  await page.getByText(/27 media assets · Checked/).waitFor()
  assert.equal(await type.inputValue(), '')
  await page.locator('#go-home').click()
  assert.equal(await page.locator('#cards a[href="#files=barry"]').textContent(), '1 file')
  await page.locator('#cards a[href="#project=barry"]').click()
  await page.waitForFunction(() => document.querySelector('#cover img')?.naturalWidth === 1120)
  assert.equal(await page.locator('#project-assets').isVisible(), false)
  assert.equal(await page.locator('#project-gallery').isVisible(), false)
  assert.equal(await page.locator('#asset-list button').count(), 0)
  assert.equal(await page.locator('#project-samples button').count(), 0)
  await page.locator('#project-files').click()
  await page.getByRole('button', { name: /Index.md/ }).click()
  assert.equal(await page.locator('.local-preview pre').textContent(), 'Notebook')
  await click('Close')
  // A missing cover should still open the same illustration the card displayed.
  await page.route('**/preview', route => route.request().postDataJSON().id === 'gallery:poster'
    ? route.fulfill({ status: 404 }) : route.continue())
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Index\.md|Study 22|barry:illustration/)
  await click('Unlock with passkey')
  const tile = page.locator('#cards a[href="#project=gallery"]')
  await tile.locator('img').waitFor()
  const posterURL = await tile.locator('img').getAttribute('src')
  await tile.click()
  await page.getByRole('button', { name: 'View Project illustration' }).click()
  await page.locator('#detail img').waitFor()
  assert.equal(await page.locator('#detail img').getAttribute('src'), posterURL)
  assert.equal(await page.locator('#detail code').textContent(), 'workspace/posters/gallery.webp')
})

test('retired reader bookmarks and area links open Barry while the gallery has its own files', browserOptions, async t => {
  const { library, write } = sampleMac(t)
  write('GitHub/MatterKeep/Personal/Cove/static/eagle.png', samplePNG)
  write('GitHub/BlonienCove-passkeys/public/loon.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"/>')
  const { page, origin, launcher, click } = await enrolledPage(t, { library })
  await click('Lock')
  const directory = dirname(launcher)
  const area = { name: 'Artwork', projects: ['cove', 'barry'], paused: false, note: '' }
  const saved = updatePreferences(directory, { action: 'area', revision: 0, area }, new Set(area.projects))
  assert.equal(saved.status, 200)
  await page.goto(origin + '/#project=cove')
  await click('Unlock with passkey')
  await page.waitForURL(origin + '/#project=barry')
  await page.getByText('Active areas: Artwork').waitFor()
  for (const view of ['files', 'assets']) {
    await page.goto(origin + `/#${view}=cove`)
    await page.waitForURL(origin + `/#${view}=barry`)
    await page.locator('#file-items').getByText('eagle.png').waitFor()
    assert.equal(await page.locator('#file-project').inputValue(), 'barry')
  }
  await page.goto(origin + '/#areas')
  await page.locator('#areas a[href="#project=barry"]').waitFor()
  assert.equal(await page.locator('#areas a').count(), 1)
  assert.deepEqual(preferences(directory), saved.settings)
  await page.goto(origin + '/#projects')
  await page.locator('#cards a[href="#project=gallery"]').click()
  await page.getByRole('heading', { name: 'Blonien Cove', exact: true }).waitFor()
  await page.locator('#project-samples img').waitFor()
  await page.locator('#project-samples button').click()
  await page.locator('.local-preview img[alt="loon.svg"]').waitFor()
  assert.match(await page.locator('#detail code').textContent(), /BlonienCove-passkeys\/public\/loon.svg/)
})

test('recent originals appear in five vertical rows, newest first, on desktop and mobile', browserOptions, async t => {
  const { library, write } = sampleMac(t)
  for (let i = 0; i < 6; i++) {
    const path = write(`Documents/Latest ${i}.md`, `Recent ${i}`)
    const stamp = new Date(Date.now() + (1 + i) * 60000)
    utimesSync(path, stamp, stamp)
  }
  const { page, click } = await enrolledPage(t, { library })
  const rows = page.locator('#recent-files li button')
  await rows.last().waitFor()
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 860 })
    assert.deepEqual(await rows.locator('strong').allTextContents(), [5, 4, 3, 2, 1].map(i => `Latest ${i}.md`))
    assert.ok(await rows.evaluateAll(nodes => nodes.every((node, i) => {
      const bounds = node.getBoundingClientRect()
      return bounds.height > 0 && bounds.right <= innerWidth && (!i || bounds.top >= nodes[i - 1].getBoundingClientRect().bottom)
        && node.querySelector('time').dateTime && node.querySelector('small').textContent === 'Documents'
    })))
  }
  await rows.last().click()
  await page.locator('#detail').getByText('Recent 1', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await click('View all files')
  await page.locator('#file-items button').first().waitFor()
  assert.equal(await page.locator('#file-sort').inputValue(), 'recent')
  assert.match(await page.locator('#file-items button').first().textContent(), /Latest 5/)
})

test('dragging a media asset follows the mouse, preserves ordinary clicks and releases capture', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let i = 0; i < 30; i++) write(`${journal}/Data/Table ${i}.csv`)
  const { page } = await enrolledPage(t, { library })
  await page.locator('#cards a[href="#project=bijou"]').click()
  const strip = page.locator('#project-samples')
  await strip.locator('img').first().waitFor()
  await strip.scrollIntoViewIfNeeded()
  const { x, y, width } = await strip.boundingBox()
  await page.mouse.move(x + width * .6, y + 40)
  await page.mouse.down()
  await page.mouse.move(x + width * .6 - 180, y + 48, { steps: 8 })
  assert.deepEqual(await strip.evaluate(el => [el.classList.contains('dragging'), Math.round(el.scrollLeft)]), [true, 180])
  await page.mouse.move(x + width * .6 - 90, y + 30, { steps: 4 })
  await page.mouse.up()
  assert.ok(await strip.evaluate(el => !el.classList.contains('dragging') && Math.abs(el.scrollLeft - 90) < 3))
  assert.ok(await page.locator('#preview').isHidden())
  await strip.locator('button').nth(1).click()
  await page.locator('#preview').waitFor()
  await page.keyboard.press('Escape')
  await page.mouse.move(x + 120, y + 40)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 45, { steps: 4 })
  await page.evaluate(() => { location.hash = '#projects' })
  await strip.locator('button').first().waitFor({ state: 'detached' })
  await page.mouse.up()
  assert.ok(await strip.evaluate(el => !el.classList.contains('dragging')))
})

test('media assets scroll both ways across pages, with keyboard support and bounded retention', browserOptions, async t => {
  const { library, write, journal } = sampleMac(t)
  for (let i = 0; i < 98; i++) write(`${journal}/Data/Table ${i}.csv`)
  const { page, click } = await enrolledPage(t, { library })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('#cards a[href="#project=bijou"]').click()
  const strip = page.locator('#project-samples')
  await strip.locator('button').first().waitFor()
  assert.ok(await strip.evaluate(el => el.scrollWidth > el.clientWidth))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.ok(await page.locator('#sample-prev').isDisabled())
  await click('Next media assets')
  await page.waitForFunction(() => document.querySelector('#project-samples').scrollLeft > 0)
  await click('Previous media assets')
  await page.waitForFunction(() => document.querySelector('#project-samples').scrollLeft < 1)
  await page.locator('#sample-next').press('Tab')
  assert.ok(await strip.locator('button').first().evaluate(el => document.activeElement === el))
  await page.keyboard.press('ArrowRight')
  assert.ok(await strip.locator('button').nth(1).evaluate(el => document.activeElement === el))
  await page.keyboard.press('Tab')
  assert.ok(await page.locator('#asset-list button').first().evaluate(el => document.activeElement === el))
  const options = { view: 'assets', alias: 'bijou', order: 'source' }
  for (const pageNumber of [1, 2, 3, 4]) {
    const { items } = await library.list({ ...options, page: pageNumber })
    await strip.evaluate(el => { el.scrollLeft = el.scrollWidth })
    await strip.getByText(items.at(-1).name, { exact: true }).waitFor({ state: 'attached' })
    assert.ok(await strip.locator('button').count() <= 72)
    assert.equal(await strip.locator('button[tabindex="0"]').count(), 1)
  }
  await strip.evaluate(el => { el.scrollLeft = el.scrollWidth })
  await page.waitForFunction(() => document.querySelector('#sample-next').disabled)
  for (const pageNumber of [1, 0]) {
    const { items } = await library.list({ ...options, page: pageNumber })
    await strip.evaluate(el => { el.scrollLeft = 0 })
    await strip.getByText(items[0].name, { exact: true }).waitFor({ state: 'attached' })
  }
  await strip.evaluate(el => { el.scrollLeft = 0 })
  await strip.locator('img').first().waitFor()
  assert.doesNotMatch(await strip.textContent(), /Manual\.md/)
  await page.locator('#browse-assets').click()
  await page.getByText(/99 media assets · Checked/).waitFor()
  assert.equal(await strip.locator('button').count(), 0)
})

test('font cards render the local faces independently and release them on navigation or lock', browserOptions, async t => {
  const { library, write } = sampleMac(t)
  const dir = 'GitHub/MatterKeep/Guide/design-site'
  const otf = '/System/Library/Fonts/Supplemental/STIXGeneralBol.otf'
  const woff = join(import.meta.dirname, '../experiments/family-nest/site/assets/fonts/dm-sans.woff2')
  write(`${dir}/Font.woff2`, readFileSync(woff))
  write(`${dir}/Serif.OTF`, readFileSync(existsSync(otf) ? otf : join(dirname(woff), 'eb-garamond.woff2')))
  write(`${dir}/Invalid.otf`, 'Unreadable font')
  const { page, click } = await enrolledPage(t, { library })
  const faces = () => page.evaluate(() => [...document.fonts].filter(face => face.family.startsWith('Library')).length)
  await page.locator('#cards a[href="#project=design"]').click()
  const samples = page.locator('#project-samples .font-specimen')
  await samples.nth(1).waitFor()
  assert.equal(await faces(), 2)
  assert.equal(new Set(await samples.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontFamily))).size, 2)
  assert.ok(await samples.evaluateAll(nodes => nodes.every(node => node.textContent.includes('Aa') &&
    [...document.fonts].some(face => face.family === node.style.fontFamily && face.status === 'loaded'))))
  assert.equal(await page.locator('#project-samples .art.symbol').textContent(), 'OTF')
  await page.locator('#project-samples button').filter({ hasText: 'Serif.OTF' }).click()
  await page.locator('.local-preview .font-sample').waitFor()
  assert.equal(await faces(), 3)
  await click('Close')
  await page.locator('#browse-assets').click()
  await page.locator('#file-items .font-specimen').nth(1).waitFor()
  assert.equal(await faces(), 2)
  await page.locator('#go-home').click()
  assert.equal(await faces(), 0)
  await page.locator('#cards a[href="#assets=design"]').click()
  await page.locator('#file-items .font-specimen').nth(1).waitFor()
  await click('Lock')
  assert.equal(await faces(), 0)
})

test('the centered globe keeps clear of the wordmark and actions; Home resets filters without locking', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, origin, grant } = await enrolledPage(t, { library })
  await page.waitForFunction(() => document.querySelector('header video')?.currentTime > 0)
  assert.deepEqual(await page.locator('header video').evaluate(video => [
    video.duration, video.playbackRate, video.loop,
  ]), [30, 1, true])
  assert.deepEqual(await page.locator('link[rel=icon]').evaluateAll(async icons => Promise.all(icons.map(async icon => {
    const image = new Image(16, 16)
    image.src = icon.href
    await image.decode()
    return icon.getAttribute('href')
  }))), ['/favicon.ico', '/sunset.svg'])
  assert.equal(await page.locator('#go-home').innerHTML(), 'Inner Sanctum')
  assert.equal(await page.locator('#gate h1').innerHTML(), 'Inner Sanctum')
  for (const width of [320, 375, 760, 761, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const box = await page.locator('header .emblem').boundingBox()
    assert.ok(box.width >= 128 && Math.abs(box.width - box.height) < 1)
    assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1)
    for (const name of ['#go-home', '#open-chat', '#relock']) {
      const element = await page.locator(name).boundingBox()
      assert.ok(element.y + element.height <= box.y || element.x + element.width <= box.x || element.x >= box.x + box.width)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const home = page.getByRole('link', { name: 'Inner Sanctum home' })
  assert.equal(await home.getAttribute('href'), '/')
  const search = page.getByRole('searchbox')
  await search.fill('Field notes')
  await page.locator('#file-matches button').waitFor()
  assert.match(await page.locator('#file-matches a').textContent(), /1 matching file/)
  await home.click()
  assert.equal(await search.inputValue(), '')
  await page.locator('[data-preset=image]').click()
  await page.getByText(/4 files · Checked/).waitFor()
  await page.getByLabel('Project filter').selectOption('bijou')
  await page.getByText(/1 file · Checked/).waitFor()
  await home.click()
  assert.equal(page.url(), origin + '/')
  await page.locator('[data-view=files]').click()
  await page.getByText(/10 files · Checked/).waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'File type', exact: true }).inputValue(), '')
  assert.equal(await page.getByLabel('Project filter').inputValue(), '')
  await home.click()
  await page.getByRole('link', { name: /Bijou/ }).click()
  await page.locator('#project-title').waitFor()
  await home.click()
  assert.equal(page.url(), origin + '/')
  assert.equal((await post(origin, '/check', { grant })).status, 204)
  await page.getByRole('button', { name: 'Pause emblem animation' }).click()
  await page.waitForFunction(() => document.querySelector('header video').paused)
  await page.getByRole('button', { name: 'Play emblem animation' }).click()
  await page.waitForFunction(() => !document.querySelector('header video').paused)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => document.querySelector('header video').paused)
  await page.reload()
  await page.locator('#gate img').waitFor()
  assert.equal(await page.locator('#gate video').getAttribute('src'), null)
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    const globe = await page.locator('#gate .emblem').boundingBox()
    assert.ok(Math.abs(globe.x + globe.width / 2 - width / 2) < 1)
    assert.ok(globe.width > width * (width < 400 ? .65 : .25))
    assert.ok((await page.locator('#gate .entry').boundingBox()).y > globe.y + globe.height)
  }
  await page.locator('#gate .emblem').click()
  await page.waitForFunction(() => document.querySelector('#gate video').currentTime > 0)
})

test('a remembered sign-in opens files and galleries across tabs until the profile locks', browserOptions, async t => {
  const { library } = sampleMac(t)
  const { page, click, origin } = await enrolledPage(t, { library })
  await click('Lock')
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  await page.locator('[data-view=files]').click()
  await page.locator('#file-items button').first().waitFor()
  const auth = []
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/auth/') || ['/library/begin', '/library/verify'].includes(path)) auth.push([path, req.postDataJSON().action])
  })
  const resumed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
  await page.reload()
  const snapshot = await (await resumed).json()
  const { grant } = snapshot
  assert.ok(snapshot.remembered)
  assert.doesNotMatch(JSON.stringify(snapshot), /Field notes\.md/)
  assert.equal((await post(origin, '/library/begin', { grant })).status, 404)
  assert.equal((await post(origin, '/library/verify', { grant, challenge: 'bogus' })).status, 404)
  assert.equal((await post(origin, '/library/preview', { grant, id: 'invalid' })).status, 404)
  const poster = await post(origin, '/preview', { grant, id: 'barry:illustration' })
  assert.equal(poster.status, 200)
  assert.equal(poster.headers.get('content-type'), 'image/webp')
  await page.locator('#file-items').getByText('Field notes.md', { exact: true }).click()
  await page.locator('#detail').getByText(/A line of text/).waitFor()
  await page.keyboard.press('Escape')
  assert.deepEqual(auth, [['/auth/begin', 'resume'], ['/auth/finish', 'resume']])
  const other = await page.context().newPage()
  const signed = other.waitForResponse(res => res.url() === origin + '/auth/finish')
  await other.goto(origin + '/#assets=bijou')
  const second = (await (await signed).json()).grant
  assert.notEqual(second, grant)
  await other.locator('#file-items').getByText('Camera.png').waitFor()
  await other.locator('#go-home').click()
  await other.locator('#recent-files li').first().waitFor()
  await other.locator('#cards a[href="#project=bijou"]').click()
  await other.locator('#cover img').waitFor()
  await other.locator('#project-gallery').waitFor()
  assert.equal(await other.locator('#project-assets span').textContent(), '1')
  await click('Lock')
  await other.locator('#workspace').waitFor({ state: 'detached' })
  for (const token of [grant, second]) {
    assert.equal((await post(origin, '/library', { grant: token, view: 'files' })).status, 403)
    assert.equal((await post(origin, '/library/preview', { grant: token })).status, 403)
  }
})

test('plans check source-qualified selections, revisions, valid dates and private file safety', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-plans-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const session = { pages: new Set(['barry', 'bho']), tasks: { records: new Map([
    ['personal:1234567', { project: 'cove' }], ['work:1234567', { project: 'bho' }],
    ['personal:1234568', { project: 'barry', status: 'Completed' }],
  ]) } }
  const apply = input => planning(directory, input, session)
  const plan = { alias: 'barry', state: 'Active', progress: 'First pass', goal: 'Release', deadline: '2028-02-29',
    target: '2028-04', revisit: '', milestone: 'Review', lead: 'personal:1234567' }
  const save = change => apply({ action: 'plan', revision: 0, plan: { ...plan, ...change } }).status
  assert.equal(save({ lead: 'work:1234567' }), 409)
  assert.equal(save({ lead: 'personal:1234568' }), 409)
  assert.equal(save({ alias: '__proto__' }), 400)
  assert.equal(save({ target: '2027-00' }), 400)
  assert.equal(save({ deadline: '2026-02-29' }), 400)
  assert.equal(save({}), 200)
  assert.equal(save({}), 409)
  assert.equal(apply({ action: 'save', revision: 1, url: 'https://unknown.invalid/' }).status, 409)
  for (const [index, id] of ['personal:1234567', 'work:1234567'].entries()) {
    assert.equal(apply({ action: 'step', revision: index + 1, id, next: String(index), follow: '' }).status, 200)
  }
  const current = apply({ action: 'list' }).result
  assert.deepEqual(current.steps.map(entry => entry.next), ['0', '1'])
  assert.equal(current.plans[0].lead, 'personal:1234567')
  const file = join(directory, 'planning.json')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  writeFileSync(file, 'broken')
  assert.equal(save({}), 503)
  assert.equal(readFileSync(file, 'utf8'), 'broken')
})

test('private quick notes preserve old plans, enforce project and revision checks, and open no URLs', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-quick-notes-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'planning.json')
  const legacy = { revision: 5, plans: [], steps: [{ id: 'personal:1234567', next: 'Inspect artwork', follow: '' }], saved: [] }
  writeFileSync(file, JSON.stringify(legacy), { mode: 0o600 })
  const session = { pages: new Set(['bijou']) }
  const change = { action: 'note', revision: 5, id: '', text: 'Look at the poster 🎞️', alias: 'bijou',
    url: 'https://example.org/poster', archived: false }
  const request = fields => planning(directory, { ...change, ...fields }, session)
  assert.deepEqual(request({ action: 'list' }).result, { ...legacy, notes: [] })
  assert.deepEqual(JSON.parse(readFileSync(file)), legacy)
  for (const invalid of [{ alias: 'unknown' }, { alias: '__proto__' }, { archived: 1 }, { text: ' ' },
    { text: 'a'.repeat(2001) }, { text: '\0' }, { text: '\ud800' }, { url: 'file:///etc' },
    { url: 'javascript:alert(1)' }, { url: 'https://user:password@example.org/' }, { url: 'http://example.org\\suffix' }]) {
    assert.equal(request(invalid).status, 400)
  }
  assert.equal(request({ id: 'unknown' }).status, 409)
  const saved = request({ body: 'unrelated', updated: 4 })
  assert.equal(saved.status, 200)
  const [note] = saved.result.notes
  assert.deepEqual(Object.keys(note).sort(), ['alias', 'archived', 'id', 'text', 'updated', 'url'])
  assert.ok(note.updated > 4)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(request({ id: note.id }).status, 409)
  const archived = request({ revision: 6, id: note.id, text: 'Edit', archived: true, url: '' })
  assert.equal(archived.result.notes.length, 1)
  assert.equal(archived.result.notes[0].archived, true)
  assert.equal(request({ revision: 7, action: 'remove-note', id: '' }).status, 400)
  assert.deepEqual(request({ revision: 7, action: 'remove-note', id: note.id }).result, { ...legacy, revision: 8, notes: [] })
  const full = Array.from({ length: 500 }, () => ({ ...note, id: crypto.randomUUID() }))
  writeFileSync(file, JSON.stringify({ ...legacy, notes: full }))
  assert.equal(request({}).status, 422)
  assert.equal(request({ id: full.at(-1).id, text: 'Updated in place' }).status, 200)
  writeFileSync(file, JSON.stringify({ ...legacy, notes: [note, note] }))
  assert.equal(request({ action: 'list' }).status, 503)
  assert.equal(request({}).status, 503)
})

for (const secure of [false, true]) {
  test(`Home shortcuts (${secure ? 'private HTTPS' : 'localhost'}): Today, Continue, quick notes and connected projects`,
    browserOptions, async t => {
      const items = [
        { id: 'personal:1234567', title: 'Inspect the print', status: 'Pending', project: 'bijou', due: '2020-05-01', order: 1 },
        { id: 'work:1234567', title: 'Delegated proof', status: 'Pending', assignment: 'others', project: 'bho', due: '2020-05-01', order: 1 },
      ]
      const tasks = ({ action }) => {
        assert.equal(action, 'list')
        return { status: 200, result: { items, order: { ids: [items[0].id] }, unavailable: [], writable: ['personal'], workProject: 'bho' } }
      }
      const now = new Date()
      const date = new Date(now - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
      let loads = 0
      const calendar = () => {
        loads++
        return { events: [{ title: 'Proofs and mounts', start: date, end: '2099-01-01' }] }
      }
      const outside = []
      const { page, click, origin } = await enrolledPage(t, { tasks, calendar, tailnet: secure ? tailnet : undefined }, async page => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        page.on('request', r => { if (r.url().includes('example.org')) outside.push(r.url()) })
      })
      const editor = page.locator('#plan-editor'), start = page.locator('#start-items'), notes = page.locator('#note-list')
      const save = async () => {
        await editor.getByRole('button', { name: 'Save', exact: true }).click()
        await editor.waitFor({ state: 'hidden' })
      }
      const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open]')].every(d => d.scrollWidth <= d.clientWidth)))
      await page.locator('#start-today small').getByText(/1 due · 1 highlighted · 1 scheduled/).waitFor()
      await page.locator('#start-today').click()
      assert.match(await start.innerText(), /Inspect the print[\s\S]*Overdue[\s\S]*Proofs and mounts/)
      assert.doesNotMatch(await start.innerText(), /Delegated proof/)
      await click('Close shortcuts')
      await page.locator('#clear-calendar').click()
      await page.locator('#start-today').click()
      assert.doesNotMatch(await start.innerText(), /Proofs and mounts/)
      assert.match(await start.innerText(), /Calendar not loaded/)
      await page.keyboard.press('Escape')
      await page.locator('#quick-capture').click()
      await editor.getByLabel('Note', { exact: true }).fill('Snowpetrel <img>\nCheck rights')
      await editor.getByLabel('Related project').selectOption('bijou')
      const url = editor.getByLabel('Web link (optional)')
      await url.fill('https://user@example.org/private')
      assert.equal(await url.evaluate(input => input.checkValidity()), false)
      await url.fill('https://example.org/private')
      await save()
      await page.locator('#capture-status').getByText('Saved to Quick notes.').waitFor()
      assert.equal(page.url(), origin + '/')
      await page.keyboard.press('Control+k')
      await page.locator('#jump').fill('Snowpetrel')
      assert.equal(await page.locator('#jump-list button').count(), 0)
      await page.locator('#jump').clear()
      await click('Actions')
      await page.locator('#jump-list').getByText('Find quick notes').click()
      await notes.getByText(/Snowpetrel/).waitFor()
      assert.equal(await notes.locator('img').count(), 0)
      assert.equal(await notes.locator('a[target=_blank]').getAttribute('rel'), 'noopener noreferrer')
      await click('Draft task')
      assert.equal(await page.locator('#task-text').inputValue(), 'Check rights\n\nhttps://example.org/private')
      assert.equal(await page.locator('#task-destination').inputValue(), 'bijou')
      await click('Close task')
      await page.locator('#note-search').fill('Mountains')
      assert.equal(await notes.locator('article').count(), 0)
      await page.locator('#note-search').fill('Bijou rights')
      await notes.getByRole('link', { name: 'Bijou' }).click()
      await page.locator('#project-title').getByText('Bijou').waitFor()
      assert.equal(await page.locator('#back').textContent(), 'Quick notes')
      await click('Capture a note')
      assert.equal(await editor.getByLabel('Related project').inputValue(), 'bijou')
      await editor.getByLabel('Web link (optional)').fill('https://example.org/negative')
      await save()
      await click('Quick notes · 2')
      assert.equal(await page.locator('#note-project').inputValue(), 'bijou')
      await notes.getByText('example.org', { exact: true }).waitFor()
      assert.equal(await page.locator('#note-search').inputValue(), '')
      await notes.locator('article').first().getByText('Edit note').click()
      await editor.getByLabel('Show in').selectOption('archived')
      await save()
      assert.equal(await notes.locator('article').count(), 1)
      await page.locator('#note-status').selectOption('archived')
      await notes.getByText('Archived').waitFor()
      await notes.getByRole('link', { name: 'Bijou' }).click()
      await click('Open tasks · 1')
      await page.locator('#tasks-title:focus').waitFor()
      assert.equal(await page.locator('#task-project').inputValue(), 'bijou')
      assert.doesNotMatch(await page.locator('#task-list').innerText(), /Delegated/)
      await page.locator('#go-home').click()
      await page.locator('#start-continue').click()
      assert.deepEqual((await start.locator('strong').allTextContents()).slice(0, 3), ['Tasks', 'Bijou', 'Quick notes'])
      await start.getByText('Bijou', { exact: true }).click()
      await page.locator('#project-title:focus').waitFor()
      await page.keyboard.press('Control+k')
      await page.locator('#jump').fill('> capture')
      await page.locator('#jump').press('Enter')
      await editor.waitFor()
      assert.equal(await editor.getByLabel('Related project').inputValue(), 'bijou')
      await click('Close plan editor')
      await page.locator('#go-home').click()
      await page.locator('#start-projects').click()
      const rows = page.locator('#plan-rows')
      await rows.locator('.plan-row').first().waitFor()
      await rows.getByRole('button', { name: 'Edit plan: Bijou' }).click()
      await editor.getByLabel('Where it stands').fill('Notebook action')
      await editor.getByLabel('Review on').fill('2020-01-09')
      await save()
      await page.locator('#plan-filter').selectOption('due')
      assert.equal(await rows.locator('.plan-row').count(), 1)
      await rows.getByText(/Registry ·/).click()
      assert.ok(await rows.locator('details p').isVisible())
      await page.locator('#plan-filter').selectOption('')
      await page.locator('#plan-sort').selectOption('name')
      await page.locator('#plan-search').fill('Notebook Bijou')
      assert.equal(await rows.locator('.plan-row').count(), 1)
      await page.setViewportSize({ width: 320, height: 680 })
      await fits()
      await page.locator('#plan-nav [href="#notes"]').click()
      await notes.locator('article').first().waitFor()
      await fits()
      await notes.locator('article').first().getByText('Edit note').click()
      await fits()
      await click('Close plan editor')
      await page.locator('#go-home').click()
      await page.locator('#start-continue').click()
      await fits()
      await click('Clear recent destinations')
      assert.equal(await page.locator('#start-continue small').textContent(), 'Photo review')
      assert.equal(loads, 1)
      assert.deepEqual(outside, [])
      await click('Lock')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      assert.doesNotMatch(await page.content(), /Snowpetrel|Notebook action|Proofs and mounts/)
      await click('Unlock with passkey')
      await page.locator('#start-continue').click()
      assert.doesNotMatch(await start.innerText(), /Recent in this tab/)
      await start.getByText('Quick notes', { exact: true }).click()
      await notes.getByText(/Snowpetrel/).waitFor()
      await click('Lock')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })
}

test('the reader uses fixed public sources, filters EFF, rejects unsafe XML and keeps front-page order', async () => {
  const opml = readFileSync(join(import.meta.dirname, 'barry-feeds.opml'), 'utf8')
  assert.deepEqual([...opml.matchAll(/xmlUrl="([^"]+)"/g)].map(match => match[1]), feeds.map(([, url]) => url))
  const entry = url => `<entry><title>Title &amp; text</title><published>2026-12-20T15:00:00Z</published>
    <link href="${url}"/><link rel="self" href="https://bad.invalid/"/></entry>`
  const xml = `<feed>${entry('https://www.eff.org/deeplinks/story')}${entry('https://www.eff.org/updates/story')}
    ${entry('javascript:alert(1)')}${entry('https://secret@bad.invalid/')}</feed>`
  assert.equal(parseFeed(xml, 'EFF Deeplinks').length, 1)
  assert.equal(parseFeed(xml, 'Other').length, 2)
  assert.throws(() => parseFeed(`<!DOCTYPE feed>${xml}`, 'Other'))
  let count = 0, now = 100_000
  const read = readingSource(async (url, options) => {
    count++
    assert.equal(options.redirect, 'error')
    if (now > 100_000) throw new Error('offline')
    if (url.endsWith('/topstories.json')) return Response.json([9, 2, 7])
    if (url.includes('/item/')) {
      const id = Number(url.match(/(\d+)\.json/)[1])
      return Response.json({ id, time: 1000 + id, title: `Entry ${id}`, url: 'javascript:alert(1)' })
    }
    if (url === feeds[0][1]) return new Response('offline', { status: 503 })
    return new Response(xml)
  }, () => now)
  const session = {}
  await read('list', session)
  assert.equal(count, 0)
  const { groups } = await read('all', session)
  assert.equal(count, 12)
  assert.equal(groups[0].failed, true)
  assert.equal(groups[1].items.length, 1)
  assert.deepEqual(groups.at(-1).items.map(item => item.title), ['Entry 9', 'Entry 2', 'Entry 7'])
  assert.ok(groups.at(-1).items.every(item => item.url === item.discussion))
  assert.equal(await read('https://bad.invalid', session), undefined)
  now += 32_000
  const offline = await read('all', session)
  assert.deepEqual(offline.groups[1].items, groups[1].items)
  assert.deepEqual(offline.groups.at(-1).items, groups.at(-1).items)
  assert.ok(offline.groups.every(group => group.failed))
  assert.equal(offline.groups.at(-1).checked, 100_000)
})

test('Hacker News shares requests per order and keeps each tab’s selected list on refresh and failure', async () => {
  const base = 'https://hacker-news.firebaseio.com/v0/'
  const calls = []
  let now = 100_000
  const read = readingSource(async url => {
    calls.push(url)
    if (url === base + 'topstories.json') return Response.json([7, 9])
    if (url === base + 'newstories.json') {
      if (now > 100_000) throw new Error('offline')
      return Response.json(Array.from({ length: 35 }, (_, i) => i + 101))
    }
    if (!url.startsWith(base)) return sampleFeed(1)
    const id = Number(url.match(/item\/(\d+)\.json/)[1])
    return Response.json({ id, time: id, title: `Story ${id}`, deleted: id === 102,
      url: id < 100 ? 'https://example.org/repeated' : undefined })
  }, () => now)
  const first = {}, second = {}
  const [top] = await Promise.all([read('hn', first), read('hn', second)])
  assert.deepEqual(calls, [base + 'topstories.json', base + 'item/7.json', base + 'item/9.json'])
  assert.equal(top.groups.at(-1).order, 'top')
  assert.equal(first.stories[0].discussion, 'https://news.ycombinator.com/item?id=7')
  calls.length = 0
  const [recent] = await Promise.all([read('hn-new', second), read('hn-new', {})])
  const list = recent.groups.at(-1)
  assert.equal(list.order, 'new')
  assert.equal(list.items.length, 29)
  assert.deepEqual(list.items.slice(0, 2).map(item => item.rank), [1, 3])
  assert.equal(list.items.at(-1).title, 'Story 130')
  assert.deepEqual((await read('list', first)).groups.at(-1), top.groups.at(-1))
  assert.deepEqual((await read('hn-new', second)).groups.at(-1), list)
  assert.equal(calls.length, 1 + 30)
  calls.length = 0
  now += 31_000
  const stale = await read('all', second)
  assert.deepEqual(calls, [...feeds.map(([, url]) => url), base + 'newstories.json'])
  assert.equal(stale.groups.at(-1).failed, true)
  assert.deepEqual(stale.groups.at(-1).items, list.items)
  assert.deepEqual((await read('list', first)).groups.at(-1), top.groups.at(-1))
})

function sampleFeed(index) {
  const id = index === 7 ? 0 : index // Two publishers link to the same article.
  const title = `Publisher story ${index}` + (index === 7 ? ' <img src="https://bad.invalid">' : '')
  return new Response(`<rss><channel>
    <item><title><![CDATA[${title}]]></title><link>https://example.org/deeplinks/${id}</link>
      <pubDate>2026-12-1${index}T12:00:00Z</pubDate></item>
    <item><title>Unsafe link</title><link>javascript:alert(1)</link><pubDate>2026-12-22</pubDate></item>
  </channel></rss>`)
}

test('Home shares feed requests, retries failed publishers and separates automatic and manual freshness', async () => {
  let now = 100_000
  const calls = []
  const urls = feeds.map(([, url]) => url)
  const read = readingSource(async url => {
    calls.push(url)
    if (calls.length === 1) throw new Error('offline')
    return sampleFeed(urls.indexOf(url))
  }, () => now)
  const [a, b] = await Promise.all([read('home', {}), read('home', {})])
  assert.deepEqual(a.groups, b.groups)
  assert.deepEqual(calls, urls)
  assert.equal(a.groups[0].failed, true)
  assert.equal(a.groups.at(-1).checked, undefined)
  now += 29_999
  await read('feeds', {})
  assert.equal(calls.length, 8)
  now++
  const recovered = await read('home', {})
  assert.equal(recovered.groups[0].checked, now)
  assert.deepEqual(calls.slice(8), urls.slice(0, 1))
  now += 270_000
  await read('home', {})
  assert.deepEqual(calls.slice(9), urls.slice(1))
  now += 30_000
  await read('feeds', {})
  assert.deepEqual(calls.slice(16), urls)
})

const skyDid = 'did:plc:' + 'a'.repeat(24)
const skyOwner = 'did:plc:h265xwbc5m2suv5ne65yvujl'
function skyPost(key, text, did = skyDid) {
  return {
    uri: `at://${did}/app.bsky.feed.post/${key}`,
    author: { did, handle: 'writer.example', displayName: 'Writer', avatar: 'https://bad.invalid/avatar' },
    record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-12-19T10:00:00Z' },
    likeCount: 12, replyCount: 1, embed: { uri: 'https://bad.invalid/embed' },
  }
}

test('Bluesky uses public Discover order, fixed destinations, bounded text and a shared last good result', async () => {
  const first = skyPost('one', 'First post')
  const second = { ...skyPost('two', 'Second post'), likeCount: 2000 }
  const hidden = skyPost('hidden', 'Unwanted')
  const feed = [
    { post: first }, { post: first }, { post: { ...hidden, uri: 'javascript:alert(1)' } },
    { post: { ...hidden, uri: hidden.uri + '/../other' } },
    { post: { ...hidden, author: { ...hidden.author, did: 'did:web:other.invalid' } } },
    { post: { ...hidden, labels: [{ val: 'graphic-media' }] } },
    { post: { ...hidden, author: { ...hidden.author, labels: [{ val: '!no-unauthenticated' }] } } },
    { post: { ...hidden, record: { ...hidden.record, labels: { values: [{ val: 'nudity' }] } } } },
    { post: hidden, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } },
    { post: { ...hidden, record: { ...hidden.record, reply: {} } } },
    { post: second }, ...Array.from({ length: 15 }, (_, i) => ({ post: skyPost(i, 'Extra post') })),
  ]
  let now = 500_000
  const calls = []
  const read = blueskySource(async (url, options) => {
    calls.push({ url: new URL(url), options })
    if (calls.length === 2) throw new Error('private network diagnostic')
    return Response.json({ feed })
  }, () => now)
  const [a, b] = await Promise.all([read('list'), read('refresh')])
  assert.equal(calls.length, 1)
  const { url, options } = calls[0]
  assert.equal(url.origin + url.pathname, 'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed')
  assert.equal(url.searchParams.get('feed'), 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  assert.equal(options.headers, undefined)
  assert.equal(a, b)
  assert.equal(a.posts.length, 12)
  assert.deepEqual(a.posts.slice(0, 2).map(item => item.text), ['First post', 'Second post'])
  assert.equal(a.posts[0].url, `https://bsky.app/profile/${skyDid}/post/one`)
  assert.doesNotMatch(JSON.stringify(a), /bad.invalid|Unwanted/)
  now += 35_000
  assert.equal(await read('list'), a)
  const stale = await read('refresh')
  assert.deepEqual(stale, { ...a, failed: true })
  assert.equal(await read('refresh'), stale)
  now += 31_000
  assert.equal((await read('list')).checked, now)
  assert.equal(calls.length, 3)
  for (const response of [new Response('', { status: 302 }), new Response('not JSON'),
    new Response('{"feed":[]}', { headers: { 'content-length': '2000001' } })]) {
    assert.deepEqual(await blueskySource(async () => response)('list'), { posts: [], failed: true })
  }
})

test('Bluesky Following reads only public follows, checks authorship, and never substitutes Discover', async () => {
  const other = 'did:web:other.example'
  const hidden = 'did:web:hidden.example'
  const subject = { did: skyOwner }
  const recent = skyPost('two', 'Most recent', other)
  recent.record.createdAt = '2026-12-20T12:00:00Z'
  const calls = []
  let now = 100_000, wrongOwner = false
  const read = blueskySource(async (url, options) => {
    const { origin, pathname, searchParams } = new URL(url)
    calls.push([origin, pathname, Object.fromEntries(searchParams), options])
    if (pathname.endsWith('.getFeed')) return Response.json({ feed: [{ post: skyPost('three', 'Discover only', hidden) }] })
    if (pathname.endsWith('.getFollows')) {
      if (wrongOwner) return Response.json({ subject: { did: other }, follows: [{ did: hidden }] })
      return Response.json(searchParams.has('cursor') ? { subject, follows: [{ did: other }, { did: skyDid }] }
        : { subject, follows: [{ did: skyDid }, subject, { did: hidden, labels: [{}] }, { did: 'https://bad.invalid' }],
          cursor: 'next&page' })
    }
    if (searchParams.get('actor') === other) return Response.json({ feed: [{ post: recent }, { post: recent }] })
    return Response.json({ feed: [
      { post: skyPost('one', 'From a follow') }, { post: skyPost('repost', 'Unwanted'), reason: {} },
      { post: skyPost('reply', 'Unwanted'), reply: {} }, { post: skyPost('unrelated', 'Unwanted', hidden) },
      { post: { ...skyPost('wrong', 'Unwanted', hidden), author: { did: skyDid, handle: 'looks.real' } } },
      { post: { ...skyPost('label', 'Unwanted'), labels: [{}] } },
    ] })
  }, () => now)
  const discover = await read('list', 'discover')
  const [a, b] = await Promise.all([read('list', 'following'), read('refresh', 'following')])
  assert.equal(a, b)
  assert.equal(a.partial, false)
  assert.deepEqual(a.posts.map(p => p.text), ['Most recent', 'From a follow'])
  assert.doesNotMatch(JSON.stringify(a), /Unwanted|Discover|hidden|bad.invalid/)
  assert.deepEqual(calls.slice(1).map(([, path, params]) => [path, params]), [
    ['/xrpc/app.bsky.graph.getFollows', { actor: skyOwner, limit: '100' }],
    ['/xrpc/app.bsky.graph.getFollows', { actor: skyOwner, limit: '100', cursor: 'next&page' }],
    ...[skyDid, other].map(actor => ['/xrpc/app.bsky.feed.getAuthorFeed', { actor, filter: 'posts_no_replies', limit: '8' }]),
  ])
  for (const [origin, , , options] of calls) {
    assert.equal(origin, 'https://public.api.bsky.app')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.headers, undefined)
    assert.equal(options.redirect, 'error')
  }
  now += 31_000
  wrongOwner = true
  assert.equal(await read('list', 'following'), a)
  assert.deepEqual(await read('refresh', 'following'), { ...a, failed: true })
  assert.equal(await read('list', 'discover'), discover)
  assert.equal(calls.length, 6)
  assert.equal(read('list', 'invalid'), undefined)
})

test('Bluesky Following bounds pages, parallel requests and output, and flags incomplete checks', async () => {
  let active = 0, peak = 0, pages = 0, feeds = 0
  const read = blueskySource(async url => {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith('.getFollows')) {
      const follows = Array.from({ length: 10 }, (_, i) => ({ did: `did:web:${pages}-${i}.example` }))
      return Response.json({ subject: { did: skyOwner }, follows, cursor: `page${++pages}` })
    }
    feeds++
    peak = Math.max(++active, peak)
    await new Promise(resolve => setImmediate(resolve))
    active--
    const actor = searchParams.get('actor')
    if (actor === 'did:web:0-0.example') throw new Error('Private diagnostic')
    return Response.json({ feed: [{ post: skyPost('one', 'Followed post', actor) }] })
  })
  const result = await read('list', 'following')
  assert.equal(pages, 2)
  assert.equal(feeds, 20)
  assert.equal(peak, 6)
  assert.equal(result.posts.length, 12)
  assert.ok(result.partial)
  assert.doesNotMatch(JSON.stringify(result), /0-0\.example|diagnostic/)
  const empty = blueskySource(async () => Response.json({ subject: { did: skyOwner }, follows: [] }))
  assert.deepEqual((await empty('list', 'following')).posts, [])
})

test('personal calendar bounds dates, isolates exceptions by UID and omits metadata and cancelled occurrences', () => {
  const event = text => `BEGIN:VEVENT\n${text}\nEND:VEVENT`
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0',
    event('UID:a\nDTSTART:20261221T160000Z\nRRULE:FREQ=DAILY;COUNT=6\nEXDATE:20261223T160000Z\nSUMMARY:Series'),
    event('UID:a\nRECURRENCE-ID:20261224T160000Z\nSTATUS:CANCELLED'),
    event('UID:a\nRECURRENCE-ID:20261225T160000Z\nDTSTART:20261225T190000Z\nSUMMARY:Moved'),
    event('UID:b\nDTSTART;VALUE=DATE:20261223\nSUMMARY:Day\nDESCRIPTION:Hidden\nLOCATION:Hidden'),
    event('UID:c\nDTSTART;VALUE=DATE:20271223\nSUMMARY:Future'),
    event('UID:d\nDTSTART:20261226T160000Z\nSTATUS:CANCELLED'),
    'END:VCALENDAR'].join('\r\n')
  const result = upcoming(body, new Date('2026-12-22T12:00'))
  assert.equal(result.partial, false)
  assert.deepEqual(result.events.map(item => item.title), ['Series', 'Day', 'Moved', 'Series'])
  assert.equal(result.events[1].end, '2026-12-24')
  assert.equal(result.events[2].start, '2026-12-25T19:00:00.000Z')
  assert.doesNotMatch(JSON.stringify(result), /Hidden|UID|DESCRIPTION/)
})

test('calendar reads use only the Keychain URL, refuse redirects and never return credentials or diagnostics', async () => {
  const secret = 'a'.repeat(32)
  const url = `https://calendar.google.com/calendar/ical/owner%40example.invalid/private-${secret}/basic.ics`
  let address, calls = 0
  const read = calendarSource({ key: { read: () => address }, get: async (target, options) => {
    assert.equal(target, url)
    assert.equal(options.redirect, 'error')
    if (++calls === 1) throw new Error(url)
    if (calls === 2) return new Response('', { status: 302 })
    return new Response('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR')
  } })
  const signal = new AbortController().signal
  for (address of [null, url + '?other', url.replace('owner%40', '%2f'), url.replace('google.com', 'google.com.invalid')]) {
    assert.equal((await read(signal)).error, 'key')
  }
  assert.equal(calls, 0)
  address = url
  for (let i = 0; i < 2; i++) assert.deepEqual(await read(signal), { error: 'unavailable' })
  assert.deepEqual((await read(signal)).events, [])
  assert.equal(calls, 3)
})

test('calendar reads share only in-flight work and cancel when the last tab locks', async () => {
  const key = { read: () => `https://calendar.google.com/calendar/ical/owner/private-${'a'.repeat(32)}/basic.ics` }
  const requests = []
  const read = calendarSource({ key, get: (_, { signal }) => new Promise((resolve, reject) => {
    requests.push({ signal, resolve })
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }) })
  const one = new AbortController(), two = new AbortController()
  const left = read(one.signal), right = read(two.signal)
  await Promise.resolve()
  assert.equal(requests.length, 1)
  one.abort()
  assert.equal(requests[0].signal.aborted, false)
  requests[0].resolve(new Response('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR'))
  await assert.rejects(left, { name: 'AbortError' })
  assert.deepEqual((await right).events, [])
  const again = read(two.signal)
  await Promise.resolve()
  assert.equal(requests.length, 2)
  two.abort()
  assert.ok(requests[1].signal.aborted)
  await assert.rejects(again, { name: 'AbortError' })
})

test('Home: overlapping times include events past the cutoff and ignore all-day, adjacent and zero-length entries',
  browserOptions, async t => {
    const now = Date.now()
    const when = minutes => new Date(now + 60_000 * minutes).toISOString()
    const allDay = { title: 'Holiday', start: when(-1440).slice(0, 10), end: when(2880).slice(0, 10) }
    const events = [['Ended', -30, -1], ['Morning', -5, 30], ['Reminder', 10, 10],
      ['Adjacent', 30, 60], ['First team', 90, 120], ['Second team', 105, 135]]
      .map(([title, start, end]) => ({ title, start: when(start), end: when(end) }))
    const { page } = await homePage(t, { calendar: () => ({ events: [allDay, ...events] }) })
    const list = page.locator('#calendar-list')
    await list.getByText('First team').waitFor()
    assert.deepEqual(await list.locator('strong').allTextContents(), ['Holiday', 'Morning', 'Reminder', 'Adjacent', 'First team'])
    assert.deepEqual(await list.locator('.overlap strong').allTextContents(), ['First team'])
    assert.match(await list.textContent(), /Overlapping times/)
    assert.doesNotMatch(await list.textContent(), /conflict/i)
    await page.locator('#calendar-ahead').click()
    await page.locator('#date-rows').getByText('Second team').waitFor()
  })

test('Home: Agenda clears an overlap when an event outside the displayed five ends', browserOptions, async t => {
  const now = Date.parse('2026-12-23T15:00:00Z')
  const when = minutes => new Date(now + 60_000 * minutes).toISOString()
  const events = [
    ...Array.from({ length: 4 }, (_, i) => ({ title: `Day ${i}`, start: '2026-12-22', end: '2026-12-25' })),
    { title: 'Workshop', start: when(-5), end: when(60) },
    { title: 'Brief call', start: when(2), end: when(7) },
  ]
  let reads = 0
  const calendar = () => { reads++; return { events } }
  const { page, click } = await enrolledPage(t, { calendar }, page => page.clock.install({ time: now }))
  await click('Show Agenda layout')
  const list = page.locator('#calendar-list')
  await list.locator('.overlap').getByText('Workshop').waitFor()
  assert.doesNotMatch(await list.textContent(), /Brief call/)
  await page.clock.fastForward(8 * 60_000)
  assert.match(await list.textContent(), /Workshop/)
  assert.doesNotMatch(await list.textContent(), /Overlapping times/)
  assert.equal(reads, 1)
})

const exampleInbox = {
  total: 360, unread: 105,
  messages: Array.from({ length: 8 }, (_, i) => ({
    sender: `Sender ${i}`, subject: `Sailcloth receipt ${i}`, date: i ? Date.UTC(2026, 11, 4) : null, unread: i < 2,
  })),
}

test('Inbox: only a signed-in load works; a late provider result cannot cross a lock', browserOptions, async t => {
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  let reads = 0
  const mailbox = signal => {
    if (++reads === 1) return { error: 'setup' }
    started.resolve(signal)
    return pending.promise
  }
  const { page, origin, grant, click } = await enrolledPage(t, { mailbox })
  await page.locator('#inbox-status').getByText(/Set up mailbox.org/).waitFor()
  const load = { action: 'load', grant }
  for (const extra of [{ action: 'send' }, { action: 'delete' }, { folder: 'Sent' }, { body: true }, { password: 'fake' }]) {
    assert.equal((await post(origin, '/inbox', { ...load, ...extra })).status, 400)
  }
  assert.equal((await post(origin, '/inbox', load, 'https://wrong.invalid')).status, 403)
  assert.equal((await post(origin, '/inbox', { action: 'load' })).status, 403)
  assert.equal(reads, 1)
  const result = post(origin, '/inbox', load)
  const job = await started.promise
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  await locked
  assert.ok(job.aborted)
  pending.resolve(exampleInbox)
  const reply = await result
  assert.equal(reply.status, 403)
  assert.equal(reply.headers.get('cache-control'), 'no-store')
  assert.doesNotMatch(await reply.text(), /Sailcloth|Sender/)
  assert.equal((await post(origin, '/inbox', load)).status, 403)
  assert.equal(reads, 2)
})

test('Inbox: setup, refresh, cancellation, offline and hidden panels remove headers and unread counts',
  browserOptions, async t => {
    let next = { error: 'setup' }, reads = 0
    const mailbox = signal => {
      reads++
      return typeof next === 'function' ? next(signal) : next
    }
    const { page, click } = await enrolledPage(t, { mailbox })
    const panel = page.locator('#inbox-panel')
    const badge = page.locator('#open-inbox b')
    const rows = panel.locator('li')
    const empty = async () => {
      assert.equal(await rows.count(), 0)
      assert.ok(await badge.isHidden())
      assert.equal(await badge.textContent(), '')
      assert.equal(await page.locator('#open-inbox').getAttribute('aria-label'), null)
      assert.doesNotMatch(await page.content(), /Sailcloth|Provider detail/)
    }
    await click('Setup guide')
    await page.locator('#detail .guide-body').filter({ hasText: 'Set up on the host Mac' }).waitFor()
    await click('Close')
    for (const [value, text] of [[{ error: 'auth' }, /Sign-in failed/],
      [() => { throw new Error('Provider detail') }, /Inbox unavailable/],
      [{ total: 0, unread: 0, messages: [] }, /Inbox empty/]]) {
      next = value
      await click('Refresh inbox')
      await panel.getByText(text).waitFor()
      await empty()
    }
    next = { ...exampleInbox, partial: true, unread: null }
    await click('Refresh inbox')
    await panel.getByText(/Some headers are missing/).waitFor()
    assert.ok(await badge.isHidden())
    assert.doesNotMatch(await panel.locator('#inbox-status').textContent(), /unread/)
    await click('Clear inbox view')
    await empty()

    const started = Promise.withResolvers(), cancelled = Promise.withResolvers()
    next = signal => new Promise(resolve => {
      signal.addEventListener('abort', () => { cancelled.resolve(); resolve(exampleInbox) }, { once: true })
      started.resolve()
    })
    await click('Refresh inbox')
    await started.promise
    await click('Clear inbox view')
    await cancelled.promise
    await empty()
    next = exampleInbox
    await click('Refresh inbox')
    await rows.nth(7).waitFor()
    assert.equal(await badge.innerText(), '99+')
    assert.equal(await page.locator('#open-inbox').getAttribute('aria-label'), 'Inbox, 105 unread')
    assert.match(await panel.innerText(), /8 of 360 · 105 unread/)
    assert.equal(await rows.getByRole('img', { name: 'Unread' }).count(), 2)
    assert.equal(await rows.first().locator('time').innerText(), 'Undated')
    const before = reads
    await page.locator('#home-sections').click()
    await page.getByLabel('Show Inbox on Home').uncheck()
    await click('Close sections')
    assert.ok(await panel.isHidden())
    await empty()
    await page.locator('#open-inbox').click()
    await panel.getByText(/Inbox cleared/).waitFor()
    assert.equal(reads, before)
    await click('Refresh inbox')
    await rows.first().waitFor()
    await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    await empty()
    await click('Lock')
    await visibility(page, true)
    await click('Unlock with passkey')
    await panel.waitFor()
    assert.equal(reads, before + 1)
    await visibility(page, false)
    await rows.first().waitFor()
    assert.equal(reads, before + 2)
  })

test('Home feeds open on remembered sign-in without extra prompts or contacting third parties from the browser',
  browserOptions, async t => {
    let calendarReads = 0, postReads = 0, inboxReads = 0, fail = false
    const mailbox = () => { inboxReads++; return exampleInbox }
    const time = hours => new Date(Date.now() + hours * 3_600_000).toISOString()
    const events = Array.from({ length: 6 }, (_, i) => ({
      title: `Appointment ${i + 1}`, start: time(2 * i + 1), end: time(2 * i + 2),
    }))
    const calendar = async () => {
      calendarReads++
      return fail ? { error: 'unavailable' } : { events: [...events, { title: 'Already ended', start: time(-2), end: time(-1) }] }
    }
    const bluesky = blueskySource(async url => {
      if (url.includes('.getFollows?')) return Response.json({ subject: { did: skyOwner }, follows: [{ did: skyDid }] })
      postReads++
      return Response.json({ feed: [{ post: skyPost('one', 'First post <img src="https://bad.invalid">') }] })
    })
    const cloud = cloudFixture()
    cloud.saved = `${account}:${cloudToken}`
    const studio = studioFixture()
    studio.saved = fakeKey
    const { library } = sampleMac(t)
    const reading = readingSource(async () => sampleFeed(1))
    const { page, click, origin, grant } = await enrolledPage(t, {
      calendar, bluesky, library, reading, mailbox, cloudflare: cloud.cloudflare, chat: studio.chat,
    })
    await page.locator('#calendar-list').getByText('Appointment 1').waitFor()
    await page.locator('#bluesky-posts a').waitFor()
    await page.locator('#inbox-list li').first().waitFor()
    assert.equal(await page.locator('#calendar-list li').count(), 5)
    assert.doesNotMatch(await page.locator('#calendar-list').textContent(), /Already ended|Appointment 6/)
    assert.equal((await post(origin, '/bluesky', { grant, action: 'post' })).status, 400)
    assert.equal((await post(origin, '/bluesky', { grant, action: 'list', feed: 'other' })).status, 400)
    await click('Lock')
    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await page.locator('#calendar-list li').first().waitFor()
    await page.locator('#inbox-list li').first().waitFor()
    const outgoing = []
    await page.context().route('**/*', route => {
      const r = route.request()
      if (new URL(r.url()).origin === origin) return route.continue()
      outgoing.push([r.url(), r.headers().referer, r.postData()])
      return route.fulfill({ contentType: 'text/html', body: 'External post' })
    })
    const requests = []
    page.on('request', req => requests.push(new URL(req.url()).pathname))
    const resume = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    const inbox = page.waitForResponse(res => res.url() === origin + '/inbox')
    await page.reload()
    const session = await (await resume).json()
    assert.ok(session.remembered)
    assert.doesNotMatch(JSON.stringify(session), /Appointment|First post|zone1\.example|Publisher story|Sailcloth/)
    assert.equal(session.mailbox, true)
    const reply = await inbox
    assert.equal(reply.headers()['cache-control'], 'no-store')
    assert.deepEqual(reply.request().postDataJSON(), { action: 'load', grant: session.grant })
    assert.deepEqual(await reply.json(), exampleInbox)
    await page.locator('#inbox-list').getByText('Sailcloth receipt 0').waitFor()
    const listed = page.locator('#bluesky-posts')
    await listed.getByText(/First post <img/).waitFor()
    await page.locator('#calendar-list').getByText('Appointment 1').waitFor()
    await page.locator('#headline-list').getByText('Publisher story 1').waitFor()
    await page.getByText('zone1.example').waitFor()
    assert.equal(await page.locator('#home-feeds img').count(), 0)
    assert.equal(await page.locator('#home-feeds').getByRole('button', { name: 'Verify with passkey' }).count(), 0)
    assert.equal(await listed.locator('a').getAttribute('target'), '_blank')
    assert.equal(await listed.locator('a').getAttribute('rel'), 'noopener noreferrer')
    assert.match(await listed.textContent(), /12 likes · 1 reply/)
    assert.equal(calendarReads, 3)
    assert.equal(inboxReads, 3)
    assert.equal(postReads, 1)
    for (const width of [320, 390, 760, 761, 860, 961, 1101, 1250, 1440]) {
      await page.setViewportSize({ width, height: 780 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.ok(await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect()
        const orb = rect('#palantir'), actions = rect('.session-actions')
        return rect('#go-home').right < actions.left && (actions.bottom <= orb.top || actions.left >= orb.right)
      }), `Inbox header at ${width}px`)
    }
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Sailcloth')
    assert.equal(await page.locator('#jump-list button').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.library-tools input').fill('Sailcloth')
    assert.equal(await page.locator('#cards a, #guide-matches button').count(), 0)
    await page.locator('#open-inbox').click()
    await page.locator('#inbox-panel:focus').waitFor()
    assert.equal(inboxReads, 3)
    await page.locator('#bluesky-panel a[href="#account"]').click()
    await page.locator('#account-links').getByText(/Bluesky Following/).waitFor()
    await page.locator('#account-links').getByText(/Leaflet Reader/).waitFor()
    assert.equal(await page.locator('#account-links a').count(), 5)
    assert.equal(await page.locator('#account-links a').nth(1).getAttribute('href'), 'https://bsky.app/profile/badgernomad.lounge.fyi')
    await page.locator('#plan-nav a[href="#ahead"]').click()
    await page.locator('#date-rows').getByText('Appointment 6').waitFor()
    assert.equal(await page.locator('#date-rows button').count(), 0)
    assert.equal(await page.locator('#date-tools').isVisible(), true)
    await page.locator('#plan-nav a[href="#review"]').click()
    await page.locator('#date-rows').getByText('Appointment 1').waitFor()
    await page.locator('#date-rows').getByText('Start a plan').first().waitFor()
    await click('Clear events')
    await page.locator('#go-home').click()
    await page.locator('#bluesky-posts a').waitFor()
    assert.doesNotMatch(await page.content(), /Appointment 1/)
    assert.equal(calendarReads, 3)
    await click('Load calendar')
    await page.locator('#calendar-list li').first().waitFor()
    fail = true
    await click('Refresh calendar')
    await page.getByText(/Showing the previous results/).waitFor()
    assert.equal(calendarReads, 5)
    assert.equal(await page.locator('#calendar-list li').count(), 5)
    assert.deepEqual(outgoing, [])
    assert.deepEqual(requests.filter(p => ['/library/begin', '/library/verify'].includes(p)), [])
    assert.ok(requests.includes('/planning') && requests.includes('/library'))
    for (const [path, action] of [['/calendar', 'load'], ['/inbox', 'load'], ['/bluesky', 'list'], ['/cloudflare', 'list'], ['/reading', 'home']]) {
      assert.equal((await post(origin, path, { grant: session.grant, action }, 'https://bad.invalid')).status, 403)
    }
    const opened = page.context().waitForEvent('page')
    await listed.locator('a').click()
    const external = await opened
    await external.waitForLoadState()
    assert.deepEqual(outgoing, [[`https://bsky.app/profile/${skyDid}/post/one`, undefined, null]])
    await external.close()
    const webmail = page.context().waitForEvent('page')
    await page.locator('#inbox-web').click()
    const web = await webmail
    await web.waitForLoadState()
    assert.deepEqual(outgoing.at(-1), ['https://app.mailbox.org/', undefined, null])
    await web.close()
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage])), /Sailcloth/)
    await page.locator('#open-chat').click()
    await page.locator('#prompt').fill('Hello')
    await click('Send')
    await page.getByText('A local answer.').waitFor()
    assert.doesNotMatch(studio.requests.at(-1).body, /Sailcloth|Appointment|First post|writer\.example|zone1\.example|Publisher story|deeplinks/i)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Sailcloth|Appointment|First post|writer\.example|zone1\.example|badgernomad\.lounge|Publisher story/i)
    for (const [path, action] of [['/calendar', 'load'], ['/inbox', 'load'], ['/bluesky', 'refresh'], ['/cloudflare', 'list'], ['/reading', 'home']]) {
      assert.equal((await post(origin, path, { grant: session.grant, action })).status, 403)
    }
  })

test('Home opens on Following, isolates a late Discover response and resets on lock', browserOptions, async t => {
  let finish, discoverCalls = 0
  const now = Date.now()
  const actions = []
  const bluesky = async (action, feed) => {
    actions.push([action, feed])
    if (feed === 'discover' && ++discoverCalls === 2) await new Promise(resolve => { finish = resolve })
    const item = { text: feed === 'following' ? 'Followed text' : 'Discovery text',
      url: `https://bsky.app/profile/${skyDid}/post/${feed}`, published: now, likes: 1, replies: 0, handle: 'writer.example' }
    return { checked: now, posts: [item], partial: feed === 'following' }
  }
  const { page, click } = await homePage(t, { bluesky })
  const panel = page.locator('#bluesky-panel')
  const posts = panel.locator('ol')
  await posts.getByText('Followed text').waitFor()
  assert.deepEqual(actions, [['list', 'following']])
  assert.equal(await panel.locator('button[aria-pressed=true]').textContent(), 'Following')
  assert.match(await panel.innerText(), /Some accounts/)
  await click('Discover')
  await posts.getByText('Discovery text').waitFor()
  assert.doesNotMatch(await panel.innerText(), /Followed text|Some accounts/)
  const checking = page.waitForRequest(req => req.url().endsWith('/bluesky') && req.postDataJSON().action === 'refresh')
  await click('Refresh Bluesky')
  await checking
  await panel.getByText('Checking Bluesky Discover…').waitFor()
  await click('Following')
  await posts.getByText('Followed text').waitFor()
  finish()
  await panel.locator('#bluesky-refresh:enabled').waitFor()
  assert.doesNotMatch(await posts.innerText(), /Discovery text/)
  assert.deepEqual(actions, [['list', 'following'], ['list', 'discover'], ['refresh', 'discover'], ['list', 'following']])
  await click('Discover')
  await posts.getByText('Discovery text').waitFor()
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Discovery text|Followed text/)
  await click('Unlock with passkey')
  await posts.getByText('Followed text').waitFor()
  assert.equal(await panel.locator('button[aria-pressed=true]').textContent(), 'Following')
})

test('Home feeds wait for a visible view, recover independently and advance the local agenda without polling Google',
  browserOptions, async t => {
    let reads = 0
    const now = Date.parse('2026-12-23T12:00:00Z')
    const calendar = async () => {
      reads++
      return { events: [{ title: 'Brief meeting', start: new Date(now).toISOString(), end: new Date(now + 60_000).toISOString() }] }
    }
    const actions = []
    const bluesky = async action => {
      actions.push(action)
      return action === 'list' ? { failed: true, posts: [] } : { checked: now, posts: [] }
    }
    const headlines = []
    const reader = readingSource(async () => sampleFeed(2))
    const reading = (action, session) => {
      headlines.push(action)
      return reader(action, session)
    }
    // Use the same clock for both visits, including the very first calendar load.
    const { page, click } = await enrolledPage(t, { calendar, bluesky, reading }, page => page.clock.install({ time: now }))
    await page.locator('#calendar-list').getByText('Brief meeting').waitFor()
    assert.match(await page.locator('#day-link').textContent(), /NowBrief meeting/)
    await page.getByText(/Bluesky Following unavailable/).waitFor()
    await page.locator('#headline-list li').waitFor()
    await click('Lock')
    await visibility(page, true)
    await click('Unlock with passkey')
    await page.locator('#home-feeds').waitFor()
    await page.locator('#plan-nav a[href="#account"]').click()
    await page.locator('#account-links').getByText(/Reading Room/).waitFor()
    await visibility(page, false)
    assert.equal(reads, 1)
    assert.deepEqual(actions, ['list'])
    await page.locator('#plan-nav a[href="#ahead"]').click()
    await page.locator('#date-rows').getByText('Brief meeting').waitFor()
    assert.equal(reads, 2)
    assert.deepEqual(actions, ['list'])
    assert.deepEqual(headlines, ['home', 'list'])
    await page.locator('#go-home').click()
    await page.locator('#calendar-list').getByText('Brief meeting').waitFor()
    await page.getByText(/Bluesky Following unavailable/).waitFor()
    await page.locator('#bluesky-refresh').click()
    await page.getByText(/No public posts/).waitFor()
    await page.clock.fastForward(61_000)
    await page.locator('#calendar-list').getByText(/No upcoming events/).waitFor()
    assert.equal(await page.locator('#day-link strong').textContent(), 'View schedule')
    assert.equal(reads, 2)
    assert.deepEqual(actions, ['list', 'list', 'refresh'])
    assert.deepEqual(headlines, ['home', 'list', 'home'])
  })

test('Home: GitHub Trending waits for an explicit load through Sections and the Orb, then preserves rank and star counts',
  browserOptions, async t => {
    const actions = [], outgoing = []
    const items = [['demo/zenith', 1, 37], ['demo/atlas', 23, 612]].map(([name, starsThisMonth, stars]) =>
      ({ name, url: `https://github.com/${name}`, language: 'Python', starsThisMonth, stars }))
    const trending = action => {
      actions.push(action)
      return { checked: Date.now(), items }
    }
    const { page, click, origin, grant } = await homePage(t, { trending })
    page.context().on('request', req => {
      if (new URL(req.url()).origin !== origin) outgoing.push(req.url())
    })
    const panel = page.getByRole('region', { name: 'GitHub Trending' })
    const list = panel.locator('ol')
    await panel.waitFor()
    await page.locator('#home-sections').click()
    await click('GitHub Trending')
    await page.locator('#trending-panel:focus').waitFor()
    await page.locator('#home-sections').click()
    await page.getByLabel('Show GitHub Trending on Home').uncheck()
    await click('Close sections')
    assert.ok(await panel.isHidden())
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Python monthly rankings')
    await click('GitHub Trending · Home')
    await page.locator('#trending-panel:focus').waitFor()
    assert.ok(await list.isHidden())
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Data sources')
    await page.locator('#jump').press('Enter')
    await page.locator('.source-cards').getByRole('button', { name: 'GitHub Trending' }).click()
    await page.locator('#trending-panel:focus').waitFor()
    assert.ok(await list.isHidden())

    const load = { grant, action: 'load' }
    for (const body of [{ grant }, { grant, action: 'refresh' }, { ...load, url: 'https://wrong.invalid/' }]) {
      assert.equal((await post(origin, '/trending', body)).status, 400)
    }
    assert.equal((await post(origin, '/trending', load, 'https://wrong.invalid')).status, 403)
    assert.deepEqual(actions, [])
    const loaded = page.waitForResponse(res => res.url() === origin + '/trending')
    await click('Load rankings')
    const reply = await loaded
    assert.deepEqual(reply.request().postDataJSON(), load)
    assert.equal(reply.headers()['cache-control'], 'no-store')
    await list.waitFor()
    assert.equal(await list.getAttribute('start'), '1')
    assert.deepEqual(await list.getByRole('link').allTextContents(), ['demo/zenith', 'demo/atlas'])
    assert.deepEqual(await list.getByText(/stars? this month/).allTextContents(), ['1 star this month', '23 stars this month'])
    assert.deepEqual(await list.getByText(/total stars/).allTextContents(), ['37 total stars', '612 total stars'])

    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    await locked
    assert.doesNotMatch(await page.content(), /demo\/zenith|demo\/atlas/)
    assert.equal((await post(origin, '/trending', load)).status, 403)
    assert.deepEqual(actions, ['load'])
    assert.deepEqual(outgoing, [])
  })

test('Home: interest matches follow edits and pauses locally and retain the original Hacker News ranks',
  browserOptions, async t => {
    const requests = []
    const reading = readingSource(async url => {
      requests.push(url)
      if (url.endsWith('/topstories.json')) return Response.json([8, 6, 4, 2])
      if (url.endsWith('/newstories.json')) return Response.json([6, 2, 8, 4])
      if (url.includes('/item/')) {
        const id = Number(url.match(/(\d+)\.json/)[1])
        if (id === 8) throw new Error('unavailable')
        return Response.json({ id, time: 1000 + id, title: id === 2 ? 'OKF news' : 'Bookfair',
          url: id === 2 ? 'https://example.org/okf' : 'https://example.org/repeated' })
      }
      const i = feeds.findIndex(([, link]) => url === link)
      const title = ['Bookfair', 'OKF and DID archives', 'A field recording'][i] ?? 'Other'
      return new Response(`<rss><channel><item><title>${title}</title><link>https://example.org/deeplinks/${i}</link>
        <pubDate>2026-12-1${i}T12:00:00Z</pubDate></item></channel></rss>`)
    })
    const { page, click } = await homePage(t, { reading })
    const filter = page.locator('#headline-interests')
    const titles = page.locator('#headline-list li > a')
    await titles.first().waitFor()
    assert.ok(await filter.isHidden())
    for (const [name, terms] of [['OKF', ''], ['Identity', 'DID']]) {
      await click('Add area')
      await page.locator('#area-name').fill(name)
      await page.locator('#area-terms').fill(terms)
      await click('Save area')
      await page.locator('#highlights').getByText(name).waitFor()
    }
    await click('My interests · 1')
    assert.deepEqual(await titles.allTextContents(), ['OKF and DID archives'])
    assert.equal(await page.locator('#headline-list .matched').textContent(), 'Identity · OKF')
    await click('Identity')
    const row = page.locator('#active-areas article').filter({ hasText: 'Identity' })
    await row.getByRole('button', { name: 'Edit' }).click()
    await page.locator('#area-terms').fill('field recording')
    await click('Save area')
    await page.locator('#editor').waitFor({ state: 'hidden' })
    await page.locator('#go-home').click()
    assert.deepEqual(await titles.allTextContents(), ['A field recording', 'OKF and DID archives'])
    await click('Identity')
    await row.getByRole('button', { name: 'Pause' }).click()
    await page.locator('#paused-areas article').waitFor()
    await page.locator('#go-home').click()
    assert.deepEqual(await titles.allTextContents(), ['OKF and DID archives'])
    await page.locator('#headline-publisher').selectOption(feeds[0][0])
    assert.ok(await filter.isHidden())
    assert.deepEqual(await titles.allTextContents(), ['Bookfair'])
    assert.deepEqual(requests, feeds.map(([, url]) => url))
    await click('Hacker News')
    await titles.getByText('OKF news').waitFor()
    await click('My interests · 1')
    assert.deepEqual(await titles.allTextContents(), ['OKF news'])
    assert.match(await page.locator('#headline-list small').textContent(), /^#4 ·/)
    assert.equal(requests.length, feeds.length + 5)
    await page.locator('#headline-order').getByText('New').click()
    await page.locator('#headline-order button[aria-pressed=true]').getByText('New').waitFor()
    assert.deepEqual(await titles.allTextContents(), ['OKF news'])
    assert.match(await page.locator('#headline-list small').textContent(), /^#2 ·/)
    await page.locator('#headline-open').click()
    await page.locator('#reading-area').selectOption({ label: 'OKF' })
    assert.deepEqual(await page.locator('#reading-cards h3').allTextContents(), ['OKF news'])
    assert.match(await page.locator('#reading-cards article > small').first().textContent(), /#2 ·/)
    await page.locator('#reading-order').getByText('Top').click()
    await page.locator('#reading-order button[aria-pressed=true]').getByText('Top').waitFor()
    assert.deepEqual(await page.locator('#reading-cards h3').allTextContents(), ['OKF news'])
    assert.match(await page.locator('#reading-cards article > small').first().textContent(), /#4 ·/)
    assert.equal(requests.length, feeds.length + 10)
  })

test('Headlines links the selected publisher, saved notes and ranked Hacker News to Reading after resume',
  browserOptions, async t => {
    let now = Date.now(), offline = false
    const urls = feeds.map(([, url]) => url)
    const older = Array.from({ length: 13 }, (_, i) => `Earlier article ${i + 1}`)
    const storyIds = Array.from({ length: 30 }, (_, i) => i + 2)
    const calls = []
    const reading = readingSource(async url => {
      calls.push(url)
      if (url.endsWith('/topstories.json')) return Response.json(storyIds)
      if (url.includes('/item/')) {
        const id = Number(url.match(/(\d+)\.json/)[1])
        return Response.json({ id, time: 1000 + id, title: `Ranked story ${id}`, descendants: 1 })
      }
      if (offline && url === urls[0]) throw new Error('offline')
      if (url === urls[1]) return new Response(`<rss><channel>${older.map((title, i) => `
        <item><title>${title}</title><link>https://example.org/deeplinks/earlier-${i}</link>
          <pubDate>2026-12-01T${23 - i}:00:00Z</pubDate></item>`).join('')}</channel></rss>`)
      return sampleFeed(urls.indexOf(url))
    }, () => now)
    const { page, click, origin, launcher } = await enrolledPage(t, { reading })
    const titles = page.locator('#headline-list li > a')
    const count = page.locator('#headline-count')
    const publisher = page.locator('#headline-publisher')
    await titles.first().waitFor()
    assert.deepEqual(calls, urls)
    await click('Lock')
    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await titles.first().waitFor()
    const resumed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    await page.reload()
    const { grant, remembered } = await (await resumed).json()
    assert.ok(remembered)
    await titles.first().waitFor()
    assert.deepEqual(calls, urls)
    assert.match(await page.locator('#headline-status').textContent(), /8 feeds · Newest first/)
    assert.equal(await publisher.locator('option').count(), 9)
    assert.equal(await count.textContent(), '1–12 of 19')
    assert.ok(await page.locator('#headline-prev').isDisabled())
    assert.deepEqual(await titles.allTextContents(), [
      'Publisher story 7 <img src="https://bad.invalid">', ...[6, 5, 4, 3, 2].map(i => `Publisher story ${i}`),
      ...older.slice(0, 6),
    ])
    assert.equal(await page.locator('#headline-list img').count(), 0)
    assert.equal(await titles.first().getAttribute('target'), '_blank')
    assert.equal(await titles.first().getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await titles.first().getAttribute('href'), 'https://example.org/deeplinks/0')
    for (const width of [320, 390, 768, 1200]) {
      await page.setViewportSize({ width, height: 780 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.equal(await titles.filter({ visible: true }).count(), 12)
      assert.ok(await page.locator('#headlines-panel, #headline-list, #headline-list li, #headline-list li > a')
        .evaluateAll(nodes => nodes.every(node => node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth)))
    }
    await click('Next headlines')
    assert.equal(await count.textContent(), '13–19 of 19')
    assert.deepEqual(await titles.allTextContents(), older.slice(6))
    assert.ok(await page.locator('#headline-next').isDisabled())
    await click('Previous headlines')
    assert.equal(await count.textContent(), '1–12 of 19')
    await publisher.selectOption(feeds[1][0])
    assert.equal(await count.textContent(), '1–12 of 13')
    assert.deepEqual(await titles.allTextContents(), older.slice(0, 12))
    await click('Next headlines')
    assert.deepEqual(await titles.allTextContents(), older.slice(12))
    await publisher.selectOption(feeds[0][0])
    assert.deepEqual(await titles.allTextContents(), ['Publisher story 0'])
    assert.ok(await page.locator('#headline-pages').isHidden())
    offline = true
    now += 31_000
    await click('Refresh headlines')
    await page.locator('#headline-status').getByText(/Couldn’t refresh: Simon Willison/).waitFor()
    assert.deepEqual(await titles.allTextContents(), ['Publisher story 0'])
    assert.deepEqual(calls.slice(8), urls)
    await page.locator('#headline-open').click()
    await page.locator('#reading-cards h3').getByText('Publisher story 0').waitFor()
    assert.equal(await page.locator('#reading-source').inputValue(), feeds[0][0])
    assert.equal((await post(origin, '/planning', { grant, action: 'save', source: 'unknown', revision: 0,
      url: 'https://example.org/deeplinks/0', areas: [], note: '' })).status, 409)
    await click('Save to research')
    await page.getByLabel('Why keep this?').fill('Research note from Home')
    await page.locator('#plan-form button[type=submit]').click()
    await page.locator('#plan-editor').waitFor({ state: 'hidden' })
    const saved = () => JSON.parse(readFileSync(join(dirname(launcher), 'planning.json'), 'utf8')).saved
    assert.equal(saved()[0].title, 'Publisher story 0')
    await page.locator('#go-home').click()
    await page.locator('#headline-saved').click()
    await page.locator('#reading-cards').getByText(/Research note from Home/).waitFor()
    assert.equal(await page.locator('#reading-source').inputValue(), 'saved')
    await click('Edit saved item')
    page.once('dialog', dialog => dialog.dismiss())
    await page.locator('#remove-reference').click()
    assert.equal(saved().length, 1)
    page.once('dialog', dialog => dialog.accept())
    await page.locator('#remove-reference').click()
    await page.locator('#plan-editor').waitFor({ state: 'hidden' })
    assert.deepEqual(saved(), [])
    await page.locator('#go-home').click()
    assert.equal(calls.length, 16)
    await click('Hacker News')
    const rankedTitles = storyIds.map(id => `Ranked story ${id}`)
    await titles.getByText('Ranked story 2', { exact: true }).waitFor()
    assert.equal(await count.textContent(), '1–12 of 30')
    assert.deepEqual(await titles.allTextContents(), rankedTitles.slice(0, 12))
    assert.equal(await page.locator('#headline-list small a').first().getAttribute('href'), 'https://news.ycombinator.com/item?id=2')
    assert.match(await page.locator('#headline-status').textContent(), /Front-page order/)
    await click('Next headlines')
    assert.deepEqual(await titles.allTextContents(), rankedTitles.slice(12, 24))
    await click('Next headlines')
    assert.equal(await count.textContent(), '25–30 of 30')
    assert.deepEqual(await titles.allTextContents(), rankedTitles.slice(24))
    assert.ok(await page.locator('#headline-next').isDisabled())
    await page.locator('#headline-open').click()
    await page.locator('#reading-cards h3').first().waitFor()
    assert.equal(await page.locator('#reading-source').inputValue(), 'hn')
    assert.deepEqual(await page.locator('#reading-cards h3').allTextContents(), rankedTitles)
    await page.locator('#go-home').click()
    await click('Feeds')
    assert.deepEqual(await titles.allTextContents(), ['Publisher story 0'])
    assert.equal(calls.length, 16 + 1 + storyIds.length)
  })

test('Hacker News New keeps its order, page and discussion when opened in Reading and saved', browserOptions, async t => {
  const ids = Array.from({ length: 30 }, (_, i) => 101 + i)
  const reading = readingSource(async url => {
    if (url.endsWith('/topstories.json')) return Response.json([7])
    if (url.endsWith('/newstories.json')) return Response.json(ids)
    if (!url.includes('/item/')) return sampleFeed(1)
    const id = Number(url.match(/(\d+)\.json/)[1])
    // Two submissions of the same article have different discussions.
    return Response.json({ id, time: 1000 + id, title: `Submission ${id}`, descendants: 1,
      url: `https://example.org/article/${id === 7 ? 113 : id}` })
  })
  const { page, click } = await homePage(t, { reading })
  const homeOrder = page.locator('#headline-order')
  const readingOrder = page.locator('#reading-order')
  const titles = page.locator('#headline-list li > a')
  const cards = page.locator('#reading-cards article')
  const discussion = 'https://news.ycombinator.com/item?id=113'
  await titles.first().waitFor()
  assert.ok(await homeOrder.isHidden())
  await page.setViewportSize({ width: 320, height: 720 })
  await click('Hacker News')
  await titles.getByText('Submission 7').waitFor()
  assert.equal(await homeOrder.locator('[aria-pressed=true]').textContent(), 'Top')
  await homeOrder.getByText('New').click()
  await titles.getByText('Submission 101').waitFor()
  await click('Refresh headlines')
  await page.locator('#headline-refresh:enabled').waitFor()
  assert.match(await page.locator('#headline-status').textContent(), /30 stories · Newest first/)
  assert.equal(await titles.filter({ visible: true }).count(), 12)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Next headlines')
  assert.equal(await titles.first().textContent(), 'Submission 113')
  const { y } = await titles.first().boundingBox()
  assert.ok(y >= 0 && y < 720)
  assert.match(await page.locator('#headline-list small').first().textContent(), /^#13 ·/)
  assert.equal(await page.locator('#headline-list small a').first().getAttribute('href'), discussion)
  await page.locator('#headline-open').click()
  await cards.nth(12).waitFor()
  await click('Refresh newest 30')
  await page.locator('#refresh-reading:enabled').waitFor()
  assert.equal(await readingOrder.locator('[aria-pressed=true]').textContent(), 'New')
  assert.deepEqual(await cards.locator('h3').allTextContents(), ids.map(id => `Submission ${id}`))
  assert.equal(await cards.nth(12).getByText('1 comment ↗').getAttribute('href'), discussion)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await cards.nth(12).getByText('Save to research').click()
  await page.locator('#plan-form button[type=submit]').click()
  await page.locator('#plan-editor').waitFor({ state: 'hidden' })
  await page.locator('#go-home').click()
  assert.equal(await page.locator('#headline-count').textContent(), '13–24 of 30')
  await page.locator('#headline-open').click()
  await readingOrder.getByText('Top').click()
  await cards.getByText('Submission 7').waitFor()
  await page.locator('#reading-source').selectOption('saved')
  assert.ok(await readingOrder.isHidden())
  assert.equal(await cards.locator('h3').textContent(), 'Submission 113')
  assert.equal(await cards.getByText('Discussion ↗').getAttribute('href'), discussion)
  await page.locator('#go-home').click()
  assert.equal(await homeOrder.locator('[aria-pressed=true]').textContent(), 'Top')
  assert.deepEqual(await titles.allTextContents(), ['Submission 7'])
})

test('saved notes open during a slow feed check and locking blocks its late response', browserOptions, async t => {
  const reader = readingSource(async () => sampleFeed(1))
  const wait = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const actions = []
  const reading = async (action, session) => {
    actions.push(action)
    if (action === 'list') pending.resolve()
    if (actions.length > 1) await wait.promise
    return reader(action, session)
  }
  const { page, click, origin, grant } = await enrolledPage(t, { reading })
  t.after(() => wait.resolve())
  await page.locator('#headline-list li').waitFor()
  const saved = await post(origin, '/planning', { grant, revision: 0, action: 'save',
    url: 'https://example.org/deeplinks/1', note: 'Available while offline', areas: [] })
  assert.equal(saved.status, 200)
  await click('Lock')
  await page.locator('#remember').check()
  const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
  await click('Unlock with passkey')
  const second = (await (await signed).json()).grant
  await page.locator('#headline-saved').click()
  await page.locator('#reading-cards').getByText(/Available while offline/).waitFor()
  assert.deepEqual(actions, ['home', 'home'])
  await click('Edit saved item')
  await page.getByLabel('Why keep this?').fill('Revised during refresh')
  await page.locator('#plan-form button[type=submit]').click()
  await page.locator('#reading-cards').getByText(/Revised during refresh/).waitFor()
  // Keep a second request open independently of the browser's local abort.
  const late = post(origin, '/reading', { grant: second, action: 'list' })
  await pending.promise
  const locked = page.waitForResponse(res => res.url() === origin + '/lock')
  await click('Lock')
  assert.equal((await locked).status(), 204)
  wait.resolve()
  assert.equal((await late).status, 403)
  assert.equal((await post(origin, '/reading', { grant: second, action: 'list' })).status, 403)
  assert.equal((await post(origin, '/planning', { grant: second, action: 'list' })).status, 403)
  assert.doesNotMatch(await page.content(), /Publisher story|Revised during refresh/)
})

test('planning, independent interests, saved reading and automatic dates work after either sign-in', browserOptions, async t => {
  const folder = mkdtempSync(join(tmpdir(), 'sanctum-planning-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  let writes = 0, reads = 0, events = 0
  const source = (key, title, project) => async input => {
    if (input.action === 'detail') return { text: 'Original text' }
    if (input.action !== 'list') { writes++; throw new Error() }
    return { items: [{ id: `${key}:1234567`, title, project, revision: 'c'.repeat(64), due: '2026-01-01',
      assignment: 'mine', status: 'Pending', order: 1 }] }
  }
  const tasks = taskService(folder, { personal: source('personal', 'Personal action', 'barry'),
    work: source('work', 'Team action', 'bho') }, { personal: 'write', work: 'write' })
  const reading = readingSource(async () => {
    reads++
    return new Response(`<rss><channel><item><link>https://example.org/deeplinks/news</link>
      <pubDate>2026-12-22T09:00:00Z</pubDate><title><![CDATA[ATProto Spaces <img>]]></title></item></channel></rss>`)
  })
  const calendar = async () => {
    events++
    return { events: [{ title: 'Personal event', start: '2026-12-23', end: '2026-12-24' }] }
  }
  const { library } = sampleMac(t)
  const { page, origin, launcher, grant, click, restart } = await enrolledPage(t, { tasks, calendar, reading, library })
  const plans = join(dirname(launcher), 'planning.json')
  const go = view => page.locator(`#plan-nav a[href="#${view}"]`).click()
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const save = async () => {
    await page.locator('#plan-form button[type=submit]').click()
    await page.locator('#plan-editor').waitFor({ state: 'hidden' })
  }
  assert.equal((await post(origin, '/calendar', { grant })).status, 400)
  await click('+ ATProto Spaces')
  await page.locator('#area-revisit').fill('2027-02-03')
  await click('Save area')
  await page.locator('#editor').waitFor({ state: 'hidden' })
  await click('+ Atmosphere & ATProto')
  await click('Save area')
  await click('ATProto Spaces')
  await click('Move up: ATProto Spaces')
  await page.locator('#active-areas article:first-child h3').getByText('ATProto Spaces').waitFor()
  await click('Unhighlight Atmosphere & ATProto')
  await page.locator('.area-star[aria-pressed=false]').waitFor()
  await page.locator('#active-areas article:first-child').getByText('Read', { exact: true }).click()
  await page.locator('#refresh-reading:enabled').waitFor()
  assert.equal(reads, 8)
  await page.locator('#reading-source').selectOption('feeds')
  await click('Refresh feeds')
  await click('Save to research')
  assert.equal(reads, 8)
  assert.equal(await page.locator('#reading-cards img').count(), 0)
  assert.equal(await page.locator('#plan-fields input:checked').count(), 1)
  await page.getByLabel('Why keep this?').fill('Private bookmark note')
  await save()
  await page.locator('#reading-source').selectOption('saved')
  await page.locator('#reading-cards p').getByText(/Private bookmark/).waitFor()
  await click('Draft task')
  assert.equal(await page.locator('#task-title').inputValue(), 'ATProto Spaces <img>')
  assert.equal(await page.locator('#task-text').inputValue(), 'https://example.org/deeplinks/news')
  assert.equal(await page.locator('#task-destination').inputValue(), '')
  await click('Close task')
  await go('overview')
  await page.locator('#plan-rows .plan-row').first().waitFor()
  assert.deepEqual(await page.locator('#overview-areas strong').allTextContents(), ['ATProto Spaces'])
  await page.locator('#plan-rows .plan-row').filter({ has: page.locator('a[href="#project=barry"]') }).locator('.plan-details').click()
  await page.getByLabel('Where it stands').fill('Reviewed layout')
  await page.getByLabel('Next task', { exact: true }).selectOption('personal:1234567')
  await page.getByLabel('Long-term goal').fill('Keep references')
  await page.getByLabel('Target month').fill('2027-09')
  await page.getByLabel('Firm deadline').fill('2027-03-01')
  await save()
  await click('Edit next step')
  await page.getByLabel('Next step', { exact: true }).fill('Check the original')
  await page.getByLabel('Follow up on').fill('2027-01-15')
  await save()
  await page.locator('#plan-rows').getByText('Check the original').waitFor()
  await page.locator('#plan-rows a[href="#project=barry"]').click()
  await page.locator('#project-plan').getByText('Keep references').waitFor()
  await page.locator('#back').click()
  await page.setViewportSize({ width: 320, height: 760 })
  await page.locator('#plan-rows').waitFor()
  await fits()
  await go('ahead')
  await page.locator('#date-rows').getByText('Team action').waitFor()
  await page.locator('#date-rows').getByText('Team action').click()
  await click('Open original task')
  await page.locator('#task-editor').waitFor()
  assert.equal(await page.locator('#task-text').inputValue(), 'Original text')
  await click('Plan next step')
  assert.equal(await page.getByLabel('Next step', { exact: true }).inputValue(), '')
  await click('Close plan editor')
  await click('Close task')
  await fits()
  await page.locator('#date-rows').getByText('Personal event').waitFor()
  assert.equal(events, 1)
  await page.locator('#date-filter').selectOption('Target')
  assert.equal(await page.locator('#date-rows strong').count(), 1)
  await page.locator('#date-rows').getByText('September 2027').waitFor()
  await go('review')
  await page.locator('#week-hint').waitFor()
  await fits()
  await go('account')
  await page.locator('#account-links a').first().waitFor()
  await fits()
  await go('reading')
  await page.locator('#reading-cards article').waitFor()
  await fits()
  assert.equal(writes, 0)
  assert.doesNotMatch(readFileSync(plans, 'utf8'), /Personal event|Team action|Original text/)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /Private bookmark|Personal event|Check the original/)
  await restart()
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  await page.locator('#home-plans').getByText('Check the original').waitFor()
  await page.locator('#clear-calendar').waitFor()
  assert.equal(events, 2)
  await go('reading')
  await page.locator('#reading-cards p').getByText(/Private bookmark/).waitFor()
  await page.reload()
  await page.locator('#reading-cards p').getByText(/Private bookmark/).waitFor()
  await click('Edit saved item')
  await page.getByLabel('Why keep this?').fill('Revised from the remembered tab')
  await save()
  await go('overview')
  await page.locator('#plan-rows').getByText('Check the original').waitFor()
  await page.locator('#plan-rows').getByText('Reviewed layout').click()
  await page.getByLabel('Where it stands').fill('Ready for review')
  await save()
  const stored = JSON.parse(readFileSync(plans, 'utf8'))
  assert.equal(stored.saved[0].note, 'Revised from the remembered tab')
  assert.equal(stored.plans[0].progress, 'Ready for review')
  assert.equal(stored.steps[0].next, 'Check the original')
  assert.equal(events, 2)
  assert.equal(reads, 8)
})

test('retired task tags display under Barry and survive unrelated edits without allowing new reader assignments', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'sanctum-tasks-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const item = { id: 'personal:1234567', title: 'Artwork', project: 'cove', revision: 'b'.repeat(64) }
  const changes = []
  const service = taskService(folder, {
    personal: async input => {
      if (input.action === 'list') return { items: [item] }
      changes.push(input)
      return { saved: item.id }
    },
    work: async () => ({ items: [] }),
  }, { personal: 'write' })
  const session = { pages: new Set(['barry', 'gallery']) }
  const run = input => service(input, session, new AbortController().signal)
  for (const project of ['barry', 'gallery', '']) {
    const { result: { token, items } } = await run({ action: 'list' })
    assert.equal(items[0].project, 'barry')
    assert.equal(item.project, 'cove')
    const data = { token, source: 'personal', title: 'Still artwork', due: '', text: '', project: 'cove' }
    assert.equal((await run({ ...data, action: 'create' })).status, 400)
    const edit = { ...item, ...data, action: 'edit' }
    assert.equal((await run(edit)).status, 400)
    assert.equal((await run({ ...edit, project })).status, 200)
  }
  assert.deepEqual(changes.map(change => change.project), ['cove', 'gallery', ''])
})

test('tasks bind revisions and writes to a verified list, preserve missing stores and reject stale priorities', async t => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-tasks-')))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  assert.equal(taskSource(folder), undefined)
  const items = [{ id: 'personal:1234567', title: 'Private task', project: '', revision: 'b'.repeat(64), order: 1 }]
  let attempted = 0
  const service = taskService(folder, {
    personal: async input => {
      if (input.action === 'list') return { items }
      attempted++
      throw new Error('Lost response')
    },
    work: async () => { throw new Error('Unavailable') },
  }, { personal: 'write', work: 'write' })
  const session = { pages: new Map([['bho', ''], ['gallery', '']]) }
  const run = input => service(input, session, new AbortController().signal)
  const { result } = await run({ action: 'list' })
  const { token } = result
  assert.deepEqual(result.unavailable, ['work'])
  assert.deepEqual(result.writable, ['personal'])
  const move = { action: 'highlight', token, id: items[0].id, version: 0 }
  assert.equal((await run({ ...move, id: 'work:1234567' })).status, 409)
  assert.equal((await run(move)).status, 200)
  assert.equal((await run({ ...move, action: 'remove' })).status, 409)
  const saved = join(folder, 'task-highlights.json')
  assert.equal(statSync(saved).mode & 0o777, 0o600)
  assert.deepEqual(JSON.parse(readFileSync(saved)), { ids: [items[0].id], revision: 1 })
  const create = { action: 'create', token, source: 'personal', project: 'gallery', title: 'Draft', text: '', due: '' }
  assert.equal((await run({ ...create, project: 'unknown' })).status, 400)
  assert.equal((await run({ ...create, project: 'bho' })).status, 400)
  assert.equal((await run({ ...create, project: 'bho', source: 'work' })).status, 409)
  const edit = { ...create, action: 'edit', ...items[0] }
  assert.equal((await run({ ...edit, source: 'work', project: 'bho' })).status, 409)
  assert.equal((await run({ ...edit, revision: 'a'.repeat(64) })).status, 409)
  assert.equal((await run({ ...edit, action: 'delete' })).status, 400)
  assert.equal(attempted, 0)
  await assert.rejects(run(create), /Lost response/)
  assert.equal((await run(create)).status, 409)
  assert.equal(attempted, 1)
  rmSync(saved)
  symlinkSync(join(folder, 'other'), saved)
  assert.equal((await run({ action: 'list' })).result.order, null)
})

const workPython = join(import.meta.dirname, '../../BHO/website/.venv/bin/python')
const taskOptions = { timeout: 60000, skip: browserOptions.skip
  || (!existsSync(workPython) || !existsSync(join(import.meta.dirname, '../.venv/bin/python')))
    && 'Task integration requires the two local Python environments' }

test('task board uses native disposable publishers, filters deadlines and keeps highlights independent', taskOptions, async t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-task-test-')))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  execFileSync(workPython, ['-IB', join(import.meta.dirname, 'fixtures/task_bundles.py'), base])
  const tasks = taskSource(base, base)
  const { library } = sampleMac(t)
  const { page, click, origin, grant, restart } = await enrolledPage(t, { tasks, library, containers: async () => ({ containers: [] }) })
  const results = page.locator('#task-list strong')
  const priority = page.locator('#priority-list strong')
  const ready = async () => page.locator('#refresh-tasks:enabled').waitFor()
  const personal = join(base, 'bundle/Events/tasks/1234567.md')
  const work = join(base, 'firm/Events/tasks/1234567.md')
  const before = [personal, work].map(file => readFileSync(file, 'utf8'))
  await page.locator('#open-tasks span').getByText('2', { exact: true }).waitFor()
  const cards = await page.locator('#cards .project-card strong').allTextContents()
  await page.locator('#open-tasks').click()
  await ready()
  assert.deepEqual(await results.allTextContents(), ['Prepare agenda', 'Choose frame'])
  await page.locator('#task-project').selectOption('bho')
  assert.deepEqual(await results.allTextContents(), ['Prepare agenda'])
  await page.locator('#task-project').selectOption('')
  await page.locator('#task-assignment').selectOption('none')
  assert.deepEqual(await results.allTextContents(), ['Choose frame'])
  await page.locator('#task-assignment').selectOption('mine')
  assert.deepEqual(await results.allTextContents(), ['Prepare agenda'])
  await page.locator('#task-assignment').selectOption('')
  await page.locator('#task-list .task-entry').last().dragTo(page.locator('#priority-panel'))
  await priority.first().waitFor()
  await click('Highlight Prepare agenda')
  await priority.nth(1).waitFor()
  assert.deepEqual(await priority.allTextContents(), ['Choose frame', 'Prepare agenda'])
  await page.locator('#priority-list .task-entry').last().dragTo(page.locator('#priority-title'))
  await page.waitForFunction(() => document.querySelector('#priority-list strong').textContent === 'Prepare agenda')
  await click('Move up: Choose frame')
  await page.waitForFunction(() => document.querySelector('#priority-list strong').textContent === 'Choose frame')
  assert.deepEqual(await results.allTextContents(), ['Prepare agenda', 'Choose frame'])
  assert.deepEqual([personal, work].map(file => readFileSync(file, 'utf8')), before)
  await page.locator('#go-home').click()
  await page.locator('#home-tasks').waitFor()
  assert.deepEqual(await page.locator('#cards .project-card strong').allTextContents(), cards)
  await page.setViewportSize({ width: 320, height: 800 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#home-tasks a').first().click()
  await ready()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Add task')
  await page.locator('#task-title').fill('Pick materials')
  await page.locator('#task-destination').selectOption('design')
  await page.locator('#task-date').fill('2027-05-04')
  await page.locator('#task-time').fill('09:30:00')
  await page.locator('#task-text').fill('Example details')
  assert.ok(await page.locator('#task-editor').evaluate(el => el.scrollWidth <= el.clientWidth))
  await click('Create task')
  await results.getByText('Pick materials', { exact: true }).waitFor()
  assert.deepEqual(await results.allTextContents(), ['Pick materials', 'Prepare agenda', 'Choose frame'])
  assert.match(readFileSync(join(base, 'bundle/log.md'), 'utf8'), /Pick materials/)
  assert.doesNotMatch(readFileSync(join(base, 'firm/log.md'), 'utf8'), /Pick materials/)
  await results.first().click()
  await page.locator('#task-title').fill('Select materials')
  assert.equal(await page.locator('#task-destination option[value=bho]').count(), 0)
  await click('Save changes')
  await results.getByText('Select materials', { exact: true }).waitFor()
  await results.first().click()
  await click('Complete')
  await page.locator('#task-editor').waitFor({ state: 'hidden' })
  await ready()
  await page.locator('#task-status').selectOption('Completed')
  assert.deepEqual(await results.allTextContents(), ['Select materials'])
  await page.locator('#task-status').selectOption('open')
  await click('Add task')
  await page.locator('#task-destination').selectOption('bho')
  await page.locator('#task-title').fill('Review proposed schedule')
  await page.locator('#task-date').fill('2027-01-15')
  const accept = () => page.once('dialog', d => d.accept())
  accept()
  await click('Create task')
  await results.getByText('Review proposed schedule', { exact: true }).waitFor()
  assert.match(readFileSync(join(base, 'firm/log.md'), 'utf8'), /Review proposed schedule/)
  assert.doesNotMatch(readFileSync(join(base, 'bundle/log.md'), 'utf8'), /Review proposed schedule/)
  await results.first().click()
  await page.locator('#task-editor').waitFor()
  assert.ok(await page.locator('#task-destination').isDisabled())
  await page.locator('#task-title').fill('Review schedule')
  accept()
  await click('Save changes')
  await results.getByText('Review schedule', { exact: true }).waitFor()
  await results.first().click()
  accept()
  await click('Complete')
  await page.locator('#task-editor').waitFor({ state: 'hidden' })
  await ready()
  await page.locator('#task-status').selectOption('Completed')
  await results.getByText('Review schedule', { exact: true }).click()
  page.once('dialog', d => d.dismiss())
  await click('Delete')
  assert.ok(await page.locator('#task-editor').isVisible())
  accept()
  await click('Delete')
  await page.locator('#task-editor').waitFor({ state: 'hidden' })
  await ready()
  assert.deepEqual(await results.allTextContents(), ['Select materials'])
  await page.locator('#task-status').selectOption('open')
  await results.last().click()
  await page.locator('#task-title').fill('Conflicting edit')
  writeFileSync(personal, before[0] + '\nExternal edit.\n')
  await click('Save changes')
  await page.locator('#task-error').getByText(/changed/).waitFor()
  assert.ok(await page.locator('#save-task').isDisabled())
  assert.equal(readFileSync(personal, 'utf8'), before[0] + '\nExternal edit.\n')
  await click('Close task')
  await click('Lock')
  assert.equal((await post(origin, '/tasks', { grant, action: 'list' })).status, 403)
  assert.doesNotMatch(await page.content(), /Prepare agenda|Choose frame|Conflicting edit/)
  await restart()
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  await page.locator('#home-tasks').waitFor()
  assert.deepEqual(await page.locator('#home-tasks strong').allTextContents(), ['Choose frame', 'Prepare agenda'])
  await page.reload()
  await page.locator('#open-tasks').click()
  await priority.nth(1).waitFor()
  assert.deepEqual(await priority.allTextContents(), ['Choose frame', 'Prepare agenda'])
  await page.locator('#priority-list .task-star').first().click()
  await page.waitForFunction(() => document.querySelectorAll('#priority-list li').length === 1)
  assert.deepEqual(await priority.allTextContents(), ['Prepare agenda'])
  await results.first().click()
  await page.locator('#task-title').fill('Confirmed after resume')
  page.once('dialog', d => d.dismiss())
  await click('Save changes')
  assert.equal(readFileSync(work, 'utf8'), before[1])
  accept()
  await click('Save changes')
  await results.getByText('Confirmed after resume', { exact: true }).waitFor()
  assert.match(readFileSync(work, 'utf8'), /Confirmed after resume/)
})

test('connections link back to the exact component and registry evidence and preserve both searches', browserOptions, async t => {
  const { page, click, launcher } = await enrolledPage(t)
  const library = page.getByRole('searchbox', { name: /Search projects/ })
  await library.fill('Hosted site and planner')
  assert.equal(await page.locator('#cards a.tile').count(), 1)
  await page.getByRole('link', { name: 'Connections' }).click()
  await click('Operations')
  const search = page.getByRole('searchbox', { name: 'Search connections' })
  const results = page.locator('#connection-results')
  await search.fill('family DOCKER')
  assert.deepEqual(await results.locator('h3').allTextContents(), ['Docker'])
  await results.getByRole('link').click()
  await results.getByText('2026-12-23').waitFor()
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
  assert.equal(await parts.locator('small').textContent(), 'Hosting requirements · 2026-12-23')
  assert.equal(await parts.locator('> div:has(a)').count(), 1)
  await parts.getByRole('link', { name: 'Mac session' }).click()
  await results.getByText('2026-12-22').waitFor()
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
  await page.locator('#go-home').click()
  await page.getByText('All areas are paused.').waitFor()
  await page.locator('[data-view=areas]').click()
  await click('Resume')
  await page.locator('#active-areas article').waitFor()
  await page.locator('#go-home').click()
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

test('Home searches pinned guide bodies and clears the preview on lock', browserOptions, async t => {
  const { page, click } = await enrolledPage(t)
  await page.getByRole('searchbox', { name: /Search projects/ }).fill('File Station CopyMove')
  await page.locator('#guide-matches').getByText('Synology File Station API').click()
  await page.locator('#detail pre').getByText(/CopyMove\.start/).waitFor()
  await page.keyboard.press('Escape')
  await click('Lock')
  assert.doesNotMatch(await page.content(), /CopyMove\.start|file-station\.md/)
})

test('a confirmed NAS shortcut alone is private, has a Tailscale reminder and never connects automatically', browserOptions, async t => {
  const { origin, launcher, page, click, grant } = await enrolledPage(t)
  assert.equal(await page.locator('#photos-row').isVisible(), false)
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
  for (const [name, href] of [['Open in DSM', nas + '?launchApp=SYNO.Foto.AppInstance'],
    ['Cloudflare Dashboard', 'https://dash.cloudflare.com/']]) {
    const shortcut = page.getByRole('link', { name, exact: true })
    assert.equal(await shortcut.getAttribute('href'), href)
    assert.equal(await shortcut.getAttribute('target'), '_blank')
    assert.equal(await shortcut.getAttribute('rel'), 'noopener noreferrer')
  }
  await page.getByText('HTTP · Connect Tailscale first').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#edit-nas').click()
  await page.getByText(/This HTTP exception ends/).waitFor()
  await page.locator('#nas-url').fill('http://100.101.102.105:5000/')
  await click('Save shortcut')
  await page.getByText(/HTTP is limited/).waitFor()
  assert.equal(preferences(directory).nas, nas)
  await page.keyboard.press('Escape')
  await page.locator('#edit-nas').click()
  page.once('dialog', dialog => dialog.accept())
  await click('Remove shortcut')
  await page.getByRole('button', { name: 'Set up' }).waitFor()
  assert.equal(await page.locator('#photos-row').isVisible(), false)
  assert.equal(await page.locator('#nas-photos').getAttribute('href'), null)
  assert.equal(await page.locator('#nas-name a').count(), 0)
  assert.equal(await page.locator('#cloud-dashboard').isVisible(), true)
  await click('Lock')
  assert.doesNotMatch(await page.content(), /100\.101\.102\.103/)
  assert.deepEqual(outbound, [])
})

test('Photos uses a remembered grant for NAS browsing, search and previews, with no browser requests to DSM',
  browserOptions, async t => {
    const nas = 'https://photos.local:5001/'
    const calls = []
    let jpeg, otp = false
    const dsm = async (url, { body }) => {
      const params = Object.fromEntries(body)
      calls.push(params)
      const ok = data => Response.json({ success: true, data })
      const { api, method } = params
      if (method === 'login') {
        if (otp && !params.otp_code) return Response.json({ success: false, error: { code: 403 } })
        return ok({ sid: 'hidden-session', synotoken: 'hidden-token' })
      }
      if (method === 'logout') return ok({})
      if (method === 'count') return ok({ count: 26 })
      if (api.endsWith('.Thumbnail')) return new Response(jpeg)
      if (method === 'get_exif') return ok({ list: [{ id: JSON.parse(params.id)[0], exif: { model: 'Example camera' } }] })
      if (api.endsWith('.Folder')) {
        return ok({ list: params.id === '0' ? [{ id: 8, name: 'A long folder name <img src=x>' }] : [] })
      }
      if (api.endsWith('.Album')) return ok({ list: [] })
      if (api.endsWith('.Misc')) return ok({ list: [{ id: 82, name: 'Family album', passphrase: 'hidden-key' }] })
      const prefix = params.passphrase ? 'Invited' : params.keyword ? 'Found' : params.folder_id ? 'Inside'
        : api.startsWith('SYNO.FotoTeam') ? 'Shared' : 'Personal'
      const start = Number(params.offset)
      const count = params.keyword || params.folder_id || params.passphrase ? 1 : Math.min(26 - start, Number(params.limit))
      return ok({ list: Array.from({ length: count }, (_, i) => ({
        id: start + i, filename: `${prefix} picture ${start + i}.jpg`, time: 1_800_000_000, type: 'photo',
        additional: { thumbnail: { cache_key: 'hidden-cache' }, tag: [{ name: 'Beach <script>' }] },
      })) })
    }
    const { page, origin, launcher, click, grant } = await enrolledPage(t, { dsm })
    const directory = dirname(launcher)
    writeFileSync(join(directory, '.env'),
      `SYNOLOGY_DSM_URL=${nas}\nSYNOLOGY_DSM_ACCOUNT=hidden-user\nSYNOLOGY_DSM_PASSWORD=hidden-password\nSYNOLOGY_DSM_DEVICE_ID=hidden-device\n`,
      { mode: 0o600 })
    jpeg = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 2
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }), 'base64')
    assert.equal((await post(origin, '/preferences', { grant, action: 'nas', nas, revision: 0 })).status, 200)
    await click('Lock')
    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await page.locator('#home-libraries img').first().waitFor()
    const outgoing = [], auth = []
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.pathname.startsWith('/auth/')) auth.push(request.postDataJSON().action)
      if (url.origin === origin) return route.continue()
      outgoing.push(url.origin)
      return route.abort()
    })
    const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    await page.reload()
    const resumed = await (await signed).json()
    assert.ok(resumed.remembered && resumed.photos)
    assert.doesNotMatch(JSON.stringify(resumed), /hidden-device|hidden-password|hidden-user/)
    const link = page.getByRole('link', { name: 'Browse photos' })
    await link.waitFor()
    await page.waitForFunction(() => [...document.querySelectorAll('#home-libraries img')]
      .filter(img => img.naturalWidth === 2).length === 6)
    assert.deepEqual(await page.locator('#home-libraries small').allTextContents(), ['26 items', '26 items'])
    assert.ok(calls.filter(p => p.method === 'list').every(p => p.limit === '3' && p.additional === '["thumbnail"]'))
    assert.doesNotMatch(await page.content(), /picture 0\.jpg|hidden-cache|hidden-session/)
    const thumbnails = () => page.locator('#home-libraries img:visible').evaluateAll(images => images.map(img => img.src))
    const recent = await thumbnails()
    const loaded = calls.length
    assert.equal(recent.length, 6)
    for (const layout of ['Gallery', 'Agenda', 'Daily']) {
      await click(`Show ${layout} layout`)
      assert.deepEqual(await thumbnails(), recent)
      assert.ok(await page.locator('#sample-spot').isHidden())
    }
    for (const width of [1440, 1250, 800, 390, 320]) {
      await page.setViewportSize({ width, height: 700 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    assert.deepEqual(await thumbnails(), recent)
    assert.equal(calls.length, loaded)
    await page.locator('[data-library=shared]').click()
    await page.getByText('Shared picture 0.jpg').waitFor()
    assert.equal(await page.locator('#home-libraries img').count(), 0)
    await page.locator('#go-home').click()
    await link.click()
    await page.getByText('1–24 of 26 items').waitFor()
    assert.equal(calls[0].device_id, 'hidden-device')
    assert.equal(calls[0].otp_code, undefined)
    const photos = fields => post(origin, '/photos', { ...fields, grant: resumed.grant })
    const { connection } = await (await photos({ action: 'status' })).json()
    assert.equal((await photos({ action: 'delete', connection })).status, 400)
    assert.equal((await post(origin, '/photos', { action: 'status', grant: resumed.grant }, nas)).status, 403)
    assert.equal(await page.locator('#photo-grid button').count(), 24)
    await page.waitForFunction(() => document.querySelector('#photo-grid img')?.naturalWidth === 2)
    for (const width of [1250, 800, 390, 320]) {
      await page.setViewportSize({ width, height: 700 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await click('Personal picture 0.jpg')
    await page.getByText('Example camera').waitFor()
    await page.waitForFunction(() => document.querySelector('#photo-frame img')?.naturalWidth === 2)
    assert.equal(await page.locator('#photo-info script').count(), 0)
    assert.ok(await page.evaluate(() => document.querySelector('#photo-preview').scrollWidth <= innerWidth))
    await page.keyboard.press('ArrowRight')
    await page.locator('#photo-title').getByText('Personal picture 1.jpg').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#photo-next').click()
    await page.getByText('25–26 of 26 items').waitFor()
    await click('My albums')
    await page.getByText('Nothing here yet.').waitFor()
    await click('Shared with me')
    await page.getByText('Family album').click()
    await page.getByText('Invited picture 0.jpg').waitFor()
    assert.doesNotMatch(await page.content(), /hidden-(?:device|session|token|key|cache|user|password)/)
    await click('Shared Space')
    await page.getByText('Shared picture 0.jpg').waitFor()
    assert.equal(await page.getByRole('button', { name: 'Shared with me' }).count(), 0)
    await click('Folders')
    await page.getByText('A long folder name <img src=x>').click()
    await page.getByText('Inside picture 0.jpg').waitFor()
    await page.locator('#photo-trail button').click()
    await page.locator('#photo-groups button').waitFor()
    await page.getByLabel('Search this space').fill('needle & haystack')
    await click('Search photos')
    await page.getByText('Found picture 0.jpg').waitFor()
    assert.ok(calls.some(r => r.api === 'SYNO.FotoTeam.Search.Search' && r.keyword === '"needle & haystack"'))
    assert.equal(page.url(), origin + '/#photos')
    await click('End DSM session')
    await page.getByText(/DSM session ended/).waitFor()
    assert.doesNotMatch(await page.content(), /Found picture|Inside picture|needle &amp; haystack|Family album/)
    assert.equal(calls.at(-1).method, 'logout')
    const ended = calls.length
    await page.locator('#go-home').click()
    await page.locator('#home-photo-status').getByText(/DSM session ended/).waitFor()
    await link.click()
    await page.getByText(/DSM session ended/).waitFor()
    assert.equal(calls.length, ended)
    otp = true
    await click('Connect to Photos')
    await page.getByLabel('DSM verification code').fill('765432')
    await click('Connect to Photos')
    await page.getByText('Personal picture 0.jpg').waitFor()
    assert.ok(calls.some(r => r.otp_code === '765432' && !r.device_id))
    assert.equal(await page.locator('#photo-code').inputValue(), '')
    assert.deepEqual(outgoing, [])
    assert.deepEqual(auth, ['resume', 'resume'])
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    await locked
    assert.equal((await photos({ action: 'status' })).status, 403)
    assert.doesNotMatch(await page.content(), /picture 0\.jpg|photos\.local|Example camera/)
  })

// Exercise the complete grant → DSM adapter → signed-in tab flow with a
// disposable DSM root. Watch every outgoing request for local selection data.
async function gatheredPage(t, reply, { remember = false, ...sources } = {}) {
  const nas = 'https://gather.local/'
  const calls = [], requests = []
  const ok = data => Response.json({ success: true, data })
  const dsm = async (_, { body, signal, headers }) => {
    const params = Object.fromEntries(body)
    calls.push(params)
    if (params.method === 'login') return ok({ sid: 'hidden-session' })
    if (params.method === 'logout') return ok({})
    return reply(params, ok, signal, headers) ?? ok({ list: [], count: 0 })
  }
  const setup = await homePage(t, { ...sources, dsm, mockMedia: true })
  const { page, launcher, click, grant, origin } = setup
  writeFileSync(join(dirname(launcher), '.env'), `SYNOLOGY_DSM_URL=${nas}\nSYNOLOGY_DSM_ACCOUNT=x\nSYNOLOGY_DSM_PASSWORD=y\n`, { mode: 0o600 })
  assert.equal((await post(origin, '/preferences', { grant, action: 'nas', nas, revision: 0 })).status, 200)
  await click('Lock')
  if (remember) await page.locator('#remember').check()
  const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
  await click('Unlock with passkey')
  const current = await (await signed).json()
  await page.locator('#home-libraries').waitFor()
  await page.locator('#open-gather').click()
  await page.waitForURL(origin + '/#photos=gather')
  await page.locator('#gather-spaces').waitFor()
  await page.evaluate(() => {
    window.revoked = []
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = url => { window.revoked.push(url); revoke(url) }
  })
  page.on('request', req => {
    if (/^https?:/.test(req.url())) requests.push([req.url(), req.postData()])
  })
  t.after(() => {
    assert.ok(requests.every(([url]) => new URL(url).origin === origin))
    for (const [url, body] of requests) {
      assert.doesNotMatch(body ?? '', /private-local|private-query|hidden-session|hidden-cache|fixture-secret/)
      if (url === origin + '/photo-progress' && JSON.parse(body).action === 'save') {
        const { progress } = JSON.parse(body)
        if (body.includes('private-roll')) assert.ok(progress.places.some(place => place.label === 'Gather · private-roll'))
        assert.doesNotMatch(JSON.stringify(progress), /"path"|"name"|"thumb"|blob:/)
      } else assert.doesNotMatch(body ?? '', /private-roll/)
    }
  })
  const tiles = page.locator('#gather-grid button')
  async function local() {
    await page.setInputFiles('#gather-files', { name: 'private-local.png', mimeType: 'image/png', buffer: samplePNG })
    await page.getByLabel('Source name').fill('private-roll')
    await click('Add to view')
    await tiles.getByText('private-local.png').waitFor()
  }
  return { ...setup, grant: current.grant, calls, requests, tiles, local }
}

test('Photo review: a passive Mac listing uses private temporary IDs and retires the contact sheet on rescan',
  browserOptions, async t => {
    const { library, write } = sampleMac(t)
    write('Pictures/Poppy.png', samplePNG)
    write('Pictures/Unsupported.raf')
    write('Pictures/Poppy.mov')
    const { origin, grant, page, click } = await homePage(t, { library })
    await page.locator('#recent-files button').first().waitFor()
    const list = { view: 'images', grant }
    assert.equal((await post(origin, '/library', { view: 'images' })).status, 403)
    assert.equal((await post(origin, '/library', { ...list, refresh: true })).status, 404)
    const first = await (await post(origin, '/library', list)).json()
    const row = first.items.find(row => row.name === 'Poppy.png')
    assert.ok(row.preview)
    assert.equal((await post(origin, '/library/preview', { grant, id: row.reviewKey, thumbnail: true })).status, 404)
    const seen = []
    page.on('request', req => {
      if (req.url().startsWith(origin + '/library')) seen.push(req.postDataJSON())
    })
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Photo review')
    await page.locator('#jump').press('Enter')
    await page.waitForURL(origin + '/#photos=review')
    const grid = page.locator('#review-grid'), detail = page.locator('#review-detail')
    await grid.getByText('Poppy.png').waitFor()
    assert.equal(await grid.getByText('Poppy.mov').count(), 0)
    await page.locator('#review-places button').filter({ hasText: 'Mac · Pictures' }).click()
    assert.equal(await grid.locator('button').count(), 2)
    await grid.getByText('Unsupported.raf').click()
    assert.match(await detail.innerText(), /No Mac thumbnail/)
    await grid.getByText('Poppy.png').click()
    await click('Open Poppy.png')
    await page.locator('#review-body small').getByText(/1 × 1 displayed/).waitFor()
    await click('Close photo review dialog')
    assert.match(await detail.innerText(), /Pictures\/Poppy.png[\s\S]*Dimensions[\s\S]*1 × 1/)
    await click('Mark integrated')
    await grid.getByText('Poppy.png').waitFor({ state: 'detached' })
    await click('Show album picks')
    assert.deepEqual(seen.filter(req => req.view), [{ ...list, offset: 0 }])
    assert.ok(seen.filter(req => req.id).every(req => first.items.some(i => i.preview && i.id === req.id)))
    assert.equal(library.checked(), first.checked)
    await library.list({ view: 'coverage', refresh: true })
    await visibility(page, false)
    await page.locator('#review-index-info').getByText(/expired or replaced/).waitFor()
    assert.equal(await grid.locator('button').count(), 0)
    assert.match(await page.locator('#review-total').innerText(), /^1 of /)
    await click('Read Mac index')
    await grid.getByText('Poppy.png').waitFor()
    assert.match(await grid.locator('button').filter({ hasText: 'Poppy.png' }).innerText(), /Integrated/)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Poppy\.png|Unsupported.raf/)
  })

for (const secure of [false, true]) {
  test(`Photo review (${secure ? 'private HTTPS' : 'localhost'}): project use, unsupported formats, autosave, link changes and lock`,
    browserOptions, async t => {
      const { library, write, journal } = sampleMac(t)
      const file = write(`${journal}/Cover.psb`, 'Original layers')
      write(`${journal}/Design/BijouMetal-preview.png`, samplePNG)
      write('Pictures/Field trip/Bijou-stills.JP2', 'Copy to review')
      write('Pictures/Field trip/Illustration.ai', 'Original vector')
      const { items: [cover] } = await library.list({ view: 'assets', alias: 'bijou', query: 'Cover.psb' })
      const { items: [camera] } = await library.list({ view: 'assets', alias: 'bijou', query: 'Camera.png' })
      const { items: [vector] } = await library.list({ view: 'files', kind: 'design', query: 'Illustration.ai' })
      const requests = []
      const { origin, server, page, click, grant } = await enrolledPage(t, { library, tailnet: secure ? tailnet : undefined }, async page => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        page.on('request', req => {
          if (/\/(?:photo-progress|library\/preview)$/.test(req.url())) requests.push(req.postDataJSON())
        })
      })
      const send = (path, fields) => forward(server, new URL(origin).host, path, JSON.stringify({ grant, ...fields }), origin)
      const display = { role: 'proof', version: '', note: 'Private provenance', featured: false,
        relations: [{ to: vector.id, kind: 'derived', reason: 'Private source' }],
        projects: [{ to: 'landing', kind: 'uses', reason: 'Internal reason' }] }
      assert.equal((await send('/universe', { action: 'file', revision: 0, id: cover.id, display })).status, 200)
      const projectCover = { accent: 'amber', start: 'assets', purpose: '', relations: [], cover: camera.id }
      assert.equal((await send('/universe', { action: 'project', revision: 1, alias: 'bijou', display: projectCover })).status, 200)
      const list = JSON.parse((await send('/library', { view: 'images' })).body)
      const layer = list.items.find(row => row.name === 'Cover.psb')
      assert.deepEqual(layer.links, ['landing'])
      assert.equal(layer.preview, false)
      assert.equal(list.items.find(row => row.id === camera.id).cover, true)
      assert.deepEqual(list.items.find(row => row.id === vector.id).relatedProjects, ['bijou', 'landing'])
      assert.doesNotMatch(JSON.stringify(list), /Private provenance|Internal reason|Private source|derived/)
      assert.equal((await send('/photo-progress', { action: 'load' })).status, 403)
      await page.locator('#open-review').click()
      const grid = page.locator('#review-grid'), detail = page.locator('#review-detail')
      const project = page.locator('#review-project'), saved = page.locator('#review-save-note')
      const dialog = page.locator('#review-body')
      await grid.getByText('Cover.psb').waitFor()
      await project.selectOption(':shared')
      assert.deepEqual(await grid.locator('strong').allTextContents(), ['Cover.psb'])
      assert.match(await grid.innerText(), /2 projects · Bijou, Landing/)
      await project.selectOption(':covers')
      assert.deepEqual((await grid.locator('strong').allTextContents()).sort(), ['BijouMetal-preview.png', 'Camera.png'])
      await grid.getByText('BijouMetal-preview.png').click()
      await detail.getByText('Project folder · Catalog poster path').waitFor()
      await click('Open BijouMetal-preview.png')
      await dialog.locator('.pr-viewer-use').getByText(/Linked: Bijou \(catalog poster path\)/).waitFor()
      await page.keyboard.press('Escape')
      await click('Flag image')
      await dialog.getByText('Catalog poster path: Bijou', { exact: true }).waitFor()
      await click('Cancel')
      await project.selectOption('')
      await grid.getByText('Camera.png').click()
      await detail.getByText('Project folder · Project cover').waitFor()
      await click('Open Camera.png')
      await dialog.locator('.pr-viewer-use').getByText(/Linked: Bijou \(project cover\)/).waitFor()
      await page.keyboard.press('Escape')
      await grid.getByLabel('Select Camera.png').check()
      await grid.getByLabel('Select Illustration.ai').check()
      await click('Flag selected')
      await dialog.getByText('Project cover: Bijou', { exact: true }).waitFor()
      await dialog.getByText('Check files and project use').click()
      const art = dialog.locator('.pr-choice').filter({ hasText: 'Illustration.ai' })
      assert.match(await art.innerText(), /No recorded link · Suggested: Bijou, Landing/)
      await dialog.locator('.pr-choice').filter({ hasText: 'Camera.png' }).getByRole('checkbox').uncheck()
      assert.equal(await dialog.getByText('Project cover: Bijou', { exact: true }).count(), 0)
      await click('Cancel')
      await click('Clear selection')
      await grid.getByText('Illustration.ai').click()
      assert.equal(await detail.getByText('Related file in File X-Ray', { exact: true }).count(), 2)
      await page.locator('#review-format').selectOption('AI')
      await click('Review suggestions · 1')
      await dialog.getByLabel('All for Landing').uncheck()
      await dialog.getByText('1 link across 1 image').waitFor()
      await click('Confirm links')
      await detail.getByText('Confirmed in Review').waitFor()
      assert.match(await detail.innerText(), /Suggested · Landing/)
      await click('Undo project change · 1')
      await detail.getByText('Suggested · Bijou').waitFor()
      await click('Clear filters')
      await grid.getByText('Cover.psb').click()
      assert.match(await detail.innerText(), /Bijou[\s\S]*Project folder[\s\S]*Landing[\s\S]*File X-Ray/)
      await page.locator('#review-format').selectOption('PSB')
      await page.locator('#review-all').check()
      assert.ok(await page.locator('#review-bulk').isDisabled())
      assert.ok(await page.locator('#review-integrate').isDisabled())
      assert.ok(await page.locator('#review-choices').isHidden())
      await click('Link projects')
      await dialog.getByLabel('Bijou', { exact: true }).check()
      await dialog.getByLabel('Landing', { exact: true }).check()
      await click('Link to selection')
      await detail.getByText('File X-Ray · Confirmed in Review').waitFor()
      await page.locator('#review-all').check()
      await click('Saved project choices')
      await click('Check all')
      await dialog.getByText('2 choices across 1 image').waitFor()
      await click('Reset checked choices')
      await detail.getByText('File X-Ray', { exact: true }).waitFor()
      await detail.getByText('Project folder', { exact: true }).waitFor()
      assert.doesNotMatch(await detail.innerText(), /Confirmed in Review/)
      await page.locator('#review-all').check()
      await click('Flag selected')
      assert.match(await page.locator('#review-body').innerText(), /Linked: Bijou, Landing/)
      await click('Flag for deletion')
      await grid.getByText('Deletion candidate').waitFor()
      await click('Images by project')
      const landing = dialog.locator('.pr-project-list > div').filter({ hasText: 'Landing' })
      // The project's own Logo.svg and the explicit use of Cover.psb are
      // both recorded; only the related Illustration.ai is a suggestion.
      assert.equal(await landing.locator('small').innerText(), '2 linked · 1 suggested')
      await click('View archive and deletion candidates for Landing')
      assert.equal(await project.inputValue(), 'landing')
      assert.deepEqual(await grid.locator('strong').allTextContents(), ['Cover.psb'])
      await click('Clear filters')
      await page.locator('#review-format').selectOption('JP2')
      await click('Review suggestions · 1')
      await page.locator('#review-body summary').getByText('Project name in path', { exact: true }).waitFor()
      await click('Confirm links')
      await detail.getByText('Confirmed in Review').waitFor()
      await page.locator('#review-all').check()
      await click('Link projects')
      await page.locator('#review-body').getByLabel('Design', { exact: true }).check()
      await click('Link to selection')
      await detail.getByRole('link', { name: 'Design' }).waitFor()
      await saved.getByText('Autosaved privately.').waitFor()
      const progress = requests.filter(body => body.action === 'save').at(-1).progress
      assert.doesNotMatch(JSON.stringify(progress), /Cover|stills|Illustration|blob:|Provenance|Project folder|File X-Ray|landing/)
      assert.equal(progress.version, 3)
      assert.deepEqual(progress.places.flatMap(p => p.records).find(row => row[0] === layer.reviewKey)[4], { flag: 'delete' })
      assert.equal(requests.filter(body => body.id === cover.id || body.id === vector.id).length, 0)
      await detail.getByRole('link', { name: 'Bijou' }).click()
      await page.locator('#project-title').getByText('Bijou').waitFor()
      assert.equal(await page.locator('#back').getAttribute('href'), '#photos=review')
      await page.locator('#back').click()
      await detail.getByText('Bijou-stills.JP2', { exact: true }).waitFor()
      assert.equal(await page.locator('#review-format').inputValue(), 'JP2')
      assert.equal(await page.locator('#review-undo').isHidden(), true)
      await detail.getByRole('link', { name: 'Bijou' }).click()
      await click('Review project images')
      await grid.getByText('Cover.psb').waitFor()
      assert.equal(await project.inputValue(), 'bijou')
      await grid.getByText('Bijou-stills.JP2').waitFor()
      await grid.getByText('Cover.psb').click()
      await click('Change flag')
      assert.equal((await send('/universe', { action: 'reset-file', revision: 2, id: cover.id })).status, 200)
      await click('Flag for archive')
      await page.locator('#review-index-info').getByText(/Project links changed/).waitFor()
      assert.equal(await grid.locator('button').count(), 0)
      assert.ok(await page.locator('#review-dialog').isHidden())
      await click('Read Mac index')
      await grid.getByText('Cover.psb').click()
      assert.doesNotMatch(await detail.innerText(), /Landing/)
      await detail.getByText('Deletion candidate').waitFor()
      await click('Lock')
      assert.doesNotMatch(await page.content(), /Cover\.psb|Bijou-stills\.JP2|Private provenance/)
      await click('Unlock with passkey')
      await page.locator('#open-review').click()
      await grid.getByText('Cover.psb').waitFor()
      await click('Deletion candidates · 1')
      assert.equal(await grid.locator('button').count(), 1)
      await click('Clear filters')
      await project.selectOption('design')
      await grid.getByText('Bijou-stills.JP2').waitFor()
      assert.equal(readFileSync(file, 'utf8'), 'Original layers')
      await click('Lock')
      await page.locator('#relock').waitFor({ state: 'detached' })
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })
}

test('Photo review: File X-Ray and Locations select the same image on a later page and reject a replacement',
  browserOptions, async t => {
    const { library, write, journal } = sampleMac(t)
    const path = `${journal}/Masters/Poster.psb`
    utimesSync(write(path, 'Layered print'), 1000, 1000)
    for (let n = 0; n < 14; n++) write(`Pictures/Draft ${n}/Poster.psb`, `Other version ${n}`)
    const { page, click, origin } = await homePage(t, { library })
    await page.locator('[data-view=assets]').click()
    await page.locator('#file-items').getByText('Poster.psb', { exact: true }).click()
    const xray = page.locator('#file-xray')
    await xray.getByText(`~/${path}`).waitFor()
    await xray.getByRole('button', { name: 'Review this image' }).click()
    const detail = page.locator('#review-detail'), grid = page.locator('#review-grid')
    await detail.getByText(path, { exact: true }).waitFor()
    assert.equal(page.url(), origin + '/#photos=review')
    assert.equal(await page.locator('#review-page').inputValue(), '2')
    assert.equal(await page.locator('#review-stages [aria-pressed=true]').getAttribute('data-stage'), '-1')
    assert.equal(await grid.locator('button:focus[aria-pressed=true]').count(), 1)
    await click('Flag image')
    await click('Keep')
    await click('Find in Locations and copies')
    const file = page.locator('.loc-file')
    await file.getByText(`~/${path}`).waitFor()
    await file.getByRole('button', { name: 'Review this image' }).click()
    await detail.getByText(path, { exact: true }).waitFor()
    await detail.getByText('Keep', { exact: true }).waitFor()
    await click('Find in Locations and copies')
    await file.getByText(`~/${path}`).waitFor()
    write(path, 'New version')
    await library.list({ view: 'coverage', refresh: true })
    await file.getByRole('button', { name: 'Review this image' }).click()
    await page.locator('#review-notice').getByText(/No replacement was selected/).waitFor()
    assert.equal(await grid.locator('button').count(), 0)
    await click('Read Mac index')
    await grid.locator('button').first().waitFor()
    assert.equal(await grid.getByText('Keep', { exact: true }).count(), 0)
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage])), /Poster\.psb|Masters/)
    await click('Lock')
  })

test('Photo review: 500-image limit, confirmation by project and private return to the last image on a later page',
  { ...browserOptions, timeout: 45_000 }, async t => {
    const { library, write } = sampleMac(t)
    for (let i = 1; i <= 501; i++) write(`Pictures/Bijou/Frame-${i}.psb`, `Master ${i}`)
    const { page, click, origin } = await homePage(t, { library })
    const grid = page.locator('#review-grid'), detail = page.locator('#review-detail')
    const dialog = page.locator('#review-dialog'), project = page.locator('#review-project')
    await page.locator('#recent-files button').first().waitFor()
    await page.locator('#open-review').click()
    await grid.getByText(/\.psb$/).first().waitFor()
    await page.locator('#review-format').selectOption('PSB')
    await page.locator('#review-sort').selectOption('name')
    assert.equal(await page.locator('#review-select-results').isHidden(), true)
    assert.match(await page.locator('#review-selection-note').innerText(), /Select up to 500/)
    await grid.getByLabel('Select Frame-1.psb', { exact: true }).check()
    const pageNumber = page.locator('#review-page')
    await pageNumber.fill('42')
    await pageNumber.press('Enter')
    await grid.getByLabel('Select Frame-501.psb', { exact: true }).click({ modifiers: ['Shift'] })
    await page.locator('#review-notice').getByText(/range would select more than 500/).waitFor()
    assert.equal(await page.locator('#review-selected').textContent(), '1 selected')
    assert.equal(await grid.locator(':checked').count(), 0)
    await grid.getByLabel('Select Frame-500.psb', { exact: true }).click({ modifiers: ['Shift'] })
    assert.equal(await page.locator('#review-selected').textContent(), '500 selected')
    assert.ok(await grid.getByLabel('Select Frame-501.psb', { exact: true }).isDisabled())
    await click('Clear selection')
    await page.setViewportSize({ width: 320, height: 568 })
    await click('Select a group')
    const range = dialog.getByRole('combobox', { name: 'Image group' })
    assert.deepEqual(await range.locator('option').allTextContents(), ['Images 1–500 of 501', 'Image 501 of 501'])
    await dialog.locator('.pr-choice').filter({ hasText: /^Frame-1\.psbFirst image/ }).waitFor()
    await dialog.locator('.pr-choice').filter({ hasText: /^Frame-500\.psbLast image/ }).waitFor()
    await range.selectOption({ label: 'Image 501 of 501' })
    assert.equal(await dialog.locator('.pr-choice').count(), 1)
    assert.ok(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth))
    await click('Select 1 image')
    assert.equal(await grid.locator(':checked').count(), 1)
    assert.ok(await grid.getByLabel('Select Frame-501.psb', { exact: true }).isChecked())
    assert.ok(await page.locator('#review-select-group').isHidden())
    await click('Clear selection')
    await click('Select a group')
    assert.equal(await range.inputValue(), '500')
    await range.selectOption('0')
    await click('Select 500 images')
    assert.equal(await pageNumber.inputValue(), '1')
    assert.equal(await grid.locator(':checked').count(), 12)
    await pageNumber.fill('42')
    await pageNumber.press('Enter')
    assert.equal(await grid.locator(':checked').count(), 8)
    assert.ok(!await grid.getByLabel('Select Frame-501.psb', { exact: true }).isChecked())
    await click('Clear selection')
    await page.setViewportSize({ width: 1280, height: 720 })
    await pageNumber.fill('1')
    await pageNumber.press('Enter')
    await click('Review suggestions · 501')
    const group = dialog.getByRole('combobox', { name: 'Suggestion group' })
    assert.deepEqual(await group.locator('option').allTextContents(), ['Images 1–500 of 501', 'Image 501 of 501'])
    assert.equal(await dialog.locator('.pr-choices label span').count(), 500)
    const first = dialog.getByRole('checkbox', { name: /^Frame-1\.psb/ })
    await first.uncheck()
    await group.selectOption({ label: 'Image 501 of 501' })
    await dialog.getByText('1 link across 1 image').waitFor()
    assert.equal(await dialog.locator('.pr-choices label span').count(), 1)
    await group.selectOption({ label: 'Images 1–500 of 501' })
    assert.ok(!await first.isChecked())
    assert.ok(await dialog.getByLabel('All for Bijou').evaluate(input => input.indeterminate))
    await dialog.getByText('499 links across 499 images').waitFor()
    await group.selectOption({ label: 'Image 501 of 501' })
    await click('Dismiss suggestions')
    await page.locator('#review-suggestions').getByText('Review suggestions · 500').waitFor()
    await click('Undo project change · 1')
    await click('Review suggestions · 501')
    await dialog.getByText('500 links across 500 images').waitFor()
    await click('Confirm links')
    await click('Review suggestions · 1')
    assert.equal(await group.count(), 0)
    await dialog.locator('.pr-choices label span').filter({ hasText: /^Frame-501\.psb/ }).waitFor()
    await click('Dismiss suggestions')
    await page.locator('#review-suggestions').waitFor({ state: 'hidden' })
    await project.selectOption('bijou')
    await click('Select all 500 results')
    assert.equal(await page.locator('#review-selected').innerText(), '500 selected')
    assert.ok(await page.locator('#review-integrate').isDisabled())
    await click('Flag selected')
    await dialog.getByText(/500 with project links/).waitFor()
    await click('Flag for archive')
    await page.locator('#review-archives').getByText('Archive · 500').waitFor()
    await page.locator('#review-query').fill('Frame-41')
    await page.locator('#review-results').getByText(/11 images here/).waitFor()
    await click('Reselect last batch · 11 of 500')
    assert.equal(await grid.locator(':checked').count(), 11)
    await page.locator('#review-query').fill('Frame-')
    await page.locator('#review-results').getByText(/500 images here/).waitFor()
    assert.equal(await page.locator('#review-selected').textContent(), '')
    await click('Reselect last batch · 500')
    await click('Read Mac index')
    await page.locator('#review-view-selected').waitFor({ state: 'hidden' })
    assert.equal(await grid.locator(':checked').count(), 0)
    assert.ok(await page.locator('#review-reselect').isHidden())
    assert.ok(await page.locator('#review-undo').isHidden())
    await click('Next')
    await grid.getByText('Frame-18.psb', { exact: true }).click()
    await page.locator('#review-all').check()
    await page.locator('#review-save-note').getByText('Autosaved privately.').waitFor()
    const resume = async () => {
      await page.locator('#go-home').click()
      await page.locator('#start-continue').click()
      await page.locator('#start-items').getByText('Photo review', { exact: true }).click()
    }
    await resume()
    await detail.getByText('Frame-18.psb', { exact: true }).waitFor()
    assert.equal(await page.locator('#review-page').inputValue(), '2')
    assert.equal(await project.inputValue(), 'bijou')
    assert.equal(await page.locator('#review-sort').inputValue(), 'name')
    assert.equal(await page.locator('#review-query').inputValue(), '')
    assert.equal(await grid.locator(':checked').count(), 0)
    assert.ok(await page.locator('#review-view-selected').isHidden())
    assert.ok(await page.locator('#review-reselect').isHidden())
    assert.equal(page.url(), origin + '/#photos=review')
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage])), /Frame-|psb|reviewKey/i)
    await detail.getByText('Archive', { exact: true }).waitFor()
    await page.locator('#go-home').click()
    await page.locator('#start-continue').click()
    await click('Clear recent destinations')
    await page.locator('#start-continue').click()
    await page.locator('#start-items').getByText('Photo review', { exact: true }).click()
    await grid.locator('button').first().waitFor()
    assert.equal(await page.locator('#review-page').inputValue(), '1')
    assert.equal(await project.inputValue(), '')
    assert.equal(await page.locator('#review-format').inputValue(), '')
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Frame-18\.psb/)
  })

test('Photo review: Gather uses only current groupings and rechecks indirect Mac evidence before a decision',
  browserOptions, async t => {
    const { library, write, journal } = sampleMac(t)
    const name = 'Scenic-negative.psb', original = 'Original layers'
    write(`${journal}/Design/${name}`, original)
    const { page, origin, grant, click } = await homePage(t, { library })
    await page.locator('#recent-files button').first().waitFor()
    await page.locator('#open-gather').click()
    // A hidden file input accepts setInputFiles before hash navigation
    // finishes. Wait for the same picker a person would actually see.
    await page.locator('#gather-add').waitFor()
    await page.setInputFiles('#gather-files', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(original) })
    await page.locator('#gather-dialog').getByText(/Photo review can suggest links/).waitFor()
    await page.getByLabel('Source name').fill('Family Nest · layer proofs')
    await click('Add to view')
    await page.locator('#gather-grid').getByText(name, { exact: true }).waitFor()
    await page.locator('#gather-locations').click()
    await page.locator('.loc-matrix tbody tr:first-child button').nth(1).press('Enter')
    await page.locator('.loc-scope summary').click()
    await page.locator('.loc-choices').getByLabel('Design', { exact: true }).check()
    await click('Apply to this tab')
    const file = page.locator('.loc-file')
    await file.getByRole('button', { name: 'Review this image' }).click()
    const detail = page.locator('#review-detail'), grid = page.locator('#review-grid')
    await detail.getByText('Grouped in Locations').waitFor()
    await click('Find in Locations and copies')
    await file.getByText(name, { exact: true }).first().waitFor()
    assert.equal(await page.locator('.loc-results [aria-pressed=true]').count(), 1)
    await file.getByRole('button', { name: 'Review this image' }).click()
    await detail.getByText('Grouped in Locations').waitFor()
    await detail.getByText('Project name in Gather source').waitFor()
    assert.doesNotMatch(await detail.innerText(), /Bijou/)
    const dialog = page.locator('#review-dialog')
    for (const action of ['Images by project', 'Flag image']) {
      await click(action)
      await dialog.getByText(/Mac files aren’t included.*Read Mac index/).waitFor()
      await click('Cancel')
    }
    await click('Read Mac index')
    await detail.getByText('Same filename and size').waitFor()
    await page.locator('#review-index-info').getByText(/Missing project folders:/).waitFor()
    assert.doesNotMatch(await page.locator('#review-index-info').innerText(), /Bijou|Design/)
    await click('Flag image')
    assert.doesNotMatch(await dialog.innerText(), /Mac files aren’t included|project folders may be incomplete/)
    await dialog.getByText(/Mac folders missing for \d+ projects/).waitFor()
    await dialog.getByText('Suggested: Design, Bijou, Family Nest', { exact: true }).waitFor()
    await click('Cancel')
    await click('Images by project')
    await dialog.locator('.pr-project-list button').filter({ hasText: 'Family Nest' }).getByText(/1 suggested · Missing Mac folder/).waitFor()
    await click('Cancel')
    await page.locator('#review-places button').filter({ hasText: 'Gather ·' }).click()
    await click('Review suggestions · 1')
    assert.match(await page.locator('#review-body').innerText(), /Design[\s\S]*Bijou/)
    const display = { accent: 'amber', start: 'files', purpose: 'Changed', cover: '', relations: [] }
    assert.equal((await post(origin, '/universe', { grant, alias: 'bijou', action: 'project', revision: 0, display })).status, 200)
    await click('Confirm links')
    await page.locator('#review-index-info').getByText(/Project links changed/).waitFor()
    await detail.getByText('Grouped in Locations').waitFor()
    assert.doesNotMatch(await detail.innerText(), /Bijou|Confirmed in Review/)
    assert.equal(await grid.locator('button').count(), 1)
    await click('Confirm Design')
    await detail.getByText('Confirmed in Review').waitFor()
    await page.locator('#review-save-note').getByText('Autosaved privately.').waitFor()
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Scenic-negative\.psb/)
  })

test('Photo review: show a newly matched project before flagging and cancel a batch during a delayed reader check',
  browserOptions, async t => {
    const { library, write } = sampleMac(t)
    write('Pictures/Unlabeled.png', samplePNG)
    const { page, origin, grant, click } = await homePage(t, { library })
    await page.locator('#recent-files button').first().waitFor()
    const listing = await (await post(origin, '/library', { grant, view: 'images' })).json()
    const camera = listing.items.find(item => item.name === 'Camera.png')
    const paused = Promise.withResolvers(), release = Promise.withResolvers()
    await page.route(origin + '/library/preview', async route => {
      const { id, review } = route.request().postDataJSON()
      if (id === camera.id && review) {
        paused.resolve()
        await release.promise
      }
      await route.continue()
    })
    try {
      await page.locator('#open-review').click()
      const grid = page.locator('#review-grid')
      const picture = grid.locator('button').filter({ hasText: 'Unlabeled.png' })
      await paused.promise
      await picture.locator('img').waitFor()
      await picture.click()
      await click('Flag image')
      const dialog = page.locator('#review-dialog')
      assert.doesNotMatch(await dialog.innerText(), /Bijou/)
      release.resolve()
      await picture.getByText(/Suggested: Bijou/).waitFor()
      await click('Flag for deletion')
      await dialog.getByText(/New project suggestions arrived/).waitFor()
      assert.match(await dialog.innerText(), /Suggested: Bijou/)
      assert.equal(await page.locator('#review-deletions').textContent(), 'Deletion candidates · 0')
      await click('Flag for archive')
      await picture.getByText('Archive', { exact: true }).waitFor()
      await grid.getByLabel('Select Unlabeled.png').check()
      await click('Review selected')
      // Hold the completed check at the browser boundary. Even a response
      // delivered after cancellation must leave the stage and undo intact.
      await page.evaluate(() => {
        const original = window.fetch
        window.fetch = async (path, init) => {
          if (path !== '/check') return original(path, init)
          window.fetch = original
          const response = await original(path, init)
          await new Promise(resolve => { window.releaseCheck = resolve })
          window.checkCancelled = init.signal.aborted
          return response
        }
      })
      await click('Confirm selection')
      await page.waitForFunction(() => !!window.releaseCheck)
      assert.ok(await page.locator('#review-body').evaluate(node => node.inert))
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      await click('Tag selected')
      const tag = page.locator('#review-tag-input')
      await tag.fill('Next action')
      await page.evaluate(() => window.releaseCheck())
      await page.waitForFunction(() => window.checkCancelled !== undefined)
      assert.ok(await page.evaluate(() => window.checkCancelled))
      assert.equal(await tag.inputValue(), 'Next action')
      assert.ok(await tag.isEditable())
      await click('Cancel')
      assert.equal(await page.locator('#review-stages [data-stage="1"]').textContent(), 'Reviewed · 0')
      await click('Undo flag change · 1')
      await page.locator('#review-archives').getByText('Archive · 0').waitFor()
      await page.route(origin + '/check', route => route.fulfill({ status: 204,
        headers: { 'X-Library-Checked': String(listing.checked) } }), { times: 1 })
      await click('Mark reviewed')
      await page.locator('#review-notice').getByText(/Couldn’t verify the Mac index/).waitFor()
      assert.equal(await page.locator('#review-stages [data-stage="1"]').textContent(), 'Reviewed · 0')
      await click('Mark reviewed')
      await page.locator('#review-stages [data-stage="1"]').getByText('Reviewed · 1').waitFor()
      await click('Lock')
    } finally { release.resolve() }
  })

test('Photo review: Mac SVGs render in the queue and hide exact copies after review', browserOptions, async t => {
  const { library, write } = sampleMac(t)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="360"><title>Lake A</title>' +
    '<rect width="1080" height="360" fill="teal"/></svg>'
  write('Downloads/Map.svg', svg)
  write('Downloads/Copy/Map.svg', svg)
  write('Downloads/Revision.svg', svg.replace('Lake A', 'Lake B'))
  write('Downloads/Broken.svg', 'Unreadable picture')
  const { origin, grant, page, click } = await homePage(t, { library })
  await page.locator('#recent-files button').first().waitFor()
  const listing = await (await post(origin, '/library', { grant, view: 'images' })).json()
  const row = listing.items.find(item => item.path === 'Downloads/Map.svg')
  assert.ok(row.preview)
  assert.equal((await post(origin, '/library/preview', { grant, id: row.id, thumbnail: true })).status, 404)

  await page.locator('#open-review').click()
  const grid = page.locator('#review-grid'), detail = page.locator('#review-detail')
  const downloads = page.locator('#review-places button').filter({ hasText: 'Mac · Downloads' })
  await downloads.waitFor()
  await grid.getByText('Loading…', { exact: true }).first().waitFor({ state: 'hidden' })
  await downloads.click()
  const copies = grid.locator('button').filter({ hasText: 'Map.svg' })
  assert.equal(await grid.locator('img').count(), 3, await grid.innerText())
  assert.equal(await copies.count(), 2)
  assert.equal(await copies.first().locator('img').evaluate(img => img.naturalWidth), 540)
  await copies.first().click()
  await click('Open Map.svg')
  await page.locator('#review-body small').getByText(/1080 × 360 displayed/).waitFor()
  assert.match(await page.locator('#review-body img').getAttribute('src'), /^data:image\/svg\+xml;base64,/)
  await click('Close photo review dialog')
  await click('Mark reviewed')
  await page.locator('#review-results').getByText(/1 duplicate hidden/).waitFor()
  assert.equal(await copies.count(), 0)

  await grid.getByText('Revision.svg').click()
  await click('Mark integrated')
  await grid.getByText('Broken.svg').click()
  await detail.getByText('Preview unavailable', { exact: true }).waitFor()
  assert.ok(await detail.getByRole('button', { name: 'Mark reviewed' }).isDisabled())
  assert.ok(await detail.getByRole('button', { name: 'Mark integrated' }).isDisabled())
  await page.locator('#review-save-note').getByText('Autosaved privately.').waitFor()
  await click('Show album picks')
  await grid.getByText('Revision.svg').waitFor()
})

test('Photo review: a late duplicate preserves an open edit and the next image across a page boundary',
  browserOptions, async t => {
    const first = Promise.withResolvers(), later = Promise.withResolvers()
    const library = {
      ...sampleMac(t).library,
      checked: () => 50,
      images() {
        const items = Array.from({ length: 28 }, (_, n) => {
          const name = `${n <= 13 ? `First ${n}` : `Later ${n - 13}`}.png`
          return { id: String(n), name, path: `Pictures/${name}`, reviewKey: String(n).padStart(64, '0'),
            preview: [0, 12, 14, 15, 26].includes(n), size: samplePNG.length, modified: 100 }
        })
        return { checked: 50, items, total: items.length, roots: [{ name: 'Pictures', available: true, errors: 0 }], next: null }
      },
      async preview({ id }) {
        if (id === '12') await first.promise
        if (id === '15') await later.promise
        const sha256 = ['0', '12', '14'].includes(id) ? 'a'.repeat(64) : id.padStart(64, '0')
        return { type: 'image/png', pages: 1, content: samplePNG, sha256 }
      },
    }
    const { page, click } = await homePage(t, { library })
    const grid = page.locator('#review-grid'), detail = page.locator('#review-detail')
    const selected = grid.locator('button[aria-pressed=true]')
    try {
      await page.locator('#open-review').click()
      await detail.getByRole('heading', { name: 'First 0.png' }).waitFor()
      await click('Mark reviewed')
      await grid.getByText('First 12.png').waitFor()
      await grid.getByLabel('Select First 2.png').check()
      await click('Tag selected')
      const input = page.locator('#review-tag-input')
      await input.fill('Edited while loading')
      first.resolve()
      await grid.locator('img').waitFor()
      assert.equal(await input.inputValue(), 'Edited while loading')
      await click('Add tags')
      await grid.getByText(/Edited while loading/).waitFor()
      await page.locator('#review-query').fill('Later')
      await grid.getByText('Later 12.png', { exact: true }).waitFor()
      await grid.getByLabel('Select Later 1.png', { exact: true }).check()
      await grid.locator('button').filter({ hasText: 'Later 1.png' }).locator('img').waitFor()
      await grid.getByRole('button', { name: /Later 12\.png/ }).press('ArrowRight')
      await selected.getByText('Later 13.png').waitFor()
      assert.equal(await page.locator('#review-page').inputValue(), '1')
      assert.equal(await page.locator('#review-selected').textContent(), '')
      assert.ok(await selected.evaluate(node => node === document.activeElement))
      later.resolve()
      await grid.locator('img').nth(1).waitFor()
      await selected.press('ArrowRight')
      await selected.getByText('Later 14.png').waitFor()
      assert.equal(await page.locator('#review-page').inputValue(), '2')
      await click('Lock')
    } finally {
      first.resolve()
      later.resolve()
    }
  })

test('Photo review: search a large catalog locally, keep previews bounded and discard a pending batch on replacement',
  { ...browserOptions, timeout: 60000 }, async t => {
    const total = 50_003
    let checked = 50, calls = 0, reads = 0
    const library = {
      ...sampleMac(t).library,
      checked: () => checked,
      images({ offset }) {
        calls++
        const available = checked !== 51
        const rows = checked === 50 ? total : available ? 1 : 0
        const size = Math.min(1000, rows - offset)
        const items = Array.from({ length: size }, (_, i) => {
          const id = String(i + offset)
          const name = `Frame ${id}.png`
          return { id, name, path: `Pictures/${name}`, reviewKey: id.padStart(64, '0'), preview: true,
            size: 128, modified: 1782321875142 }
        })
        return { checked, items, total: rows, roots: [{ name: 'Pictures', available, errors: 0 }],
          next: offset + size < rows ? offset + size : null }
      },
      preview({ thumbnail }) {
        assert.ok(thumbnail)
        reads++
        return { type: 'image/png', pages: 1, content: samplePNG }
      },
    }
    const { page, origin, click } = await homePage(t, { library })
    page.setDefaultTimeout(20000)
    await page.locator('#open-review').click()
    const grid = page.locator('#review-grid')
    await grid.locator('img').nth(11).waitFor()
    assert.equal(calls, 51)
    assert.equal(reads, 12)
    assert.equal(await grid.locator('button').count(), 12)
    await click('Select a group')
    const groups = page.getByRole('combobox', { name: 'Image group' })
    assert.equal(await groups.locator('option').count(), 101)
    await groups.selectOption('50000')
    await page.locator('#review-dialog .pr-choice').filter({ hasText: /^Frame 50002\.png/ }).waitFor()
    await click('Cancel')
    assert.equal(await grid.locator(':checked').count(), 0)
    assert.equal(reads, 12, 'Choosing a range must not load its previews')
    await page.locator('#review-query').fill('50002.png')
    await grid.getByText('Frame 50002.png').waitFor()
    await grid.locator('img').waitFor()
    assert.equal(calls, 51)
    assert.equal(reads, 13)
    const ready = Promise.withResolvers(), resume = Promise.withResolvers()
    await page.route(origin + '/library', async route => {
      ready.resolve()
      await resume.promise
      await route.continue()
    })
    await page.locator('#review-all').check()
    checked++
    await click('Read Mac index')
    await ready.promise
    await click('Review selected')
    await page.getByRole('button', { name: 'Confirm selection' }).waitFor()
    resume.resolve()
    await page.locator('#review-index-info').getByText(/unavailable: Pictures/).waitFor()
    assert.ok(await page.locator('#review-dialog').isHidden())
    assert.equal(await grid.locator('button').count(), 0)
    assert.match(await page.locator('#review-places').innerText(), /Earlier listing/)
    assert.equal(await page.locator('#review-stages [data-stage="1"]').textContent(), 'Reviewed · 0')

    // A newer passive check followed by an older check cannot bring
    // back a snapshot which was superseded while its page was in flight.
    checked = 52
    const pending = Promise.withResolvers(), release = Promise.withResolvers()
    await page.route(origin + '/library', async route => {
      const response = await route.fetch()
      pending.resolve()
      await release.promise
      await route.fulfill({ response })
    }, { times: 1 })
    await click('Read Mac index')
    await pending.promise
    for (checked of [53, 52]) {
      const check = page.waitForResponse(r => r.url() === origin + '/check')
      await visibility(page, false)
      await (await check).finished()
    }
    release.resolve()
    await page.locator('#review-index-info').getByText(/No current index/).waitFor()
    assert.equal(await grid.locator('button').count(), 0)
    assert.equal(reads, 13)
    await click('Lock')
  })

test('Photo review: open the inspected image from a filtered Gather selection without carrying searches or NAS access forward',
  browserOptions, async t => {
    const { page, click, local, tiles, origin } = await gatheredPage(t, ({ api, method, limit }, ok) => {
      if (method === 'count') return ok({ count: 16 })
      if (api.endsWith('.Thumbnail')) return new Response(fixtureJpeg())
      if (method !== 'list' || limit === '3') return
      return ok({ list: Array.from({ length: 16 }, (_, id) => ({
        id, type: id ? 'photo' : 'video', filename: id ? `Account ${id}.jpg` : 'Movie.mov', additional: { thumbnail: {} },
      })) })
    })
    await local()
    await click('Add source')
    await click('Personal')
    await tiles.getByText('Movie.mov').click()
    const jump = page.locator('#sample-info').getByRole('button', { name: 'Review this image' })
    assert.equal(await jump.count(), 0)
    await click('Close viewer')
    await page.locator('#gather-sort').selectOption('name')
    await page.locator('#gather-query').fill('Account 14')
    await tiles.click()
    await page.locator('#sample-frame img').waitFor()
    await jump.click()
    const detail = page.locator('#review-detail')
    await detail.getByText('Account 14.jpg', { exact: true }).waitFor()
    assert.equal(await page.locator('#review-page').inputValue(), '2')
    assert.equal(await page.locator('#review-query').inputValue(), '')
    assert.equal(await page.locator('#review-stages [aria-pressed=true]').innerText(), 'All · 16')
    assert.equal(page.url(), origin + '/#photos=review')
    await page.goBack()
    await tiles.getByText('private-local.png').click()
    assert.equal(await tiles.count(), 1)
    assert.doesNotMatch(await page.content(), /Account 14\.jpg|Movie\.mov/)
    await jump.click()
    await detail.getByRole('heading', { name: 'private-local.png' }).waitFor()
    assert.equal(await page.locator('#review-grid button').count(), 1)
    assert.equal(await page.locator('#review-page').inputValue(), '1')
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage])), /Account 14|private-local|reviewKey|selectionId/)
    await click('Lock')
  })

for (const remote of [false, true]) {
  test(`Photo review: a ${remote ? 'Synology' : 'local'} jump from Gather checks changed access without selecting a substitute`,
    browserOptions, async t => {
      const { page, click, origin, grant, tiles, local, calls } = await gatheredPage(t, ({ method, api, limit }, ok) => {
        if (method === 'count') return ok({ count: 1 })
        if (api.endsWith('.Thumbnail')) return new Response(fixtureJpeg())
        if (method === 'list' && limit !== '3') return ok({ list: [
          { id: 5, filename: 'Remote still.jpg', type: 'photo', additional: { thumbnail: {} } },
        ] })
      })
      await local()
      await click('Add source')
      await click('Shared')
      await tiles.getByText('Remote still.jpg').waitFor()
      const urls = await tiles.locator('img').evaluateAll(images => images.map(img => img.src))
      await tiles.getByText(remote ? 'Remote still.jpg' : 'private-local.png').click()
      await page.locator('#sample-frame img').waitFor()
      const { connection } = await (await post(origin, '/photos', { grant, action: 'status' })).json()
      await post(origin, '/photos', { grant, action: 'disconnect', connection })
      const before = calls.length
      await page.locator('#sample-info').getByRole('button', { name: 'Review this image' }).click()
      await page.locator('#review-notice').getByText(/access changed/).waitFor()
      const grid = page.locator('#review-grid')
      if (!remote) await page.locator('#review-detail').getByRole('heading', { name: 'private-local.png' }).waitFor()
      assert.equal(await grid.locator('button').count(), remote ? 0 : 1)
      assert.equal(calls.length, before)
      assert.doesNotMatch(await page.content(), /Remote still\.jpg/)
      assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), urls))
      await page.goBack()
      await tiles.getByText('private-local.png').waitFor()
      assert.equal(await tiles.count(), 1)
      await click('Lock')
      assert.doesNotMatch(await page.content(), /Remote still|private-local|private-roll/)
    })
}

test('Photo review: local selections, offline inventories and Synology share one view and keep decisions separate',
  browserOptions, async t => {
    let deny = false
    const { page, click, local, requests, calls, origin } = await gatheredPage(t, ({ api, method, limit, offset, size }, ok) => {
      if (method === 'count') return ok({ count: 25 })
      if (method === 'get_exif') return ok({ list: [{ id: 0, exif: { camera: 'Fixture camera' } }] })
      if (api.endsWith('.Thumbnail')) return deny && size === '"xl"'
        ? Response.json({ success: false, error: { code: 105 } }) : new Response(fixtureJpeg())
      if (method !== 'list' || limit === '3') return
      return ok({ list: Array.from({ length: 25 - Number(offset) }, (_, i) => {
        const id = i + Number(offset)
        return { id, filename: id === 24 ? 'Clip.mov' : `NAS picture ${id}.jpg`, type: id === 24 ? 'video' : 'photo',
          additional: { thumbnail: { cache_key: 'hidden-cache' }, tag: [{ name: 'Secret tag' }] } }
      }) })
    }, { library: sampleMac(t).library })
    await local()
    await click('Save inventory')
    const download = page.waitForEvent('download')
    await click('Download list')
    const inventory = readFileSync(await (await download).path())
    await click('Add source')
    await click('Personal')
    await page.locator('#gather-grid').getByText('NAS picture 0.jpg').waitFor()
    requests.length = 0
    await page.locator('#gather-review').click()
    const grid = page.locator('#review-grid')
    const detail = page.locator('#review-detail')
    await grid.getByText('NAS picture 0.jpg').waitFor()
    assert.match(await page.locator('#review-coverage').innerText(), /1 partial/)
    await grid.getByText('private-local.png').click()
    await grid.getByRole('checkbox', { name: 'Select private-local.png' }).check()
    await click('Tag selected')
    await page.locator('#review-tag-input').fill('Family, Travel')
    await click('Add tags')
    await click('Mark integrated')
    await page.locator('#review-save-note').getByText('Autosaved privately.').waitFor()
    await page.locator('#review-query').fill('private-query')
    await page.locator('#review-results').getByText(/0 images here/).waitFor()
    await click('Clear filters')
    assert.equal(requests.filter(([url]) => url.startsWith(origin + '/library')).length, 0)
    await click('List Personal')
    await page.locator('#review-notice').getByText(/End of timeline/).waitFor()
    assert.doesNotMatch(await page.locator('#review-coverage').innerText(), /partial/)
    assert.equal(await page.locator('#review-total').textContent(), '1 of 25 images integrated')
    assert.ok(calls.some(row => row.offset === '24' && row.limit === '25'))
    await grid.locator('img').nth(11).waitFor()
    await grid.getByText('NAS picture 0.jpg').click()
    await click('Read camera details')
    await detail.getByText('Fixture camera').waitFor()
    const urls = await grid.locator('img').evaluateAll(images => images.map(img => img.src))
    deny = true
    await click('Open NAS picture 0.jpg')
    await page.locator('#review-notice').getByText(/access changed/).waitFor()
    assert.doesNotMatch(await page.content(), /NAS picture|Secret tag|Fixture camera/)
    assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), urls))
    await click('Clear filters')
    await grid.getByText('private-local.png').waitFor()
    await click('Read Mac index')
    await grid.getByText('Camera.png').waitFor()
    await click('Export progress')
    const progress = page.waitForEvent('download')
    await click('Download progress')
    const buffer = readFileSync(await (await progress).path())
    assert.doesNotMatch(buffer.toString(), /private-local|NAS picture|hidden-|\.png|Secret tag|Fixture camera|gather\.local/)
    await click('Save progress')
    await page.locator('#review-save-note').getByText('Progress saved privately.').waitFor()
    await click('Lock')
    await click('Unlock with passkey')
    await page.locator('#open-gather').click()
    await page.locator('#gather-start').waitFor()
    await page.setInputFiles('#gather-ledger', { name: 'test.jsonl', mimeType: 'text/plain', buffer: inventory })
    await page.locator('#gather-grid').getByText('private-local.png').click()
    await page.locator('#sample-info').getByRole('button', { name: 'Review this image' }).click()
    await page.locator('#review-album-count').getByText('1 album pick').waitFor()
    await detail.getByRole('heading', { name: 'private-local.png' }).waitFor()
    assert.match(await detail.innerText(), /Integrated[\s\S]*Saved only[\s\S]*Family, Travel/)
    assert.equal(await page.locator('#review-stages [aria-pressed=true]').getAttribute('data-stage'), '-1')
    await page.locator('#review-stages [data-stage="0"]').click()
    assert.equal(await grid.getByText('private-local.png').count(), 0)
    await click('Show album picks')
    await grid.getByText('private-local.png').waitFor()
    assert.match(await detail.innerText(), /Family, Travel/)
    assert.equal(await page.locator('#review-album-count').textContent(), '1 album pick')
    await page.setInputFiles('#review-file', { name: 'test.json', mimeType: 'application/json', buffer })
    await click('Use this progress')
    await click('Show album picks')
    assert.match(await detail.innerText(), /Integrated[\s\S]*Saved only/)
    assert.equal(await grid.locator('img').count(), 0)
    assert.match(await page.locator('#review-coverage').innerText(), /earlier records/)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /private-roll|private-local|NAS picture/)
  })

test('Photo review: changed Gather counts stay partial and a session check retires cached NAS images after sign-out',
  browserOptions, async t => {
    let callsForListing = 0
    const { page, click, origin, grant, calls } = await gatheredPage(t, ({ method, api, limit, offset }, ok) => {
      if (method === 'count') return ok({ count: callsForListing === 1 ? 26 : 25 })
      if (api.endsWith('.Thumbnail')) return new Response(fixtureJpeg())
      if (method !== 'list' || limit === '3') return
      callsForListing++
      return ok({ list: Array.from({ length: 25 - Number(offset) }, (_, n) => ({
        id: n + Number(offset), type: 'photo', filename: `Different ${n + Number(offset)}.jpg`, additional: { thumbnail: {} },
      })) })
    })
    await click('Personal')
    await page.locator('#gather-grid').getByText('Different 23.jpg').waitFor()
    await click('Add source')
    await click('Personal · Next page')
    await page.locator('#gather-grid').getByText('Different 24.jpg').waitFor()
    await page.locator('#gather-review').click()
    const grid = page.locator('#review-grid')
    await grid.locator('img').nth(11).waitFor()
    assert.match(await page.locator('#review-coverage').innerText(), /1 partial/)
    await click('Mark integrated')
    await page.locator('#review-total').getByText('1 of 25 images integrated').waitFor()
    const { connection } = await (await post(origin, '/photos', { grant, action: 'status' })).json()
    await post(origin, '/photos', { grant, action: 'disconnect', connection })
    const before = calls.length
    await visibility(page, false)
    await page.locator('#review-notice').getByText(/access changed/).waitFor()
    assert.equal(await grid.locator('img').count(), 0)
    assert.equal(await page.getByText('Different 0.jpg', { exact: true }).count(), 0)
    assert.equal(calls.length, before)
    assert.match(await page.locator('#review-total').innerText(), /^1 of 25/)
    await click('Lock')
  })

test('Photo review: continue a 481-item timeline, preserve counts and reopen the first batch',
  browserOptions, async t => {
    const { page, click, calls } = await gatheredPage(t, ({ method, api, offset, limit }, ok) => {
      if (method === 'count') return ok({ count: 481 })
      if (api.endsWith('.Thumbnail')) return new Response(fixtureJpeg())
      if (method !== 'list' || limit === '3') return
      return ok({ list: Array.from({ length: Math.min(Number(limit), 481 - Number(offset)) }, (_, n) => ({
        id: n + Number(offset), filename: `Frame ${n + Number(offset)}.jpg`, type: 'photo', additional: { thumbnail: {} },
      })) })
    })
    const grid = page.locator('#review-grid')
    await page.locator('#gather-review').click()
    await click('List Shared')
    await grid.locator('img').nth(11).waitFor()
    assert.match(await page.locator('#review-coverage').innerText(), /1 partial/)
    assert.equal(calls.filter(c => c.limit === '25').length, 20)
    await click('Mark integrated')
    await page.locator('#review-total').getByText('1 of 480 images integrated').waitFor()
    await click('More shared · from 481')
    await grid.getByText('Frame 480.jpg').waitFor()
    assert.equal(await grid.locator('button').count(), 1)
    assert.equal(await page.locator('#review-total').textContent(), '1 of 481 images integrated')
    const coverage = await page.locator('#review-coverage').innerText()
    assert.doesNotMatch(coverage, /partial/)
    assert.match(coverage, /480 earlier records/)
    await click('Reload shared')
    await click('All · 481')
    await grid.getByText('Frame 0.jpg').waitFor()
    assert.match(await grid.locator('button').first().innerText(), /Integrated/)
    assert.equal(await page.locator('#review-total').textContent(), '1 of 481 images integrated')
    await click('Lock')
  })

test('Photo review: a cancelled Synology listing cannot replace another source or restore it after lock',
  browserOptions, async t => {
    const delayed = Promise.withResolvers()
    const { page, click, local } = await gatheredPage(t, ({ method, limit }, ok) => {
      if (method === 'list' && limit !== '3') return delayed.promise
    })
    await local()
    await page.locator('#gather-review').click()
    await page.locator('#review-grid').getByText('private-local.png').waitFor()
    await click('List Shared')
    await click('Cancel listing')
    delayed.resolve(Response.json({ success: true, data: { list: [{ id: 1, filename: 'Interrupted.jpg', type: 'photo' }] } }))
    await click('Mark reviewed')
    assert.equal(await page.locator('#review-grid button').count(), 0)
    await click('Reviewed · 1')
    assert.equal(await page.locator('#review-grid button').count(), 1)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /private-local|Interrupted\.jpg/)
  })

test('Photo review: filtered Studio previews stay on the page and a second tab can retire the cached inspection',
  { ...browserOptions, skip: browserOptions.skip || process.platform !== 'darwin', timeout: 60000 }, async t => {
    const share = { name: 'Private roll', isdir: true, path: '/Private roll' }
    const files = ['First.png', 'Second.png', 'Damaged.png'].map(name => ({
      name, path: `${share.path}/${name}`, isdir: false,
      additional: { size: name === 'Damaged.png' ? 3 : samplePNG.length, time: { mtime: 42 } },
    }))
    const { page, origin, click, grant, calls } = await gatheredPage(t, ({ api, method, path }, ok) => {
      if (!api.startsWith('SYNO.FileStation')) return
      if (method === 'list_share') return ok({ shares: [share], offset: 0, total: 1 })
      if (method === 'list') return ok({ files, offset: 0, total: files.length })
      const file = files.find(f => f.path === JSON.parse(path)[0])
      if (method === 'getinfo') return ok({ files: [file] })
      if (method === 'download') return new Response(file === files[2] ? 'bad' : samplePNG, { headers: {
        'content-type': 'application/octet-stream', 'content-disposition': 'attachment',
      } })
    }, { remember: true })
    await page.locator('#gather-review').click()
    await click('NAS folders')
    await click('Private roll')
    await click('List images from this page')
    await click('Needs review · 3')
    const grid = page.locator('#review-grid')
    const downloads = () => calls.filter(p => p.method === 'download')
    assert.equal(downloads().length, 0)
    await click('Preview 3 NAS images on this page')
    assert.match(await page.locator('#review-body').innerText(), /3 whole files/)
    await click('Cancel')
    await click('Create preview')
    await click('Open First.png')
    await page.locator('#review-body small').getByText(/displayed/).waitFor()
    await click('Zoom preview')
    assert.equal(downloads().length, 1)
    await click('Next image')
    await page.locator('#review-dialog').getByText(/choose Create preview/).waitFor()
    assert.equal(await page.locator('#review-heading').innerText(), 'Second.png')
    assert.equal(await page.locator('#review-body img').count(), 0)
    assert.ok(await page.getByRole('button', { name: 'Zoom preview' }).isHidden())
    await click('Previous image')
    await page.locator('#review-body small').getByText(/displayed/).waitFor()
    assert.equal(downloads().length, 1)
    await click('Close photo review dialog')
    await click('Preview 2 NAS images on this page')
    await click('Create page previews')
    await grid.getByText('Preview unavailable').waitFor()
    assert.equal(await grid.locator('img').count(), 2)
    await click('Mark reviewed')
    await grid.getByText('Second.png').waitFor({ state: 'hidden' })
    await page.locator('#review-hide').uncheck()
    await click('Preview 2 NAS images on this page')
    await click('Create page previews')
    await grid.locator('img').waitFor()
    assert.equal(await grid.locator('img').count(), 1)
    await grid.getByText('Damaged.png').click()
    await page.getByRole('button', { name: 'Retry preview' }).waitFor()
    await grid.getByText('Second.png').click()
    await click('Open Second.png')
    await page.locator('#review-body small').getByText(/displayed/).waitFor()
    await click('Close photo review dialog')
    assert.equal(downloads().length, 5)
    const other = await page.context().newPage()
    other.setDefaultTimeout(8000)
    const resumed = other.waitForResponse(r => r.url() === origin + '/auth/finish')
    await other.goto(origin + '/#photos=review')
    const { grant: second } = await (await resumed).json()
    assert.ok(second && second !== grant)
    const { connection } = await (await post(origin, '/photos', { grant: second, action: 'status' })).json()
    assert.ok(connection)
    await post(origin, '/photos', { grant: second, action: 'disconnect', connection })
    const before = calls.length
    await click('Open Second.png')
    await page.locator('#review-notice').getByText(/access changed/).waitFor()
    assert.equal(calls.length, before)
    assert.ok(await page.locator('#review-dialog').isHidden())
    assert.doesNotMatch(await page.content(), /First\.png|Second\.png|Damaged\.png|Private roll/)
    assert.equal(await page.locator('#review-stages [data-stage="1"]').textContent(), 'Reviewed · 1')
    await other.close()
    await click('Lock')
  })

test('Gather combines a private local file with paged Synology previews and drops NAS data on denial or navigation',
  browserOptions, async t => {
    let jpeg, deny = false
    const { page, click, tiles, local, calls, origin } = await gatheredPage(t, (params, ok) => {
      const { api, method, size } = params
      if (method === 'count') return ok({ count: 25 })
      if (api.endsWith('.Thumbnail')) {
        if (deny && size === '"xl"') return Response.json({ success: false, error: { code: 105 } })
        return new Response(jpeg)
      }
      if (method !== 'list' || params.limit === '3') return
      const shared = api.startsWith('SYNO.FotoTeam')
      const offset = Number(params.offset)
      return ok({ list: Array.from({ length: shared ? 1 : 25 - offset }, (_, i) => ({
        id: i + offset, filename: shared ? 'Private clip.mov' : `NAS picture ${i + offset}.jpg`,
        type: shared ? 'video' : 'photo', additional: { thumbnail: { cache_key: 'hidden-cache' }, tag: [{ name: 'Private tag' }] },
      })) })
    })
    jpeg = Buffer.from(await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]), 'base64')
    await local()
    await page.locator('#gather-query').fill('private-query')
    assert.equal(await tiles.count(), 0)
    await click('Reset filters')
    await click('Add source')
    await click('Personal')
    await tiles.getByText('NAS picture 23.jpg').waitFor()
    assert.equal(await tiles.count(), 25)
    await click('Add source')
    await click('Personal · Next page')
    await tiles.getByText('NAS picture 24.jpg').waitFor()
    await click('Add source')
    assert.ok(await page.getByRole('button', { name: 'Personal · Loaded' }).isDisabled())
    await click('Shared')
    await tiles.getByText('Private clip.mov').waitFor()
    assert.equal(await tiles.count(), 27)
    assert.ok(calls.some(p => p.offset === '24' && p.limit === '25'))
    assert.ok(!calls.some(p => p.api.startsWith('SYNO.FileStation')))
    await page.locator('#gather-view').selectOption('video')
    await tiles.click()
    await page.locator('#sample-frame img').waitFor()
    assert.equal(await page.locator('#sample-frame video').count(), 0)
    assert.match(await page.locator('#sample-info').innerText(), /Synology still preview[\s\S]*Private tag/)
    await click('Close viewer')
    await click('Reset filters')
    await click('Save inventory')
    const downloaded = page.waitForEvent('download')
    await click('Download list')
    const text = readFileSync(await (await downloaded).path(), 'utf8')
    assert.match(text, /private-local\.png/)
    assert.doesNotMatch(text, /NAS picture|Private clip|Private tag|synology|hidden-|gather\.local/)
    const urls = await tiles.locator('img').evaluateAll(images => images.map(img => img.src))
    deny = true
    await tiles.getByText('NAS picture 0.jpg').click()
    await page.locator('#gather-message').getByText(/access changed/).waitFor()
    assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), urls))
    assert.equal(await tiles.count(), 1)
    assert.doesNotMatch(await page.content(), /NAS picture|Private clip|Private tag/)
    await click('Add source')
    await click('Shared')
    await tiles.getByText('Private clip.mov').waitFor()
    await page.locator('#gather-sample').click()
    await page.waitForURL(origin + '/#photos=sample')
    await page.locator('#sample-grid button').first().waitFor()
    assert.doesNotMatch(await page.content(), /Private clip/)
    await page.goBack()
    await tiles.first().waitFor()
    assert.equal(await tiles.count(), 1)
    await tiles.click()
    await page.locator('#sample-frame img[alt="private-local.png"]').waitFor()
    const preview = await page.locator('#sample-frame img').getAttribute('src')
    await page.evaluate(() => document.querySelector('#relock').click())
    await page.locator('#gate').waitFor()
    assert.ok(await page.evaluate(url => window.revoked.includes(url), preview))
    assert.doesNotMatch(await page.content(), /private-local|private-roll|Private clip|NAS picture/)
  })

test('Gather clears NAS images when one comparison fails before the other loses access',
  browserOptions, async t => {
    const delayed = Promise.withResolvers()
    let comparing = false
    const { page, click, tiles } = await gatheredPage(t, ({ api, method, size, id, limit }, ok) => {
      if (method === 'list' && limit !== '3') return ok({ list: [1, 2].map(id => ({
        id, filename: `Frame ${id}.jpg`, type: 'photo', additional: { thumbnail: {} },
      })) })
      if (!api.endsWith('.Thumbnail')) return
      if (!comparing || size === '"sm"') return new Response(fixtureJpeg())
      if (id === '1') return new Response(null, { status: 503 })
      return delayed.promise
    })
    await click('Personal')
    await tiles.getByText('Frame 2.jpg').waitFor()
    const urls = await tiles.locator('img').evaluateAll(images => images.map(img => img.src))
    await tiles.getByText('Frame 1.jpg').click()
    await page.locator('#sample-frame img').waitFor()
    comparing = true
    await click('Compare')
    await page.locator('#sample-info').getByText('Unavailable').waitFor({ state: 'attached' })
    delayed.resolve(Response.json({ success: false, error: { code: 105 } }))
    await page.locator('#gather-message').getByText(/access changed/).waitFor()
    assert.ok(await page.locator('#sample-viewer').isHidden())
    assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), urls))
    assert.doesNotMatch(await page.content(), /Frame [12]\.jpg/)
  })

test('Gather Studio renders explicitly checked NAS files, reports failures and keeps originals out of the tab',
  { ...browserOptions, skip: browserOptions.skip || process.platform !== 'darwin', timeout: 60000 }, async t => {
    const root = { name: 'Test share', isdir: true, path: '/Test share' }
    const row = (name, size) => ({ name, isdir: false, path: `${root.path}/${name}`, additional: { size, time: { mtime: 12 } } })
    const valid = row('Fixture image.png', samplePNG.length)
    const invalid = row('Unreadable.jpg', 3)
    const rows = [valid, invalid, row('Large.dng', 33 * 1024 * 1024), row('Clip.mp4', 10), row('Edit.xmp', 16),
      row(`${'Panorama'.repeat(24)}.CR2`, 20 * 1024 * 1024)]
    const { page, click, tiles, calls, requests } = await gatheredPage(t, (params, ok) => {
      const { method, api, offset } = params
      if (!api.startsWith('SYNO.FileStation')) return
      if (method === 'list_share') return ok({ shares: [root], offset: 0, total: 1 })
      if (method === 'list') return ok({ files: offset === '0' ? rows : [row('Last image.jpg', 1)], offset: Number(offset), total: 49 })
      const file = rows.find(f => f.path === JSON.parse(params.path)[0])
      if (method === 'getinfo') return ok({ files: [file] })
      if (method === 'download') return new Response(file === valid ? samplePNG : 'bad', { headers: {
        'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename=fixture-secret',
      } })
    })
    page.setDefaultTimeout(25000)
    const downloads = () => calls.filter(c => c.method === 'download')
    await page.setViewportSize({ width: 320, height: 680 })
    await click('NAS files · Mac Studio')
    await click('Test share')
    await click('Next')
    await page.getByLabel(/Last image/).waitFor()
    await click('Previous')
    await page.getByLabel(/Fixture image/).waitFor()
    assert.ok(await page.locator('#gather-dialog').evaluate(d => d.scrollWidth <= d.clientWidth))
    assert.ok(await page.getByRole('button', { name: 'Create previews' }).isDisabled())
    assert.equal(await page.locator('.gather-folders input:disabled').count(), 3)
    await page.getByLabel(/Fixture image/).check()
    await page.getByLabel(/Unreadable/).check()
    for (const [width, height] of [[320, 680], [360, 740], [375, 667], [390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      assert.ok(await page.locator('#gather-dialog').evaluate(d => {
        const list = d.querySelector('.gather-folders')
        return d.scrollWidth <= d.clientWidth && list.scrollWidth <= list.clientWidth &&
          d.querySelector('.gather-actions').getBoundingClientRect().bottom <= d.getBoundingClientRect().bottom
      }), `Studio actions visible at ${width} × ${height}`)
    }
    await page.setViewportSize({ width: 320, height: 680 })
    assert.equal(downloads().length, 0)
    const response = page.waitForResponse(res => res.url().endsWith('/nas') && res.request().postDataJSON().action === 'render')
    await click('Create previews')
    const res = await response
    assert.equal(res.headers()['cache-control'], 'no-store')
    const json = await res.json()
    assert.deepEqual(Object.keys(json).sort(), ['jpeg', 'meta'])
    assert.equal(Buffer.from(json.jpeg, 'base64').subarray(0, 3).toString('hex'), 'ffd8ff')
    assert.doesNotMatch(JSON.stringify(json), /fixture-secret|Test share|hidden-session|iVBORw0KGgo/)
    await tiles.getByText('Fixture image.png').waitFor()
    assert.equal(await tiles.count(), 2)
    assert.equal(await tiles.locator('img').count(), 1)
    assert.match(await tiles.last().innerText(), /could not render/)
    assert.ok(await page.locator('#gather-save').isDisabled())
    assert.ok(await page.locator('#gather-check').isDisabled())
    assert.deepEqual(downloads().map(p => JSON.parse(p.path)), [[valid.path], [invalid.path]])
    assert.ok(requests.every(([, body]) => !/Test share|Fixture image|action":"download/.test(body)))
    await tiles.first().click()
    await page.locator('#sample-frame img').waitFor()
    await click('Photo info')
    assert.match(await page.locator('#sample-info').innerText(), /Mac Studio · JPEG preview/)
    await click('Close viewer')
    await page.locator('#gather-sources button[title^="Remove"]').first().waitFor()
    await page.locator('#gather-sources button').filter({ hasText: 'Studio · Test share' }).click()
    await page.locator('#gather-home').click()
    assert.doesNotMatch(await page.content(), /Fixture image|Unreadable\.jpg|Test share/)
    await page.locator('#open-gather').click()
    await page.locator('#gather-start').waitFor()
    assert.equal(await tiles.count(), 0)
  })

const canonBrowser = { ...browserOptions, skip: browserOptions.skip || process.platform !== 'darwin', timeout: 60000 }

async function gatheredCanons(t, files, { withLocal = false, sources } = {}) {
  const share = { name: 'Camera roll', path: '/Camera roll', isdir: true }
  const row = ({ name, size, mtime = 12 }) => ({
    name, path: `${share.path}/${name}`, isdir: false, additional: { size, time: { mtime } },
  })
  const setup = await gatheredPage(t, ({ api, method, path }, ok, signal, headers) => {
    if (!api.startsWith('SYNO.FileStation')) return
    if (method === 'list_share') return ok({ shares: [share], offset: 0, total: 1 })
    if (method === 'list') return ok({ files: files.map(row), offset: 0, total: files.length })
    const [target] = JSON.parse(path)
    const file = files.find(file => row(file).path === target)
    if (method === 'getinfo') return ok({ files: [row(file)] })
    if (method === 'download') {
      if (file.error) return file.error
      if (file.ranges) {
        file.ranges.push(headers.Range)
        const end = Number(/^bytes=0-(\d+)$/.exec(headers.Range)?.[1]) + 1
        const prefix = file.data.subarray(0, end)
        return new Response(prefix, { status: 206, headers: {
          'content-type': 'application/octet-stream', 'content-disposition': 'attachment',
          'content-range': `bytes 0-${end - 1}/${file.size}`, 'content-length': String(prefix.length),
        } })
      }
      // DSM can ignore Range. Only the synthetic prefix is needed before cancellation.
      return new Response(file.data, { headers: {
        'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename=fixture-secret',
        'content-length': String(file.size),
      } })
    }
  }, sources)
  const { page, click, origin, requests, tiles } = setup
  page.setDefaultTimeout(25000)
  if (withLocal) {
    await setup.local()
    await click('Add source')
  }
  await click('NAS files · Mac Studio')
  const listing = page.waitForResponse(res => res.url() === origin + '/nas' && !!res.request().postDataJSON().id)
  await click(share.name)
  const { items } = await (await listing).json()
  const names = new Map(items.map(item => [item.id, item.name]))
  const reads = () => requests.filter(([url]) => url === origin + '/nas').map(([, body]) => JSON.parse(body))
    .filter(r => r.action !== 'list').map(r => [r.action, r.kind, names.get(r.id)])
  for (const { name } of files) {
    const label = page.locator('.gather-folders label').filter({ hasText: name })
    assert.match(await label.innerText(), /Camera JPEG/)
    await label.getByRole('checkbox').check()
  }
  assert.deepEqual(reads(), [])
  await click('Create previews')
  await tiles.getByText(files[0].name).waitFor()
  function checkReads(...inspections) {
    assert.deepEqual(reads(), [...files.map(f => ['camera', 'tile', f.name]),
      ...inspections.map(name => ['camera', 'preview', name])])
    assert.ok(requests.every(([, body]) => !/Camera roll|\.cr2/i.test(body)))
  }
  checkReads()
  return { ...setup, checkReads }
}

test('Photo review: File Station lists without downloading, then requests only the selected Canon previews',
  canonBrowser, async t => {
    const data = Buffer.alloc(80 * 1024)
    canonFixture().data.copy(data)
    const file = { name: 'Private-NAS.CR2', size: 60 * 1024 * 1024, data, ranges: [] }
    const { page, click, requests, origin } = await gatheredCanons(t, [file])
    file.ranges.length = 0
    await page.setViewportSize({ width: 320, height: 720 })
    await page.locator('#gather-review').click()
    await page.locator('#review-grid').getByText(file.name).waitFor()
    assert.match(await page.locator('#review-coverage').innerText(), /1 partial/)
    await click('Locations, lists & progress')
    await click('NAS folders')
    await click('Camera roll')
    await click('List images from this page')
    await page.locator('#review-notice').getByText(/Subfolders are separate/).waitFor()
    assert.doesNotMatch(await page.locator('#review-coverage').innerText(), /partial/)
    await page.locator('#review-all').check()
    await click('View 1 selected')
    await page.locator('#review-dialog').getByText(/choose Create preview/).waitFor()
    assert.equal(await page.locator('#review-body img').count(), 0)
    await page.keyboard.press('Escape')
    await click('Clear selection')
    assert.deepEqual(file.ranges, [])
    await click('Create preview')
    await page.locator('#review-detail').getByText('Embedded camera JPEG').waitFor()
    assert.deepEqual(file.ranges, ['bytes=0-81919'])
    await click(`Open ${file.name}`)
    await page.locator('#review-body small').getByText(/displayed/).waitFor()
    assert.deepEqual(file.ranges, ['bytes=0-81919', `bytes=0-${canonOffset + fixtureJpeg().length - 1}`])
    assert.ok(requests.every(([, body]) => !/Camera roll|\.cr2|"action":"download"/i.test(body)))
    await click('Close photo review dialog')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('#review-folders').click()
    await click('Camera roll')
    await click('List images from this page')
    await click('Preview 1 NAS image on this page')
    await click('Cancel')
    assert.equal(file.ranges.length, 2)
    await click('Preview 1 NAS image on this page')
    await click('Create page previews')
    await page.locator('#review-grid img').waitFor()
    assert.equal(file.ranges[2], 'bytes=0-81919')
    await click('Export progress')
    const progress = page.waitForEvent('download')
    await click('Download progress')
    assert.doesNotMatch(readFileSync(await (await progress).path(), 'utf8'), /Camera roll|Private-NAS|\.cr2|hidden-/i)
    await page.locator('#review-gather').click()
    await page.waitForURL(origin + '/#photos=gather')
    await page.locator('#gather-start').waitFor()
    assert.deepEqual((await page.content()).match(/.{0,50}(?:Private-NAS\.CR2|Camera roll).{0,50}/g), null)
  })

test('Gather Canon: a full selection uses twelve partial reads and opens only the chosen frame',
  canonBrowser, async t => {
    const data = Buffer.alloc(80 * 1024)
    canonFixture().data.copy(data)
    const files = Array.from({ length: 12 }, (_, i) => ({
      name: `Roll-${String(i).padStart(2, '0')}.CR2`, size: 60 * 1024 * 1024, data, ranges: [],
    }))
    const { page, tiles, click, checkReads } = await gatheredCanons(t, files)
    assert.equal(await tiles.locator('img').count(), files.length)
    for (const file of files) assert.deepEqual(file.ranges, ['bytes=0-81919'])
    await tiles.getByText(files.at(-1).name).click()
    await page.locator('#sample-frame img').waitFor()
    checkReads(files.at(-1).name)
    assert.deepEqual(files.at(-1).ranges, ['bytes=0-81919', `bytes=0-${canonOffset + fixtureJpeg().length - 1}`])
    await click('Close viewer')
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Roll-\d+\.CR2|Camera roll/)
  })

test('Gather Canon: Locations keeps local files separate from NAS previews, Inbox and Connections in one unlocked tab',
  canonBrowser, async t => {
    const { library } = sampleMac(t)
    const sources = {
      library, mailbox: () => exampleInbox,
      networkDevices: () => ({ checked: Date.now(), devices: [{ name: 'Fixture tablet', status: 'on' }] }),
      routeHealth: () => ({ readAt: Date.now(), checks: [
        { name: 'fixture.example/home', location: 'Local', lastCheck: Date.now(), state: 'up' },
      ] }),
    }
    const file = { name: 'Private-NAS.CR2', size: 60 * 1024 * 1024, data: canonFixture().data }
    const { page, origin, click, tiles, requests, checkReads } = await gatheredCanons(t, [file], { withLocal: true, sources })
    const tile = tiles.filter({ hasText: file.name })
    const url = await tile.locator('img').getAttribute('src')
    await tile.click()
    await page.locator('#sample-info').getByText('Embedded camera JPEG').waitFor()
    await click('Close viewer')
    await page.locator('#gather-locations').click()
    await page.waitForURL(origin + '/#explore/locations')
    await page.locator('.loc-file h2').getByText('private-local.png').waitFor()
    assert.ok(await page.evaluate(url => window.revoked.includes(url), url))
    assert.doesNotMatch(await page.content(), /Private-NAS\.CR2|Camera roll/)
    assert.doesNotMatch(await page.locator('#locations').textContent(), /Sailcloth|Fixture tablet|fixture\.example/)
    assert.deepEqual(requests.filter(([url]) => url === origin + '/library').map(([, body]) => {
      const { grant, ...query } = JSON.parse(body)
      return query
    }), [{ view: 'locations', countsOnly: true }])
    await page.goto(origin + '/#connections')
    await page.getByRole('link', { name: /Network Devices/ }).click()
    await page.locator('#network-inventory').getByText('Fixture tablet').waitFor()
    await page.goBack()
    await page.getByRole('link', { name: /Route Health/ }).click()
    await page.locator('#route-health').getByText('fixture.example/home').waitFor()
    await page.goBack()
    await page.getByRole('link', { name: /Packet Diagnostics/ }).click()
    await page.locator('#packet-diagnostics').getByLabel('Open packet summary').waitFor()
    await page.locator('#go-home').click()
    await page.locator('#inbox-list li').nth(7).waitFor()
    await click('Clear inbox view')
    await page.keyboard.press('Control+k')
    await page.locator('#jump').fill('Canon RAW')
    await page.locator('#jump').press('Enter')
    await page.waitForURL(origin + '/#photos=gather')
    await tiles.getByText('private-local.png').waitFor()
    assert.equal(await tiles.count(), 1)
    checkReads(file.name)
    assert.doesNotMatch(JSON.stringify(requests), /Sailcloth|Fixture tablet|fixture\.example/)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /Sailcloth|Fixture tablet|fixture\.example|private-local|Private-NAS/)
  })

test('Gather Canon: CR2s above and below 32 MiB load inspections only for the active and pinned photos',
  canonBrowser, async t => {
    const limit = 32 * 1024 * 1024
    const small = 'First.CR2', large = 'Second.cr2', missing = 'No tile.CR2'
    const { page, click, tiles, checkReads } = await gatheredCanons(t, [
      { name: small, size: limit - 1, data: canonFixture().data },
      { name: large, size: limit + 1, data: canonFixture({ orientation: 6 }).data },
      { name: missing, size: 2 * limit, data: canonFixture({ thumbnail: Buffer.alloc(0) }).data },
    ])
    assert.deepEqual(await tiles.locator('img').evaluateAll(images => Promise.all(images.map(async img => {
      await img.decode()
      return img.naturalWidth
    }))), [16, 8])
    assert.match(await tiles.filter({ hasText: missing }).innerText(), /No thumbnail/)
    const frame = page.locator('#sample-frame')
    async function displayed(...names) {
      await frame.getByAltText(names.at(-1)).waitFor()
      assert.deepEqual(await frame.locator('img').evaluateAll(images => images.map(img => [img.alt, img.naturalWidth])),
        names.map(name => [name, name === large ? 8 : 16]))
    }
    await tiles.getByText(small).click()
    await displayed(small)
    await page.locator('#sample-info').getByText('Embedded camera JPEG').waitFor()
    checkReads(small)
    await click('Compare')
    await displayed(small, large)
    checkReads(small, large)
    await click('Next item')
    await displayed(small, missing)
    checkReads(small, large, missing)
    await click('Compare')
    await displayed(missing)
    checkReads(small, large, missing)

    // Revisit the unpinned photo. Closing the viewer must release both inspections.
    await click('Compare')
    await displayed(missing, small)
    checkReads(small, large, missing, small)
    const pair = await frame.locator('img').evaluateAll(images => images.map(img => img.src))
    await click('Close viewer')
    assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), pair))
    await tiles.getByText(missing).click()
    await displayed(missing)
    checkReads(small, large, missing, small, missing)

    // Leave Gather with the viewer still open.
    const urls = await page.locator('#gather-grid img, #sample-frame img').evaluateAll(images => images.map(img => img.src))
    await page.goBack()
    await page.locator('#open-gather').waitFor()
    assert.ok(await page.evaluate(urls => urls.every(url => window.revoked.includes(url)), urls))
    assert.ok(await page.locator('#sample-viewer').isHidden())
    assert.doesNotMatch(await page.content(), /Camera roll|First\.CR2|Second\.cr2|No tile\.CR2/)
    await page.locator('#open-gather').click()
    await page.locator('#gather-start').waitFor()
    assert.equal(await tiles.count(), 0)
  })

for (const [cause, error] of [['modified', 'stale'], ['deleted', 'stale'], ['denied', 'permission'], ['expired', 'expired']]) {
  test(`Gather Canon: ${cause} inspections clear NAS previews and keep the local selection`, canonBrowser, async t => {
    const file = { name: 'Transient.CR2', size: 40 * 1024 * 1024, data: canonFixture().data }
    const { page, tiles, checkReads, origin } = await gatheredCanons(t, [file], { withLocal: true })
    const tile = tiles.filter({ hasText: file.name })
    const url = await tile.locator('img').getAttribute('src')
    if (cause === 'modified') file.mtime = 13
    else if (cause === 'denied') file.error = new Response(null, { status: 403 })
    else file.error = Response.json({ success: false, error: { code: cause === 'deleted' ? 408 : 106 } })
    const inspection = page.waitForResponse(res => res.url() === origin + '/nas' && res.request().postDataJSON().kind === 'preview')
    await tile.click()
    assert.deepEqual(await (await inspection).json(), { error })
    await page.locator('#gather-message').getByText(/access changed/).waitFor()
    checkReads(file.name)
    assert.ok(await page.evaluate(url => window.revoked.includes(url), url))
    assert.ok(await page.locator('#sample-viewer').isHidden())
    assert.doesNotMatch(await page.content(), /Camera roll|Transient\.CR2/)
    assert.equal(await tiles.count(), 1)
    await tiles.getByText('private-local.png').waitFor()
  })
}

test('Gather cancels incomplete NAS pages, rejects stale settings and never dereferences imported fields',
  browserOptions, async t => {
    const started = Promise.withResolvers(), canceled = Promise.withResolvers()
    let hold = true
    const { page, click, calls, local, tiles, origin, grant } = await gatheredPage(t, (params, ok, signal) => {
      if (params.method !== 'list' || params.limit === '3') return
      const result = ok({ list: [{ id: 1, filename: 'Late still.jpg' }] })
      if (!hold) return result
      started.resolve()
      return new Promise(resolve => signal.addEventListener('abort', () => {
        resolve(result)
        canceled.resolve()
      }, { once: true }))
    })
    await local()
    await click('Add source')
    await click('Personal')
    await started.promise
    await page.locator('#gather-body button').click()
    await canceled.promise
    assert.equal(await tiles.count(), 1)
    hold = false
    await click('Add source')
    await click('Personal')
    await tiles.getByText('Late still.jpg').waitFor()
    assert.equal((await post(origin, '/preferences', { grant, action: 'nas', nas: 'https://different.local/', revision: 1 })).status, 200)
    await click('Add source')
    await click('Shared')
    await page.locator('#gather-message').getByText(/access changed/).waitFor()
    assert.equal(await tiles.count(), 1)
    const before = calls.length
    await click('Save inventory')
    const downloaded = page.waitForEvent('download')
    await click('Download list')
    const text = readFileSync(await (await downloaded).path(), 'utf8')
    const rows = text.trim().split('\n').map(JSON.parse)
    Object.assign(rows.at(-1), { read: 'file:///fixture-secret', url: 'https://fixture-secret.invalid/', blob: 'file:///fixture-secret', dsmId: 7 })
    await click('Clear all')
    await click('Clear view')
    await page.setInputFiles('#gather-ledger', { name: 'fixture.jsonl', mimeType: 'text/plain',
      buffer: Buffer.from(rows.map(row => JSON.stringify(row)).join('\n')) })
    await tiles.click()
    assert.match(await page.locator('#sample-frame').innerText(), /No media attached/)
    assert.doesNotMatch(await page.content(), /fixture-secret/)
    assert.equal(calls.length, before)
    await click('Close viewer')
    await click('Lock')
    await page.locator('#gate').waitFor()
    assert.equal((await post(origin, '/nas', { grant, action: 'render' })).status, 403)
  })

test('File Station uses explicit selections, handles folder filters and discards file bytes on leave',
  browserOptions, async t => {
    const nas = 'https://files.local/'
    const calls = []
    const file = Buffer.from('<img src=x> A private text preview')
    const share = { isdir: true, name: 'Private test share', path: '/Private test share' }
    const item = { isdir: false, name: 'Sample.txt', path: `${share.path}/Sample.txt`,
      additional: { size: file.length, time: { mtime: 1800000000 } } }
    const dsm = async (_, { body }) => {
      const { api, method, pattern } = Object.fromEntries(body)
      const ok = data => Response.json({ success: true, data })
      if (method === 'login') return ok({ sid: 'session-private' })
      if (method === 'logout') return ok({})
      if (!api.startsWith('SYNO.FileStation')) return ok({ list: [], count: 0 })
      calls.push(method)
      if (method === 'list_share') return ok({ shares: [share], offset: 0, total: 1 })
      if (method === 'list' && pattern === '"nothing"') return ok({ files: [], total: 0, offset: 0 })
      if (method === 'list' || method === 'getinfo') return ok({ files: [item], total: 1, offset: 0 })
      if (method === 'download') return new Response(file, { headers: {
        'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename=private-name',
      } })
    }
    const { page, launcher, click, grant, origin } = await enrolledPage(t, { dsm })
    writeFileSync(join(dirname(launcher), '.env'), `SYNOLOGY_DSM_URL=${nas}\nSYNOLOGY_DSM_ACCOUNT=x\nSYNOLOGY_DSM_PASSWORD=y\n`, { mode: 0o600 })
    assert.equal((await post(origin, '/preferences', { grant, action: 'nas', nas, revision: 0 })).status, 200)
    await click('Lock')
    await click('Unlock with passkey')
    await page.locator('#home-libraries').waitFor()
    assert.deepEqual(calls, [])
    await page.locator('#browse-nas').click()
    const folder = page.locator('#nas-rows').getByText(share.name, { exact: true })
    await folder.click()
    await page.locator('#nas-rows').getByText('Sample.txt').waitFor()
    await page.getByLabel('Filter this folder').fill('nothing')
    await page.locator('#nas-search button').first().click()
    await page.getByText('No matches in this folder.').waitFor()
    await page.locator('#nas-search button[type=reset]').click()
    await page.locator('#nas-rows').getByText('Sample.txt').waitFor()
    assert.deepEqual(calls, ['list_share', 'list', 'list', 'list'])
    for (const width of [1200, 320]) {
      await page.setViewportSize({ width, height: 680 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await page.locator('#nas-rows').getByText(item.name, { exact: true }).click()
    await page.locator('#nas-content pre').waitFor()
    assert.equal(await page.locator('#nas-content pre').textContent(), file.toString())
    assert.equal(await page.locator('#nas-content img').count(), 0)
    assert.equal(await page.locator('#nas-content a').getAttribute('download'), 'Sample.txt')
    assert.deepEqual(calls.slice(-2), ['getinfo', 'download'])
    assert.equal(page.url(), origin + '/#nas')
    assert.doesNotMatch(await page.content(), /session-private|private-name|\/Private test share\//)
    await page.keyboard.press('Escape')
    await click('Shared folders')
    await folder.waitFor()
    const beforeGather = calls.length
    await page.locator('#dsm-hint').getByRole('link', { name: 'Gather photos' }).click()
    await page.locator('#gather-studio').waitFor()
    assert.equal(page.url(), origin + '/#photos=gather')
    assert.match(await page.locator('#gather-spaces').innerText(), /Canon CR2 files over 32 MiB/)
    assert.equal(calls.length, beforeGather)
    await page.locator('#go-home').click()
    await page.locator('#home-libraries').waitFor()
    assert.doesNotMatch(await page.content(), /Private test share|Sample\.txt|private text preview/)
    await click('Lock')
    assert.doesNotMatch(await page.content(), /files\.local/)
  })

const spaceOwner = 'did:plc:abcdefghijklmnopqrstuvwx'
const spaceMember = 'did:plc:bcdefghijklmnopqrstuvwxy'
const sampleSpace = `at:space/${spaceMember}/test.example.room/weekend`

function spacesFixture(reply) {
  const calls = []
  const child = new EventEmitter()
  child.connected = true
  child.kill = () => { child.connected = false }
  child.send = ({ id, input }) => {
    if (!input) return
    calls.push(input)
    const result = input.action === 'begin' ? { url: 'https://provider.example.test/authorize' } : reply(input)
    if (result) queueMicrotask(() => child.emit('message', { id, result }))
  }
  return { calls, spaces: spacesSource(() => child), child }
}

test('Spaces cancels unfinished authorization on lock, drops the tab grant before IPC and refuses writes', async () => {
  const tab = { controller: new AbortController() }
  const { signal } = tab.controller
  const { spaces, child, calls } = spacesFixture(() => null)
  const begin = { action: 'begin', handle: 'owner.example.test', grant: 'private-tab-grant' }
  assert.equal((await spaces({ action: 'status' }, tab, signal)).pending, false)
  const pending = await spaces(begin, tab, signal)
  assert.ok(pending.pending)
  assert.equal((await spaces(begin, tab, signal)).error, 'busy')
  for (const action of ['putRecord', 'create', 'update', 'delete', 'uploadBlob', 'manage', 'getBlob']) {
    const result = await spaces({ action, connection: pending.connection }, tab, signal)
    assert.equal(result.error, 'invalid')
  }
  assert.deepEqual(calls, [{ action: 'begin', handle: begin.handle }])
  tab.controller.abort()
  assert.equal(child.connected, false)
  child.emit('message', { authorized: spaceOwner })
  assert.equal((await spaces({ action: 'status' }, tab, signal)).did, '')
})

test('Spaces browses other writers, handles unlisted invitations, searches records and clears private details on leave',
  browserOptions, async t => {
    const { calls, child, spaces } = spacesFixture(input => {
      switch (input.action) {
        case 'list': return { spaces: [sampleSpace] }
        case 'writers': return { writers: [spaceOwner, spaceMember] }
        case 'records': return {
          records: [{ collection: 'test.example.note', rkey: input.cursor ? 'second' : 'first',
            cid: 'example', text: input.cursor ? 'island visit' : 'dinner' }],
          cursor: input.cursor ? undefined : 'more',
        }
        case 'record': return {
          record: { text: 'Trip note <img src=x>' },
          attachments: [{ cid: 'image', mime: 'image/png' }, { cid: 'text', mime: 'text/plain' }],
        }
        case 'attachment': return { content: input.blob === 'image' ? samplePNG : Buffer.from('Private attachment') }
        case 'disconnect': return {}
      }
    })
    const { page, click, origin } = await enrolledPage(t, { spaces })
    await click('Lock')
    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await page.locator('#plan-nav').waitFor()
    const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
    await page.goto(origin + '/#account')
    await page.reload()
    const session = await (await signed).json()
    assert.ok(session.remembered && session.spaces)
    const outgoing = []
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin) return route.continue()
      outgoing.push(url.origin)
      return route.abort()
    })
    await page.setViewportSize({ width: 320, height: 700 })
    await page.getByLabel('Handle or DID').fill('owner.example.test')
    assert.deepEqual(calls, [])
    await click('Connect Spaces')
    await page.locator('#spaces-authorize').waitFor()
    assert.equal(await page.locator('#spaces-authorize').getAttribute('href'), 'https://provider.example.test/authorize')
    child.emit('message', { authorized: spaceOwner })
    await click('Check connection')
    await page.getByText('test.example.room · weekend').click()
    await page.getByText('first', { exact: true }).waitFor()
    await page.getByLabel('Record author').selectOption(spaceMember)
    await click('More records')
    await page.getByText('second', { exact: true }).waitFor()
    await page.getByLabel('Search loaded records').fill('island')
    assert.equal(await page.locator('#space-records > div').count(), 1)
    await page.getByText('second', { exact: true }).click()
    await page.getByText(/Trip note <img/).waitFor()
    assert.equal(await page.locator('#space-records img').count(), 0)
    await click('Preview image/png')
    await page.waitForFunction(() => document.querySelector('#space-records img')?.naturalWidth === 1)
    await click('Preview text/plain')
    await page.getByText('Private attachment').waitFor()
    assert.ok(calls.some(r => r.action === 'attachment' && r.repo === spaceMember && r.rkey === 'second'))
    assert.doesNotMatch(JSON.stringify(calls), /"grant"/)
    assert.equal(page.url(), origin + '/#account')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await click('All Spaces')
    await click('Reading Room · Membership')
    await page.locator('#space-name').getByText(/org\.atgrp\.members\/self/).waitFor()
    assert.ok(calls.some(r => r.action === 'writers' && r.space.endsWith('/org.atgrp.members/self')))
    await click('All Spaces')
    const invitation = sampleSpace.replace('/weekend', '/invitation')
    await page.getByLabel(/Open by Space URI/).fill(invitation)
    await click('Open Space')
    await page.locator('#space-name').getByText(invitation).waitFor()
    assert.ok(calls.some(r => r.action === 'writers' && r.space === invitation))
    await page.locator('#go-home').click()
    await page.locator('#collection').waitFor()
    assert.doesNotMatch(await page.content(), /Trip note|Private attachment|test\.example\.room|provider\.example\.test|Reading Room · Membership/)
    await page.locator('#plan-nav a[href="#account"]').click()
    await page.locator('#spaces-directory button').waitFor()
    page.once('dialog', d => d.accept())
    await click('Disconnect')
    await page.locator('#spaces-login').waitFor()
    assert.equal(child.connected, false)
    assert.deepEqual(outgoing, [])
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    await locked
    assert.equal((await post(origin, '/spaces', { action: 'list', grant: session.grant })).status, 403)
  })

test('Cloudflare opens on request in a separate tab without forwarding workspace details', browserOptions, async t => {
  const { page, origin, grant } = await enrolledPage(t)
  const outbound = []
  await page.context().route('**/*', route => {
    const request = route.request()
    if (new URL(request.url()).origin === origin) return route.continue()
    outbound.push([request.url(), request.headers().referer, request.postData()])
    return route.fulfill({ contentType: 'text/html', body: '<title>Simulated dashboard</title>' })
  })
  const opened = page.context().waitForEvent('page')
  await page.getByRole('link', { name: 'Cloudflare Dashboard' }).click()
  const dashboard = await opened
  await dashboard.waitForLoadState()
  assert.deepEqual(outbound, [['https://dash.cloudflare.com/', undefined, null]])
  assert.ok(await dashboard.evaluate(() => !window.opener && !document.referrer))
  assert.equal(page.url(), origin + '/')
  assert.equal((await post(origin, '/check', { grant })).status, 204)
})

const account = 'a'.repeat(32)
const cloudToken = 'cfat_' + 'disposable-'.repeat(4)
const connectCloud = { action: 'connect', account, token: cloudToken }
function cloudFixture() {
  const state = {
    now: Date.now(), calls: [], saved: null, deny: new Set(), offline: false, limited: false,
    zoneAccount: account, tunnelStatus: 'healthy',
  }
  state.cloudflare = cloudflareSource({
    keychain: {
      read: async () => state.saved,
      save: async value => { state.saved = value },
      remove: async () => { state.saved = null },
    },
    now: () => state.now,
    transport: async (url, options) => {
      const { pathname, searchParams } = new URL(url)
      state.calls.push({ url, options })
      const path = pathname.replace(`/client/v4/accounts/${account}`, '').replace('/client/v4', '')
      if (state.offline) throw new Error('private Cloudflare error')
      if (state.limited) return new Response('private response', { status: 429, headers: { 'retry-after': '90' } })
      if (state.deny.has(path)) return new Response('private response', { status: 403 })
      const page = Number(searchParams.get('page') ?? 1)
      const data = {
        '/zones': { account: { id: state.zoneAccount }, name: `zone${page}.example`, status: page === 1 ? 'active' : 'pending' },
        '/workers/workers': { name: 'demo-worker', updated_on: '2026-12-22T12:00:00Z', settings: { env: 'private binding' } },
        '/workers/domains': { hostname: 'worker.example', service: 'demo-worker' },
        '/pages/projects': { name: 'storybook', subdomain: 'storybook.pages.dev',
          latest_deployment: { latest_stage: { status: 'failure' }, trigger: 'private commit' } },
        '/cfd_tunnel': { name: 'demo-tunnel', status: state.tunnelStatus, connections: ['private address'] },
      }
      return Response.json({ success: true, result: [{ ...data[path], id: 'private identifier' }],
        result_info: { page, total_pages: path === '/zones' ? 2 : 1 } })
    },
  })
  return state
}

test('Cloudflare scopes reads, discards extra fields, paginates and handles missing permissions and cooldowns', async () => {
  const state = cloudFixture()
  const load = (input = { action: 'list' }) => state.cloudflare(input, new AbortController().signal)
  assert.deepEqual(await load(), { connected: false })
  for (const bad of [{ action: 'delete' }, { ...connectCloud, account: '../' },
    { ...connectCloud, token: cloudToken + '\nother' }, { ...connectCloud, token: 'cfk_' + 't'.repeat(44) },
    { ...connectCloud, token: 'cfoat_' + 'x'.repeat(34) }, { ...connectCloud, token: 'e'.repeat(40) }]) {
    assert.deepEqual(await load(bad), { error: 'invalid' })
  }
  assert.equal(state.calls.length, 0)
  const result = await load({ ...connectCloud, url: 'https://example.invalid', method: 'DELETE' })
  assert.equal(state.saved, `${account}:${cloudToken}`)
  assert.equal(result.groups.domains.items.length, 2)
  assert.equal(result.groups.pages.items[0].state, 'failure')
  assert.equal(result.groups.hosts.items[0].detail, 'demo-worker')
  assert.doesNotMatch(JSON.stringify(result), /private|disposable|aaaaaaaa/)
  assert.equal(state.calls.length, 6)
  for (const { url, options } of state.calls) {
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, `Bearer ${cloudToken}`)
    assert.equal(options.body, undefined)
    const { origin, pathname, searchParams } = new URL(url)
    assert.equal(origin, 'https://api.cloudflare.com')
    if (pathname === '/client/v4/zones') assert.equal(searchParams.get('account.id'), account)
    else assert.ok(['workers/workers', 'workers/domains', 'pages/projects', 'cfd_tunnel']
      .some(path => pathname === `/client/v4/accounts/${account}/${path}`))
    if (pathname.endsWith('/cfd_tunnel')) assert.equal(searchParams.get('is_deleted'), 'false')
    if (pathname.endsWith('/pages/projects')) assert.equal(searchParams.get('per_page'), '10')
  }
  assert.deepEqual(await load(), result)
  assert.equal(state.calls.length, 6)
  state.now += 30_000
  state.deny.add('/pages/projects')
  state.zoneAccount = 'b'.repeat(32)
  const [first, second] = await Promise.all([load(), load()])
  assert.deepEqual(first, second)
  assert.equal(state.calls.length, 11)
  assert.deepEqual(first.groups.pages, { error: 'permission' })
  assert.equal(first.groups.domains.error, 'unavailable')
  assert.equal(first.groups.domains.checked, result.groups.domains.checked)
  assert.equal(first.groups.workers.items[0].name, 'demo-worker')
  state.offline = true
  assert.deepEqual(await load({ ...connectCloud, token: cloudToken + '2' }), { error: 'unavailable' })
  assert.equal(state.saved, `${account}:${cloudToken}`)
  state.offline = false
  state.limited = true
  state.now += 30_000
  assert.equal((await load()).groups.tunnels.error, 'limited')
  state.limited = false
  const n = state.calls.length
  state.now += 60_000
  await load({ action: 'refresh' })
  assert.equal(state.calls.length, n)
  state.now += 30_000
  assert.equal((await load()).groups.tunnels.error, undefined)
  assert.deepEqual(await load({ action: 'disconnect' }), { connected: false })
  assert.equal(state.saved, null)
  assert.deepEqual(await load(), { connected: false })
})

test('Cloudflare only saves verified account access and clears permission failures without leaking provider errors', async () => {
  const state = cloudFixture()
  const load = input => state.cloudflare(input, new AbortController().signal)
  state.deny = new Set(['/workers/workers', '/workers/domains', '/pages/projects', '/cfd_tunnel', '/zones'])
  assert.deepEqual(await load(connectCloud), { error: 'permission' })
  assert.equal(state.saved, null)
  state.deny.delete('/zones')
  const result = await load(connectCloud)
  assert.equal(result.groups.domains.items.length, 2)
  assert.deepEqual(result.groups.tunnels, { error: 'permission' })
  state.now += 30_000
  state.deny.add('/zones')
  const denied = await load({ action: 'list' })
  assert.deepEqual(denied.groups.domains, { error: 'permission' })
  assert.doesNotMatch(JSON.stringify(denied), /private|zone1|disposable/)
  const controller = new AbortController()
  const original = state.saved
  state.deny.clear()
  const pending = state.cloudflare({ ...connectCloud, token: 'cfut_' + 'x'.repeat(44) }, controller.signal)
  controller.abort()
  assert.deepEqual(await pending, { error: 'unavailable' })
  assert.equal(state.saved, original)
  const broken = cloudflareSource({ keychain: { read: async () => { throw new Error('private') } } })
  assert.deepEqual(await broken({ action: 'list' }, new AbortController().signal), { error: 'keychain' })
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

test('Cloudflare refreshes on Home, confirms disconnection after resume and stays out of Chat', browserOptions, async t => {
  const state = cloudFixture()
  const studio = studioFixture()
  studio.saved = fakeKey
  const { library } = sampleMac(t)
  const { page, click, origin, grant } = await enrolledPage(t, { library, cloudflare: state.cloudflare, chat: studio.chat })
  await page.setViewportSize({ width: 320, height: 710 })
  await page.clock.install()
  await click('Connect Cloudflare')
  assert.equal(state.calls.length, 0)
  await page.locator('#cloud-account').fill(account)
  await page.locator('#cloud-token').fill(cloudToken)
  const connected = page.waitForResponse(res => res.url() === origin + '/cloudflare')
  await click('Connect and save')
  assert.doesNotMatch(await (await connected).text(), /private|disposable|aaaaaaaa/)
  await page.getByText('zone1.example').waitFor()
  assert.equal(await page.locator('#cloud-token').inputValue(), '')
  assert.equal(state.calls.length, 6)
  assert.match(await page.locator('#cloud-alerts').textContent(), /1 Pages project: latest deployment failed/)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('[data-cloud=hosts]').click()
  await page.getByText('worker.example').waitFor()
  await page.getByText('demo-worker').waitFor()
  await page.locator('[data-cloud=tunnels]').click()
  await page.getByText('healthy', { exact: true }).waitFor()
  state.now += 30_000
  state.tunnelStatus = 'degraded'
  await page.clock.fastForward(30_500)
  await page.getByText('degraded', { exact: true }).waitFor()
  assert.equal(state.calls.length, 12)
  assert.match(await page.locator('#cloud-alerts').textContent(), /1 tunnel: degraded/)
  await visibility(page, true)
  state.now += 32_000
  state.tunnelStatus = 'down'
  await page.clock.fastForward(32_000)
  assert.equal(state.calls.length, 12)
  await visibility(page, false)
  await page.getByText('down', { exact: true }).waitFor()
  assert.equal(state.calls.length, 18)
  state.offline = true
  state.now += 10_000
  await page.locator('#cloud-refresh').click()
  await page.getByText(/Last successful check/).waitFor()
  await page.getByText('down', { exact: true }).waitFor()
  assert.equal(await page.locator('#cloud-alerts').textContent(), '')
  state.offline = false
  await page.locator('#cloud-filter').fill('missing')
  await page.locator('#cloud-rows').getByText('No matches here.').waitFor()
  await page.locator('#go-home').click()
  assert.equal(await page.locator('#cloud-filter').inputValue(), '')
  await page.getByText('zone1.example').waitFor()
  const before = state.calls.length
  await page.locator('[data-view=projects]').click()
  await page.locator('#cloud-panel').waitFor({ state: 'hidden' })
  state.now += 32_000
  await page.clock.fastForward(32_000)
  assert.equal(state.calls.length, before)
  await page.locator('#open-chat').click()
  await page.locator('#prompt').fill('Hello')
  await click('Send')
  await page.getByText('A local answer.').waitFor()
  assert.doesNotMatch(studio.requests.at(-1).body, /zone1|example|demo-tunnel|demo-worker|disposable|aaaa/i)
  state.now += 32_000
  await page.clock.fastForward(32_000)
  assert.equal(state.calls.length, before)
  await click('Lock')
  assert.equal((await post(origin, '/cloudflare', { grant, action: 'list' })).status, 403)
  assert.doesNotMatch(await page.content(), /zone1|demo-tunnel|demo-worker|disposable/)
  await page.locator('#remember').check()
  await click('Unlock with passkey')
  await page.getByText('zone1.example').waitFor()
  const resumed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
  await page.reload()
  const session = await (await resumed).json()
  assert.ok(session.remembered)
  assert.doesNotMatch(JSON.stringify(session), /zone1\.example|demo-tunnel|demo-worker|disposable-/)
  await page.getByText('zone1.example').waitFor()
  assert.equal(await page.locator('#cloud-action').textContent(), 'Manage')
  for (const action of ['list', 'refresh']) {
    const result = await post(origin, '/cloudflare', { grant: session.grant, action })
    assert.equal(result.status, 200)
    assert.doesNotMatch(await result.text(), /private|disposable|aaaaaaaa/)
  }
  assert.deepEqual(await (await post(origin, '/cloudflare', { grant: session.grant, action: 'other' })).json(), { error: 'invalid' })
  const calls = state.calls.length
  state.now += 32_000
  const automatic = page.waitForResponse(res => res.url() === origin + '/cloudflare')
  await page.clock.fastForward(32_000)
  assert.equal((await automatic).status(), 200)
  assert.equal(state.calls.length, calls + 6)
  await click('Manage')
  page.once('dialog', dialog => dialog.dismiss())
  await click('Disconnect')
  assert.ok(state.saved)
  page.once('dialog', dialog => dialog.accept())
  await click('Disconnect')
  await page.getByRole('button', { name: 'Connect Cloudflare' }).waitFor()
  assert.equal(state.saved, null)
  assert.doesNotMatch(await page.content(), /zone1\.example|demo-tunnel|demo-worker/)
  await page.locator('[data-view=files]').click()
  await page.locator('#file-items button').first().waitFor()
})

test('Chat sends just reviewed pages and the selected file text, and resets the conversation on access changes',
  browserOptions, async t => {
    const { library, note } = sampleMac(t)
    const studio = studioFixture()
    studio.saved = fakeKey
    const { page, click, origin, grant } = await enrolledPage(t, { library, chat: studio.chat })
    const calls = () => studio.requests.filter(x => x.url.endsWith('/chat/completions'))
    await page.setViewportSize({ width: 320, height: 720 })
    await page.locator('#open-chat').click()
    await page.locator('#prompt').waitFor()
    assert.match(await page.locator('#shared-sources').textContent(), /Conversation only/)
    await click('Choose sources')
    assert.equal(await page.locator('#sources :checked').count(), 0)
    await page.getByRole('link', { name: 'Browse files' }).click()
    await page.getByRole('searchbox').fill('Field notes')
    await page.locator('#file-items button').click()
    await page.locator('.local-preview pre').evaluate(pre => {
      const range = document.createRange()
      range.setStart(pre.firstChild, 2)
      range.setEnd(pre.firstChild, 14)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
    })
    await page.getByText('12 characters selected.').waitFor()
    await click('Review in Chat')
    await page.getByRole('checkbox', { name: 'Bijou', exact: true }).check()
    const review = await page.locator('#source-review').textContent()
    assert.match(review, /Field notes.md\nline of text/)
    assert.match(review, /Bijou.*Movie journal/)
    assert.doesNotMatch(review, /Musky Theory|Milestones|BHO|example.invalid|Documents\/|\.png|barrys-bijou/)
    assert.equal(calls().length, 0)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await click('Use sources')
    await page.locator('#prompt').fill('Describe these sources')
    const sent = page.waitForRequest(req => req.url() === origin + '/chat')
    await click('Send')
    await page.getByText('A local answer.').waitFor()
    const payload = (await sent).postDataJSON()
    assert.deepEqual(payload.sources.projects, ['bijou'])
    assert.doesNotMatch(JSON.stringify(payload), /Field notes|line of text|movie journal|Documents\/|example.invalid/)
    const completion = JSON.parse(calls()[0].body)
    assert.equal(completion.enable_tools, false)
    assert.equal(completion.mcp_enabled, false)
    assert.equal(completion.messages[0].role, 'system')
    assert.match(completion.messages.at(-1).content, /Movie journal/)
    assert.match(completion.messages.at(-1).content, /"file":"Field notes.md","excerpt":"line of text"/)
    assert.doesNotMatch(calls()[0].body, /Musky Theory|Milestones|BHO|example.invalid|Documents\/|\.png|barrys-bijou/)
    await click('Choose sources')
    await page.getByRole('checkbox', { name: 'Field notes.md' }).uncheck()
    await click('Start new chat')
    assert.equal(await page.locator('#messages > div').count(), 0)
    await page.locator('#prompt').fill('New topic')
    await click('Send')
    await page.getByText('A local answer.').waitFor()
    assert.match(calls()[1].body, /Movie journal/)
    assert.doesNotMatch(calls()[1].body, /Describe these sources|local answer|Field notes|line of text/)
    await click('New chat')
    await page.locator('#prompt').fill('Plain conversation')
    await click('Send')
    await page.getByText('A local answer.').waitFor()
    assert.deepEqual(JSON.parse(calls()[2].body).messages, [{ role: 'user', content: 'Plain conversation' }])
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    await page.locator('#go-home').click()
    await page.getByRole('link', { name: /Subkey/ }).click()
    await click('Discuss in Chat')
    assert.match(await page.locator('#source-review').textContent(), /Subkey/)
    await page.keyboard.press('Escape')
    assert.equal(calls().length, 3)
    const file = payload.sources.files[0]
    writeFileSync(note, 'A changed private document.')
    for (const sources of [
      { projects: ['../../other'], files: [] },
      { projects: ['subkey'], files: [{ ...file, token: 'unknown' }] },
      { projects: [], files: [{ ...file, end: 10_000 }] },
      { projects: [], files: [{ ...file, start: -1 }] },
      payload.sources,
    ]) {
      const result = await post(origin, '/chat', { grant, messages: payload.messages, sources })
      assert.deepEqual(await result.json(), { error: 'sources' })
    }
    assert.equal(calls().length, 3)
    await click('Lock')
    assert.equal((await post(origin, '/chat', payload)).status, 403)
  })

test('each signed-in tab needs its own successful text preview to share a file excerpt', browserOptions, async t => {
  const { library } = sampleMac(t)
  const studio = studioFixture()
  studio.saved = fakeKey
  const { page, click, origin } = await enrolledPage(t, { library, chat: studio.chat })
  await click('Lock')
  await page.locator('#remember').check()
  const signed = page.waitForResponse(res => res.url() === origin + '/auth/finish')
  await click('Unlock with passkey')
  const { grant } = await (await signed).json()
  const { items } = await (await post(origin, '/library', { grant, view: 'files', query: 'Field notes' })).json()
  const { id } = items[0]
  const send = async (grant, token) => post(origin, '/chat', {
    grant, messages: [{ role: 'user', content: 'Test' }],
    sources: { projects: [], files: [{ token, start: 0, end: 3 }] },
  })
  assert.deepEqual(await (await send(grant, id)).json(), { error: 'sources' })
  const response = await post(origin, '/library/preview', { grant, id })
  const token = response.headers.get('X-Text-Preview')
  assert.ok(token)
  await response.text()
  const other = await page.context().newPage()
  const resumed = other.waitForResponse(res => res.url() === origin + '/auth/finish')
  await other.goto(origin + '/#files')
  const second = (await (await resumed).json()).grant
  assert.deepEqual(await (await send(second, token)).json(), { error: 'sources' })
  const secondPreview = await post(origin, '/library/preview', { grant: second, id })
  const secondToken = secondPreview.headers.get('X-Text-Preview')
  assert.ok(secondToken && secondToken !== token)
  await secondPreview.text()
  assert.equal(studio.requests.length, 0)
  assert.deepEqual(await (await send(grant, secondToken)).json(), { error: 'sources' })
  assert.match(await (await send(second, secondToken)).text(), /A local answer/)
  assert.match(await (await send(grant, token)).text(), /A local answer/)
  const preview = library.preview
  library.preview = async input => ({ ...await preview(input), content: Buffer.from('Unreviewed replacement text') })
  assert.deepEqual(await (await send(grant, token)).json(), { error: 'sources' })
  library.preview = preview
  await library.list({ view: 'files', refresh: true })
  assert.deepEqual(await (await send(grant, token)).json(), { error: 'sources' })
})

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
  await page.getByRole('link', { name: 'Milestones', exact: true }).waitFor()
  await page.getByRole('searchbox').fill('family-nest')
  assert.equal(await page.locator('#cards a.tile').count(), 1)
  await page.locator('#cards a.tile').click()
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
  await page.getByRole('link', { name: 'Milestones', exact: true }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'Unlock with passkey' }).waitFor()
  assert.equal(await page.locator('#workspace').count(), 0)
  await click('Unlock with passkey')
  await page.getByRole('link', { name: 'Milestones', exact: true }).waitFor()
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
  assert.equal(await page.locator('#asset-list button').count(), 5)
  assert.equal(await page.locator('#links button').filter({ hasText: 'Movie journal guide' }).count(), 1)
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
  await page.getByRole('button', { name: /^Media assets/ }).click()
  await page.getByRole('searchbox').fill('First meeting guide')
  await page.getByText('No media assets match your search.').waitFor()
  assert.equal(await page.locator('#cards button').count(), 0)
  await page.getByRole('button', { name: /^Files/ }).click()
  await page.locator('#results button').filter({ hasText: 'First meeting guide' }).click()
  await page.locator('#detail pre').waitFor()
  assert.doesNotMatch(await page.locator('#detail pre').textContent(), /Barry’s Lounge/)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Media assets/ }).click()
  await page.getByRole('searchbox').fill('disco.webp')
  assert.equal(await page.locator('#cards button').count(), 1)
  await page.locator('#cards button').click()
  await page.waitForFunction(() => document.querySelector('#detail img')?.naturalWidth === 1920)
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
function forward(server, host, path, payload, origin, workspaceGrant) {
  return new Promise((resolve, reject) => {
    const headers = { host }
    if (origin) Object.assign(headers, { origin, 'content-type': 'application/json' })
    if (workspaceGrant) headers['x-workspace-grant'] = workspaceGrant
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
    const result = await forward(server, url.host, url.pathname, req.postDataBuffer(), req.headers().origin, req.headers()['x-workspace-grant'])
    await route.fulfill(result)
  })
}

// route.fulfill buffers until EOF. For streaming tests use a real loopback
// proxy with a disposable certificate, pinned only in the test browser.
async function streamProxy(t, server, directory, headers) {
  const key = join(directory, 'test.key'), cert = join(directory, 'test.crt')
  execFileSync('/usr/bin/openssl', ['req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1',
    '-subj', `/CN=${tailnet}`, '-keyout', key, '-out', cert], { stdio: 'ignore' })
  const pem = readFileSync(cert)
  const spki = new X509Certificate(pem).publicKey.export({ type: 'spki', format: 'der' })
  const proxy = createSecureServer({ key: readFileSync(key), cert: pem }, (incoming, outgoing) => {
    const req = request({
      hostname: '127.0.0.1', port: server.address().port, method: incoming.method, path: incoming.url,
      headers: { ...incoming.headers, ...headers },
    }, res => {
      outgoing.writeHead(res.statusCode, res.headers)
      res.pipe(outgoing)
    })
    req.on('error', () => outgoing.destroy())
    outgoing.on('close', () => req.destroy())
    incoming.pipe(req)
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  t.after(() => { proxy.closeAllConnections(); proxy.close() })
  return [
    `--host-resolver-rules=MAP ${tailnet} 127.0.0.1:${proxy.address().port}, MAP * ~NOTFOUND, EXCLUDE localhost`,
    `--ignore-certificate-errors-spki-list=${createHash('sha256').update(spki).digest('base64')}`,
    '--no-proxy-server',
  ]
}

test('Room presence: ordinary and remembered tabs share the two private views, enforce origin and clear on exit',
  { ...browserOptions, skip: browserOptions.skip || !existsSync('/usr/bin/openssl'), timeout: 60_000 }, async t => {
    const watchers = new Map()
    let calls = 0, path = 'direct', allowed = true
    const rooms = [{ label: 'Elm', state: 'moving', movement: 64, direction: 'toward', age: 3 },
      { label: 'Birch', state: 'unknown', age: 0 }]
    const roomPresence = (signal, remote, send) => new Promise(resolve => {
      calls++
      const closed = Promise.withResolvers()
      watchers.set(remote, { send, closed: closed.promise })
      signal.addEventListener('abort', () => {
        watchers.delete(remote)
        closed.resolve()
        resolve()
      }, { once: true })
      send({ checked: Date.now(), rooms })
    })
    roomPresence.available = remote => !remote || allowed
    const headers = { 'x-forwarded-for': '100.77.0.25', 'x-forwarded-proto': 'https' }
    const homeAssistant = (signal, remote, wifi, client) => {
      assert.equal(client, remote ? headers['x-forwarded-for'] : undefined)
      return { checked: Date.now(), version: '2026.8.1', path: remote ? path : undefined,
        address: !remote || path || wifi ? 'http://homeassistant.local:8123/' : undefined }
    }
    homeAssistant.available = () => true
    const { study } = modelFixture(t, ['Birch', 'ELM'])
    const local = await fixture(t, { roomPresence, homeAssistant, study })
    const root = dirname(local.launcher)
    const privateSite = await start(root, 0, { tailnet, reading: null, roomPresence, homeAssistant, study })
    t.after(() => { privateSite.server.closeAllConnections(); privateSite.server.close() })
    const args = await streamProxy(t, privateSite.server, root, headers)
    const browser = await chromium.launch({ executablePath, args })
    t.after(() => browser.close())
    const errors = []
    const pages = []
    for (const secure of [false, true]) {
      const origin = secure ? remote : local.origin
      const page = await browser.newPage({ reducedMotion: 'reduce' })
      page.on('pageerror', e => errors.push(e.message))
      const plans = []
      page.on('request', req => {
        if (!req.url().endsWith('/preview')) return
        const { id } = req.postDataJSON()
        if (id === study.model.guide.id || id === study.model.plan.id) plans.push(id)
      })
      await addAuthenticator(page)
      const click = name => page.getByRole('button', { name, exact: true }).click()
      const launcher = secure ? join(root, tailnet, 'Setup.html') : local.launcher
      await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
      await page.waitForURL(origin + '/')
      await click('Create passkey')
      if (secure) await page.locator('#remember').check()
      const unlock = page.waitForResponse(r => r.url() === origin + '/auth/finish'
        && !!r.request().postDataJSON().credential?.response?.signature)
      await click('Unlock with passkey')
      let snapshot = await (await unlock).json()
      await page.locator('#hub #home-assistant a').first().waitFor()
      if (secure) {
        const resumed = page.waitForResponse(r => r.url() === origin + '/auth/finish')
        await page.reload()
        snapshot = await (await resumed).json()
        assert.equal(snapshot.remembered, true)
        const green = page.locator('#home-assistant')
        await green.getByText('Tailscale · Likely on home network').waitFor()
        assert.equal(await green.locator('a').count(), 3)
        assert.doesNotMatch(await page.content(), /100\.77\.0\.25/)
        assert.equal(await green.locator('a:focus').count(), 0)
        await page.evaluate(() => window.dispatchEvent(new Event('offline')))
        assert.equal(await green.locator('a').count(), 0)
        path = 'self'
        await click('Refresh Home Assistant')
        await green.getByText('Tailscale · This Mac').waitFor()
        assert.equal(await green.locator('a').count(), 3)
        path = undefined
        await click('Refresh Home Assistant')
        await green.getByText('Tailscale · Home network unconfirmed').waitFor()
        assert.equal(await green.locator('a').count(), 0)
      }
      assert.equal(snapshot.roomPresence, true)
      assert.doesNotMatch(JSON.stringify(snapshot), /"Elm"|"Birch"|"movement":64/)
      const { grant } = snapshot
      const status = async (fields, source = origin) => {
        const input = { grant, action: 'watch', ...fields }
        return secure ? (await forward(privateSite.server, new URL(remote).host, '/room-presence', JSON.stringify(input), source)).status
          : (await post(origin, '/room-presence', input, source)).status
      }
      for (const extra of [{ action: 'set' }, { action: 'status' }, { host: 'other' }, { room: 'elm' }, { command: 'on' }]) {
        assert.equal(await status(extra), 400)
      }
      assert.equal(await status({}, secure ? local.origin : remote), 403)
      assert.equal(await status({ grant: 'wrong' }), 403)
      pages.push({ page, grant, status, click, secure, plans, dialog: page.locator('#room-presence') })
    }
    assert.equal(calls, 0)
    for (const [i, session] of pages.entries()) {
      const { page, secure, click, dialog, status, plans } = session
      assert.equal(await status({ grant: pages[1 - i].grant }), 403)
      const opening = page.waitForResponse(r => r.url().endsWith('/room-presence'))
      await click('Room presence')
      const response = await opening
      assert.equal(response.headers()['cache-control'], 'no-store')
      assert.match(response.headers()['content-type'], /application\/x-ndjson/)
      await dialog.getByText('Presence detected').waitFor()
      assert.match(await dialog.innerText(), /Toward sensor/)
      assert.match(await dialog.innerText(), /64 \/ 100/)
      assert.match(await dialog.innerText(), /Presence unknown/)
      assert.deepEqual(plans, [])
      const plan = dialog.locator('#presence-plan')
      await click('Show floor plan')
      await plan.locator('img').waitFor()
      assert.deepEqual(plans, [study.model.guide.id, study.model.plan.id])
      assert.deepEqual(await plan.locator('span').allTextContents(), ['2', '1'])
      assert.deepEqual(await dialog.locator('h3').evaluateAll(nodes => nodes.map(n => n.dataset.number)), ['2', '1'])
      assert.equal(await plan.locator('span').first().evaluate(el => el.style.left), '75%')
      assert.equal(await plan.locator('polygon[data-state=moving]').count(), 1)
      assert.equal(await plan.locator('span[data-state=unknown]').count(), 1)
      const blob = await plan.locator('img').getAttribute('src')
      assert.match(blob, /^blob:/)
      await click('Hide floor plan')
      assert.equal(await plan.innerHTML(), '')
      assert.equal(await dialog.locator('h3[data-number]').count(), 0)
      assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), blob), false)
      await click('Show floor plan')
      await plan.locator('img').waitFor()
      for (const width of [1366, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 760 })
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      const current = watchers.get(secure)
      current.send({ checked: Date.now(), rooms: [{ label: 'Elm', state: 'unavailable' },
        { label: 'Birch', state: 'clear', age: 5 }] })
      await dialog.getByText('Sensor unavailable').waitFor()
      assert.equal(await plan.locator('polygon[data-state=unavailable]').count(), 1)
      assert.equal(await plan.locator('span[data-state=clear]').count(), 1)
      assert.match(await dialog.innerText(), /No presence detected/)
      assert.doesNotMatch(await dialog.innerText(), /64 \/ 100|Toward sensor|Presence detected/)
      await dialog.getByRole('button', { name: 'Stop' }).click()
      await current.closed
      assert.doesNotMatch(await dialog.innerText(), /Elm|Birch|No presence detected/)
      assert.equal(await plan.innerHTML(), '')
      assert.equal(await dialog.getByRole('button', { name: /floor plan/ }).count(), 0)
      await click('View live')
      await dialog.getByText('Toward sensor').waitFor()
      const hide = watchers.get(secure).closed
      await visibility(page, true)
      await hide
      assert.equal(await dialog.innerHTML(), '')
      await visibility(page, false)
      await page.keyboard.press('Control+k')
      await page.locator('#jump').fill('mmwave')
      await page.locator('#jump').press('Enter')
      await dialog.getByText('Toward sensor').waitFor()
      const switchRoom = watchers.get(secure).closed
      await page.locator('#hub [data-place=cabin]').evaluate(el => el.click())
      await switchRoom
      assert.equal(await dialog.innerHTML(), '')
      await page.locator('#hub [data-place=house]').click()
      await click('Room presence')
      await dialog.getByText('Toward sensor').waitFor()
      const stale = watchers.get(secure)
      stale.send({ checked: Date.now() - 20_000, rooms })
      await dialog.getByText('Live view interrupted').waitFor()
      await stale.closed
      assert.doesNotMatch(await dialog.innerText(), /Elm|Birch|Toward sensor/)
      await click('View live')
      await dialog.getByText('Toward sensor').waitFor()
    }
    assert.equal(watchers.size, 2)
    const [mac, privateTab] = pages
    const leaving = watchers.get(true).closed
    await privateTab.page.keyboard.press('Escape')
    await leaving
    assert.equal(await privateTab.dialog.innerHTML(), '')
    assert.equal(watchers.size, 1)
    allowed = false
    assert.equal(await privateTab.status(), 404)
    await privateTab.click('Room presence')
    await privateTab.dialog.getByText(/Connection changed/).waitFor()
    await privateTab.click('Close room presence')
    const revoked = watchers.get(false).closed
    privateTab.page.once('dialog', prompt => prompt.accept())
    await privateTab.click('Lock all browsers')
    await revoked
    await mac.dialog.getByText('Live view interrupted').waitFor()
    assert.doesNotMatch(await mac.dialog.innerText(), /Elm|Birch|Toward sensor/)
    assert.equal(await mac.status(), 403)
    assert.equal(await privateTab.status(), 403)
    await visibility(mac.page, false)
    await mac.page.locator('#gate').waitFor()
    assert.equal(await mac.dialog.count(), 0)
    assert.deepEqual(errors, [])
  })

test('Room presence: an unmatched or cancelled plan leaves the live cards independent', browserOptions, async t => {
  const { study } = modelFixture(t, ['Studio', 'Sunroom'])
  let send, closed
  const roomPresence = (signal, _remote, push) => new Promise(resolve => {
    closed = Promise.withResolvers()
    signal.addEventListener('abort', () => { closed.resolve(); resolve() }, { once: true })
    send = label => push({ checked: Date.now(), rooms: [
      { label, state: 'clear', age: 3 }, { label: 'Studio', state: 'still', age: 5 },
    ] })
    send('Attic')
  })
  roomPresence.available = () => true
  const { page, click } = await enrolledPage(t, { study, roomPresence })
  const panel = page.locator('#room-presence')
  const plan = panel.locator('#presence-plan')
  const started = Promise.withResolvers(), release = Promise.withResolvers()
  let reads = 0
  await page.route('**/preview', async route => {
    if (route.request().postDataJSON().id === study.model.plan.id) {
      reads++
      started.resolve()
      await release.promise
    }
    await route.continue()
  })
  await click('Room presence')
  await click('Show floor plan')
  await panel.getByText('Floor plan unavailable for these rooms.').waitFor()
  assert.equal(reads, 0)
  assert.match(await panel.innerText(), /Attic/)
  send('Sunroom')
  await panel.getByText('Sunroom').waitFor()
  await click('Show floor plan')
  await started.promise
  await click('Cancel plan')
  release.resolve()
  await panel.getByText('Show floor plan').waitFor()
  assert.equal(await plan.innerHTML(), '')
  assert.equal(await panel.locator('h3[data-number]').count(), 0)
  await click('Show floor plan')
  await plan.locator('img').waitFor()
  await visibility(page, true)
  await closed.promise
  assert.equal(await panel.innerHTML(), '')
  assert.doesNotMatch(await page.content(), /Sunroom|Attic|Presence detected/)
})

test('a trusted profile reopens after browser and app restarts; a separate HTTPS browser can revoke it', browserOptions, async t => {
  const { origin, launcher, restart } = await fixture(t)
  const profile = mkdtempSync(join(tmpdir(), 'sanctum-browser-'))
  const launch = () => chromium.launchPersistentContext(profile, { executablePath })
  let context = await launch()
  const proxy = await start(dirname(launcher), 0, { tailnet, reading: null })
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
  for (const path of ['/reading', '/planning', '/tasks', '/library', '/library/preview', '/cloudflare', '/inbox']) {
    assert.equal((await post(origin, path, { grant, action: 'list' })).status, 403)
  }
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

test('Gramps on private HTTPS: check the Mac service and open the tree without a loopback link', browserOptions, async t => {
  let online = true
  const gramps = () => {
    if (!online) throw new Error('Private diagnostic')
    return { address: 'http://127.0.0.1:5055/' }
  }
  const { page, click, snapshot } = await enrolledPage(t, { tailnet, gramps, genealogy: treeFixture, weather: weatherFixture })
  assert.ok(snapshot.genealogy && snapshot.weather && snapshot.gramps)
  assert.doesNotMatch(JSON.stringify(snapshot), /June Reed|127\.0\.0\.1:5055/)
  await page.locator('.system-tree').click()
  const checked = page.waitForResponse(res => res.url() === remote + '/gramps')
  await page.getByRole('link', { name: /Gramps Web status/ }).click()
  assert.deepEqual(await (await checked).json(), { available: true })
  const panel = page.locator('#connection-results')
  const link = panel.getByRole('link', { name: 'Open Genealogy' })
  assert.equal(await link.getAttribute('href'), '#genealogy')
  assert.equal(await panel.locator('a[target], a[href^="http"]').count(), 0)
  online = false
  await click('Check again')
  await panel.getByText(/Gramps Web unavailable/).waitFor()
  assert.ok(await link.isHidden())
  assert.doesNotMatch(await panel.innerHTML(), /127\.0\.0\.1|Private diagnostic/)
  online = true
  await click('Check again')
  await link.click()
  await page.waitForURL(remote + '/#genealogy')
  await page.getByLabel('Gramps username').fill('viewer')
  await page.getByLabel('Gramps password').fill('fixture-only')
  await click('Sign in to Gramps')
  await page.locator('.tree-focus').getByText('June Reed').waitFor()
  await page.waitForFunction(() => {
    const posters = [...document.querySelectorAll('#cards a.tile img')]
    return posters.length === 11 && posters.every(image => image.naturalWidth > 0)
  })
  // Stay active on the dashboard while the independent tree lifetime elapses.
  await page.evaluate(() => {
    const now = Date.now()
    Date.now = () => now + 14 * 60000
    document.dispatchEvent(new KeyboardEvent('keydown'))
    Date.now = () => now + 16 * 60000
  })
  await visibility(page, true)
  assert.ok(await page.getByLabel('Gramps username').isVisible())
  assert.equal(await page.locator('.tree-focus').count(), 0)
  assert.doesNotMatch(await page.content(), /June Reed|fixture-only/)
})

test('Aura Ink: both private dashboards share the gateway check and independently refresh, cancel and lock', browserOptions, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-frame-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const mac = '02:00:00:00:00:45'
  const row = (name, status) => `<tr><th>MAC Address</th><td>${mac}</td></tr>
    <tr><th>IPv4 Address / Name</th><td>192.0.2.45 / ${name}</td></tr>
    <tr><th>Connection Type</th><td>Wi-Fi 5 GHz PrivateSSID</td></tr>
    <tr><th>Last Activity</th><td>2026-12-24 09:30:41</td></tr>
    <tr><th>Status</th><td>${status}</td></tr>`
  const online = row('Aura-Sample', 'on')
  let rows = online, checks = 0, delayed
  const networkDevices = networkDeviceSource(async function* (url) {
    assert.ok(url.endsWith('/devices.ha'))
    checks++
    if (delayed) { delayed.start.resolve(); await delayed.finish.promise }
    if (!rows) throw new Error('Private diagnostic')
    yield Buffer.from(`<h1>Device List</h1><table>${rows}</table>`)
  }, auraFrame(directory))
  const external = []
  const prepare = async (page, origin) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    page.on('request', req => {
      if (req.url().startsWith('http') && new URL(req.url()).origin !== origin) external.push(req.url())
    })
  }
  const local = await enrolledPage(t, { networkDevices }, prepare)
  const proxy = await enrolledPage(t, { networkDevices, tailnet }, prepare)
  const route = '/network-devices'
  const send = (grant, origin = remote) => forward(proxy.server, new URL(remote).host, route, JSON.stringify({ grant }), origin)
  for (const { page, snapshot } of [local, proxy]) {
    assert.equal(snapshot.aura, true)
    assert.ok(!/02:00:00:00:00:45|Aura-Sample|PrivateSSID/.test(JSON.stringify(snapshot)))
    await page.locator('#aura-summary').getByText('Possible match · Wi-Fi reported on').waitFor()
  }
  assert.equal(checks, 2)
  assert.equal((await send(local.grant)).status, 403)
  assert.equal((await send(proxy.grant, local.origin)).status, 403)
  assert.equal((await post(local.origin, route, { grant: proxy.grant })).status, 403)
  assert.equal((await post(local.origin, route, { grant: local.grant, mac })).status, 400)
  for (const { page, click, origin } of [local, proxy]) {
    const before = checks
    const board = page.locator('#house-board'), card = page.locator('#aura')
    const summary = page.locator('#aura-summary'), refresh = card.getByRole('button', { name: 'Refresh Aura Wi-Fi' })
    await page.locator('#expand-place').click()
    const sources = page.locator('#house-sources')
    await sources.getByText('Aura Ink').waitFor()
    assert.doesNotMatch(await sources.innerText(), /Possible Aura frame|Aura-Sample|192\.0\.2/)
    await click('Aura Ink')
    await card.getByText('Wi-Fi 5 GHz · Reported on').waitFor()
    assert.match(await card.innerText(), /Gateway checked.*\nLast activity: 2026-12-24 09:30:41/)
    assert.match(await card.innerText(), /Possible match by name only/)
    assert.doesNotMatch(await card.innerText(), /Aura-Sample|192\.0\.2|PrivateSSID|02:00:00/)
    assert.deepEqual(await card.locator('a').evaluateAll(links => links.map(a => [a.href, a.target, a.rel])), [
      ['https://app.auraframes.com/', '_blank', 'noopener noreferrer'],
      ['https://help.auraframes.com/hc/en-us/articles/218282928-Finding-the-Aura-app', '_blank', 'noopener noreferrer'],
    ])
    assert.equal(await card.locator('img, input, form, iframe').count(), 0)
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 720 })
      for (const el of [board, card, page.locator('#aura-launch')]) {
        assert.ok(await el.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `Width ${width}`)
      }
    }
    assert.equal(checks, before)
    rows = row('Aura-Sample', 'off')
    const next = page.waitForResponse(res => res.url() === origin + route)
    await refresh.click()
    const result = await next
    assert.equal(result.headers()['cache-control'], 'no-store')
    assert.deepEqual(Object.keys(result.request().postDataJSON()), ['grant'])
    assert.doesNotMatch(await result.text(), /02:00:00:00:00:45/)
    await card.getByText('Wi-Fi 5 GHz · Reported off').waitFor()
    assert.match(await summary.textContent(), /reported off/)
    assert.match(await board.textContent(), /0 online/)
    assert.equal(checks, before + 1)
    await click('Close Aura Ink')
    assert.equal(await card.innerHTML(), '')
    await click('Close place')
    await page.locator('#hub [data-place=cabin]').click()
    assert.equal(await summary.textContent(), '')
    await page.locator('#palantir').click()
    await page.locator('#jump').fill('e-ink frame')
    await page.locator('#jump').press('Enter')
    await card.getByText('Wi-Fi 5 GHz · Reported off').waitFor()
    assert.equal(checks, before + 1)
    for (const [sample, message] of [[online + online, 'Multiple matches'], [row('Other', 'on'), 'No matching entry'],
      ['', 'Gateway unavailable']]) {
      rows = sample
      await refresh.click()
      await card.getByText(message).waitFor()
      assert.doesNotMatch(await card.innerText(), /5 GHz|Reported (?:on|off)|Last activity|Private diagnostic/)
      assert.ok(await card.getByRole('link', { name: 'Open Aura uploader' }).isVisible())
    }
    rows = online
    await refresh.click()
    await card.getByText('Wi-Fi 5 GHz · Reported on').waitFor()
    delayed = { start: Promise.withResolvers(), finish: Promise.withResolvers() }
    const canceled = page.waitForEvent('requestfailed', req => req.url() === origin + route)
    await refresh.click()
    await delayed.start.promise
    await card.getByText('Checking Wi-Fi…').waitFor()
    assert.ok(await refresh.isDisabled())
    await visibility(page, true)
    assert.equal(await summary.textContent(), '')
    assert.equal(await card.innerHTML(), '')
    rows = row('Aura-Late', 'off')
    delayed.finish.resolve()
    await canceled
    delayed = undefined
    await visibility(page, false)
    await click('Aura Ink')
    await card.getByText('Wi-Fi 5 GHz · Reported on').waitFor()
    assert.doesNotMatch(await page.content(), /Aura-Late/)
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await page.evaluate(() => document.querySelector('#relock').click())
    await locked
    assert.equal(await page.locator('#aura, #aura-launch').count(), 0)
    assert.doesNotMatch(await page.content(), /Aura-Sample|PrivateSSID|app\.auraframes\.com/)
    rows = online
    await page.locator('#remember').check()
    await click('Unlock with passkey')
    await summary.getByText('Possible match · Wi-Fi reported on').waitFor()
    rows = row('Aura-Sample', 'off')
    await page.reload()
    await summary.getByText('Possible match · Wi-Fi reported off').waitFor()
    await click('Lock')
    await page.locator('#workspace').waitFor({ state: 'detached' })
  }
  assert.equal((await send(proxy.grant)).status, 403)
  assert.equal((await post(local.origin, route, { grant: local.grant })).status, 403)
  assert.deepEqual(external, [])
  await proxy.page.unrouteAll({ behavior: 'wait' })
})

test('Aura Ink: a local binding limits identification while leaving the shared inventory intact', browserOptions, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-local-frame-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'aura.json')
  writeFileSync(file, JSON.stringify({ mac: '02:00:00:00:00:45', access: 'local' }), { mode: 0o600 })
  const networkDevices = networkDeviceSource(async function* () {
    yield Buffer.from(`<h1>Device List</h1><table>
      <tr><th>MAC Address</th><td>02:00:00:00:00:45</td></tr>
      <tr><th>Name</th><td>Custom name</td></tr>
      <tr><th>Connection Type</th><td>Wi-Fi</td></tr>
      <tr><th>Status</th><td>on</td></tr></table>`)
  }, auraFrame(directory))
  const proxy = await enrolledPage(t, { tailnet, networkDevices })
  assert.equal(proxy.snapshot.aura, undefined)
  assert.equal(await proxy.page.locator('#aura, #aura-launch').count(), 0)
  const permission = await forward(proxy.server, new URL(remote).host, '/check', JSON.stringify({ grant: proxy.grant, aura: true }), remote)
  assert.equal(permission.status, 204)
  assert.equal(permission.headers['x-aura-available'], undefined)
  const result = await forward(proxy.server, new URL(remote).host, '/network-devices', JSON.stringify({ grant: proxy.grant }), remote)
  assert.equal(result.status, 200)
  assert.deepEqual(Object.keys(JSON.parse(result.body)).sort(), ['checked', 'devices'])
  assert.doesNotMatch(result.body.toString(), /02:00:00:00:00:45/)
  await proxy.page.unrouteAll({ behavior: 'wait' })
  const { page, click } = await homePage(t, { networkDevices })
  await click('Aura Ink')
  const card = page.locator('#aura')
  await card.getByText(/Matched by saved hardware address/).waitFor()
  rmSync(file)
  await click('Refresh Aura Wi-Fi')
  await card.getByText('Connection changed').waitFor()
  assert.doesNotMatch(await card.innerText(), /Reported on|Matched by saved|Custom name/)
})

test('Aura album: disconnecting Synology retires the prepared JPEG before a download', browserOptions, async t => {
  const networkDevices = async () => ({ checked: Date.now(), devices: [] })
  networkDevices.aura = remote => !remote
  const { page, click, origin, grant, calls } = await gatheredPage(t, ({ api, method, limit }, ok) => {
    if (method === 'count') return ok({ count: 1 })
    if (api.endsWith('.Thumbnail')) return new Response(fixtureJpeg(6))
    if (method === 'list' && limit !== '3') return ok({ list: [
      { id: 3, filename: 'Example flower.jpg', type: 'photo', additional: { thumbnail: { cache_key: 'hidden-cache' } } },
    ] })
  }, { networkDevices })
  const downloads = []
  page.on('download', file => downloads.push(file.suggestedFilename()))
  await click('Personal')
  await page.locator('#gather-grid').getByText('Example flower.jpg').waitFor()
  await page.locator('#gather-review').click()
  await page.locator('#review-detail img').waitFor()
  await click('Clear filters')
  await click('Mark integrated')
  await click('Prepare for Aura')
  const image = page.locator('#review-body img[alt="JPEG prepared for Aura"]')
  await image.waitFor()
  const url = await image.getAttribute('src')
  assert.ok(calls.some(row => row.size === '"xl"'))
  const { connection } = await (await post(origin, '/photos', { grant, action: 'status' })).json()
  assert.equal((await post(origin, '/photos', { grant, action: 'disconnect', connection })).status, 200)
  const before = calls.length
  await click('Download JPEG')
  await page.locator('#review-notice').getByText(/access changed/).waitFor()
  assert.equal(await page.locator('#review-body').innerHTML(), '')
  assert.ok(await page.evaluate(url => window.revoked.includes(url), url))
  assert.doesNotMatch(await page.content(), /Example flower/)
  assert.equal(calls.length, before)
  assert.deepEqual(downloads, [])
})

test('Plex and HDHomeRun local access excludes HTTPS schedule reads and station commands', browserOptions, async t => {
  const plex = plexSource(null, {
    readConfig: () => ({ host: '192.168.0.45', certificate: 'a'.repeat(32), machine: 'b'.repeat(40), access: 'local' }),
    connect: assert.fail, key: assert.fail,
  })
  const hdHomeRun = hdHomeRunSource(null, {
    readConfig: () => ({ host: '192.168.0.48', deviceId: '10AB00CD', access: 'local' }), connect: assert.fail,
  })
  const projector = projectorSource(assert.fail)
  const { page, server, snapshot, grant } = await enrolledPage(t, { tailnet, hdHomeRun, plex, projector })
  assert.equal(snapshot.hdHomeRun, undefined)
  assert.equal(snapshot.plex, undefined)
  assert.equal(await page.locator('#hdhomerun').count(), 0)
  await page.locator('#hub [data-place=house]').click()
  await page.getByRole('button', { name: 'Plex & DVR' }).click()
  assert.equal(await page.locator('#plex').getByText('Check schedule').count(), 0)
  assert.equal((await forward(server, new URL(remote).host, '/plex', JSON.stringify({ grant, action: 'schedule' }), remote)).status, 404)
  const channel = { grant, action: 'channel', value: '5.1', station: 'Station One', confirm: true }
  assert.equal((await forward(server, new URL(remote).host, '/projector', JSON.stringify(channel), remote)).status, 409)
  for (const action of ['status', 'lineup']) {
    assert.equal((await forward(server, new URL(remote).host, '/hdhomerun', JSON.stringify({ grant, action }), remote)).status, 404)
  }
  await page.unrouteAll({ behavior: 'wait' })
})

test('Plex & DVR: on-demand private schedule, independent grants, failed refresh, cancellation and cleanup',
  { ...browserOptions, skip: browserOptions.skip || !existsSync('/usr/bin/openssl') }, async t => {
    const checks = [], external = []
    let failure, waiting
    const plex = async (signal, secure) => {
      checks.push(secure)
      if (waiting) {
        const { started, release } = waiting
        started.resolve(signal)
        await release.promise
      }
      if (failure) throw new Error('Secret server diagnostic')
      return { checked: Date.now(), recording: 1, upcoming: 6, starts: [1, 2, 3, 4, 5].map(i => Date.now() + i * 60000),
        issues: 2, uncertain: 1 }
    }
    plex.available = () => true
    const setup = (page, origin) => {
      page.on('request', req => {
        if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) external.push(req.url())
      })
    }
    const local = await enrolledPage(t, { plex }, setup)
    const proxy = await enrolledPage(t, { tailnet, plex, loopbackTLS: true }, setup)
    const schedule = { action: 'schedule' }
    const send = (grant, origin = remote) => forward(proxy.server, new URL(remote).host, '/plex',
      JSON.stringify({ grant, ...schedule }), origin)
    assert.equal((await send(local.grant)).status, 403)
    assert.equal((await send(proxy.grant, local.origin)).status, 403)
    assert.equal((await post(local.origin, '/plex', { grant: proxy.grant, ...schedule })).status, 403)
    for (const fields of [{}, { action: 'record' }, { ...schedule, token: 'secret' }, { ...schedule, host: '192.168.1.3' }]) {
      assert.equal((await post(local.origin, '/plex', { grant: local.grant, ...fields })).status, 400)
    }
    for (const { page, click, snapshot, origin } of [local, proxy]) {
      const count = checks.length
      assert.equal(snapshot.plex, true)
      const card = page.locator('#plex')
      await click('Plex & DVR')
      assert.ok(await card.getByText('Check schedule').isVisible())
      assert.equal(await card.locator('.tv-controls').count(), 0)
      assert.deepEqual(await card.locator('a').evaluate(node => [node.href, node.target, node.rel]),
        ['https://app.plex.tv/desktop/', '_blank', 'noopener noreferrer'])
      assert.equal(checks.length, count)
      const response = page.waitForResponse(res => res.url() === origin + '/plex')
      await card.getByRole('button', { name: 'Check schedule' }).press('Enter')
      assert.equal((await response).headers()['cache-control'], 'no-store')
      await card.getByText('1 recording now · 6 upcoming').waitFor()
      assert.equal(await card.locator('button:focus').textContent(), 'Refresh schedule')
      assert.equal(await card.locator('time').count(), 5)
      assert.match(await card.innerText(), /Next · .*C[DS]T[\s\S]*2 paused or failed · 1 unclear/)
      assert.equal(checks.at(-1), origin === remote)
      failure = true
      await click('Refresh schedule')
      await card.getByText(/Schedule unavailable/).waitFor()
      assert.equal(await card.locator('time').count(), 0)
      assert.doesNotMatch(await card.innerText(), /Secret|upcoming/)
      failure = false
      waiting = { started: Promise.withResolvers(), release: Promise.withResolvers() }
      const canceled = page.waitForEvent('requestfailed', req => req.url() === origin + '/plex')
      await click('Refresh schedule')
      const job = await waiting.started.promise
      const stopped = once(job, 'abort')
      await visibility(page, true)
      await canceled
      await stopped
      assert.equal(await card.innerHTML(), '')
      waiting.release.resolve()
      waiting = undefined
      await visibility(page, false)
      await page.locator('#palantir').click()
      await page.locator('#jump').fill('movie night')
      await page.locator('#jump').press('Enter')
      await card.getByText('Check schedule').waitFor()
      assert.doesNotMatch(await card.innerText(), /upcoming/)
      await click('Close Plex & DVR')
      const locked = page.waitForResponse(res => res.url() === origin + '/lock')
      await click('Lock')
      await locked
      assert.equal(await card.count(), 0)
    }
    assert.deepEqual(checks, [false, false, false, true, true, true])
    assert.deepEqual(external, [])
    assert.equal((await send(proxy.grant)).status, 403)
  })

for (const secure of [false, true]) {
  const label = secure ? 'private HTTPS' : 'localhost'
  test(`Living room (${label}): closing a panel cancels station checks and the pending Movie Night worker`,
    { ...browserOptions, skip: browserOptions.skip || secure && !existsSync('/usr/bin/openssl') }, async t => {
      let waiting
      const sent = []
      async function delay(action, signal) {
        if (waiting?.action !== action) return
        waiting.started.resolve(signal)
        waiting = undefined
        await once(signal, 'abort')
        // Return the original result even after cancellation. No later step
        // may interpret a late positive check as permission to send keys.
      }
      const hdHomeRun = async (signal, remote, action) => {
        assert.equal(remote, secure)
        await delay(action, signal)
        const checked = Date.now()
        return action === 'lineup' ? { checked, channels: [{ number: '7', name: 'Public TV' }] }
          : { checked, model: 'FLEX DUO', tuners: [{ state: 'idle' }, { state: 'idle' }] }
      }
      hdHomeRun.available = () => true
      const projector = projectorSource(async ({ action }, signal) => {
        await delay(action, signal)
        signal.throwIfAborted()
        sent.push(action)
        return {}
      })
      const { page, click } = await enrolledPage(t, {
        tailnet: secure ? tailnet : undefined, loopbackTLS: secure, hdHomeRun, projector,
      })
      async function cancel(action, button, dismiss) {
        const started = Promise.withResolvers()
        waiting = { action, started }
        page.once('dialog', dialog => dialog.accept())
        await click(button)
        const job = await started.promise
        const stopped = once(job, 'abort')
        if (action === 'movieNight') {
          assert.ok(await page.getByRole('button', { name: 'Tuners & channels' }).isDisabled())
        }
        if (dismiss === 'Escape') await page.keyboard.press('Escape')
        else await click(dismiss)
        await stopped
        assert.deepEqual(sent, [])
      }
      await click('HDHomeRun')
      const station = 'Send channel 7 · Public TV'
      await click('Show channels')
      await page.getByText('Public TV', { exact: true }).waitFor()
      await cancel('lineup', station, 'Hide channels')
      await click('Show channels')
      await page.getByText('Public TV', { exact: true }).waitFor()
      await cancel('status', station, 'Close HDHomeRun')
      assert.equal(await page.locator('#hdhomerun').innerHTML(), '')
      await click('Plex & DVR')
      await cancel('movieNight', 'Movie Night', 'Close Plex & DVR')
      assert.equal(await page.locator('#plex').innerHTML(), '')
      await click('Plex & DVR')
      await cancel('movieNight', 'Movie Night', 'Escape')
      assert.equal(await page.locator('#plex').innerHTML(), '')
      await click('Lock')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      assert.deepEqual(sent, [])
    })

  test(`Oasis (${label}): a read-only dashboard can refresh the table but cannot stage or send changes`,
    browserOptions, async t => {
      const mac = '02:00:00:00:00:19', calls = []
      let brightness = 80
      const oasis = oasisSource(null, {
        readConfig: () => ({ host: '192.168.0.23', mac, control: false }),
        run: async url => {
          const command = [...url.searchParams.keys()][0]
          calls.push(command)
          if (command === 'GETMAC') return mac
          if (command === 'GETSTATUS') return `4;0;725;24,63;0;100;0;0;15;${brightness};#aabbff;0;0;200;1;0;0;1;3.74`
          assert.fail('Read-only controls issued a write')
        },
      })
      const { page, click, origin, server, grant } = await enrolledPage(t, { oasis, tailnet: secure ? tailnet : undefined })
      const panel = page.locator('#oasis-remote')
      await click('Oasis Side Table')
      await panel.getByText(/Read only/).waitFor()
      const fields = panel.locator('fieldset:visible')
      assert.equal(await fields.count(), 4)
      assert.equal(await fields.locator(':is(button, input, select):enabled').count(), 0)
      assert.equal(await fields.getByLabel('Brightness').inputValue(), '80')
      assert.equal(await panel.getByLabel('Queued pattern').locator('option').count(), 2)
      assert.equal(await panel.getByRole('button', { name: 'Restore lighting' }).count(), 0)
      brightness = 63
      await panel.getByRole('button', { name: 'Refresh' }).click()
      await panel.getByRole('button', { name: 'Refresh', disabled: false }).waitFor()
      assert.equal(await fields.getByLabel('Brightness').inputValue(), '63')
      assert.equal(await fields.locator(':is(button, input, select):enabled').count(), 0)
      const command = { grant, action: 'lights', zone: 1, changes: { brightness: 24 } }
      assert.equal((await forward(server, new URL(origin).host, '/oasis', JSON.stringify(command), origin)).status, 409)
      assert.deepEqual(calls, ['GETMAC', 'GETSTATUS', 'GETMAC', 'GETSTATUS'])
      await click('Close Oasis Side Table')
      assert.equal(await panel.innerHTML(), '')
      await click('Lock')
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })

  test(`Oasis (${label}): stage designs and presets, restore one zone and preserve a manual override`,
    browserOptions, async t => {
      let bottom = '1;0;3;36;#abcdef'
      const writes = []
      const mac = '02:00:00:00:00:19'
      const oasis = oasisSource(null, {
        readConfig: () => ({ host: '192.168.0.23', mac, control: true }),
        run: async url => {
          const [command, value] = [...url.searchParams][0]
          if (command === 'GETMAC') return mac
          if (command === 'GETSTATUS') return `4;0;725;24,63;0;100;0;0;15;120;#aabbff;0;0;200;1;0;0;1;3.74;${bottom}`
          writes.push([command, value])
          if (command === 'WRILED2') {
            const [effect, , color, speed, brightness] = value.split(';')
            bottom = `${effect};0;${speed};${brightness};${color}`
          }
          return 'OK'
        },
      })
      const { page, click } = await enrolledPage(t, { oasis, tailnet: secure ? tailnet : undefined })
      await click('Oasis Side Table')
      const panel = page.locator('#oasis-remote'), ids = panel.getByLabel('Pattern IDs', { exact: true })
      const strip = panel.getByRole('group', { name: 'Bottom lighting' })
      await panel.getByText('Drawing · Penguin', { exact: true }).waitFor()
      await click('Shoreline')
      assert.equal(await ids.inputValue(), '33, 265, 162, 1469')
      assert.match(await panel.innerText(), /Fibonacci Shell → Starfish → Dolphin → Sailboat/)
      await click('Pick one from IDs')
      assert.match(await ids.inputValue(), /^(33|265|162|1469)$/)
      await panel.getByLabel('Find a pattern').fill('#24')
      assert.equal(await panel.getByLabel('Matching patterns').locator('option').count(), 2)
      await click('Random match')
      assert.equal(await ids.inputValue(), '24')
      await panel.getByLabel('Find a pattern').fill('missing fixture')
      assert.ok(await panel.getByRole('button', { name: 'Random match' }).isDisabled())
      await click('Garden')
      page.once('dialog', dialog => dialog.dismiss())
      await click('Replace queue')
      await page.setViewportSize({ width: 320, height: 680 })
      const choose = name => strip.getByRole('button', { name, exact: true }).click()
      const restore = strip.getByRole('button', { name: 'Restore lighting' })
      for (const [name, expected] of [['Reading', '130'], ['Intermission', '70'], ['Movie amber', '24']]) {
        await choose(name)
        assert.equal(await strip.getByLabel('Brightness').inputValue(), expected)
        assert.equal(await strip.getByLabel('LED effect').inputValue(), '0')
        assert.equal(await panel.getByLabel('Drawing speed').inputValue(), '725')
      }
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      assert.deepEqual(writes, [])
      await choose('Apply lighting')
      await restore.waitFor()
      assert.deepEqual(writes, [['WRILED2', '0;0;#ff9a42;3;24']])
      await restore.click()
      await restore.waitFor({ state: 'hidden' })
      assert.deepEqual(writes[1], ['WRILED2', '1;0;#abcdef;3;36'])
      await choose('Intermission')
      await choose('Apply lighting')
      await restore.waitFor()
      bottom = '0;0;3;53;#112233'
      await restore.click()
      await strip.getByText(/The lighting changed/).waitFor()
      assert.ok(await restore.isHidden())
      assert.equal(await strip.getByLabel('LED color').inputValue(), '#112233')
      assert.deepEqual(writes.slice(2), [['WRILED2', '0;0;#ffb770;3;70']])
      assert.equal(await panel.getByLabel('Queued pattern').locator('option').count(), 2)
      assert.equal(await ids.inputValue(), '245, 157, 156')
      // The simulated top strip accepts a write but reports its old state.
      const top = panel.getByRole('group', { name: 'Top lighting' })
      await top.getByRole('button', { name: 'Movie amber' }).click()
      await top.getByRole('button', { name: 'Apply lighting' }).click()
      await top.getByText(/Lighting unconfirmed/).waitFor()
      assert.equal(await top.getByRole('button', { name: 'Restore lighting' }).count(), 0)
      assert.deepEqual(writes.slice(3), [['WRILED', '0;0;#ff9a42;15;24']])
      assert.equal(await strip.getByLabel('LED color').inputValue(), '#112233')
      await visibility(page, true)
      assert.equal(await panel.innerHTML(), '')
      await visibility(page, false)
      await click('Lock')
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })

  test(`Aura album (${label}): one reviewed JPEG, share cancellation, metadata removal and revoked access`,
    browserOptions, async t => {
      const { library, write } = sampleMac(t)
      const original = fixtureJpeg(6)
      write('Pictures/Private subject.jpg', original)
      await library.list({ view: 'coverage' })
      let allowed = true
      const networkDevices = async () => ({ checked: Date.now(), devices: [], aura: { match: 'bound', status: 'on' } })
      networkDevices.aura = remote => remote === secure && allowed
      const external = [], checks = []
      const { page, click, origin } = await enrolledPage(t, { library, networkDevices, tailnet: secure ? tailnet : undefined },
        async (page, origin) => {
          await page.emulateMedia({ reducedMotion: 'reduce' })
          page.on('request', req => {
            if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) external.push(req.url())
            if (req.url() === origin + '/check' && req.postDataJSON().aura) checks.push(req.postDataJSON())
          })
          await page.addInitScript(() => {
            window.shared = []
            window.revoked = []
            const release = URL.revokeObjectURL
            URL.revokeObjectURL = url => { window.revoked.push(url); release(url) }
            Object.defineProperties(navigator, {
              canShare: { value: data => Object.keys(data).length === 1 && data.files.length === 1 && data.files[0] instanceof File },
              share: { value: async ({ files }) => {
                const [photo] = files
                window.shared.push([files.length, photo.name, photo.type, [...new Uint8Array(await photo.arrayBuffer())]])
                if (window.shared.length === 1) throw new DOMException('Canceled', 'AbortError')
              } },
            })
          })
        })
      await page.locator('#open-review').click()
      const grid = page.locator('#review-grid'), detail = page.locator('#review-detail'), body = page.locator('#review-body')
      const prepare = detail.getByRole('button', { name: 'Prepare for Aura' })
      await grid.getByText('Private subject.jpg').click()
      await click('Mark reviewed')
      await click('Clear filters')
      await grid.getByText('Private subject.jpg').click()
      assert.equal(await prepare.count(), 0)
      await click('Mark integrated')
      await prepare.waitFor()
      for (const action of ['Flag for deletion', 'Flag for archive', 'Keep']) {
        await click('Flag image')
        await click(action)
        await detail.getByText('Change flag').waitFor()
        assert.equal(await prepare.count(), 0)
        await click('Change flag')
        await click('Clear flag')
        await prepare.waitFor()
      }
      await page.locator('#review-save-note').getByText('Autosaved privately.').waitFor()
      await page.locator('#go-home').click()
      await click('Aura Ink')
      await click('Review album picks')
      await page.waitForURL(origin + '/#photos=review')
      await grid.getByText('Private subject.jpg').click()
      assert.equal(await grid.locator('button').count(), 1)
      assert.equal(await page.locator('#review-flag').inputValue(), 'none')
      await prepare.click()
      const image = body.getByRole('img', { name: 'JPEG prepared for Aura' })
      await image.waitFor()
      const url = await image.getAttribute('src')
      assert.match(await body.innerText(), /8 × 16 JPEG/)
      assert.doesNotMatch(await body.innerText(), /Private subject/)
      assert.deepEqual(await body.locator('a').evaluate(a => [a.href, a.target, a.rel]),
        ['https://app.auraframes.com/', '_blank', 'noopener noreferrer'])
      assert.deepEqual(await page.evaluate(() => window.shared), [])
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 700 })
        assert.ok(await page.locator('#review-dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1))
      }
      await click('Share JPEG…')
      await body.getByText('Sharing canceled.').waitFor()
      await click('Share JPEG…')
      await body.getByText(/Handed to the share sheet/).waitFor()
      const download = page.waitForEvent('download')
      await click('Download JPEG')
      const copy = await download
      assert.equal(copy.suggestedFilename(), 'Aura-photo.jpg')
      const bytes = readFileSync(await copy.path())
      assert.equal(bytes.readUInt16BE(0), 0xffd8)
      assert.doesNotMatch(bytes.toString('latin1'), /Private|Exif|GPS/)
      assert.notDeepEqual(bytes, original)
      assert.deepEqual(await page.evaluate(() => window.shared), Array(2).fill([1, 'Aura-photo.jpg', 'image/jpeg', [...bytes]]))
      await visibility(page, true)
      assert.equal(await body.innerHTML(), '')
      assert.ok(await page.evaluate(url => window.revoked.includes(url), url))
      await visibility(page, false)
      await prepare.click()
      await image.waitFor()
      allowed = false
      await click('Share JPEG…')
      await page.locator('#review-notice').getByText(/verify Aura access/).waitFor()
      assert.equal(await body.innerHTML(), '')
      assert.equal(await page.evaluate(() => window.shared.length), 2)
      assert.equal(checks.length, 6)
      assert.ok(checks.every(input => Object.keys(input).sort().join() === 'aura,grant,review'))
      assert.deepEqual(external, [])
      allowed = true
      await prepare.click()
      await image.waitFor()
      await library.list({ view: 'coverage', refresh: true })
      await click('Share JPEG…')
      await page.locator('#review-notice').getByText(/expired or replaced/).waitFor()
      assert.equal(await page.evaluate(() => window.shared.length), 2)
      assert.equal(await body.innerHTML(), '')
      await click('Lock')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      assert.doesNotMatch(await page.content(), /Private subject|Aura-photo|auraframes\.com/)
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })

  test(`Aura Gather (${label}): bounded download fallback, canceled permission checks and expired grants`,
    browserOptions, async t => {
      const networkDevices = async () => ({ checked: Date.now(), devices: [] })
      networkDevices.aura = remote => remote === secure
      const { origin, page, click, server, grant } = await enrolledPage(t,
        { networkDevices, tailnet: secure ? tailnet : undefined }, async page => {
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await page.addInitScript(blocked => {
            Object.defineProperties(navigator, {
              share: { value: blocked ? () => { throw new Error('No file sharing') } : undefined },
              canShare: { value: () => { throw new Error('Blocked by policy') } },
            })
          }, secure)
        })
      const checks = [], downloads = []
      page.on('download', file => downloads.push(file.suggestedFilename()))
      page.on('request', req => {
        if (req.url() === origin + '/check' && req.postDataJSON().aura) checks.push(req.postDataJSON())
      })
      await page.locator('#open-gather').click()
      await page.locator('#gather-add').waitFor()
      const data = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        canvas.width = 4096
        canvas.height = 2048
        canvas.getContext('2d').fillRect(0, 0, 2048, 1024)
        return canvas.toDataURL().split(',')[1]
      })
      await page.setInputFiles('#gather-files', { name: 'Private-file.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
      await page.getByLabel('Source name').fill('Private selection')
      await click('Add to view')
      await page.locator('#gather-grid').getByText('Private-file.png').waitFor()
      await page.locator('#gather-review').click()
      await page.locator('#review-detail img').waitFor()
      await click('Clear filters')
      await click('Mark integrated')
      const body = page.locator('#review-body')
      await click('Prepare for Aura')
      await body.getByText(/2560 × 1280 JPEG/).waitFor()
      assert.equal(await body.getByText('Share JPEG…').count(), 0)
      assert.equal(checks.length, 1)
      const download = page.waitForEvent('download')
      await click('Download JPEG')
      const file = await download
      assert.equal(readFileSync(await file.path()).readUInt16BE(0), 0xffd8)
      assert.equal(checks.length, 2)
      // Pause a completed access check. Closing the dialog must stop even
      // a response already buffered by the simulated private HTTPS proxy.
      await page.evaluate(() => {
        const fetch = window.fetch
        window.fetch = async (path, init) => {
          if (path !== '/check' || !JSON.parse(init.body).aura) return fetch(path, init)
          window.fetch = fetch
          const response = await fetch(path, init)
          await new Promise(resolve => { window.releaseAura = resolve })
          window.canceledAura = init.signal.aborted
          return response
        }
      })
      await click('Download JPEG')
      await page.waitForFunction(() => !!window.releaseAura)
      await page.keyboard.press('Escape')
      await page.evaluate(() => window.releaseAura())
      await page.waitForFunction(() => window.canceledAura !== undefined)
      assert.ok(await page.evaluate(() => window.canceledAura))
      assert.equal(await body.innerHTML(), '')
      await click('Prepare for Aura')
      await body.getByText(/2560 × 1280 JPEG/).waitFor()
      assert.equal((await forward(server, new URL(origin).host, '/lock', JSON.stringify({ grant }), origin)).status, 204)
      await click('Download JPEG')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      assert.deepEqual(downloads, ['Aura-photo.jpg'])
      assert.equal(checks.length, 5)
      assert.ok(checks.every(input => Object.keys(input).sort().join() === 'aura,grant'))
      assert.doesNotMatch(await page.content(), /Private-file|auraframes\.com/)
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })

  test(`Living room (${label}): confirmed screen selection, both remotes, favorites and fresh tuner checks`,
    browserOptions, async t => {
      const calls = [], reads = [], prompts = []
      let power = true
      const run = async (command, signal, stream, target) => {
        calls.push([target, command])
        return { remote: { app: command.value, power, features: ['KEY', 'APP_LINK'] }, usage: {} }
      }
      const homatics = homaticsSource({ run, readConfig: () => ({ target: 'homatics', host: '192.168.0.42',
        peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }) })
      let busy = false, duplicate = false, stationName = 'Station One'
      const hdHomeRun = (signal, remote, action) => {
        reads.push([remote, action])
        const checked = Date.now()
        if (action === 'status') return { checked, model: 'FLEX DUO', tuners: [
          { state: 'active', strength: 79, quality: 82, symbol: 99 },
          busy ? { state: 'active', strength: 89, quality: 95, symbol: 100 } : { state: 'idle' },
        ] }
        return { checked, channels: [
          { number: '5.1', name: stationName, favorite: true }, { number: '7', name: 'Public TV', favorite: false },
          ...(duplicate ? [{ number: '5.1', name: 'Other station', favorite: false }] : []),
        ] }
      }
      hdHomeRun.available = remote => remote === secure
      const { page, click, origin } = await enrolledPage(t, {
        tailnet: secure ? tailnet : undefined, projector: projectorSource(run), homatics, hdHomeRun,
      }, page => page.emulateMedia({ reducedMotion: 'reduce' }))
      const plex = page.locator('#plex'), tuner = page.locator('#hdhomerun')
      function confirm(accept = true) {
        page.once('dialog', dialog => {
          prompts.push(dialog.message())
          return accept ? dialog.accept() : dialog.dismiss()
        })
      }
      const press = async (panel, name, target) => {
        const sent = page.waitForResponse(res => res.url() === `${origin}/${target}`)
        await panel.getByRole('button', { name, exact: true }).click()
        return (await sent).status()
      }
      async function fits(panel) {
        for (const width of [1440, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 720 })
          for (const el of [panel, page.locator('#house-board')]) {
            assert.ok(await el.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${width}px`)
          }
        }
      }
      await click('Plex & DVR')
      await fits(plex)
      assert.equal(await plex.getByText('Check schedule').count(), 0)
      confirm(false)
      await click('Movie Night')
      assert.match(prompts.at(-1), /Homatics.*\nWake.*\nHDMI-CEC/)
      assert.deepEqual(calls, [])
      confirm()
      assert.equal(await press(plex, 'Movie Night', 'homatics'), 200)
      assert.deepEqual(calls.pop(), ['homatics', { action: 'movieNight', confirm: true }])
      await plex.getByLabel('Living room screen').selectOption('projector')
      confirm()
      assert.equal(await press(plex, 'Open Plex', 'projector'), 200)
      await plex.getByText('Plex is in front.').waitFor()
      assert.equal(await plex.locator('button:focus').textContent(), 'Open Plex')
      assert.deepEqual(calls.pop(), ['projector', { action: 'launch', value: 'com.plexapp.android', confirm: true }])
      // The last reported app name can persist when the screen goes to sleep.
      power = false
      confirm()
      assert.equal(await press(plex, 'Open Plex', 'projector'), 200)
      await plex.getByText(/Check that Plex opened/).waitFor()
      assert.equal(calls.pop()[0], 'projector')
      power = true
      for (const target of ['projector', 'homatics']) {
        await plex.getByLabel('Living room screen').selectOption(target)
        await press(plex, 'Remote', target)
        const panel = page.locator(`#${target}`)
        await panel.getByText('Open an app').click()
        assert.deepEqual(calls.pop(), [target, { action: 'status' }])
        for (const [name, value] of [['Plex', 'com.plexapp.android'], ['HDHomeRun', 'com.silicondust.view']]) {
          confirm()
          await press(panel, name, target)
          assert.deepEqual(calls.pop(), [target, { action: 'launch', value, confirm: true }])
        }
        await panel.getByText('Channels and keypad').click()
        for (const [name, action] of [['5', '5'], ['Decimal point', 'PERIOD'], ['Enter', 'ENTER']]) {
          await press(panel, name, target)
          assert.deepEqual(calls.pop(), [target, { action }])
        }
        await page.keyboard.press('Escape')
        await panel.waitFor({ state: 'hidden' })
      }
      assert.deepEqual(reads, [])
      await plex.getByLabel('Living room screen').selectOption('projector')
      await click('Tuners & channels')
      assert.equal(await tuner.getByLabel('Living room screen').inputValue(), 'projector')
      await tuner.getByLabel('Living room screen').selectOption('homatics')
      await click('Show channels')
      await click('Favorites (1)')
      await fits(tuner)
      assert.equal(await tuner.getByRole('listitem').count(), 1)
      const query = tuner.getByRole('searchbox')
      await query.fill('public')
      assert.ok(await tuner.getByText('No matching channels.').isVisible())
      await query.fill('one')
      const channel = 'Send channel 5.1 · Station One · Favorite'
      confirm(false)
      await click(channel)
      assert.match(prompts.at(-1), /Station One · Send 5\.1 and Enter/)
      assert.deepEqual(reads, [[secure, 'status'], [secure, 'lineup']])
      assert.deepEqual(calls, [])
      confirm()
      await press(tuner, 'Open HDHomeRun', 'homatics')
      await tuner.getByText('HDHomeRun is in front.').waitFor()
      assert.equal(await tuner.locator('button:focus').textContent(), 'Open HDHomeRun')
      assert.deepEqual(calls.pop(), ['homatics', { action: 'launch', value: 'com.silicondust.view', confirm: true }])
      confirm()
      assert.equal(await press(tuner, channel, 'homatics'), 200)
      await tuner.getByText(/Sent 5\.1 and Enter/).waitFor()
      assert.deepEqual(calls.pop(), ['homatics', { action: 'channel', value: '5.1', confirm: true }])
      assert.deepEqual(reads.slice(2), [[secure, 'lineup'], [secure, 'status']])
      stationName = 'Reassigned'
      confirm()
      assert.equal(await press(tuner, channel, 'homatics'), 409)
      await tuner.getByText(/Channel not sent/).waitFor()
      assert.deepEqual(reads.slice(4), [[secure, 'lineup']])
      assert.deepEqual(calls, [])
      stationName = 'Station One'
      busy = true
      await tuner.getByLabel('Living room screen').selectOption('projector')
      confirm()
      assert.equal(await press(tuner, channel, 'projector'), 409)
      await tuner.getByText(/Channel not sent/).waitFor()
      assert.deepEqual(calls, [])
      await click('Refresh tuners')
      await tuner.getByText('Both tuners busy').waitFor()
      assert.doesNotMatch(await tuner.innerText(), /Channel not sent|5\.1/)
      await click('Show channels')
      await tuner.getByText('Station One').waitFor()
      assert.equal(await tuner.locator('li button').count(), 0)
      busy = false
      duplicate = true
      await click('Refresh tuners')
      await click('Show channels')
      await tuner.getByText(/duplicate channel numbers/).waitFor()
      assert.equal(await tuner.locator('li button').count(), 1)
      await click('Favorites (1)')
      await tuner.getByText('Station One').waitFor()
      assert.equal(await tuner.locator('li button').count(), 0)
      assert.deepEqual(calls, [])
      await visibility(page, true)
      assert.equal(await tuner.innerHTML(), '')
      assert.equal(await plex.innerHTML(), '')
      await visibility(page, false)
      await click('Lock')
      await page.locator('#workspace').waitFor({ state: 'detached' })
      if (secure) await page.unrouteAll({ behavior: 'wait' })
    })
}

test('HDHomeRun shares reception and locally filtered channels on both dashboards, with independent grants', browserOptions, async t => {
  const checked = Date.now()
  const calls = []
  const hdHomeRun = (signal, remote, action) => {
    calls.push([remote, action])
    if (action === 'status') return { checked, model: 'FLEX DUO', tuners: [
      { state: 'active', strength: 96, quality: 0, symbol: null }, { state: 'idle' },
    ] }
    return { checked, channels: [
      { number: '3.1', name: 'SAMPLE3' }, { number: '11.2', name: 'City & Arts' },
      { number: '22.1', name: '<img src=x>' }, { number: '12345.1234', name: 'W'.repeat(64) },
    ] }
  }
  hdHomeRun.available = () => true
  const local = await enrolledPage(t, { hdHomeRun })
  const proxy = await enrolledPage(t, { hdHomeRun, tailnet })
  const send = (grant, action, origin = remote) => forward(proxy.server, new URL(remote).host, '/hdhomerun', JSON.stringify({ grant, action }), origin)
  for (const action of ['status', 'lineup']) {
    assert.equal((await send(local.grant, action)).status, 403)
    assert.equal((await send(proxy.grant, action, local.origin)).status, 403)
    assert.equal((await post(local.origin, '/hdhomerun', { grant: proxy.grant, action })).status, 403)
  }
  assert.deepEqual(calls, [])
  const views = []
  for (const { page, click, snapshot, origin } of [local, proxy]) {
    assert.equal(snapshot.hdHomeRun, true)
    assert.ok(!/SAMPLE3|City & Arts/.test(JSON.stringify(snapshot)))
    const card = page.locator('#hdhomerun')
    const result = page.waitForResponse(res => res.url() === origin + '/hdhomerun')
    await click('HDHomeRun')
    assert.equal((await result).headers()['cache-control'], 'no-store')
    await card.getByText('1 of 2 tuners idle').waitFor()
    assert.match(await card.innerText(), /In use/)
    for (const value of ['96%', '0%', '—']) assert.ok(await card.getByText(value, { exact: true }).isVisible())
    const lineup = page.waitForResponse(res => res.url() === origin + '/hdhomerun')
    await click('Show channels')
    assert.equal((await lineup).headers()['cache-control'], 'no-store')
    await card.getByText('4 saved channels').waitFor()
    assert.equal(await card.locator('img, a, video, audio').count(), 0)
    assert.equal(await card.getByRole('listitem').count(), 4)
    views.push(await card.innerText())
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 680 })
      for (const el of [card, card.getByRole('list'), page.locator('#house-board')]) {
        assert.ok(await el.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `Width ${width}`)
      }
    }
    const search = card.getByRole('searchbox')
    await search.fill('aRTs')
    assert.equal(await card.getByRole('listitem').count(), 1)
    assert.ok(await card.getByText('11.2').isVisible())
    await search.fill('3.1')
    assert.ok(await card.getByText('SAMPLE3').isVisible())
    await search.fill('No such channel')
    assert.ok(await card.getByText('No matching channels.').isVisible())
    await search.fill('')
    await click('Hide channels')
    assert.doesNotMatch(await page.content(), /SAMPLE3|City &amp; Arts/)
    await click('Close HDHomeRun')
    assert.equal(await card.innerHTML(), '')
    const locked = page.waitForResponse(res => res.url() === origin + '/lock')
    await click('Lock')
    await locked
    assert.equal(await card.count(), 0)
  }
  assert.equal(views[0], views[1])
  assert.equal((await send(proxy.grant, 'lineup')).status, 403)
  assert.equal((await post(local.origin, '/hdhomerun', { grant: local.grant, action: 'status' })).status, 403)
  assert.deepEqual(calls, [[false, 'status'], [false, 'lineup'], [true, 'status'], [true, 'lineup']])
  await proxy.page.unrouteAll({ behavior: 'wait' })
})

test('Home Assistant with local access stays off the private HTTPS dashboard and its status route', browserOptions, async t => {
  const homeAssistant = homeAssistantSource(null, {
    readConfig: () => ({ host: '192.168.0.47', access: 'local' }), connect: assert.fail,
  })
  const { page, server, snapshot, grant } = await enrolledPage(t, { tailnet, homeAssistant })
  assert.equal(snapshot.homeAssistant, undefined)
  assert.equal(await page.locator('#home-assistant').count(), 0)
  for (const fields of [{}, { homeWifi: true }]) {
    const status = await forward(server, new URL(remote).host, '/home-assistant', JSON.stringify({ grant, action: 'status', ...fields }), remote)
    assert.equal(status.status, 404)
  }
  await page.unrouteAll({ behavior: 'wait' })
})

test('Home Assistant on private HTTPS checks status anywhere and waits for confirmation when the path is unknown', browserOptions, async t => {
  const address = 'http://homeassistant.local:8123/'
  const checks = []
  const homeAssistant = (signal, remote, homeWifi) => {
    assert.equal(remote, true)
    checks.push(homeWifi)
    if (checks.length === 8) throw new Error('Controller restarting')
    return { version: '2026.5.2', checked: Date.now(), address: homeWifi ? address : undefined }
  }
  homeAssistant.available = isRemote => isRemote
  const { page, server, snapshot, grant, click } = await enrolledPage(t, { tailnet, homeAssistant })
  assert.equal(snapshot.homeAssistant, true)
  const card = page.locator('#home-assistant')
  const confirm = card.getByRole('button', { name: 'I’m on home Wi-Fi · Show links' })
  const links = card.getByRole('link')
  await page.setViewportSize({ width: 320, height: 720 })
  await card.getByText(/Core 2026\.5\.2/).waitFor()
  await confirm.waitFor()
  assert.match(await confirm.ariaSnapshot(), /home Wi-Fi/)
  assert.match(await card.innerText(), /HTTP links could open the wrong device/)
  assert.match(await card.innerText(), /Tailscale · Home network unconfirmed/)
  assert.equal(await links.count(), 0)
  assert.doesNotMatch(await page.content(), /homeassistant\.local/)
  assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  const send = (origin, fields) => forward(server, new URL(remote).host, '/home-assistant', JSON.stringify({ grant, action: 'status', ...fields }), origin)
  assert.equal((await send('http://localhost:8765', { homeWifi: true })).status, 403)
  for (const fields of [{ homeWifi: false }, { homeWifi: 'true' }, { homeWifi: 1 },
    { homeWifi: true, host: 'example.org' }, { homeWifi: true, action: 'run' }]) {
    assert.equal((await send(remote, fields)).status, 400)
  }
  const result = await send(remote)
  assert.equal(result.status, 200)
  assert.equal(result.headers['cache-control'], 'no-store')
  assert.deepEqual(Object.keys(JSON.parse(result.body)).sort(), ['checked', 'version'])
  await page.clock.install()
  await confirm.click()
  await links.first().waitFor()
  assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => [a.textContent, a.href, a.target, a.rel])), [
    ['Overview', `${address}lovelace/0`, '_blank', 'noopener noreferrer'],
    ['Automations', `${address}config/automation/dashboard`, '_blank', 'noopener noreferrer'],
    ['ESPHome', `${address}config/integrations/integration/esphome`, '_blank', 'noopener noreferrer'],
  ])
  assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  assert.deepEqual(checks, [false, false, true])
  await page.clock.fastForward(121000)
  await confirm.waitFor()
  assert.equal(await links.count(), 0)
  await confirm.click()
  await links.first().waitFor()
  await click('Refresh Home Assistant')
  await confirm.waitFor()
  assert.equal(await links.count(), 0)
  await confirm.click()
  await links.first().waitFor()
  await visibility(page, true)
  assert.doesNotMatch(await page.content(), /homeassistant\.local|2026\.5\.2\b/)
  await visibility(page, false)
  await confirm.waitFor()
  assert.deepEqual(checks, [false, false, true, true, false, true, false])
  await confirm.click()
  await card.getByText(/refresh after it restarts/).waitFor()
  assert.equal(await links.count(), 0)
  assert.doesNotMatch(await page.content(), /homeassistant\.local|2026\.5\.2\b|Controller restarting/)
  await click('Refresh Home Assistant')
  await confirm.waitFor()
  assert.equal(await links.count(), 0)
  await confirm.click()
  await links.first().waitFor()
  const locked = page.waitForResponse(res => res.url() === remote + '/lock')
  await click('Lock')
  await locked
  assert.equal((await send(remote, { homeWifi: true })).status, 403)
  assert.doesNotMatch(await page.content(), /homeassistant\.local|2026\.5\.2\b/)
  assert.deepEqual(checks.slice(7), [true, false, true])
  await page.unrouteAll({ behavior: 'wait' })
})

test('Home Hub on private HTTPS shares both remotes, traffic and indoor history with independent grants', browserOptions, async t => {
  const commands = [], views = []
  const run = async ({ action }, signal, stream, target) => {
    commands.push([target, action])
    return { remote: { features: ['KEY'], app: `fixture.${target}` } }
  }
  const projector = projectorSource(run)
  const homatics = homaticsSource({
    run, resolve: async () => [{ address: '192.168.0.42' }],
    readConfig: () => ({ target: 'homatics', host: '192.168.0.42', peer: 'a'.repeat(64), receiver: '11111111-aaaa-bbbb-cccc-222222222222' }),
  })
  const networkDevices = () => ({ checked: Date.now(), devices: [] })
  networkDevices.lan = { wifi: address => {
    assert.equal(address, '192.168.0.42')
    const checked = Date.now()
    return { checked, client: { received: '6000000', sent: '900000',
      interval: { received: '5000000', sent: '25000', start: checked - 40000 } } }
  } }
  const airthings = view => {
    views.push(view)
    const checked = Date.now()
    const rows = [{ time: checked - 330000, co2: 625 }, { time: checked - 30000, co2: 710 }]
    return { checked, stale: false, rows: view === 'latest' ? rows.slice(-1) : rows }
  }
  const sources = { projector, homatics, networkDevices, airthings }
  const local = await enrolledPage(t, sources)
  const { page, click, grant, snapshot, server } = await enrolledPage(t, { tailnet, ...sources })
  for (const key of Object.keys(sources)) assert.deepEqual(snapshot[key], local.snapshot[key], key)
  assert.doesNotMatch(JSON.stringify(snapshot), /710 ppm|fixture\.homatics|11111111-aaaa/)
  const send = (path, input, origin = remote) => forward(server, new URL(remote).host, path, JSON.stringify(input), origin)
  const board = page.locator('#house-board')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(remote + '/#house')
  await board.getByText('710 ppm').waitFor()
  await local.page.locator('#house-board').getByText('710 ppm').waitFor()
  assert.ok(views.every(view => view === 'latest'))
  const routes = [['/projector', { action: 'status' }], ['/homatics', { action: 'status' }],
    ['/homatics', { action: 'traffic' }], ['/indoor-air', {}]]
  for (const [path, input] of routes) {
    assert.equal((await send(path, { ...input, grant: local.grant })).status, 403)
    assert.equal((await post(local.origin, path, { ...input, grant })).status, 403)
    assert.equal((await send(path, { ...input, grant }, local.origin)).status, 403)
  }
  assert.equal((await send('/homatics', { grant, action: 'TV_INPUT', confirm: true })).status, 400)
  assert.equal((await send('/projector', { grant, action: 'POWER' })).status, 400)
  assert.deepEqual(commands, [])
  await board.getByRole('button', { name: /CO₂/ }).click()
  await page.locator('#indoor-air').getByText(/Low 625 ppm · High 710 ppm/).waitFor()
  assert.equal(views.at(-1), undefined)
  await click('Close indoor air')
  await board.getByRole('button', { name: 'Homatics Wi-Fi' }).click()
  await page.locator('#homatics').getByText('1 Mbps').waitFor()
  await page.locator('#homatics').getByText('fixture.homatics').waitFor()
  await click('Remote')
  await click('OK')
  await page.locator('#homatics').getByText(/Sent at/).waitFor()
  await click('Close Homatics')
  await board.getByRole('button', { name: 'Projector remote' }).click()
  await page.locator('#projector').getByText('fixture.projector').waitFor()
  await click('Back')
  await page.locator('#projector').getByText(/Sent at/).waitFor()
  await click('Close projector')
  assert.deepEqual(commands, [['homatics', 'status'], ['homatics', 'DPAD_CENTER'], ['projector', 'status'], ['projector', 'BACK']])
  const locked = page.waitForResponse(res => res.url() === remote + '/lock')
  await click('Lock')
  assert.equal((await locked).status(), 204)
  for (const [path, input] of routes) assert.equal((await send(path, { ...input, grant })).status, 403)
  assert.equal((await post(local.origin, '/check', { grant: local.grant })).status, 204)
  assert.doesNotMatch(await page.content(), /710 ppm|fixture\.homatics|fixture\.projector/)
  await page.unrouteAll({ behavior: 'wait' })
})

test('Finance on private HTTPS uses only the configured reader after unlock', browserOptions, async t => {
  const reads = []
  let setup = true, remoteEditor = true
  const finance = (month, signal, span, isRemote) => {
    assert.equal(isRemote, true)
    reads.push([month, span])
    if (setup) return { today: '2026-01-09', setup: true, remoteEditor }
    return { checked: Date.now(), today: '2026-01-09', start: '2026-01-01', end: '2026-01-09',
      remoteEditor, assets: 1200, liabilities: 0, netWorth: 1200, income: 0, spending: 0, transactions: [],
      accounts: [{ name: 'Example savings', type: 'depository', balance: 1200, liability: false }] }
  }
  const { server, page, grant, snapshot } = await enrolledPage(t, { tailnet, finance })
  assert.ok(snapshot.finance)
  assert.doesNotMatch(JSON.stringify(snapshot), /Example savings/)
  const read = (input, origin = remote) => forward(server, new URL(remote).host, '/finance', JSON.stringify(input), origin)
  assert.equal((await read({ month: 0 })).status, 403)
  assert.equal((await read({ grant, month: 0 }, 'http://localhost:8765')).status, 403)
  assert.equal((await read({ grant, month: 0, key: 'untrusted' })).status, 400)
  assert.deepEqual(reads, [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#open-finance').click()
  await page.locator('#finance-setup').waitFor()
  const editor = page.locator('#finance-editor')
  assert(await editor.isVisible())
  assert.equal(await editor.getAttribute('href'), `https://${tailnet}:8767/`)
  assert.equal(await editor.getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await editor.getAttribute('target'), '_blank')
  assert(await page.locator('#finance-body').isHidden())
  assert(await page.locator('#finance-retirement').isVisible())
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(reads, [[0, 1]])
  setup = false
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-accounts').getByText('Example savings').waitFor()
  assert(await editor.isVisible())
  assert.equal(await editor.getAttribute('href'), `https://${tailnet}:8767/`)
  assert.deepEqual(reads, [[0, 1], [0, 1]])
  remoteEditor = false
  await page.locator('#finance-refresh').click()
  await page.locator('#finance-accounts').getByText('Example savings').waitFor()
  assert(await editor.isHidden())
  assert.equal(await editor.getAttribute('href'), null)
  const locked = page.waitForResponse(res => res.url() === remote + '/lock')
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  assert.equal((await locked).status(), 204)
  await page.locator('#workspace').waitFor({ state: 'detached' })
  assert.doesNotMatch(await page.content(), /Example savings/)
  assert.equal((await read({ grant, month: 0 })).status, 403)
  // Let in-flight poster requests drain before the loopback server closes.
  await page.unrouteAll({ behavior: 'wait' })
})

test('the HTTPS hostname can enroll and unlock with its own passkey and hides unconfigured sources', browserOptions, async t => {
  const { server, origin, launcher } = await fixture(t, { tailnet })
  const page = await withAuthenticator(t)
  await simulateProxy(page, server)
  await page.goto(pathToFileURL(launcher).href, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/')
  const begin = page.waitForResponse(response => response.url() === origin + '/auth/begin')
  await page.getByRole('button', { name: 'Create passkey' }).click()
  assert.equal((await (await begin).json()).rp.id, tailnet)
  const signed = page.waitForResponse(response => response.url() === origin + '/auth/finish'
    && !!response.request().postDataJSON().credential?.response?.signature)
  await page.getByRole('button', { name: 'Unlock with passkey' }).click()
  const { grant, idle, projector, homatics, airthings, finance, knowledge } = await (await signed).json()
  assert.equal(knowledge, false)
  assert.equal((await forward(server, new URL(remote).host, '/knowledge', JSON.stringify({ grant, action: 'load' }), remote)).status, 404)
  assert.equal(finance, false)
  assert.equal((await forward(server, new URL(remote).host, '/finance', JSON.stringify({ grant, month: 0 }), remote)).status, 404)
  assert.equal(projector, undefined)
  assert.equal(homatics, undefined)
  assert.equal(airthings, undefined)
  assert.equal((await forward(server, new URL(remote).host, '/indoor-air', JSON.stringify({ grant }), remote)).status, 404)
  for (const action of ['status', 'traffic', 'HOME']) {
    assert.equal((await forward(server, new URL(remote).host, '/homatics', JSON.stringify({ grant, action }), remote)).status, 404)
  }
  assert.equal((await forward(server, new URL(remote).host, '/projector', JSON.stringify({ grant, action: 'status' }), remote)).status, 404)
  await page.getByRole('link', { name: 'Milestones', exact: true }).waitFor()
  await page.getByText('Private tailnet', { exact: true }).last().waitFor()
  assert(await page.locator('#home-finance').isHidden())
  assert(await page.locator('#open-finance').isHidden())
  // Finish forwarding all the image requests before expiring the grant
  // and tearing down the proxy, including the Mac-rendered posters.
  await page.waitForFunction(() => {
    const posters = [...document.querySelectorAll('#cards a.tile img')]
    return posters.length === 11 && posters.every(image => image.naturalWidth > 0)
  })
  const later = Date.now() + idle + 1
  t.mock.method(Date, 'now', () => later)
  const stale = await forward(server, new URL(remote).host, '/preview', JSON.stringify({ grant, id: 'bijou:icon' }), remote)
  assert.equal(stale.status, 403)
})
