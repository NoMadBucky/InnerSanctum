import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { treeLayout } from './public/genealogy.js'

function check(count, families, start) {
  const layout = treeLayout(count, families, start)
  const { nodes, groups, width, height } = layout
  assert.equal(nodes.length, count)
  const rows = new Map()
  for (const [id, p] of nodes.entries()) {
    assert.equal(id, p.id)
    assert.ok(p.x >= .5 && p.x <= width - .5 + 1e-7)
    assert.ok(p.y >= .5 && p.y <= height - .5 + 1e-7)
    if (!rows.has(p.y)) rows.set(p.y, [])
    rows.get(p.y).push(p.x)
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a - b)
    for (let i = 1; i < row.length; i++) assert.ok(row[i] - row[i - 1] >= .999999)
  }
  const visible = families.filter(g => g.parents.length + g.children.length > 1)
  assert.deepEqual(groups.map(({ parents, children }) => ({ parents, children })), visible)
  for (const link of groups) {
    assert.ok(link.x >= 0 && link.x <= width && link.y >= 0 && link.y <= height)
    if (link.uneven) continue
    for (const id of link.parents) assert.ok(Math.abs(nodes[id].y - link.y + .5) < 1e-7)
    for (const id of link.children) assert.ok(Math.abs(nodes[id].y - link.y - .5) < 1e-7)
  }
  return layout
}

test('Whole tree keeps disjoint households, single parents, sibling groups and unlinked people separate', () => {
  const groups = [
    { parents: [0, 1], children: [2, 3] },
    { parents: [0], children: [4] },
    { parents: [0, 5], children: [6] },
    { parents: [6, 7], children: [] },
    { parents: [], children: [8, 9] },
    { parents: [10], children: [] },
    { parents: [], children: [] },
  ]
  const before = structuredClone(groups)
  for (const start of [0, 3, 7, 8, 10, 11]) {
    const { nodes, components } = check(12, groups, start)
    assert.equal(components, 4)
    assert.equal(nodes[1].down.length, 1)
    assert.deepEqual(nodes[4].up[0].parents, [0])
    assert.equal(nodes[8].up[0].parents.length, 0)
  }
  assert.deepEqual(groups, before)
})

test('Whole tree retains all links through shared ancestors, uneven generations and cycles', () => {
  const groups = [
    { parents: [0, 1], children: [2, 3] },
    { parents: [2], children: [4] },
    { parents: [3], children: [5] },
    { parents: [4, 5], children: [6] },
  ]
  const layout = check(7, groups, 6)
  assert.equal(layout.nodes[0].down.length, 1)
  assert.equal(layout.nodes[6].y - layout.nodes[0].y, 3)
  assert.ok(!layout.groups.some(g => g.uneven))
  assert.ok(check(7, [...groups, { parents: [3], children: [6] }], 6).groups.some(g => g.uneven))
  assert.ok(check(7, [...groups, { parents: [6], children: [0] }], 6).groups.some(g => g.uneven))
})

test('Whole tree places every record at the dashboard limit in deep, wide or disconnected trees', () => {
  const count = 5000
  const ids = Array.from({ length: count - 1 }, (_, i) => i + 1)
  assert.equal(check(count, ids.map(i => ({ parents: [i - 1], children: [i] })), count - 1).height, count)
  assert.equal(check(count, [{ parents: [0], children: ids }], 0).width, count - 1)
  const singles = check(count, [], 2)
  assert.equal(singles.components, count)
  assert.ok(singles.width < 100 && singles.height < 100)
})

for (const engine of [chromium, webkit]) {
  const executablePath = process.env[engine.name().toUpperCase()] || engine.executablePath()
  test(`Whole tree: fit, follow relatives, pan, expand, change start and clear in ${engine.name()}`,
    { skip: !existsSync(executablePath), timeout: 35000 }, async t => {
      const tmp = mkdtempSync(join(tmpdir(), 'sanctum-tree-'))
      t.after(() => rmSync(tmp, { recursive: true, force: true }))
      const file = execFileSync(process.execPath, [join(import.meta.dirname, 'systems-preview.mjs'), '--genealogy'],
        { cwd: tmp, env: { TMPDIR: tmp }, encoding: 'utf8' }).trim()
      // Exercise the same panel lifecycle as dashboard navigation and lock.
      const demo = readFileSync(file, 'utf8')
      assert.ok(demo.includes('const dashboard = bindSystems('))
      writeFileSync(file, demo.replace('const dashboard = bindSystems(', 'const dashboard = window.demoDashboard = bindSystems(')
        .replace('signal: new AbortController().signal', 'signal: (window.demoSession = new AbortController()).signal'))
      const browser = await engine.launch({ executablePath })
      t.after(() => browser.close())
      const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true })
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.route(/^https?:/, route => { errors.push('network request'); return route.abort() })
      page.setDefaultTimeout(5000)
      await page.goto(pathToFileURL(file).href + '#genealogy')
      const button = name => page.getByRole('button', { name, exact: true })
      const selected = page.locator('.tree-map-person[aria-current]')
      const selectedName = () => selected.locator('strong').textContent()
      const view = page.locator('.tree-viewport')
      const transform = () => page.locator('.tree-world').evaluate(e => e.style.transform)
      const scale = () => page.locator('.tree-world').evaluate(e => new DOMMatrix(e.style.transform).a)
      const focused = target => target.evaluate(e => e === document.activeElement)
      const centered = async () => {
        const viewport = await view.boundingBox()
        const card = await selected.boundingBox()
        assert.ok(Math.abs(card.x + card.width / 2 - viewport.x - viewport.width / 2) < 2)
        assert.ok(Math.abs(card.y + card.height / 2 - viewport.y - viewport.height / 2) < 2)
      }
      const fitted = async () => {
        await page.waitForFunction(() => {
          const rect = document.querySelector('.tree-viewport').getBoundingClientRect()
          return Array.from(document.querySelectorAll('.tree-map-person')).every(e => {
            const b = e.getBoundingClientRect()
            return b.width && b.left >= rect.left && b.right <= rect.right && b.top >= rect.top && b.bottom <= rect.bottom
          })
        })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await button('Whole tree').click()
      assert.equal(await selectedName(), 'June Reed')
      assert.equal(await page.locator('.tree-map-person').count(), 20)
      assert.equal(await page.locator('.tree-joint').count(), 10)
      for (const width of [1440, 960, 390, 320, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await fitted()
      }
      await page.locator('.tree-map-person').filter({ hasText: 'Eleanor Hill' }).tap()
      assert.equal(await selectedName(), 'Eleanor Hill')
      await selected.press('ArrowUp')
      await page.locator('.tree-options .tree-person').first().press('Enter')
      assert.equal(await selectedName(), 'June Reed')
      await selected.press('ArrowUp')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      assert.equal(await selectedName(), 'Edwin Reed')
      assert.equal(await page.locator('.tree-map-person.tree-lineage').count(), 2)
      assert.equal(await page.locator('path.tree-lineage').count(), 2)
      await button('← Previous person').click()
      await selected.press('ArrowLeft')
      assert.equal(await selectedName(), 'Clara Reed')
      await button('Starting person').click()
      await selected.press('ArrowRight')
      assert.equal(await selectedName(), 'Lane Hill')
      await selected.press('ArrowDown')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.tree-options button').count(), 0)
      assert.ok(await focused(selected))
      await button('Fit all').click()
      await fitted()
      if (engine === chromium) {
        const client = await page.context().newCDPSession(page)
        const rect = await view.boundingBox()
        const touch = (type, gap) => client.send('Input.dispatchTouchEvent', {
          type, touchPoints: !gap ? [] : [-gap, gap].map((dx, id) => ({
            id, x: rect.x + rect.width / 2 + dx, y: rect.y + rect.height / 2,
          })),
        })
        const start = await scale()
        await touch('touchStart', 24)
        await touch('touchMove', 45)
        await touch('touchMove', 72)
        await touch('touchEnd')
        assert.ok(await scale() > start * 1.8)
        assert.equal(await selectedName(), 'Lane Hill')
        await client.detach()
        await button('Fit all').click()
        await fitted()
      }
      const before = await transform()
      await button('Zoom in').click()
      const zoomed = await transform()
      assert.notEqual(zoomed, before)
      const rect = await view.boundingBox()
      await page.mouse.move(rect.x + 18, rect.y + 18)
      await page.mouse.down()
      await page.mouse.move(rect.x + 93, rect.y + 80, { steps: 3 })
      await page.mouse.up()
      assert.notEqual(await transform(), zoomed)
      assert.equal(await selectedName(), 'Lane Hill')
      await button('Expand').click()
      await page.getByRole('dialog').waitFor()
      assert.ok(await focused(selected))
      await selected.press('ArrowDown')
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('dialog').count(), 1)
      assert.equal(await page.locator('.tree-options button').count(), 0)
      await button('Fit all').click()
      await fitted()
      await page.getByRole('searchbox').fill('I0020')
      await page.locator('.tree-results button').click()
      assert.equal(await selectedName(), 'James Day')
      assert.equal(await page.locator('.tree-map-person.tree-lineage').count(), 7)
      await page.keyboard.press('Escape')
      assert.ok(await focused(button('Expand')))
      await button('Family').click()
      assert.equal(await page.locator('.tree-focus strong').innerText(), 'James Day')
      await button('Starting person').click()
      await button('Whole tree').click()
      assert.equal(await selectedName(), 'June Reed')
      await centered()
      await selected.press('0')
      await fitted()
      await selected.press('1')
      await centered()
      await button('Change start').click()
      await button('Cancel').click()
      assert.equal(await selectedName(), 'June Reed')
      await button('Change start').click()
      await page.getByRole('searchbox').fill('I0004')
      await page.locator('.tree-results button').click()
      assert.equal(await selectedName(), 'Clara Reed')
      assert.ok(await button('← Previous person').isDisabled())
      assert.equal(await page.locator('.tree-start strong').textContent(), 'Clara Reed')
      assert.equal(await page.locator('.tree-map-person.tree-lineage').count(), 1)
      assert.equal(await page.locator('.tree-map-person').count(), 20)
      assert.ok(await focused(selected))
      await fitted()
      await page.setViewportSize({ width: 375, height: 812 })
      await button('Expand').tap()
      await fitted()
      await button('Restore').tap()
      await fitted()
      await button('Expand').tap()
      await button('Close tree').click()
      assert.equal(await page.locator('.tree-world, .tree-room').count(), 0)
      assert.ok(await page.evaluate(() => !document.body.innerText.includes('June Reed') && location.hash === '#genealogy'))
      await button('Explore sample tree').click()
      await page.locator('.tree-focus').waitFor()
      assert.equal(await page.locator('.tree-focus strong').textContent(), 'June Reed')
      await button('Whole tree').click()
      await button('Expand').click()
      await page.evaluate(() => window.demoDashboard.show(false))
      assert.equal(await page.locator('dialog[open]').count(), 0)
      await page.evaluate(() => window.demoDashboard.show(true))
      await button('Expand').click()
      await page.evaluate(() => {
        const now = Date.now
        try {
          Date.now = () => now() + 901_000
          document.dispatchEvent(new Event('visibilitychange'))
        } finally { Date.now = now }
      })
      await button('Explore sample tree').waitFor()
      assert.equal(await page.locator('.tree-world, .tree-room, .tree-person').count(), 0)
      assert.doesNotMatch(await page.locator('body').innerText(), /June Reed|Clara Reed|James Day|I0003/)
      await button('Explore sample tree').click()
      await button('Whole tree').click()
      await button('Expand').click()
      await page.evaluate(() => window.demoSession.abort())
      assert.equal(await page.locator('.tree-world, .tree-room, .tree-person, .tree-totals > div').count(), 0)
      assert.doesNotMatch(await page.locator('body').innerText(), /June Reed|Clara Reed|James Day|I0003/)
      assert.deepEqual(errors, [])
    })
}
