import express from 'express'
import { isValidHandle } from '@atproto/syntax'
import { day, digest, Problem } from './store.mjs'
import { spaceScope } from './spaces.mjs'

export function appFor(store, oauth = null, spaces = null) {
  const app = express()
  const grants = new Map()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'private, no-store',
    })
    const host = `127.0.0.1:${req.socket.localPort}`
    if (req.headers.host !== host && req.headers.host !== `localhost:${req.socket.localPort}`) {
      return res.sendStatus(403)
    }
    if (req.method === 'POST' && (!req.is('application/json') ||
        (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`))) {
      return res.sendStatus(403)
    }
    req.token = req.headers.cookie?.match(/(?:^|; *)lounge=([\w-]+)/)?.[1] ?? ''
    req.person = store.who(req.token)
    next()
  })
  app.use(express.json({ limit: '1400kb' }))

  function issue(res, person) {
    const token = store.session(person)
    res.cookie('lounge', token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * day })
    return token
  }
  const enabled = req => !!oauth && req.hostname === '127.0.0.1'
  function actor(req) {
    const agent = grants.get(digest(req.token))
    if (!spaces || !enabled(req) || !agent) throw new Problem('Connect Spaces from your profile.', 403)
    return { agent, token: req.token, person: req.person }
  }
  async function home(req) {
    const result = { ...store.home(req.person), oauth: enabled(req) }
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
  app.use('/api', (req, _res, next) => {
    if (!req.person) throw new Problem('Your session ended. Reload to start again.', 401)
    next()
  })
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
      result = store.transaction(() => store.action(req.person, action, req.body))
    }
    res.json({ ...await home(req), ...result })
  })

  if (oauth) {
    function forget(req) {
      grants.delete(digest(req.token))
      store.db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(req.token))
    }
    app.post('/api/sign-out', (req, res) => {
      forget(req)
      res.clearCookie('lounge').json({})
    })
    app.post('/api/oauth', async (req, res) => {
      const { handle, mode } = req.body
      const connect = mode === 'spaces'
      const identity = store.db.prepare('SELECT did FROM identities WHERE person=?').get(req.person)
      if (connect && (!spaces || !identity)) throw new Problem('Link an Atmosphere profile first.', 403)
      if (!enabled(req) || (!connect && (typeof handle !== 'string' || !isValidHandle(handle) ||
          !['link', 'return'].includes(mode)))) throw new Problem('Enter an Atmosphere handle.')
      try {
        const url = await oauth.authorize(connect ? identity.did : handle, {
          state: `${mode}:${digest(req.token)}`, scope: connect ? spaceScope : 'atproto',
        })
        res.json({ url: url.href })
      } catch {
        throw new Problem('Could not reach that account. Check your handle.')
      }
    })
    app.get('/oauth/callback', async (req, res) => {
      let connect = false
      try {
        if (!req.person || req.hostname !== '127.0.0.1') throw new Problem('Missing session.')
        const { state, session } = await oauth.callback(new URL(req.url, 'http://127.0.0.1').searchParams)
        const [mode, hash] = state.split(':')
        if (hash !== digest(req.token)) throw new Problem('Session changed.')
        connect = mode === 'spaces'
        if (connect) {
          const info = await session.getTokenInfo(false)
          if (!spaces || info.sub !== session.did ||
              !spaceScope.split(' ').every(scope => info.scope.split(' ').includes(scope)) ||
              !store.db.prepare('SELECT 1 FROM identities WHERE person=? AND did=?').get(req.person, session.did)) {
            throw new Problem('Space authorization did not match this profile.')
          }
        }
        if (store.who(req.token) !== req.person) throw new Problem('Session changed.')
        const token = store.transaction(() => {
          const person = connect ? req.person : store.identify(req.person, session.did, mode)
          forget(req)
          return issue(res, person)
        })
        if (connect) {
          const key = digest(token)
          grants.set(key, session)
          setTimeout(() => grants.delete(key), 8 * 60 * 60_000).unref()
        }
        res.redirect('/#signed-in')
      } catch {
        res.redirect(connect ? '/#spaces-failed' : '/#sign-in-failed')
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
  app.use(express.static(`${import.meta.dirname}/dist`, { cacheControl: false }))
  app.use((err, _req, res, _next) => {
    if (err instanceof Problem) return res.status(err.status).json({ error: err.message })
    if (err.status === 413) return res.status(413).json({ error: 'That image is too large.' })
    if (err.status === 400) return res.status(400).json({ error: 'Invalid input.' })
    console.error(err)
    res.status(500).json({ error: 'Could not complete that request.' })
  })
  return app
}
