import assert from 'node:assert/strict'
import { hash } from 'node:crypto'
import { getEventListeners } from 'node:events'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { createLibrary } from './library.mjs'
import { macImages, thumbnailCache } from './mac-images.mjs'
import { artworkExtensions, stillExtensions } from './public/photo-files.js'
import { projectUsage, reviewProjects } from './public/review-projects.js'
import { gatherImages, nasImages } from './public/review-sources.js'

const request = { grant: 'sample-grant', view: 'images' }
const design = 'GitHub/MatterKeep/Guide/design-site'
const MB = 1024 * 1024
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')

function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-mac-images-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  for (const name of ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Music', 'GitHub']) mkdirSync(join(home, name))
  function write(path, bytes = 'Sample') {
    const file = join(home, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    return file
  }
  const library = createLibrary(home)
  const scan = () => library.list({ view: 'coverage', refresh: true })
  const images = (options, aliases = new Set(['design'])) => library.images({ ...request, ...options }, aliases)
  return { home, write, library, scan, images }
}

test('validates before revealing index state and cannot start a walk', async t => {
  const { library, write, images } = fixture(t)
  write('Pictures/Frame.png')
  for (const input of [null, [], {}, { view: 'images' }, { grant: 'ok' }, Object.create(request)]) {
    assert.equal(library.images(input, new Set()), null)
  }
  for (const aliases of [null, ['design'], { has: () => true }]) assert.equal(library.images(request, aliases), null)
  for (const change of [
    { view: 'files' }, { grant: '' }, { grant: 1 }, { grant: 'x'.repeat(129) }, { grant: '\ud800' },
    { offset: 1 }, { offset: 1, checked: undefined }, { offset: undefined }, { checked: undefined },
    { id: 'fake' }, { reviewKey: '0'.repeat(64) }, { alias: 'design' }, { query: '' }, { limit: 1 },
    { path: '../outside.jpg' }, { refresh: true }, { thumbnail: false }, { ownerSignal: {} },
    JSON.parse('{"__proto__":{"refresh":true}}'), { constructor: 'images' },
  ]) assert.equal(images(change), null)
  for (const value of [-1, 0.5, '1', true, null, [], {}, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(images({ offset: value, checked: 1 }), null)
    assert.equal(images({ checked: value }), null)
  }
  assert.equal(await library.list(request), null)
  assert.deepEqual(images(), { checked: 0 })
  assert.deepEqual(images({ offset: 0, checked: 0 }), { checked: 0 })
  assert.deepEqual(images({ offset: 1, checked: 123 }), { checked: 0, stale: true })
  assert.equal(library.checked(), undefined)
})

test('combines photo and Mac formats while keeping thumbnail eligibility, visibility and counts separate', async t => {
  const { home, write, library, scan, images } = fixture(t)
  const previewable = ['Frame.JpG', 'Scan.heic', 'Logo.ico', 'Layout.psd', 'Icon.icns', 'Roll.CR2', 'New.NEF', 'A.arw', 'Vector.SVG']
  const listed = ['A.CR3', 'B.rAf', 'C.RW2', 'D.raw', 'E.jxl', 'F.jpe', 'G.hif', 'H.apng',
    'Layer.PSB', 'Camera.3fr', 'Web.svgz', 'Frame.exr', 'HDR.JP2', 'Still.KRA', 'Texture.dds',
    'Negative.GPR', 'Print.afphoto', 'Color.procreate', 'Scene.pxm', 'Map.ai', 'Proof.EPS', 'Vector.afdesign',
    'Mark.cdr', 'Design.sketch', 'Art.fig', 'Screen.xd', 'Drawing.clip', 'Shapes.odg']
  const excluded = ['Frame.jpg.XMP', 'B.raf.json', 'Roll.THM', 'D.aae', 'Film.MOV', 'Clip.MTS', 'Clip.mp4',
    'Page.indd', 'Shape.stl', 'Scene.blend', 'Model.obj',
    'Sheet.pdf', 'Logo.jpg.txt', 'Note', '.hidden.jpg', 'OKF/Skip.jpg', 'My Library.photoslibrary/Skip.png']
  for (const name of [...previewable, ...listed, ...excluded]) write(`Pictures/${name}`)
  write('Pictures/Empty.png', '')
  truncateSync(write('Pictures/Large.tiff'), 128 * MB + 1)
  truncateSync(write('Pictures/Large.svg'), 4 * MB + 1)
  write(`${design}/Frame.JpG`)
  write('GitHub/MatterKeep/Personal/Hidden.jpg')
  write('GitHub/Other/Free.webp')
  write('GitHub/BlonienCove-passkeys/assets/unreviewed.jpg')
  rmSync(join(home, 'Music'), { recursive: true })
  const coverage = await scan()
  const expected = new Set([...previewable, ...listed, 'Empty.png', 'Large.tiff', 'Large.svg'].map(name => `Pictures/${name}`))
  expected.add(`${design}/Frame.JpG`).add('GitHub/Other/Free.webp')
  const aliases = new Set(['design'])
  const page = images({}, aliases)
  assert.deepEqual(new Set(page.items.map(item => item.path)), expected)
  assert.equal(page.total, expected.size)
  assert.equal(page.next, null)
  assert.equal(page.checked, coverage.checked)
  assert.deepEqual(page.roots, coverage.roots.map(root => ({ ...root,
    count: [...expected].filter(path => path.startsWith(`${root.name}/`)).length })))
  assert.deepEqual(page.roots.find(root => root.name === 'Music'), { name: 'Music', available: false, errors: 1, count: 0 })
  assert.doesNotMatch(JSON.stringify(page), /Hidden|barry|unreviewed|sample-grant|stamp|format|tooLarge/)
  for (const row of page.items) {
    const { item } = library.resolve(row.id)
    assert.deepEqual(row, {
      id: item.id, reviewKey: row.reviewKey, name: item.name, path: item.path, ...(item.alias ? { alias: item.alias } : {}),
      size: item.size, modified: item.modified, preview: previewable.includes(item.name) || item.name === 'Free.webp',
    })
    if (!row.preview) assert.equal(await library.preview({ id: row.id, thumbnail: true, review: true }), null)
  }
  aliases.delete('design')
  aliases.add('barry')
  assert.deepEqual(images({}, aliases).items.filter(item => item.alias).map(item => item.name), ['Hidden.jpg'])
  const limited = images({}, new Set())
  assert.equal(limited.total, page.total - 1)
  assert.equal(limited.roots.find(root => root.name === 'GitHub').count, 1)
  limited.roots[0].count = 999
  limited.items[0].name = 'Edited'
  assert.deepEqual(images({}, new Set()).items, page.items.filter(item => !item.alias))
  assert.equal(images({}, new Set()).roots[0].count, 0)
  assert.deepEqual(await library.list({ view: 'coverage' }), coverage)
})

test('a readable GitHub root can lack visible project folders, including one part of a shared checkout', async t => {
  const { write, scan, images } = fixture(t)
  write(`${design}/Artwork.png`)
  write('GitHub/MatterKeep-Litigation/Demo/Proof.psd')
  const aliases = new Set(['design', 'litigation', 'landing', 'unconfigured'])
  const github = () => images({}, aliases).roots.find(root => root.name === 'GitHub')
  await scan()
  assert.deepEqual(github(), { name: 'GitHub', available: true, errors: 0, count: 2, missingProjectFolders: ['litigation', 'landing'] })
  github().missingProjectFolders.push('private')
  assert.deepEqual(github().missingProjectFolders, ['litigation', 'landing'])
  aliases.delete('landing')
  assert.deepEqual(github().missingProjectFolders, ['litigation'])
  write('GitHub/MatterKeep-Litigation/website/Guide.md')
  await scan()
  assert.equal(github().missingProjectFolders, undefined)
})

test('every recognized image extension reaches project assets, Gather and NAS review without a preview read', async t => {
  const { library, write, images } = fixture(t)
  const names = [...stillExtensions].map((ext, i) => `Shoreline-study-${i}.${ext.toUpperCase()}`)
  for (const name of names) write(`${design}/${name}`, 'Study')
  const assets = kind => library.list({ view: 'assets', alias: 'design', kind })
  assert.equal((await assets('design')).count, artworkExtensions.size)
  assert.equal((await assets('image')).count, names.length - artworkExtensions.size)
  const mac = { key: 'mac:GitHub', items: images().items }
  const rows = [...names, 'Proof.jpg.txt', 'Trip.mov', 'Page.indd', 'Scene.blend', 'Note.xmp'].map((name, i) => ({
    id: `example-${i}`, name, path: `Prints/${name}`, modified: 1, size: 5, bytes: 5,
    reviewKey: i.toString(16).padStart(64, '0'),
  }))
  const [gather] = await gatherImages([{ id: 'gather', kind: 'folder', label: 'Prints', added: '2026-01-01T00:00:00Z', items: rows }])
  const nas = nasImages({ reviewKey: 'f'.repeat(64), folder: 'Prints', rows })
  const sources = [mac, gather, nas]
  for (const source of sources) assert.deepEqual(new Set(source.items.map(item => item.name)), new Set(names))
  const decision = () => undefined
  const evidence = reviewProjects(sources, new Map([['design', { name: 'Design' }]]), decision)
  const usage = projectUsage(sources, evidence, decision)
  assert.equal(usage.total, names.length * 3)
  assert.deepEqual(usage.rows.get('design'), { links: names.length, suggestions: names.length * 2, archive: 0, delete: 0 })
  for (const source of [gather, nas]) {
    assert.ok(source.items.every(item => !item.preview && evidence.get(item).suggestions[0].reason === 'Same filename and size'))
  }
})

test('image pages project only current authorized links, including for listed-only project assets', async t => {
  const { library, write, scan } = fixture(t)
  write(`${design}/Layers.xcf`)
  write(`${design}/Artwork.ai`)
  await scan()
  const { items: [record] } = await library.list({ view: 'assets', kind: 'image', alias: 'design' })
  assert.equal(record.name, 'Layers.xcf')
  assert.equal(record.type, '')
  const { items: [art] } = await library.list({ view: 'assets', kind: 'design', alias: 'design' })
  assert.equal(art.name, 'Artwork.ai')
  assert.equal(art.type, '')
  const permission = new Set(['design', 'gallery'])
  const links = { revision: 6, files: [
    { id: record.id, projects: ['gallery', 'barry'], related: ['barry'], cover: 'barry', note: 'private annotation' },
    { id: art.id, projects: [], related: ['gallery', 'barry'] },
    { projects: ['design'] }, { id: 'obsolete', projects: ['design'] },
  ] }
  const page = library.images(request, permission, links)
  assert.equal(page.revision, 6)
  assert.deepEqual(page.items.find(i => i.id === record.id).links, ['gallery'])
  assert.deepEqual(page.items.find(i => i.id === art.id).relatedProjects, ['gallery'])
  assert.ok(page.items.every(item => !item.cover))
  assert.equal(page.items.length, 2)
  assert.ok(page.items.every(item => item.alias === 'design' && !item.preview))
  assert.doesNotMatch(JSON.stringify(page), /private annotation|obsolete|barry/)
  assert.equal(library.images(request, permission, null).revision, null)
  assert.ok(library.images(request, permission, null).items.every(item => !item.links))
  assert.ok(library.images(request, new Set(['design']), links).items.every(item => !item.links))
  assert.equal(library.images(request, new Set(['gallery']), links).total, 0)
})

test('review keys persist only for an unchanged occurrence and cannot resolve or authorize a preview', async t => {
  const { write, library, scan, images } = fixture(t)
  const path = 'Pictures/Copied.png'
  const source = write(path, png)
  write('Desktop/Copied.png', png)
  const { checked } = await scan()
  const page = images({ offset: 0 })
  const original = page.items.find(item => item.path === path)
  const { dev, ino, size, ctimeNs } = statSync(source, { bigint: true })
  const stamp = [dev, ino, size, ctimeNs].join(':')
  assert.match(original.reviewKey, /^[0-9a-f]{64}$/)
  assert.equal(original.reviewKey, hash('sha256', `photo-review:mac:v1\0${path}\0${stamp}`))
  assert.equal(new Set(page.items.map(row => row.reviewKey)).size, 2)
  assert.ok(!JSON.stringify(page).includes(stamp))
  assert.notEqual(original.reviewKey, library.resolve(original.id).key)
  assert.equal(library.lookup(original.reviewKey), undefined)
  assert.equal(library.resolve(original.reviewKey), undefined)
  assert.equal(await library.preview({ id: original.reviewKey }), null)
  assert.deepEqual(images({ offset: Number.MAX_SAFE_INTEGER, checked }), { ...page, items: [] })
  const fresh = await scan()
  assert.deepEqual(images({ checked }), { checked: fresh.checked, stale: true })
  assert.deepEqual(images({ checked, offset: 1 }), { checked: fresh.checked, stale: true })
  const latest = () => images().items.find(item => item.path === path)
  const second = latest()
  assert.notEqual(second.id, original.id)
  assert.equal(second.reviewKey, original.reviewKey)
  renameSync(write('Incoming/SameBytes.png', png), source)
  assert.deepEqual(latest(), second)
  await scan()
  assert.notEqual(latest().reviewKey, original.reviewKey)
})

test('paging an empty or populated snapshot never extends its lifetime', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { write, library, scan, images } = fixture(t)
  await scan()
  assert.equal(images().total, 0)
  write('Pictures/New.png')
  assert.equal(images().total, 0)
  const { checked } = await scan()
  t.mock.timers.tick(15 * 60_000 - 1)
  assert.equal(images({ checked }).total, 1)
  t.mock.timers.tick(1)
  assert.equal(library.checked(), undefined)
  assert.deepEqual(images({ checked, offset: 1 }), { checked: 0, stale: true })
  assert.deepEqual(images(), { checked: 0 })
})

function catalog(count, prefix) {
  const byID = new Map()
  for (let i = 0; i < count; i++) {
    const id = String(i).padStart(22, '0')
    const name = `Frame-${i}.RAF`, path = `Pictures/${prefix}${name}`
    const item = { id, name, path, kind: 'other', modified: 1000, size: 2 }
    byID.set(id, { item, path, size: 2, stamp: `fictional:${i}` })
  }
  const index = { checked: 123, folders: [{ name: 'Pictures', available: true, errors: 0 }], byID, walks: 0 }
  index.files = { [Symbol.iterator]() { index.walks++; return byID.values() } }
  return index
}

test('large catalogs walk once across fresh alias sets and page without gaps under both caps', t => {
  for (const [count, prefix] of [[100_003, ''], [2001, `${'雪"'.repeat(50)}/`.repeat(3)]]) {
    const index = catalog(count, prefix)
    const start = performance.now()
    let pages = 0, offset = 0
    do {
      const aliases = new Set(pages % 2 ? ['design', 'landing'] : ['landing', 'design'])
      const page = macImages(index, { ...request, offset, checked: index.checked }, aliases)
      assert.equal(page.total, count)
      assert.equal(page.roots[0].count, count)
      assert.ok(page.items.length > 0 && page.items.length <= 1000)
      assert.ok(Buffer.byteLength(JSON.stringify(page)) <= 512 * 1024)
      if (!pages) assert.ok(prefix ? page.items.length < 1000 : page.items.length === 1000)
      for (const item of page.items) assert.equal(Number(item.id), offset++)
      assert.equal(page.next, offset < count ? offset : null)
      pages++
    } while (offset < count)
    assert.equal(index.walks, 1)
    t.diagnostic(`${count} synthetic images, ${pages} pages, one walk in ${Math.round(performance.now() - start)} ms`)
  }
})

const listeners = owner => getEventListeners(owner.signal, 'abort').length
const tile = (text = 'a') => ({ content: Buffer.from(text), pages: 1 })

test('cache verifies every hit, isolates grants and buffers, and forgets a failed identity', async () => {
  const first = new AbortController(), second = new AbortController()
  const job = new AbortController().signal
  const checks = []
  let valid = true
  const cache = thumbnailCache(async (ids, signal) => { checks.push({ ids, signal }); return valid })
  const result = tile()
  cache.store(undefined, 'id', result)
  cache.store(first.signal, 'id', result)
  result.content.fill(0)
  assert.equal(await cache.read(undefined, 'id', job), undefined)
  assert.equal(await cache.read(second.signal, 'id', job), undefined)
  cache.store(second.signal, 'id', tile('b'))
  const hit = await cache.read(first.signal, 'id', job)
  assert.deepEqual(hit, tile())
  hit.content.fill(0)
  assert.deepEqual(await cache.read(first.signal, 'id', job), tile())
  first.abort()
  assert.equal(listeners(first), 0)
  assert.deepEqual(await cache.read(second.signal, 'id', job), tile('b'))
  valid = false
  assert.equal(await cache.read(second.signal, 'id', job), null)
  assert.equal(await cache.read(second.signal, 'id', job), undefined)
  assert.equal(listeners(second), 0)
  assert.deepEqual(checks, Array(4).fill({ ids: ['id'], signal: job }))
})

test('a shared FIFO evicts at 48 entries or 12 MiB across owners and releases listeners', async () => {
  const a = new AbortController(), b = new AbortController()
  const cache = thumbnailCache(async () => true)
  cache.store(a.signal, 'first', tile())
  for (let i = 1; i < 48; i++) cache.store(b.signal, String(i), tile())
  assert.deepEqual(await cache.read(a.signal, 'first'), tile())
  cache.store(b.signal, '48', tile())
  assert.equal(await cache.read(a.signal, 'first'), undefined)
  assert.equal(listeners(a), 0)
  assert.deepEqual(await cache.read(b.signal, '1'), tile())
  cache.clear()
  assert.equal(listeners(b), 0)
  const large = { content: Buffer.alloc(3 * MB), pages: 1 }
  cache.store(a.signal, 'first', large)
  for (let i = 1; i <= 3; i++) cache.store(b.signal, String(i), large)
  assert.ok(await cache.read(a.signal, 'first'))
  cache.store(b.signal, 'extra', tile())
  assert.equal(await cache.read(a.signal, 'first'), undefined)
  assert.ok(await cache.read(b.signal, '1'))
  b.abort()
  assert.equal(await cache.read(b.signal, 'extra'), undefined)
  assert.equal(listeners(b), 0)
})

test('hard expiry survives hits, delayed timers and revocation while verification is pending', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const owner = new AbortController()
  const pending = Promise.withResolvers()
  const cache = thumbnailCache(async ([id]) => id === 'slow' ? pending.promise : true)
  cache.store(owner.signal, 'id', tile())
  t.mock.timers.tick(5 * 60_000 - 1)
  assert.deepEqual(await cache.read(owner.signal, 'id'), tile())
  t.mock.timers.tick(1)
  assert.equal(listeners(owner), 0)
  assert.equal(await cache.read(owner.signal, 'id'), undefined)
  cache.store(owner.signal, 'id', tile())
  t.mock.timers.setTime(Date.now() + 5 * 60_000)
  assert.equal(await cache.read(owner.signal, 'id'), undefined)
  cache.store(owner.signal, 'slow', tile())
  const reading = cache.read(owner.signal, 'slow')
  owner.abort()
  pending.resolve(true)
  assert.equal(await reading, null)
  assert.equal(listeners(owner), 0)
})

function blankPDF() {
  let text = '%PDF-1.4\n'
  const offsets = []
  for (const obj of ['/Type /Catalog /Pages 2 0 R', '/Type /Pages /Count 1 /Kids [3 0 R]',
    '/Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >>']) {
    offsets.push(text.length)
    text += `${offsets.length} 0 obj\n<< ${obj} >>\nendobj\n`
  }
  const start = text.length
  text += 'xref\n0 4\n0000000000 65535 f \n'
  for (const offset of offsets) text += `${String(offset).padStart(10, '0')} 00000 n \n`
  return `${text}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
}

test('only owned image thumbnails enter the cache; replacement and rescan retire them',
  { skip: process.platform !== 'darwin' }, async t => {
    const { library, write, scan, images } = fixture(t)
    const source = write('Pictures/Proof.png', png)
    write('Desktop/Sheet.pdf', blankPDF())
    await scan()
    const owner = new AbortController(), job = new AbortController()
    const [{ id }] = images().items
    const input = { id, thumbnail: true }
    const { items: [pdf] } = await library.list({ view: 'files', kind: 'document' })
    const sheet = await library.preview({ id: pdf.id, thumbnail: true }, job.signal, owner.signal)
    assert.equal(sheet.type, 'image/png')
    assert.equal(sheet.pages, 1)
    assert.deepEqual((await library.preview({ id }, job.signal, owner.signal)).content, png)
    assert.equal(listeners(owner), 0)
    const unowned = await library.preview({ ...input, ownerSignal: owner.signal, grant: request.grant }, job.signal)
    assert.equal(unowned.type, 'image/png')
    assert.equal(listeners(owner), 0)
    assert.equal(listeners(job), 0)
    const rendered = await library.preview(input, job.signal, owner.signal)
    assert.deepEqual(rendered, unowned)
    job.abort()
    assert.ok(listeners(owner) > 0)
    const hits = Array.from({ length: 5 }, () => library.preview(input, undefined, owner.signal))
    await assert.rejects(library.preview(input, undefined, owner.signal), /Busy/)
    for (const hit of await Promise.all(hits)) assert.deepEqual(hit, rendered)
    for (const invalid of [{ page: 2 }, { thumbnail: 1 }, { pdfText: true }, { id: 'Pictures/Proof.png' }]) {
      assert.equal(await library.preview({ ...input, ...invalid }, undefined, owner.signal), null)
    }
    renameSync(write('Incoming/Copy.png', png), source)
    assert.equal(await library.preview(input, undefined, owner.signal), null)
    assert.equal(listeners(owner), 0)
    await scan()
    const replacement = { id: images().items[0].id, thumbnail: true }
    assert.ok(await library.preview(replacement, undefined, owner.signal))
    assert.ok(listeners(owner) > 0)
    await scan()
    assert.equal(listeners(owner), 0)
    assert.equal(await library.preview(replacement, undefined, owner.signal), null)
    owner.abort()
    assert.equal(await library.preview({ id: images().items[0].id, thumbnail: true }, undefined, owner.signal), null)
  })
