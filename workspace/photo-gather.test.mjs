import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { canonRangePreview } from './canon-ranges.mjs'
import { readPhotoInventory } from './public/photo-inventory.js'

// Test the same file a person can open without signing in. Use only bundled
// park images, a public-domain clip and disposable files in a private folder.
async function open(t, engine, executablePath, mode = '--gather') {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-gather-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = execFileSync(process.execPath, [join(import.meta.dirname, 'photo-samples/offline.mjs'), mode], {
    cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
  }).trim()
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /@@|SimpleWebAuthnBrowser|\/Users\/|file:\/\/|\/auth\/|project-registry\.md/)
  if (mode === '--canon') assert.doesNotMatch(html, /sample:sunbeams|EOS-5D-IV|data:image\/jpeg|\/library\//)
  const browser = await engine.launch({ executablePath })
  t.after(() => browser.close())
  // WebKit's network emulation also blocks file: navigation. Enforce the
  // offline boundary in both engines by denying and reporting HTTP requests.
  const page = await browser.newPage({ reducedMotion: 'reduce', locale: 'en-US', hasTouch: mode === '--canon' })
  await page.route(/^https?:/, route => route.abort())
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(pathToFileURL(file).href)
  const click = name => page.getByRole('button', { name, exact: true }).click()
  async function save() {
    await click('Save inventory')
    const next = page.waitForEvent('download')
    await click('Download list')
    const download = await next
    assert.match(download.suggestedFilename(), /^Photos-\d{4}-\d\d-\d\d\.jsonl$/)
    return readFileSync(await download.path(), 'utf8')
  }
  async function reopen(text) {
    await page.reload()
    await page.locator('#gather-start').waitFor()
    assert.equal(await page.locator('#gather-grid button').count(), 0)
    await page.setInputFiles('#gather-ledger', { name: 'test.jsonl', mimeType: 'text/plain', buffer: Buffer.from(text) })
    await page.locator('#gather-library').waitFor()
    assert.equal(await page.locator('#gather-grid img').count(), 0)
  }
  return { page, click, directory, save, reopen }
}

// Four distinguishable quadrants in both strips. Keep IFD1, the thumbnail,
// and the larger image far enough apart to detect accidental extra reads.
async function canonExamples(page) {
  const jpeg = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < 4; i++) {
      const tone = 30 + 68 * i
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`
      ctx.fillRect(i % 2 * 48, Math.floor(i / 2) * 32, 48, 32)
    }
    return canvas.toDataURL('image/jpeg').split(',')[1]
  }), 'base64')
  function file(name, orientation, tile = true, preview = true) {
    const buffer = Buffer.alloc(32768)
    buffer.write('49492a001000000043520200', 'hex')
    function directory(at, entries, next) {
      at = buffer.writeUInt16LE(entries.length, at)
      for (const [tag, type, value] of entries) {
        at = buffer.writeUInt16LE(tag, at)
        at = buffer.writeUInt16LE(type, at)
        at = buffer.writeUInt32LE(1, at)
        at = buffer.writeUInt32LE(value, at)
      }
      buffer.writeUInt32LE(next, at)
    }
    directory(16, [[259, 3, 6], [273, 4, 24576], [274, 3, orientation], [279, 4, jpeg.length]], tile ? 8192 : 0)
    directory(8192, [[513, 4, 16384], [514, 4, jpeg.length]], 0)
    if (tile) jpeg.copy(buffer, 16384)
    if (preview) jpeg.copy(buffer, 24576)
    return { name, buffer, mimeType: 'application/octet-stream' }
  }
  return [...Array.from({ length: 8 }, (_, i) => file(`Frame ${i + 1}.CR2`, i + 1)),
    file('No tile.CR2', 1, false), file('No inspection.CR2', 1, true, false),
    file('No JPEG.CR2', 1, false, false), file('Other.CR3', 1), file('Last.CR2', 1)]
}

// Read corners in display order, independently of the transform used.
function corners(img) {
  const canvas = document.createElement('canvas')
  const w = canvas.width = img.naturalWidth, h = canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  return [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]
    .map(([x, y]) => Math.round((ctx.getImageData(x, y, 1, 1).data[0] - 30) / 68)).join('')
}
const expected = ['0123', '1032', '3210', '2301', '0213', '2031', '3120', '1302']

// Simulate a slow file provider. A held read never completes on its own,
// even after abort. The test can deliver the old bytes after navigation.
async function delaySlices(page, offset) {
  await page.evaluate(offset => {
    const slice = File.prototype.slice
    const held = new WeakSet()
    window.pending = new Map()
    window.stopped = 0
    window.hold = true
    File.prototype.slice = function (at, end) {
      const blob = slice.call(this, at, end)
      if (hold && at === offset) held.add(blob)
      return blob
    }
    window.FileReader = class extends FileReader {
      readAsArrayBuffer(blob) {
        if (!held.has(blob)) return super.readAsArrayBuffer(blob)
        pending.set(this, blob)
      }
      abort() {
        if (pending.has(this)) stopped++
        super.abort()
      }
    }
    window.release = async () => {
      for (const [reader, blob] of pending) {
        Object.defineProperty(reader, 'result', { value: await blob.arrayBuffer() })
        reader.dispatchEvent(new ProgressEvent('loadend'))
      }
      pending.clear()
    }
  }, offset)
}

for (const engine of [chromium, webkit]) {
  const name = engine.name()
  const executablePath = process.env[name.toUpperCase()] || engine.executablePath()
  const opts = { skip: !existsSync(executablePath) && `Set ${name.toUpperCase()} to a local executable`, timeout: 45000 }
  test(`Photo review offline (${name}): independent copies, checkpoints, batch changes and phone layout`, opts, async t => {
    const { page, click } = await open(t, engine, executablePath, '--review')
    const grid = page.locator('#review-grid'), total = page.locator('#review-total')
    const detail = page.locator('#review-detail')
    await grid.locator('img').nth(11).waitFor()
    await click('Guide')
    assert.match(await page.locator('#tips').innerText(), /Left and right arrows/)
    await click('Close guide')
    assert.equal(await total.textContent(), '0 of 14 images integrated')
    await click('Add checkpoint')
    assert.equal(await page.locator('#review-stages [aria-pressed=true]').innerText(), 'Needs review · 14')
    await click('All · 14')
    await grid.locator('button').first().focus()
    await page.keyboard.press('ArrowRight')
    await detail.getByText('Mountain bluebird.webp', { exact: true }).waitFor()
    await detail.locator('.pr-open').click()
    await page.locator('#review-body small').getByText(/displayed/).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Mark reviewed' }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Mark integrated')
    await page.keyboard.press('Enter')
    assert.ok(await grid.evaluate(node => node.contains(document.activeElement)))
    await click('Needs review · 13')
    await page.locator('#review-query').fill('bluebird')
    await page.locator('#review-results').getByText(/0 images here · 1 duplicate hidden/).waitFor()
    await page.locator('#review-hide').uncheck()
    assert.equal(await grid.locator('button').count(), 1)
    await click('All · 14')
    await page.locator('#review-query').fill('bluebird')
    await page.locator('#review-results').getByText('2 images here').waitFor()
    assert.deepEqual(await grid.locator('small').allTextContents(), ['WEBP · Integrated', 'WEBP · Needs review'])
    await click('Clear filters')
    await page.locator('#review-places button').filter({ hasText: 'Glacier' }).click()
    await grid.locator('img').nth(4).waitFor()
    await page.locator('#review-all').check()
    await click('Tag selected')
    await page.locator('#review-tag-input').fill('Trip, Summer')
    await click('Add tags')
    assert.equal(await grid.getByText(/Trip · Summer/).count(), 5)
    await page.locator('#review-all').check()
    await click('Tag selected')
    await page.locator('#review-tag-input').fill('summer')
    await click('Remove tags')
    assert.equal(await grid.getByText(/Summer/).count(), 0)
    await page.locator('#review-all').check()
    await click('Review selected')
    await click('Cancel')
    assert.equal(await grid.getByText(/Needs review/).count(), 5)
    await click('Review selected')
    await click('Confirm selection')
    await page.locator('#review-all').check()
    await click('Integrate selected')
    await click('Confirm selection')
    assert.match(await page.locator('#review-coverage').innerText(), /1 of 3 locations integrated/)
    assert.equal(await total.textContent(), '6 of 14 images integrated')
    await click('Integrated · 6')
    assert.equal(await grid.locator('button').count(), 5)
    await click('Clear filters')
    await page.locator('#review-next').click()
    assert.equal(await grid.locator('button').count(), 2)
    await page.locator('#review-plans summary').click()
    await page.locator('#review-name').fill('Camera card')
    await click('Add location')
    await click('Save progress')
    const pending = page.waitForEvent('download')
    await click('Download progress')
    const file = await pending
    assert.match(file.suggestedFilename(), /^Photo-practice-\d{4}-\d\d-\d\d\.json$/)
    const buffer = readFileSync(await file.path())
    assert.doesNotMatch(buffer.toString(), /bluebird|\.webp|blob:|file:|:thumb|camera":/i)
    assert.deepEqual(JSON.parse(buffer).history.map(h => h.stages), [[14, 0, 0], [8, 0, 6]])
    await page.reload()
    await grid.locator('img').first().waitFor()
    assert.equal(await total.textContent(), '0 of 14 images integrated')
    const load = buffer => page.setInputFiles('#review-file', { name: 'test.json', mimeType: 'application/json', buffer })
    await load(buffer)
    await click('Use this progress')
    assert.equal(await total.textContent(), '6 of 14 images integrated')
    assert.equal(await page.locator('#review-history [role=listitem]').count(), 2)
    await load(Buffer.from('{"version":1}'))
    await page.locator('#review-notice').getByText(/unchanged/).waitFor()
    assert.equal(await total.textContent(), '6 of 14 images integrated')
    const withEarlier = JSON.parse(buffer)
    const earlierPick = 'a'.repeat(64), reviewedOnly = 'b'.repeat(64)
    withEarlier.places.push({
      key: `example:${'c'.repeat(64)}`, label: 'Earlier practice listing',
      checked: Date.now(), complete: false, records: [[earlierPick, 2], [reviewedOnly, 1]],
    })
    await load(Buffer.from(JSON.stringify(withEarlier)))
    await click('Use this progress')
    assert.equal(await page.locator('#review-album-count').textContent(), '7 album picks')
    await page.locator('#review-query').fill('does not match')
    await click('Show album picks')
    assert.equal(await grid.locator('button').count(), 6)
    await click('Export album picks')
    const albumDownload = page.waitForEvent('download')
    await click('Download album list')
    const albumFile = await albumDownload
    assert.match(albumFile.suggestedFilename(), /^Photo-album-practice-\d{4}-\d\d-\d\d\.json$/)
    const album = JSON.parse(readFileSync(await albumFile.path()))
    assert.equal(album.practice, true)
    assert.equal(album.picks.filter(pick => pick.reviewTags?.includes('Trip')).length, 5)
    const included = withEarlier.places.flatMap(p => p.records.filter(([, status]) => status === 2).map(([id]) => id))
    assert.deepEqual(album.picks.map(pick => pick.reviewId).sort(), included.sort())
    assert.deepEqual(album.picks.find(pick => pick.reviewId === earlierPick), {
      reviewId: earlierPick, sourceKey: `example:${'c'.repeat(64)}`,
      location: 'Earlier practice listing', availability: 'needs-listing',
    })
    assert.ok(album.picks.some(pick => pick.name === 'Mountain bluebird.webp' && pick.availability === 'listed'))
    assert.doesNotMatch(JSON.stringify(album), /"(?:id|thumb|file|open)"|blob:/)
    for (const width of [1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 700 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}`)
      assert.ok(await page.evaluate(() => {
        const box = id => document.getElementById(id).getBoundingClientRect()
        const orb = box('palantir')
        return box('go-home').right <= orb.left && orb.right <= box('help').left
      }), `header at ${width}`)
    }
    await click('View images')
    assert.ok(await page.locator('#review-results').evaluate(node => node === document.activeElement && node.getBoundingClientRect().top < 200))
    await grid.locator('button').first().click()
    assert.ok(await detail.evaluate(node => node === document.activeElement))
    await click('Back to images')
    assert.ok(await grid.evaluate(node => node.contains(document.activeElement)))
  })
  test(`Canon offline (${name}): visible tiles, eight orientations, inspection, comparison and unavailable items`, opts, async t => {
    const { page, click } = await open(t, engine, executablePath, '--canon')
    const files = await canonExamples(page)
    await page.evaluate(() => {
      const slice = File.prototype.slice
      window.ranges = []
      File.prototype.slice = function (offset, end) {
        ranges.push([this.name, offset, end - offset])
        return slice.call(this, offset, end)
      }
      const make = URL.createObjectURL, drop = URL.revokeObjectURL
      window.live = new Set()
      URL.createObjectURL = blob => {
        const url = make(blob)
        live.add(url)
        return url
      }
      URL.revokeObjectURL = url => { live.delete(url); drop(url) }
    })
    const tiles = page.locator('#gather-grid button'), frame = page.locator('#sample-frame')
    const strip = page.locator('#sample-strip button')
    const urls = () => page.evaluate(() => live.size)
    const requests = () => page.evaluate(() => ranges.filter(([, at]) => at === 24576).map(([name]) => name))
    await page.setViewportSize({ width: 390, height: 690 })
    await page.setInputFiles('#canon-files', files)
    await tiles.first().locator('img').waitFor()
    assert.equal(await tiles.count(), 12)
    assert.ok(await page.evaluate(() => ranges.every(([name, at]) => !['Last.CR2', 'Frame 8.CR2'].includes(name) && at !== 24576)))
    await page.setViewportSize({ width: 1440, height: 1100 })
    await page.waitForFunction(() => [...document.querySelectorAll('#gather-grid img')].filter(img => img.naturalWidth).length === 9)
    assert.ok(await page.evaluate(() => ranges.every(([name, offset, n]) =>
      !['Last.CR2', 'Other.CR3'].includes(name) && [0, 8192, 16384].includes(offset) && n <= 4096)))
    assert.equal(await urls(), 9)
    for (let i = 0; i < 8; i++) assert.equal(await tiles.nth(i).locator('img').evaluate(corners), expected[i])
    await tiles.first().press('Enter')
    await frame.locator('img').waitFor()
    await page.locator('#sample-info').getByText('Embedded camera JPEG').waitFor()
    assert.equal(await page.locator('#sample-info').evaluate(info => info.tabIndex), 0)
    assert.deepEqual(await requests(), ['Frame 1.CR2'])
    await click('Compare')
    await frame.locator('figure:nth-child(2) img').waitFor()
    assert.deepEqual(await requests(), ['Frame 1.CR2', 'Frame 2.CR2'])
    assert.equal(await urls(), 11)
    await click('Zoom')
    assert.equal(await frame.getAttribute('data-mode'), 'zoom')
    assert.match(await page.locator('#sample-compare').getAttribute('title'), /^Pin this photo/)
    assert.equal(await urls(), 10)
    for (let i = 0; i < 8; i++) {
      await strip.nth(i).tap()
      assert.equal(await frame.locator('img').evaluate(corners), expected[i])
    }
    await strip.nth(8).tap()
    await frame.locator('img[alt="No tile.CR2"]').waitFor()
    for (const i of [9, 10, 11]) {
      await strip.nth(i).tap()
      await frame.getByText('Preview unavailable').waitFor()
      assert.equal(await frame.locator('img').count(), 0)
      assert.equal(await urls(), 9)
    }
    await click('Close viewer')
    assert.ok(await tiles.last().evaluate(node => document.activeElement === node))
    await tiles.nth(8).getByText('Thumbnail unavailable').waitFor()
    await tiles.nth(9).getByText(/Preview unavailable/).waitFor()
    await click('Next')
    await tiles.getByText('Last.CR2').waitFor()
    await tiles.locator('img').waitFor()
    assert.equal(await urls(), 1)
    await page.getByRole('searchbox').fill('frame 4')
    assert.equal(await tiles.count(), 1)
    await tiles.getByText('Frame 4.CR2').waitFor()
    assert.doesNotMatch(page.url(), /frame|CR2/i)
    await click('Clear')
    assert.equal(await urls(), 0)
    assert.equal(await tiles.count(), 0)
    assert.equal(await page.getByRole('searchbox', { includeHidden: true }).inputValue(), '')
  })

  test(`Canon offline (${name}): a stalled inspection cannot block or restore a discarded selection`, opts, async t => {
    const { page } = await open(t, engine, executablePath, '--canon')
    const files = await canonExamples(page)
    await delaySlices(page, 24576)
    const tiles = page.locator('#gather-grid button')
    await page.setInputFiles('#canon-files', files[0])
    await tiles.click()
    await page.waitForFunction(() => pending.size === 1)
    await page.evaluate(() => { hold = false })
    await page.setInputFiles('#canon-files', files[1])
    await tiles.locator('img').waitFor()
    await tiles.click()
    const image = page.locator('#sample-frame img')
    await image.waitFor()
    assert.equal(await page.evaluate(() => stopped), 1)
    await page.evaluate(() => release())
    assert.equal(await image.getAttribute('alt'), 'Frame 2.CR2')
    await page.keyboard.press('Escape')
    assert.match(await tiles.innerText(), /Frame 2\.CR2/)
    await page.reload()
    assert.equal(await tiles.count(), 0)
    assert.equal(await page.locator('#canon-files').evaluate(input => input.files.length), 0)
  })

  test(`Canon offline (${name}): hidden grids and covered filmstrips cancel and resume thumbnail reads`, opts, async t => {
    const { page, click } = await open(t, engine, executablePath, '--canon')
    await page.setViewportSize({ width: 390, height: 740 })
    const files = await canonExamples(page)
    await delaySlices(page, 8192)
    const visible = show => page.evaluate(show => {
      Object.defineProperty(document, 'hidden', { value: !show, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, show)
    await page.setInputFiles('#canon-files', files.slice(0, 8))
    await page.waitForFunction(() => pending.size === 2)
    await visible(false)
    await page.waitForFunction(() => stopped === 2)
    await page.evaluate(() => release())
    await visible(true)
    await page.waitForFunction(() => pending.size === 2)
    await page.locator('#gather-grid button').first().tap()
    await page.locator('#sample-frame img').waitFor()
    await page.waitForFunction(() => pending.size === 4 && stopped === 4)
    await click('Photo info')
    await page.waitForFunction(() => stopped === 6)
    await page.evaluate(() => { hold = false; return release() })
    assert.equal(await page.locator('#sample-strip img').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('#sample-strip img').first().waitFor()
    await page.keyboard.press('ArrowRight')
    await page.locator('#sample-frame img[alt="Frame 2.CR2"]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#gather-grid button:focus').getByText('Frame 2.CR2').waitFor()
  })

  if (engine === chromium && process.platform === 'darwin') {
    test('Canon Studio: all eight orientations preserve the expected corners for tiles and inspection', opts, async t => {
      const { page } = await open(t, engine, executablePath, '--canon')
      const files = await canonExamples(page)
      for (const [i, { buffer }] of files.slice(0, 8).entries()) {
        const handle = { size: buffer.length, current: () => true, read: (at, n) => buffer.subarray(at, at + n) }
        for (const kind of ['tile', 'preview']) {
          const { content } = await canonRangePreview(handle, kind)
          const image = await page.evaluateHandle(async data => {
            const img = new Image()
            img.src = 'data:image/jpeg;base64,' + data
            await img.decode()
            return img
          }, content.toString('base64'))
          assert.equal(await image.evaluate(corners), expected[i])
          await image.dispose()
        }
      }
    })
  }

  test(`Gather offline (${name}): CR2 camera JPEG rotates, compares and reconnects as a preview`, opts, async t => {
    const { page, click, save, reopen } = await open(t, engine, executablePath)
    // A real JPEG in a fictional CR2 envelope. The source has different
    // dimensions, an orientation and extra bytes outside the JPEG strip.
    const jpeg = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 2200
      canvas.height = 1100
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'red'
      ctx.fillRect(0, 0, 1100, 1100)
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }), 'base64')
    const header = Buffer.alloc(128)
    header.write('49492a001000000043520200', 'hex')
    const tags = [[256, 4, 5040], [257, 4, 3360], [259, 3, 6], [273, 4, header.length], [274, 3, 6], [279, 4, jpeg.length]]
    header.writeUInt16LE(tags.length, 16)
    for (const [i, [tag, type, value]] of tags.entries()) {
      const at = 18 + 12 * i
      header.writeUInt16LE(tag, at)
      header.writeUInt16LE(type, at + 2)
      header.writeUInt32LE(1, at + 4)
      header.writeUInt32LE(value, at + 8)
    }
    const file = (name, buffer) => ({ name, buffer, mimeType: 'application/octet-stream' })
    const bytes = Buffer.concat([header, jpeg, Buffer.from('extra bytes')])
    const files = [file('A.cr2', bytes), file('B.CR2', bytes), file('C.CR2', header)]
    await page.setInputFiles('#gather-files', files)
    await click('Add to view')
    const grid = page.locator('#gather-grid')
    const first = grid.locator('button').first()
    const dimensions = img => img.evaluate(async el => {
      await el.decode()
      return [el.naturalWidth, el.naturalHeight]
    })
    // WebKit can cancel decode() as a lazy thumbnail starts loading.
    // Wait for the grid's own load before checking the decoded dimensions.
    await page.waitForFunction(() => {
      const img = document.querySelector('#gather-grid button img')
      return img?.complete && img.naturalWidth > 0
    })
    assert.deepEqual(await dimensions(first.locator('img')), [270, 540])
    assert.equal(await grid.locator('img').count(), 2)
    assert.match(await first.innerText(), /CR2 · Preview/)
    await first.click()
    const frame = page.locator('#sample-frame')
    assert.deepEqual(await dimensions(frame.locator('img')), [1024, 2048])
    assert.match(await page.locator('#sample-info').innerText(), /Embedded camera JPEG[\s\S]*5040 × 3360/)
    await page.keyboard.press('c')
    await frame.locator('figure:nth-child(2) img').waitFor()
    assert.ok((await frame.locator('figcaption').allTextContents()).every(label => label.startsWith('Camera JPEG')))
    await click('Close viewer')
    await click('Check for matches')
    await click('Check files')
    await page.locator('#gather-message').getByText(/Checked 3 of 3/).waitFor()
    const list = await save()
    assert.doesNotMatch(list, /cameraJpeg|blob:|data:image/)
    const record = readPhotoInventory(list)[0].items[0]
    assert.deepEqual(record.meta, { width: 5040, height: 3360, orientation: 6 })
    assert.equal(record.sha256, createHash('sha256').update(bytes).digest('hex'))
    await reopen(list)
    await click('Reconnect files')
    await page.setInputFiles('#gather-body input', files)
    await click('Check and reconnect')
    await page.locator('#gather-message').getByText(/Reconnected 3 of 3/).waitFor()
    await first.click()
    assert.deepEqual(await dimensions(frame.locator('img')), [1024, 2048])
    assert.match(await page.locator('#sample-position').innerText(), /CR2 · Camera JPEG/)
  })

  test(`Gather offline (${name}): full-screen comparison, video, filters, favorites and reopening`, opts, async t => {
    const { page, click, save, reopen } = await open(t, engine, executablePath)
    const tiles = page.locator('#gather-grid button')
    const filter = page.locator('#gather-view')
    await page.locator('#gather-mosaic img').first().waitFor()
    assert.ok(await page.locator('#gather-spaces').isHidden())
    async function widths() {
      for (const width of [320, 375, 390, 520, 560, 640, 760, 761, 820, 1024, 1049, 1050, 1200, 1440, 1920]) {
        await page.setViewportSize({ width, height: 820 })
        assert.deepEqual(await page.evaluate(() => {
          const elements = document.querySelectorAll('#gather-start, #gather-library, #gather-tools, #gather-grid, #sample-viewer')
          return [...elements].filter(el => el.clientWidth && (el.scrollWidth > el.clientWidth + 1
            || el.getBoundingClientRect().right > innerWidth + 1)).map(el => el.id)
        }), [], `overflow at ${width}`)
      }
    }
    await widths()
    await page.locator('#gather-examples').click()
    await tiles.first().waitFor()
    assert.equal(await tiles.count(), 15)
    assert.deepEqual(await page.locator('#gather-grid h2').allTextContents(), ['Grand Teton', 'Glacier', 'Travel picks'])
    await click('Immich formats')
    assert.match(await page.locator('#gather-dialog').innerText(), /Immich 4\.0\.1[\s\S]*15 of 15[\s\S]*WEBP × 14[\s\S]*(MP4|WEBM) × 1/)
    await click('Done')
    await widths()
    await tiles.nth(1).click()
    const frame = page.locator('#sample-frame')
    await frame.locator('img').waitFor()
    await page.keyboard.press('f')
    await page.keyboard.press('c')
    await frame.locator('figure:nth-child(2) img').waitFor()
    await page.locator('#sample-strip button').nth(5).click()
    await frame.locator('figure:nth-child(2) img').waitFor()
    assert.deepEqual(await frame.locator('img').evaluateAll(imgs => imgs.map(i => i.alt)),
      ['Mountain bluebird.webp', 'Swiftcurrent Lake at sunrise.webp'])
    await widths()
    await page.setViewportSize({ width: 320, height: 640 })
    await click('Zoom')
    assert.equal(await frame.getAttribute('data-mode'), 'zoom')
    assert.equal(await frame.locator('img').count(), 1)
    await click('Photo info')
    assert.ok(await page.locator('#sample-info').isVisible())
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#sample-info').isHidden())
    await click('Close viewer')
    await click('Compact grid')
    await filter.selectOption('favorite')
    assert.equal(await tiles.count(), 1)
    assert.match(await tiles.first().getAttribute('aria-label'), /Mountain bluebird/)
    await filter.selectOption('video')
    await click('Immich formats')
    assert.match(await page.locator('#gather-body').innerText(), /1 of 1 item in this view/)
    assert.equal(await page.locator('#gather-dialog').evaluate(d => d.scrollWidth <= d.clientWidth), true)
    await click('Done')
    await tiles.click()
    const video = await page.waitForSelector('#sample-frame video')
    await video.evaluate(v => v.play())
    await page.waitForFunction(() => document.querySelector('#sample-frame video').currentTime > 0)
    await click('Close viewer')
    assert.ok(await video.evaluate(v => v.paused && !v.hasAttribute('src')))
    await click('Check for matches')
    await click('Check files')
    await page.locator('#gather-message').getByText(/Checked 15 of 15. 2 records/).waitFor()
    await filter.selectOption('identical')
    assert.equal(await tiles.count(), 2)
    await tiles.first().click()
    await click('Photo info')
    await page.locator('.gather-related').click()
    assert.equal(await page.locator('#sample-caption').innerText(), 'Bird study.webp')
    await click('Close viewer')
    const text = await save()
    const items = readPhotoInventory(text).flatMap(s => s.items)
    assert.equal(items.length, 15)
    assert.ok(items.every(i => i.sha256 && i.modified === null && !i.meta.date && !i.meta.camera))
    assert.deepEqual(items.filter(i => i.favorite).map(i => i.name), ['Mountain bluebird.webp'])
    await reopen(text)
    await click('Reconnect files')
    await click('Reconnect examples')
    await page.locator('#gather-message').getByText(/Reconnected 15 of 15/).waitFor()
    assert.equal(await page.locator('#gather-grid img').count(), 15)
    await filter.selectOption('favorite')
    await tiles.click()
    await frame.locator('img[alt="Mountain bluebird.webp"]').waitFor()
    await click('Close viewer')
    assert.deepEqual(readPhotoInventory(await save()), readPhotoInventory(text))
  })

  test(`Gather offline (${name}): dated companion, folder selection, omissions and changed bytes`, opts, async t => {
    const { page, click, directory, save, reopen } = await open(t, engine, executablePath)
    const album = join(directory, 'Trial')
    mkdirSync(join(album, 'One'), { recursive: true })
    mkdirSync(join(album, 'Two'))
    mkdirSync(join(album, 'Private.photoslibrary'))
    const photo = readFileSync(new URL('photo-samples/bluebird-thumb.webp', import.meta.url))
    writeFileSync(join(album, 'One', 'bird.webp'), photo)
    writeFileSync(join(album, 'Two', 'bird.webp'), photo)
    writeFileSync(join(album, 'Private.photoslibrary', 'skipped.webp'), photo)
    const exif = Buffer.from('49492a0008000000010003900200140000001a00000000000000', 'hex')
    writeFileSync(join(album, 'One', 'Bird.dng'), Buffer.concat([exif, Buffer.from('2024:02:29 23:19:58\0')]))
    writeFileSync(join(album, 'One', 'BIRD.dng.xmp'), '<xmp>sample</xmp>')
    writeFileSync(join(album, 'Two', 'unknown.txt'), 'test')
    writeFileSync(join(album, 'Two', 'bad.jpg'), 'invalid')
    await page.setInputFiles('#gather-directory', album)
    await page.locator('#gather-body').getByText(/6 files.*1 skipped/).waitFor()
    assert.equal(await page.getByLabel('Source name').inputValue(), 'Trial')
    await click('Add to view')
    const tiles = page.locator('#gather-grid button')
    await tiles.first().waitFor()
    assert.equal(await tiles.count(), 6)
    assert.deepEqual(await page.locator('#gather-grid h2').allTextContents(), ['February 2024', 'Undated'])
    await click('Immich formats')
    const report = await page.locator('#gather-body').innerText()
    assert.match(report, /4 of 6 items[\s\S]*DNG × 1[\s\S]*XMP × 1[\s\S]*TXT × 1/)
    assert.doesNotMatch(report, /bird\.|trial|unknown\.txt/i)
    await click('Done')
    await page.locator('#gather-view').selectOption('related')
    assert.equal(await tiles.count(), 3)
    await page.locator('#gather-format').selectOption('DNG')
    await tiles.click()
    assert.match(await page.locator('#sample-info').innerText(), /2024-02-29 23:19:58/)
    assert.match(await page.locator('#sample-frame').innerText(), /RAW/)
    await click('Close viewer')
    await click('Reset filters')
    await page.locator('#gather-view').selectOption('review')
    assert.equal(await tiles.count(), 4)
    await click('Check for matches')
    await click('Check files')
    await page.locator('#gather-message').getByText(/Checked 5 of 5/).waitFor()
    const text = await save()
    assert.doesNotMatch(text, /skipped|photoslibrary|blob:|data:|<xmp>|\/Users\//)
    assert.match(text, /Trial\/One\/bird.webp/)
    assert.deepEqual(readFileSync(join(album, 'Two', 'bird.webp')), photo)
    await reopen(text)
    const changed = Buffer.from(photo)
    changed[changed.length - 1] ^= 1
    writeFileSync(join(album, 'Two', 'bird.webp'), changed)
    await click('Reconnect files')
    await page.setInputFiles('#gather-body input', album)
    await click('Check and reconnect')
    await page.locator('#gather-message').getByText(/Reconnected 4 of 5 candidates. 2 saved/).waitFor()
    await page.locator('#gather-query').fill('two bird')
    assert.equal(await tiles.count(), 1)
    assert.equal(await tiles.locator('img').count(), 0)
    await page.locator('#gather-query').fill('one bird.webp')
    await tiles.locator('img').waitFor()
    assert.deepEqual(readPhotoInventory(await save()), readPhotoInventory(text))
  })
}
