// Evidence comes from open listings and the signed-in catalog. A suggestion
// is never itself evidence for another file. Keep occurrences independent.
const words = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const filename = name => name.normalize().toLowerCase()
const generic = new Set(['design', 'gallery', 'landing', 'litigation', 'home', 'work', 'personal'])
const empty = { links: [], suggestions: [], dismissed: [] }

function distinctiveStem(name) {
  const stem = words(name.replace(/\.[^.]+$/, ''))
  if (stem.length >= 6 && /\p{L}/u.test(stem) &&
    !/^(?:img|dscf?|dscn|pxl|pict|image|photo|screenshot|screen shot|untitled|scan|frame|copy|export|logo|icon|banner|cover|header|background|thumbnail|favicon|preview|default|appicon|index)(?:[ \d_-].*|\d.*|$)/.test(stem)) return stem
}

function copyOf(item) {
  // An imported checksum without a new read can describe a disconnected
  // drive. Never use it to infer a current project relationship.
  if (!item.match || !item.size || item.local && !(item.attached && item.checkedAt)) return
  return `${item.size}:${item.match}`
}

function index(map, key, alias) {
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(alias)
}

export function reviewProjects(sources, projects, decision) {
  const byName = new Map(), catalog = new Map(), artwork = new Map(), byCopy = new Map(), titles = new Map()
  const records = new Map(), byStem = new Map(), posters = new Map()
  // A layered original and a published rendition can have different sizes
  // and extensions. Only suggest a distinctive name tied to a single project.
  function indexStem(name, alias) {
    const stem = distinctiveStem(name)
    if (!stem) return
    if (stem.length >= 8) {
      const extension = name.slice(name.lastIndexOf('.'))
      const prior = byStem.get(stem)
      if (prior === undefined) byStem.set(stem, { alias, extension })
      else if (prior?.alias !== alias) byStem.set(stem, null)
      else if (prior.extension !== extension) prior.extension = null
    }
    return true
  }
  for (const [alias, project] of projects) {
    for (const label of [alias, project.name]) {
      const phrase = words(label)
      if (phrase.length < 3 || generic.has(phrase)) continue
      for (const variant of [phrase, phrase.replaceAll(' ', '')]) index(titles, variant, alias)
    }
    for (const asset of [...(project.assets ?? []), project.poster, project.poster?.fallback]) {
      if (!asset?.type?.startsWith('image/') || !asset.path) continue
      // Catalog paths are relative to the InnerSanctum checkout. Match
      // only exact paths in the authorized Mac listing, never a suffix or
      // a picker path that happens to resemble a checkout.
      const path = asset.path.startsWith('../') ? `GitHub/${asset.path.slice(3)}` : `GitHub/InnerSanctum/${asset.path}`
      index(artwork, path, alias)
      if (asset === project.poster || asset === project.poster?.fallback) index(posters, path, alias)
      const name = filename(asset.path.split('/').at(-1))
      if (indexStem(name, alias)) index(catalog, name, alias)
    }
  }
  function record(item) {
    if (!records.has(item)) records.set(item, { links: [], suggestions: [], dismissed: [] })
    return records.get(item)
  }
  function known(item, alias, reason) {
    if (!projects.has(alias)) return
    const { links } = record(item)
    const prior = links.find(link => link.alias === alias)
    if (prior) prior.reason += ` · ${reason}`
    else {
      links.push({ alias, reason })
      const name = filename(item.name)
      if (item.size && indexStem(name, alias)) index(byName, `${item.size}:${name}`, alias)
    }
  }
  function suggest(item, alias, reason) {
    if (!projects.has(alias)) return
    const { links, suggestions, dismissed } = record(item)
    if (links.some(link => link.alias === alias) || dismissed.includes(alias)) return
    const prior = suggestions.find(link => link.alias === alias)
    if (!prior) {
      suggestions.push({ alias, reason })
      return true
    }
    if (reason === 'Matching checksum and size' && prior.reason !== reason) {
      prior.reason = reason
      return true
    }
  }
  function matched(item) {
    const key = copyOf(item)
    if (!key) return
    if (!byCopy.has(key)) byCopy.set(key, { items: new Set(), aliases: new Set() })
    const group = byCopy.get(key)
    if (group.items.has(item)) return
    group.items.add(item)
    let added = false
    for (const { alias } of records.get(item)?.links ?? []) {
      if (group.aliases.has(alias)) continue
      group.aliases.add(alias)
      for (const other of group.items) if (suggest(other, alias, 'Matching checksum and size')) added = true
    }
    for (const alias of group.aliases) if (suggest(item, alias, 'Matching checksum and size')) added = true
    return added
  }
  for (const source of sources.values()) {
    const mac = source.key.startsWith('mac:')
    for (const item of source.items) {
      const saved = decision(item)
      if (mac) {
        if (item.alias) known(item, item.alias, 'Project folder')
        if (item.alias && item.cover) known(item, item.alias, 'Project cover')
        for (const alias of artwork.get(item.path) ?? []) {
          // A pinned poster or its fallback may have been superseded by a
          // custom cover. An exact path alone cannot establish what is shown.
          const poster = posters.get(item.path)?.has(alias)
          known(item, alias, poster ? 'Catalog poster path' : 'Catalog artwork path')
          if (poster) (record(item).posters ??= []).push(alias)
        }
        for (const alias of item.links ?? []) known(item, alias, 'File X-Ray')
      }
      for (const alias of saved?.projects ?? []) {
        if (projects.has(alias)) known(item, alias, 'Confirmed in Review')
        else {
          const prior = record(item)
          prior.unavailable = (prior.unavailable ?? 0) + 1
        }
      }
      if (saved?.dismissed) record(item).dismissed = saved.dismissed.filter(alias => projects.has(alias))
    }
  }
  const phrases = []
  for (const [phrase, aliases] of titles) {
    if (aliases.size === 1) phrases.push([` ${phrase} `, aliases.values().next().value])
  }
  for (const source of sources.values()) {
    // A named selection can identify a whole camera roll of IMG_#### files.
    // A label, including one loaded from an inventory, is only a suggestion.
    const label = source.gatherName && ` ${words(source.gatherName)} `
    const named = label ? phrases.filter(([phrase]) => label.includes(phrase)) : []
    for (const item of source.items) {
      matched(item)
      if (source.key.startsWith('mac:')) {
        for (const alias of item.relatedProjects ?? []) suggest(item, alias, 'Related file in File X-Ray')
      }
      for (const alias of source.groups ?? []) suggest(item, alias, 'Grouped in Locations')
      const name = filename(item.name)
      for (const alias of byName.get(`${item.size}:${name}`) ?? []) suggest(item, alias, 'Same filename and size')
      for (const alias of catalog.get(name) ?? []) suggest(item, alias, 'Same filename as project artwork')
      const rendition = byStem.get(distinctiveStem(name))
      if (rendition && rendition.extension !== name.slice(name.lastIndexOf('.'))) {
        suggest(item, rendition.alias, 'Same artwork name in another format')
      }
      const path = ` ${words([source.path || source.folder, item.path || item.name].filter(Boolean).join(' '))} `
      for (const [phrase, alias] of phrases) if (path.includes(phrase)) suggest(item, alias, 'Project name in path')
      for (const [, alias] of named) suggest(item, alias, 'Project name in Gather source')
    }
  }
  return { get: item => records.get(item) ?? empty, matched }
}

export const linkedCount = info => info.links.length + (info.unavailable ?? 0)
export const projectMatch = info => !!(linkedCount(info) || info.suggestions.length)
export const candidate = flag => flag === 'archive' || flag === 'delete'

// Count a shared image once in the overall totals and once for each of its
// projects. Historical records outside open listings have no current evidence.
export function projectUsage(sources, evidence, decision) {
  const rows = new Map()
  let total = 0, matched = 0, suggested = 0, shared = 0, flagged = 0, unavailable = 0, missingLinks = false
  for (const source of sources.values()) {
    if (source.key.startsWith('mac:') && source.items.length && source.revision == null) missingLinks = true
    for (const item of source.items) {
      total++
      const info = evidence.get(item)
      if (!projectMatch(info)) continue
      matched++
      if (info.suggestions.length) suggested++
      if (linkedCount(info) > 1) shared++
      if (info.unavailable) unavailable++
      const flag = decision(item)?.flag
      if (candidate(flag)) flagged++
      for (const kind of ['links', 'suggestions']) {
        for (const { alias } of info[kind]) {
          if (!rows.has(alias)) rows.set(alias, { links: 0, suggestions: 0, archive: 0, delete: 0 })
          const row = rows.get(alias)
          row[kind]++
          if (candidate(flag)) row[flag]++
        }
      }
    }
  }
  return { rows, total, matched, suggested, shared, flagged, unavailable, missingLinks }
}

// A dismissal suppresses only this occurrence's suggestions. Folder and
// X-Ray evidence cannot be changed by a decision in Review.
export function decideProjects(prior, aliases, action) {
  const next = { ...prior }
  for (const key of ['projects', 'dismissed']) {
    const values = new Set(next[key])
    for (const alias of aliases) {
      if (key === action) values.add(alias)
      else values.delete(alias)
    }
    if (values.size) next[key] = [...values]
    else delete next[key]
  }
  return next
}
