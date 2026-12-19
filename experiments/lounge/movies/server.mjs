// Runs alongside Plex, not on the public Worker. Both upstreams are fixed;
// no client URL, Plex credential or upstream cookies are forwarded.
import express from 'express'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { digest } from '../store.mjs'
import { catalog, id, thumbnail } from './catalog.mjs'
import { acceptsKey, movieConfig, movieLifetime, movieOrigin, smallBody } from './passes.mjs'
import { mountStreams } from './streams.mjs'

const hub = 'https://subkey.party'
const plex = 'http://127.0.0.1:32400'
const cookie = '__Host-movies'
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' }
const denied = 'Reopen the TV in your lounge to watch movies.'
const notFound = () => new Error('Movie unavailable')
const types = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime' }

function versions(movie) {
  return (movie.Media ?? []).flatMap((media, mediaIndex) => {
    const parts = media.Part ?? []
    if (!parts.length || !parts.every(p => id(p.id) &&
      /^\/library\/parts\/\d+\/(?:\d+\/)?file\.[a-z0-9]+$/i.test(p.key) && p.key.split('/')[3] === String(p.id))) return []
    return [{
      label: [media.videoResolution, media.videoCodec, media.audioCodec, media.container].filter(Boolean).join(' · '),
      preferred: media.container === 'mp4' && media.videoCodec === 'h264' && media.audioCodec === 'aac',
      mediaIndex, parts,
    }]
  }).sort((a, b) => Number(b.preferred) - Number(a.preferred))
}

function behindProxy(origin) {
  const host = new URL(origin).host
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
      'X-Accel-Buffering': 'no', // Keep Synology's nginx from spooling video past revocation.
      'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    if (req.get('host') !== host || req.get('x-forwarded-proto') !== 'https') return res.sendStatus(403)
    next()
  })
  return app
}

// Test routing and TLS before provisioning a viewer or the shared key.
// This mode has no playback routes, files, handoff or upstream transport.
export function httpsCheck(env) {
  return behindProxy(movieOrigin(env)).use((_req, res) =>
    res.status(403).type('text').send('Subkey Movies: HTTPS check only.'))
}

export function movieServer(env, transport = fetch) {
  const { origin, key, marqueeKey } = movieConfig(env)
  const { PLEX_MOVIE_SECTION: section, PLEX_VIEWER_TOKEN: token } = env
  if (!id(section) || !token) throw new Error('Set PLEX_MOVIE_SECTION and PLEX_VIEWER_TOKEN on the movie server.')
  const app = behindProxy(origin)

  async function authorize(body) {
    const response = await transport(`${hub}/api/den/movie-access`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
      headers: { Origin: hub, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) return {}
    return response.json()
  }

  async function read(path, headers, signal = AbortSignal.timeout(10_000)) {
    return transport(plex + path, {
      redirect: 'error', signal,
      headers: {
        'X-Plex-Token': token, 'X-Plex-Client-Identifier': 'subkey-cinema',
        'X-Plex-Product': 'Subkey Movies', 'X-Plex-Version': '1', ...headers,
      },
    })
  }

  async function metadata(path, headers) {
    const response = await read(path, { Accept: 'application/json', ...headers })
    if (!response.ok) throw notFound()
    const { MediaContainer: data } = await response.json()
    data.totalSize ??= response.headers.get('X-Plex-Container-Total-Size')
    return data
  }

  const library = catalog(metadata, section)
  async function onlyMovies() {
    const { Directory: libraries } = await metadata('/library/sections/all')
    return libraries?.length === 1 && libraries[0].type === 'movie' && String(libraries[0].key) === section
  }

  // A valid ratingKey elsewhere on this server is not enough. Recheck the
  // parent movie and configured section even on a direct cover or seek.
  async function movie(ratingKey) {
    if (!id(ratingKey)) throw notFound()
    const data = await metadata(`/library/metadata/${ratingKey}`)
    const item = data.Metadata?.[0]
    if (item?.type !== 'movie' || String(item.ratingKey) !== ratingKey ||
        String(data.librarySectionID ?? item.librarySectionID) !== section ||
        String(item.librarySectionID ?? section) !== section) throw notFound()
    return item
  }

  async function findPart({ id, part }) {
    for (const { parts, mediaIndex } of versions(await movie(id))) {
      const partIndex = parts.findIndex(p => String(p.id) === part)
      if (partIndex !== -1) return { file: parts[partIndex], mediaIndex, partIndex }
    }
    throw notFound()
  }

  // The hub may read one small preview, never an arbitrary movie or URL.
  // Pass the local thumbnail path to Plex without putting tokens in URLs.
  async function miniPoster(item) {
    const url = thumbnail(item)
    if (!url) return null
    const params = new URLSearchParams({ url, width: '96', height: '144', format: 'jpeg' })
    const response = await read(`/photo/:/transcode?${params}`, {}, AbortSignal.timeout(3000))
    const type = response.headers.get('Content-Type')?.toLowerCase()
    if (!/^image\/(jpeg|webp|png)$/.test(type)) throw notFound()
    const bytes = await smallBody(response, 32_000)
    return `data:${type};base64,${bytes.toString('base64')}`
  }

  app.get('/marquee', async (req, res) => {
    if (!acceptsKey(req.get('authorization'), marqueeKey)) return res.status(403).send(denied)
    if (!await onlyMovies()) throw notFound()
    const pick = await library.today()
    if (!pick) throw notFound()
    const item = await movie(pick.movie.id)
    const poster = await miniPoster(item).catch(() => null)
    res.json({ title: pick.movie.title, poster, until: pick.until })
  })

  app.post('/enter', express.urlencoded({ extended: false, limit: 256 }), async (req, res) => {
    const code = req.body?.code
    if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) return res.sendStatus(400)
    const { pass } = await authorize({ code })
    if (!/^[\w-]{43}$/.test(pass)) return res.status(403).send(denied)
    // Fail closed on a misconfigured share, even if the extra libraries
    // could never be reached through the individual movie routes.
    if (!await onlyMovies()) {
      return res.status(503).send('The movie library needs attention from the host.')
    }
    res.cookie(cookie, pass, { ...cookieOptions, maxAge: movieLifetime })
    res.redirect(303, '/')
  })
  app.use(async (req, res, next) => {
    const pass = req.get('cookie')?.match(/(?:^|; *)__Host-movies=([\w-]{43})(?:;|$)/)?.[1]
    if (req.method === 'POST' && req.path === '/exit' && req.get('X-Subkey') === 'exit') {
      if (pass) await authorize({ pass, close: true })
      return res.clearCookie(cookie, cookieOptions).sendStatus(204)
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.sendStatus(405)
    if (!pass) return res.status(403).send(denied)
    req.viewer = digest(pass)
    req.allowed = async () => (await authorize({ pass })).valid === true
    if (!await req.allowed()) return res.status(403).send(denied)
    next()
  })
  app.get('/session', (_req, res) => res.sendStatus(204))
  app.get('/hls.mjs', (_req, res) => res.sendFile(fileURLToPath(import.meta.resolve('hls.js/dist/hls.light.min.mjs'))))
  mountStreams(app, read, metadata, findPart)
  app.use(express.static(`${import.meta.dirname}/public`, { etag: false, lastModified: false, cacheControl: false }))
  app.get('/catalog', async (req, res) => {
    const page = await library.page(req.query)
    if (!page) return res.sendStatus(400)
    res.json(page)
  })
  app.get('/movie/:id', async (req, res) => {
    const item = await movie(req.params.id)
    res.json({
      title: item.title, year: item.year, summary: item.summary, duration: item.duration,
      versions: versions(item).map(v => ({ label: v.label, direct: v.preferred, parts: v.parts.map(p => String(p.id)) })),
    })
  })
  app.get('/cover/:id', async (req, res) => {
    const thumb = thumbnail(await movie(req.params.id))
    if (!thumb) throw notFound()
    const image = await read(thumb)
    const type = image.headers.get('Content-Type')
    if (!image.ok || !/^image\/(jpeg|webp|png)$/i.test(type)) throw notFound()
    res.type(type)
    await pipeline(Readable.fromWeb(image.body), res)
  })
  app.get('/play/:id/:part', async (req, res) => {
    const { file: part } = await findPart(req.params)
    const format = part.container ?? part.key.split('.').at(-1)
    const type = types[format] ?? 'application/octet-stream'
    if (req.method === 'HEAD') {
      if (part.size) res.set('Content-Length', String(part.size))
      return res.type(type).end()
    }
    const range = req.get('Range')
    if (range && !/^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/.test(range)) return res.sendStatus(416)
    const controller = new AbortController()
    const stop = () => controller.abort()
    res.once('close', stop)
    // Even a single long-running GET must lose access after disconnection.
    const check = setInterval(async () => {
      if (!await req.allowed().catch(() => false)) stop()
    }, 30_000)
    try {
      const file = await read(part.key, range ? { Range: range } : {}, controller.signal)
      if (file.status !== 200 && file.status !== 206) return res.sendStatus(file.status === 416 ? 416 : 404)
      res.status(file.status).type(type)
      for (const name of ['Accept-Ranges', 'Content-Length', 'Content-Range']) {
        const value = file.headers.get(name)
        if (value) res.set(name, value)
      }
      await pipeline(Readable.fromWeb(file.body), res, { signal: controller.signal })
    } finally {
      clearInterval(check)
      stop()
    }
  })
  app.use((_req, res) => res.sendStatus(404))
  app.use((_err, _req, res, _next) => {
    if (res.headersSent) return res.destroy()
    res.status(404).send('Movie unavailable.')
  })
  return app
}

if (import.meta.main) {
  const check = process.argv[2] === '--check-https'
  const app = check ? httpsCheck(process.env) : movieServer(process.env)
  app.listen(4780, '127.0.0.1', () => console.log(`Movies${check ? ' HTTPS check' : ''} listening on loopback port 4780.`))
}
