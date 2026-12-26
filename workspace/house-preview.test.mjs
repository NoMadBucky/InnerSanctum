import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'

for (const engine of [chromium, webkit]) {
  const executablePath = process.env[engine.name().toUpperCase()] || engine.executablePath()
  test(`Home Hub offline example: source quality, plan and cleanup in ${engine.name()}`,
    { skip: !existsSync(executablePath), timeout: 30_000 }, async t => {
      const root = mkdtempSync(join(tmpdir(), 'test-home-example-'))
      t.after(() => rmSync(root, { recursive: true, force: true }))
      const file = execFileSync(process.execPath, [join(import.meta.dirname, 'house-preview.mjs')], {
        cwd: root, env: { TMPDIR: root }, encoding: 'utf8',
      }).trim()
      assert.equal(dirname(dirname(file)), root)
      assert.equal(statSync(file).mode & 0o777, 0o600)
      const html = readFileSync(file, 'utf8')
      assert.match(html, /connect-src 'none'/)
      assert.doesNotMatch(html, /@@|\/auth\/|\/Users\/|\.ts\.net|homeassistant\.local|192\.168\.|owner\.sqlite|project-registry\.md/)
      const browser = await engine.launch({ executablePath })
      t.after(() => browser.close())
      const page = await browser.newPage({ offline: engine === chromium, viewport: { width: 1440, height: 960 } })
      const errors = []
      page.on('pageerror', err => errors.push(err.message))
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
      await page.route(/^https?:/, route => {
        errors.push(route.request().url())
        return route.abort()
      })
      page.setDefaultTimeout(4500)
      await page.goto(pathToFileURL(file).href)
      const click = name => page.getByRole('button', { name, exact: true }).click()
      const hub = page.locator('#hub'), air = page.locator('#indoor-air'), room = page.locator('#room-presence')
      const frame = page.locator('#aura')
      async function fits(panel) {
        for (const width of [1440, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 800 })
          assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${panel} at ${width}`)
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          if (panel === room) {
            const tops = await room.locator('.presence-summary button').evaluateAll(buttons => buttons.map(b => b.getBoundingClientRect().top))
            assert.equal(tops[0], tops[1], `Keep the plan and Stop buttons together at ${width}`)
          }
        }
      }
      await hub.getByText('CO₂ median up 84 ppm').waitFor()
      assert.equal(await room.innerHTML(), '')
      await fits(hub)
      await click('Aura Ink')
      await frame.getByText('Wi-Fi 5 GHz · Reported on').waitFor()
      await fits(frame)
      await click('Refresh Aura Wi-Fi')
      assert.equal(await frame.locator('a').count(), 0)
      await click('Close Aura Ink')
      assert.equal(await frame.innerHTML(), '')
      await click('Compare hours')
      await air.getByText('CO₂ up 84 ppm').waitFor()
      assert.match(await air.innerText(), /Previous hour · 12\/12[\s\S]*Last hour · 12\/12/)
      assert.equal(await air.getByLabel('History period').inputValue(), '2')
      await fits(air)
      await air.getByRole('button', { name: /Total VOCs/ }).click()
      assert.match(await air.innerText(), /High 364 ppb/)
      await air.getByRole('button', { name: /Radon · long term/ }).click()
      assert.match(await air.innerText(), /long-term average hourly/)
      assert.equal(await air.locator('.air-intervals').count(), 0)
      await click('Close indoor air')
      assert.equal(await air.innerHTML(), '')
      await click('Gaps')
      await hub.getByText('Hourly comparison paused').waitFor()
      await click('Aura Ink')
      await frame.getByText('Wi-Fi · Reported off').waitFor()
      assert.match(await frame.innerText(), /Possible match by name/)
      await click('Close Aura Ink')
      await click('Compare hours')
      await air.getByText('2 gaps between readings · Longest 15 min').waitFor()
      assert.match(await air.innerText(), /10\/12[\s\S]*11\/12[\s\S]*no consecutive gaps/)
      await click('Close indoor air')
      await click('Room presence')
      await room.getByText('Sensor unavailable').waitFor()
      await room.getByText('Toward sensor').waitFor()
      await click('Show floor plan')
      await room.locator('.presence-floor img').waitFor()
      assert.deepEqual(await room.locator('.presence-floor span').allTextContents(), ['2', '1'])
      await fits(room)
      await click('Stop')
      assert.equal(await room.locator('img, polygon, .presence-room').count(), 0)
      await click('View live')
      await room.getByText('Toward sensor').waitFor()
      await click('Close room presence')
      assert.equal(await room.innerHTML(), '')
      await click('Stale')
      await hub.getByText(/Previous ·/).first().waitFor()
      await click('Aura Ink')
      await frame.getByText('Gateway unavailable').waitFor()
      assert.doesNotMatch(await frame.innerText(), /Reported on|5 GHz/)
      await click('Close Aura Ink')
      assert.ok(await hub.locator('.house-change').isHidden())
      assert.doesNotMatch(await hub.innerText(), /cooler than indoors/)
      await click('Indoor air')
      await air.getByText(/Waiting for a fresh monitor/).waitFor()
      await click('Close indoor air')
      await hub.getByRole('button', { name: /Outside/ }).click()
      await page.getByText('Regional temperature').waitFor()
      await click('Close')
      await hub.getByRole('link', { name: /Network/ }).click()
      await page.getByText('Gateway inventory').waitFor()
      await click('Close')
      await page.reload()
      await hub.getByText('CO₂ median up 84 ppm').waitFor()
      assert.deepEqual(errors, [])
    })
}
