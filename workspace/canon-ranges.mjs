// Studio reader for already authorized CR2 files. No paths,
// directory listing, credentials, HTTP routes or full download fallback.
import { createCanonReader } from './canon-reader.js'
import { studioPreview } from './studio-preview.mjs'

async function cameraJPEG(bytes, orientation, oriented, signal) {
  // ImageIO rotates JPEGs with an orientation. For a bare stream supply
  // just the CR2 orientation in memory. Never apply both transforms.
  let input = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length)
  if (!oriented && orientation !== 1) {
    const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000000000000000000', 'hex')
    exif.writeUInt16LE(orientation, 28)
    input = Buffer.concat([input.subarray(0, 2), exif, input.subarray(2)])
  }
  const { type, content, meta } = await studioPreview(input, signal, 'jpg')
  if ((meta.orientation ?? 1) !== orientation) return
  return { type, content, rendition: 'Embedded camera JPEG' }
}

// Reuse one token per authorized occurrence and revision. The transport
// binds open(signal, 'read' | 'verify') to that file and compares both
// handles to the same expected identity and revision on current(). Require
// read permission on both opens. Never accept a browser-supplied path.
const openers = new WeakMap()
export function canonFile(size, open) {
  if (typeof open !== 'function') throw new TypeError('Missing file opener')
  const file = Object.freeze({ size })
  openers.set(file, open)
  return file
}

async function withHandle(file, use) {
  const open = openers.get(file)
  if (open === undefined) return use(file) // Already open, caller-owned.
  if (open === null) return // A previous close failed.
  let handle
  async function release() {
    const closing = handle
    handle = undefined
    if (!closing) return
    // Cleanup must run even on lock. The transport must tear down the
    // connection on expiry and settle close only after draining its work.
    const deadline = AbortSignal.timeout(5_000)
    try {
      if (await closing.close(deadline) === false) throw new Error('Close failed')
      deadline.throwIfAborted()
    } catch (error) {
      openers.set(file, null)
      throw error
    }
  }
  try {
    return await use({
      read: (offset, length, signal) => handle.read(offset, length, signal),
      async current(signal) {
        const recheck = !!handle
        if (recheck) {
          // Samba can keep the prior timestamp visible to a second open
          // until the original closes. Check both sides of that boundary.
          if (await handle.current(signal) !== true) return false
          await release()
          signal.throwIfAborted()
        }
        handle = await open(signal, recheck ? 'verify' : 'read')
        signal.throwIfAborted()
        return handle?.size === file.size && typeof handle.close === 'function' && await handle.current(signal)
      },
    })
  } finally {
    await release()
  }
}

// The transport must bound transfers before buffering, honor cancellation
// and reject failed closes. Each offset read returns exactly length bytes.
export const canonRangePreview = createCanonReader(cameraJPEG, Buffer.isBuffer, withHandle)
