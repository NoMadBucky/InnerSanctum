import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chmodSync, linkSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { canonFixture, ifd1, jpeg, large } from './canon-fixture.mjs'
import { updatePreferences } from './preferences.mjs'
import { photoMetadata } from './public/photo-metadata.js'
import { synologySource } from './synology.mjs'

const address = 'https://photos.local:5001/'
const ok = data => Response.json({ success: true, data })
const denied = code => Response.json({ success: false, error: { code, detail: 'private error' } })
const tab = () => ({ controller: new AbortController() })
const env = (url, account = 'sample account', password = 'a #b+c&d=e') => `SYNOLOGY_DSM_URL=${url}
SYNOLOGY_DSM_ACCOUNT='${account}'
SYNOLOGY_DSM_PASSWORD='${password}'
SYNOLOGY_DSM_DEVICE_ID='private-device'
OTHER_SERVICE=other-secret
`
function setup(t, reply, { nas = address, peerFor, account, password } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sanctum-photos-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, '.env')
  writeFileSync(file, env(nas, account, password), { mode: 0o600 })
  let revision = 0
  function shortcut(nas) {
    assert.equal(updatePreferences(dir, { action: 'nas', revision: revision++, nas }, new Set(), { confirmedHTTP: nas }).status, 200)
  }
  shortcut(nas)
  const calls = []
  const transport = async (url, options) => {
    const params = Object.fromEntries(options.body)
    calls.push({ url, ...options, body: params })
    return reply?.(params, options.signal, options) ?? (params.method === 'login'
      ? ok({ sid: 'private-id', synotoken: 'private-token' }) : ok({}))
  }
  const source = synologySource(dir, { file, transport, peerFor })
  const first = tab()
  const send = (input, owner = first, signal = owner.controller.signal, station) => source.request(input, owner, signal, station)
  const connect = () => send({ action: 'connect', address: nas })
  return { calls, send, connect, source, first, file, shortcut }
}

test('DSM sign-in requires an owner-only unlinked file and an exact shortcut match', async t => {
  const { calls, file, shortcut, send, connect } = setup(t)
  const configured = async () => (await send({ action: 'status' })).configured
  assert.equal(await configured(), true)
  assert.deepEqual(await send({ action: 'connect', address: 'https://other.local/' }), { error: 'changed' })
  chmodSync(file, 0o644)
  assert.equal(await configured(), false)
  chmodSync(file, 0o600)
  linkSync(file, file + '.link')
  assert.equal(await configured(), false)
  rmSync(file)
  symlinkSync(file + '.link', file)
  assert.equal(await configured(), false)
  rmSync(file)
  assert.deepEqual(await connect(), { error: 'setup' })
  writeFileSync(file, env(address), { mode: 0o600 })
  shortcut('https://other.local:5001/')
  assert.deepEqual(await send({ action: 'connect', address: 'https://other.local:5001/' }), { error: 'setup' })
  shortcut(address + 'files')
  assert.equal(await configured(), false)
  assert.equal(calls.length, 0)
})

test('a confirmed HTTP shortcut still needs a live Tailscale peer before credentials leave the Mac', async t => {
  const nas = 'http://100.101.102.103:5000/'
  let online = false, ip
  const { calls, connect } = setup(t, null, { nas, async peerFor(host) { ip = host; return online && 'peer-id' } })
  assert.deepEqual(await connect(), { error: 'tailnet' })
  assert.equal(ip, '100.101.102.103')
  assert.equal(calls.length, 0)
  online = true
  assert.ok((await connect()).connection)
  assert.equal(calls[0].url, nas + 'webapi/entry.cgi')
})

test('Photos encodes a fixed read vocabulary, scopes references to one tab and retains invited album context', async t => {
  const image = Buffer.from([255, 216, 255, 20, 30])
  const { calls, connect, send, first } = setup(t, ({ api, method }) => {
    if (api.endsWith('Thumbnail')) return new Response(image)
    if (method === 'list_shared_with_me_album') return ok({ list: [{ id: 19, passphrase: 'private-share', name: 'Trip' }] })
    if (method === 'get_exif') return ok({ list: [{ id: 31, exif: { cameraModel: 'Sample', iso: 200, extra: 'private-data' } }] })
    if (method === 'count') return denied(105)
    if (api.endsWith('Browse.Item') || api.endsWith('Search.Search')) {
      return ok({ list: [{
        id: 31, filename: 'One.jpg', owner_user_id: 'private-owner', type: 'photo', path: 'private-folder',
        additional: {
          thumbnail: { unit_id: 93, cache_key: 'private-cache' }, resolution: { width: 5, height: 2 },
          tag: [{ name: 'Trip' }], address: { city: 'Honolulu' },
        },
      }] })
    }
    if (api.endsWith('Browse.RecentlyAdded')) return ok({ list: [] })
    if (method === 'list') return ok({ list: [{ id: 22, name: 'Example', item_count: 1 }] })
  })
  const { connection } = await connect()
  assert.ok(connection)
  const login = calls[0]
  assert.equal(login.body.account, 'sample account')
  assert.equal(login.body.passwd, 'a #b+c&d=e')
  assert.equal(login.body.device_id, 'private-device')
  assert.equal(login.body.enable_device_token, undefined)
  assert.equal(login.body.otp_code, undefined)
  assert.doesNotMatch(JSON.stringify(login), /other-secret/)
  const other = tab()
  const ask = (params, owner) => send({ connection, ...params }, owner)
  const browse = (view, options) => ask({ action: 'browse', view, space: 'personal', ...options })
  const invited = await browse('invited')
  const shared = await browse('invited', { id: invited.collections[0].id })
  assert.equal(calls.at(-1).body.passphrase, '"private-share"')
  const item = shared.items[0]
  assert.equal(item.dimensions, '5 × 2')
  assert.equal(item.location, 'Honolulu')
  assert.deepEqual(item.tags, ['Trip'])
  const preview = { action: 'preview', id: item.id, size: 'xl' }
  assert.deepEqual(await ask(preview), { type: 'image/jpeg', content: image })
  assert.deepEqual(calls.at(-1).body, {
    method: 'get', api: 'SYNO.Foto.Thumbnail', version: '2', type: '"unit"', size: '"xl"',
    id: '93', cache_key: '"private-cache"', passphrase: '"private-share"',
  })
  const details = await ask({ action: 'details', id: item.id })
  assert.deepEqual(details.fields, [['camera model', 'Sample'], ['iso', '200']])
  assert.equal(calls.at(-1).body.id, '[31]')
  assert.doesNotMatch(JSON.stringify([invited, shared, details, await send({ action: 'status' })]), /private-|sample account|other-secret/)
  const before = calls.length
  assert.equal((await ask(preview, other)).error, 'stale')
  assert.equal((await ask({ ...preview, id: '31' })).error, 'stale')
  assert.equal((await ask({ ...preview, size: 'original' })).error, 'invalid')
  assert.equal((await browse('folders', { id: invited.collections[0].id })).error, 'invalid')
  assert.equal((await browse('invited', { space: 'shared' })).error, 'invalid')
  assert.equal((await browse('timeline', { offset: -1 })).error, 'invalid')
  assert.equal((await browse('search', { query: '  ' })).error, 'invalid')
  for (const action of ['upload', 'set', 'delete', 'update', 'get', 'login']) {
    assert.equal((await ask({ action, id: item.id })).error, 'invalid')
  }
  assert.equal(calls.length, before)
  const query = 'keyword &method=delete'
  await browse('search', { query, space: 'shared', offset: 24, api: 'SYNO.FileStation', method: 'delete', limit: 500 })
  const search = calls.at(-1).body
  assert.equal(search.api, 'SYNO.FotoTeam.Search.Search')
  assert.equal(search.method, 'list_item')
  assert.equal(search.keyword, JSON.stringify(query))
  assert.equal(search.offset, '24')
  assert.equal(search.limit, '25')
  assert.equal((await browse('timeline')).items.length, 1)
  assert.deepEqual((await browse('recent')).items, [])
  for (const [view, filter] of Object.entries({
    albums: 'album_id', folders: 'folder_id', places: 'geocoding_id', people: 'person_id',
    tags: 'general_tag_id', subjects: 'concept_id',
  })) {
    const group = (await browse(view)).collections[0]
    assert.equal((await browse(view, { id: group.id })).items.length, 1)
    assert.equal(calls.at(-1).body[filter], '22')
  }
  for (const call of calls.slice(1)) {
    assert.equal(call.url, address + 'webapi/entry.cgi')
    assert.equal(call.method, 'POST')
    assert.equal(call.redirect, 'error')
    assert.equal(call.credentials, 'omit')
    assert.equal(call.headers.Cookie, 'id=private-id')
    assert.equal(call.headers['X-SYNO-TOKEN'], 'private-token')
    assert.doesNotMatch(JSON.stringify(call.body), /private-device|sample account|passwd|other-secret/)
  }
  first.controller.abort()
  assert.equal((await send({ action: 'status' }, other)).connection, connection)
  other.controller.abort()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls.at(-1).body.method, 'logout')
  assert.equal((await send({ action: 'status' }, tab())).connection, '')
})

test('a cancelled sign-in logs out its late DSM session and does not replace another connection', async t => {
  let complete
  const { calls, connect, first, send } = setup(t, ({ method }) => {
    if (method === 'login') return new Promise(resolve => { complete = resolve })
  })
  const pending = connect()
  assert.equal((await connect()).error, 'busy')
  first.controller.abort()
  complete(ok({ sid: 'temporary' }))
  assert.equal((await pending).error, 'changed')
  assert.equal((await send({ action: 'status' }, tab())).connection, '')
  assert.deepEqual(calls.map(c => c.body.method), ['login', 'logout'])
})

test('Home reads only three thumbnail references and counts; failed automatic logins stay paused until submission', async t => {
  const { calls, connect, send } = setup(t, ({ method, otp_code }) => {
    if (method === 'login' && !otp_code) return denied(403)
    if (method === 'count') return ok({ count: 101 })
    if (method === 'list') return ok({ list: Array.from({ length: 4 }, (_, id) => ({
      id, filename: 'private-name', additional: { thumbnail: { cache_key: 'private-key' } },
    })) })
  })
  const auto = { action: 'connect', address, automatic: true }
  assert.equal((await send(auto)).error, 'otp')
  assert.equal((await send(auto)).error, 'otp')
  assert.equal(calls.length, 1)
  const { connection } = await send({ ...auto, automatic: false, otp: '123456' })
  const request = { action: 'highlights', connection, space: 'shared', view: 'timeline' }
  const result = await send(request)
  assert.equal(result.items.length, 3)
  assert.equal(result.total, 101)
  assert.doesNotMatch(JSON.stringify(result), /private-|filename|tags|dimensions/)
  assert.equal(calls.at(-2).body.additional, '["thumbnail"]')
  assert.equal(calls.at(-2).body.limit, '3')
  assert.equal((await send({ ...request, view: 'search' })).error, 'invalid')
  await send({ action: 'disconnect', connection })
  assert.equal((await send(auto)).error, 'ended')
  assert.equal(calls.at(-1).body.method, 'logout')
  assert.equal((await connect()).error, 'otp')
})

test('File Station accepts only previously listed children and verifies a single bounded file before transfer', async t => {
  const root = { name: 'Archive', isdir: true, path: '/Archive' }
  const child = name => ({ name, path: `${root.path}/${name}`, isdir: false,
    additional: { time: { mtime: 123 }, size: 3, real_path: 'private-mount', owner: 'private-owner' } })
  const file = child('Image & print.jpg')
  const items = [file, { ...child('Big'), additional: { size: 35 * 1024 * 1024, time: { mtime: 12 } } }, child('OKF'), child('.env'),
    child('..'), child('a/b'), { ...child('other'), path: '/Elsewhere/other' }, { ...child('link'), islink: true }]
  let current = file, bytes = 'abc', attachment = true
  const { calls, connect, send, first } = setup(t, ({ api, method }) => {
    if (method === 'list_share') return ok({ shares: [root], offset: 0, total: 1 })
    if (method === 'list') return ok({ files: items, offset: 0, total: 51 })
    if (method === 'getinfo') return ok({ files: [current] })
    if (api === 'SYNO.FileStation.Download') return attachment ? new Response(bytes, { headers: {
      'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename=example',
    } }) : denied(407)
  })
  const { connection } = await connect()
  const ask = (fields, owner = first) => send({ connection, ...fields }, owner, owner.controller.signal, true)
  const list = { action: 'list' }
  const { id } = (await ask(list)).items[0]
  const filter = '*.jpg,*.tif&method=delete'
  const page = await ask({ ...list, id, filter, folder_path: '/Another', api: 'Delete', method: 'delete' })
  assert.equal(page.items.length, 2)
  assert.ok(page.more && page.items[0].downloadable && !page.items[1].downloadable)
  assert.deepEqual(page.items.map(i => i.renderable), [true, false])
  assert.doesNotMatch(JSON.stringify(page), /private-|\.env|\/Archive|Elsewhere/)
  const params = calls.at(-1).body
  assert.equal(params.folder_path, '"/Archive"')
  assert.equal(params.pattern, JSON.stringify(filter))
  assert.equal(params.api, 'SYNO.FileStation.List')
  assert.equal(params.method, 'list')
  const download = { action: 'download', id: page.items[0].id, path: '/Another' }
  const render = { ...download, action: 'render' }
  const before = calls.length
  for (const action of ['delete', 'copy', 'rename', 'upload', 'start', 'preview', 'browse']) {
    assert.equal((await ask({ action, id })).error, 'invalid')
  }
  assert.equal((await ask({ ...list, offset: -48 })).error, 'invalid')
  assert.equal((await ask({ ...list, id, filter: '../' })).error, 'invalid')
  assert.equal((await ask({ ...list, id: '/Archive' })).error, 'stale')
  assert.equal((await ask({ ...list, id: download.id })).error, 'invalid')
  assert.equal((await ask({ ...download, id })).error, 'invalid')
  assert.equal((await ask({ ...download, id: page.items[1].id })).error, 'large')
  assert.equal((await ask(download, tab())).error, 'stale')
  assert.equal((await ask(render, tab())).error, 'stale')
  assert.equal((await ask({ ...render, id: page.items[1].id })).error, 'large')
  assert.equal((await ask({ ...render, id })).error, 'invalid')
  assert.equal((await send({ ...render, connection })).error, 'stale')
  assert.equal((await send({ ...download, connection })).error, 'stale')
  assert.equal(calls.length, before)
  current = { ...file, additional: { size: 3, time: { mtime: 124 } } }
  assert.equal((await ask(download)).error, 'stale')
  assert.equal((await ask(render)).error, 'stale')
  assert.equal(calls.at(-1).body.method, 'getinfo')
  current = file
  assert.equal((await ask(download)).content.toString(), 'abc')
  assert.equal(calls.at(-1).body.path, JSON.stringify([file.path]))
  assert.equal(calls.at(-1).body.mode, '"download"')
  bytes = 'changed'
  assert.equal((await ask(download)).error, 'stale')
  assert.deepEqual(await ask(render), { error: 'stale' })
  attachment = false
  assert.deepEqual(await ask(download), { error: 'permission' })
  assert.deepEqual(await ask(render), { error: 'permission' })
  await send({ action: 'disconnect', connection })
  assert.equal((await ask(download)).error, 'changed')
})

function reviewKeys(page) {
  const keys = [page, ...page.items].map(row => row.reviewKey)
  for (const key of keys) assert.match(key, /^[a-f0-9]{64}$/)
  return keys
}

test('Review keys survive new sessions and missing metadata, separated by NAS, account, provider and space', async t => {
  async function scan(options) {
    const { connect, send, first } = setup(t, ({ method, api }) => {
      if (method === 'list_share') return ok({ shares: [{ name: 'A', path: '/A', isdir: true }], total: 1, offset: 0 })
      if (api === 'SYNO.FileStation.List') return ok({ files: [{ name: 'B', path: '/A/B', isdir: false }], total: 1, offset: 0 })
      if (method === 'list') return ok({ list: [{ id: 0 }] })
    }, options)
    const { connection } = await connect()
    const list = id => send({ action: 'list', connection, review: true, id }, first, first.controller.signal, true)
    const photos = space => send({ action: 'browse', connection, review: true, view: 'timeline', space })
    const root = await list()
    const share = await list(root.items[0].id)
    assert.equal(root.items[0].reviewKey, share.reviewKey)
    return [root.reviewKey, ...reviewKeys(share), ...reviewKeys(await photos('personal')), ...reviewKeys(await photos('shared'))]
  }
  const keys = await scan()
  assert.equal(new Set(keys).size, 7)
  assert.deepEqual(await scan({ password: 'rotated' }), keys)
  for (const options of [{ account: 'different' }, { nas: 'https://other.local:5001/' }]) {
    assert.ok((await scan(options)).every(key => !keys.includes(key)))
  }
})

test('A passive connection check only reports the current connection to an attached grant', async t => {
  const { first, source, connect, calls, send } = setup(t)
  const other = tab()
  assert.equal(source.connection(first), undefined)
  const { connection } = await connect()
  assert.ok(connection)
  assert.equal(source.connection(first), connection)
  assert.equal(source.connection(other), undefined)
  assert.equal(calls.length, 1)
  await send({ action: 'status' }, other)
  assert.equal(source.connection(other), connection)
  first.controller.abort()
  assert.equal(source.connection(first), undefined)
  assert.equal(calls.length, 1)
  await send({ action: 'disconnect', connection }, other)
  assert.equal(source.connection(other), undefined)
  assert.equal(calls.length, 2)
})

test('File Station keeps the current folder and its ancestors usable past 2,048 listed children', async t => {
  const dir = (name, parent = '') => ({ isdir: true, name, path: `${parent}/${name}` })
  const { send, connect, first } = setup(t, ({ method, offset, folder_path }) => {
    if (method === 'list_share') return ok({ offset: 0, total: 1, shares: [dir('Rolls')] })
    if (method !== 'list') return
    if (JSON.parse(folder_path) === '/Rolls') return ok({ offset: 0, total: 1, files: [dir('Trip', '/Rolls')] })
    const files = Array.from({ length: 48 }, (_, n) => ({ ...dir(`${Number(offset) + n}.jpg`, '/Rolls/Trip'), isdir: false }))
    return ok({ offset: Number(offset), total: 4800, files })
  })
  const { connection } = await connect()
  const list = (id, offset = 0) => send({ action: 'list', review: true, connection, id, offset }, first, undefined, true)
  const share = (await list()).items[0]
  const folder = (await list(share.id)).items[0]
  const firstImage = (await list(folder.id)).items[0]
  for (let i = 1; i < 50; i++) {
    const page = await list(folder.id, i * 48)
    assert.equal(page.reviewKey, folder.reviewKey)
    assert.equal(page.items.length, 48)
  }
  assert.equal((await list(share.id)).items[0].reviewKey, folder.reviewKey)
  assert.equal((await list(firstImage.id)).error, 'stale')
})

test('Photos review keys are opt-in timeline output and track observed item versions', async t => {
  const photo = { id: 31, filename: 'One.jpg', time: 0, filesize: 0, path: 'private-path',
    additional: { thumbnail: { unit_id: 93, cache_key: 'private-cache' } } }
  let row = photo
  const { calls, connect, send } = setup(t, ({ method }) => {
    if (method === 'list' || method === 'list_item') return ok({ list: [row, { filename: 'unlisted' }] })
    if (method === 'count') return denied(105)
  })
  const { connection } = await connect()
  const browse = options => send({ connection, action: 'browse', view: 'timeline', space: 'personal', ...options })
  const plain = await browse()
  const page = await browse({ review: true })
  const [space, item] = reviewKeys(page)
  assert.doesNotMatch(JSON.stringify(plain), /reviewKey/)
  assert.equal(page.items.length, 1)
  assert.notEqual(page.items[0].id, plain.items[0].id)
  assert.doesNotMatch(JSON.stringify(page), /private-|unlisted|sample account|photos\.local|"id":31|unit_id|cache_key/)
  assert.deepEqual(calls.map(c => c.body.method), ['login', 'list', 'count', 'list', 'count'])
  assert.deepEqual(calls.slice(1, 3).map(c => c.body), calls.slice(3).map(c => c.body))
  assert.deepEqual(await browse({ action: 'preview', size: 'sm', id: item }), { error: 'stale' })
  assert.deepEqual(await browse({ id: space }), { error: 'stale' })
  assert.equal(calls.length, 5)
  assert.deepEqual(reviewKeys(await browse({ review: true, offset: 24 })), [space, item])
  for (const options of [{ review: 'true' }, { action: 'highlights' }, { view: 'recent' }, { view: 'folders' },
    { view: 'search', query: 'One' }]) {
    const result = await browse({ review: true, ...options })
    assert.ok(!result.error)
    assert.doesNotMatch(JSON.stringify(result), /reviewKey/)
  }
  for (const change of [{ id: 32 }, { filename: ' One.jpg' }, { time: 1 }, { filesize: 1 }, { time: undefined },
    { filesize: undefined }, { additional: { thumbnail: { unit_id: 93, cache_key: 'new-cache' } } }]) {
    row = { ...photo, ...change }
    const [root, replacement] = reviewKeys(await browse({ review: true }))
    assert.equal(root, space)
    assert.notEqual(replacement, item)
  }
  row = {}
  assert.deepEqual(reviewKeys(await browse({ review: true })), [space])
})

test('File Station review keys follow exact paths, ignore folder times and never grant reads', async t => {
  let additional = { size: 0, time: { mtime: 0 } }
  const { calls, connect, send, first } = setup(t, ({ method, folder_path, offset }) => {
    if (method === 'list_share') return ok({ shares: [{ name: 'A', path: '/A', isdir: true }], total: 1, offset: 0 })
    if (method === 'list') {
      if (offset === '48') return ok({ files: [], total: 3, offset: 48 })
      const parent = JSON.parse(folder_path)
      const files = ['Folder', 'One.jpg', '.hidden'].map(name => ({
        name, path: `${parent}/${name}`, isdir: name === 'Folder', additional,
      }))
      return ok({ files, total: files.length, offset: 0 })
    }
  })
  const { connection } = await connect()
  const ask = options => send({ connection, action: 'list', ...options }, first, first.controller.signal, true)
  const root = await ask({ review: true })
  const [station, share] = reviewKeys(root)
  const { id } = root.items[0]
  const plain = await ask({ id })
  const page = await ask({ id, review: true })
  const [parent, folder, file] = reviewKeys(page)
  assert.equal(parent, share)
  assert.equal(new Set([station, parent, folder, file]).size, 4)
  assert.equal(page.skipped, 1)
  assert.doesNotMatch(JSON.stringify([root, page]), /\/A|hidden|sample account|photos\.local/)
  assert.doesNotMatch(JSON.stringify(plain), /reviewKey/)
  assert.deepEqual(calls.map(c => c.body.method), ['login', 'list_share', 'list', 'list'])
  assert.deepEqual(calls[2].body, calls[3].body)
  assert.deepEqual(await ask({ id: folder }), { error: 'stale' })
  assert.deepEqual(await ask({ action: 'download', id: file }), { error: 'stale' })
  assert.equal(calls.length, 4)
  assert.doesNotMatch(JSON.stringify(await ask({ review: 1 })), /reviewKey/)
  const child = await ask({ id: page.items[0].id, review: true })
  assert.equal(child.reviewKey, folder)
  assert.notEqual(child.items[1].reviewKey, file)
  assert.deepEqual(reviewKeys(await ask({ id, filter: '*', review: true })), [parent, folder, file])
  assert.deepEqual(reviewKeys(await ask({ id, offset: 48, review: true })), [parent])
  for (const version of [{ size: 1, time: { mtime: 0 } }, { size: 0, time: { mtime: 1 } }, { size: 0 }, { time: { mtime: 0 } }]) {
    additional = version
    const [location, subfolder, replacement] = reviewKeys(await ask({ id, review: true }))
    assert.equal(location, parent)
    assert.equal(subfolder, folder)
    assert.notEqual(replacement, file)
  }
})

test('Studio rejects non-images, library internals and concurrent reads; abort discards a late transfer', async t => {
  const root = { name: 'Trial', isdir: true, path: '/Trial' }
  const child = (name, parent = root) => ({ name, path: `${parent.path}/${name}`, isdir: false,
    additional: { size: 3, time: { mtime: 1 } } })
  const folder = { ...child('Test.photoslibrary'), isdir: true }
  const photo = child('print.jpg')
  const pending = Promise.withResolvers()
  const started = Promise.withResolvers()
  const { send, connect, calls, first } = setup(t, ({ method, folder_path }) => {
    if (method === 'list_share') return ok({ shares: [root], offset: 0, total: 1 })
    if (method === 'list') {
      const files = JSON.parse(folder_path) === folder.path ? [child('thumb.jpg', folder)]
        : [folder, photo, child('notes.txt'), child('clip.mov'), child('print.xmp'), { ...child('empty.jpg'), additional: { size: 0, time: { mtime: 1 } } }]
      return ok({ files, total: files.length, offset: 0 })
    }
    if (method === 'getinfo') return ok({ files: [photo] })
    if (method === 'download') {
      started.resolve()
      return pending.promise
    }
  })
  const { connection } = await connect()
  const ask = (action, id, signal) => send({ connection, action, id }, first, signal, true)
  const share = (await ask('list')).items[0]
  const [pkg, image, ...excluded] = (await ask('list', share.id)).items
  excluded.push(...(await ask('list', pkg.id)).items)
  const initial = calls.length
  for (const row of excluded) {
    assert.equal(row.renderable, false)
    assert.deepEqual(await ask('render', row.id), { error: 'invalid' })
  }
  assert.equal(calls.length, initial)
  const job = new AbortController()
  const render = ask('render', image.id, job.signal)
  await started.promise
  assert.deepEqual(await ask('download', image.id), { error: 'busy' })
  assert.deepEqual(await ask('render', image.id), { error: 'busy' })
  job.abort()
  pending.resolve(new Response('abc', { headers: {
    'content-type': 'application/octet-stream', 'content-disposition': 'attachment',
  } }))
  assert.deepEqual(await render, { error: 'unavailable' })
  assert.equal(calls.filter(c => c.body.method === 'download').length, 1)
})

const attachment = { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="private.cr2"' }
const originalSize = 60 * 1024 * 1024
const tileLimit = 80 * 1024

async function cameraSetup(t, download, check = file => ok({ files: [file] })) {
  const root = { name: 'Trial', isdir: true, path: '/Trial' }
  const row = (name, size = originalSize) => ({ name, path: `${root.path}/${name}`, isdir: false, additional: { size, time: { mtime: 12 } } })
  const file = row('first.Cr2')
  const files = [file, row('Small.CR2', 15 * 1024 * 1024), row('Print.jpg', 10), row('Different.cr3'),
    row('Tiny.cr2', 4096), row('Oversized.cr2', 2 ** 32), { ...row('Unknown.cr2'), additional: { size: originalSize } }]
  const { first, calls, send, connect } = setup(t, ({ method }, signal, options) => {
    if (method === 'list_share') return ok({ shares: [root], offset: 0, total: 1 })
    if (method === 'list') return ok({ files, offset: 0, total: files.length })
    if (method === 'getinfo') return check(file)
    if (method === 'download') return download(signal, options)
  })
  const { connection } = await connect()
  const ask = (fields, owner = first) => send({ connection, ...fields }, owner, owner.controller.signal, true)
  const list = { action: 'list' }
  const share = (await ask(list)).items[0]
  const { items } = await ask({ ...list, id: share.id })
  const camera = (kind, extra, owner) => ask({ action: 'camera', id: items[0].id, kind, ...extra }, owner)
  return { camera, calls, items, ask, first }
}

test('File Station camera previews use listed CR2s, fixed ranges and a fresh check on each side',
  { skip: process.platform !== 'darwin' }, async t => {
    const { data } = canonFixture({ orientation: 6 })
    let partial = true, pulled = 0, closed = 0
    const { camera, calls, items, ask } = await cameraSetup(t, () => {
      const body = new ReadableStream({
        pull(controller) {
          if (pulled >= data.length) throw new Error('Read past JPEG')
          controller.enqueue(data.subarray(pulled, pulled + 1024))
          pulled += 1024
        },
        cancel() { closed++ },
      }, { highWaterMark: 0 })
      return new Response(body, partial ? { status: 206, headers: { ...attachment,
        'content-length': tileLimit, 'content-range': `bytes 0-${tileLimit - 1}/${originalSize}` } }
        : { headers: { ...attachment, 'content-length': originalSize } })
    })
    assert.deepEqual(items.map(row => row.camera), [true, true, false, false, false, false, false])
    assert.deepEqual(items.slice(0, 2).map(row => row.renderable), [false, true])
    const before = calls.length
    for (const { id } of items.slice(2)) assert.deepEqual(await camera('tile', { id }), { error: 'invalid' })
    for (const kind of [undefined, 'original', 'download']) assert.deepEqual(await camera(kind), { error: 'invalid' })
    assert.deepEqual(await camera('tile', {}, tab()), { error: 'stale' })
    assert.deepEqual(await ask({ action: 'download', id: items[0].id }), { error: 'large' })
    assert.equal(calls.length, before)
    const tile = await camera('tile', { path: '/Elsewhere', limit: originalSize, method: 'delete', range: 'bytes=0-' })
    assert.deepEqual(Object.keys(tile), ['jpeg', 'meta'])
    assert.equal(tile.meta.orientation, 6)
    assert.equal(pulled, 15 * 1024)
    assert.equal(closed, 1)
    partial = false
    pulled = 0
    const preview = await camera('preview')
    assert.equal(preview.type, 'image/jpeg')
    assert.deepEqual(preview.content, Buffer.from(tile.jpeg, 'base64'))
    assert.deepEqual(await photoMetadata(new Blob([preview.content])), { width: 8, height: 16 })
    assert.doesNotMatch(preview.content.toString('latin1'), /Private|\xff[\xe0-\xef\xfe]/)
    assert.equal(pulled, 27 * 1024)
    assert.equal(closed, 2)
    assert.deepEqual(calls.slice(before).map(c => c.body.method), ['getinfo', 'download', 'getinfo', 'getinfo', 'download', 'getinfo'])
    const transfers = calls.filter(c => c.body.method === 'download')
    assert.deepEqual(transfers.map(c => c.headers.Range), [tileLimit, large + jpeg().length].map(n => `bytes=0-${n - 1}`))
    for (const transfer of transfers) {
      assert.equal(transfer.redirect, 'error')
      assert.deepEqual(transfer.body, { api: 'SYNO.FileStation.Download', method: 'download', version: '2',
        path: '["/Trial/first.Cr2"]', mode: '"download"' })
    }
  })

test('Native fetch sends one identity encoding and closes an ignored range after the JPEG',
  { skip: process.platform !== 'darwin', timeout: 15000 }, async t => {
    const { data } = canonFixture()
    const closed = Promise.withResolvers()
    const server = createServer((request, response) => {
      request.resume()
      response.once('close', () => closed.resolve({ headers: request.headers, ended: response.writableEnded }))
      response.writeHead(200, { ...attachment, 'content-length': originalSize })
      response.write(data) // Leave the rest unsent until the client cancels.
    })
    t.after(() => { server.close(); server.closeAllConnections() })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = `http://127.0.0.1:${server.address().port}/webapi/entry.cgi`
    const { camera } = await cameraSetup(t, (_, options) => fetch(url, options))
    assert.ok((await camera('tile')).jpeg)
    const { headers, ended } = await closed.promise
    assert.equal(headers.range, 'bytes=0-81919')
    assert.equal(headers['accept-encoding'], 'identity')
    assert.equal(ended, false)
  })

test('A later thumbnail allows exactly one continuation after a complete first range',
  { skip: process.platform !== 'darwin' }, async t => {
    const { data } = canonFixture()
    const first = Buffer.alloc(tileLimit)
    data.copy(first)
    first.writeUInt32LE(120000, 38) // main strip
    first.writeUInt32LE(tileLimit + 8, ifd1 + 10)
    const rest = Buffer.concat([Buffer.alloc(8), jpeg()])
    const partial = (body, start, end) => new Response(body, { status: 206, headers: {
      ...attachment, 'content-length': end - start, 'content-range': `bytes ${start}-${end - 1}/${originalSize}`,
    } })
    let next
    const { camera, calls } = await cameraSetup(t, () => next.shift())
    const read = async second => {
      const at = calls.length
      next = [partial(first, 0, tileLimit), second]
      const result = await camera('tile')
      const ranges = calls.slice(at).filter(c => c.body.method === 'download').map(c => c.headers.Range)
      assert.deepEqual(ranges, ['bytes=0-81919', 'bytes=81920-655359'])
      return result
    }
    assert.ok((await read(partial(rest, tileLimit, 655360))).jpeg)
    assert.deepEqual(await read(partial(Buffer.alloc(0), tileLimit, 655360)), { error: 'decode' })
    assert.deepEqual(await read(denied(407)), { error: 'permission' })
    assert.deepEqual(await read(new Response(rest, { headers: { ...attachment, 'content-length': originalSize } })),
      { error: 'unavailable' })
    for (const bytes of [first.subarray(1), Buffer.concat([first, rest])]) {
      next = [partial(bytes, 0, tileLimit)]
      assert.deepEqual(await camera('tile'), { error: 'decode' })
    }
  })

test('Camera streaming rejects ambiguous responses, short bodies and denied transfers without a full retry', async t => {
  let response, cancels = 0
  const { camera, calls } = await cameraSetup(t, () => response)
  const range = `bytes 0-${tileLimit - 1}/${originalSize}`
  const cases = [
    [200, {}], [200, { 'content-length': 1 }], [200, { 'content-length': originalSize, 'content-range': range }],
    [200, { 'content-length': originalSize, 'content-type': 'text/html' }],
    [200, { 'content-type': 'application/json' }],
    [206, { 'content-type': 'application/json', 'content-range': range, 'content-length': tileLimit }],
    [200, { 'content-length': originalSize, 'content-disposition': 'inline' }],
    [206, { 'content-range': range }], [206, { 'content-range': range, 'content-length': tileLimit + 1 }],
    [206, { 'content-range': `bytes 1-${tileLimit}/${originalSize}`, 'content-length': tileLimit }],
    [206, { 'content-range': range, 'content-length': tileLimit, 'content-encoding': 'gzip' }],
  ]
  for (const [status, headers] of cases) {
    response = new Response(new ReadableStream({
      pull(controller) { controller.close() },
      cancel() { cancels++ },
    }, { highWaterMark: 0 }), { status, headers: { ...attachment, ...headers } })
    assert.deepEqual(await camera('tile'), { error: 'unavailable' })
  }
  assert.equal(cancels, cases.length)
  response = new Response(canonFixture().data.subarray(0, 14340), { headers: { ...attachment, 'content-length': originalSize } })
  assert.deepEqual(await camera('tile'), { error: 'decode' })
  response = denied(407)
  assert.deepEqual(await camera('tile'), { error: 'permission' })
  assert.equal(calls.filter(c => c.body.method === 'download').length, cases.length + 2)
})

test('Camera reads distinguish DSM refusals and missing files from malformed error responses', async t => {
  let response
  const { camera, calls } = await cameraSetup(t, () => response)
  const cases = [
    [new Response(null, { status: 403 }), 'permission'],
    [Response.json({}, { status: 403 }), 'permission'],
    [denied(408), 'stale'],
    [Response.json({ success: false, error: { code: 408, details: 'x'.repeat(4096) } }), 'unavailable'],
    [new Response(null, { status: 401 }), 'expired'],
  ]
  for (const [reply, error] of cases) {
    response = reply
    const at = calls.length
    assert.deepEqual(await camera('preview'), { error })
    assert.deepEqual(calls.slice(at, at + 2).map(c => c.body.method), ['getinfo', 'download'])
  }
  assert.deepEqual(await camera('preview'), { error: 'changed' })
})

test('A changed file or a lost DSM grant withholds the rendered JPEG', { skip: process.platform !== 'darwin' }, async t => {
  let checks = 0
  const { camera, calls } = await cameraSetup(t, () => new Response(canonFixture().data, {
    headers: { ...attachment, 'content-length': originalSize },
  }), file => {
    checks++
    if (checks === 1) return ok({ files: [{ ...file, code: 408 }] })
    if (checks === 3) return ok({ files: [{ ...file, additional: { size: originalSize, time: { mtime: 13 } } }] })
    if (checks === 5) return denied(106)
    return ok({ files: [file] })
  })
  assert.deepEqual(await camera('tile'), { error: 'stale' })
  assert.equal(calls.at(-1).body.method, 'getinfo')
  assert.deepEqual(await camera('preview'), { error: 'stale' })
  assert.deepEqual(await camera('tile'), { error: 'expired' })
  assert.deepEqual(await camera('preview'), { error: 'changed' })
  assert.equal(calls.filter(c => c.body.method === 'download').length, 2)
})

test('Lock cancels a pending camera stream and excludes simultaneous whole-file reads', async t => {
  const started = Promise.withResolvers()
  const { camera, ask, items, first } = await cameraSetup(t, signal => new Response(new ReadableStream({
    start(controller) { signal.addEventListener('abort', () => controller.error(signal.reason), { once: true }) },
    pull() { started.resolve(signal) },
  }), { headers: { ...attachment, 'content-length': originalSize } }))
  const open = camera('preview')
  const job = await started.promise
  assert.deepEqual(await ask({ action: 'render', id: items[2].id }), { error: 'busy' })
  first.controller.abort()
  assert.equal(job.aborted, true)
  assert.deepEqual(await open, { error: 'changed' })
})

test('DSM failures stay private, session expiry stops reads, and a NAS change cancels outstanding work', async t => {
  let mode, release, job
  const { source, send, connect, calls, shortcut } = setup(t, ({ method }, signal) => {
    if (method === 'login' || method === 'logout') return
    if (mode === 'waiting') return new Promise(resolve => { job = signal; release = resolve })
    if (mode === 'error') throw new Error('internal details')
    if (mode === 'oversize') return new Response(Buffer.alloc(4 * 1024 * 1024 + 1))
    return denied(mode)
  })
  let { connection } = await connect()
  const read = () => send({ action: 'browse', connection, space: 'shared', view: 'recent' })
  for (const [code, error] of [['error', 'unavailable'], ['oversize', 'unavailable'], [105, 'permission'], [103, 'unsupported'], [106, 'expired']]) {
    mode = code
    assert.deepEqual(await read(), { error })
  }
  assert.equal((await read()).error, 'changed')
  assert.equal(calls.filter(call => call.body.method === 'login').length, 1)
  const old = connection
  connection = (await connect()).connection
  assert.notEqual(connection, old)
  assert.equal((await send({ action: 'disconnect', connection: old })).error, 'changed')
  mode = 'waiting'
  const pending = read()
  await new Promise(resolve => setImmediate(resolve))
  shortcut('https://different.local/')
  source.changed()
  assert.ok(job.aborted)
  release(ok({ list: [{ id: 23, filename: 'late response' }] }))
  assert.deepEqual(await pending, { error: 'changed' })
  assert.ok(calls.every(call => call.url === address + 'webapi/entry.cgi'))
  assert.equal((await connect()).error, 'setup')
})
