import { describePhoto, displayCopy, stillImage, studioPhoto } from './photo-files.js'
import { photoMetadata } from './photo-metadata.js'
import { maxRecords } from './photo-progress.js'

// A saved Gather inventory keeps its own occurrence IDs. Selecting a file
// again from scratch creates a new occurrence, even with an identical name.
async function localKey(...parts) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts))
  const result = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, '0')).join('')
}

const copyKey = sha => /^[a-f0-9]{64}$/.test(sha) ? localKey('review-copy-v1', sha) : undefined

export async function gatherImages(selections, examples = false) {
  const sources = []
  for (const { id, label, kind, added, observedAt, items, groups, selectionId } of selections) {
    if ((kind === 'example') !== examples) continue
    const images = items.filter(stillImage)
    if (!images.length) continue
    const key = `${examples ? 'example' : 'gather'}:${await localKey(id, kind)}`
    sources.push({
      key, label: `${examples ? 'Example' : 'Gather'} · ${label}`, complete: true, groups, selectionId,
      gatherName: examples ? undefined : label,
      checked: Date.parse(observedAt || added),
      items: await Promise.all(images.map(async item => ({
        ...item, local: true, format: describePhoto(item).format, preview: !!item.thumb,
        reviewKey: await localKey(id, item.id, item.path, item.size, item.modified),
        match: examples ? await localKey('practice', item.id) : await copyKey(item.sha256),
        display: item.cameraJpeg ? 'Embedded camera JPEG' : 'Selected image',
        issue: item.attached ? item.issue : 'Saved only · Reconnect in Gather',
      }))),
    })
  }
  return sources
}

// Stage a whole observation. No search text, location from an inventory or
// browser file ID ever goes to the Mac. Never combine two index generations.
export async function macImages(request, signal, progress) {
  let checked, offset = 0, total, roots, sources, revision
  do {
    const response = await request('/library', { view: 'images', offset, checked }, signal)
    if (!response.ok) throw new Error()
    const page = await response.json()
    signal.throwIfAborted()
    if (!page.checked || page.stale || checked && (checked !== page.checked || revision !== page.revision)) return
    if (!checked) {
      checked = page.checked
      revision = page.revision
      total = page.total
      roots = page.roots
      sources = new Map(roots.map(root => [root.name, {
        key: `mac:${root.name}`, label: `Mac · ${root.name}`, checked, revision,
        ...(root.missingProjectFolders && { missingProjectFolders: root.missingProjectFolders }),
        complete: root.available && !root.errors, items: [],
      }]))
    }
    if (page.total !== total || total > maxRecords
        || (page.next !== null && (!page.items.length || page.next !== offset + page.items.length))
        || (page.next === null && offset + page.items.length !== total)) throw new Error()
    for (const item of page.items) {
      const source = sources.get(item.path.split('/', 1)[0])
      item.format = describePhoto(item).format
      item.display = 'Mac preview'
      if (!item.preview) item.issue = 'Listed only · No Mac thumbnail'
      source.items.push(item)
    }
    progress(offset + page.items.length, total)
    offset = page.next
  } while (offset !== null)
  return { checked, roots, sources: [...sources.values()], revision }
}

export function nasImages({ reviewKey, space, folder, rows, complete = false, checked = Date.now() }) {
  const items = []
  const seen = new Set()
  for (const row of rows) {
    if (seen.has(row.reviewKey)) {
      complete = false
      continue
    }
    seen.add(row.reviewKey)
    if (row.folder || row.kind === 'video' || !(row.kind === 'photo' || stillImage(row))) continue
    const format = describePhoto(row).format
    const preview = space ? row.preview : format === 'CR2' ? row.camera : row.renderable
    items.push({
      ...row, size: row.bytes, format, preview, nas: true, space,
      modified: row.modified == null ? null : row.modified * 1000,
      display: space ? 'Synology Photos preview' : row.camera ? 'Embedded camera JPEG' : 'Studio JPEG preview',
      issue: preview ? '' : 'Listed only · No supported preview',
    })
  }
  // The identifying folder name stays only on the active reader. The book
  // can distinguish folders without preserving their names on access loss.
  const label = space ? `Synology · ${space === 'personal' ? 'Personal' : 'Shared'}` : `NAS folder · ${reviewKey.slice(0, 8)}`
  return { key: `${space ? 'space' : 'folder'}:${reviewKey}`, label, folder, items, complete, checked }
}

export function nasResult(result, signal) {
  signal.throwIfAborted()
  if (result?.error) throw Object.assign(new Error(), { code: result.error })
  return result
}

// Stop at a bounded batch even if a provider keeps advertising more pages.
// "Complete" only describes an uninterrupted listing of this one space or
// the direct children of one folder. Count videos before excluding them.
export async function nasBatch({ read, offset, space, folder, first, prior }, signal, progress) {
  const start = offset
  const rows = []
  const checked = prior?.checked ?? Date.now()
  let more, total = prior?.total, reviewKey = prior?.reviewKey
  let gap = prior ? prior.next !== start || prior.gap : start !== 0
  do {
    const page = nasResult(first ?? await read(offset), signal)
    first = null
    if (reviewKey && reviewKey !== page.reviewKey) throw Object.assign(new Error(), { code: 'stale' })
    if (page.pageSize !== (space ? 24 : 48) || !Array.isArray(page.items) || page.items.length > page.pageSize) throw new Error()
    reviewKey = page.reviewKey
    if (!Number.isSafeInteger(page.total) || total !== undefined && total !== page.total) gap = true
    total = page.total
    more = page.more
    if (page.skipped || more && page.items.length !== page.pageSize) gap = true
    rows.push(...page.items)
    offset += page.pageSize
    progress(start + rows.length, total)
  } while (more && offset - start < 480)
  // Retain only keys from earlier batches, never their DSM references.
  // Reconciliation needs a contiguous pass with a constant total and no
  // duplicate rows, even among excluded folders and companion files.
  const seen = new Set(prior?.seen)
  const images = new Set(prior?.images)
  for (const row of rows) {
    if (seen.has(row.reviewKey)) gap = true
    seen.add(row.reviewKey)
  }
  if (seen.size > maxRecords) gap = true
  const complete = !more && !gap && seen.size === total
  const source = nasImages({ reviewKey, space, folder, rows, complete, checked })
  for (const item of source.items) images.add(item.reviewKey)
  if (!gap && prior) source.listedKeys = images
  const next = more ? offset : 0
  const cursor = more ? { next, checked, total, reviewKey, gap, ...(!gap && { seen, images }) } : null
  return { source, next, cursor }
}

function waitForRetry(delay, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, delay)
    function stop() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', stop, { once: true })
  })
}

// Only the current reader can supply a capability. In particular, neither
// a review key nor a path from a progress file is a preview request.
export async function readImage(item, large, { request, nas }, signal) {
  signal.throwIfAborted()
  if (!item.preview) return {}
  if (item.local) return { blob: large ? await item.open?.(signal) : item.thumb }
  if (!item.nas) {
    const fields = { id: item.id, thumbnail: !large, ...(!large && { review: true }) }
    let response = await request('/library/preview', fields, signal)
    // The Mac shares preview slots across pages and tabs. A busy response
    // can arrive while the previous page's reads are still finishing.
    for (const delay of [200, 400, 800]) {
      if (response.status !== 503) break
      await waitForRetry(delay, signal)
      signal.throwIfAborted()
      response = await request('/library/preview', fields, signal)
    }
    const type = response.headers.get('Content-Type')
    const svg = item.format === 'SVG' && type === 'image/svg+xml'
    if (!response.ok || (!svg && !/^image\/(?:png|jpeg|webp|gif|bmp|avif|x-icon)$/.test(type))) return {}
    const blob = await response.blob()
    signal.throwIfAborted()
    // Mac ImageIO renditions have their own dimensions. Never report those
    // as source metadata. Only parse supported byte-for-byte originals.
    const meta = large && ['JPG', 'JPEG', 'JFIF', 'PNG', 'WEBP'].includes(item.format)
      ? await photoMetadata(blob, signal) : undefined
    const preview = svg && !large ? await displayCopy({ blob, meta: {} }, signal) : blob
    return { blob: preview, meta, match: await copyKey(response.headers.get('X-Image-SHA256')) }
  }
  if (item.space) {
    const { image } = nasResult(await nas.picture(item.id, large ? 'xl' : 'sm', signal), signal)
    return { blob: image }
  }
  if (large && item.camera) {
    const { image } = nasResult(await nas.camera(item.id, 'preview', signal), signal)
    return { blob: image }
  }
  const result = nasResult(await (item.camera ? nas.camera(item.id, 'tile', signal) : nas.render(item.id, signal, true)), signal)
  const photo = await studioPhoto(item, result, signal)
  return { blob: photo.thumb, meta: photo.meta, inspection: photo.blob, match: await copyKey(result.sha256) }
}
