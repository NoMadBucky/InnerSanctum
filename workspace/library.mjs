import { execFile } from 'node:child_process'
import { hash, randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { branches } from './clusters.mjs'
import { canThumbnailImage, macImages, thumbnailCache } from './mac-images.mjs'
import { macLocations } from './mac-locations.mjs'
import { artworkExtensions, stillExtensions } from './public/photo-files.js'

const roots = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Music', 'GitHub']
// Reviewed component boundaries. A new registry row or URL never grants file
// access. All these directories are already inside the one GitHub walk.
const projects = new Map([
  ['landing', ['MatterKeep/Guide/public-site']],
  ['barry', ['MatterKeep/Personal']],
  ['litigation', ['MatterKeep-Litigation/Demo', 'MatterKeep-Litigation/website']],
  ['bho', ['BHO/website']],
  ['design', ['MatterKeep/Guide/design-site']],
  ['gallery', ['BlonienCove-passkeys']],
  ['milestones', ['InnerSanctum/experiments/milestones']],
  ['family-nest', ['InnerSanctum/experiments/family-nest']],
  ['musky-theory', ['MuskyTheory']],
  ['bijou', ['InnerSanctum/experiments/barrys-bijou']],
  ['subkey', ['InnerSanctum/experiments/lounge/party']],
])
const components = [...projects].flatMap(([alias, paths]) => paths.map(path => [alias, `GitHub/${path}`]))
const watch = [...roots, ...components.map(([, path]) => path)]
const MB = 1024 * 1024
const formats = new Map()
function register(kind, extensions, type = '', mode = 'raw', limit = 128 * MB) {
  for (const ext of typeof extensions === 'string' ? extensions.split(' ') : extensions) {
    // Notes stay searchable and previewable under Files → Documents.
    const asset = kind !== 'code' && ext !== 'md' && ext !== 'txt'
    formats.set(`.${ext}`, { kind, type, mode, limit, asset })
  }
}
register('image', stillExtensions)
register('image', 'jpg jpeg jfif', 'image/jpeg')
for (const ext of ['png', 'gif', 'webp', 'avif', 'bmp']) register('image', ext, `image/${ext}`)
register('image', 'ico', 'image/x-icon')
register('image', 'svg', 'image/svg+xml', 'raw', 4 * MB)
register('image', 'tif tiff heif heic dng icns cr2 nef arw psd', 'image/png', 'image')
register('design', artworkExtensions)
register('design', 'indd usdz obj glb gltf blend stl')
register('video', 'mp4 m4v', 'video/mp4')
register('video', 'mov', 'video/quicktime')
register('video', 'webm', 'video/webm')
register('video', 'avi mpg mpeg mkv wmv')
register('audio', 'mp3', 'audio/mpeg')
register('audio', 'm4a m4b', 'audio/mp4')
for (const ext of ['ogg', 'wav', 'flac', 'opus', 'aac', 'aiff']) register('audio', ext, `audio/${ext}`)
for (const ext of ['ttf', 'otf', 'woff', 'woff2']) register('font', ext, `font/${ext}`, 'raw', 12 * MB)
register('document', 'doc xls ppt pages numbers epub odt ods odp rtf')
register('document', 'pdf', 'image/png', 'pdf')
register('document', 'docx xlsx pptx', 'text/plain', 'office', 32 * MB)
register('document', 'md mdx markdown txt text csv tsv vtt srt rst', 'text/plain', 'raw', 2 * MB)
register('code', 'css html htm js ts mjs jsx tsx swift py rb go rs sh c h cpp java json yaml yml toml xml', 'text/plain', 'raw', 2 * MB)

function worker(input, signal, maxBuffer) {
  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/python3', ['-I', '-B', '-S', join(import.meta.dirname, 'library.py')],
      { maxBuffer, timeout: 75_000, signal, encoding: 'buffer' },
      (error, output) => error ? reject(error) : resolve(output))
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify(input))
  })
}

// Fixed paths and digests from previews.mjs only. This does not walk the
// library, create file IDs, or give a remembered browser access to originals.
export async function renderPoster(home, path, digest) {
  try {
    const output = await worker({ home, roots: [path.split('/')[0]], path, digest,
      mode: 'poster', page: 1, limit: 24 * MB }, undefined, 4 * MB)
    if (output.readUInt32BE() !== 0x310affd8) return null // "1\n" followed by JPEG
    return { type: 'image/jpeg', content: output.subarray(2) }
  } catch { return null }
}

function snapshot({ seen, rows, errors }) {
  const folders = roots.map(name => ({ name, available: seen.includes(name), errors: errors[name] ?? 0, count: 0 }))
  const totals = Object.fromEntries([...projects].map(([alias, paths]) =>
    [alias, { available: paths.every(path => seen.includes(`GitHub/${path}`)), assets: 0, files: 0 }]))
  const byID = new Map()
  const latest = {}
  const files = []
  let assets = 0
  for (const [path, size, modified, stamp] of rows) {
    const name = basename(path)
    const root = path.split('/', 1)[0]
    folders.find(folder => folder.name === root).count++
    const alias = components.find(([, prefix]) => path.startsWith(`${prefix}/`))?.[0]
    const format = formats.get(extname(name).toLowerCase())
    const kind = format?.kind ?? 'other'
    const asset = !!alias && !!format?.asset
    if (alias) {
      totals[alias].files++
      latest[alias] = Math.max(latest[alias] ?? modified, modified)
      if (asset) {
        totals[alias].assets++
        assets++
      }
    }
    const id = randomBytes(16).toString('base64url')
    const type = format?.type ?? ''
    const item = { id, name, path, size, modified, kind, alias, type, tooLarge: !!type && size > format.limit,
      pages: format?.mode === 'pdf', extract: format?.mode === 'office' }
    byID.set(id, { item, path, stamp, format, size })
    files.push({ item, asset, search: path.normalize().toLowerCase(), work: path.startsWith('GitHub/MuskyTheory/LocalData/') })
  }
  files.sort((a, b) => b.item.modified - a.item.modified || a.search.localeCompare(b.search))
  return { checked: Date.now(), folders, totals, assets, files, byID, latest }
}

const pageSize = 24
const kinds = new Set(['', ...[...formats.values()].map(format => format.kind), 'other'])
const sorts = ['recent', 'name', 'largest', 'source']
function valid({ view, alias = '', kind = '', folder = '', query = '', order = 'recent', page = 0,
  map = false, direct = false, groupPage = 0, level = 0 }) {
  return ['assets', 'files'].includes(view) && (alias === '' || projects.has(alias)) && kinds.has(kind)
    && typeof map === 'boolean' && (!map || !!alias) && typeof direct === 'boolean'
    && Number.isSafeInteger(groupPage) && groupPage >= 0 && Number.isSafeInteger(level) && level >= 0 && level <= 12
    && typeof folder === 'string' && folder.length <= 4096 && typeof query === 'string' && query.length <= 512
    && sorts.includes(order) && Number.isSafeInteger(page) && page >= 0
}

function search(index, { view, alias, kind, folder, query = '', order, page = 0, week, hideWorking,
  map, direct, groupPage, level }) {
  const terms = query.trim().normalize().toLowerCase().split(/\s+/).filter(Boolean)
  const cutoff = week === true ? Date.now() - 7 * 86400_000 : 0
  // Folder is a filter over known records, never an input to filesystem I/O.
  const paths = projects.get(alias)
  const component = paths?.length === 1 ? paths[0] : paths?.[0].split('/')[0]
  const base = component ? `GitHub/${component}` : view === 'assets' ? 'GitHub' : ''
  const prefix = [base, folder].filter(Boolean).map(part => `${part}/`).join('')
  const children = new Map()
  const matches = []
  let matchingAssets = 0
  let working = 0
  for (const record of index.files) {
    const { item, asset, search } = record
    if ((view === 'assets' && !asset) || (alias && alias !== item.alias) || (kind && kind !== item.kind)
        || (cutoff && item.modified < cutoff) || !item.path.startsWith(prefix)) continue
    if (terms.length && !terms.every(term => search.includes(term))) continue
    const end = item.path.indexOf('/', prefix.length)
    if (direct && end !== -1) continue
    if (record.work) {
      working++
      if (hideWorking === true) continue
    }
    if (!map && end !== -1) {
      const child = item.path.slice(prefix.length, end)
      children.set(child, (children.get(child) ?? 0) + 1)
    }
    matches.push(record)
    if (asset) matchingAssets++
  }
  if (order === 'source') {
    // Keep working copies last. Lead with images inside each group so a
    // batch of recently edited guides doesn't push the artwork off page 1.
    matches.sort((a, b) => Number(a.work) - Number(b.work)
      || (view === 'assets' ? Number(b.item.kind === 'image') - Number(a.item.kind === 'image') : 0))
  }
  if (order === 'largest') matches.sort((a, b) => b.item.size - a.item.size)
  if (order === 'name') matches.sort((a, b) => a.item.name.localeCompare(b.item.name))
  const limit = map ? 12 : pageSize
  const pages = Math.max(1, Math.ceil(matches.length / limit))
  page = Math.min(page, pages - 1)
  const items = matches.slice(page * limit, (page + 1) * limit).map(record => record.item)
  return {
    ...(map ? branches(matches, prefix, page, groupPage, level) : {}),
    checked: index.checked, roots: index.folders, totals: index.totals, files: index.files.length,
    assets: index.assets, count: matches.length, matchingAssets, working, items, page, pages,
    folders: [...children].sort(([a], [b]) => a.localeCompare(b)),
  }
}

// Only the Mac process and tests supply home. A scan is shared by both
// listeners; neither the paths nor the per-snapshot IDs are saved to disk.
export function createLibrary(home = homedir()) {
  let current, pending, expiry
  let reading = 0, lastChecked = 0
  const thumbnails = thumbnailCache(verify)
  function replace(index) {
    thumbnails.clear()
    current = index
  }
  function retain() {
    clearTimeout(expiry)
    expiry = setTimeout(() => replace(), 15 * 60_000).unref()
  }
  async function scan() {
    const output = await worker({ home, roots, watch, mode: 'scan' }, undefined, 128 * MB)
    replace(snapshot(JSON.parse(output.toString())))
    // Responses can arrive out of order. Keep the scan stamps strictly
    // increasing for the life of this reader, even across a clock correction.
    lastChecked = current.checked = Math.max(lastChecked + 1, current.checked)
    retain()
  }
  async function list(input) {
    const coverage = input.view === 'coverage'
    if (!coverage && !valid(input)) return null
    if (!current || input.refresh === true) pending ??= scan().finally(() => { pending = undefined })
    await pending
    retain()
    if (coverage) {
      const { checked, folders: roots, totals, files, assets, latest } = current
      return { checked, roots, totals, files: files.length, assets, latest }
    }
    return search(current, input)
  }
  // These views read the snapshot without scanning or extending its lifetime.
  function locations(input, state, aliases) {
    return macLocations(current, input, state, aliases)
  }
  function images(input, aliases, links) {
    return macImages(current, input, aliases, links)
  }
  async function preview({ id, page = 1, pdfText = false, thumbnail = false, review = false }, signal, ownerSignal) {
    const record = current?.byID.get(id)
    if (!record?.format?.type || !Number.isSafeInteger(page) || page < 1 || page > 100_000) return null
    const { path, stamp, format, size } = record
    const { limit } = format
    if (size > limit || (format.mode !== 'pdf' && (page !== 1 || pdfText)) || typeof pdfText !== 'boolean') return null
    const imageThumbnail = thumbnail && canThumbnailImage(record, review === true)
    if (typeof thumbnail !== 'boolean' || (thumbnail && (pdfText || page !== 1 ||
        (!imageThumbnail && format.mode !== 'pdf')))) return null
    // Review renders SVG tiles in the browser from checked original bytes.
    const svgThumbnail = imageThumbnail && format.type === 'image/svg+xml'
    const mode = pdfText ? 'pdf-text' : imageThumbnail && !svgThumbnail ? 'image' : format.mode
    const type = pdfText ? 'text/plain' : thumbnail && !svgThumbnail ? 'image/png' : format.type
    const owner = imageThumbnail && ownerSignal instanceof AbortSignal ? ownerSignal : undefined
    if (owner && (owner.aborted || signal?.aborted)) return null
    if (reading >= 5) throw new Error('Busy')
    retain()
    reading++
    try {
      if (owner) {
        signal = signal ? AbortSignal.any([signal, owner]) : owner
        const hit = await thumbnails.read(owner, id, signal)
        if (hit === null || signal.aborted || current?.byID.get(id) !== record) return null
        if (hit) return { type, ...hit, name: basename(path) }
      }
      let content = await worker({ home, roots, mode, path, stamp, page, limit, thumbnail },
        signal, thumbnail ? 4 * MB : limit + 1024)
      if (!content.length || (owner && signal.aborted) || current?.byID.get(id) !== record) return null
      let fingerprint = {}
      if (svgThumbnail) {
        fingerprint = { sha256: hash('sha256', content) }
      } else if (imageThumbnail) {
        fingerprint = { sha256: content.subarray(0, 32).toString('hex') }
        content = content.subarray(32)
      }
      let pages = 1
      if (mode === 'pdf' || mode === 'image') {
        const split = content.indexOf(10)
        if (split < 1 || split > 6) return null
        pages = Number(content.subarray(0, split))
        content = content.subarray(split + 1)
        if (!Number.isSafeInteger(pages) || pages < page || content.readUInt32BE() !== 0x89504e47) return null
      }
      if (owner) thumbnails.store(owner, id, { pages, content, ...fingerprint })
      return { type, content, pages, name: basename(path), ...fingerprint }
    } catch {
      return null
    } finally {
      reading--
    }
  }
  // Private annotations refer to a specific occurrence at one path, never
  // to a filename or to a guessed equivalent. This is NOT a content digest.
  const keyOf = record => hash('sha256', `${record.path}\0${record.stamp}`)
  function resolve(id) {
    const record = current?.byID.get(id)
    if (record) return { key: keyOf(record), item: { ...record.item, checked: current.checked } }
  }
  function lookup(key) {
    if (!current) return
    if (!current.byKey) {
      current.byKey = new Map()
      for (const record of current.byID.values()) current.byKey.set(keyOf(record), record.item.id)
    }
    return resolve(current.byKey.get(key))
  }
  async function verify(ids, signal) {
    const index = current
    if (!index || !ids.length || ids.length > 9) return false
    const records = []
    for (const id of ids) {
      const record = index.byID.get(id)
      if (!record) return false
      records.push({ path: record.path, stamp: record.stamp, limit: record.size })
    }
    try {
      await worker({ home, roots, mode: 'verify', records }, signal, 1024)
      return current === index
    } catch { return false }
  }
  return { list, locations, images, preview, resolve, lookup, verify, checked: () => current?.checked }
}
