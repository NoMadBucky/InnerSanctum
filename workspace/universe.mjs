import { privateJSON, savePrivateJSON, validDay } from './preferences.mjs'

const filename = 'universe.json'
const maxProjects = 128, maxFiles = 256
const aliasOf = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value) && value
const keyOf = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && value
const validID = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,63}$/.test(value)
const revision = value => Number.isSafeInteger(value) && value >= 0
const text = (value, limit) => typeof value === 'string' && value.length <= limit && value.isWellFormed()

function fields(value, required, optional = []) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key))
}

// Convert targets before checking uniqueness. Only private keys survive a save.
function links(list, kinds, resolve, self) {
  if (!Array.isArray(list) || list.length > 8) return
  const seen = new Set([self])
  const result = []
  for (const link of list) {
    if (!fields(link, ['to', 'kind', 'reason']) || !kinds.includes(link.kind)
        || !text(link.reason, 240) || !link.reason.trim()) return
    const to = resolve(link.to)
    if (!to || seen.has(to)) return
    seen.add(to)
    result.push({ ...link, to })
  }
  return result
}

// Prose stays literal. Only the enumerated settings and resolved identities
// control the display; the client cannot supply a path, URL or command for it.
function projectDisplay(display, alias, project = aliasOf, image = keyOf) {
  if (!fields(display, ['accent', 'start', 'purpose', 'relations'], ['cover'])
      || !['emerald', 'amber', 'blue'].includes(display.accent)
      || !['files', 'assets', 'links'].includes(display.start) || !text(display.purpose, 320)) return
  const relations = links(display.relations, ['requires', 'uses', 'related'], project, alias)
  if (!relations) return
  let cover = ''
  if (Object.hasOwn(display, 'cover') && display.cover !== '') {
    cover = image(display.cover)
    if (!cover) return
  }
  return { ...display, relations, cover }
}

function fileDisplay(display, key, project = aliasOf, file = keyOf) {
  if (!fields(display, ['role', 'version', 'note', 'featured', 'projects', 'relations'])
      || !['source', 'reference', 'export', 'proof', 'guide', 'other'].includes(display.role)
      || !text(display.version, 64) || !text(display.note, 320) || typeof display.featured !== 'boolean') return
  const projects = links(display.projects, ['uses', 'requires', 'references'], project)
  const relations = links(display.relations, ['derived', 'revision', 'companion', 'references'], file, key)
  if (projects && relations) return { ...display, projects, relations }
}

function validRecords(records, limit, field, identity, display) {
  if (!Array.isArray(records) || records.length > limit) return false
  const seen = new Set()
  for (const record of records) {
    if (!fields(record, [field, 'display', 'reviewed']) || !record.reviewed || !validDay(record.reviewed)
        || !identity(record[field]) || seen.has(record[field]) || !display(record.display, record[field])) return false
    seen.add(record[field])
  }
  return true
}

function read(directory) {
  const data = privateJSON(directory, filename, { version: 1, revision: 0, projects: [], files: [] })
  if (fields(data, ['version', 'revision', 'projects', 'files']) && data.version === 1 && revision(data.revision)
      && validRecords(data.projects, maxProjects, 'alias', aliasOf, projectDisplay)
      && validRecords(data.files, maxFiles, 'key', keyOf, fileDisplay)) return data
}

export function mapRevision(directory) {
  return read(directory)?.revision ?? null
}

// Server-only input to Locations. Keep the destinations of
// unresolved links so an incomplete scan cannot imply a project is empty.
// No private keys, annotation text, cover lookups or file-to-file links.
export function locationLinks(directory, aliases, library) {
  const data = read(directory)
  if (!data) return null
  const files = []
  for (const { key, display } of data.files) {
    const projects = display.projects.map(link => link.to).filter(alias => aliases.has(alias))
    if (!projects.length) continue
    const file = library?.lookup(key)
    if (file && (file.key !== key || !validID(file.item?.id))) return null
    if (file?.item.alias && !aliases.has(file.item.alias)) continue
    files.push({ id: file?.item.id, projects })
  }
  return { revision: data.revision, files }
}

// Use the map's current, permission-filtered view to distinguish an explicit
// use from the project of a related file. Both ends must resolve in this
// index. Never send the other file's ID, name, path or annotation to Review.
export function reviewLinks(directory, aliases, library) {
  const { result } = universe(directory, { action: 'list' }, aliases, library)
  if (!result) return null
  const rows = new Map()
  for (const { item } of result.targets) rows.set(item.id, { id: item.id, projects: [] })
  for (const { item, display } of result.files) {
    rows.set(item.id, { id: item.id, projects: display.projects.map(link => link.to) })
  }
  for (const { alias, display } of result.projects) {
    if (display.cover) rows.get(display.cover).cover = alias
  }
  // A direct relation suggests the other file's owner and explicit uses
  // only. Never propagate a suggestion through a chain of related files.
  const owners = new Map()
  for (const { item } of [...result.targets, ...result.files]) {
    owners.set(item.id, new Set([item.alias, ...rows.get(item.id).projects].filter(Boolean)))
  }
  function related(id, other) {
    const row = rows.get(id)
    for (const alias of owners.get(other)) {
      if (owners.get(id).has(alias)) continue
      row.related ??= []
      if (!row.related.includes(alias)) row.related.push(alias)
    }
  }
  for (const { item, display } of result.files) {
    for (const { to } of display.relations) {
      related(item.id, to)
      related(to, item.id)
    }
  }
  return { revision: result.revision, files: [...rows.values()] }
}

function validRequest(input) {
  if (!input || (Object.hasOwn(input, 'grant') && !text(input.grant, 128))) return false
  if (input.action === 'list') return fields(input, ['action'], ['grant'])
  if (!revision(input.revision)) return false
  switch (input.action) {
    case 'project':
      return fields(input, ['action', 'revision', 'alias', 'display'], ['grant', 'clearCover'])
        && (!Object.hasOwn(input, 'clearCover') || typeof input.clearCover === 'boolean')
    case 'file': return fields(input, ['action', 'revision', 'id', 'display'], ['grant'])
    case 'reset-project': return fields(input, ['action', 'revision', 'alias'], ['grant'])
    case 'reset-file': return fields(input, ['action', 'revision', 'id'], ['grant'])
    default: return false
  }
}

function eligible(item, alias) {
  return item?.alias === alias && item.kind === 'image' && item.type?.startsWith('image/')
    && item.type !== 'image/svg+xml' && !item.tooLarge
}

function view(data, project, lookup) {
  const projects = [], files = [], targets = new Map()
  function reference(item) {
    targets.set(item.id, { item })
    return item.id
  }
  for (const { alias, display, reviewed } of data.projects) {
    if (!project(alias)) continue
    const image = lookup(display.cover)
    const cover = eligible(image, alias) ? reference(image) : ''
    const relations = display.relations.filter(link => project(link.to))
    projects.push({ alias, display: { ...display, cover, relations }, reviewed })
  }
  for (const { key, display, reviewed } of data.files) {
    const item = lookup(key)
    if (!item) continue
    const relations = []
    for (const link of display.relations) {
      const target = lookup(link.to)
      if (target) relations.push({ ...link, to: reference(target) })
    }
    const linked = display.projects.filter(link => project(link.to))
    files.push({ item, display: { ...display, projects: linked, relations }, reviewed })
  }
  return { revision: data.revision, projects, files, targets: [...targets.values()] }
}

function update(data, input, project, resolve, lookup) {
  if (input.revision !== data.revision) return 409
  const isProject = input.action === 'project' || input.action === 'reset-project'
  const records = isProject ? data.projects : data.files
  const field = isProject ? 'alias' : 'key'
  const identity = isProject ? project(input.alias) : resolve(input.id)?.key
  if (!identity) return 400
  const index = records.findIndex(record => record[field] === identity)
  if (input.action.startsWith('reset-')) {
    if (index >= 0) records.splice(index, 1)
    return
  }

  const previous = records[index]?.display
  // A filtered edit form cannot describe all the existing links. Only an
  // explicit reset may discard hidden edges. Keep an unavailable cover unless
  // the user selects a replacement or explicitly clears it.
  let display
  if (isProject) {
    display = projectDisplay(input.display, identity, project, id => {
      const file = resolve(id)
      if (eligible(file?.item, identity)) return file.key
    })
    if (!display || (display.cover && input.clearCover)) return 400
    if (previous?.relations.some(link => !project(link.to))) return 409
    if (previous?.cover && !display.cover && !input.clearCover) display.cover = previous.cover
  } else {
    display = fileDisplay(input.display, identity, project, id => resolve(id)?.key)
    if (!display) return 400
    if (previous?.projects.some(link => !project(link.to))
        || previous?.relations.some(link => !lookup(link.to))) return 409
  }
  if (index < 0 && records.length >= (isProject ? maxProjects : maxFiles)) return 422
  const now = new Date()
  const reviewed = new Date(now - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  records[index < 0 ? records.length : index] = { [field]: identity, display, reviewed }
}

// The HTTP layer authenticates and rechecks files first. Read, compare and
// replace synchronously across both listeners, without starting a library scan.
export function universe(directory, input, aliases, library) {
  if (!validRequest(input)) return { status: 400 }
  const project = alias => aliasOf(alias) && aliases.has(alias) && alias
  const visible = item => validID(item?.id) && (!item.alias || project(item.alias))
  function resolve(id) {
    if (!validID(id)) return
    const file = library?.resolve(id)
    if (keyOf(file?.key) && file.item?.id === id && visible(file.item)) return file
  }
  function lookup(key) {
    if (!key) return
    const file = library?.lookup(key)
    if (file?.key === key && visible(file.item)) return file.item
  }
  try {
    const data = read(directory)
    if (!data) return { status: 503 }
    const writing = input.action !== 'list'
    if (writing) {
      const status = update(data, input, project, resolve, lookup)
      if (status) return { status }
      data.revision++
      if (!revision(data.revision) || Buffer.byteLength(JSON.stringify(data)) > 2_000_000) return { status: 422 }
    }
    const result = view(data, project, lookup)
    if (writing) savePrivateJSON(directory, filename, data)
    return { status: 200, result }
  } catch {
    return { status: 503 }
  }
}
