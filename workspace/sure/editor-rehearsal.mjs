// A disposable household and a loopback TLS proxy simulate the two editor
// addresses. No real Tailscale route, identity, sign-in or Keychain access.
import assert from 'node:assert/strict'
import { createHash, X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { connect, connection, disconnect } from './connection.mjs'
import { install, lastBackup } from './manage.mjs'
import { changeEditor, loadService, protectedBytes, removeRehearsal, testTarget } from './service.mjs'

process.umask(0o077)
const base = mkdtempSync(join(realpathSync(tmpdir()), 'finance-editor-'))
const target = testTarget(base)
const host = 'test-mac.example.ts.net', login = 'owner@example.invalid'
const origin = `https://${host}:8767`
const item = () => {
  let value
  return { has: () => !!value, read: () => value, add(input) { assert(!value); value = input } }
}

async function checkLogin(app, password) {
  const [local, , port] = app.ports()
  const cert = app.certificate()
  const key = protectedBytes(join(target.directory, 'gateway'), 'reader.key')
  const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64')
  let identity = login
  const forward = req => {
    const headers = { ...req.headers, 'tailscale-user-login': identity }
    return request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers })
  }
  const proxy = createServer({ cert, key }, (req, res) => {
    const upstream = forward(req)
    upstream.on('response', reply => {
      res.writeHead(reply.statusCode, reply.headers)
      reply.pipe(res)
    })
    upstream.on('error', () => res.destroy())
    req.pipe(upstream)
  })
  const sockets = new Set()
  proxy.on('upgrade', (req, client, head) => {
    const upstream = forward(req)
    upstream.on('error', () => client.destroy())
    upstream.on('response', reply => { reply.destroy(); client.destroy() })
    upstream.on('upgrade', (reply, server, rest) => {
      const fields = Object.entries(reply.headers).map(([key, value]) => `${key}: ${value}`)
      client.write(['HTTP/1.1 101 Switching Protocols', ...fields, '', ''].join('\r\n'))
      if (head.length) server.write(head)
      if (rest.length) client.write(rest)
      for (const socket of [client, server]) {
        sockets.add(socket)
        socket.on('error', () => socket.destroy())
        socket.on('close', () => { sockets.delete(socket); client.destroy(); server.destroy() })
      }
      client.pipe(server).pipe(client)
    })
    upstream.end()
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  let browser
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-proxy-server',
      `--ignore-certificate-errors-spki-list=${pin}`, `--host-resolver-rules=MAP ${host}:8767 127.0.0.1:${proxy.address().port}, EXCLUDE localhost`] })
    // Observe every redirect and keep cached pages out of the identity checks.
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
    const mac = `http://127.0.0.1:${local}`
    const outside = []
    await page.route(/^https?:/, route => {
      const address = new URL(route.request().url())
      if ([origin, mac].includes(address.origin)) return route.continue()
      outside.push(address.origin)
      return route.abort()
    })
    page.setDefaultTimeout(12000)
    identity = 'other@example.invalid'
    assert.equal((await page.goto(origin + '/')).status(), 403)
    identity = login
    for (const url of [origin, mac]) {
      await page.goto(url + '/accounts')
      await page.waitForURL(url + '/sessions/new')
      await page.locator('input[name=email]').fill('owner@household.invalid')
      await page.locator('input[name=password]').fill(password)
      const [reply] = await Promise.all([
        page.waitForResponse(r => r.url() === url + '/sessions' && r.request().method() === 'POST'),
        page.locator('form[action="/sessions"] [type=submit]').click()
      ])
      assert([302, 303].includes(reply.status()), `Sign-in response: ${reply.status()}`)
      assert.equal(new URL(reply.headers().location, url).href, url + '/')
      await page.waitForURL(url + '/')
      assert.equal((await page.goto(url + '/accounts')).status(), 200)
      assert.equal(page.url(), url + '/accounts')
      const cookies = await page.context().cookies(url)
      const session = cookies.find(c => c.name === 'session_token')
      assert(session?.httpOnly)
      if (url === origin) {
        assert(cookies.every(c => c.domain === host && c.secure && c.sameSite === 'Strict'))
        assert.equal(await page.evaluate(() => new Promise(resolve => {
          const cable = new WebSocket('/cable', 'actioncable-v1-json')
          const timer = setTimeout(() => cable.close(), 8000)
          cable.onmessage = event => {
            clearTimeout(timer)
            resolve(JSON.parse(event.data).type)
            cable.close()
          }
          cable.onclose = () => resolve('closed')
        })), 'welcome')
        identity = 'other@example.invalid'
        assert.equal((await page.goto(url + '/accounts')).status(), 403)
        identity = login
      }
    }
    assert.deepEqual(outside, [])
  } finally {
    await browser?.close()
    for (const socket of sockets) socket.destroy()
    proxy.closeAllConnections()
    await new Promise(resolve => proxy.close(resolve))
  }
}

try {
  mkdirSync(target.workspace, { mode: 0o700 })
  const items = { owner: item(), recovery: item() }
  await install(target, items)
  const app = loadService(target)
  assert(lastBackup(app))
  console.log('Disposable household and verified backup ready.')
  const remote = await changeEditor(app, { host, login })
  await connect(remote, 'both')
  assert.equal(connection(remote).managed.editor, host)
  await checkLogin(remote, items.owner.read())
  console.log('Two independent editor sign-ins and account pages passed. Wrong Tailscale user denied even with an active Sure session.')
  disconnect(remote)
  const restored = await changeEditor(remote, undefined)
  assert.equal(restored.ports().length, 2)
  assert.equal(lastBackup(restored), lastBackup(app))
  console.log('Restored the original two loopback bindings and verified the backup receipt.')
} finally {
  if (existsSync(join(target.directory, 'instance.json'))) removeRehearsal(target)
  rmSync(base, { recursive: true, force: true })
}
