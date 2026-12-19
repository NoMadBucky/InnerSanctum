import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { appFor, scanRoute } from './app.mjs'
import { oauthClient } from './oauth.mjs'
import { PersonalStore, previewStore } from './personal.mjs'
import { attachRealtime } from './realtime.mjs'
import { Counter, countRequest } from './party/counts.mjs'
import { denSite } from './site.mjs'
import { cloudflareTurn } from './turn.mjs'

const preview = process.argv[2] === '--preview'
const port = Number(process.env.PORT ?? (preview ? 4761 : 4762))
if (preview && process.env.SUBKEY_PUBLIC_ORIGIN !== undefined) throw new Error('Preview seats are local only.')
const site = preview ? null : denSite(port, process.env.SUBKEY_PUBLIC_ORIGIN)
if (site?.secure) site.turn = cloudflareTurn(process.env)
const directory = process.env.LOUNGE_DATA ?? `${import.meta.dirname}/data`
if (!preview) {
  process.umask(0o077)
  mkdirSync(directory, { recursive: true, mode: 0o700 })
}
const file = site?.secure ? 'subkey-live.sqlite' : 'subkey.sqlite'
const store = preview ? previewStore() : new PersonalStore(`${directory}/${file}`, process.env.SUBKEY_OWNER_DID)
if (!preview) store.setPlexHost(process.env.SUBKEY_PLEX_HOST)
const app = express()
app.disable('x-powered-by')
if (!site?.secure) {
  const stats = new DatabaseSync(':memory:')
  const counts = new Counter({ exec(sql, ...params) {
    const rows = stats.prepare(sql).all(...params)
    return { one: () => rows[0] }
  } }, () => store.radar())
  async function count(req, res) {
    const request = new Request(`http://${req.headers.host}/counts`, { method: req.method, headers: req.headers })
    const response = await countRequest(request, counts)
    res.status(response.status).set(Object.fromEntries(response.headers)).send(await response.text())
  }
  app.all('/counts', count)
  if (preview) {
    const party = express()
    party.all('/counts', count)
    party.get('/radar', (_req, res) => res.set('Cache-Control', 'no-store').json({ ...store.radar(), preview: true }))
    party.post('/api/nearby', express.json({ limit: 256 }), scanRoute(store.signals))
    party.use(express.static(`${import.meta.dirname}/dist/party`))
    party.listen(port - 1, '127.0.0.1', () => console.log(`Standalone → http://127.0.0.1:${port - 1}/`))
  }
}
app.use(appFor(store, site && await oauthClient(site), null, site))
const origin = site?.origin ?? `http://127.0.0.1:${port}`
const server = app.listen(port, '127.0.0.1', () => console.log(`Subkey → ${origin}/party/\nDen → ${origin}/`))
attachRealtime(server, store, site)
