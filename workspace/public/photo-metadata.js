const textTags = {
  0x010f: 'make', 0x0110: 'model', 0xa434: 'lens',
  0x9003: 'original', 0x9011: 'offset',
}
const sizeTags = { 0x0100: 'width', 0x0101: 'height', 0xa002: 'pixelWidth', 0xa003: 'pixelHeight' }

function capture({ original, offset }) {
  const parts = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(original)
  if (!parts || parts[1] === '0000') return {}
  const [, year, month, day, time] = parts
  const date = `${year}-${month}-${day}`
  // Round-trip just for calendar validation. Keep the camera's local day and time.
  const stamp = `${date}T${time}`
  const check = new Date(`${stamp}Z`)
  if (!Number.isFinite(check.getTime()) || check.toISOString().slice(0, 19) !== stamp) return {}
  const result = { date, time }
  if (/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(offset)) result.offset = offset
  return result
}

function tiff(view) {
  const size = view.byteLength
  if (size < 8) return {}
  const little = view.getUint16(0) === 0x4949
  const short = at => view.getUint16(at, little)
  const long = at => view.getUint32(at, little)
  if ((!little && short(0) !== 0x4d4d) || short(2) !== 42) return {}

  const tags = {}
  function directory(start) {
    if (!start || start < 8 || start + 2 > size) return
    const entries = short(start)
    if (entries > 512 || start + 2 + entries * 12 > size) return
    for (let i = 0; i < entries; i++) {
      const at = start + 2 + i * 12
      const tag = short(at), type = short(at + 2), count = long(at + 4)
      const field = at + 8
      if (textTags[tag] && type === 2 && count && count <= 256) {
        const offset = count <= 4 ? field : long(field)
        if (offset < 8 || offset + count > size) continue
        const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, count)
        const text = String.fromCharCode(...bytes).replace(/\0+$/, '')
        if (/^[ -~]+$/.test(text) && text.trim()) tags[textTags[tag]] = text.trim()
      } else if (count === 1) {
        if (tag === 0x8769 && type === 4) tags.exif = long(field)
        if (tag === 0x0112 && type === 3) tags.orientation = short(field)
        if (sizeTags[tag] && (type === 3 || type === 4)) {
          tags[sizeTags[tag]] = type === 3 ? short(field) : long(field)
        }
      }
    }
  }

  // Follow only IFD0 and its ExifIFD pointer, never thumbnail or GPS directories.
  directory(long(4))
  directory(tags.exif)
  const result = capture(tags)
  const { make, model, lens, orientation } = tags
  if (make && model && !model.toLowerCase().startsWith(make.toLowerCase())) result.camera = `${make} ${model}`
  else if (model || make) result.camera = model || make
  if (lens) result.lens = lens
  if (orientation >= 1 && orientation <= 8) result.orientation = orientation
  if (tags.pixelWidth || tags.width) result.width = tags.pixelWidth || tags.width
  if (tags.pixelHeight || tags.height) result.height = tags.pixelHeight || tags.height
  return result
}

const fourCC = (view, at) => String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, 4))
const exifHeader = (view, at, length) => length >= 6 && fourCC(view, at) === 'Exif' && view.getUint16(at + 4) === 0

function jpeg(view) {
  const frame = {}
  let exif, at = 2
  for (let i = 0; i < 512 && at < view.byteLength; i++) {
    if (view.getUint8(at++) !== 0xff) break
    while (at < view.byteLength && view.getUint8(at) === 0xff) at++
    if (at + 3 > view.byteLength) break
    const marker = view.getUint8(at++)
    if (marker === 0xda || marker === 0xd9) break // Start of scan or end of image.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    const length = view.getUint16(at)
    if (length < 2 || at + length > view.byteLength) break
    if (!exif && marker === 0xe1 && exifHeader(view, at + 2, length - 2)) {
      // TIFF offsets must stay inside this Exif APP1 segment.
      exif = tiff(new DataView(view.buffer, at + 8, length - 8))
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) &&
        length >= 11 && length === 8 + 3 * view.getUint8(at + 7)) {
      const height = view.getUint16(at + 3), width = view.getUint16(at + 5)
      if (width && height) Object.assign(frame, { width, height })
    }
    at += length
  }
  return { ...exif, ...frame }
}

function chunks(view, png) {
  const end = png ? view.byteLength : Math.min(view.byteLength, 8 + view.getUint32(4, true))
  const frame = {}
  let at = png ? 8 : 12
  for (let i = 0; i < 512 && at + 8 <= end; i++) {
    // PNG: length, type, payload, CRC. WebP: type, length, payload, optional padding.
    const type = fourCC(view, at + (png ? 4 : 0))
    const length = view.getUint32(at + (png ? 0 : 4), !png)
    at += 8
    const next = at + length + (png ? 4 : length % 2)
    if (next > end || (png && type === 'IEND')) break
    if (type === (png ? 'eXIf' : 'EXIF')) {
      const skip = !png && exifHeader(view, at, length) ? 6 : 0
      return { ...tiff(new DataView(view.buffer, at + skip, length - skip)), ...frame }
    }
    if (png && type === 'IHDR' && length === 13) {
      const width = view.getUint32(at), height = view.getUint32(at + 4)
      if (width && height && width < 2 ** 31 && height < 2 ** 31) Object.assign(frame, { width, height })
    } else if (!png && type === 'VP8X' && length === 10) {
      // Canvas dimensions are stored as little-endian 24-bit values minus one.
      const dimension = pos => 1 + view.getUint16(pos, true) + view.getUint8(pos + 2) * 65536
      frame.width = dimension(at + 4)
      frame.height = dimension(at + 7)
    }
    at = next
  }
  return frame
}

export async function photoMetadata(file, signal) {
  signal?.throwIfAborted()
  const limit = Math.min(file.size, 512 * 1024)
  const buffer = await file.slice(0, limit).arrayBuffer()
  signal?.throwIfAborted()
  const view = new DataView(buffer, 0, Math.min(buffer.byteLength, limit))
  if (view.byteLength >= 2 && view.getUint16(0) === 0xffd8) return jpeg(view)
  if (view.byteLength >= 12) {
    if (fourCC(view, 0) === 'RIFF' && fourCC(view, 8) === 'WEBP') return chunks(view, false)
    if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) return chunks(view, true)
  }
  return tiff(view)
}

// Read exactly one directory. An IFD1 window starts at the absolute offset
// recorded after IFD0. No Exif, GPS, MakerNote or RAW pointers are followed.
export function canonDirectory(view, fileSize, ifd1) {
  const thumbnail = ifd1 !== undefined
  if (thumbnail && (!Number.isSafeInteger(ifd1) || ifd1 < 16 || ifd1 % 2)) return
  if (!thumbnail && (view.byteLength < 16 || fourCC(view, 0) !== 'II*\0' || fourCC(view, 8) !== 'CR\x02\0')) return
  const short = at => view.getUint16(at, true)
  const long = at => view.getUint32(at, true)
  const start = thumbnail ? 0 : long(4)
  if ((!thumbnail && start < 16) || start % 2 || start + 2 > view.byteLength) return
  const entries = short(start)
  const end = start + 2 + entries * 12 + 4
  if (entries > 512 || end > view.byteLength || (ifd1 ?? 0) + end > fileSize) return

  const location = thumbnail ? 0x0201 : 0x0111
  const bytes = thumbnail ? 0x0202 : 0x0117
  const fields = {}
  for (let i = 0; i < entries; i++) {
    const at = start + 2 + i * 12
    const tag = short(at), type = short(at + 2)
    const shortOnly = tag === 0x0103 || tag === 0x0112
    if (!shortOnly && tag !== location && tag !== bytes) continue
    // Only unambiguous, inline scalars. IFD1 JPEG pointers are LONGs.
    if (tag in fields || long(at + 4) !== 1) return
    if (shortOnly && type !== 3) return
    if (!shortOnly && type !== 4 && (thumbnail || type !== 3)) return
    fields[tag] = type === 3 ? short(at + 8) : long(at + 8)
  }
  const orientation = fields[0x0112]
  if (orientation !== undefined && (orientation < 1 || orientation > 8)) return
  const directory = { end: (ifd1 ?? 0) + end, next: long(end - 4), orientation }
  const offset = fields[location], length = fields[bytes]
  const limit = thumbnail ? 128 * 1024 : 12 * 1024 * 1024
  const jpeg = fields[0x0103] === 6 || thumbnail && fields[0x0103] === undefined
  // IFD1 and its thumbnail must precede the main image, even when that
  // image is too large to inspect or uses an unsupported compression.
  if (!thumbnail && offset !== undefined) {
    if (offset < directory.end || offset >= fileSize) return
    directory.mainOffset = offset
  }
  if (jpeg && offset >= directory.end && length > 0 && length <= limit && offset + length <= fileSize) {
    directory.strip = { offset, length }
  }
  return directory
}

// Validate the JPEG frame itself. Exif dimensions and other embedded images don't count.
export function canonFrame(view, size, edge = 65535, checkScan = false) {
  if (view.byteLength < 2 || view.getUint16(0) !== 0xffd8) return false
  let components, at = 2
  for (let i = 0; i < 512 && at < view.byteLength; i++) {
    if (view.getUint8(at++) !== 0xff) return false
    while (at < view.byteLength && view.getUint8(at) === 0xff) at++
    if (at + 3 > view.byteLength) return false
    const marker = view.getUint8(at++)
    const length = view.getUint16(at)
    if (length < 2 || at + length > view.byteLength) return false
    if (marker === 0xc0 || marker === 0xc2) { // Baseline or progressive, 8-bit.
      if (components || length < 11 || view.getUint8(at + 2) !== 8) return false
      components = view.getUint8(at + 7)
      if ((components !== 1 && components !== 3) || length !== 8 + 3 * components) return false
      const height = view.getUint16(at + 3), width = view.getUint16(at + 5)
      if (!width || !height || Math.max(width, height) > edge || width * height > 40_000_000) return false
    } else if (marker === 0xda) { // Start of scan; leave entropy decoding to the image decoder.
      if (!components || length < 8 || at + length >= size - 2) return false
      const count = view.getUint8(at + 2)
      if (count < 1 || count > components || length !== 6 + 2 * count) return false
      return !checkScan || (at + length <= 16384 && singleImage(view, at + length, size))
    } else if (marker !== 0xdb && marker !== 0xc4 && marker !== 0xdd &&
               marker !== 0xfe && (marker < 0xe0 || marker > 0xef)) return false
    at += length
  }
  return false
}

// Inspect the first packet before requesting the rest. A marker can cross
// the packet boundary. Recheck the complete, unpadded strip before decoding.
function singleImage(view, at, size) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
  const partial = bytes.length < size
  let scanning = true, markers = 0
  while (at < bytes.length) {
    if (scanning) at = bytes.indexOf(0xff, at)
    if (at < 0) return partial
    if (bytes[at] !== 0xff) return false
    while (bytes[at] === 0xff) at++
    if (at === bytes.length) return partial
    const marker = bytes[at++]
    if (scanning && (marker === 0 || marker >= 0xd0 && marker <= 0xd7)) continue
    if (marker === 0xd9) return partial ? size - at <= 15 : at === size
    if (++markers > 512) return false
    if (![0xda, 0xc4, 0xdb, 0xdd, 0xfe].includes(marker) && (marker < 0xe0 || marker > 0xef)) return false
    if (at + 2 > bytes.length) return partial
    const length = view.getUint16(at)
    scanning = marker === 0xda
    if (length < (scanning ? 8 : 2) || at + length > size - 2) return false
    at += length
  }
  return partial
}

// Allow up to 15 zero bytes of alignment padding after EOI.
export function canonPadding(tail) {
  let end = tail.byteLength
  while (end > 2 && tail.byteLength - end < 15 && tail.getUint8(end - 1) === 0) end--
  if (end >= 2 && tail.getUint16(end - 2) === 0xffd9) return tail.byteLength - end
}

export async function canonPreview(file, signal) {
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(file?.size) || file.size < 16 || typeof file.slice !== 'function') return
  const limit = 16 * 1024
  async function read(blob) {
    const buffer = await blob.arrayBuffer()
    signal?.throwIfAborted()
    return new DataView(buffer)
  }
  const strip = canonDirectory(await read(file.slice(0, Math.min(file.size, limit))), file.size)?.strip
  if (!strip) return
  const data = file.slice(strip.offset, strip.offset + strip.length)
  const padding = canonPadding(await read(data.slice(-17)))
  if (padding === undefined) return
  const preview = data.slice(0, strip.length - padding, 'image/jpeg')
  if (canonFrame(await read(preview.slice(0, limit)), preview.size)) return preview
}
