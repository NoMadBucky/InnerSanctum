import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { maxReviewBytes, observeImages, planLocation, readProgress, recordProgress, reviewBook, reviewCounts, reviewedCopies, writeProgress } from './public/photo-progress.js'
import { gatherImages, macImages, nasBatch, nasImages, readImage } from './public/review-sources.js'
import { decideProjects, projectUsage, reviewProjects } from './public/review-projects.js'
import { reviewProgress } from './review-store.mjs'

const key = n => n.toString(16).padStart(64, '0')
const item = n => ({ reviewKey: key(n), id: `temporary-${n}`, name: `test-${n}.jpg`, path: `Pictures/test-${n}.jpg` })
const pictures = { key: 'mac:Pictures', label: 'Mac · Pictures', checked: 12, complete: true }
const folder = { key: `folder:${key(2)}`, label: 'NAS folder', checked: 23, complete: false }
const signal = new AbortController().signal

test('Version 3 preserves older review tags, separates file decisions and rejects invented project links', t => {
  const directory = mkdtempSync(join(tmpdir(), 'review-decisions-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const projects = new Set(['journal', 'studio'])
  const legacy = { version: 2, plans: [], history: [], places: [{ ...pictures, records: [
    [key(1), 1, ['Green'], key(5)], [key(2), 0], [key(3), 2],
  ] }] }
  const book = readProgress(JSON.stringify(legacy), projects)
  const local = book.places.get(pictures.key)
  local.decisions.set(key(1), { flag: 'archive', projects: ['journal'], dismissed: ['studio'] })
  local.decisions.set(key(2), { flag: 'delete' })
  local.decisions.set(key(3), { flag: 'keep' })
  const progress = JSON.parse(writeProgress(book))
  assert.equal(progress.version, 3)
  assert.deepEqual(readProgress(JSON.stringify(progress), projects), book)
  assert.deepEqual(reviewCounts(book).flags, { keep: 1, archive: 1, delete: 1 })
  const save = progress => reviewProgress(directory, { grant: 'test', action: 'save', revision: 0, progress }, projects)
  for (const invalid of [
    {}, null, { flag: 'erase' }, { flag: 'toString' }, { flag: ['keep'] }, { projects: 'studio' },
    { projects: ['journal', 'journal'] }, { dismissed: [] }, { projects: ['unknown'] },
    { flag: 'archive', id: 'temporary' }, { projects: ['studio'], dismissed: ['studio'] },
    { links: ['journal'] }, { suggestions: [] }, { dismissed: ['../journal'] },
  ]) {
    const bad = structuredClone(progress)
    bad.places[0].records[0][4] = invalid
    assert.equal(save(bad).status, 400, JSON.stringify(invalid))
  }
  assert.equal(save({ ...progress, version: 2 }).status, 400)
  assert.equal(save(progress).status, 200)
  observeImages(book, [{ ...pictures, checked: 13, complete: false, items: [item(3)] }])
  assert.equal(book.places.get(pictures.key).decisions.size, 3)
  observeImages(book, [{ ...pictures, checked: 14, items: [item(3)] }])
  assert.deepEqual(reviewCounts(book).flags, { keep: 1, archive: 0, delete: 0 })
})

test('Retired projects preserve earlier decisions without permitting new assignments, transfers or inferred matches', t => {
  const directory = mkdtempSync(join(tmpdir(), 'review-retired-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const visible = new Set(['studio', 'journal', 'other'])
  const save = (revision, progress) => reviewProgress(directory, { grant: 'test', action: 'save', revision, progress }, visible)
  const book = reviewBook()
  const original = { ...item(1), size: 42 }, copy = { ...item(2), name: original.name, size: 42 }
  const source = { ...pictures, items: [original, copy] }
  observeImages(book, [source])
  const local = book.places.get(pictures.key)
  local.decisions.set(key(1), { projects: ['studio'], dismissed: ['other'] })
  assert.equal(save(0, JSON.parse(writeProgress(book))).status, 200)
  visible.delete('studio')
  visible.delete('other')
  const evidence = reviewProjects([source], new Map([['journal', { name: 'Journal' }]]), item => local.decisions.get(item.reviewKey))
  assert.equal(evidence.get(original).unavailable, 1)
  assert.deepEqual(evidence.get(original).links, [])
  assert.deepEqual(evidence.get(copy).suggestions, [])
  local.tags.set(key(1), ['Keep'])
  const progress = JSON.parse(writeProgress(book))
  assert.equal(save(1, progress).status, 200)
  for (const move of [
    p => { p.places[0].records[0][4] = { projects: ['other'] } },
    p => { p.places[0].records.reverse().forEach((row, i) => { row[0] = key(i + 1) }) },
    p => { p.places[0].key = 'mac:Downloads' },
  ]) {
    const moved = structuredClone(progress)
    move(moved)
    assert.equal(save(2, moved).status, 400)
  }
  assert.deepEqual(reviewProgress(directory, { grant: 'test', action: 'load' }, visible).result.progress, progress)
})

test('Photo review shows all recorded projects separately from suggestions, including fresh copies and dismissals', () => {
  const projects = new Map([
    ['studio', { name: 'Lake Studio', assets: [{ path: 'workspace/posters/scenic-view.png', type: 'image/png' }] }],
    ['journal', { name: 'Field Journal' }], ['design', { name: 'Design' }],
  ])
  const image = (name, extra) => ({ name, size: 42, ...extra })
  const original = image('scenic-view.png', { alias: 'journal', links: ['design', 'unknown'], path: 'GitHub/InnerSanctum/workspace/posters/scenic-view.png' })
  const other = image('Scenic-view.PNG')
  const known = image('IMG_0012.png', { alias: 'journal', match: key(7) })
  const simple = image('IMG_0012.png', { path: 'Pictures/design/IMG_0012.png' })
  const generic = image('IMG_0012.png', { match: key(7), size: 43 })
  const detached = image('Art.png', { local: true, match: key(7), attached: false, checkedAt: 'old' })
  const checked = image('Copy.png', { local: true, match: key(7), attached: true, checkedAt: 'now' })
  const later = image('Another.png')
  const titled = image('FieldJournal-trip.jp2', { local: true, alias: 'studio', links: ['journal'], relatedProjects: ['design'], cover: true })
  const sources = [
    { key: pictures.key, items: [original, known, other, simple, generic, later] },
    { key: 'gather:selection', items: [detached, checked] },
    { key: 'gather:group', groups: ['studio', 'hidden'], items: [titled] },
  ]
  const saved = new Map()
  const inspect = () => reviewProjects(sources, projects, item => saved.get(item))
  const evidence = inspect()
  assert.deepEqual(evidence.get(original).links, [
    { alias: 'journal', reason: 'Project folder' }, { alias: 'studio', reason: 'Catalog artwork path' },
    { alias: 'design', reason: 'File X-Ray' },
  ])
  assert.deepEqual(evidence.get(other).suggestions.map(s => s.alias), ['journal', 'studio', 'design'])
  assert.deepEqual(evidence.get(titled).links, [])
  assert.deepEqual(evidence.get(titled).suggestions, [
    { alias: 'studio', reason: 'Grouped in Locations' }, { alias: 'journal', reason: 'Project name in path' },
  ])
  for (const row of [simple, generic, detached, later]) assert.deepEqual(evidence.get(row).suggestions, [])
  const matched = [{ alias: 'journal', reason: 'Matching checksum and size' }]
  assert.deepEqual(evidence.get(checked).suggestions, matched)
  later.match = key(7)
  evidence.matched(later)
  assert.deepEqual(evidence.get(later).suggestions, matched)
  let decision = decideProjects({ flag: 'archive' }, ['journal', 'studio'], 'dismissed')
  decision = decideProjects(decision, ['studio'], 'projects')
  saved.set(titled, decision)
  assert.deepEqual(inspect().get(titled), {
    links: [{ alias: 'studio', reason: 'Confirmed in Review' }], suggestions: [], dismissed: ['journal'],
  })
  assert.deepEqual(decideProjects(decision, ['journal', 'studio'], 'reset'), { flag: 'archive' })
  // A suggested association cannot establish a second association by itself.
  other.match = key(88)
  later.match = key(88)
  assert.deepEqual(inspect().get(later).suggestions, [])
})

test('a Gather source name can suggest a batch of unnamed photos without assigning projects or overriding stronger evidence', async () => {
  const projects = new Map([
    ['journal', { name: 'Field Journal' }], ['design', { name: 'Design' }],
    ['first', { name: 'Lake House' }], ['second', { name: 'Lake House' }],
  ])
  const selection = {
    id: 'test', kind: 'files', label: 'Lake House design · Field-Journal 2026', added: '2026-01-01T00:00:00Z',
    items: ['IMG_0001.CR3', 'IMG_0002.heic', 'FieldJournal-proof.PSD'].map((name, id) => ({ id, name, path: name, size: 42 })),
  }
  const [source] = await gatherImages([selection])
  const [first, second, proof] = source.items
  const decisions = new Map()
  const match = () => reviewProjects([source], projects, item => decisions.get(item))
  let evidence = match()
  const proposed = [{ alias: 'journal', reason: 'Project name in Gather source' }]
  for (const image of [first, second]) {
    assert.deepEqual(evidence.get(image).links, [])
    assert.deepEqual(evidence.get(image).suggestions, proposed)
  }
  assert.deepEqual(evidence.get(proof).suggestions, [{ alias: 'journal', reason: 'Project name in path' }])
  decisions.set(first, { dismissed: ['journal'] })
  source.groups = ['journal']
  evidence = match()
  assert.deepEqual(evidence.get(first).suggestions, [])
  assert.deepEqual(evidence.get(second).suggestions, [{ alias: 'journal', reason: 'Grouped in Locations' }])
  const [other] = await gatherImages([{ ...selection, label: 'Journaling designs' }])
  assert.deepEqual(reviewProjects([other], projects, () => {}).get(other.items[0]).suggestions, [])
})

test('Project suggestions connect a distinctive source image to another format only for an unambiguous project', () => {
  const projects = new Map([
    ['studio', { name: 'Lake Studio', assets: [{ path: 'assets/Evening-light.webp', type: 'image/webp' }] }],
    ['journal', { name: 'Field Journal' }],
  ])
  const known = [
    { name: 'Northern trail.jpg', size: 123, alias: 'journal' },
    { name: 'Far shoreline.png', size: 987, alias: 'journal', links: ['studio'] },
    { name: 'IMG_12345678.jpg', size: 54, alias: 'studio' },
  ]
  const candidates = ['Northern_trail.PSD', 'EVENING LIGHT.afphoto', 'Far shoreline.xcf', 'IMG_12345678.CR2', 'Northern trail.jpg', 'Northern trail.ai']
    .map(name => ({ name, size: 65536 }))
  const evidence = reviewProjects([{ ...pictures, items: known }, { ...folder, items: candidates }], projects, () => {})
  assert.deepEqual(candidates.map(item => evidence.get(item).suggestions), [
    [{ alias: 'journal', reason: 'Same artwork name in another format' }],
    [{ alias: 'studio', reason: 'Same artwork name in another format' }], [], [], [],
    [{ alias: 'journal', reason: 'Same artwork name in another format' }],
  ])
  assert.ok(candidates.every(item => evidence.get(item).links.length === 0))
})

test('Images by project counts each occurrence once, keeps suggestions separate and includes unavailable matches in warnings', () => {
  const projects = new Map([['studio', { name: 'Lake Studio' }], ['journal', { name: 'Journal' }]])
  const source = { ...pictures, revision: null, items: [
    { ...item(1), alias: 'journal', links: ['journal', 'studio'], relatedProjects: ['studio'] },
    { ...item(2), alias: 'studio', relatedProjects: ['journal'] },
    { ...item(3), relatedProjects: ['journal', 'studio'] },
    { ...item(4), relatedProjects: ['studio'] },
    item(5),
  ] }
  const decisions = new Map([
    [key(1), { projects: ['studio'], flag: 'archive' }],
    [key(2), { flag: 'delete' }], [key(3), { flag: 'keep' }],
    [key(4), { dismissed: ['studio'], flag: 'delete' }],
    [key(5), { projects: ['retired'], flag: 'delete' }],
    [key(6), { projects: ['studio'], flag: 'delete' }], // No open listing
  ])
  const decision = item => decisions.get(item.reviewKey)
  const sources = new Map([[source.key, source]])
  const evidence = reviewProjects(sources, projects, decision)
  const usage = () => projectUsage(sources, evidence, decision)
  assert.deepEqual(usage(), {
    // Three proposed links across two images; one already has a recorded link.
    total: 5, matched: 4, suggested: 2, shared: 1, flagged: 3, unavailable: 1, missingLinks: true,
    rows: new Map([
      ['journal', { links: 1, suggestions: 2, archive: 1, delete: 1 }],
      ['studio', { links: 2, suggestions: 1, archive: 1, delete: 1 }],
    ]),
  })
  source.revision = 0
  decisions.delete(key(1))
  assert.equal(usage().missingLinks, false)
  assert.equal(usage().flagged, 2)
  assert.equal(usage().rows.get('journal').archive, 0)
})

test('Catalog poster warnings require the exact indexed path and include fallbacks and shared artwork', () => {
  const poster = { type: 'image/jpeg', path: '../Gallery/Art/Heron.jpg',
    fallback: { type: 'image/webp', path: 'workspace/posters/birds.webp' } }
  const projects = new Map([
    ['studio', { name: 'Studio', poster, assets: [poster] }],
    ['journal', { name: 'Journal', poster }],
  ])
  const original = { name: 'Heron.jpg', path: 'GitHub/Gallery/Art/Heron.jpg' }
  const backup = { name: 'birds.webp', path: 'GitHub/InnerSanctum/workspace/posters/birds.webp' }
  const other = { ...original, path: `Pictures/${original.path}` }, local = { ...original }
  const evidence = reviewProjects([{ key: 'mac:GitHub', items: [original, backup, other] },
    { key: 'gather:test', items: [local] }], projects, () => {})
  for (const row of [original, backup]) {
    assert.deepEqual(evidence.get(row).posters, ['studio', 'journal'])
    assert.deepEqual(evidence.get(row).links, [
      { alias: 'studio', reason: 'Catalog poster path' }, { alias: 'journal', reason: 'Catalog poster path' },
    ])
  }
  for (const row of [other, local]) {
    assert.equal(evidence.get(row).posters, undefined)
    assert.deepEqual(evidence.get(row).links, [])
  }
})

test('Legacy decisions can acquire tags and copy identifiers without changing the status of another occurrence', () => {
  const legacy = { version: 1, history: [], plans: [], places: [{ ...pictures, records: [[key(1), 2], [key(2), 0]] }] }
  const book = readProgress(JSON.stringify(legacy))
  const place = book.places.get(pictures.key)
  place.tags.set(key(1), ['Travel', 'Winter'])
  place.matches.set(key(1), key(33))
  const copy = readProgress(writeProgress(book))
  assert.deepEqual([...reviewedCopies(copy)], [key(33)])
  assert.deepEqual(copy.places.get(pictures.key).tags.get(key(1)), ['Travel', 'Winter'])
  assert.deepEqual(reviewCounts(copy).stages, [1, 0, 1])
  observeImages(copy, [{ ...pictures, checked: 13, items: [item(2)] }])
  assert.equal(reviewedCopies(copy).size, 0)
  assert.equal(copy.places.get(pictures.key).tags.size, 0)
})

test('Saved review progress is owner-only, rejects practice data and cannot overwrite a newer save', t => {
  const directory = mkdtempSync(join(tmpdir(), 'photo-progress-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const load = () => reviewProgress(directory, { grant: 'test', action: 'load' })
  const save = (revision, progress) => reviewProgress(directory, { grant: 'test', action: 'save', revision, progress })
  const file = join(directory, 'photo-review-progress.json')
  const book = reviewBook()
  observeImages(book, [{ ...pictures, items: [item(1)] }])
  const progress = JSON.parse(writeProgress(book))
  assert.deepEqual(load().result, { revision: 0, progress: null })
  assert.equal(save(0, { ...progress, places: [{ ...progress.places[0], key: `example:${key(3)}` }] }).status, 400)
  assert.equal(save(0, { ...progress, path: 'Pictures/test-1.jpg' }).status, 400)
  assert.deepEqual(save(0, progress), { status: 200, result: { revision: 1 } })
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(save(0, { ...progress, places: [] }).status, 409)
  assert.deepEqual(load().result, { revision: 1, progress })
  const before = readFileSync(file)
  chmodSync(file, 0o644)
  assert.equal(load().status, 503)
  assert.equal(save(1, progress).status, 503)
  assert.deepEqual(readFileSync(file), before)
})

test('Progress tracks individual occurrences and keeps earlier work visible across incomplete source listings', () => {
  const book = reviewBook()
  assert.ok(planLocation(book, 'USB drive'))
  assert.ok(!planLocation(book, 'USB drive'))
  observeImages(book, [{ ...pictures, items: [item(0), item(1)] }, { ...folder, items: [item(1)] }])
  const local = book.places.get(pictures.key)
  local.states.set(key(0), 1)
  local.states.set(key(1), 2)
  const first = reviewCounts(book)
  assert.deepEqual(first.stages, [1, 1, 1])
  assert.equal(first.finished, 0)
  assert.deepEqual(first.places.map(p => p.status), ['Reviewed', 'Partial'])
  recordProgress(book, 200)
  local.states.set(key(0), 2)
  book.places.get(folder.key).states.set(key(1), 2)
  assert.equal(reviewCounts(book).finished, 1)
  observeImages(book, [{ ...folder, items: [item(2)] }])
  assert.deepEqual(reviewCounts(book).stages, [1, 0, 3])
  recordProgress(book, 300)
  const saved = writeProgress(book)
  assert.doesNotMatch(saved, /temporary|jpg|path|\.png|blob:/)
  const copy = readProgress(saved)
  assert.deepEqual(copy, book)
  observeImages(copy, [{ ...folder, checked: 400, complete: true, items: [item(1), item(3)] }])
  assert.deepEqual([...copy.places.get(folder.key).states], [[key(1), 2], [key(3), 0]])
  assert.deepEqual(copy.history, [
    { time: 200, stages: [1, 1, 1], finished: 0, locations: 2, planned: 1 },
    { time: 300, stages: [1, 0, 3], finished: 1, locations: 2, planned: 1 },
  ])
  assert.throws(() => observeImages(copy, [{ ...pictures, items: [] }, { ...folder, items: [{ reviewKey: 'bad' }] }]))
  assert.equal(copy.places.get(pictures.key).states.size, 2)
  observeImages(copy, [{ ...pictures, items: [] }])
  const updated = reviewCounts(copy)
  assert.equal(updated.finished, 0)
  assert.deepEqual(updated.places.map(p => p.status), ['No images', 'In progress'])
})

test('Malformed progress, duplicate IDs, excessive counts and attempts to add reader fields are rejected', () => {
  const book = reviewBook()
  observeImages(book, [{ ...pictures, items: [item(1)] }])
  recordProgress(book)
  const saved = writeProgress(book)
  for (const corrupt of [
    p => { p.version = 4 },
    p => { p.places[0].records[0].push(['Lake', 'lake'], null) },
    p => { p.places[0].records[0].push([], key(2)) },
    p => { p.places[0].key = 'mac:Secrets' },
    p => { p.places[0].checked = 1e17 },
    p => { p.places[0].label = 'a\nb' },
    p => { p.places[0].complete = 'false' },
    p => { p.places.push(p.places[0]) },
    p => { p.places[0].records.push([key(1), 2]) },
    p => { p.places[0].records[0][0] = 'blob:example' },
    p => { p.places[0].records[0][1] = -1 },
    p => { p.places[0].records[0].push('path') },
    p => { p.places[0].id = 'fake' },
    p => { p.plans.push('drive', 'drive') },
    p => { p.history[0].finished = 1 },
    p => { p.history[0].stages = [250000, 0, 1] },
    p => { p.history[0].stages[0] = 1.5 },
    p => { p.history = Array(366).fill(p.history[0]) },
    p => { p.history[0].request = '/library' },
  ]) {
    const changed = JSON.parse(saved)
    corrupt(changed)
    assert.throws(() => readProgress(JSON.stringify(changed)), /Invalid photo progress/)
  }
  assert.throws(() => readProgress(saved.padEnd(maxReviewBytes + 1, ' ')))
  for (let n = 1; n <= 370; n++) recordProgress(book, n)
  assert.equal(book.history.length, 365)
  assert.equal(book.history[0].time, 6)
})

test('An older complete listing cannot retire newer decisions, but a later empty one can', () => {
  const book = reviewBook()
  observeImages(book, [{ ...pictures, checked: 30, items: [item(1), item(2)] }])
  book.places.get(pictures.key).states.set(key(2), 2)
  assert.equal(observeImages(book, [{ ...pictures, items: [] }]), false)
  assert.equal(observeImages(book, [{ ...pictures, items: [item(3)] }]), true)
  const [place] = reviewCounts(book).places
  assert.deepEqual(place.stages, [2, 0, 1])
  assert.equal(place.checked, 30)
  assert.equal(place.status, 'Partial')
  observeImages(book, [{ ...pictures, checked: 40, items: [] }])
  assert.equal(reviewCounts(book).total, 0)
})

test('Private Gather inventory identifiers survive reconnection and a repeat selection stays distinct', async () => {
  const source = {
    id: 'private-source', label: 'Travel', kind: 'folder', added: '2025-01-01T00:00:00Z', observedAt: '2025-01-02T00:00:00Z',
    items: ['Image.CR2', 'Image.JPEG', 'Image.AAE', 'Image.mov', 'File.txt', 'Frame.dng', 'Copy.heic'].map((name, id) =>
      ({ name, path: `Private/${name}`, size: 42, id: String(id), modified: 10 })),
  }
  const [a] = await gatherImages([source])
  assert.equal(a.checked, Date.parse(source.observedAt))
  assert.equal(a.items.length, 4)
  assert.ok(a.items.every(i => !i.preview && i.issue.includes('Saved only')))
  const book = reviewBook()
  observeImages(book, [a])
  assert.doesNotMatch(writeProgress(book), /Private|private-source|Frame|Image/)
  source.items[0].attached = true
  source.items[0].thumb = new Blob(['test'])
  const [b] = await gatherImages([source, { ...source, kind: 'example' }])
  const [c] = await gatherImages([{ ...source, id: 'new-selection' }])
  assert.equal(a.key, b.key)
  assert.equal(a.items[0].reviewKey, b.items[0].reviewKey)
  assert.notEqual(a.key, c.key)
  assert.notEqual(a.items[0].reviewKey, c.items[0].reviewKey)
  assert.deepEqual(await readImage(b.items[0], false, {}, signal), { blob: source.items[0].thumb })
  assert.deepEqual(await readImage(a.items[0], true, {}, signal), {})
  assert.deepEqual(await gatherImages([{ ...source, kind: 'example' }]), [])
})

test('Mac pages are staged together and cannot mix across an expired, replaced or cancelled snapshot', async () => {
  const requests = []
  const roots = [{ name: 'Pictures', available: true, errors: 1 }]
  const first = { checked: 12, revision: 7, total: 2, items: [item(1)], next: 1, roots }
  let last = { ...first, items: [item(2)], next: null }
  const request = async (route, body) => {
    requests.push([route, JSON.parse(JSON.stringify(body))])
    return Response.json(body.offset ? last : first)
  }
  const result = await macImages(request, signal, () => {})
  assert.deepEqual(requests, [['/library', { view: 'images', offset: 0 }], ['/library', { view: 'images', offset: 1, checked: 12 }]])
  assert.equal(result.sources[0].items.length, 2)
  assert.equal(result.sources[0].revision, 7)
  assert.equal(result.sources[0].complete, false)
  for (const revision of [null, 8]) {
    last = { ...last, revision }
    assert.equal(await macImages(request, signal, () => {}), undefined)
  }
  last = { ...last, revision: 7, total: 3 }
  await assert.rejects(macImages(request, signal, () => {}))
  for (last of [{ checked: 0 }, { checked: 12, stale: true }, { checked: 13 }]) {
    assert.equal(await macImages(request, signal, () => {}), undefined)
  }
  const controller = new AbortController()
  await assert.rejects(macImages(request, controller.signal, () => controller.abort()), { name: 'AbortError' })
})

test('Mac review retries busy previews using only the current file ID', async () => {
  const photo = { ...item(1), format: 'JPG', preview: true }
  let attempts = 0
  const request = async (route, fields, job) => {
    assert.equal(route, '/library/preview')
    assert.deepEqual(fields, { id: photo.id, thumbnail: true, review: true })
    assert.equal(job, signal)
    if (++attempts <= 2) return new Response(null, { status: 503 })
    return new Response(new Blob(['sample preview'], { type: 'image/png' }))
  }
  const result = await readImage(photo, false, { request }, signal)
  assert.equal(await result.blob?.text(), 'sample preview')
  assert.equal(attempts, 3)
})

test('Mac review drops busy retries when the page changes and does not retry missing previews', async () => {
  const photo = { ...item(1), format: 'JPG', preview: true }
  const page = new AbortController()
  let attempts = 0
  const pending = readImage(photo, false, { request: async () => {
    attempts++
    return new Response(null, { status: 503 })
  } }, page.signal)
  await new Promise(resolve => setImmediate(resolve))
  page.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(attempts, 1)

  const missing = await readImage(photo, false, { request: async () => {
    attempts++
    return new Response(null, { status: 404 })
  } }, signal)
  assert.deepEqual(missing, {})
  assert.equal(attempts, 2)
})

test('Large Mac progress files round-trip independently of searchable metadata and preview handles', () => {
  const book = reviewBook()
  const items = Array.from({ length: 100_003 }, (_, i) => ({ reviewKey: key(i) }))
  observeImages(book, [{ ...pictures, items }])
  book.places.get(pictures.key).states.set(items.at(-1).reviewKey, 1)
  recordProgress(book)
  const saved = writeProgress(book)
  assert.ok(saved.length < 8 * 1024 * 1024)
  assert.deepEqual(reviewCounts(readProgress(saved)).stages, [100_002, 1, 0])
})

test('NAS listing separates files and videos, handles gaps and duplicates, and stops after a bounded batch', async () => {
  const page = { reviewKey: key(8), items: [item(1), item(2)], total: 2, pageSize: 24, more: false }
  const batch = (first, read = () => assert.fail('unexpected continuation')) =>
    nasBatch({ read, first, offset: 0, space: 'shared' }, signal, () => {})
  assert.ok((await batch(page)).source.complete)
  for (const changes of [{ skipped: 1 }, { total: 3 }, { total: undefined }, { items: [item(1), item(1)] }]) {
    assert.equal((await batch({ ...page, ...changes })).source.complete, false)
  }
  await assert.rejects(batch({ ...page, more: true }, () => ({ ...page, reviewKey: key(9) })), { code: 'stale' })
  await assert.rejects(batch({ error: 'permission' }), { code: 'permission' })
  const mixed = nasImages({ reviewKey: key(2), folder: 'Trips', rows: [
    { ...item(0), name: 'Canon.cr2', camera: true }, { ...item(1), folder: true },
    { ...item(2), name: 'Lens.xmp' }, { ...item(3), kind: 'video' }, { ...item(4), name: 'New.cr3' },
  ] })
  assert.deepEqual(mixed.items.map(x => [x.name, !!x.preview]), [['Canon.cr2', true], ['New.cr3', false]])
  const read = offset => ({ ...page, more: true, total: 10000, items: Array.from({ length: 24 }, (_, n) => item(offset + n)) })
  const { source, next } = await batch(read(0), read)
  assert.equal(next, 480)
  assert.equal(source.items.length, 480)
  assert.equal(source.complete, false)
})

test('Only a continuous, consistent multi-batch NAS listing reconciles previous records', async () => {
  const read = start => ({
    reviewKey: key(7), pageSize: 24, total: 481, more: start < 480,
    items: Array.from({ length: Math.min(24, 481 - start) }, (_, i) => item(i + start)),
  })
  const start = await nasBatch({ space: 'shared', offset: 0, read }, signal, () => {})
  const book = reviewBook()
  observeImages(book, [{ ...start.source, items: [item(990)] }, start.source])
  assert.equal(reviewCounts(book).total, 481)
  book.places.get(start.source.key).states.set(key(1), 2)
  const next = (changes = {}) => nasBatch({ prior: start.cursor, space: 'shared', offset: start.next,
    read: i => ({ ...read(i), ...changes }) }, signal, () => {})
  for (const changes of [{ total: 480 }, { items: [item(1)] }, { items: [] }, { skipped: 1 }]) {
    assert.equal((await next(changes)).source.complete, false)
  }
  const { source } = await next()
  assert.equal(source.complete, true)
  assert.equal(source.items.length, 1)
  assert.equal(source.listedKeys.size, 481)
  observeImages(book, [source])
  assert.equal(book.places.get(source.key).states.has(key(990)), false)
  assert.deepEqual(reviewCounts(book).stages, [480, 0, 1])
})
