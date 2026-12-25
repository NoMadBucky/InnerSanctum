// Exercise the persistent stack using new credentials, storage and ephemeral
// loopback ports. This script never opens Keychain or the owner's directories.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { financeSource, pinnedReader } from '../finance.mjs'
import { privateJSON } from '../preferences.mjs'
import { connect, connection, disconnect, renewReader, selectAccounts } from './connection.mjs'
import { install, lastBackup, restoreNew, verifiedBackup } from './manage.mjs'
import { loadService, removeRehearsal, testTarget } from './service.mjs'

process.umask(0o077)
const base = mkdtempSync(join(realpathSync(tmpdir()), 'finance-rehearsal-'))
const target = testTarget(base)
const restored = testTarget(mkdtempSync(join(base, 'recover-')), 'restore')

function credentials() {
  function item() {
    let value
    return { has: () => !!value, read: () => value, add(input) { assert(!value); value = input } }
  }
  return { owner: item(), recovery: item() }
}

async function browserLogin(app, password, oldSession) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
  try {
    const page = await browser.newPage()
    const origin = `http://127.0.0.1:${app.ports()[0]}`
    const other = []
    if (oldSession) {
      await page.context().addCookies(oldSession)
      const response = await page.request.get(origin + '/accounts', { maxRedirects: 0 })
      assert([302, 303].includes(response.status()))
      await page.context().clearCookies()
    }
    await page.route(/^https?:/, route => {
      const { origin: requestOrigin } = new URL(route.request().url())
      if (requestOrigin === origin) return route.continue()
      other.push(requestOrigin)
      return route.abort()
    })
    await page.goto(origin + '/')
    await page.locator('input[name=email]').fill('owner@household.invalid')
    await page.locator('input[name=password]').fill(password)
    await page.locator('form[action="/sessions"] [type=submit]').click()
    await page.waitForURL(origin + '/')
    assert.equal((await page.request.get(origin + '/accounts', { maxRedirects: 0 })).status(), 200)
    assert.deepEqual(other, [])
    const cookies = await page.context().cookies()
    assert(cookies.length)
    return cookies
  } finally { await browser.close() }
}

async function dashboard(app) {
  const { start } = await import('../server.mjs')
  const { chromium } = await import('playwright-core')
  const directory = app.target.workspace
  const readerPort = app.ports()[1]
  const finance = financeSource({ directory, readerPort })
  const { origin, server } = await start(directory, 0, { finance, reading: null })
  let browser
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('WebAuthn.enable')
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
      hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
    const errors = []
    let reads = 0
    page.on('pageerror', () => errors.push('script'))
    await page.route(/^https?:/, route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) {
        errors.push('external request')
        return route.abort()
      }
      if (url.pathname === '/finance') reads++
      return route.continue()
    })
    const click = name => page.getByRole('button', { name, exact: true }).click()
    await page.goto(pathToFileURL(join(directory, 'Setup.html')).href, { waitUntil: 'commit' })
    await page.waitForURL(origin + '/')
    await click('Create passkey')
    await click('Unlock with passkey')
    await page.locator('#home-finance a[href="#finance=retirement"]').click()
    await page.locator('[data-plan=savings]').waitFor()
    assert.equal(reads, 0)
    await page.locator('#finance-summary').click()
    await page.locator('#finance-body').waitFor()
    assert.match(await page.locator('#finance-worth').innerText(), /\$237\.66/)
    await page.locator('#finance-accounts button').first().click()
    assert.match(await page.locator('#finance-rows').innerText(), /Bakery/)
    assert.doesNotMatch(await page.locator('#finance').innerText(), /Unlisted account|receipt-/)
    await page.locator('#finance-nav [data-target=statement]').click()
    await page.locator('#finance-opening').fill('250')
    await page.locator('#finance-closing').fill('237.66')
    await click('Compare')
    assert.match(await page.locator('#finance-result').innerText(), /Balances agree/)
    assert.equal(reads, 1)
    await click('Lock')
    await page.locator('#workspace').waitFor({ state: 'detached' })
    assert.doesNotMatch(await page.locator('body').textContent(), /Bakery|Manual checking|237\.66/)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
}

function addExamples(app) {
  assert.match(app.target.project, /^is-finance-test-[a-f0-9]{16}$/)
  app.compose(['exec', '-T', 'web', 'bin/rails', 'runner', '-'], 'create isolated examples', `
    raise unless Setting["inner_sanctum_instance"] == "${app.state.id}" && !Account.exists?
    family = Family.sole
    Time.use_zone(family.timezone) do
      checking, reserve = ["Manual checking", "Unlisted account"].map do |name|
        Account.create_and_sync({ family: family, owner: User.sole, name: name, currency: "USD",
          accountable_type: "Depository", balance: 250 }, opening_balance_date: Date.current.beginning_of_month - 1,
          skip_initial_sync: true)
      end
      entry = checking.entries.create!(name: "Bakery", date: Date.current, amount: 12.34, currency: "USD",
        entryable: Transaction.new(category: family.categories.find_by!(name: "Groceries")))
      pixels = [
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDv9xAAAAABJRU5ErkJggg=="
      ]
      pixels.each_with_index do |data, i|
        entry.entryable.attachments.attach(io: StringIO.new(Base64.strict_decode64(data)),
          filename: "receipt-#{i}.png", content_type: "image/png")
      end
      [checking, reserve].each { |account| Balance::Materializer.new(account, strategy: :forward).materialize_balances }
      raise unless ActiveStorage::Blob.count == 2
    end`)
}

async function read(app, remote = false) {
  const source = financeSource({ directory: app.target.workspace, remote, readerPort: app.ports()[1] })
  return source?.(0, new AbortController().signal)
}

async function denied(app, oldKey) {
  const get = pinnedReader(app.certificate(), app.ports()[1])
  const response = await get('/api/v1/transactions', { headers: { 'X-Api-Key': oldKey }, signal: AbortSignal.timeout(8000) })
  await response.body?.cancel()
  assert.equal(response.status, 401)
}

// Simulate a command interrupted after issuance but before the settings
// switch. Also exercise replacement after expiry, using this fixture only.
async function renewalChecks(app, id) {
  assert.match(app.target.project, /^is-finance-test-[a-f0-9]{16}$/)
  const previous = connection(app), first = previous.managed.apiKey
  const current = () => app.rails('reader', { apiKey: connection(app).managed.apiKey })
  const remaining = Date.parse(current().expires) - Date.now()
  assert(remaining > 89 * 86400000 && remaining <= 91 * 86400000)
  const interrupted = app.rails('select', { accounts: [id], apiKey: first, renew: true })
  assert(interrupted.created && interrupted.apiKey !== first && current().extra)
  assert.deepEqual(connection(app), previous)
  assert.equal((await read(app)).netWorth, 23766)
  const expires = await renewReader(app)
  const second = connection(app).managed.apiKey
  assert(second !== first && second !== interrupted.apiKey)
  assert.deepEqual(current(), { expires, extra: false })
  await denied(app, first)
  await denied(app, interrupted.apiKey)
  app.compose(['exec', '-T', 'web', 'bin/rails', 'runner', '-'], 'expire the disposable reader', `
    raise unless Setting["inner_sanctum_instance"] == "${app.state.id}" && Family.sole.name == "Household"
    User.sole.api_keys.active.sole.update!(expires_at: 1.minute.ago)`)
  assert.deepEqual(current(), { expires: null, extra: false })
  await denied(app, second)
  await assert.rejects(read(app))
  const renewed = await renewReader(app)
  assert.deepEqual(current(), { expires: renewed, extra: false })
  const key = connection(app).managed.apiKey
  assert(key !== second)
  await denied(app, second)
  return key
}

console.log(`Rehearsing ${target.project}`)
try {
  mkdirSync(target.workspace, { mode: 0o700 })
  const items = credentials(), next = credentials()
  const initial = await install(target, items)
  const app = loadService(target)
  assert.equal(lastBackup(app), basename(initial))
  await assert.rejects(install(target, next), /state already exists/)
  assert(!next.owner.has() && !next.recovery.has())
  assert.deepEqual(app.rails('list'), { accounts: [] })
  const cookies = process.argv.includes('--browser') && await browserLogin(app, items.owner.read())
  await connect(app, 'local')
  assert.deepEqual(Object.keys(await read(app)).sort(), ['localEditor', 'setup', 'today'])
  assert.deepEqual(app.rails('reader'), { expires: null, extra: false })
  assert.equal(await read(app, true), undefined)
  console.log('Empty installation, first restore, closed registration, private ports and keyless setup verified.')
  addExamples(app)
  const { accounts } = app.rails('list')
  const [id] = accounts.find(([, name]) => name === 'Manual checking')
  assert.equal(accounts.length, 2)
  const choices = { accounts: [{ id, source: 'Statement', owner: 'Household' }], upcoming: true, netWorthHistory: true }
  const previous = connection(app)
  await assert.rejects(selectAccounts(app, previous, { ...choices, accounts: [{ id: randomUUID() }] }))
  assert.deepEqual(connection(app), previous)
  await selectAccounts(app, previous, choices)
  const key = await renewalChecks(app, id)
  const snapshot = await read(app)
  assert.deepEqual([snapshot.accounts.length, snapshot.netWorth, snapshot.spending, snapshot.transactions.length],
    [1, 23766, 1234, 1])
  assert(!JSON.stringify(snapshot).includes(key) && !JSON.stringify(snapshot).includes(id))
  assert.doesNotMatch(JSON.stringify(snapshot), /Unlisted account|receipt-/)
  if (cookies) await dashboard(app)
  console.log('Selection, exclusion, on-demand TLS reads, rollback, interrupted renewal, expiry and old-key denial verified.')
  app.stop()
  const restarted = loadService(target)
  assert.deepEqual(await restarted.up(), { ready: true, empty: false })
  assert.equal((await read(restarted)).netWorth, snapshot.netWorth)
  const recoveryKey = items.recovery.read()
  const saved = await verifiedBackup(restarted, recoveryKey)
  assert.equal(lastBackup(restarted), basename(saved))
  assert.equal((await read(restarted)).netWorth, snapshot.netWorth)
  await assert.rejects(restoreNew(target, next, saved, assert.fail), /state already exists/)
  await assert.rejects(restoreNew(restored, next, saved, () => randomBytes(32).toString('hex')))
  assert(!existsSync(restored.directory) && !next.owner.has() && !next.recovery.has())
  console.log('Restart, encrypted backup, reopening the original and wrong-key rejection verified.')
  console.log(`Restoring in ${restored.project}`)
  const copy = await restoreNew(restored, next, saved, () => recoveryKey)
  assert(!copy.running().length && !lastBackup(copy) && !connection(copy))
  assert(next.owner.read() !== items.owner.read() && next.recovery.read() !== recoveryKey)
  assert.notEqual(copy.state.id, app.state.id)
  assert.notEqual(copy.certificate(), app.certificate())
  assert.deepEqual(privateJSON(restored.directory, 'previous-selection.json'), choices)
  assert.deepEqual(await copy.up(), { ready: true, empty: false })
  await denied(copy, key)
  if (cookies) await browserLogin(copy, next.owner.read(), cookies)
  const fresh = await verifiedBackup(copy, next.recovery.read())
  assert.equal(lastBackup(copy), basename(fresh))
  mkdirSync(restored.workspace, { mode: 0o700 })
  await connect(copy, 'both')
  await selectAccounts(copy, connection(copy), choices)
  const recovered = await read(copy, true)
  assert.equal(recovered.localEditor, undefined)
  assert.equal(recovered.netWorth, snapshot.netWorth)
  assert.deepEqual(recovered.transactions, snapshot.transactions)
  disconnect(app)
  assert.equal(await read(app), undefined)
  await denied(app, key)
  assert.equal((await read(copy)).netWorth, snapshot.netWorth)
  console.log('Full recovery, both receipts, new owner password, fresh backup, revocation and installation separation verified.')
  if (cookies) console.log('Browser sign-in, passkey dashboard, account review, statement, lock and old-session denial verified.')
} finally {
  if (existsSync(join(restored.directory, 'instance.json'))) removeRehearsal(restored)
  if (existsSync(join(target.directory, 'instance.json'))) removeRehearsal(target)
  rmSync(base, { recursive: true, force: true })
}
