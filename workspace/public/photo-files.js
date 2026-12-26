import { canonPreview, photoMetadata } from './photo-metadata.js'
import { photoPath } from './photo-inventory.js'

// The picker supplies Files. A name is useful for classification and display,
// never as a URL or a request to read a path on the server.
const images = {
  jpg: 'jpeg', jpeg: 'jpeg', jpe: 'jpeg', jfif: 'jpeg', png: 'png', apng: 'apng', webp: 'webp', gif: 'gif',
  avif: 'avif', heic: 'heic', heif: 'heif', hif: 'heif', tif: 'tiff', tiff: 'tiff', bmp: 'bmp', jxl: 'jxl',
}
const movies = {
  mp4: 'mp4', m4v: 'mp4', mov: 'quicktime', webm: 'webm', mpg: 'mpeg', mpeg: 'mpeg',
  mkv: 'x-matroska', avi: 'x-msvideo', mts: 'mp2t', m2ts: 'mp2t', '3gp': '3gpp', ogv: 'ogg',
}
const raw = new Set(('3fr ari arw bay cap cin cr2 cr3 crw cs1 dc2 dcr dng erf fff gpr iiq k25 kdc mdc mef mos mrw ' +
  'nef nrw orf ori pef ptx pxn raf raw rw2 rwl rwz sr2 srf srw x3f').split(' '))
// Preserve the Design category in Files for native artwork. These sources
// can be reviewed alongside their published renditions without decoding
// them. Leave page-layout documents and 3D scenes out of the image queue.
export const artworkExtensions = new Set('afdesign afphoto ai ait cdr cgm eps epsf epsi fig odg procreate sketch xd'.split(' '))
// Listing is deliberately broader than decoding. Share this extension list
// across Files, project assets, Mac review, Gather and File Station. A name
// alone never makes an original eligible for a new kind of preview.
export const stillExtensions = new Set([...Object.keys(images), ...raw,
  ...artworkExtensions,
  ...('aseprite avifs bpg clip cur dds dib dpx emf exr farbfeld fit fits fts hdr heics heifs icb icns ico iff ' +
    'insp j2c j2k jfi jif jng jp2 jpc jpf jpm jps jpx jxr kra ktx ktx2 mng mpo ora pam pbm pcx pfm pgm pic pict pjpe ' +
    'pjpeg pnm ppm psb psd pspimage pxd pxm qoi ras rgb rgba sai sai2 sgi svg svgz tga vda vst wbmp wdp wmf xbm xcf xpm').split(' ')])
const extension = name => name.match(/\.([a-z0-9]{1,10})$/i)?.[1].toLowerCase()
export const stillImage = item => stillExtensions.has(extension(item.name))
const companions = new Set(['xmp', 'aae', 'acr', 'dop', 'thm', 'pp3', 'arp', 'rrdata', 'redlamp', 'lrv', 'srt', 'json'])
const mib = 1024 * 1024

export function describePhoto(item) {
  const ext = extension(item.name)
  const kind = Object.hasOwn(images, ext) ? 'photo' : Object.hasOwn(movies, ext) ? 'video'
    : raw.has(ext) ? 'raw' : stillExtensions.has(ext) ? 'still' : companions.has(ext) ? 'sidecar' : 'other'
  return {
    title: item.name, format: ext?.toUpperCase() || 'File', kind, video: kind === 'video',
    mime: kind === 'photo' ? `image/${images[ext]}` : kind === 'video' ? `video/${movies[ext]}` : '',
  }
}

export function pickedPhoto(file) {
  const path = file.webkitRelativePath || file.name
  const parts = path.split('/')
  if (!photoPath(path, file.name) || parts.some(p => !p || p.startsWith('.')
    || /^(OKF|SourceFiles)$|\.(photoslibrary|photolibrary|aplibrary|app|bundle|lrdata|lrlibrary)$/i.test(p))) return
  return {
    id: crypto.randomUUID(), file, path, name: file.name, size: file.size, modified: file.lastModified,
    ...describePhoto(file), favorite: false, meta: {},
  }
}

// Cap full reads for the optional byte comparison. Large movies still play
// through a local blob URL. Never fingerprint thumbnails or partial files.
export function canCheck(item) {
  return !!item.file && !item.sha256 && checkable(item)
}

function checkable(item) {
  return item.kind !== 'other' && item.size > 0 && item.size <= 32 * mib
}

export function canReconnect(item) {
  return !item.file && !!item.sha256 && checkable(item)
}

// Only the picker supplies file handles. Require a unique relative path in
// both lists before offering to compare any bytes, even for flat selections.
export function reconnectCandidates(records, picked) {
  function paths(items) {
    const index = new Map()
    for (const item of items) index.set(item.path, index.has(item.path) ? null : item)
    return index
  }
  const files = paths(picked), pairs = []
  for (const record of paths(records).values()) {
    if (!record || !canReconnect(record)) continue
    const item = files.get(record.path)
    if (item && item.size === record.size && canCheck(item)) pairs.push({ record, item })
  }
  return pairs
}

export async function checkPhoto(item, job) {
  if (!canCheck(item)) return
  job.throwIfAborted()
  const bytes = await item.file.arrayBuffer()
  job.throwIfAborted()
  if (bytes.byteLength !== item.size) throw new Error('File changed')
  const sum = await crypto.subtle.digest('SHA-256', bytes)
  job.throwIfAborted()
  return Array.from(new Uint8Array(sum), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function mediaURL(blob, signal) {
  signal.throwIfAborted()
  const url = URL.createObjectURL(blob)
  signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
  return url
}

// Display SVG only as an image with an opaque data origin.
export async function imageURL(blob, signal) {
  if (blob.type !== 'image/svg+xml') return mediaURL(blob, signal)
  signal.throwIfAborted()
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  signal.throwIfAborted()
  return url
}

export function stopMovie(video) {
  video.pause()
  video.removeAttribute('src')
  video.load()
}

// Keep small display copies for the contact sheet and release the source
// decoder after each conversion.
export async function displayCopy(item, job, edge = 540) {
  job.throwIfAborted()
  const media = document.createElement(item.video ? 'video' : 'img')
  const svg = item.blob.type === 'image/svg+xml'
  const url = svg ? await imageURL(item.blob, job) : URL.createObjectURL(item.blob)
  try {
    await new Promise((resolve, reject) => {
      const finish = callback => () => {
        clearTimeout(timer)
        job.removeEventListener('abort', fail)
        callback()
      }
      const fail = finish(() => reject(new Error('Could not load media')))
      const timer = setTimeout(fail, item.video ? 6000 : 12000)
      job.addEventListener('abort', fail, { once: true })
      media.onerror = fail
      if (item.video) {
        media.muted = media.playsInline = media.disableRemotePlayback = true
        media.preload = 'metadata'
        media.onloadedmetadata = () => {
          if (Number.isFinite(media.duration)) item.duration = media.duration
          media.currentTime = Math.min(.1, (item.duration || 1) / 2)
        }
        media.onseeked = finish(resolve)
      } else media.onload = finish(resolve)
      media.src = url
    })
    job.throwIfAborted()
    const width = media.naturalWidth || media.videoWidth
    const height = media.naturalHeight || media.videoHeight
    if (!width || !height) throw new Error('No frame')
    // A reduced RAW can still contain a full-size JPEG. Never copy those
    // dimensions back to the original or its inventory record.
    if (!item.cameraJpeg) {
      item.dimensions = `${width} × ${height}`
      if (!item.video && !item.meta.width && !item.meta.height) Object.assign(item.meta, { width, height })
    }
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, edge / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
    const orientation = item.cameraJpeg?.orientation ?? 1
    canvas.width = orientation >= 5 ? h : w
    canvas.height = orientation >= 5 ? w : h
    const paint = canvas.getContext('2d')
    paint.fillStyle = '#eff0e8'
    paint.fillRect(0, 0, canvas.width, canvas.height)
    if (orientation > 1) {
      // Transform about the center; EXIF 5–8 exchange the axes.
      const matrix = {
        2: [-1, 0, 0, 1], 3: [-1, 0, 0, -1], 4: [1, 0, 0, -1],
        5: [0, 1, 1, 0], 6: [0, 1, -1, 0], 7: [0, -1, -1, 0], 8: [0, -1, 1, 0],
      }
      paint.setTransform(...matrix[orientation], canvas.width / 2, canvas.height / 2)
      paint.translate(-w / 2, -h / 2)
    }
    paint.drawImage(media, 0, 0, w, h)
    const copy = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', edge > 540 ? .92 : .84))
    job.throwIfAborted()
    return copy
  } finally {
    media.onerror = media.onload = media.onloadedmetadata = media.onseeked = null
    if (item.video) stopMovie(media)
    else media.removeAttribute('src')
    if (!svg) URL.revokeObjectURL(url)
  }
}

// A separate display image made by the Mac, with no original File object.
// Preserve the encoded dimensions of the NAS source when they are known.
export async function studioPhoto(row, result, job) {
  const item = { id: crypto.randomUUID(), name: row.name, ...describePhoto(row), kind: 'photo',
    size: row.bytes, meta: result.meta ?? {} }
  const jpeg = result.jpeg && new Blob([Uint8Array.from(atob(result.jpeg), c => c.charCodeAt(0))], { type: 'image/jpeg' })
  if (row.camera) {
    // The Mac already oriented this thumbnail. A missing tile says nothing
    // about the separate camera JPEG requested when the viewer opens.
    item.cameraJpeg = true
    item.thumb = jpeg
  } else if (jpeg) {
    item.blob = jpeg
    try { item.thumb = await displayCopy({ blob: jpeg, meta: {} }, job) }
    catch { job.throwIfAborted() }
  } else {
    item.issue = 'Studio could not render this file'
    return item
  }
  if (!item.thumb) item.issue = 'No thumbnail · Try opening'
  return item
}

// Keep just the slice and a thumbnail. Re-encode the large camera preview
// only while viewing it, without passing embedded metadata to the viewer.
export function displayPhoto(item, job) {
  return item.cameraJpeg ? displayCopy(item, job, 2048) : item.blob
}

async function prepareRaw(item, job) {
  if (item.format === 'CR2') {
    try {
      const blob = await canonPreview(item.file, job)
      if (blob) {
        // The browser applies the JPEG's own orientation when present.
        const inner = await photoMetadata(blob.slice(0, 16 * 1024), job)
        const cameraJpeg = { orientation: inner.orientation ? 1 : item.meta.orientation ?? 1 }
        const thumb = await displayCopy({ blob, cameraJpeg }, job)
        if (thumb) {
          Object.assign(item, { blob, cameraJpeg, thumb })
          return
        }
      }
    } catch { job.throwIfAborted() }
  }
  item.issue = 'RAW · Use a native viewer'
}

export async function preparePhoto(item, job) {
  job.throwIfAborted()
  if (!item.size) item.issue = 'Empty file'
  else if (item.kind === 'still') item.issue = `${item.format} · Listed only`
  else if (item.kind === 'other') item.issue = 'Unknown format · Listed only'
  else if (item.kind === 'sidecar') item.issue = 'Companion file · Listed only'
  if (item.issue) return
  if (!item.video) {
    try { item.meta = await photoMetadata(item.file, job) }
    catch {
      job.throwIfAborted()
      item.issue = 'Could not read file'
      return
    }
    job.throwIfAborted()
    if (item.kind === 'raw') return prepareRaw(item, job)
    if (item.size > 64 * mib || item.meta.width * item.meta.height > 100_000_000) {
      item.issue = 'Large image · Use a native viewer'
    }
    if (item.issue) return
  }
  item.blob = item.file.slice(0, item.size, item.mime)
  try { item.thumb = await displayCopy(item, job) } catch { job.throwIfAborted() }
  if (!item.thumb) item.issue = item.video ? 'No poster · Try playback' : 'No thumbnail · Try opening'
}
