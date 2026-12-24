// Read a File Station attachment in order, stopping before Studio rendering.
import { canonRangePreview } from './canon-ranges.mjs'
import { canonDirectory, photoMetadata } from './public/photo-metadata.js'
import { equipment } from './studio-preview.mjs'

export async function canonStream(ref, kind, { current, open }, signal) {
  const size = ref.bytes
  const tile = kind === 'tile'
  // A single 80 KiB range covered the five EOS 5D Mark IV thumbnails.
  // Other layouts may need one continuation. The tile's directory gives
  // us a length hint for inspection; always re-parse the fresh response.
  const maxPreview = 512 * 1024 + 12 * 1024 * 1024
  const limit = Math.min(size - 1, tile ? 640 * 1024 : ref.previewEnd ?? maxPreview)
  const first = tile ? Math.min(limit, 80 * 1024) : limit
  let reader, failure, prefix, responseEnd, used = 0
  let pending = Promise.resolve()

  async function start(from, end, job) {
    try {
      const result = await open(from, end, job)
      responseEnd = result.partial ? end : size
      reader = result.body.getReader()
    } catch (error) {
      failure = error
      throw error
    }
  }

  async function fill(end, job) {
    if (end > limit) throw new Error('Outside camera preview')
    while (used < end) {
      job.throwIfAborted()
      const { value, done } = await reader.read()
      if (done && used === responseEnd && responseEnd < limit) {
        job.throwIfAborted()
        await start(first, limit, job)
        continue
      }
      if (done || !value?.length || used + value.length > responseEnd || used + value.length >= size) {
        throw new Error('Invalid camera stream')
      }
      const n = Math.min(value.length, limit - used)
      prefix.set(value.subarray(0, n), used)
      used += n
    }
  }

  const source = {
    size,
    async current(job) {
      try {
        if (!await current(job)) return false
        job.throwIfAborted()
        if (!reader) {
          await start(0, first, job)
          prefix = Buffer.alloc(limit)
        }
        return true
      } catch (error) {
        failure = error
        return false
      }
    },
    read(offset, length, job) {
      // The common reader may request several consecutive packets at once.
      // Only one consumer advances the stream; directory windows can overlap.
      pending = pending.then(() => fill(offset + length, job))
      return pending.then(() => prefix.subarray(offset, offset + length))
    },
    endRead: () => reader?.cancel(),
  }
  const result = await canonRangePreview(source, kind, signal)
  // The shared reader hides decoder failures. Preserve DSM failures so
  // the tab can clear the selection on permission loss or session expiry.
  if (failure) throw failure
  if (!result || !tile) return result
  const strip = canonDirectory(new DataView(prefix.buffer, prefix.byteOffset, 4096), size)?.strip
  if (strip && strip.offset <= 512 * 1024) ref.previewEnd = Math.max(4096, strip.offset + strip.length)
  const meta = await photoMetadata(new Blob([prefix.subarray(0, Math.min(used, 512 * 1024))]), signal)
  for (const key of ['camera', 'lens']) {
    if (!equipment(meta[key])) delete meta[key]
  }
  return { jpeg: result.content.toString('base64'), meta }
}
