const fields = new Set(['view', 'grant', 'alias', 'query', 'page', 'id', 'countsOnly'])
const pageSize = 12

function valid(input, aliases) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !(aliases instanceof Set)
      || Object.keys(input).some(key => !fields.has(key))) return false
  const { view, grant, alias = '', query = '', page = 0, id } = input
  return view === 'locations' && typeof grant === 'string' && grant.length > 0 && grant.length <= 128 && grant.isWellFormed()
    && (!Object.hasOwn(input, 'countsOnly') || (input.countsOnly === true && Object.keys(input).length === 3))
    && typeof alias === 'string' && (alias === '' || alias === 'unassigned' || aliases.has(alias))
    && typeof query === 'string' && query.length <= 512 && query.isWellFormed()
    && Number.isSafeInteger(page) && page >= 0
    && (!Object.hasOwn(input, 'id') || (typeof id === 'string' && /^[A-Za-z0-9_-]{1,63}$/.test(id)))
}

function canCheck({ format, size }) {
  return format?.mode === 'raw' && !!format.type && format.type !== 'image/svg+xml'
    && ['image', 'audio', 'video', 'font'].includes(format.kind)
    && size > 0 && size <= Math.min(32 * 1024 * 1024, format.limit)
}

export function macLocations(index, input, state, aliases) {
  if (!valid(input, aliases)) return null
  if (!index) return { checked: 0 }

  const { checked } = index
  const roots = index.folders.map(folder => ({ ...folder }))
  const linked = Array.isArray(state?.files)
  const incomplete = !linked || roots.some(root => !root.available || root.errors > 0)
  // All reviewed project folders live under GitHub. An error there cannot
  // be narrowed to a particular project by the inventory.
  const github = roots.find(root => root.name === 'GitHub')
  const partial = !linked || !github?.available || github.errors > 0
  const counts = Object.fromEntries([...aliases].map(alias => [alias,
    { count: 0, incomplete: partial || !index.totals[alias]?.available }]))
  counts.unassigned = { count: 0, incomplete }

  // Use annotations only for their edges. The current occurrence supplies
  // the owner and all file metadata, even if another file has the same name.
  const memberships = new Map()
  const projectsOf = ({ id, alias }) => memberships.get(id) ?? (alias ? [alias] : [])
  for (const { id, projects: uses } of linked ? state.files : []) {
    const current = index.byID.get(id)?.item
    if (!current) {
      // X-Ray links can originate outside GitHub. Only projects with an
      // unresolved link lose coverage when a different root is unavailable.
      if (incomplete) {
        for (const to of uses) if (aliases.has(to)) counts[to].incomplete = true
      }
      continue
    }
    if (current.alias && !aliases.has(current.alias)) continue
    const projects = projectsOf(current)
    for (const to of uses) {
      if (aliases.has(to) && !projects.includes(to)) projects.push(to)
    }
    memberships.set(current.id, projects)
  }

  const { alias = '', query = '', page: requested = 0, id } = input
  const terms = query.trim().normalize().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = []
  let total = 0, position = -1
  for (const { item, search } of index.files) {
    if (item.alias && !aliases.has(item.alias)) {
      // Only GitHub has reviewed project subtrees. A hidden owner also
      // disappears from the aggregate (the cached root remains untouched).
      github.count--
      continue
    }
    total++
    const projects = projectsOf(item)
    if (projects.length) {
      for (const project of projects) counts[project].count++
      if (alias && !projects.includes(alias)) continue
    } else {
      counts.unassigned.count++
      if (alias && alias !== 'unassigned') continue
    }
    if (input.countsOnly || !terms.every(term => search.includes(term))) continue
    if (item.id === id) position = matches.length
    matches.push(item)
  }
  const coverage = { checked, roots, total, counts, incomplete, linked }
  if (input.countsOnly) return coverage
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = position < 0 ? Math.min(requested, pages - 1) : Math.floor(position / pageSize)
  const items = matches.slice(page * pageSize, (page + 1) * pageSize).map(item => ({
    ...item, checked, projects: projectsOf(item), canCheck: canCheck(index.byID.get(item.id)),
  }))
  return {
    ...coverage, count: matches.length, page, pages, items,
    ...(id === undefined ? {} : { found: position >= 0 }),
  }
}
