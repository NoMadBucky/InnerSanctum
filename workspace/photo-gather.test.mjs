import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'
import { readPhotoInventory } from './public/photo-inventory.js'

// Test the same file a person can open without signing in. Use only bundled
// park images, a public-domain clip and disposable files in a private folder.
async function open(t, engine, executablePath) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-gather-'))
  t.after(() => rmSync(directory, { force: true, recursive: true }))
  const file = execFileSync(process.execPath, [join(import.meta.dirname, 'photo-samples/offline.mjs'), '--gather'], {
    cwd: directory, env: { TMPDIR: directory }, encoding: 'utf8',
  }).trim()
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /@@|SimpleWebAuthnBrowser|\/Users\/|file:\/\/|\/auth\/|project-registry\.md/)
  const browser = await engine.launch({ executablePath })
  t.after(() => browser.close())
  // WebKit's network emulation also blocks file: navigation. Enforce the
  // offline boundary in both engines by denying and reporting HTTP requests.
  const page = await browser.newPage({ reducedMotion: 'reduce', locale: 'en-US' })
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

for (const engine of [chromium, webkit]) {
  const name = engine.name()
  const executablePath = process.env[name.toUpperCase()] || engine.executablePath()
  const opts = { skip: !existsSync(executablePath) && `Set ${name.toUpperCase()} to a local executable`, timeout: 45000 }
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
