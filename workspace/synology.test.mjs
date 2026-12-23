import assert from 'node:assert/strict'
import { chmodSync, linkSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { updatePreferences } from './preferences.mjs'
import { synologySource } from './synology.mjs'

const address = 'https://photos.local:5001/'
const ok = data => Response.json({ success: true, data })
const denied = code => Response.json({ success: false, error: { code, detail: 'private error' } })
const tab = () => ({ controller: new AbortController() })
const env = url => `SYNOLOGY_DSM_URL=${url}
SYNOLOGY_DSM_ACCOUNT='sample account'
SYNOLOGY_DSM_PASSWORD='a #b+c&d=e'
SYNOLOGY_DSM_DEVICE_ID='private-device'
OTHER_SERVICE=other-secret
`
function setup(t, reply, { nas = address, peerFor } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sanctum-photos-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, '.env')
  writeFileSync(file, env(nas), { mode: 0o600 })
  let revision = 0
  function shortcut(nas) {
    assert.equal(updatePreferences(dir, { action: 'nas', revision: revision++, nas }, new Set(), { confirmedHTTP: nas }).status, 200)
  }
  shortcut(nas)
  const calls = []
  const transport = async (url, options) => {
    const params = Object.fromEntries(options.body)
    calls.push({ url, ...options, body: params })
    return reply?.(params, options.signal) ?? (params.method === 'login'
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
