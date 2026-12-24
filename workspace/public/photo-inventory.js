export const maxFiles = 500
export const maxInventoryBytes = 8 * 1024 * 1024
const utf8 = new TextEncoder()
const kinds = ['files', 'folder', 'example']
const uuid = value => typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value)
const digest = value => typeof value === 'string' && /^[\da-f]{64}$/.test(value)
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= maxFiles
const positive = n => Number.isSafeInteger(n) && n > 0
const text = (s, max = 512) => typeof s === 'string' && s.length <= max && s.trim() &&
  !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]|\/\/|\b(?:blob|data|file|https?|javascript):/iu.test(s)
export const photoLabel = s => text(s, 80)
export const photoPath = (path, name) => text(name) && text(path, 4096) &&
  !/^~?\/|[\\:]|(?:^|\/)\.{1,2}(?:\/|$)/.test(path) && path.slice(path.lastIndexOf('/') + 1) === name
const metaFields = {
  date: s => text(s, 10) && !s.startsWith('0000') && utc(`${s}T00:00:00Z`),
  time: s => text(s, 8) && /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(s),
  offset: s => text(s, 6) && /^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(s),
  camera: text, lens: text,
  width: positive, height: positive, orientation: n => positive(n) && n <= 8,
}

function check(ok, message = 'Invalid photo inventory.') {
  if (!ok) throw new Error(message)
}

function utc(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(s)) return false
  const date = new Date(s)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(s.slice(0, 19))
}

function unique(id, seen) {
  check(uuid(id) && !seen.has(id.toLowerCase()))
  seen.add(id.toLowerCase())
}

function sourceFields(row, seen) {
  check(object(row))
  const { id, label, kind, added } = row
  unique(id, seen)
  check(kinds.includes(kind) && utc(added) && photoLabel(label))
  return { id, label, kind, added }
}

function itemFields(row, kind, seen) {
  check(object(row))
  const { id, name, path, size, modified, meta, favorite, sha256 } = row
  unique(id, seen)
  check(photoPath(path, name) && (kind !== 'files' || path === name))
  check(Number.isSafeInteger(size) && size >= 0 && typeof favorite === 'boolean' && object(meta))
  check(modified === null || (Number.isSafeInteger(modified) && Math.abs(modified) <= 8.64e15))
  const item = { id, name, path, size, modified, meta: {}, favorite }
  for (const [key, valid] of Object.entries(metaFields)) {
    if (meta[key] === undefined) continue
    check(valid(meta[key]))
    item.meta[key] = meta[key]
  }
  check((!item.meta.time || item.meta.date) && (!item.meta.offset || item.meta.time))
  // A saved digest is a report. Never restore verification state or a file handle.
  if (sha256 !== undefined) {
    check(digest(sha256))
    item.sha256 = sha256
  }
  return item
}

export function writePhotoInventory(sources) {
  check(Array.isArray(sources))
  const stamp = { version: 1, snapshotId: crypto.randomUUID(), observedAt: new Date().toISOString() }
  const seen = new Set([stamp.snapshotId])
  const header = { type: 'snapshot', sourceCount: 0, itemCount: 0 }
  const lines = []
  let bytes = 0
  function line(fields) {
    const json = JSON.stringify({ ...stamp, ...fields }) + '\n'
    bytes += utf8.encode(json).length
    check(bytes <= maxInventoryBytes, 'Photo inventory exceeds 8 MiB.')
    return json
  }
  for (const source of sources) {
    if (source?.kind === 'synology') continue
    const fields = sourceFields(source, seen)
    check(Array.isArray(source.items) && source.items.length > 0)
    header.sourceCount++
    header.itemCount += source.items.length
    check(count(header.itemCount), 'Photo inventory exceeds 500 files.')
    lines.push(line({ type: 'source', ...fields, itemCount: source.items.length }))
    for (const item of source.items) {
      lines.push(line({ type: 'item', sourceId: fields.id, ...itemFields(item, fields.kind, seen) }))
    }
  }
  return line(header) + lines.join('')
}

export function readPhotoInventory(input) {
  return readPhotoSnapshot(input).sources
}

export function readPhotoSnapshot(input) {
  check(typeof input === 'string')
  check(input.length <= maxInventoryBytes && utf8.encode(input).length <= maxInventoryBytes, 'Photo inventory exceeds 8 MiB.')
  const lines = input.split('\n', 2 * maxFiles + 3)
  if (lines.at(-1) === '') lines.pop()
  let cursor = 0
  function next(type) {
    let row
    try { row = JSON.parse(lines[cursor++]) } catch { throw new Error('Invalid photo inventory JSON.') }
    check(object(row) && row.type === type && row.version === 1)
    if (type !== 'snapshot') check(row.snapshotId === header.snapshotId && row.observedAt === header.observedAt)
    return row
  }
  const header = next('snapshot')
  check(uuid(header.snapshotId) && utc(header.observedAt) && count(header.sourceCount) && count(header.itemCount))
  check(lines.length === 1 + header.sourceCount + header.itemCount)
  const seen = new Set([header.snapshotId.toLowerCase()])
  const sources = []
  for (let i = 0; i < header.sourceCount; i++) {
    const row = next('source')
    const source = sourceFields(row, seen)
    check(count(row.itemCount) && row.itemCount > 0)
    source.items = []
    for (let j = 0; j < row.itemCount; j++) {
      const item = next('item')
      check(item.sourceId === source.id)
      source.items.push(itemFields(item, source.kind, seen))
    }
    sources.push(source)
  }
  check(cursor === lines.length)
  return { observedAt: header.observedAt, sources }
}

export function photoMatches(sources) {
  const hashes = new Map()
  const stems = new Map()
  const sidecar = item => /\.(?:xmp|aae|acr|dop|pp3|arp|rrdata|redlamp)$/i.test(item.name)
  const stripExtension = path => path.replace(/([^/])\.[^./]+$/, '$1')
  const stemPath = ({ path, name }) => stripExtension(path.slice(0, -name.length) + name.toLowerCase())
  function group(index, key, item) {
    if (!index.has(key)) index.set(key, [])
    index.get(key).push(item)
  }
  function peers(index) {
    const matches = new Map()
    for (const items of index.values()) {
      if (items.length < 2) continue
      for (const item of items) matches.set(item.id, items.filter(other => other !== item))
    }
    return matches
  }
  for (const source of sources) {
    if (!kinds.includes(source.kind)) continue
    const primary = new Set(source.items.filter(item => !sidecar(item)).map(stemPath))
    for (const item of source.items) {
      if (positive(item.size) && digest(item.sha256)) group(hashes, `${item.size}:${item.sha256}`, item)
      // Prefer a literal stem (live.1.xmp); also recognize appended sidecars (img.cr3.xmp).
      let stem = stemPath(item)
      if (sidecar(item) && !primary.has(stem) && primary.has(stripExtension(stem))) stem = stripExtension(stem)
      group(stems, `${source.id}/${stem}`, item)
    }
  }
  return { identical: peers(hashes), related: peers(stems) }
}
