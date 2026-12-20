import express from 'express'
import { identity } from './identity.mjs'
import { day, digest, Problem } from './store.mjs'
import { photoScope } from './spaces.mjs'
import { Passkeys } from './passkeys.mjs'
import { acceptsHost, sameOrigin } from './site.mjs'
import { signalRequest } from './party/signals.mjs'

function cookieToken(req, name) {
  return req.headers.cookie?.match(new RegExp(`(?:^|; *)${name}=([\\w-]+)`))?.[1] ?? ''
}

export function scanRoute(signals, site = null, isMember = () => false) {
  return async (req, res) => {
    if (!acceptsHost(req, site)) return res.sendStatus(403)
    const origin = site?.origin ?? `http://${req.headers.host}`
    const request = new Request(`${origin}/api/nearby`, {
      method: 'POST', headers: req.headers, body: JSON.stringify(req.body),
    })
    const response = await signalRequest(request, signals, () => isMember(req))
    res.status(response.status).set(Object.fromEntries(response.headers)).send(await response.text())
  }
}

export function appFor(store, oauth = null, spaces = null, site = null) {
  if (site && (!store.personal || store.seats || !oauth || spaces)) throw new Error('Expected a private den.')
  const app = express()
  const grants = new Map()
  const passkeys = site && new Passkeys(store, site)
  const cookie = site?.cookie ?? store.cookie ?? 'lounge'
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: !!site?.secure, path: '/' }
  const radio = store.personal ? ' https://radio.loficafe.net/listen/' : ''
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': `default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:${radio}; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'private, no-store',
    })
    // OAuth loopback redirects require a literal IP, but passkeys require
    // localhost. Hand off to the canonical cookie origin before redemption.
    if (site && !site.secure && req.method === 'GET' && req.headers.host === `127.0.0.1:${req.socket.localPort}`) {
      if (req.path === '/') return res.redirect(303, `${site.origin}/`)
      if (req.path === '/oauth/callback') {
        const query = new URL(req.url, site.origin).search
        return res.redirect(303, `${site.origin}/oauth/callback${query}`)
      }
    }
    if (!acceptsHost(req, site)) return res.sendStatus(403)
    if (req.method === 'POST' && (!req.is('application/json') || ((site || req.headers.origin) && !sameOrigin(req, site)))) {
      return res.sendStatus(403)
    }
    next()
  })
  // Only issuing a signal needs a membership check, never listening.
  if (store.personal) {
    app.get('/radar', (_req, res) => res.json({ ...store.radar(), ...(store.seats && { preview: true }) }))
    app.post('/api/nearby', express.json({ limit: 256 }), scanRoute(store.signals, site, req => {
      const person = store.who(cookieToken(req, cookie))
      return !!person && store.joined(person)
    }))
  }
  app.use((req, res, next) => {
    req.token = cookieToken(req, cookie)
    req.person = store.who(req.token)
    if (store.personal && ((req.method === 'POST' && !['/api/start', '/api/den/movie-access'].includes(req.path)) || req.path === '/oauth/callback')) {
      res.on('finish', () => { if (res.statusCode < 400) store.changed?.() })
    }
    next()
  })
  app.use('/api/passkeys', express.json({ limit: '64kb' }))
  app.use(express.json({ limit: '1400kb' }))
  if (site?.secure) {
    app.get('/oauth/client-metadata.json', (_req, res) => res.json(oauth.metadata('atproto')))
    app.get('/oauth/photos-client-metadata.json', (_req, res) => res.json(oauth.metadata(photoScope)))
  }

  function issue(res, person) {
    const token = store.session(person)
    res.cookie(cookie, token, { ...cookieOptions, maxAge: 30 * day })
    return token
  }
  const enabled = req => !!oauth && (!!site || req.hostname === '127.0.0.1')
  function actor(req) {
    const agent = grants.get(digest(req.token))
    if (!spaces || !enabled(req) || !agent) throw new Problem('Connect Spaces from your profile.', 403)
    return { agent, token: req.token, person: req.person }
  }
  async function home(req) {
    const result = { ...store.home(req.person, req.token, req.query.party === '1'), oauth: enabled(req) }
    if (result.personal?.photos) result.personal.photos.authorized = !!store.seats || grants.has(digest(req.token))
    if (store.personal && site?.secure && !site.turn) result.personal.audioDisabled = true
    if (passkeys && result.me.username) result.personal.passkeys = true
    if (spaces && enabled(req)) {
      result.spaces = { connected: grants.has(digest(req.token)), unavailable: 0 }
      if (result.spaces.connected) {
        const remote = await spaces.home(actor(req))
        if (store.who(req.token) !== req.person) throw new Problem('Session changed.', 401)
        if (grants.has(digest(req.token))) {
          result.rooms.push(...remote.rooms)
          result.spaces.unavailable = remote.unavailable
        }
      }
    }
    return result
  }
  app.post('/api/start', async (req, res) => {
    if (!req.person) {
      req.person = store.transaction(() => store.guest(!req.body.invited))
      req.token = issue(res, req.person)
    }
    res.json(await home(req))
  })
  if (store.personal) app.get('/api/mix', (req, res) => res.json(store.mix(req.person)))
  if (store.movies) app.post('/api/den/movie-access', (req, res) => res.json(store.movies.authorize(req.get('authorization'), req.body)))
  app.use('/api', (req, _res, next) => {
    if (!req.person) throw new Problem('Your session ended. Reload to start again.', 401)
    next()
  })
  if (store.personal) {
    app.use((_req, res, next) => {
      const socket = site ? `${site.secure ? 'wss' : 'ws'}://${site.host}` : 'ws://127.0.0.1:*'
      res.set('Content-Security-Policy', res.get('Content-Security-Policy') +
        `; connect-src 'self' ${socket} https://public.api.bsky.app; frame-src https://open.spotify.com https://loficafe.net/embed/`)
      next()
    })
    app.post('/api/sonic-mail', (req, res) => res.json(store.mail(req.person, req.token, req.body)))
    app.get('/api/sonic-mail/:id', (req, res) => res.type('application/octet-stream').send(Buffer.from(store.sonic.read(req.person, req.params.id))))
    app.get('/api/cards/:peer', (req, res) => res.json(store.cards(req.person, req.params.peer)))
    app.get('/api/hosting', (req, res) => res.json(store.hosting(req.person)))
    const photoActor = req => ({ person: req.person, token: req.token, agent: grants.get(digest(req.token)) })
    app.get('/api/photo-review/:id', (req, res) => res.type('image/jpeg').send(store.photos.review(req.person, req.params.id)))
    app.get('/api/contact-photo/:peer', async (req, res) => {
      res.type('image/jpeg').send(await store.photos.read(photoActor(req), req.params.peer))
    })
    app.post('/api/do/photo-save', async (req, res) => {
      await store.photos.save(photoActor(req), req.body.id)
      res.json(await home(req))
    })
    app.post('/api/do/photo-ask', (req, _res, next) => {
      if (!store.seats && !photoActor(req).agent) throw new Problem('Connect your personal Space first.', 403)
      next()
    })
    if (store.movies) app.get('/api/den/marquee', async (req, res) => res.json(await store.movies.marquee(req.token)))
    app.get('/api/den/tv', (req, res) => {
      if (!store.movies) return res.status(303).location(store.television(req.person)).end()
      const { html, policy } = store.movies.open(req.token)
      res.set('Content-Security-Policy', policy).send(html)
    })
    app.get('/api/den/:art', (req, res) => {
      if (!store.access(req.person, 'badgernomad') || ![
        'cabin-motion.webp', 'cabin.webp', 'windows.webp', 'windows-still.webp', 'lights.webp', 'boat.webp',
        'loon.webp', 'spinner.webp', 'tv.webp', 'badger.webp', 'flex.webp', 'musky.webp',
      ].includes(req.params.art)) {
        throw new Problem('Unavailable.', 404)
      }
      res.sendFile(`${import.meta.dirname}/den/${req.params.art}`)
    })
    if (store.seats) app.post('/api/seat', (req, res) => {
      const person = store.seats.get(req.body.seat)
      if (!person) throw new Problem('Unknown preview seat.')
      store.db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(req.token))
      issue(res, person)
      res.json({})
    })
  }
  app.get('/api/home', async (req, res) => res.json(await home(req)))
  app.get('/api/images/:id', (req, res) => {
    const bytes = store.image(req.person, req.params.id)
    if (!bytes) throw new Problem('Photo unavailable.', 404)
    res.type('image/jpeg').send(Buffer.from(bytes))
  })
  app.get('/api/spaces/:id/images/:target', async (req, res) => {
    try {
      const bytes = await spaces.image(actor(req), req.params.id, req.params.target)
      actor(req)
      res.type('image/jpeg').send(Buffer.from(bytes))
    } catch {
      throw new Problem('Photo unavailable.', 404)
    }
  })
  app.post('/api/do/:action', async (req, res) => {
    const { action } = req.params
    const room = spaces && !['create', 'join', 'profile'].includes(action)
      ? spaces.directory(req.person).find(r => r.id === req.body.room) : undefined
    let result
    if (action === 'create-space' || room) {
      const account = actor(req)
      try {
        result = action === 'create-space'
          ? await spaces.create(account, req.body)
          : await spaces.action(account, room, action, req.body)
      } catch (error) {
        if (error instanceof Problem) throw error
        throw new Problem('Space request failed. Check your PDS and refresh before retrying.', 502)
      }
    } else {
      result = store.transaction(() => store.action(req.person, action, req.body, req.token))
    }
    res.json({ ...await home(req), ...result })
  })

  const login = identity(store, oauth, passkeys, { spaces: !!spaces, photos: !!store.personal })
  function forget(req) {
    grants.delete(digest(req.token))
    login.forget(req)
  }
  if (oauth || store.seats) app.post('/api/sign-out', (req, res) => {
    forget(req)
    res.clearCookie(cookie, cookieOptions).json({})
  })
  if (oauth) {
    if (passkeys) {
      app.get('/api/passkeys', (req, res) => res.json(passkeys.list(req)))
      app.post('/api/passkeys/:purpose/options', async (req, res) => {
        res.json(await passkeys.begin(req, req.params.purpose))
      })
      app.post('/api/passkeys/:purpose/verify', async (req, res) => {
        const member = await passkeys.finish(req, req.params.purpose)
        if (member) store.transaction(() => {
          forget(req)
          passkeys.verified(issue(res, member))
        })
        res.json({})
      })
      app.post('/api/passkeys/remove', (req, res) => {
        passkeys.remove(req)
        res.json({})
      })
    }
    app.post('/api/oauth', async (req, res) => {
      if (!enabled(req)) throw new Problem('Enter an Atmosphere handle.')
      res.json(await login.begin(req))
    })
    app.get('/oauth/callback', async (req, res) => {
      try {
        if (!req.person || !enabled(req)) throw new Problem('Missing session.')
        const { person, grant, path } = await login.complete(req, new URL(req.url, site?.origin ?? 'http://127.0.0.1').searchParams)
        grants.delete(digest(req.token))
        const token = issue(res, person)
        if (grant) {
          const key = digest(token)
          grants.set(key, grant)
          setTimeout(() => grants.delete(key), 8 * 60 * 60_000).unref()
        } else passkeys?.verified(token)
        res.redirect(path)
      } catch {
        res.redirect(req.connecting ? '/#spaces-failed' : site && !store.account(req.person) ? '/enter/#sign-in-failed' : '/#sign-in-failed')
      }
    })
    app.post('/api/disconnect', (req, res) => {
      store.transaction(() => {
        forget(req)
        issue(res, req.person)
      })
      res.json({})
    })
  }
  const dist = `${import.meta.dirname}/dist`
  if (store.personal) {
    app.use('/party', (_req, res, next) => {
      res.set('Permissions-Policy', 'camera=(self), geolocation=(), microphone=(self)')
      const socket = site ? `${site.secure ? 'wss' : 'ws'}://${site.host}` : 'ws://127.0.0.1:*'
      res.set('Content-Security-Policy', `default-src 'self'; connect-src 'self' ${socket} https://public.api.bsky.app; img-src 'self' data: blob:; media-src 'self' blob:; frame-src https://www.streamworldradio.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`)
      next()
    }, express.static(`${dist}/party`, { cacheControl: false }))
  }
  if (site) {
    // Public discovery shares only the microphone worklet with the den.
    // The entrance and party are separate builds from the private app.
    const assets = express.static(`${dist}/assets`, { cacheControl: false })
    app.get('/mic.js', (_req, res) => res.sendFile(`${dist}/mic.js`))
    app.use('/enter', (_req, res, next) => {
      res.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=()')
      res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
      next()
    }, express.static(`${dist}/entrance`, { cacheControl: false }))
    app.use((req, res, next) => {
      if (req.person && store.account(req.person)) return next()
      if (req.method === 'GET' && ['/', '/index.html', '/lounge'].includes(req.path)) {
        return res.redirect(303, req.path === '/lounge' ? '/enter/' : '/enter/?den')
      }
      res.sendStatus(404)
    })
    app.get(['/', '/index.html', '/lounge'], (_req, res) => res.sendFile(`${dist}/index.html`))
    app.use('/assets', assets)
    for (const file of ['sofa.svg', 'room.svg', 'dusk-album.webp']) {
      app.get(`/${file}`, (_req, res) => res.sendFile(`${dist}/${file}`))
    }
    app.use((_req, res) => res.sendStatus(404))
  } else {
    if (store.seats) app.get('/lounge', (_req, res) => res.sendFile(`${dist}/index.html`))
    app.use(express.static(dist, { cacheControl: false }))
  }
  app.use((err, _req, res, _next) => {
    if (err instanceof Problem) return res.status(err.status).json({ error: err.message })
    if (err.status === 413) return res.status(413).json({ error: 'That image is too large.' })
    if (err.status === 400) return res.status(400).json({ error: 'Invalid input.' })
    console.error(err)
    res.status(500).json({ error: 'Could not complete that request.' })
  })
  return app
}
