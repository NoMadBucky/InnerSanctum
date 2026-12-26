import assert from 'node:assert/strict'
import {
  chmodSync, existsSync, linkSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { locationLinks, reviewLinks, universe } from './universe.mjs'

const project = { accent: 'amber', start: 'assets', purpose: 'Illustrations', relations: [] }
const file = { role: 'proof', version: '2', note: '<b>Review</b>', featured: true, projects: [], relations: [] }
const edge = (to, kind = 'requires') => ({ to, kind, reason: 'Needed for print' })
const list = { action: 'list' }

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-universe-'))
  chmodSync(directory, 0o700)
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const aliases = new Set(['atlas', 'studio'])
  const image = { id: 'poster-id', alias: 'atlas', path: 'GitHub/Atlas/art.jpg', kind: 'image', type: 'image/jpeg', tooLarge: false }
  const outside = { id: 'draft-id', path: 'Documents/Proof.pdf', kind: 'document', type: 'image/png' }
  const other = { ...image, alias: 'studio', id: 'other-id', path: 'GitHub/Studio/other.jpg' }
  const entries = [image, outside, other].map((item, i) => ({ item, key: 'abc'[i].repeat(64) }))
  const library = {
    resolve: id => entries.find(entry => entry.item.id === id),
    lookup: key => entries.find(entry => entry.key === key),
  }
  const apply = input => universe(directory, input, aliases, library)
  return { directory, path: join(directory, 'universe.json'), aliases, apply, image, outside, other, entries, library }
}

test('Review projects only current covers and direct neighbors, with no private annotations or inferred chains', t => {
  const { directory, aliases, apply, image, other, outside, entries, library } = fixture(t)
  const projectCover = { ...project, cover: image.id }
  assert.equal(apply({ action: 'project', alias: 'atlas', revision: 0, display: projectCover }).status, 200)
  const connect = (a, b, revision, projects = []) => apply({ action: 'file', revision, id: a.id,
    display: { ...file, projects, relations: [edge(b.id, 'derived')] } }).status
  assert.equal(connect(image, outside, 1), 200)
  assert.equal(connect(outside, other, 2), 200)
  const review = () => reviewLinks(directory, aliases, library)
  const usage = item => review().files.find(row => row.id === item.id)
  assert.deepEqual(usage(image), { id: image.id, projects: [], cover: 'atlas' })
  assert.deepEqual(usage(outside), { id: outside.id, projects: [], related: ['atlas', 'studio'] })
  assert.deepEqual(usage(other), { id: other.id, projects: [] })
  assert.equal(connect(outside, other, 3, [edge('studio')]), 200)
  assert.deepEqual(usage(image), { id: image.id, projects: [], cover: 'atlas', related: ['studio'] })
  assert.deepEqual(usage(outside), { id: outside.id, projects: ['studio'], related: ['atlas'] })
  assert.doesNotMatch(JSON.stringify(review()), /Needed for print|<b>|derived|Proof\.pdf|[a-f0-9]{64}/)
  assert.deepEqual(locationLinks(directory, aliases, library), { revision: 4, files: [{ id: outside.id, projects: ['studio'] }] })
  aliases.delete('studio')
  assert.doesNotMatch(JSON.stringify(review()), /studio|other-id/)
  assert.deepEqual(usage(image), { id: image.id, projects: [], cover: 'atlas' })
  aliases.add('studio')
  entries[1] = { key: 'd'.repeat(64), item: { ...outside, id: 'replacement' } }
  assert.deepEqual(review(), { revision: 4, files: [{ id: image.id, projects: [], cover: 'atlas' }] })
})

test('one private revision, explicit links, current IDs and no cascading resets', t => {
  const { apply, path, image, outside, entries } = fixture(t)
  assert.deepEqual(apply(list), { status: 200, result: { revision: 0, projects: [], files: [], targets: [] } })
  assert.equal(existsSync(path), false)
  const display = { ...project, cover: image.id, relations: [edge('studio')] }
  const save = { action: 'project', alias: 'atlas', revision: 0, display, grant: 'token' }
  const { result } = apply(save)
  const reviewed = result.projects[0].reviewed
  assert.match(reviewed, /^\d{4}-\d\d-\d\d$/)
  assert.deepEqual(result, { revision: 1, projects: [{ alias: 'atlas', display, reviewed }], files: [], targets: [{ item: image }] })
  assert.deepEqual(apply(save), { status: 409 })
  const linked = { ...file, projects: [edge('atlas')], relations: [edge(image.id, 'derived')] }
  assert.equal(apply({ action: 'file', revision: 1, id: outside.id, display: linked }).status, 200)
  const own = { ...file, projects: [edge('atlas')] }
  const saved = apply({ action: 'file', revision: 2, id: image.id, display: own }).result
  assert.deepEqual(saved.files, [{ item: outside, display: linked, reviewed }, { item: image, display: own, reviewed }])
  assert.deepEqual(saved.targets, [{ item: image }])
  assert.equal(statSync(path).mode & 0o777, 0o600)
  const raw = readFileSync(path, 'utf8')
  for (const { key, item } of entries.slice(0, 2)) {
    assert.ok(raw.includes(key))
    assert.ok(!raw.includes(item.id) && !raw.includes(item.path))
    assert.ok(!JSON.stringify(saved).includes(key))
  }
  assert.doesNotMatch(raw, /grant|token/)
  image.id = 'fresh-id'
  const current = apply({ ...list, grant: 'token' }).result
  assert.equal(current.projects[0].display.cover, image.id)
  assert.equal(current.files[0].display.relations[0].to, image.id)
  assert.deepEqual(apply({ action: 'reset-file', revision: 3, id: 'poster-id' }), { status: 400 })
  const reset = apply({ action: 'reset-file', revision: 3, id: image.id, grant: 'token' }).result
  assert.deepEqual(reset.files, [current.files[0]])
  assert.deepEqual(reset.targets, [{ item: image }])
  assert.deepEqual(reset.projects, current.projects)
})

test('a replacement at the same path does not inherit metadata or overwrite the previous occurrence', t => {
  const { apply, outside, entries } = fixture(t)
  const original = entries[1]
  const first = apply({ action: 'file', revision: 0, id: outside.id, display: file }).result
  entries[1] = { key: 'd'.repeat(64), item: { ...outside, id: 'replacement' } }
  assert.deepEqual(apply(list).result.files, [])
  const display = { ...file, role: 'export', note: 'New occurrence' }
  const second = apply({ action: 'file', revision: 1, id: 'replacement', display }).result
  assert.deepEqual(second.files.map(record => record.display), [display])
  entries[1] = original
  assert.deepEqual(apply(list).result.files, first.files)
})

test('covers require current previewable project images; hidden choices survive ordinary edits', t => {
  const { directory, aliases, apply, image, other, entries } = fixture(t)
  const save = (cover, revision = 0) => ({ action: 'project', revision, alias: 'atlas', display: { ...project, cover } })
  for (const id of ['stale', other.id, image.path, entries[0].key, null]) assert.deepEqual(apply(save(id)), { status: 400 })
  for (const change of [{ type: '' }, { type: 'image/svg+xml' }, { tooLarge: true }, { kind: 'document' }, { alias: undefined }]) {
    entries[0].item = { ...image, ...change }
    assert.deepEqual(apply(save(image.id)), { status: 400 })
  }
  entries[0].item = image
  assert.equal(apply(save(image.id)).status, 200)
  entries[0].item = { ...image, tooLarge: true }
  const fallback = apply(list).result
  assert.equal(fallback.projects[0].display.cover, '')
  assert.deepEqual(fallback.targets, [])
  const offline = input => universe(directory, input, aliases)
  assert.equal(offline(save('', 1)).result.projects[0].display.cover, '')
  entries[0].item = image
  assert.equal(apply(list).result.projects[0].display.cover, image.id)
  const replacement = { ...image, id: 'replacement' }
  entries[0].item = { ...image, type: 'image/svg+xml' }
  entries.push({ item: replacement, key: 'd'.repeat(64) })
  assert.equal(apply(save(replacement.id, 2)).result.projects[0].display.cover, replacement.id)
  assert.equal(offline({ ...save('', 3), clearCover: true }).status, 200)
  assert.equal(apply(list).result.projects[0].display.cover, '')
  assert.deepEqual(apply(list).result.targets, [])
})

test('unavailable aliases and files hide records and edges, and partial edits cannot drop them', t => {
  const { apply, aliases, outside, other, entries } = fixture(t)
  const saveProject = { action: 'project', alias: 'atlas', display: project }
  const saveFile = { action: 'file', id: outside.id, display: file }
  assert.equal(apply({ ...saveProject, revision: 0, display: { ...project, relations: [edge('studio')] } }).status, 200)
  assert.equal(apply({ ...saveProject, revision: 1, alias: 'studio' }).status, 200)
  const display = { ...file, projects: [edge('studio')], relations: [edge(other.id, 'companion')] }
  assert.equal(apply({ ...saveFile, revision: 2, display }).status, 200)
  const full = apply({ ...saveFile, revision: 3, id: other.id }).result
  aliases.delete('studio')
  const visible = apply(list).result
  assert.deepEqual(visible.projects, [{ ...full.projects[0], display: { ...project, cover: '' } }])
  assert.deepEqual(visible.files, [{ ...full.files[0], display: file }])
  assert.deepEqual(visible.targets, [])
  assert.deepEqual(apply({ ...saveProject, revision: 4 }), { status: 409 })
  assert.deepEqual(apply({ ...saveFile, revision: 4 }), { status: 409 })
  assert.deepEqual(apply({ ...saveFile, revision: 4, id: other.id }), { status: 400 })
  aliases.add('studio')
  assert.deepEqual(apply(list).result, full)
  const missing = entries.pop()
  assert.deepEqual(apply({ ...saveFile, revision: 4 }), { status: 409 })
  assert.deepEqual(apply({ ...saveFile, revision: 4, display }), { status: 400 })
  assert.equal(apply({ action: 'reset-file', id: outside.id, revision: 4 }).status, 200)
  aliases.delete('studio')
  assert.equal(apply({ action: 'reset-project', alias: 'atlas', revision: 5 }).status, 200)
  entries.push(missing)
  aliases.add('studio')
  const restored = apply(list).result
  assert.deepEqual(restored.files, [full.files[1]])
  assert.deepEqual(restored.projects, [full.projects[1]])
})

test('strict request, display and link schemas reject invalid changes before writing', t => {
  const { apply, path, image, outside, aliases, entries } = fixture(t)
  const p = { action: 'project', revision: 0, alias: 'atlas', display: project }
  const f = { action: 'file', revision: 0, id: outside.id, display: file }
  const related = edge(image.id, 'references')
  const many = Array.from({ length: 9 }, (_, i) => edge(`project-${i}`))
  for (const { to } of many) aliases.add(to)
  const reject = input => assert.deepEqual(apply(input), { status: 400 })
  for (const input of [null, [], {}, { ...list, revision: 0 }, { ...p, revision: -1 }, { ...p, alias: 'unknown' },
    { ...p, clearCover: 'true' }, { ...p, reviewed: '2024-01-01' }, { ...p, action: 'reset-project' },
    { ...f, action: 'reset-file' }, { ...f, id: entries[1].key }, { ...f, path: outside.path }, { ...f, clearCover: true },
    { ...f, display: null }, { ...f, id: 'stale' }, { ...f, grant: {} }]) reject(input)
  for (const change of [{ accent: 'url(https://example.org)' }, { start: 'open' }, { command: 'run' }, { clearCover: true },
    { purpose: 'x'.repeat(321) }, { relations: [edge('atlas')] }, { relations: [edge('unknown')] }, { relations: many },
    { relations: [edge('studio'), edge('studio', 'uses')] }, { relations: [edge('studio', 'references')] }]) {
    reject({ ...p, display: { ...project, ...change } })
  }
  for (const change of [{ url: 'https://example.org' }, { role: 'admin' }, { featured: 1 }, { version: 'x'.repeat(65) },
    { note: 'x'.repeat(321) }, { projects: many }, { projects: [edge('studio', 'related')] }, { projects: [edge('missing')] },
    { relations: null }, { relations: [related, related] }, { relations: [edge(outside.id, 'revision')] },
    { relations: [edge('stale', 'derived')] }, { relations: [edge(image.id)] }, { relations: [{ ...related, extra: 1 }] },
    { relations: [{ ...related, reason: '  ' }] }, { relations: [{ ...related, reason: 'x'.repeat(241) }] }]) {
    reject({ ...f, display: { ...file, ...change } })
  }
  assert.equal(existsSync(path), false)
  assert.equal(apply({ ...f, display: { ...file, projects: many.slice(0, 8), note: 'x'.repeat(320) } }).status, 200)
})

test('unsafe, corrupt, oversized or unsupported stores are never overwritten', t => {
  const { apply, directory, path } = fixture(t)
  const save = { action: 'project', revision: 0, alias: 'atlas', display: project }
  const record = { alias: 'atlas', reviewed: '2024-02-29', display: project }
  const data = { version: 1, revision: 0, projects: [record], files: [] }
  const reject = () => {
    assert.deepEqual(apply(list), { status: 503 })
    assert.deepEqual(apply(save), { status: 503 })
  }
  for (const raw of ['broken', 'null', JSON.stringify(data).padEnd(2_000_001), ...[
    { version: 2 }, { grant: 'secret' }, { revision: 0.5 }, { projects: [record, record] },
    { projects: [{ ...record, reviewed: '2025-02-29' }] }, { projects: [{ ...record, path: 'file' }] },
    { projects: [{ ...record, display: { ...project, cover: 'ephemeral-id' } }] },
    { files: [{ key: 'short', reviewed: record.reviewed, display: file }] },
    { files: [{ key: 'a'.repeat(64), reviewed: record.reviewed, display: { ...file, relations: [edge('id', 'derived')] } }] },
  ].map(change => JSON.stringify({ ...data, ...change }))]) {
    writeFileSync(path, raw, { mode: 0o600 })
    reject()
    assert.equal(readFileSync(path, 'utf8'), raw)
  }
  writeFileSync(path, JSON.stringify(data))
  chmodSync(path, 0o644)
  reject()
  chmodSync(path, 0o600)
  chmodSync(directory, 0o755)
  reject()
  chmodSync(directory, 0o700)
  rmSync(path)
  const source = join(directory, 'other')
  writeFileSync(source, JSON.stringify(data), { mode: 0o600 })
  for (const link of [symlinkSync, linkSync]) {
    link(source, path)
    reject()
    rmSync(path)
  }
  assert.equal(readFileSync(source, 'utf8'), JSON.stringify(data))
})

test('hidden records count toward file and UTF-8 byte limits without being pruned', t => {
  const { apply, path, outside, aliases } = fixture(t)
  const save = { action: 'file', id: outside.id, revision: 0, display: file }
  function full(count, display) {
    const files = Array.from({ length: count }, (_, i) => ({
      key: i.toString(16).padStart(64, '0'), reviewed: '2025-01-12', display,
    }))
    const raw = JSON.stringify({ version: 1, revision: 0, projects: [], files })
    writeFileSync(path, raw, { mode: 0o600 })
    assert.deepEqual(apply(list).result.files, [])
    assert.deepEqual(apply({ ...save, display }), { status: 422 })
    assert.equal(readFileSync(path, 'utf8'), raw)
  }
  full(256, file)
  const projects = Array.from({ length: 8 }, (_, i) => ({ ...edge(`project-${i}`.padEnd(64, 'a')), reason: '界'.repeat(240) }))
  for (const { to } of projects) aliases.add(to)
  const display = { ...file, note: '界'.repeat(320), version: '界'.repeat(64), projects, role: 'reference' }
  const size = Buffer.byteLength(JSON.stringify({ key: '0'.repeat(64), reviewed: '2025-01-12', display })) + 1
  const count = Math.floor((2_000_000 - 100) / size)
  assert.ok(count < 256)
  full(count, display)
})
