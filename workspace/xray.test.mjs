import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chromium } from 'playwright-core'

const executablePath = process.env.CHROMIUM || chromium.executablePath()
const options = { skip: !existsSync(executablePath) && 'Set CHROMIUM to a local Chromium executable' }

// Use the real dialog and file renderer, with a synthetic library entirely
// inside this tab. No workspace server, file scan, clipboard or Chat service.
async function fixture(t) {
  const browser = await chromium.launch({ executablePath })
  t.after(() => browser.close())
  const page = await browser.newPage({ hasTouch: true, locale: 'en-US' })
  page.setDefaultTimeout(5000)
  const source = path => readFileSync(new URL(`./public${path}`, import.meta.url), 'utf8')
  await page.route('**/*', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/xray.css">` })
    if (!['/app.css', '/xray.css', '/files.js', '/xray.js',
      '/photo-files.js', '/photo-metadata.js', '/photo-inventory.js'].includes(pathname)) return route.abort()
    return route.fulfill({ contentType: pathname.endsWith('.js') ? 'text/javascript' : 'text/css', body: source(pathname) })
  })
  await page.goto('https://fixture.invalid/#explore=paper')
  await page.evaluate(async html => {
    const { bindFiles } = await import('/files.js')
    // The library has nested templates, including the optional house study.
    const markup = document.createElement('template')
    markup.innerHTML = html
    const fragment = markup.content.querySelector('#library').content
    for (const media of fragment.querySelectorAll('video, source, img')) media.remove()
    fragment.getElementById('workspace').hidden = true
    const dialog = fragment.getElementById('preview')
    document.body.append(fragment, dialog)
    const detail = dialog.querySelector('#detail')
    const element = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text })
    const icon = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const projects = new Map([['paper', { name: 'The paper project' }]])
    window.reads = []
    async function request(url, fields) {
      window.reads.push([url, fields])
      if (fields.id === 'missing') return new Response(null, { status: 404 })
      if (fields.pdfText) return new Response('Page text <img src=x>', { headers: { 'X-Text-Preview': 'opaque' } })
      const canvas = element('canvas')
      canvas.width = fields.page * 480
      canvas.height = 640
      const png = await new Promise(resolve => canvas.toBlob(resolve))
      return new Response(png, { headers: { 'X-Page-Count': fields.id === 'pdf' ? '2' : '1' } })
    }
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: path => { window.copied = path } } })
    const files = bindFiles({ data: { files: [] }, signal: new AbortController().signal,
      request, projects, element, icon, row: element, discuss: () => { window.shared = true } })
    let current
    window.openFile = (overrides = {}) => {
      current?.abort()
      current = new AbortController()
      const item = { id: 'pdf', name: 'Proof.pdf', alias: 'paper', type: 'image/png', pages: true,
        size: 2049, modified: 1000, checked: 2000, kind: 'document', ...overrides }
      item.path = `GitHub/Paper/${'X'.repeat(100)}/${item.name}`
      dialog.querySelector('h2').textContent = item.name
      if (!dialog.open) dialog.showModal()
      return files.preview(item, detail, current.signal)
    }
    dialog.onclose = () => { current.abort(); detail.replaceChildren() }
  }, source('/index.html'))
  return page
}

test('File X-Ray follows one PDF preview through page changes, zoom, phone inspection and text extraction', options, async t => {
  const page = await fixture(t)
  const button = name => page.getByRole('button', { name, exact: true })
  const info = page.locator('#file-xray')
  const image = page.locator('.local-preview img')
  await page.evaluate(() => openFile())
  await info.getByText('480 × 640 px').waitFor()
  assert.match(await info.innerText(), /PDF document[\s\S]*2 KB · 2,049 bytes[\s\S]*Rendered PDF page/)
  assert.deepEqual(await info.locator('time').evaluateAll(times => times.map(time => Date.parse(time.dateTime))), [1000, 2000])
  assert.equal(await page.locator('.preview-tools a').getAttribute('href'), '#project=paper')
  await button('Next').press('Enter')
  await info.getByText('960 × 640 px').waitFor()
  assert.equal(await button('Previous').evaluate(button => document.activeElement === button), true)
  assert.equal(await info.getByText('2 of 2').count(), 1)
  const url = await image.getAttribute('src')
  const fits = () => page.evaluate(() => ['#preview', '#detail', '.local-preview', '#file-xray', '.xray-tools']
    .every(selector => { const el = document.querySelector(selector); return el.scrollWidth <= el.clientWidth }))
  for (const width of [1920, 1024, 801, 800, 390, 320]) {
    await page.setViewportSize({ width, height: 680 })
    assert.ok(await fits(), `preview at ${width}px`)
  }
  await button('Zoom in').tap()
  await button('File X-Ray').tap()
  assert.ok(await info.isVisible() && await image.isHidden() && await fits())
  await button('Copy Mac path').click()
  assert.equal(await page.evaluate(() => window.copied), await info.locator('code').textContent())
  await button('Preview').press('Enter')
  assert.equal(await image.getAttribute('src'), url)
  assert.ok(await button('Fit preview').isVisible())
  await button('Show page text').click()
  await button('Review in Chat').waitFor()
  assert.equal(await page.locator('.local-preview pre').innerText(), 'Page text <img src=x>')
  assert.equal(await image.count(), 1)
  assert.equal(await page.evaluate(() => window.shared), undefined)
  assert.deepEqual(await page.evaluate(() => window.reads), [[1, false], [2, false], [2, true]].map(([page, pdfText]) =>
    ['/library/preview', { id: 'pdf', page, pdfText, thumbnail: false }]))
  await button('File X-Ray').tap()
  await info.getByRole('link', { name: 'Project map' }).click()
  await info.waitFor({ state: 'detached' })
})

test('File X-Ray separates rendered and original formats and keeps metadata on failure', options, async t => {
  const page = await fixture(t)
  const info = page.locator('#file-xray')
  const image = { id: 'picture', name: 'Photo.HEIC', kind: 'image', pages: false }
  await page.evaluate(item => openFile(item), image)
  await info.getByText('Rendered image (PNG)').waitFor()
  assert.match(await info.innerText(), /HEIC image/)
  await page.evaluate(item => openFile({ ...item, name: 'Photo.png' }), image)
  await info.getByText('Original image').waitFor()
  await page.evaluate(item => openFile({ ...item, id: 'missing' }), image)
  await info.getByText('Preview unavailable.').waitFor()
  assert.doesNotMatch(await info.innerText(), /480 × 640/)
  await page.evaluate(item => openFile({ ...item, tooLarge: true, alias: 'unknown' }), image)
  assert.match(await info.innerText(), /exceeds the preview limit/)
  await page.evaluate(() => openFile({ name: '<img src=x>.weird', type: '', alias: null, kind: 'other' }))
  assert.match(await info.innerText(), /No browser preview[\s\S]*<img src=x>[\s\S]*checksums/)
  assert.equal(await page.locator('#detail :is(a, img)').count(), 0)
  assert.equal(await page.evaluate(() => reads.length), 3)
})
