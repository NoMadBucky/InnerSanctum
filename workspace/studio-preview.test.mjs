import assert from 'node:assert/strict'
import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import { test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { photoMetadata } from './public/photo-metadata.js'
import { studioExtension, studioPreview } from './studio-preview.mjs'

const mac = { skip: process.platform !== 'darwin' }
const original = '2024:02:29 23:58:07'
const capture = { date: '2024-02-29', time: '23:58:07', offset: '-05:30' }

function uint32(value) {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}

function png(width, height, rgbRows) {
  function chunk(kind, payload) {
    const data = Buffer.concat([Buffer.from(kind), payload])
    return Buffer.concat([uint32(payload.length), data, uint32(crc32(data))])
  }
  const format = Buffer.from(rgbRows ? [8, 2, 0, 0, 0] : [1, 0, 0, 0, 0])
  const pixels = rgbRows ? deflateSync(rgbRows, { level: 0 }) : deflateSync(Buffer.alloc((1 + Math.ceil(width / 8)) * height))
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([uint32(width), uint32(height), format])),
    chunk('tEXt', Buffer.from('Comment\0https://private.invalid/')),
    chunk('IDAT', pixels),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function jpeg(date = original, offset = '-05:30', lens = 'Prime 40mm') {
  // Fictional TIFF directories: IFD0, Exif and GPS. The encoded frame is 16 × 8.
  const tiff = Buffer.alloc(512)
  tiff.write('II*\0')
  tiff.writeUInt32LE(8, 4)
  let end = 208
  function directory(at, entries) {
    tiff.writeUInt16LE(entries.length, at)
    at += 2
    for (const [tag, type, value] of entries) {
      tiff.writeUInt16LE(tag, at)
      tiff.writeUInt16LE(type, at + 2)
      tiff.writeUInt32LE(type === 2 ? value.length + 1 : 1, at + 4)
      if (type === 2) {
        tiff.writeUInt32LE(end, at + 8)
        end += tiff.write(value + '\0', end)
      } else tiff.writeUInt32LE(value, at + 8)
      at += 12
    }
  }
  directory(8, [
    [0x010f, 2, 'Fable'], [0x0110, 2, 'Fable X'], [0x0112, 3, 6],
    [0x0132, 2, original], [0x8769, 4, 88], [0x8825, 4, 184],
  ])
  directory(88, [
    [0x9003, 2, date], [0x9004, 2, original], [0x9011, 2, offset],
    [0xa002, 4, 800], [0xa003, 4, 600], [0xa430, 2, 'Private Owner'], [0xa434, 2, lens],
  ])
  directory(184, [[0x001d, 2, '1999:01:02']])
  function segment(marker, ...parts) {
    const payload = Buffer.concat(parts.map(part => Buffer.from(part)))
    const size = payload.length + 2
    return Buffer.concat([Buffer.from([255, marker, size >> 8, size]), payload])
  }
  return Buffer.concat([
    Buffer.from([255, 216]), segment(0xe1, 'Exif\0\0', tiff.subarray(0, end)),
    segment(0xfe, 'https://private.invalid/'),
    segment(0xed, 'Photoshop 3.0\0', '8BIM', [4, 4, 0, 0], uint32(12), [28, 2, 120, 0, 7], 'Private'),
    // Two constant grayscale JPEG blocks, with single-symbol DC and AC tables.
    segment(0xdb, [0], Buffer.alloc(64, 1)), segment(0xc0, [8, 0, 8, 0, 16, 1, 1, 17, 0]),
    segment(0xc4, [0, 1], Buffer.alloc(16), [16, 1], Buffer.alloc(16)),
    segment(0xda, [1, 1, 0, 0, 63, 0]), Buffer.from([0x0f, 255, 217]),
  ])
}

async function checkJPEG({ type, content }, width, height) {
  assert.equal(type, 'image/jpeg')
  assert.ok(Buffer.isBuffer(content) && content.length <= 4 * 1024 * 1024)
  assert.equal(content.buffer.byteLength, content.length)
  assert.equal(content.readUInt16BE(), 0xffd8)
  assert.equal(content.readUInt16BE(content.length - 2), 0xffd9)
  assert.doesNotMatch(content.toString('latin1'), /\xff[\xe0-\xef\xfe]/)
  assert.deepEqual(await photoMetadata(new Blob([content])), { width, height })
  for (const tag of ['Exif\0\0', 'Photoshop', 'http', 'Private', 'Fable', 'Prime', original, '1999:01:02']) {
    assert.equal(content.includes(tag), false, tag)
  }
}

test('requires a nonempty Buffer within 32 MiB and honors cancellation', async () => {
  for (const bytes of [null, 'image.jpg', new Uint8Array(16), Buffer.alloc(0), Buffer.alloc(32 * 1024 * 1024 + 1)]) {
    await assert.rejects(studioPreview(bytes), TypeError)
  }
  const controller = new AbortController()
  const pending = studioPreview(png(32, 16), controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await assert.rejects(studioPreview(png(32, 16), controller.signal), { name: 'AbortError' })
})

test('an aborted Studio preview settles only after the real worker closes', mac, async () => {
  const controller = new AbortController()
  const events = []
  function observe({ process: child }) {
    child.once('spawn', () => {
      events.push(child.spawnfile)
      controller.abort()
    })
    child.once('close', () => events.push('closed'))
  }
  // Observe only this synchronous spawn. execFile's abort callback can
  // run well before the operating system has released the worker.
  let pending
  subscribe('child_process', observe)
  try {
    pending = studioPreview(png(64, 32), controller.signal)
  } finally {
    unsubscribe('child_process', observe)
  }
  await assert.rejects(pending, { name: 'AbortError' })
  assert.deepEqual(events, ['/usr/bin/swift', 'closed'])
})

test('only the final reviewed file extension can select a Studio decoder', async () => {
  assert.equal(studioExtension('Trip.01.NEF'), 'nef')
  assert.equal(studioExtension('Sunset.aRw'), 'arw')
  assert.equal(studioExtension('JPEG.CR3.HEIC'), 'heic')
  for (const name of ['NEF', 'photo.DNG.xmp', 'photo.ARW ', 'photo.app', '-e']) {
    assert.equal(studioExtension(name), undefined)
    await assert.rejects(studioPreview(jpeg(), undefined, name), TypeError)
  }
})

test('a requested camera decoder cannot silently return an ordinary image', mac, async () => {
  for (const ext of ['nef', 'arw']) {
    await assert.rejects(studioPreview(jpeg(), undefined, ext), { message: 'Unable to render image preview' })
  }
})

test('scales PNG pixels and reports the unscaled dimensions', mac, async () => {
  const result = await studioPreview(png(4096, 256))
  assert.deepEqual(result.meta, { width: 4096, height: 256 })
  await checkJPEG(result, 2048, 128)
  const copy = await studioPreview(result.content)
  assert.deepEqual(copy.meta, { width: 2048, height: 128 })
})

test('handles a multi-megabyte pipe and keeps a noisy full-size preview under 4 MiB', mac, async () => {
  const stride = 1 + 2048 * 3
  const rows = Buffer.alloc(stride * 2048)
  let state = 1
  for (let i = 0; i < rows.length; i++) {
    state = Math.imul(1664525, state) + 1013904223
    if (i % stride) rows[i] = state >>> 24
  }
  const result = await studioPreview(png(2048, 2048, rows))
  assert.ok(result.content.length > 1024 * 1024)
  await checkJPEG(result, 2048, 2048)
})

test('rotates JPEG pixels, keeps only reviewed fields and ignores false Exif dimensions', mac, async () => {
  const source = jpeg()
  const result = await studioPreview(source)
  assert.notDeepEqual(result.content, source)
  assert.deepEqual(result.meta, {
    width: 16, height: 8, orientation: 6, camera: 'Fable X', lens: 'Prime 40mm', ...capture,
  })
  await checkJPEG(result, 8, 16)
})

test('invalid original dates never fall back to modified or digitized values; unsafe text is dropped', mac, async () => {
  for (const invalid of ['2023:02:29 23:58:07', '2024:02:29 24:00:00']) {
    const result = await studioPreview(jpeg(invalid, '-05:30', 'https://private.invalid/'))
    assert.deepEqual(result.meta, { width: 16, height: 8, orientation: 6, camera: 'Fable X' })
  }
  const { meta } = await studioPreview(jpeg(original, '+14:01'))
  assert.equal(meta.time, capture.time)
  assert.equal(meta.offset, undefined)
})

test('HEIC capture data stays separate from the returned JPEG', mac, async () => {
  // Solid blue 64 × 32 bitmap encoded in memory by ImageIO, with fictional EXIF and XMP.
  const source = Buffer.from(`
    AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAACCG1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAA
    AAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAABhaWluZgAAAAAA
    AwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAClpbmZlAgAAAQADAABtaW1lAGFwcGxpY2F0
    aW9uL3JkZit4bWwAAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAOZpcHJwAAAAxWlwY28AAAAT
    Y29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAQAAAACAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgI
    AAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAAD
    ALAAAAMAAAMAHqAUIEHBjCOIe5FlU3AgIGAIogABAAlEAcBhMshEU2QAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAOmls
    b2MAAAAARAAAAwABAAAAAQAABAMAAAA6AAIAAAABAAACPAAAAF4AAwAAAAEAAAKaAAABaQAAAAFtZGF0AAAAAAAAAhEAAAAG
    RXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAApADAAIAAAAUAAAAOJARAAIAAAAHAAAATAAAAAAyMDI0OjAyOjI5
    IDIzOjU4OjA3AC0wNTozMAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUg
    Ni4wLjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1u
    cyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczpwaG90b3Nob3A9Imh0
    dHA6Ly9ucy5hZG9iZS5jb20vcGhvdG9zaG9wLzEuMC8iPgogICAgICAgICA8cGhvdG9zaG9wOkRhdGVDcmVhdGVkPjIwMjQt
    MDItMjlUMjM6NTg6MDc8L3Bob3Rvc2hvcDpEYXRlQ3JlYXRlZD4KICAgICAgPC9yZGY6RGVzY3JpcHRpb24+CiAgIDwvcmRm
    OlJERj4KPC94OnhtcG1ldGE+CgAAADYoAa+i9j3x5f/9K22R6vj/+wBmVd0uP0FG/+cmN/CuP5L/QDVw3uP0FG/+cmN/CsBonj9hDPw=
  `, 'base64')
  const result = await studioPreview(source)
  const { orientation = 1, ...meta } = result.meta
  assert.equal(orientation, 1)
  assert.deepEqual(meta, { width: 64, height: 32, ...capture })
  await checkJPEG(result, 64, 32)
})

test('rejects documents, junk, incomplete images and excessive source dimensions', mac, async () => {
  let pdf = '%PDF-1.4\n'
  let xref = 'xref\n0 4\n0000000000 65535 f \n'
  for (const object of ['1 0 obj <</Type/Catalog/Pages 2 0 R>>', '2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>>',
    '3 0 obj <</Type/Page/Parent 2 0 R/Resources<<>>/MediaBox[0 0 40 40]>>']) {
    xref += `${String(pdf.length).padStart(10, '0')} 00000 n \n`
    pdf += `${object} endobj\n`
  }
  pdf += `${xref}trailer <</Size 4/Root 1 0 R>>\nstartxref\n${pdf.length}\n%%EOF\n`
  const damaged = png(32, 16)
  damaged[damaged.indexOf('IDAT') + 4] = 0
  const bad = {
    pdf: Buffer.from(pdf), junk: Buffer.from('no pixels'), jpeg: jpeg().subarray(0, -2),
    noScan: Buffer.concat([jpeg().subarray(0, -3), Buffer.from([255, 217])]),
    png: png(5, 7).subarray(0, -1), damaged, wide: png(32769, 1), large: png(10001, 10000),
  }
  for (const [kind, input] of Object.entries(bad)) {
    await assert.rejects(studioPreview(input), { message: 'Unable to render image preview' }, kind)
  }
})
