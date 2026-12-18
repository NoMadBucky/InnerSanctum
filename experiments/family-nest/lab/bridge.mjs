import { createServer } from 'node:http'
import { openFamily } from './family.mjs'
import { LabError } from './validation.mjs'
import { members } from './roster.mjs'

// The gateway exposes only this fixture API to the Debug simulator on Mac loopback.
// Login tokens, passwords, membership management and arbitrary XRPC stay inside.
let family = await openFamily()
let openedAt = Date.now()
async function handle(path, id, change) {
  if (Date.now() - openedAt > 45 * 60_000) {
    family = await openFamily()
    openedAt = Date.now()
  }
  const viewer = family.seats.get(id)
  if (path.startsWith('/blob/')) {
    const [, , from, key] = path.split('/')
    return family.mail.download(viewer, from, key)
  }
  const store = family[path.slice(1)]
  if (change !== undefined) await store.save(viewer, change)
  return store.snapshot(viewer)
}

async function readChange(req, limit) {
  if (req.method === 'GET') return
  if (req.method !== 'POST') throw new LabError(405, 'Use GET or POST.')
  if (req.headers['content-type'] !== 'application/json') throw new LabError(415, 'Expected JSON.')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new LabError(413, 'The request is too large.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks))
  } catch {
    throw new LabError(400, 'Malformed request.')
  }
}

// A single queue also keeps duplicate replies and expiry sweeps from racing.
let ready = Promise.resolve()
const server = createServer(async (req, res) => {
  function respond(status, data) {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  try {
    if (req.headers.host !== '127.0.0.1:4781' || req.headers.origin) throw new LabError(403, 'Local simulator only.')
    if (req.url === '/health' && req.method === 'GET') return respond(200, { ready: true })
    const url = new URL(req.url, 'http://127.0.0.1:4781')
    const id = url.searchParams.get('as')
    const blob = req.method === 'GET' && /^\/blob\/[a-z]+\/[a-f0-9-]+$/.test(url.pathname)
    if ((!blob && !['/calendar', '/checkins', '/mail'].includes(url.pathname)) || !members.some(m => m.id === id)) {
      throw new LabError(404, 'Unknown activity or lab seat.')
    }
    const change = await readChange(req, url.pathname === '/mail' ? 1_400_000 : 16_384)
    const result = ready.then(() => handle(url.pathname, id, change))
    ready = result.then(() => {}, () => {})
    respond(200, await result)
  } catch (error) {
    if (error instanceof LabError) {
      respond(error.status, { message: error.message })
    } else {
      console.error('Activity unavailable:', error.name, error.status)
      respond(503, { message: 'The lab could not confirm the change. Refresh or try again.' })
    }
  }
})
server.listen(4781, '0.0.0.0', () => console.log('Family Nest simulator lab ready.'))
