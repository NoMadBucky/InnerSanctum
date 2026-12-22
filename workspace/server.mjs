import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalog } from './catalog.mjs'
import { createChat } from './chat.mjs'
import { Denied, Passkeys } from './passkeys.mjs'
import { preferences, updatePreferences } from './preferences.mjs'
import { readPreview } from './previews.mjs'
import { TrustedBrowsers } from './trusted.mjs'

const read = path => readFileSync(join(import.meta.dirname, path))
const page = read('public/index.html').toString()
const assets = new Map([
  ['/app.css', ['text/css', read('public/app.css')]],
  ['/app.js', ['text/javascript', read('public/app.js')]],
  ['/connections.js', ['text/javascript', read('public/connections.js')]],
  ['/desk.js', ['text/javascript', read('public/desk.js')]],
  ['/chat.js', ['text/javascript', read('public/chat.js')]],
  ['/trusted.js', ['text/javascript', read('public/trusted.js')]],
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
const privateRoutes = new Set([
  '/preview', '/active', '/check', '/close', '/lock', '/lock-all', '/preferences',
  '/chat/status', '/chat/connect', '/chat/stop', '/chat',
])
const localChat = createChat()
const listeners = new Set()

function revoke(grants, token) {
  const session = grants.get(token)
  if (!session) return
  grants.delete(token)
  clearTimeout(session.timer)
  session.controller.abort()
}

function renew(grants, token) {
  const session = grants.get(token)
  session.expires = Date.now() + idle
  clearTimeout(session.timer)
  session.timer = setTimeout(() => revoke(grants, token), idle).unref()
}

async function serve(request, response, { keys, browsers, host, shortcut, grants, directory, chat }) {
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
  if (method !== 'POST' || !(privateRoutes.has(url) || url === '/auth/begin' || url === '/auth/finish')) {
    return response.writeHead(404).end()
  }
  if (headers.origin !== keys.origin || headers['content-type'] !== 'application/json') throw new Denied()
  const input = await body(request)
  response.setHeader('Content-Type', 'application/json')
  if (privateRoutes.has(url)) {
    const { grant, id } = input
    const session = grants.get(grant)
    if (!session || session.expires <= Date.now()) {
      revoke(grants, grant)
      throw new Denied()
    }
    if (url.startsWith('/chat')) return chat(url, input, response, session.controller.signal)
    if (url === '/preferences') {
      const { status, settings } = updatePreferences(directory, input, session.aliases)
      return response.writeHead(status).end(JSON.stringify(settings))
    }
    if (url === '/close') revoke(grants, grant)
    if (url === '/lock') {
      if (session.browser) {
        browsers.forget(session.browser)
        for (const [token, tab] of grants) if (tab.browser === session.browser) revoke(grants, token)
      } else revoke(grants, grant)
    }
    if (url === '/lock-all') {
      for (const listener of listeners) {
        if (listener.directory !== directory) continue
        listener.browsers.forget()
        for (const token of listener.grants.keys()) revoke(listener.grants, token)
      }
    }
    if (url === '/active') renew(grants, grant)
    if (url !== '/preview') return response.writeHead(204).end()
    const asset = await readPreview(id)
    if (session.controller.signal.aborted || session.expires <= Date.now()) throw new Denied()
    if (!asset) return response.writeHead(404).end()
    return response.writeHead(200, { 'Content-Type': asset.type }).end(asset.content)
  }
  if (url === '/auth/begin') {
    if (input.action === 'resume') return response.end(JSON.stringify(browsers.begin(input.id)))
    return response.end(JSON.stringify(await keys.begin(input.action, input.setup)))
  }
  let browser
  if (input.action === 'resume') {
    browser = browsers.finish(input)
  } else {
    const state = await keys.finish(input.challenge, input.credential)
    if (state !== 'unlocked') return response.end(JSON.stringify({ registered: true }))
    if (input.remember) browser = browsers.remember(input.remember)
  }
  // The snapshot is returned once. Each origin has its own bounded grant map.
  const snapshot = catalog()
  const grant = randomBytes(32).toString('base64url')
  if (grants.size >= 32) revoke(grants, grants.keys().next().value)
  const aliases = new Set(snapshot.projects.map(project => project.alias))
  grants.set(grant, { controller: new AbortController(), aliases, browser })
  renew(grants, grant)
  response.end(JSON.stringify({ ...snapshot, settings: preferences(directory), grant, idle, remembered: !!browser }))
}

function tailnetOrigin(name) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(name)) {
    throw new Error('Supply the full MagicDNS name of this Mac, without a scheme, port or trailing dot.')
  }
  return `https://${name}:8765`
}

export async function start(directory, port = 8765, { tailnet, redirectTo, chat = localChat } = {}) {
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
    const workspace = { keys, browsers: new TrustedBrowsers(keys), host, shortcut, grants, directory, chat }
    listeners.add(workspace)
    server.once('close', () => {
      listeners.delete(workspace)
      for (const token of grants.keys()) revoke(grants, token)
      keys.db.close()
    })
    server.on('request', (request, response) => {
      serve(request, response, workspace).catch(error => {
        const denied = error instanceof Denied
        if (!denied) console.error('Workspace request failed:', error.code ?? error.name)
        if (response.headersSent) return response.destroy()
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
