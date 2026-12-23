import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canonPreview, photoMetadata } from './public/photo-metadata.js'

const original = '2024:02:29 23:58:07'
const capture = { date: '2024-02-29', time: '23:58:07' }
const bytes = (...values) => Uint8Array.of(...values)

// Fictional TIFF with [tag, type, value] entries. Pack short strings inline.
function tiff(main, exif = [], little = true) {
  const data = new Uint8Array(512)
  const view = new DataView(data.buffer)
  const short = (at, value) => view.setUint16(at, value, little)
  const long = (at, value) => view.setUint32(at, value, little)
  const sub = 8 + 6 + (main.length + 1) * 12
  let end = sub + 6 + exif.length * 12
  function directory(at, entries) {
    short(at, entries.length)
    at += 2
    for (const [tag, type, value] of entries) {
      short(at, tag)
      short(at + 2, type)
      long(at + 4, type === 2 ? value.length + 1 : 1)
      if (type === 2) {
        const text = new TextEncoder().encode(value + '\0')
        if (text.length <= 4) data.set(text, at + 8)
        else {
          long(at + 8, end)
          data.set(text, end)
          end += text.length
        }
      } else if (type === 3) short(at + 8, value)
      else long(at + 8, value)
      at += 12
    }
  }
  short(0, little ? 0x4949 : 0x4d4d)
  short(2, 42)
  long(4, 8)
  directory(8, exif.length ? [...main, [0x8769, 4, sub]] : main)
  if (exif.length) directory(sub, exif)
  return data.slice(0, end)
}

function segment(marker, ...parts) {
  const payload = new Blob(parts)
  const length = payload.size + 2
  return new Blob([bytes(0xff, marker, length >> 8, length), payload])
}

test('JPEG reads big-endian ExifIFD, skips XMP and uses encoded frame dimensions without rotation', async () => {
  const data = tiff([
    [0x010f, 2, 'Fable'], [0x0110, 2, 'Fable X'], [0x0112, 3, 6], [0x0132, 2, '2030:09:12 14:21:00'],
  ], [
    [0x9003, 2, original], [0x9011, 2, '-05:30'], [0xa434, 2, 'Prime 40mm'],
    [0xa002, 4, 800], [0xa003, 4, 600], [0xa430, 2, 'Owner'],
  ], false)
  const jpeg = new Blob([
    bytes(0xff, 0xd8), segment(0xe1, 'XMP', original), segment(0xe1, 'Exif\0\0', data),
    segment(0xc2, bytes(8, 1, 224, 2, 128, 1, 1, 17, 0)), bytes(0xff, 0xd9),
  ])
  assert.deepEqual(await photoMetadata(jpeg), {
    ...capture, offset: '-05:30', camera: 'Fable X', lens: 'Prime 40mm', orientation: 6, width: 640, height: 480,
  })
})

test('TIFF-style RAW accepts original tags in IFD0, inline strings and SHORT/LONG dimensions', async () => {
  const data = tiff([
    [0x9003, 2, original], [0x9011, 2, '+14:00'], [0x010f, 2, 'Elm'], [0x0110, 2, 'R2'],
    [0x0100, 3, 160], [0x0101, 3, 120], [0x0112, 3, 9],
  ], [[0xa002, 4, 70000], [0xa003, 3, 5000]])
  assert.deepEqual(await photoMetadata(new Blob([data])), {
    ...capture, offset: '+14:00', camera: 'Elm R2', width: 70000, height: 5000,
  })
})

test('PNG eXIf and WebP EXIF chunks share the bounded TIFF reader', async () => {
  const data = tiff([[0x9003, 2, original]])
  const png = new Blob([
    bytes(137, 80, 78, 71, 13, 10, 26, 10),
    bytes(0, 0, 0, 13), 'IHDR', bytes(0, 0, 1, 44, 0, 0, 0, 200, 8, 2, 0, 0, 0), new Uint8Array(4),
    bytes(0, 0, 0, data.length), 'eXIf', data, new Uint8Array(4),
  ])
  assert.deepEqual(await photoMetadata(png), { ...capture, width: 300, height: 200 })
  for (const prefix of ['', 'Exif\0\0']) {
    const body = new Blob([
      'WEBP', 'VP8X', bytes(10, 0, 0, 0), bytes(8, 0, 0, 0, 43, 1, 0, 199, 0, 0),
      'JUNK', bytes(1, 0, 0, 0, 42, 0), 'EXIF', bytes(prefix.length + data.length, 0, 0, 0), prefix, data,
    ])
    const webp = new Blob(['RIFF', bytes(body.size, 0, 0, 0), body])
    assert.deepEqual(await photoMetadata(webp), { ...capture, width: 300, height: 200 })
    const truncated = new Blob(['RIFF', bytes(22, 0, 0, 0), body])
    assert.deepEqual(await photoMetadata(truncated), { width: 300, height: 200 })
  }
})

test('file timestamps, names, modified and digitized tags, GPS and unrelated offsets cannot supply capture data', async () => {
  const data = tiff([
    [0x0132, 2, original], [0x8825, 4, 8], [0x0100, 4, 300], [0x0101, 3, 200],
  ], [[0x9004, 2, original], [0x9011, 2, '+01:00'], [0xa430, 2, 'Owner']])
  const file = new File([data], '20240102.dng', { lastModified: Date.UTC(2024, 0, 2) })
  assert.deepEqual(await photoMetadata(file), { width: 300, height: 200 })
  for (const offset of ['+14:01', '-03:60', 'UTC', '']) {
    const invalid = tiff([[0x9010, 2, '+03:00'], [0x9012, 2, '+02:00']], [[0x9003, 2, original], [0x9011, 2, offset]])
    assert.deepEqual(await photoMetadata(new Blob([invalid])), capture)
  }
})

test('invalid calendar dates and times never roll over or get guessed', async () => {
  for (const value of [
    '0000:01:01 00:00:00', '2023:02:29 01:02:03', '2024:04:31 00:00:00',
    '2024:01:02 24:00:00', '2024:01:02 23:60:00', '2024:01:02', '2024-01-02T13:00:00',
  ]) {
    const data = tiff([[0x9003, 2, value], [0x9011, 2, '+01:00']])
    assert.deepEqual(await photoMetadata(new Blob([data])), {}, value)
  }
})

test('malformed directories, truncated segments and pointers outside APP1 are ignored', async () => {
  const data = tiff([[0x9003, 2, original]])
  const badCount = data.slice()
  new DataView(badCount.buffer).setUint32(14, 0xffffffff, true)
  const badPointer = data.slice()
  new DataView(badPointer.buffer).setUint32(18, 0xffffffff, true)
  const short = data.slice(0, -20)
  for (const file of [
    new Blob(), new Blob([original]), new Blob([bytes(0xff, 0xd8, 0xff, 0xff, 0xff)]),
    new Blob([bytes(0xff, 0xd8, 0xff, 0xe1, 0, 1), data]),
    new Blob([bytes(0xff, 0xd8), segment(0xe1, 'Exif\0\0', short), data.slice(-20)]),
    new Blob([badCount]), new Blob([badPointer]), new Blob([data.slice(0, 19)]),
    new Blob([tiff([[0x8769, 4, 0xffffffff]])]), new Blob([tiff([[0x8769, 4, 8]])]),
  ]) assert.deepEqual(await photoMetadata(file), {})
})

test('only one prefix of at most 512 KiB is read, even for a pointer past the limit', async () => {
  const limit = 512 * 1024
  const data = tiff([[0x9003, 2, original]])
  new DataView(data.buffer).setUint32(18, limit, true)
  const file = new Blob([data, new Uint8Array(limit - data.length), original + '\0'])
  const reads = []
  const input = { size: file.size, slice(start, end) { reads.push([start, end]); return file.slice(start, end) } }
  assert.deepEqual(await photoMetadata(input), {})
  assert.deepEqual(reads, [[0, limit]])
})

test('abort before or during the read and real read errors propagate', async () => {
  const job = new AbortController()
  const file = { size: 8, slice() { return { async arrayBuffer() { job.abort(); return new ArrayBuffer(8) } } } }
  await assert.rejects(photoMetadata(file, job.signal), { name: 'AbortError' })
  await assert.rejects(photoMetadata({ slice: () => assert.fail('unexpected read') }, job.signal), { name: 'AbortError' })
  const error = new Error('unreadable')
  const broken = { size: 8, slice: () => ({ arrayBuffer: () => Promise.reject(error) }) }
  await assert.rejects(photoMetadata(broken), error)
})

const soi = bytes(0xff, 0xd8), eoi = bytes(0xff, 0xd9)
const scan = segment(0xda, bytes(3, 1, 0, 2, 0, 3, 0, 0, 63, 0))
function frame(width, height) {
  return segment(0xc0, bytes(8, height >> 8, height, width >> 8, width, 3, 1, 17, 0, 2, 17, 0, 3, 17, 0))
}

// Synthetic solid gray JPEG: one-bit DC zero and AC end-of-block codes for each component.
function grayJpeg(width = 16, height = 16) {
  return new Blob([
    soi, segment(0xdb, bytes(0), new Uint8Array(64).fill(1)), frame(width, height),
    segment(0xc4, bytes(0, 1), new Uint8Array(16), bytes(16, 1), new Uint8Array(16)),
    scan, new Uint8Array(width * height * 3 / 256), eoi,
  ])
}

function canonHeader(strip, { offset = 256, length = strip.size, extra = [] } = {}) {
  const header = new Uint8Array(256)
  header.set(bytes(73, 73, 42, 0, 16, 0, 0, 0, 67, 82, 2, 0))
  const directory = tiff([[0x0103, 3, 6], [0x0111, 4, offset], [0x0117, 4, length], ...extra])
  header.set(directory.subarray(8), 16)
  return header
}

function observeReads(blob, onRead) {
  const slice = blob.slice.bind(blob), read = blob.arrayBuffer.bind(blob)
  blob.slice = (...args) => observeReads(slice(...args), onRead)
  blob.arrayBuffer = () => { onRead(blob.size); return read() }
  return blob
}

test('CR2 returns only the original JPEG strip, with bounded reads even far beyond the prefix', async () => {
  const jpeg = grayJpeg(6720, 4480)
  const offset = 512 * 1024 + 64
  const header = canonHeader(jpeg, { offset, extra: [[0x0112, 3, 6], [0x8769, 4, 0xffffffff]] })
  const file = new Blob([header, new Uint8Array(offset - header.length), jpeg, 'other data'])
  const reads = []
  const preview = await canonPreview(observeReads(file, size => reads.push(size)))
  assert.deepEqual(reads, [16 * 1024, 17, 16 * 1024])
  assert.ok(preview instanceof Blob)
  assert.equal(preview.type, 'image/jpeg')
  assert.deepEqual(await preview.arrayBuffer(), await jpeg.arrayBuffer())
})

test('CR2 accepts a 40 MP frame and trims only bounded zero padding', async () => {
  const jpeg = grayJpeg(8000, 5000)
  const padded = new Blob([jpeg, new Uint8Array(15)])
  const preview = await canonPreview(new Blob([canonHeader(padded), padded]))
  assert.deepEqual(await preview.arrayBuffer(), await jpeg.arrayBuffer())
  for (const padding of [new Uint8Array(16), bytes(0, 1)]) {
    const strip = new Blob([jpeg, padding])
    assert.equal(await canonPreview(new Blob([canonHeader(strip), strip])), undefined)
  }
})

test('CR2 requires the exact signature, a bounded IFD0 and unique scalar JPEG strip fields', async () => {
  const jpeg = grayJpeg()
  const header = canonHeader(jpeg)
  for (const at of [0, 2, 8, 10, 11]) {
    const bad = header.slice()
    bad[at] ^= 1
    assert.equal(await canonPreview(new Blob([bad, jpeg])), undefined)
  }
  for (const [at, value] of [
    [4, 8], [4, 0xffffffff], [16, 513], [26, 1], // IFD0 address, entry count, compression
    [18, 0], [30, 0x0201], [42, 0x0202], // missing or unrelated tags
    [20, 4], [32, 2], [44, 5], [22, 2], [34, 2], [46, 0], // wrong types or counts
    [38, 16], [38, 0xffffffff], [50, 0], [50, jpeg.size + 1], // overlapping or invalid range
  ]) {
    const bad = header.slice()
    const view = new DataView(bad.buffer)
    if ([4, 38, 50].includes(at)) view.setUint32(at, value, true)
    else view.setUint16(at, value, true)
    assert.equal(await canonPreview(new Blob([bad, jpeg])), undefined, `field at ${at}: ${value}`)
  }
  for (const duplicate of [[0x0103, 3, 6], [0x0111, 4, 256], [0x0117, 4, jpeg.size]]) {
    const bad = canonHeader(jpeg, { extra: [duplicate] })
    assert.equal(await canonPreview(new Blob([bad, jpeg])), undefined)
  }
  // Only the RAW IFD pointer and the next-IFD link lead to the valid directory.
  const view = new DataView(header.buffer)
  view.setUint32(4, 80, true)
  view.setUint32(12, 16, true)
  view.setUint32(82, 16, true)
  assert.equal(await canonPreview(new Blob([header, jpeg])), undefined)
  assert.equal(await canonPreview(new Blob([header.slice(0, 11)])), undefined)
})

test('CR2 never reads an oversized strip, even if it fits in the file', async () => {
  const length = 12 * 1024 * 1024 + 1
  const header = canonHeader(grayJpeg(), { length })
  const file = {
    size: 256 + length,
    slice(start, end) {
      assert.deepEqual([start, end], [0, 16 * 1024])
      return new Blob([header, new Uint8Array(end - header.length)])
    },
  }
  assert.equal(await canonPreview(file), undefined)
})

test('CR2 rejects malformed JPEG boundaries, false or conflicting frames and unsafe dimensions', async () => {
  const jpeg = grayJpeg()
  const exif = segment(0xe1, 'Exif\0\0', tiff([[0x0100, 4, 16], [0x0101, 4, 16]]))
  for (const parts of [
    [jpeg.slice(2)], [jpeg.slice(0, -2)], [soi, eoi], [soi, frame(16, 16), eoi],
    [soi, exif, scan, bytes(1), eoi], [soi, segment(0xe2, jpeg), scan, bytes(1), eoi],
    [soi, frame(0, 16), scan, bytes(1), eoi], [soi, frame(8001, 5000), scan, bytes(1), eoi],
    [soi, frame(16, 16), frame(16, 16), scan, bytes(1), eoi],
    [soi, bytes(0xff, 0xc0, 0xff, 0xff), jpeg], [soi, segment(0xc0, bytes(8)), scan, bytes(1), eoi],
  ]) {
    const strip = new Blob(parts)
    assert.equal(await canonPreview(new Blob([canonHeader(strip), strip])), undefined)
  }
})

test('CR2 checks abort before reading and after every read, and propagates I/O errors', async () => {
  const jpeg = grayJpeg()
  for (const stop of [0, 1, 2, 3]) {
    const job = new AbortController()
    let reads = 0
    if (!stop) job.abort()
    const file = observeReads(new Blob([canonHeader(jpeg), jpeg]), () => {
      if (++reads === stop) job.abort()
    })
    await assert.rejects(canonPreview(file, job.signal), { name: 'AbortError' })
    assert.equal(reads, stop)
  }
  const error = new Error('unreadable')
  const broken = observeReads(new Blob([canonHeader(jpeg), jpeg]), () => { throw error })
  await assert.rejects(canonPreview(broken), error)
})
