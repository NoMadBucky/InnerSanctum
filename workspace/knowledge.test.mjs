import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { knowledgeSource, knowledgeTarget } from './knowledge.mjs'
import { indexConcepts, neighborhood } from './public/knowledge.js'
import { exampleGraph } from './public/knowledge-example.js'

test('Knowledge graph: Personal requires its own private read permission and explicit listener scope', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-knowledge-access-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const reader = knowledgeSource(directory)
  const permission = { adoption: '6'.repeat(64), personal: 'read', access: 'local' }
  const set = (name, data) => writeFileSync(join(directory, name), JSON.stringify(data), { mode: 0o600 })
  set('task-access.json', permission)
  assert.equal(reader.available(false), false)
  assert.equal(await reader(new AbortController().signal, false), undefined)
  for (const settings of [null, {}, { ...permission, personal: 'write' }, { ...permission, adoption: null },
    { ...permission, access: 'remote' }, { ...permission, adoption: 'wrong' }]) {
    set('knowledge-access.json', settings)
    assert.equal(reader.available(false), false)
    assert.equal(reader.available(true), false)
  }
  // Check permission changes only. A positive permission never triggers a read.
  const canonical = join(import.meta.dirname, '..') === join(homedir(), 'GitHub/InnerSanctum')
  set('knowledge-access.json', permission)
  assert.equal(reader.available(false), canonical)
  assert.equal(reader.available(true), false)
  set('knowledge-access.json', { ...permission, access: 'both' })
  assert.equal(reader.available(true), canonical)
  const setting = join(directory, 'knowledge-access.json')
  chmodSync(setting, 0o644)
  assert.equal(reader.available(false), false)
  rmSync(setting)
  symlinkSync(join(directory, 'task-access.json'), setting)
  assert.equal(reader.available(false), false)
  rmSync(setting)
  set('knowledge-access.json', null)
  assert.equal(reader.available(true), false)
})

test('Knowledge graph: a pinned archive requires its own grant within the Personal listener scope', t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-archive-access-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const personal = { personal: 'read', access: 'both', adoption: 'a'.repeat(64) }
  const archive = { ...personal, access: 'local', snapshot: '2025-05-08', sha256: 'b'.repeat(64) }
  const save = (name, data) => writeFileSync(join(directory, name), JSON.stringify(data), { mode: 0o600 })
  const grant = input => save('knowledge-archive-access.json', input)
  const target = remote => knowledgeTarget(directory, remote, directory)
  const root = 'Family History/Knowledge archive - 2025-05-08'
  grant(archive)
  assert.equal(target(false), undefined)
  save('knowledge-access.json', personal)
  assert.equal(target(), undefined)
  const local = target(false)
  const base = target(true)
  assert.deepEqual(local, [...base, '--archive', join(directory, root),
    '--expect-archive', archive.sha256])
  for (const invalid of [{ snapshot: '' }, { snapshot: '../other' }, { snapshot: '2025-02-29' }, { sha256: '' },
    { adoption: 'f'.repeat(64) }, { personal: 'write' }, { access: 'remote' }]) {
    grant({ ...archive, ...invalid })
    assert.deepEqual(target(false), base)
    assert.deepEqual(target(true), base)
  }
  grant({ ...archive, access: 'both' })
  assert.deepEqual(target(true), base)
  mkdirSync(join(directory, root), { recursive: true, mode: 0o700 })
  const seal = { snapshot: archive.snapshot, sha256: archive.sha256, localOnly: false }
  const file = join(root, 'SEALED.json')
  for (const patch of [{ localOnly: true }, { localOnly: undefined }, { localOnly: 0 },
    { snapshot: '2025-05-07' }, { sha256: 'c'.repeat(64) }]) {
    save(file, { ...seal, ...patch })
    assert.deepEqual(target(true), base)
    assert.deepEqual(target(false), local)
  }
  save(file, seal)
  assert.deepEqual(target(true), local)
  chmodSync(join(directory, file), 0o644)
  assert.deepEqual(target(true), base)
  chmodSync(join(directory, file), 0o600)
  save('knowledge-access.json', { ...personal, access: 'local' })
  assert.equal(target(true), undefined)
  chmodSync(join(directory, 'knowledge-archive-access.json'), 0o644)
  assert.deepEqual(target(false), base)
})

test('Knowledge graph: a separate Personal index serves both origins without selecting the mixed archive', t => {
  const home = mkdtempSync(join(tmpdir(), 'sanctum-personal-index-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const settings = join(home, 'Settings')
  const day = '2025-05-08', name = `Knowledge archive - ${day}`
  const mixed = join(home, 'Family History', name)
  const index = join(home, 'Family History', 'Personal graph indexes.noindex', name)
  for (const dir of [settings, mixed, index]) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const save = (path, data) => writeFileSync(path, JSON.stringify(data), { mode: 0o600 })
  const sourceSha256 = '3'.repeat(64), sha256 = '4'.repeat(64)
  const personal = { personal: 'read', access: 'both', adoption: '5'.repeat(64) }
  const grant = { ...personal, index: 'personal-graph-v1', snapshot: day, sha256, sourceSha256 }
  const setGrant = patch => save(join(settings, 'knowledge-archive-access.json'), { ...grant, ...patch })
  const setSeal = patch => save(join(index, 'SEALED.json'), {
    format: grant.index, snapshot: day, localOnly: false, sourceSha256, sha256, ...patch,
  })
  const target = remote => knowledgeTarget(settings, remote, home)
  save(join(settings, 'knowledge-access.json'), personal)
  const base = target(false)
  const full = [...base, '--archive', index, '--expect-archive', sha256]
  save(join(mixed, 'SEALED.json'), { snapshot: day, localOnly: true, sha256: sourceSha256 })
  setGrant()
  assert.deepEqual(target(false), base)
  assert.deepEqual(target(true), base)
  setSeal()
  assert.deepEqual(target(false), full)
  assert.deepEqual(target(true), full)
  for (const patch of [{ format: 'other' }, { localOnly: 0 }, { snapshot: '2025-02-01' },
    { sourceSha256: sha256 }, { sha256: sourceSha256 }]) {
    setSeal(patch)
    assert.deepEqual(target(false), base)
    assert.deepEqual(target(true), base)
  }
  setSeal({ localOnly: true })
  assert.deepEqual(target(false), full)
  assert.deepEqual(target(true), base)
  setSeal()
  for (const patch of [{ index: 'other' }, { index: undefined }, { sourceSha256: undefined }, { sourceSha256: sha256 }]) {
    setGrant(patch)
    assert.deepEqual(target(false), base)
    assert.deepEqual(target(true), base)
  }
  setGrant({ access: 'local' })
  assert.deepEqual(target(false), full)
  assert.deepEqual(target(true), base)
  rmSync(join(settings, 'knowledge-archive-access.json'))
  assert.deepEqual(target(false), base)
  assert.deepEqual(target(true), base)
})

test('Knowledge graph: searchable archive metadata augments the original concept without a second path', () => {
  const record = { id: 'o1111111111111111', title: 'Orchard', aliases: ['Pommier'], source: 'Obsidian',
    group: 'Trees', tags: ['blossoms'], kind: 'Note', date: '2024-04-16', journal: true }
  const data = { archive: { date: '2025-05-08' }, nodes: [
    { id: 'notes/7643210', type: 'Book', title: 'Pomology', tags: ['garden'], archive: record },
    { id: 'archive:2025-05-08:p7', type: 'Notion', title: 'Orchard', virtual: true, tags: [],
      archive: { id: 'p7', source: 'Notion', group: 'Farm', kind: 'CSV row' } },
  ], links: [] }
  const model = indexConcepts(data)
  assert.equal(model.nodes.length, 2)
  const book = model.byId.get('notes/7643210')
  for (const word of ['o1111111111111111', 'orchard', 'pommier', 'obsidian', 'trees', 'blossoms', 'note',
    '2024-04-16', 'journal', 'pomology', 'book', 'garden', '/notes/7643210.md']) assert.ok(book.search.includes(word))
  const row = model.byId.get('archive:2025-05-08:p7')
  assert.match(row.search, /csv row/)
  assert.doesNotMatch(row.search, /\.md/)
})

test('Knowledge graph: private offline export escapes untrusted fields and refuses replacement', t => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sanctum-offline-index-')))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const parent = join(home, 'Family History')
  const root = join(parent, 'Knowledge archive - 2025-05-08')
  mkdirSync(root, { mode: 0o700, recursive: true })
  const data = { archive: { root: 'root', date: '2025-05-08' },
    nodes: [{ id: 'root', title: '</script><img src=x> & maple' }], links: [] }
  const save = input => spawnSync(process.execPath, [join(import.meta.dirname, 'knowledge-archive.mjs')],
    { input: JSON.stringify(input), env: { HOME: home }, encoding: 'utf8' })
  const digest = bytes => createHash('sha256').update(bytes).digest('hex')
  const reader = join(root, 'Start here.html')
  const source = '<title>Local reader</title>'
  const manifest = `${digest(source)}  Start here.html\n`
  writeFileSync(join(root, 'SHA256SUMS.txt'), manifest, { mode: 0o600 })
  writeFileSync(join(root, 'SEALED.json'), JSON.stringify({ snapshot: data.archive.date, sha256: digest(manifest) }), { mode: 0o600 })
  assert.equal(save(data).status, 1)
  writeFileSync(reader, 'changed', { mode: 0o600 })
  assert.equal(save(data).status, 1)
  writeFileSync(reader, source)
  chmodSync(reader, 0o644)
  assert.equal(save(data).status, 1)
  chmodSync(reader, 0o600)
  const result = save(data)
  assert.equal(result.status, 0, result.stderr)
  const file = join(parent, 'Personal knowledge graph - 2025-05-08.noindex', 'Start here.html')
  assert.equal(result.stdout.trim(), file)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(statSync(join(file, '..')).mode & 0o777, 0o700)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /<\/script><img src=x>/)
  assert.deepEqual(JSON.parse(html.match(/id="saved-graph">(.*?)<\/script>/s)[1]), data)
  assert.equal(save(data).status, 1)
  assert.equal(save({ ...data, archive: { date: '../elsewhere' } }).status, 1)
  assert.equal(readFileSync(file, 'utf8'), html)
})

test('Knowledge graph: all fictional strands connect real endpoints without asserting duplicate pairs', () => {
  const data = exampleGraph(), model = indexConcepts(data)
  assert.equal(model.nodes.length, data.nodes.length)
  assert.equal(model.edges.length, data.links.length)
  assert.equal(new Set(data.links.map(e => JSON.stringify([e.source, e.target]))).size, data.links.length)
  assert.ok(model.nodes.some(node => !node.neighbors.size))
  assert.deepEqual(exampleGraph(), data)
})

const point = id => ({ id: String(id), title: `Point ${id}`, type: 'Note', tags: [] })
const edge = (source, target) => ({ source: String(source), target: String(target), via: ['Markdown'] })
test('Knowledge graph: matching display names retain distinct OKF paths and links', () => {
  const nodes = ['A', 'B', 'C'].map(id => ({ ...point(id), title: 'Reef chart' }))
  const model = indexConcepts({ nodes: [point('sea'), ...nodes], links: [edge('sea', 'A'), edge('B', 'sea')] })
  const sea = model.byId.get('sea')
  assert.equal(sea.outgoing[0].node.id, 'A')
  assert.equal(sea.incoming[0].node.id, 'B')
  assert.equal(model.byId.get('C').neighbors.size, 0)
  assert.equal(model.nodes.filter(node => node.duplicateTitle).length, 3)
})

test('Knowledge graph: hop traversal follows both directions and retains only edges inside the view', () => {
  const model = indexConcepts({ nodes: [1, 2, 3, 4, 5, 6].map(point),
    links: [edge(1, 2), edge(3, 1), edge(2, 3), edge(3, 4), edge(4, 5), edge(9, 1)] })
  const current = model.byId.get('1')
  assert.deepEqual(current.incoming.map(entry => entry.node.id), ['3'])
  assert.deepEqual(current.outgoing.map(entry => entry.node.id), ['2'])
  const near = neighborhood(model, current, 1), far = neighborhood(model, current, 2)
  assert.deepEqual(near.nodes.map(node => node.id).sort(), ['1', '2', '3'])
  assert.equal(near.links.length, 3)
  assert.deepEqual(far.nodes.map(node => node.id).sort(), ['1', '2', '3', '4'])
  assert.equal(far.links.length, 4)
  assert.equal(neighborhood(model, current, 0).nodes.length, 6)
})

test('Knowledge graph: drawing limits preserve the current concept, full index and complete connection lists', () => {
  const nodes = Array.from({ length: 1601 }, (_, i) => point(i))
  const links = []
  for (let i = 1; i <= 1600; i++) {
    for (let j = 1; j <= 5; j++) links.push(edge(i, (i + j) % 1600 + 1))
    links.push(edge(0, i))
  }
  const model = indexConcepts({ nodes, links })
  const view = neighborhood(model, model.byId.get('0'), 0)
  assert.equal(view.limited, true)
  assert.equal(view.nodes.length, 1500)
  assert.equal(view.links.length, 3000)
  assert.equal(view.links.filter(link => link.from.id === '0').length, 1499)
  assert.equal(model.nodes.length, 1601)
  assert.equal(model.byId.get('0').outgoing.length, 1600)
  assert.equal(neighborhood(model, model.byId.get('1600'), 0).nodes[0].id, '1600')
})
