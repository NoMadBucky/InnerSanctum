import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import { test } from 'node:test'
import { canCheck, checkPhoto, describePhoto, mediaURL, pickedPhoto, preparePhoto, reconnectCandidates } from './public/photo-files.js'

const mib = 1024 * 1024
const sample = (name, webkitRelativePath = '') =>
  Object.assign(new File(['abc'], name, { lastModified: 123 }), { webkitRelativePath })

test('picker preserves the selected file and relative path with a fresh ID per occurrence', () => {
  const file = sample('雪.JPG', 'Album/Day 1/雪.JPG')
  const item = pickedPhoto(file)
  assert.equal(item.file, file)
  assert.equal(item.path, file.webkitRelativePath)
  assert.equal(item.name, file.name)
  assert.equal(item.size, 3)
  assert.equal(item.modified, 123)
  assert.notEqual(item.id, pickedPhoto(file).id)
  assert.equal(pickedPhoto(sample('single.jpg')).path, 'single.jpg')
})

test('picker skips hidden entries, protected stores, packages and mismatched filenames', () => {
  for (const dir of ['.hidden', 'Album/okf', 'SourceFiles', 'Library.PhotosLibrary', 'Cache.lrdata', 'Tool.app']) {
    assert.equal(pickedPhoto(sample('a.jpg', `${dir}/a.jpg`)), undefined, dir)
  }
  assert.equal(pickedPhoto(sample('.cover.jpg')), undefined)
  assert.equal(pickedPhoto(sample('a.jpg', 'Album/b.jpg')), undefined)
  for (const path of ['Album/../a.jpg', '/a.jpg', 'Album//a.jpg', 'a:b/a.jpg', 'a\\b/a.jpg']) {
    assert.equal(pickedPhoto(sample('a.jpg', path)), undefined)
  }
})

test('reconnection only considers unique paths, sizes and eligible saved digests', () => {
  const item = pickedPhoto(sample('a.jpg', 'Roll/a.jpg'))
  const record = { ...item, file: undefined, sha256: 'ab'.repeat(32) }
  assert.deepEqual(reconnectCandidates([record], [item]), [{ record, item }])
  for (const patch of [{ path: 'roll/a.jpg' }, { size: 4 }, { sha256: undefined }, { file: item.file }]) {
    assert.deepEqual(reconnectCandidates([{ ...record, ...patch }], [item]), [])
  }
  assert.deepEqual(reconnectCandidates([record, { ...record }], [item]), [])
  assert.deepEqual(reconnectCandidates([record], [item, { ...item }]), [])
})

test('the final extension determines the media kind and playback MIME type', () => {
  for (const [name, kind, mime] of [
    ['a.JpG', 'photo', 'image/jpeg'], ['a.heic', 'photo', 'image/heic'],
    ['a.MOV', 'video', 'video/quicktime'], ['a.m4v', 'video', 'video/mp4'],
    ['a.NEF', 'raw', ''], ['b.gpr', 'raw', ''], ['a.nef.XMP', 'sidecar', ''], ['a.jpg.txt', 'other', ''], ['a', 'other', ''],
    ['a.afphoto', 'still', ''], ['b.Procreate', 'still', ''], ['pic.psb', 'still', ''], ['a.svgz', 'still', ''],
    ['Art.aI', 'still', ''], ['Illustration.afdesign', 'still', ''], ['Cover.EPS', 'still', ''],
    ['Scene.blend', 'other', ''], ['Document.pdf', 'other', ''], ['Book.indd', 'other', ''],
  ]) {
    const item = describePhoto(new File([], name, { type: 'image/png' }))
    assert.deepEqual([item.kind, item.mime, item.video], [kind, mime, kind === 'video'], name)
  }
})

test('byte check returns the exact SHA-256 of all original bytes and rejects a changed length', async () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i)
  const item = pickedPhoto(new File([bytes], 'frame.raw'))
  const { signal } = new AbortController()
  assert.equal(await checkPhoto(item, signal), '40aff2e9d2d8922e47afd4648e6967497158785fbd1da870e7110266bf944880')
  await assert.rejects(checkPhoto({ ...item, size: 257 }, signal), /File changed/)
})

test('cancellation prevents a read or discards an in-flight byte check', async t => {
  const item = pickedPhoto(sample('frame.jpg'))
  const read = t.mock.method(item.file, 'arrayBuffer')
  await assert.rejects(checkPhoto(item, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(read.mock.callCount(), 0)
  const job = new AbortController()
  const checking = checkPhoto(item, job.signal)
  job.abort()
  await assert.rejects(checking, { name: 'AbortError' })
  assert.equal(read.mock.callCount(), 1)
})

test('byte checks include 32 MiB but skip larger, empty, unsupported, detached and checked items without reading', async t => {
  const item = pickedPhoto(sample('clip.mov'))
  const read = t.mock.method(item.file, 'arrayBuffer')
  assert.equal(canCheck({ ...item, size: 32 * mib }), true)
  for (const fields of [{ size: 32 * mib + 1 }, { size: 0 }, { kind: 'other' }, { file: null }, { sha256: 'ab'.repeat(32) }]) {
    const skipped = { ...item, ...fields }
    assert.equal(canCheck(skipped), false)
    assert.equal(await checkPhoto(skipped, new AbortController().signal), undefined)
  }
  assert.equal(read.mock.callCount(), 0)
})

test('preparation lists empty files, unknown formats and companions without reading them', async t => {
  for (const file of [new File([], 'empty.jpg'), sample('notes.txt'), sample('frame.xmp'), sample('art.svg'),
    sample('master.PSB'), sample('Artwork.ai'), sample('Layout.fig'), sample('Illustration.eps')]) {
    const slice = t.mock.method(file, 'slice')
    const read = t.mock.method(file, 'arrayBuffer')
    const item = pickedPhoto(file)
    await preparePhoto(item, new AbortController().signal)
    assert.ok(item.issue, file.name)
    assert.equal(item.blob, undefined)
    assert.equal(slice.mock.callCount(), 0)
    assert.equal(read.mock.callCount(), 0)
  }
})

test('RAW and images over 64 MiB stay available for review without a preview blob', async () => {
  for (const item of [pickedPhoto(sample('a.dng')), { ...pickedPhoto(sample('a.png')), size: 64 * mib + 1 }]) {
    await preparePhoto(item, new AbortController().signal)
    assert.match(item.issue, /native viewer/)
    assert.equal(item.blob, undefined)
  }
})

test('media URLs resolve locally until abort, which revokes every URL and prevents new ones', async () => {
  const job = new AbortController()
  const file = sample('frame.jpg')
  const urls = [mediaURL(file, job.signal), mediaURL(file, job.signal)]
  for (const url of urls) assert.equal(await resolveObjectURL(url).text(), 'abc')
  job.abort()
  for (const url of urls) assert.equal(resolveObjectURL(url), undefined)
  assert.throws(() => mediaURL(file, job.signal), { name: 'AbortError' })
})
