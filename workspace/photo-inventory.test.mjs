import assert from 'node:assert/strict'
import { test } from 'node:test'
import { photoMatches, readPhotoInventory as read, writePhotoInventory as write } from './public/photo-inventory.js'

const added = '2026-12-23T12:00:00.000Z'
const hash = 'ab'.repeat(32)
const item = (path = 'test.jpg', fields = {}) => ({
  id: crypto.randomUUID(), name: path.split('/').at(-1), path, size: 42, modified: null,
  meta: { date: '2026-12-22' }, favorite: false, ...fields,
})
const source = (items = [item()], kind = 'files') => ({
  id: crypto.randomUUID(), label: 'Test', kind, added, items,
})
const rows = text => text.trimEnd().split('\n').map(line => JSON.parse(line))
const jsonl = records => records.map(row => JSON.stringify(row)).join('\n')

test('ordered snapshot round trip preserves occurrences and only the permitted fields', () => {
  const first = item('Album/雪 📷.JPG', {
    modified: 0, favorite: true, sha256: hash,
    meta: { date: '2024-02-29', time: '12:34:56', offset: '-05:00', camera: 'Test',
      lens: '24mm f/2.8', width: 640, height: 480, orientation: 6 },
  })
  const local = [source([first, item(first.path)], 'folder'), source(), source([item('clip.mov')], 'example')]
  const input = structuredClone(local)
  const privateFields = { url: 'https://private.invalid', thumbnail: 'data:private', dsmId: 'private',
    file: { toJSON() { throw new Error('file accessed') } }, verified: true }
  Object.assign(input[0], privateFields)
  Object.assign(input[0].items[0], privateFields)
  input[0].items[0].meta.gps = { latitude: 1, longitude: 2 }
  input.splice(1, 0, { kind: 'synology', label: 'private', get items() { throw new Error('NAS accessed') } })
  const result = write(input)
  assert.doesNotMatch(result, /private|gps|verified|synology/)
  assert.deepEqual(read(result), local)
  assert.deepEqual(read(write([input[1]])), [])
  const records = rows(result)
  assert.deepEqual(records.map(r => r.type), ['snapshot', 'source', 'item', 'item', 'source', 'item', 'source', 'item'])
  const [header] = records
  assert.equal(header.sourceCount, 3)
  assert.equal(header.itemCount, 4)
  assert.equal(records[1].itemCount, 2)
  assert.notEqual(header.snapshotId, rows(write(local))[0].snapshotId)
  for (const row of records) {
    assert.equal(row.version, 1)
    assert.equal(row.snapshotId, header.snapshotId)
    assert.equal(row.observedAt, header.observedAt)
    Object.assign(row, { verified: true, file: {}, url: 'blob:private', dsmId: 123 })
    if (row.meta) row.meta.gps = [1, 2]
  }
  assert.deepEqual(read(jsonl(records).replaceAll('\n', '\r\n')), local)
})

test('rejects invalid fields on both export and import', () => {
  function invalid(sourcePatch, itemPatch) {
    const s = source()
    const records = rows(write([s]))
    Object.assign(s, sourcePatch)
    Object.assign(s.items[0], itemPatch)
    Object.assign(records[1], sourcePatch)
    Object.assign(records[2], itemPatch)
    assert.throws(() => write([s]))
    assert.throws(() => read(jsonl(records)))
  }
  for (const patch of [{ id: 'abc' }, { label: [] }, { label: 'a'.repeat(81) }, { kind: 'remote' }, { label: 'https://example.invalid' },
    { added: '2026-02-29T00:00:00Z' }, { added: '2026-12-23' }]) invalid(patch)
  for (const patch of [{ id: 3 }, { name: 'other.jpg' }, { path: 'a/test.jpg' }, { size: -1 },
    { size: 2 ** 53 }, { modified: '0' }, { modified: 1.5 }, { favorite: 1 }, { sha256: hash.toUpperCase() },
    { sha256: [hash] }, { meta: null }, { meta: [] }, { meta: { camera: {} } }, { meta: { orientation: 9 } },
    { meta: { width: 0 } }, { meta: { height: '480' } }, { meta: { lens: 'blob:secret' } },
    { meta: { date: '2026-02-29' } }, { meta: { date: 'today' } }, { meta: { time: '23:59:00' } },
    { meta: { date: '2026-01-01', time: '24:00:00' } }, { meta: { offset: '-17:00' } }]) invalid({}, patch)
  for (const path of ['/test.jpg', './test.jpg', 'a/../test.jpg', 'a//test.jpg', 'a/./test.jpg',
    'C:/test.jpg', 'a\\test.jpg', 'file:///test.jpg', 'a/\0test.jpg', 'a/\ntest.jpg', 'a/', 'a/..']) {
    invalid({ kind: 'folder' }, { path, name: path.split('/').at(-1) })
  }
  assert.throws(() => write([source([])]))
  assert.throws(() => write(null))
})

test('rejects mixed, incomplete, duplicate and inconsistent records', () => {
  const a = source([item(), item()])
  const b = source()
  const records = rows(write([a, b]))
  for (const [index, patch] of [
    [0, { version: 2 }], [0, { observedAt: 'today' }], [0, { sourceCount: 1 }], [0, { itemCount: 2 }],
    [1, { itemCount: 0 }], [1, { itemCount: 1 }], [1, { kind: 'synology' }], [2, { snapshotId: crypto.randomUUID() }],
    [2, { sourceId: b.id }], [2, { observedAt: '2000-01-01T00:00:00Z' }], [2, { type: 'source' }], [3, { version: '1' }],
    [3, { id: a.items[0].id.toUpperCase() }], [4, { id: a.id }], [5, { id: b.id }],
  ]) {
    const broken = structuredClone(records)
    Object.assign(broken[index], patch)
    assert.throws(() => read(jsonl(broken)))
  }
  for (const bad of [null, '', '{}', '[]', '{', jsonl(records.slice(0, -1)), jsonl(records.slice(0, -2)),
    jsonl(records) + '\n\n', jsonl([...records, records[5]])]) assert.throws(() => read(bad))
  assert.throws(() => write([a, a]))
  assert.throws(() => write([a, source([a.items[0]])]))
})

test('limits apply to the whole snapshot and count UTF-8 bytes', () => {
  const batch = Array.from({ length: 500 }, () => source())
  assert.deepEqual(read(write(batch)), batch)
  assert.throws(() => write([...batch, source()]))
  batch[0].items.push(item())
  assert.throws(() => write(batch))
  const s = source()
  const records = rows(write([s]))
  records[1].extra = 'é'.repeat(4 * 1024 * 1024)
  const long = '長'.repeat(500)
  const big = () => item(`${(long + '/').repeat(7)}${long}`, { meta: { camera: long, lens: long } })
  assert.throws(() => write([source(Array.from({ length: 500 }, big), 'folder')]), /8 MiB/)
  assert.throws(() => read(jsonl(records)), /8 MiB/)
})

test('digest matches retain all positive-size copies; stems stay within a source and directory', () => {
  const copy = name => item(name, { sha256: hash })
  const raw = copy('a/IMG_1.CR3')
  const jpeg = item('a/img_1.jpg', { size: 43, sha256: hash })
  const sidecar = item('a/IMG_1.cr3.XMP')
  const second = copy('b/IMG_1.CR3')
  const third = copy('a/IMG_1.JPG')
  const live = item('a/live.1.HEIC')
  const movie = item('a/LIVE.1.mov')
  const liveSidecar = item('a/live.1.xmp')
  const empty = name => item(name, { size: 0, sha256: hash })
  const { identical, related } = photoMatches([
    source([raw, jpeg, sidecar, second, live, movie, liveSidecar, empty('a/one'), empty('a/two')], 'folder'),
    source([third, item('a/unrelated.jpg')], 'folder'), source([copy('a/IMG_1.png')], 'synology'),
  ])
  assert.deepEqual(identical, new Map([[raw.id, [second, third]], [second.id, [raw, third]], [third.id, [raw, second]]]))
  assert.equal(identical.get(raw.id)[0], second)
  assert.deepEqual(related, new Map([[raw.id, [jpeg, sidecar]], [jpeg.id, [raw, sidecar]],
    [sidecar.id, [raw, jpeg]], [live.id, [movie, liveSidecar]], [movie.id, [live, liveSidecar]],
    [liveSidecar.id, [live, movie]]]))
})

test('editor recipes appended to the complete filename stay with the local working copy', () => {
  const master = item('Trip/one.DNG')
  const recipes = ['arp', 'pp3', 'acr', 'redlamp', 'rrdata', 'xmp'].map(ext => item(`${master.path}.${ext}`))
  const { related } = photoMatches([source([master, ...recipes, item('Elsewhere/one.dng')], 'folder')])
  assert.deepEqual(related.get(master.id), recipes)
})
