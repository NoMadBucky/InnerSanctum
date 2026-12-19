import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import { httpsCheck, movieServer } from './server.mjs'
import { movieConfig } from './passes.mjs'

test('HTTPS trial verifies proxy headers without accepting a movie pass or serving files', async t => {
  const env = { SUBKEY_MOVIES_ORIGIN: 'https://movies.example.org' }
  assert.throws(() => movieServer(env), /SUBKEY_MOVIES_KEY/)
  assert.throws(() => httpsCheck({ SUBKEY_MOVIES_ORIGIN: 'https://subkey.party' }))
  const server = httpsCheck(env).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  async function check(path, host = 'movies.example.org', proto = 'https') {
    const req = request({ host: '127.0.0.1', port: server.address().port, path,
      method: path === '/enter' ? 'POST' : 'GET',
      headers: { host, 'X-Forwarded-Proto': proto, cookie: `__Host-movies=${'p'.repeat(43)}` },
    })
    req.end()
    const [res] = await once(req, 'response')
    assert.equal(res.statusCode, 403)
    assert.equal(res.headers['set-cookie'], undefined)
    assert.match(res.headers['cache-control'], /no-store/)
    let text = ''
    for await (const chunk of res) text += chunk
    return text
  }
  for (const path of ['/', '/enter', '/movies.js', '/catalog', '/marquee', '/play/1/2']) {
    assert.equal(await check(path), 'Subkey Movies: HTTPS check only.')
  }
  assert.equal(await check('/', 'other.example.org'), 'Forbidden')
  assert.equal(await check('/', 'movies.example.org', 'http'), 'Forbidden')
})

test('the Movies gateway limits direct playback, covers and seeks to the permitted movie section', async t => {
  const env = {
    SUBKEY_MOVIES_ORIGIN: 'https://movies.example.org', SUBKEY_MOVIES_KEY: 'k'.repeat(43),
    PLEX_MOVIE_SECTION: '26', PLEX_VIEWER_TOKEN: 'movie-viewer',
  }
  const code = 'c'.repeat(43), pass = 'p'.repeat(43)
  const movie = { ratingKey: '1049', title: 'Snow', type: 'movie', thumb: '/library/metadata/1049/thumb/123',
    Media: [{ Part: [{ id: '827', key: '/library/parts/827/123/file.mp4', file: '/private/film.mp4' }] }] }
  let valid = true
  const other = 'b'.repeat(43)
  let libraries = [{ type: 'movie', key: '26' }, { type: 'show', key: '27' }]
  let session, decision, imageSize = 5
  const reads = []
  const app = movieServer(env, async (url, options) => {
    assert.equal(options.redirect, 'error')
    if (url === 'https://subkey.party/api/den/movie-access') {
      assert.equal(options.headers.Authorization, `Bearer ${env.SUBKEY_MOVIES_KEY}`)
      assert.ok(!options.headers['X-Plex-Token'])
      const body = JSON.parse(options.body)
      if (body.code === code) return Response.json({ pass })
      if (body.close && body.pass === other) return Response.json({ closed: true })
      return Response.json({ valid: valid && [pass, other].includes(body.pass) })
    }
    assert.equal(options.headers['X-Plex-Token'], env.PLEX_VIEWER_TOKEN)
    assert.ok(!options.headers.Authorization && !options.headers.cookie && !options.method)
    const { origin, pathname, searchParams } = new URL(url)
    assert.equal(origin, 'http://127.0.0.1:32400')
    reads.push(pathname)
    if (pathname === '/library/sections/all') return Response.json({ MediaContainer: { Directory: libraries } })
    const base = '/video/:/transcode/universal/'
    if (pathname === `${base}decision`) {
      session = searchParams.get('session')
      assert.ok(session && options.headers['X-Plex-Session-Identifier'] === session)
      assert.equal(searchParams.get('path'), '/library/metadata/1049')
      assert.equal(searchParams.get('partIndex'), '0')
      assert.equal(searchParams.get('mediaIndex'), '0')
      decision = searchParams.toString()
      return Response.json({ MediaContainer: { generalDecisionCode: 1001 } })
    }
    if (pathname === `${base}start.m3u8`) {
      assert.equal(searchParams.toString(), decision)
      return new Response(`#EXTM3U\n#EXT-X-STREAM-INF:PROGRAM-ID=1,BANDWIDTH=4000000\nsession/${session}/base/index.m3u8?X-Plex-Token=movie-viewer\n`)
    }
    if (pathname === `${base}session/${session}/base/index.m3u8`) {
      assert.equal(searchParams.size, 0)
      return new Response('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,private\n00000.ts\n#EXT-X-ENDLIST\n')
    }
    if (pathname === `${base}session/${session}/base/00000.ts`) return new Response('segment')
    if (pathname === '/library/sections/26/all') {
      assert.equal(searchParams.get('sort'), 'titleSort:asc')
      assert.equal(options.headers['X-Plex-Container-Start'], '0')
      return Response.json({ MediaContainer: { Metadata: [movie, { ...movie, type: 'episode' }] } },
        { headers: { 'X-Plex-Container-Total-Size': '2' } })
    }
    if (pathname === '/photo/:/transcode') {
      assert.equal(searchParams.get('url'), movie.thumb)
      assert.equal(searchParams.get('width'), '96')
      assert.ok(!url.includes(env.PLEX_VIEWER_TOKEN))
      return new Response('a'.repeat(imageSize), { headers: { 'Content-Type': 'image/jpeg' } })
    }
    if (pathname === movie.thumb) return new Response('cover', { headers: { 'Content-Type': 'image/jpeg' } })
    if (pathname === movie.Media[0].Part[0].key) {
      assert.equal(options.headers.Range, 'bytes=12-15')
      return new Response('film', { status: 206, headers: {
        'Content-Range': 'bytes 12-15/500', 'Set-Cookie': 'plex=a', 'X-Plex-Token': 'sensitive',
      } })
    }
    const ratingKey = pathname.split('/').at(-1)
    return Response.json({ MediaContainer: { librarySectionID: ratingKey === '1049' ? 26 : 27, Metadata: [{ ...movie, ratingKey }] } })
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  let cookie
  async function send(path, status = 200, method = 'GET', extra = {}) {
    const req = request({ host: '127.0.0.1', port: server.address().port, path, method, headers: {
      host: 'movies.example.org', 'X-Forwarded-Proto': 'https', ...(cookie && { cookie }), ...extra,
    } })
    req.end(path === '/enter' ? `code=${code}` : '')
    const [res] = await once(req, 'response')
    assert.equal(res.statusCode, status, path)
    let text = ''
    for await (const chunk of res) text += chunk
    assert.doesNotMatch(text, /private|library\/parts|movie-viewer/)
    return { text, headers: res.headers }
  }
  await send('/catalog', 403)
  const preview = { Authorization: `Bearer ${movieConfig(env).marqueeKey}` }
  await send('/marquee', 403)
  await send('/marquee', 403, 'GET', { Authorization: `Bearer ${env.SUBKEY_MOVIES_KEY}` })
  await send('/catalog', 403, 'GET', preview)
  assert.equal(reads.length, 0)
  await send('/marquee', 404, 'GET', preview)
  await send('/play/1049/827', 403)
  await send('/enter', 503, 'POST', { 'Content-Type': 'application/x-www-form-urlencoded' })
  libraries = libraries.slice(0, 1)
  const { headers } = await send('/enter', 303, 'POST', { 'Content-Type': 'application/x-www-form-urlencoded' })
  assert.equal(headers.location, '/')
  assert.match(headers['set-cookie'][0], /HttpOnly; Secure; SameSite=Lax/)
  const screen = await send('/marquee', 200, 'GET', preview)
  assert.ok(!screen.headers['set-cookie'])
  assert.match(screen.headers['cache-control'], /no-store/)
  assert.equal(JSON.parse(screen.text).poster, 'data:image/jpeg;base64,YWFhYWE=')
  imageSize = 32_001
  assert.equal(JSON.parse((await send('/marquee', 200, 'GET', preview)).text).poster, null)
  cookie = headers['set-cookie'][0].split(';')[0]
  await send('/marquee', 403)
  await send('/catalog?sort=titleSort:asc', 400)
  await send('/catalog?sort=release&sort=critic', 400)
  await send('/catalog?direction=sideways', 400)
  await send('/catalog?sort=random&seed=a&seed=b', 400)
  const list = JSON.parse((await send('/catalog')).text)
  assert.equal(list.total, 1)
  assert.equal(list.movies.length, 1)
  assert.equal(list.featured.movie.title, JSON.parse(screen.text).title)
  assert.equal(list.featured.until, JSON.parse(screen.text).until)
  assert.equal((await send('/cover/1049')).text, 'cover')
  assert.deepEqual(JSON.parse((await send('/movie/1049')).text).versions[0].parts, ['827'])
  await send('/movie/99', 404)
  await send('/cover/99', 404)
  await send('/play/99/827', 404)
  await send('/play/1049/83', 404)
  await send('/play/1049/827', 405, 'DELETE')
  await send('/play/1049/827', 200, 'HEAD')
  await send('/library/parts/827/123/file.mp4', 404)
  const film = await send('/play/1049/827', 206, 'GET', { Range: 'bytes=12-15' })
  assert.equal(film.text, 'film')
  assert.equal(film.headers['x-accel-buffering'], 'no')
  assert.equal(film.headers['content-range'], 'bytes 12-15/500')
  assert.ok(!film.headers['set-cookie'] && !film.headers['x-plex-token'])
  assert.equal(reads.filter(path => path.includes('/parts/')).length, 1)
  const start = '/stream/1049/827/start.m3u8'
  const track = '/stream/1049/827/base/index.m3u8'
  const segment = '/stream/1049/827/base/00000.ts'
  await send('/stream/99/827/start.m3u8', 404)
  await send('/stream/1049/99/start.m3u8', 404)
  await send(track, 404)
  assert.equal((await send(start)).text, `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000\n${track}\n`)
  assert.ok((await send(track)).text.includes(`\n${segment}\n`))
  await send('/stream/1049/827/base/00001.ts', 404)
  const otherBrowser = { cookie: `__Host-movies=${other}` }
  await send(segment, 404, 'GET', otherBrowser)
  await send('/exit', 405, 'POST', otherBrowser)
  const exit = await send('/exit', 204, 'POST', { ...otherBrowser, 'X-Subkey': 'exit' })
  assert.match(exit.headers['set-cookie'][0], /__Host-movies=;/)
  assert.equal((await send(segment)).text, 'segment')
  valid = false
  const before = reads.length
  for (const path of ['/catalog', '/marquee', '/movie/1049', '/cover/1049', '/play/1049/827', start, track, segment]) await send(path, 403)
  assert.equal(reads.length, before)
})

test('sign-out cuts off an already open movie transfer without a new browser request', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let valid = true
  const app = movieServer({
    SUBKEY_MOVIES_ORIGIN: 'https://movies.example.org', SUBKEY_MOVIES_KEY: 'k'.repeat(43),
    PLEX_MOVIE_SECTION: '1', PLEX_VIEWER_TOKEN: 'movie-viewer',
  }, async url => {
    if (url.endsWith('/movie-access')) return Response.json({ valid })
    if (url.endsWith('/metadata/42')) return Response.json({ MediaContainer: {
      librarySectionID: 1, Metadata: [{ ratingKey: '42', type: 'movie',
        Media: [{ Part: [{ id: '5', key: '/library/parts/5/file.mp4' }] }] }],
    } })
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])) },
    }))
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const req = request({ host: '127.0.0.1', port: server.address().port, path: '/play/42/5',
    headers: { host: 'movies.example.org', 'X-Forwarded-Proto': 'https', cookie: `__Host-movies=${'p'.repeat(43)}` } })
  req.end()
  const [res] = await once(req, 'response')
  assert.equal(res.statusCode, 200)
  await once(res, 'data')
  valid = false
  const aborted = once(res, 'aborted', { signal: AbortSignal.timeout(2000) })
  t.mock.timers.tick(30_000)
  await aborted
  assert.equal(res.complete, false)
})
