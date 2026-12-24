import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import { canonFixture as fixture, jpeg, ifd1, small, large } from './canon-fixture.mjs'
import { canonFile, canonRangePreview } from './canon-ranges.mjs'
import { createCanonReader } from './canon-reader.js'
import { photoMetadata } from './public/photo-metadata.js'

const mac = { skip: process.platform !== 'darwin' }

test('a grid tile reads just the two directory windows and small camera JPEG', mac, async () => {
  const thumbnail = Buffer.concat([jpeg(), Buffer.alloc(15)])
  const { source, reads } = fixture({ thumbnail, orientation: 6 })
  const result = await canonRangePreview(source, 'tile')
  assert.deepEqual(reads, [[0, 4096, false], [ifd1, 4096, false], [small, thumbnail.length, false]])
  assert.deepEqual(Object.keys(result), ['type', 'content', 'rendition'])
  assert.equal(result.rendition, 'Embedded camera JPEG')
  assert.equal(result.type, 'image/jpeg')
  assert.doesNotMatch(result.content.toString('latin1'), /Private|\xff[\xe0-\xef\xfe]/)
  assert.deepEqual(await photoMetadata(new Blob([result.content])), { width: 8, height: 16 })
})

test('inspection skips the thumbnail directory, rotates once and checks the handle again', mac, async () => {
  const image = jpeg(6)
  const { source, reads, data, pointer } = fixture({ orientation: 6, image })
  data.writeUInt32LE(0, pointer)
  let checks = 0
  source.current = () => ++checks < 4
  const result = await canonRangePreview(source, 'preview')
  assert.deepEqual(reads, [[0, 4096, false], [large, image.length, false]])
  assert.deepEqual(await photoMetadata(new Blob([result.content])), { width: 8, height: 16 })
  assert.equal(checks, 2)
  assert.equal(await canonRangePreview(source, 'preview'), undefined)
  assert.equal(checks, 4)
})

test('a same-size change can become visible only after the first SMB handle closes', mac, async () => {
  const { source, reads } = fixture()
  for (const change of [false, true]) {
    let active = 0, opened = 0, checks = 0, stale = false
    const phases = []
    const file = canonFile(source.size, (signal, phase) => {
      assert.equal(active++, 0)
      phases.push(phase)
      opened++
      return {
        ...source,
        current() { checks++; return !stale },
        async close() {
          await setImmediate()
          active--
          stale = change
        },
      }
    })
    reads.length = 0
    const result = await canonRangePreview(file, 'tile')
    assert.equal(result?.rendition, change ? undefined : 'Embedded camera JPEG')
    assert.deepEqual(phases, ['read', 'verify'])
    assert.deepEqual({ active, opened, checks, reads: reads.length }, { active: 0, opened: 2, checks: 3, reads: 3 })
  }
})

test('reopen, reauthorization and close must all succeed before releasing a preview', mac, async () => {
  for (const fault of ['reopen', 'size', 'permission', 'first close', 'last close', 'change at close']) {
    const { source } = fixture()
    let opens = 0, closes = 0
    const file = canonFile(source.size, () => {
      const second = ++opens === 2
      if (second && fault === 'reopen') throw new Error('/private/example')
      return {
        ...source, size: second && fault === 'size' ? source.size + 1 : source.size,
        current: () => second && fault === 'permission' ? undefined : true,
        close() {
          closes++
          if (fault === (second ? 'last close' : 'first close')) throw new Error('/private/example')
          // An overlapping reader can mask the edit in both sets of
          // timestamps. A folder change can still veto the final image.
          if (second && fault === 'change at close') return false
        },
      }
    })
    assert.equal(await canonRangePreview(file, 'preview'), undefined, fault)
    if (fault.endsWith('close')) assert.equal(await canonRangePreview(file, 'tile'), undefined)
    assert.equal(opens, fault === 'first close' ? 1 : 2)
    assert.equal(closes, fault === 'reopen' ? 1 : opens)
  }
})

test('lock cancels queued file opens and closes a late handle before freeing its slot', async () => {
  const { source, reads } = fixture()
  const job = new AbortController()
  const opened = Promise.withResolvers(), closing = Promise.withResolvers(), release = Promise.withResolvers()
  let opens = 0, closes = 0
  const file = canonFile(source.size, async () => {
    if (++opens === 1) await opened.promise
    return {
      ...source, current: () => false,
      async close() { closes++; closing.resolve(); await release.promise },
    }
  })
  assert.equal(await canonRangePreview({ ...file }, 'tile'), undefined)
  assert.equal(opens, 0)
  const first = assert.rejects(canonRangePreview(file, 'preview', job.signal), { name: 'AbortError' })
  const queued = assert.rejects(canonRangePreview(file, 'tile', job.signal), { name: 'AbortError' })
  job.abort()
  await queued
  opened.resolve()
  await closing.promise
  const fresh = canonRangePreview(file, 'tile')
  await setImmediate()
  assert.equal(opens, 1)
  release.resolve()
  await first
  assert.equal(await fresh, undefined)
  assert.deepEqual([opens, closes, reads.length], [2, 2, 0])
})

test('a failed close retires the file for queued reads without blocking unrelated tiles', async t => {
  const { source, reads } = fixture()
  const closing = Promise.withResolvers(), release = Promise.withResolvers()
  const deadline = new AbortController()
  const timeout = AbortSignal.timeout
  t.mock.method(AbortSignal, 'timeout', ms => ms === 5_000 ? deadline.signal : timeout(ms))
  let opens = 0, drained = false
  const file = canonFile(source.size, () => {
    opens++
    return {
      ...source, current: () => false,
      async close(signal) {
        closing.resolve(signal)
        await release.promise
        drained = true
      },
    }
  })
  const first = canonRangePreview(file, 'tile')
  assert.equal(await closing.promise, deadline.signal)
  const second = canonRangePreview(file, 'tile')
  deadline.abort()
  let unrelated = 0
  const other = canonFile(source.size, () => ({ ...source, current: () => false, close() { unrelated++ } }))
  assert.equal(await canonRangePreview(other, 'tile'), undefined)
  assert.deepEqual([opens, unrelated, drained], [1, 1, false])
  release.resolve()
  assert.deepEqual(await Promise.all([first, second]), [undefined, undefined])
  assert.deepEqual([opens, reads.length, drained], [1, 0, true])
})

test('lock during close or reopen drains every acquired handle and discards the image', mac, async () => {
  for (const stop of ['read close', 'verify open', 'verify close']) {
    const { source, reads } = fixture()
    const job = new AbortController()
    const events = []
    async function step(name) {
      events.push(name)
      if (name === stop) job.abort()
      await setImmediate()
    }
    const file = canonFile(source.size, async (signal, phase) => {
      await step(phase + ' open')
      return {
        ...source,
        current() { events.push(phase + ' check'); return !signal.aborted },
        async close(deadline) {
          await step(phase + ' close')
          events.push(deadline.aborted ? 'cancelled' : 'closed')
        },
      }
    })
    await assert.rejects(canonRangePreview(file, 'tile', job.signal), { name: 'AbortError' })
    const expected = ['read open', 'read check', 'read check', 'read close', 'closed']
    if (stop !== 'read close') {
      expected.push('verify open')
      if (stop !== 'verify open') expected.push('verify check')
      expected.push('verify close', 'closed')
    }
    assert.deepEqual(events, expected)
    assert.equal(reads.length, 3)
  }
})

function largeFixture() {
  // A single gray 2048 × 2560 frame. Use 16-bit Huffman codes for both
  // symbols in each block so that even the all-zero scan spans ten packets.
  const header = jpeg().subarray(0, -3)
  const frame = header.indexOf(Buffer.of(255, 192))
  header.writeUInt16BE(2560, frame + 5)
  header.writeUInt16BE(2048, frame + 7)
  const huffman = header.indexOf(Buffer.of(255, 196))
  for (const start of [huffman + 5, huffman + 23]) {
    header[start] = 0
    header[start + 15] = 1
  }
  const image = Buffer.concat([header, Buffer.alloc(2048 * 2560 / 64 * 4), Buffer.of(255, 217)])
  const { source } = fixture({ image, thumbnail: jpeg() })
  return { source, image }
}

test('inspection assembles out-of-order packets with at most eight reads in flight', mac, async () => {
  const { source, image } = largeFixture()
  let active = 0, peak = 0
  const replies = []
  async function read(offset, length, signal) {
    if (!offset) return source.read(offset, length, signal)
    peak = Math.max(peak, ++active)
    await setImmediate()
    if (offset === large + 32768) await setImmediate()
    active--
    replies.push([offset, length])
    return image.subarray(offset - large, offset - large + length)
  }
  const result = await canonRangePreview({ ...source, read }, 'preview')
  assert.equal(peak, 8)
  assert.equal(active, 0)
  assert.equal(replies[0][0], large)
  assert.notEqual(replies[1][0], large + 32768)
  let end = large
  for (const [offset, length] of replies.sort(([a], [b]) => a - b)) {
    assert.equal(offset, end)
    assert.ok(length > 0 && length <= 32768)
    end += length
  }
  assert.equal(end, large + image.length)
  assert.deepEqual(await photoMetadata(new Blob([result.content])), { width: 1638, height: 2048 })
})

test('a failed packet or cancellation stops new requests and drains the others before return', async () => {
  for (const failure of ['short', 'long', 'disconnect', 'cancel']) {
    const { source, image } = largeFixture()
    const controller = new AbortController()
    let started = 0, drained = 0
    async function read(offset, length, signal) {
      if (!offset) return source.read(offset, length, signal)
      if (offset === large) return image.subarray(0, length)
      started++
      await setImmediate()
      if (offset === large + 32768) {
        if (failure === 'cancel') controller.abort()
        if (failure === 'disconnect') throw new Error('Connection lost')
        return Buffer.alloc(length + (failure === 'short' ? -1 : 1))
      }
      if (signal.aborted) drained++
      return Buffer.alloc(length)
    }
    const pending = canonRangePreview({ ...source, read }, 'preview', controller.signal)
    if (failure === 'cancel') await assert.rejects(pending, { name: 'AbortError' })
    else assert.equal(await pending, undefined)
    assert.equal(started, 8, failure)
    assert.equal(drained, 7, failure)
  }
})

test('inspection rejects an invalid first packet before reading the rest of a 12 MiB strip', async () => {
  for (const bad of ['signature', 'width', 'height', 'early end']) {
    const { source, data, reads } = fixture()
    data.writeUInt32LE(12 * 1024 * 1024, 50)
    const packet = Buffer.alloc(32768)
    const header = jpeg()
    header.copy(packet, 0, 0, bad === 'early end' ? header.length : header.length - 2)
    if (bad === 'signature') packet[0] = 0
    if (bad === 'width' || bad === 'height') packet.writeUInt16BE(8193, packet.indexOf(Buffer.of(255, 192)) + (bad === 'width' ? 7 : 5))
    const read = (...args) => {
      const bytes = source.read(...args)
      return args[0] ? packet : bytes
    }
    assert.equal(await canonRangePreview({ ...source, read }, 'preview'), undefined)
    assert.deepEqual(reads, [[0, 4096, false], [large, 32768, false]])
  }
})

test('an escape, progressive table, end marker or alignment padding may straddle the packet boundary', async () => {
  const start = jpeg().subarray(0, -2)
  start[start.indexOf(Buffer.of(255, 192)) + 1] = 194
  const scan = start.subarray(start.indexOf(Buffer.of(255, 218)))
  const end = Buffer.of(255, 217)
  const table = Buffer.concat([Buffer.of(255, 196, 0, 4, 255, 217), scan, end])
  const read = createCanonReader(bytes => bytes.length)
  for (const [before, tail] of [[1, Buffer.of(255, 0, 15, 255, 217)], [2, table], [3, table], [5, table],
    [1, end], [2, end], [16, end]]) {
    const image = Buffer.concat([start, Buffer.alloc(32768 - before - start.length), tail, Buffer.alloc(15)])
    const { source } = fixture({ image, thumbnail: jpeg() })
    const handle = { ...source, read: (at, length, job) => at
      ? image.subarray(at - large, at - large + length) : source.read(at, length, job) }
    assert.equal(await read(handle, 'preview'), image.length - 15)
  }
})

test('an oversized main image still bounds IFD1; two JPEGs in one strip stay unavailable', async () => {
  const { source, data, reads } = fixture()
  data.writeUInt32LE(12 * 1024 * 1024 + 1, 50)
  data.writeUInt32LE(large, ifd1 + 10)
  assert.equal(await canonRangePreview(source, 'tile'), undefined)
  assert.equal(reads.length, 2)
  for (const kind of ['tile', 'preview']) {
    const { source } = fixture({ image: Buffer.concat([jpeg(), jpeg()]) })
    const read = createCanonReader(() => 'rendered')
    assert.equal(await read(source, kind), undefined)
  }
})

test('buffered scan validation skips escaped bytes, restart markers, tables and later scans', async () => {
  const start = jpeg().subarray(0, -2)
  start[start.indexOf(Buffer.of(255, 192)) + 1] = 194
  const image = Buffer.concat([start, Buffer.of(255, 0, 217, 255, 208, 15),
    Buffer.of(255, 196, 0, 4, 255, 217), start.subarray(start.indexOf(Buffer.of(255, 218))),
    Buffer.of(255, 217), Buffer.alloc(15)])
  const read = createCanonReader(bytes => bytes.length)
  assert.equal(await read(fixture({ image }).source, 'preview'), image.length - 15)
})

test('a shared reader bounds work across handles, prioritizes inspection and drains cancellation', async () => {
  const a = fixture(), b = fixture(), c = fixture()
  const blocked = Promise.withResolvers(), release = Promise.withResolvers()
  let renders = 0, peak = 0, active = 0
  const read = createCanonReader(async () => {
    peak = Math.max(peak, ++active)
    if (++renders === 2) blocked.resolve()
    await release.promise
    active--
    return 'done'
  })
  const first = read(a.source, 'tile')
  const second = read(a.source, 'tile')
  const other = read(b.source, 'tile')
  await blocked.promise
  assert.equal(a.reads.length, 3)
  assert.equal(b.reads.length, 3)
  const jobs = Array.from({ length: 12 }, () => new AbortController())
  const queued = jobs.map(job => read(c.source, 'tile', job.signal))
  const inspect = read(c.source, 'preview')
  assert.equal(await read(c.source, 'tile'), undefined)
  const cancelled = queued.map(promise => assert.rejects(promise, { name: 'AbortError' }))
  for (const job of jobs) job.abort()
  await Promise.all(cancelled)
  assert.equal(c.reads.length, 0)
  const order = []
  inspect.then(() => order.push('preview'))
  second.then(() => order.push('tile'))
  release.resolve()
  assert.deepEqual(await Promise.all([first, other, inspect, second]), Array(4).fill('done'))
  assert.deepEqual(order, ['preview', 'tile'])
  assert.equal(peak, 2)
  assert.equal(active, 0)
  assert.equal(renders, 4)
  assert.equal(c.reads.length, 2)
})

test('cancelling an inspection waits for its renderer to settle before the next read', async () => {
  const started = Promise.withResolvers(), closed = Promise.withResolvers()
  const job = new AbortController(), { source, reads } = fixture()
  const read = createCanonReader(async () => {
    started.resolve()
    await closed.promise
    return true
  })
  const inspection = read(source, 'preview', job.signal)
  await started.promise
  job.abort()
  const next = read(source, 'preview')
  await setImmediate()
  assert.equal(reads.length, 2)
  closed.resolve()
  await assert.rejects(inspection, { name: 'AbortError' })
  assert.equal(await next, true)
  assert.equal(reads.length, 4)
})

test('invalid or missing thumbnail directories and strips never trigger a larger read', async () => {
  for (const [at, value, width = 4] of [
    [0, 0], [4, 12], [4, 4094], [8, 0], [16, 513, 2], [62, 9, 2],
    [66, 0], [66, 16], [66, ifd1 + 1], [66, large], [66, 0xffffffff],
    [ifd1, 513, 2], [ifd1 + 2, 0, 2], [ifd1 + 4, 3, 2], [ifd1 + 6, 2],
    [ifd1 + 10, ifd1], [ifd1 + 10, 0xffffffff], [ifd1 + 10, large - 1],
    [ifd1 + 16, 5, 2], [ifd1 + 18, 0], [ifd1 + 22, 0], [ifd1 + 22, 128 * 1024 + 1],
  ]) {
    const { data, source, reads } = fixture()
    data.writeUIntLE(value, at, width)
    assert.equal(await canonRangePreview(source, 'tile'), undefined)
    assert.deepEqual(reads, [[0, 4096, false], [ifd1, 4096, false]].slice(0, at < ifd1 ? 1 : 2), `${at}: ${value}`)
  }
  for (const duplicate of [[0x201, 4, small], [0x202, 4, 30], [0x103, 3, 1]]) {
    const { source, reads } = fixture({ extra: [duplicate] })
    assert.equal(await canonRangePreview(source, 'tile'), undefined)
    assert.equal(reads.length, 2)
  }
})

test('the preview budget, frame and orientation are independent of the file size', async () => {
  for (const [at, value] of [[38, 0], [38, 512 * 1024 + 2], [50, 12 * 1024 * 1024 + 1]]) {
    const { data, source, reads } = fixture()
    data.writeUInt32LE(value, at)
    assert.equal(await canonRangePreview(source, 'preview'), undefined)
    assert.deepEqual(reads, [[0, 4096, false]])
  }
  const wide = jpeg()
  wide.writeUInt16BE(513, wide.indexOf(Buffer.of(255, 192)) + 7)
  for (const thumbnail of [wide, jpeg(8), jpeg().subarray(0, -2), Buffer.concat([jpeg(), Buffer.alloc(16)])]) {
    const { source, reads } = fixture({ thumbnail, orientation: 6 })
    assert.equal(await canonRangePreview(source, 'tile'), undefined)
    assert.equal(reads.length, 3)
  }
})

test('refuses unapproved handles, missing or excess bytes and transport errors without disclosing paths', async () => {
  for (const size of [0, 4096, 2 ** 32, NaN, '40000']) {
    const { source, reads } = fixture()
    assert.equal(await canonRangePreview({ ...source, size }, 'tile'), undefined)
    assert.equal(reads.length, 0)
  }
  const { source, reads } = fixture()
  assert.equal(await canonRangePreview(source, 'original'), undefined)
  assert.equal(await canonRangePreview({ ...source, current: () => false }, 'preview'), undefined)
  assert.equal(reads.length, 0)
  for (const delta of [-1, 1, 32768]) {
    const read = (at, n, job) => source.read(at, n + delta, job)
    assert.equal(await canonRangePreview({ ...source, read }, 'tile'), undefined)
  }
  assert.equal(reads.length, 3)
  assert.equal(await canonRangePreview({ ...source, read() { throw new Error('/private/example') } }, 'tile'), undefined)
})

test('cancelling before or during a range request discards bytes and prevents the next request', async () => {
  const job = new AbortController()
  const denied = fixture()
  denied.source.current = () => { job.abort(); return false }
  await assert.rejects(canonRangePreview(denied.source, 'preview', job.signal), { name: 'AbortError' })
  assert.equal(denied.reads.length, 0)
  for (const stop of [0, 1, 2, 3]) {
    const { source, reads } = fixture()
    const controller = new AbortController()
    if (!stop) controller.abort()
    const read = (...args) => {
      const data = source.read(...args)
      if (reads.length === stop) controller.abort()
      return data
    }
    await assert.rejects(canonRangePreview({ ...source, read }, 'tile', controller.signal), { name: 'AbortError' })
    assert.equal(reads.length, stop)
  }
})
