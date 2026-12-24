import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { createLibrary } from './library.mjs'

const request = { view: 'locations', grant: 'sample-grant' }
const design = 'GitHub/MatterKeep/Guide/design-site'
const landing = 'GitHub/MatterKeep/Guide/public-site'
const aliases = new Set(['design', 'landing', 'litigation', 'atlas'])
const annotated = ({ id }, ...projects) => ({ id, projects })

function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-mac-locations-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const folder = path => mkdirSync(join(home, path), { recursive: true })
  const write = (path, size) => {
    folder(dirname(path))
    writeFileSync(join(home, path), 'Sample')
    if (size !== undefined) truncateSync(join(home, path), size)
  }
  for (const name of ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Music', 'GitHub']) folder(name)
  const library = createLibrary(home)
  const locations = (options = {}, state = { files: [] }) => library.locations({ ...request, ...options }, state, aliases)
  return { home, folder, write, library, locations }
}

test('validates before checking the cache and never starts a scan', async t => {
  const { library, write, locations } = fixture(t)
  write('Documents/Example.txt')
  for (const input of [null, [], {}, { view: 'locations' }, { grant: 'sample-grant' }]) {
    assert.equal(library.locations(input, null, aliases), null)
  }
  for (const change of [
    { view: 'files' }, { grant: '' }, { grant: {} }, { grant: 'g'.repeat(129) },
    { alias: null }, { alias: ['design'] }, { alias: 'barry' }, { alias: 'constructor' },
    { query: 1 }, { query: 'x'.repeat(513) }, { query: '\ud800' },
    { page: -1 }, { page: 0.5 }, { page: '1' }, { page: Number.MAX_SAFE_INTEGER + 1 },
    { id: '' }, { id: null }, { id: 1 }, { id: 'a'.repeat(64) }, { id: 'Documents/Example.txt' },
    { path: 'Documents/Example.txt' }, { refresh: true }, { folder: '' }, { thumbnail: false },
    { countsOnly: 'yes' }, { countsOnly: false }, { countsOnly: true, query: 'x' }, { countsOnly: true, id: 'a' },
  ]) assert.equal(locations(change), null)
  assert.equal(await library.list(request), null)
  assert.deepEqual(locations({ query: 'x'.repeat(512) }, null), { checked: 0 })
  assert.equal(library.checked(), undefined)
})

test('observed empty folders differ from missing components, unmapped projects and no inventory', async t => {
  const { folder, write, library, locations } = fixture(t)
  folder(design)
  folder('GitHub/MatterKeep-Litigation/Demo')
  const { checked, roots } = await library.list({ view: 'coverage' })
  const empty = locations()
  assert.ok(checked > 0)
  assert.deepEqual(empty, {
    checked, roots, total: 0, incomplete: false, linked: true, count: 0, page: 0, pages: 1, items: [],
    counts: {
      design: { count: 0, incomplete: false }, landing: { count: 0, incomplete: true },
      litigation: { count: 0, incomplete: true }, atlas: { count: 0, incomplete: true },
      unassigned: { count: 0, incomplete: false },
    },
  })
  write('GitHub/MatterKeep-Litigation/website/Map.png')
  assert.equal(locations({ refresh: true }), null)
  assert.deepEqual(locations(), empty)
  await library.list({ view: 'coverage', refresh: true })
  assert.deepEqual(locations().counts.litigation, { count: 1, incomplete: false })
})

test('root problems affect the relevant counts, including partial GitHub walks', async t => {
  const { home, folder, write, library, locations } = fixture(t)
  write(`${design}/Card.png`)
  rmSync(join(home, 'Downloads'), { recursive: true })
  write('Downloads') // Not a directory, so the inventory cannot observe this root.
  await library.list({ view: 'coverage' })
  const missing = locations()
  assert.ok(missing.roots.every(root => root.errors === 0))
  assert.equal(missing.incomplete, true)
  assert.equal(missing.counts.unassigned.incomplete, true)
  assert.deepEqual(missing.counts.design, { count: 1, incomplete: false })
  const linked = locations({ countsOnly: true }, { files: [{ projects: ['design'] }] })
  assert.deepEqual(linked.counts.design, { count: 1, incomplete: true })
  assert.ok(!Object.hasOwn(linked, 'items'))

  rmSync(join(home, 'Downloads'))
  folder('Downloads')
  // The inventory stops at depth 100 and records a root error.
  folder(`GitHub${'/a'.repeat(100)}`)
  await library.list({ view: 'coverage', refresh: true })
  const partial = locations()
  assert.equal(partial.roots.find(root => root.name === 'GitHub').errors, 1)
  assert.equal(partial.incomplete, true)
  assert.deepEqual(partial.counts.design, { count: 1, incomplete: true })
})

test('counts each permitted occurrence once globally and once per visible project, owner first', async t => {
  const { write, library, locations } = fixture(t)
  const paths = [`${design}/Proof.png`, 'Documents/Proof.png', 'Pictures/Proof.png',
    `${landing}/Guide.md`, 'GitHub/MatterKeep/Personal/Hidden.png']
  for (const path of paths) write(path)
  const { items, checked } = await library.list({ view: 'files' })
  const original = structuredClone(items)
  const [owner, copy, loose, guide, hidden] = paths.map(path => items.find(item => item.path === path))
  const state = { files: [
    annotated(owner, 'landing', 'design'),
    annotated(copy, 'landing', 'design', 'atlas', 'barry'),
    annotated(loose, 'barry'), annotated(hidden, 'design'),
  ] }
  const all = locations({}, state)
  assert.equal(all.total, 4)
  assert.equal(all.roots.reduce((n, root) => n + root.count, 0), 4)
  assert.equal((await library.list({ view: 'coverage' })).roots.reduce((n, root) => n + root.count, 0), 5)
  assert.equal(all.count, 4)
  assert.deepEqual(all.counts, {
    design: { count: 2, incomplete: false }, landing: { count: 3, incomplete: false },
    litigation: { count: 0, incomplete: true }, atlas: { count: 1, incomplete: true },
    unassigned: { count: 1, incomplete: false },
  })
  const byID = id => all.items.find(item => item.id === id)
  assert.deepEqual(byID(owner.id), { ...owner, checked, projects: ['design', 'landing'], canCheck: true })
  assert.deepEqual(byID(copy.id).projects, ['landing', 'design', 'atlas'])
  assert.deepEqual(byID(loose.id).projects, [])
  assert.deepEqual(byID(guide.id).projects, ['landing'])
  assert.doesNotMatch(JSON.stringify(all), /Hidden|barry|Fictional exhibit|sample-grant|Discarded/)
  assert.equal(locations({ id: hidden.id }, state).found, false)
  assert.deepEqual(locations({ alias: 'unassigned' }, state).items, [byID(loose.id)])
  assert.deepEqual(locations({ alias: 'atlas' }, state).items, [byID(copy.id)])
  const designItems = all.items.filter(item => item.id === owner.id || item.id === copy.id)
  assert.deepEqual(locations({ alias: 'design' }, state).items, designItems)
  assert.deepEqual((await library.list({ view: 'files' })).items, original)

  const unavailable = locations({}, null)
  assert.equal(unavailable.linked, false)
  assert.equal(unavailable.incomplete, true)
  assert.ok(Object.values(unavailable.counts).every(row => row.incomplete))
  assert.equal(unavailable.counts.design.count, 1)
  assert.equal(unavailable.counts.unassigned.count, 2)
  assert.equal(unavailable.total, 4)
})

test('normalized AND search and exact ID jumps use the filtered order without changing totals', async t => {
  const { write, library, locations } = fixture(t)
  for (let i = 0; i < 25; i++) write(`${design}/Café/Study-${i}.JPG`)
  write(`${landing}/Café/Study-25.JPG`)
  write(`${design}/Elsewhere/Study-26.JPG`)
  write(`${design}/Café/Other.JPG`)
  const filter = { alias: 'design', query: '   .jpg   CAFE\u0301   study- ' }
  const list = page => library.list({ view: 'files', ...filter, page })
  const order = [...(await list(0)).items, ...(await list(1)).items].map(item => item.id)
  const pages = [0, 1, 2].map(page => locations({ ...filter, page }))
  assert.deepEqual(pages.map(result => result.items.length), [12, 12, 1])
  assert.deepEqual(pages.flatMap(result => result.items.map(item => item.id)), order)
  for (const result of pages) {
    assert.equal(result.pages, 3)
    assert.equal(result.count, 25)
    assert.equal(result.total, 28)
    assert.deepEqual(result.counts, locations().counts)
    assert.equal(Object.hasOwn(result, 'found'), false)
  }
  assert.deepEqual(locations({ ...filter, page: Number.MAX_SAFE_INTEGER }), pages[2])
  const id = order[12]
  assert.deepEqual(locations({ ...filter, page: 2, id }), { ...pages[1], found: true })
  for (const change of [{ alias: 'landing' }, { query: 'other' }]) {
    const selection = { ...filter, ...change }
    assert.deepEqual(locations({ ...selection, id }), { ...locations(selection), found: false })
  }
})

test('a refreshed inventory cannot inherit a stale selection or project link by path', async t => {
  const { write, library, locations } = fixture(t)
  write('Pictures/Proof.png')
  const { items: [item] } = await library.list({ view: 'files' })
  const state = { files: [annotated(item, 'design')] }
  assert.equal(locations({ id: item.id, alias: 'design' }, state).found, true)
  await library.list({ view: 'coverage', refresh: true })
  const fresh = locations({ id: item.id }, state)
  assert.equal(fresh.found, false)
  assert.notEqual(fresh.items[0].id, item.id)
  assert.deepEqual(fresh.items[0].projects, [])
  assert.equal(fresh.counts.design.count, 0)
  assert.equal(fresh.counts.unassigned.count, 1)
})

test('only supported, nonempty original media within both size limits can be checked', async t => {
  const { home, write, library, locations } = fixture(t)
  const MB = 1024 * 1024
  const allowed = ['Photo.PNG', 'Track.m4a', 'Clip.mov', 'Type.woff2']
  const denied = ['Blank.jpg', 'Large.mp4', 'Large.otf', 'Vector.svg', 'Render.heic', 'Sheet.pdf',
    'Office.docx', 'Notes.txt', 'Source.js', 'Unsupported.mkv', 'Model.blend', 'Unknown']
  const sizes = {
    'Photo.PNG': 32 * MB, 'Type.woff2': 12 * MB, 'Blank.jpg': 0, 'Large.mp4': 32 * MB + 1, 'Large.otf': 12 * MB + 1,
  }
  for (const name of [...allowed, ...denied]) write(`Documents/${name}`, sizes[name])
  await library.list({ view: 'coverage' })
  rmSync(join(home, 'Documents'), { recursive: true })
  const items = [...locations().items, ...locations({ page: 1 }).items]
  assert.equal(items.length, allowed.length + denied.length)
  for (const item of items) assert.equal(item.canCheck, allowed.includes(item.name), item.name)
})
