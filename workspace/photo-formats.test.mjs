import assert from 'node:assert/strict'
import { test } from 'node:test'
import { immichFormats, immichVersion } from './public/photo-formats.js'

const items = (...names) => names.map(name => ({ name }))

test('reports only nonempty groups in a stable order and counts final extensions case-insensitively', () => {
  assert.equal(immichVersion, '4.0.1')
  assert.deepEqual(immichFormats([]), [])
  const input = items('a.jpg.XmP', 'clip.MOV', 'a.PNG', 'scan.TiF', 'a.JpG', 'b.jpg', 'b.hif', 'a.dng', 'clip.mov.bak')
  const report = immichFormats(input)
  assert.deepEqual(immichFormats(input.toReversed()), report)
  assert.deepEqual(report.map(({ kind, count, formats }) => [kind, count, formats]), [
    ['media', 3, 'JPG × 2 · PNG × 1'],
    ['media', 1, 'DNG × 1'],
    ['media', 1, 'HIF × 1'],
    ['media', 1, 'TIF × 1'],
    ['media', 1, 'MOV × 1'],
    ['sidecar', 1, 'XMP × 1'],
    ['outside', 1, 'BAK × 1'],
  ])
  assert.equal(new Set(report.map(group => group.title)).size, 7)
})

test('listed media get guidance for the relevant trial import', () => {
  for (const [extensions, guidance] of [
    ['avif bmp gif insp jfif jp2 jpe jpeg jpg jxl mpo png svg webp', /orientation/],
    ['3fr ari arw cap cin cr2 cr3 crw dcr dng erf fff iiq k25 kdc mrw nef nrw orf ori pef raf raw rw2 rwl sr2 srf srw x3f', /stacks.*ProRAW/],
    ['heic heif hif', /gain maps/],
    ['psd tif tiff', /layered/],
    ['3gp 3gpp avi flv insv m2t m2ts m4v mkv mov mp4 mpe mpeg mpg mts mxf ts vob webm wmv', /container.*codecs/],
  ]) {
    const files = extensions.split(' ').map(ext => ({ name: `sample.${ext}` }))
    const report = immichFormats(files)
    assert.equal(report.length, 1)
    assert.equal(report[0].kind, 'media')
    assert.equal(report[0].count, files.length)
    assert.match(report[0].note, guidance)
  }
})

test('only XMP is a listed sidecar; edit files and catalogs stay outside', () => {
  const [sidecar, outside] = immichFormats(items('a.raw.xmp', 'a.ACR', 'b.Aae', 'c.lrcat', 'c.lrcat-data'))
  assert.equal(sidecar.kind, 'sidecar')
  assert.match(sidecar.note, /edited/)
  assert.equal(outside.kind, 'outside')
  assert.equal(outside.formats, 'AAE × 1 · ACR × 1 · LRCAT × 1 · LRCAT-DATA × 1')
})

test('unknown and malformed entries count without exposing names, paths or metadata', () => {
  const files = items('Private', '.hidden', 'Private.', 'Private.<tag>', 'Private.x/secret', 'Private.x\\secret',
    'Private.\u202ejpg', 'Private.jpg\n', 'Private.verylongextension', 'Private.XyZ', null)
  files.push({ name: 'Private.xyz', get path() { throw Error('path read') }, metadata: 'secret' })
  const [group] = immichFormats(files)
  assert.equal(group.kind, 'outside')
  assert.equal(group.count, files.length)
  assert.equal(group.formats, 'UNKNOWN × 7 · NO EXTENSION × 3 · XYZ × 2')
  assert.doesNotMatch(JSON.stringify(group), /private|hidden|secret|<tag>/i)
})

test('short summaries count all remaining files across many unknown extensions', () => {
  const [group] = immichFormats(items('a.psb', 'a.rar', 'a.txt', 'a.zip', 'a.wav', 'a.aif', 'b.ZIP', 'b.apng'))
  assert.equal(group.kind, 'outside')
  assert.equal(group.count, 8)
  assert.equal(group.formats, 'ZIP × 2 · AIF × 1 · APNG × 1 · PSB × 1 · RAR × 1 · +2 MORE')
})
