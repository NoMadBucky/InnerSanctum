import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalog } from './catalog.mjs'
import { Denied, Passkeys } from './passkeys.mjs'
import { readPreview } from './previews.mjs'

const read = path => readFileSync(join(import.meta.dirname, path))
const page = read('public/index.html').toString()
const assets = new Map([
  ['/app.css', ['text/css', read('public/app.css')]],
  ['/app.js', ['text/javascript', read('public/app.js')]],
  ['/mark.svg', ['image/svg+xml', read('public/mark.svg')]],
  ['/lake.svg', ['image/svg+xml', read('public/lake.svg')]],
  ['/passkeys.js', ['text/javascript', read('node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js')]],
  ['/serif.woff2', ['font/woff2', read('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-standard-normal.woff2')]],
  ['/sans.woff2', ['font/woff2', read('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2')]],
])

async function body(request) {
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > 65_536) throw new Denied()
    chunks.push(chunk)
  }
  let input
  try { input = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new Denied() }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Denied()
  return input
}

const idle = 15 * 60_000
const previewRoutes = new Set(['/preview', '/active', '/lock'])

async function serve(request, response, keys, host, shortcut, grants) {
  const { method, url, headers } = request
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-DNS-Prefetch-Control', 'off')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  response.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob:; media-src blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'")
  if (shortcut && headers.host === shortcut.host && url === '/' && ['GET', 'HEAD'].includes(method)) {
    // The short name is only a convenience. No credentials or fragments travel through it.
    return response.writeHead(302, { Location: `${shortcut.origin}/#` }).end()
  }
  if (headers.host !== host) throw new Denied()
  if (method === 'GET' && url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return response.end(page.replace('@@ENROLLED@@', String(keys.enrolled))
      .replaceAll('@@CONNECTION@@', keys.rpID === 'localhost' ? 'This Mac only' : 'Private tailnet'))
  }
  if (method === 'GET' && assets.has(url)) {
    const [type, content] = assets.get(url)
    response.writeHead(200, { 'Content-Type': type })
    return response.end(content)
  }
  if (method !== 'POST' || !(previewRoutes.has(url) || url === '/auth/begin' || url === '/auth/finish')) {
    return response.writeHead(404).end()
  }
  if (headers.origin !== keys.origin || headers['content-type'] !== 'application/json') throw new Denied()
  const input = await body(request)
  if (previewRoutes.has(url)) {
    const { grant, id } = input
    if (!(grants.get(grant) > Date.now())) {
      grants.delete(grant)
      throw new Denied()
    }
    if (url === '/lock') grants.delete(grant)
    if (url === '/active') grants.set(grant, Date.now() + idle)
    if (url !== '/preview') return response.writeHead(204).end()
    const asset = await readPreview(id)
    if (!(grants.get(grant) > Date.now())) throw new Denied()
    if (!asset) return response.writeHead(404).end()
    return response.writeHead(200, { 'Content-Type': asset.type }).end(asset.content)
  }
  response.setHeader('Content-Type', 'application/json')
  if (url === '/auth/begin') {
    return response.end(JSON.stringify(await keys.begin(input.action, input.setup)))
  }
  const state = await keys.finish(input.challenge, input.credential)
  if (state !== 'unlocked') return response.end(JSON.stringify({ registered: true }))
  // The snapshot is returned once. Only curated previews are available to the
  // unlocked tab afterwards. Each listener owns a separate, bounded grant map.
  const snapshot = catalog()
  const grant = randomBytes(32).toString('base64url')
  for (const [key, expires] of grants) if (expires <= Date.now()) grants.delete(key)
  if (grants.size >= 32) grants.delete(grants.keys().next().value)
  grants.set(grant, Date.now() + idle)
  response.end(JSON.stringify({ ...snapshot, grant, idle }))
}

function tailnetOrigin(name) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(name)) {
    throw new Error('Supply the full MagicDNS name of this Mac, without a scheme, port or trailing dot.')
  }
  return `https://${name}:8765`
}

export async function start(directory, port = 8765, { tailnet, redirectTo } = {}) {
  if (tailnet && redirectTo) throw new Error('Only the local listener can redirect a shortcut.')
  const external = tailnet && tailnetOrigin(tailnet)
  const redirect = redirectTo && tailnetOrigin(redirectTo)
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const origin = external || `http://localhost:${server.address().port}`
  const host = new URL(origin).host
  const shortcut = redirect && { host: `matterkeep:${server.address().port}`, origin: redirect }
  try {
    // Keep localhost and the HTTPS relying party independent. Never derive
    // the trusted origin or credential directory from a request header.
    const keys = new Passkeys(tailnet ? join(directory, tailnet) : directory, origin)
    const grants = new Map()
    server.once('close', () => keys.db.close())
    server.on('request', (request, response) => {
      serve(request, response, keys, host, shortcut, grants).catch(error => {
        const denied = error instanceof Denied
        if (!denied) console.error('Workspace request failed:', error.code ?? error.name)
        response.writeHead(denied ? 403 : 500).end()
      })
    })
    return { server, origin }
  } catch (error) {
    server.close()
    throw error
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.umask(0o077)
  const directory = join(homedir(), 'Library/Application Support/Inner Sanctum')
  const [, , flag, name] = process.argv
  if (flag && (flag !== '--tailscale' || !name || process.argv.length !== 4)) {
    throw new Error('Usage: node workspace/server.mjs [--tailscale <full-magicdns-name>]')
  }
  if (name) {
    const proxy = await start(directory, 18765, { tailnet: name })
    console.log(`Loopback backend for ${proxy.origin}/ ready on 127.0.0.1:18765.`)
  }
  const { origin } = await start(directory, 8765, { redirectTo: name })
  console.log(`Inner Sanctum is listening at ${origin}/ on this Mac only.`)
}
