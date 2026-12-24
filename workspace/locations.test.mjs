import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { copyEvidence, gatheredSources, locationCount } from './public/locations.js'

const proof = { source: 'A', id: '1', name: 'Eagle.png', size: 1024, attached: true,
  sha256: 'a'.repeat(64), checkedAt: '2026-01-01T00:00:00Z' }
test('copy evidence requires positive sizes and both full reads before calling a match verified', () => {
  const other = { ...proof, source: 'B', name: 'Print.png' }
  const kind = (a, b) => copyEvidence(a, [a, b]).map(peer => peer.kind)
  assert.deepEqual(kind(proof, other), ['verified'])
  assert.deepEqual(kind({ ...proof, local: true, attached: false }, other), ['verified'])
  for (const fields of [{ checkedAt: null }, { attached: false }, { checkedAt: null, attached: false }]) {
    assert.deepEqual(kind(proof, { ...other, ...fields }), ['historical'])
    assert.deepEqual(kind({ ...proof, ...fields }, other), ['historical'])
  }
  assert.deepEqual(kind({ ...proof, size: 0 }, { ...other, size: 0 }), [])
  assert.deepEqual(kind(proof, { ...other, size: 1023 }), [])
  assert.deepEqual(kind(proof, { ...other, sha256: null }), [])
  assert.deepEqual(kind(proof, { ...other, sha256: 'b'.repeat(64), name: 'EAGLE.png' }), ['different'])
  assert.deepEqual(kind(proof, { ...other, sha256: 'b'.repeat(64), name: 'eagle.png', attached: false }), ['conflict'])
  assert.deepEqual(kind(proof, { ...other, sha256: null, name: 'eagle.png' }), ['name'])
})

test('Gather grouping uses the current selection and never trusts capabilities or memberships in a list', () => {
  const guest = { ...proof, attached: false, local: true, canCheck: true, projects: ['private'] }
  const selected = { id: 'mac', selectionId: 'temp', kind: 'folder', label: 'This Mac', items: [guest] }
  const groups = new Map([['temp', new Set(['one', 'two'])]])
  const [source, reopened] = gatheredSources([selected, { ...selected, selectionId: 'new' },
    { ...selected, kind: 'synology' }], groups)
  assert.equal(source.key, 'temp')
  assert.notEqual(source.label, 'This Mac')
  assert.equal(source.items[0].local, undefined)
  assert.equal(source.items[0].canCheck, undefined)
  assert.deepEqual(reopened.items[0].projects, [])
  assert.deepEqual(gatheredSources([{ ...selected, kind: 'synology' }], groups), [])
  for (const alias of ['', 'one', 'two']) assert.equal(locationCount(source, alias).count, 1)
  for (const alias of ['private', 'unassigned']) assert.equal(locationCount(source, alias).count, 0)
  assert.equal(locationCount(reopened, 'unassigned').count, 1)
  assert.equal(locationCount({ key: 'mac' }, 'one', { checked: 0 }).incomplete, true)
})

for (const engine of [chromium, webkit]) {
  const executablePath = process.env[engine.name().toUpperCase()] || engine.executablePath()
  test(`Locations: offline proof walkthrough, paging, phone and keyboard in ${engine.name()}`,
    { skip: !existsSync(executablePath) && `Set ${engine.name().toUpperCase()} to a local executable`, timeout: 45_000 }, async t => {
      const directory = mkdtempSync(join(tmpdir(), 'sanctum-locations-test-'))
      t.after(() => rmSync(directory, { recursive: true, force: true }))
      const file = execFileSync(process.execPath, [join(import.meta.dirname, 'locations-sample.mjs')], {
        cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
      }).trim()
      assert.equal(statSync(file).mode & 0o777, 0o600)
      const html = readFileSync(file, 'utf8')
      assert.match(html, /connect-src 'none'/)
      assert.doesNotMatch(html, /@@|SimpleWebAuthnBrowser|\/Users\/|file:\/\/|\/auth\/|project-registry\.md/)
      const browser = await engine.launch({ executablePath })
      t.after(() => browser.close())
      // WebKit's offline emulation also blocks file: navigation. Deny any
      // HTTP(S) request explicitly in both engines, on top of the file CSP.
      const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce' })
      await page.route(/^https?:/, route => route.abort())
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
      page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
      page.setDefaultTimeout(6000)
      await page.goto(pathToFileURL(file).href)
      const evidence = page.locator('.loc-evidence')
      await evidence.getByText('Verified match').waitFor()
      assert.deepEqual(await evidence.locator('article').evaluateAll(nodes => nodes.map(n => n.dataset.match)),
        ['verified', 'historical', 'conflict', 'different'])
      const button = name => page.getByRole('button', { name })
      const menu = page.getByLabel('File source')
      await menu.focus()
      for (const value of ['saved', 'studio', 'gather']) {
        await menu.selectOption(value)
        assert.ok(await menu.evaluate(node => document.activeElement === node))
      }
      await button('Next').press('Enter')
      assert.equal(await page.getByLabel('File page').inputValue(), '2')
      await button('Previous').click()
      await button(/Blonien Cove 2027 · Cove USB/).press('Enter')
      await page.locator('.loc-results button').last().filter({ hasText: /Proof 1/ }).waitFor()
      assert.equal(await page.locator('.loc-results button').count(), 2)
      await button('Find offline').tap()
      await page.locator('.loc-results button').nth(3).waitFor()
      await page.getByRole('searchbox').fill('Proof 1/ eagle')
      await page.locator('.loc-file').getByText(/Earlier revision/).waitFor()
      assert.equal(await page.locator('.loc-results button').count(), 1)
      assert.doesNotMatch(page.url(), /Eagle|Proof|USB/i)
      assert.equal(await evidence.getByText('Verified match').count(), 0)
      for (const width of [1920, 1024, 936, 820, 500, 390, 320]) {
        await page.setViewportSize({ width, height: 680 })
        assert.ok(await page.evaluate(() => ['#explorer', '#locations', '.loc-matrix', '.loc-results', '.loc-file']
          .every(selector => {
            const node = document.querySelector(selector)
            return node.scrollWidth <= node.clientWidth + 1
          })), `width ${width}`)
      }
      await page.locator('.loc-results button').tap()
      await page.locator('.loc-file:focus').waitFor()
      await button('Back to files').press('Enter')
      await page.locator('.loc-results [aria-pressed=true]:focus').waitFor()
      await button('Reset view').click()
      await page.waitForFunction(() => document.querySelector('[data-match=verified]'))
      assert.equal(await page.getByRole('searchbox').inputValue(), '')
      assert.deepEqual(errors, [])
    })
}
