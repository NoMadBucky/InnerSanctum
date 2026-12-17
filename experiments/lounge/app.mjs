import express from 'express'
import { isValidHandle } from '@atproto/syntax'
import { day, digest, Problem } from './store.mjs'

export function appFor(store, oauth = null) {
  const app = express()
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

  const issue = (res, person) => res.cookie('lounge', store.session(person), {
    httpOnly: true, sameSite: 'lax', maxAge: 30 * day,
  })
  const home = req => ({ ...store.home(req.person), oauth: !!oauth && req.hostname === '127.0.0.1' })
  app.post('/api/start', (req, res) => {
    if (!req.person) {
      req.person = store.transaction(() => store.guest(!req.body.invited))
      issue(res, req.person)
    }
    res.json(home(req))
  })
  app.use('/api', (req, _res, next) => {
    if (!req.person) throw new Problem('Your session ended. Reload to start again.', 401)
    next()
  })
  app.get('/api/home', (req, res) => res.json(home(req)))
  app.get('/api/images/:id', (req, res) => {
    const bytes = store.image(req.person, req.params.id)
    if (!bytes) throw new Problem('Photo unavailable.', 404)
    res.type('image/jpeg').send(Buffer.from(bytes))
  })
  app.post('/api/do/:action', (req, res) => {
    const result = store.transaction(() => store.action(req.person, req.params.action, req.body))
    res.json({ ...home(req), ...result })
  })

  if (oauth) {
    const forget = req => store.db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(req.token))
    app.post('/api/sign-out', (req, res) => {
      forget(req)
      res.clearCookie('lounge').json({})
    })
    app.post('/api/oauth', async (req, res) => {
      const { handle, mode } = req.body
      if (req.hostname !== '127.0.0.1' || typeof handle !== 'string' || !isValidHandle(handle) ||
          !['link', 'return'].includes(mode)) throw new Problem('Enter an Atmosphere handle.')
      try {
        const url = await oauth.authorize(handle, {
          state: `${mode}:${digest(req.token)}`, scope: 'atproto',
        })
        res.json({ url: url.href })
      } catch {
        throw new Problem('Could not reach that account. Check your handle.')
      }
    })
    app.get('/oauth/callback', async (req, res) => {
      try {
        if (!req.person || req.hostname !== '127.0.0.1') throw new Problem('Missing session.')
        const { state, session } = await oauth.callback(new URL(req.url, 'http://127.0.0.1').searchParams)
        const [mode, hash] = state.split(':')
        if (hash !== digest(req.token) || store.who(req.token) !== req.person) throw new Problem('Session changed.')
        store.transaction(() => {
          const person = store.identify(req.person, session.did, mode)
          forget(req)
          issue(res, person)
        })
        res.redirect('/#signed-in')
      } catch {
        res.redirect('/#sign-in-failed')
      }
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
