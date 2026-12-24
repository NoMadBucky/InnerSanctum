// Shared by the Studio reader and an offline study using browser File slices.
// Only the renderer sees the embedded bytes. No filenames or fallback reads.
import { canonDirectory, canonFrame, canonPadding, photoMetadata } from './public/photo-metadata.js'

const directorySize = 4096
const packetSize = 32 * 1024
const maxOffset = 512 * 1024
const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.length)

// The first packet must contain a usable frame before allocating the strip
// or requesting its remaining packets. Reuse it in the final image.
async function readImage({ offset, length }, edge, read, job) {
  if (offset > maxOffset) return
  const first = await read(offset, Math.min(length, packetSize), job)
  if (length <= packetSize) return first
  if (!canonFrame(view(first), length, edge, true)) return
  const stop = new AbortController()
  const signal = AbortSignal.any([job, stop.signal])
  const data = new Uint8Array(length)
  data.set(first)
  let next = first.length
  async function worker() {
    try {
      while (next < length) {
        signal.throwIfAborted()
        const at = next
        const amount = Math.min(length - at, packetSize)
        next += amount
        data.set(await read(offset + at, amount, signal), at)
      }
    } catch {
      stop.abort()
    }
  }
  // Stop scheduling on failure and drain every in-flight request before
  // another user of this handle can start (or the caller can close it).
  await Promise.all(Array.from({ length: Math.min(8, Math.ceil(length / packetSize) - 1) }, worker))
  signal.throwIfAborted()
  return data
}

async function inspect({ source, size, tile, job }, render, isPacket) {
  async function current() {
    job.throwIfAborted()
    const valid = await source.current(job)
    job.throwIfAborted()
    return valid === true
  }
  async function read(offset, length, signal) {
    signal.throwIfAborted()
    if (length > packetSize || offset + length > size) throw new Error('Invalid range')
    const bytes = await source.read(offset, length, signal)
    signal.throwIfAborted()
    if (!isPacket(bytes) || bytes.length !== length) throw new Error('Unexpected byte count')
    return bytes
  }
  const edge = tile ? 512 : 8192
  let main, directory, bytes
  try {
    if (!await current()) return
    main = canonDirectory(view(await read(0, directorySize, job)), size)
    if (!main) return
    directory = main
    if (tile) {
      const { next, mainOffset = size } = main
      if (next < main.end || next % 2 || next > maxOffset || next + 6 > mainOffset) return
      // Follow IFD1 once, even when the thumbnail is missing.
      const window = await read(next, Math.min(directorySize, mainOffset - next), job)
      directory = canonDirectory(view(window), size, next)
      if (!directory?.strip || directory.strip.offset + directory.strip.length > mainOffset) return
    }
    if (!directory.strip) return
    bytes = await readImage(directory.strip, edge, read, job)
  } finally {
    // Stop a sequential attachment before decoding, including on early exit.
    if (source.endRead) await source.endRead()
  }
  if (!bytes) return
  const padding = canonPadding(view(bytes))
  if (padding === undefined) return
  const image = bytes.subarray(0, bytes.length - padding)
  if (!canonFrame(view(image), image.length, edge, true)) return
  const inner = await photoMetadata(new Blob([image.subarray(0, 16384)]), job)
  const outer = directory.orientation ?? main.orientation
  if (inner.orientation && outer && inner.orientation !== outer) return
  const orientation = inner.orientation ?? outer ?? 1
  const result = await render(image, orientation, !!inner.orientation, job)
  if (result && await current()) return result
}

// One reader per processing environment. Reserve space for a page of twelve
// tiles and a comparison. A large image gets the whole reader to itself.
export function createCanonReader(render, isPacket = value => value instanceof Uint8Array,
  withSource = (source, use) => use(source)) {
  const waiting = [], active = new Set()
  let inspecting = false
  function start() {
    while (!inspecting && active.size < 2 && waiting.length) {
      const preview = waiting.findIndex(entry => !entry.tile)
      if (preview !== -1 && active.size) return
      const i = preview === -1 ? waiting.findIndex(entry => !active.has(entry.source)) : preview
      if (i === -1) return
      const [entry] = waiting.splice(i, 1)
      entry.job.removeEventListener('abort', entry.cancel)
      active.add(entry.source)
      inspecting = !entry.tile
      run(entry)
    }
  }
  async function run(entry) {
    let result
    try {
      // A transport can open a file after admission. Keep the slot and
      // per-file exclusion through its final identity check and cleanup.
      result = await withSource(entry.source, source => inspect({ ...entry, source }, render, isPacket))
    } catch { /* Transport and decoder diagnostics can contain private data. */ }
    active.delete(entry.source)
    inspecting = false
    entry.finish(result)
    start()
  }
  return async function preview(source, kind, signal) {
    signal?.throwIfAborted()
    const size = source?.size, tile = kind === 'tile'
    if ((!tile && kind !== 'preview') || !Number.isSafeInteger(size) || size <= directorySize || size > 0xffffffff) return
    if (waiting.length >= 14) return
    const timeout = AbortSignal.timeout(30_000)
    const job = signal ? AbortSignal.any([signal, timeout]) : timeout
    const result = await new Promise(finish => {
      const entry = { source, size, tile, job, finish, cancel() {
        waiting.splice(waiting.indexOf(entry), 1)
        finish()
        start()
      } }
      job.addEventListener('abort', entry.cancel, { once: true })
      waiting.push(entry)
      start()
    })
    signal?.throwIfAborted()
    if (!job.aborted) return result
  }
}
