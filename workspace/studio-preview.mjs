import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { photoLabel } from './public/photo-inventory.js'

const worker = join(import.meta.dirname, 'studio-preview.swift')
const maxInput = 32 * 1024 * 1024
const maxPreview = 4 * 1024 * 1024
const maxHeader = 4096
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')
const stills = new Set('jpg jpeg jpe jfif png gif webp tif tiff heic heif hif avif'.split(' '))
const raw = new Set('dng cr2 cr3 nef arw raf orf rw2'.split(' '))

export function studioExtension(name) {
  const ext = name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase()
  if (stills.has(ext) || raw.has(ext)) return ext
}

// ImageIO can report a complete PNG and return blank pixels for a corrupt IDAT.
// Verify the chunk checksums without inflating the image in the server process.
function checkPNG(bytes) {
  let at = 8, hasPixels = false
  for (let i = 0; i < 16384 && at + 12 <= bytes.length; i++) {
    const size = bytes.readUInt32BE(at)
    const end = at + 8 + size
    if (end + 4 > bytes.length || crc32(bytes.subarray(at + 4, end)) !== bytes.readUInt32BE(end)) break
    const kind = bytes.toString('latin1', at + 4, at + 8)
    if (kind === 'IDAT' && size) hasPixels = true
    if (kind === 'IEND') {
      if (hasPixels && size === 0 && end + 4 === bytes.length) return
      break
    }
    at = end + 4
  }
  throw new Error('Invalid PNG')
}

function render(bytes, signal, ext) {
  return new Promise((resolve, reject) => {
    // execFile can report cancellation before the worker has exited.
    // Retain the slot until its streams and process have actually closed.
    let failure, result
    // Only a known camera extension reaches the worker. Never pass a NAS name or path.
    const child = execFile('/usr/bin/swift', raw.has(ext) ? [worker, ext] : [worker], {
      cwd: '/', env: { PATH: '/usr/bin:/bin' }, signal, timeout: 25_000, killSignal: 'SIGKILL',
      encoding: 'buffer', maxBuffer: maxHeader + 1 + maxPreview,
    }, (error, output) => {
      failure ||= error
      result = output
    })
    child.once('close', () => failure ? reject(failure) : resolve(result))
    child.stdin.on('error', error => {
      failure = error
      child.kill('SIGKILL')
    })
    child.stdin.end(bytes)
  })
}

export function equipment(value) {
  if (photoLabel(value) && /^[ -~]+$/.test(value) && !/[<>\\]|\b(?:www\.|[a-z][\w+.-]*:)/i.test(value)) return value.trim()
}

function metadata({ width, height, orientation, make, model, lens, original, offset }) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
      || Math.max(width, height) > 32768 || width * height > 100_000_000) throw new Error('Invalid image dimensions')
  const meta = { width, height }
  if (Number.isInteger(orientation) && orientation >= 1 && orientation <= 8) meta.orientation = orientation
  make = equipment(make)
  model = equipment(model)
  lens = equipment(lens)
  if (make && model && !model.toLowerCase().startsWith(make.toLowerCase())) meta.camera = `${make} ${model}`
  else if (make || model) meta.camera = model || make
  if (lens) meta.lens = lens

  // Match photo-metadata.js: round-trip solely for validation, never shift the camera's local day.
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)$/.exec(original)
  if (parts && parts[1] !== '0000') {
    const [, year, month, day, time] = parts
    const date = `${year}-${month}-${day}`
    const stamp = `${date}T${time}.000Z`
    const check = new Date(stamp)
    if (Number.isFinite(check.getTime()) && check.toISOString() === stamp) {
      meta.date = date
      meta.time = time
      if (/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(offset)) meta.offset = offset
    }
  }
  return meta
}

// ImageIO also recovers truncated JPEGs. Require a nonempty first scan and an end marker.
function jpegScan(jpeg, segment) {
  const end = jpeg.length - 2
  if (end < 2 || jpeg.readUInt16BE() !== 0xffd8 || jpeg.readUInt16BE(end) !== 0xffd9) throw new Error('Invalid JPEG')
  let at = 2
  for (let i = 0; i < 1024 && at + 4 < end; i++) {
    if (jpeg[at] !== 0xff) break
    if (jpeg[at + 1] === 0xff) {
      at++
      continue
    }
    const marker = jpeg.readUInt16BE(at)
    const length = jpeg.readUInt16BE(at + 2)
    const next = at + 2 + length
    if (length < 2 || next >= end) break
    if (marker === 0xffda) {
      if (length < 8 || length !== 6 + 2 * jpeg[at + 4] || (jpeg[next] === 0xff && jpeg[next + 1] !== 0)) break
      return at
    }
    segment?.(marker, jpeg.subarray(at, next))
    at = next
  }
  throw new Error('Invalid JPEG scan')
}

// Even a fresh sRGB bitmap gets EXIF and Photoshop segments from ImageIO.
// Copy only the coding tables, frame and scan of the worker's baseline JPEG.
function previewJPEG(jpeg) {
  if (jpeg.length > maxPreview) throw new Error('Oversized preview')
  const parts = [jpeg.subarray(0, 2)]
  let frame = false
  const scan = jpegScan(jpeg, (marker, bytes) => {
    if (marker === 0xfffe || (marker >= 0xffe0 && marker <= 0xffef)) return
    if (marker === 0xffc0) {
      const height = bytes.readUInt16BE(5), width = bytes.readUInt16BE(7)
      if (frame || !width || !height || Math.max(width, height) > 2048) throw new Error('Invalid JPEG frame')
      frame = true
    } else if (![0xffc4, 0xffdb, 0xffdd].includes(marker)) throw new Error('Unexpected JPEG segment')
    parts.push(bytes)
  })
  if (!frame) throw new Error('Missing JPEG frame')
  // Inside a single scan, 0xff may only be escaped or introduce a restart marker.
  const start = scan + 2 + jpeg.readUInt16BE(scan + 2)
  for (let i = jpeg.indexOf(0xff, start); i < jpeg.length - 2; i = jpeg.indexOf(0xff, i + 2)) {
    const code = jpeg[i + 1]
    if (code !== 0 && !(code >= 0xd0 && code <= 0xd7)) throw new Error('Unexpected JPEG marker')
  }
  parts.push(jpeg.subarray(scan))
  // Avoid sharing a pool slab with the worker header, even for tiny previews.
  const result = Buffer.alloc(parts.reduce((n, part) => n + part.length, 0))
  let offset = 0
  for (const part of parts) offset += part.copy(result, offset)
  return result
}

export async function studioPreview(bytes, signal, ext) {
  signal?.throwIfAborted()
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > maxInput) throw new TypeError('Invalid image input')
  if (ext !== undefined && !raw.has(ext) && !stills.has(ext)) throw new TypeError('Invalid image extension')
  try {
    if (bytes.subarray(0, 8).equals(pngSignature)) checkPNG(bytes)
    if (bytes[0] === 0xff && bytes[1] === 0xd8) jpegScan(bytes)
    const output = await render(bytes, signal, ext)
    signal?.throwIfAborted()
    const split = output.indexOf(10)
    if (split < 1 || split > maxHeader) throw new Error('Invalid preview header')
    const meta = metadata(JSON.parse(output.toString('utf8', 0, split)))
    return { type: 'image/jpeg', content: previewJPEG(output.subarray(split + 1)), meta }
  } catch {
    signal?.throwIfAborted()
    // Child diagnostics can contain source data. Never propagate them to callers or logs.
    throw new Error('Unable to render image preview')
  }
}
