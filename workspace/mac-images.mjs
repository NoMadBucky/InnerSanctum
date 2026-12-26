import { hash } from 'node:crypto'
import { addAbortListener } from 'node:events'
import { stillImage } from './public/photo-files.js'

const fields = new Set(['grant', 'view', 'offset', 'checked'])
const integer = n => Number.isSafeInteger(n) && n >= 0
const pageSize = 1000
const pageBytes = 512 * 1024

function valid(input, aliases) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !(aliases instanceof Set)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(input))
      || Reflect.ownKeys(input).some(key => !fields.has(key))) return false
  const { view, grant } = input
  return view === 'images' && typeof grant === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(grant)
    && (!Object.hasOwn(input, 'offset') || integer(input.offset))
    && (Object.hasOwn(input, 'checked') ? integer(input.checked) : !input.offset)
}

// Keep one array of references on this snapshot. A fresh Set with the same
// projects can page directly into it; changing visibility also changes counts.
function visibleImages(index, aliases) {
  const cached = index.imageList
  if (cached && cached.aliases.size === aliases.size && cached.aliases.isSubsetOf(aliases)) return cached

  const roots = index.folders.map(({ name, available, errors }) => ({ name, available, errors, count: 0 }))
  const byRoot = new Map(roots.map(root => [root.name, root]))
  const rows = []
  for (const { item } of index.files) {
    if (item.alias && !aliases.has(item.alias)) continue
    if (item.kind !== 'image' && !stillImage(item)) continue
    byRoot.get(item.path.slice(0, item.path.indexOf('/'))).count++
    rows.push(index.byID.get(item.id))
  }
  index.imageList = { aliases: new Set(aliases), roots, rows }
  return index.imageList
}

export function canThumbnailImage({ format, size }, review = false) {
  return format?.kind === 'image' && !!format.type && (review || format.type !== 'image/svg+xml')
    && size > 0 && size <= format.limit
}

function image(record) {
  const { item, path, stamp, size } = record
  const { id, name, alias, modified } = item
  // This occurrence can carry review decisions across scans. Only the
  // temporary ID resolves a file; the private X-Ray key has a separate domain.
  const reviewKey = hash('sha256', `photo-review:mac:v1\0${path}\0${stamp}`)
  return { id, reviewKey, name, path, ...(alias ? { alias } : {}), size, modified, preview: canThumbnailImage(record, true) }
}

export function macImages(index, input, aliases, links) {
  if (!valid(input, aliases)) return null
  const checked = index?.checked ?? 0
  if (input.checked !== undefined && input.checked !== checked) return { checked, stale: true }
  if (!index) return { checked }

  const { rows, roots } = visibleImages(index, aliases)
  const result = { checked, total: rows.length, roots: roots.map(root => ({ ...root })), items: [], next: null }
  // A clean walk of GitHub can still omit a whole project checkout. Report
  // only configured folders for visible projects, without disclosing paths.
  const github = result.roots.find(root => root.name === 'GitHub')
  if (github?.available) {
    const missing = [...aliases].filter(alias => index.totals?.[alias]?.available === false)
    if (missing.length) github.missingProjectFolders = missing
  }
  // Resolve the current occurrence only. Never include annotations, private
  // keys or links outside this grant, including on a cached image listing.
  const uses = new Map()
  if (links !== undefined) result.revision = links?.revision ?? null
  for (const row of links?.files ?? []) if (row.id) uses.set(row.id, row)
  // Reserve space for the largest next offset and count UTF-8 JSON, including
  // escaped names. Only compute review keys for the requested page.
  let bytes = Buffer.byteLength(JSON.stringify({ ...result, next: Number.MAX_SAFE_INTEGER }))
  let offset = input.offset ?? 0
  while (offset < rows.length && result.items.length < pageSize) {
    const item = image(rows[offset])
    const usage = uses.get(item.id)
    if (usage) {
      const direct = usage.projects.filter(alias => aliases.has(alias))
      const related = usage.related?.filter(alias => aliases.has(alias))
      if (direct.length) item.links = direct
      if (related?.length) item.relatedProjects = related
      if (item.alias && item.alias === usage.cover) item.cover = true
    }
    bytes += Buffer.byteLength(JSON.stringify(item)) + 1
    if (bytes > pageBytes) {
      if (!result.items.length) return null
      break
    }
    result.items.push(item)
    offset++
  }
  if (offset < rows.length) result.next = offset
  return result
}

const maxThumbnails = 48
const maxBytes = 12 * 1024 * 1024
const lifetime = 5 * 60_000

// One FIFO budget across all grants sharing the reader. The server supplies
// the owner signal separately from the request and its short-lived signal.
export function thumbnailCache(verify) {
  const entries = new Set()
  let bytes = 0

  function discard(entry) {
    if (!entries.delete(entry)) return
    clearTimeout(entry.timer)
    entry.listener[Symbol.dispose]()
    bytes -= entry.content.length
    entry.content = undefined
  }
  function find(owner, id) {
    for (const entry of entries) {
      if (entry.owner !== owner || entry.id !== id) continue
      if (!owner.aborted && Date.now() < entry.expires) return entry
      discard(entry)
    }
  }
  // Undefined means render normally. A failed identity check denies the
  // preview. Expiry, eviction or revocation can also happen during the check.
  async function read(owner, id, signal) {
    const entry = find(owner, id)
    if (!entry) return
    if (!await verify([id], signal)) {
      discard(entry)
      return null
    }
    if (owner.aborted || signal?.aborted) return null
    if (find(owner, id) === entry) return { pages: entry.pages, content: Buffer.from(entry.content),
      ...(entry.sha256 && { sha256: entry.sha256 }) }
  }
  function store(owner, id, { pages, content, sha256 }) {
    if (!(owner instanceof AbortSignal) || owner.aborted || content.length > maxBytes || find(owner, id)) return
    while (entries.size >= maxThumbnails || bytes + content.length > maxBytes) discard(entries.values().next().value)
    // Keep an exact-sized private copy, independent of the renderer buffer
    // and any response sent to the caller.
    const entry = { owner, id, pages, sha256, content: Buffer.alloc(content.length), expires: Date.now() + lifetime }
    content.copy(entry.content)
    entry.timer = setTimeout(discard, lifetime, entry).unref()
    entry.listener = addAbortListener(owner, () => discard(entry))
    entries.add(entry)
    bytes += content.length
  }
  function clear() {
    for (const entry of entries) discard(entry)
  }
  return { read, store, clear }
}
