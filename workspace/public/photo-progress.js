// A review file contains decisions, never reader handles. Only a current
// listing can supply a path, a thumbnail or a way to open an image.
export const reviewStages = ['Needs review', 'Reviewed', 'Integrated']
export const reviewFlags = { keep: 'Keep', archive: 'Archive', delete: 'Deletion candidate' }
export const maxReviewBytes = 20 * 1024 * 1024
export const maxRecords = 250_000
const maxPlaces = 2000
const maxHistory = 365
const digest = /^[0-9a-f]{64}$/
const placeKey = /^(?:mac:(?:Desktop|Documents|Downloads|Pictures|Movies|Music|GitHub)|(?:space|folder|gather|example):[0-9a-f]{64})$/
const validLabel = text => typeof text === 'string' && text.trim() && text.length <= 160
  && !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(text)
const timestamp = n => Number.isSafeInteger(n) && n > 0 && n <= 8.64e15
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= maxRecords
const fields = (row, keys) => row && typeof row === 'object' && !Array.isArray(row)
  && Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key))

function check(ok) {
  if (!ok) throw new Error('Invalid photo progress file')
}

export function validReviewTags(tags) {
  return Array.isArray(tags) && tags.length <= 32 &&
    tags.every(tag => validLabel(tag) && tag === tag.trim() && tag.length <= 64 && !tag.includes(',')) &&
    new Set(tags.map(tag => tag.normalize().toLowerCase())).size === tags.length
}

// Only explicit decisions travel with a record. Evidence, paths, project
// names, access to a reader and computed suggestions stay in the open view.
function validDecision(value, projects, previous) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length
      || Object.keys(value).some(key => !['flag', 'projects', 'dismissed'].includes(key))) return false
  if (Object.hasOwn(value, 'flag') && (typeof value.flag !== 'string' || !Object.hasOwn(reviewFlags, value.flag))) return false
  const seen = new Set()
  for (const field of ['projects', 'dismissed']) {
    const list = value[field]
    if (list === undefined) continue
    if (!Array.isArray(list) || !list.length || list.length > 128) return false
    for (const alias of list) {
      if (typeof alias !== 'string' || !/^[a-z0-9-]{1,64}$/.test(alias) || seen.has(alias)) return false
      // A retired project must not block unrelated saves. Preserve only
      // an existing decision of the same kind on this exact occurrence.
      if (projects && !projects.has(alias) && !previous?.[field]?.includes(alias)) return false
      seen.add(alias)
    }
  }
  return true
}

export function reviewedCopies(book) {
  const matches = new Set()
  for (const { states, matches: known } of book.places.values()) {
    for (const [id, match] of known) if (states.get(id)) matches.add(match)
  }
  return matches
}

export function reviewBook() {
  return { places: new Map(), plans: [], history: [] }
}

export function planLocation(book, name) {
  if (!validLabel(name) || book.plans.length >= maxPlaces || book.plans.includes(name)) return false
  book.plans.push(name)
  return true
}

// Only a complete listing supersedes an older one. A page, a selection
// within a larger folder or an interrupted walk cannot retire earlier rows.
// Compute the whole update first, including bounds, before applying any of it.
export function observeImages(book, sources) {
  const next = new Map(book.places)
  let changed = false
  for (const { key, label, checked, complete, items, listedKeys } of sources) {
    check(typeof key === 'string' && placeKey.test(key) && validLabel(label) && timestamp(checked) && typeof complete === 'boolean')
    const prior = next.get(key)
    // A newly opened progress file may be newer than an index or a Gather
    // snapshot. Allow older rows to be viewed without erasing newer work.
    const older = prior && checked < prior.checked
    const states = new Map(complete && !older ? [] : prior?.states)
    const before = prior?.states.size ?? 0
    const keys = listedKeys ?? items.map(item => item.reviewKey)
    let added = false
    for (const reviewKey of keys) {
      check(typeof reviewKey === 'string' && digest.test(reviewKey))
      if (!prior?.states.has(reviewKey)) added = true
      states.set(reviewKey, prior?.states.get(reviewKey) ?? 0)
    }
    if (listedKeys) check(items.every(item => listedKeys.has(item.reviewKey)))
    if (!prior && !states.size) continue
    if (older && !added) continue
    const keep = map => new Map([...(map ?? [])].filter(([id]) => states.has(id)))
    const place = older ? { ...prior, complete: false, states } :
      { key, label, checked, complete, states, tags: keep(prior?.tags), matches: keep(prior?.matches), decisions: keep(prior?.decisions) }
    if (added || before !== states.size || place.complete !== prior?.complete || place.label !== prior?.label) changed = true
    next.set(key, place)
  }
  if (next.size > maxPlaces || [...next.values()].reduce((n, place) => n + place.states.size, 0) > maxRecords) {
    throw new Error('Photo review holds up to 250,000 records in 2,000 locations. Save progress before starting another collection.')
  }
  book.places = next
  return changed
}

export function reviewCounts(book) {
  const stages = [0, 0, 0]
  const flags = { keep: 0, archive: 0, delete: 0 }
  const places = []
  let finished = 0, total = 0
  for (const place of book.places.values()) {
    const parts = [0, 0, 0]
    for (const stage of place.states.values()) parts[stage]++
    for (const { flag } of place.decisions.values()) if (flag) flags[flag]++
    const size = place.states.size
    total += size
    parts.forEach((n, i) => { stages[i] += n })
    const status = !place.complete ? 'Partial' : !size ? 'No images' :
      parts[2] === size ? 'Integrated' : !parts[0] ? 'Reviewed' : parts[0] === size ? 'Needs review' : 'In progress'
    if (status === 'Integrated') finished++
    places.push({ ...place, stages: parts, total: size, status })
  }
  return { total, stages, flags, finished, places }
}

export function recordProgress(book, time = Date.now()) {
  const { stages, finished, places } = reviewCounts(book)
  book.history.push({ time, stages, finished, locations: places.length, planned: book.plans.length })
  if (book.history.length > maxHistory) book.history.shift()
}

export function writeProgress(book) {
  const places = Array.from(book.places.values(), ({ key, label, checked, complete, states, tags, matches, decisions }) => ({
    key, label, checked, complete,
    records: Array.from(states, ([id, stage]) => {
      const row = [id, stage]
      if (tags.has(id) || matches.has(id) || decisions.has(id)) row.push(tags.get(id) ?? [], matches.get(id) ?? null)
      if (decisions.has(id)) row.push(decisions.get(id))
      return row
    }),
  }))
  const text = JSON.stringify({ version: 3, places, plans: book.plans, history: book.history })
  check(new TextEncoder().encode(text).length <= maxReviewBytes)
  return text
}

export function readProgress(text, projects, previous) {
  check(typeof text === 'string' && text.length <= maxReviewBytes && new TextEncoder().encode(text).length <= maxReviewBytes)
  const data = JSON.parse(text)
  check(fields(data, ['version', 'places', 'plans', 'history']) && [1, 2, 3].includes(data.version))
  check(Array.isArray(data.places) && data.places.length <= maxPlaces)
  check(Array.isArray(data.history) && data.history.length <= maxHistory)
  check(Array.isArray(data.plans) && data.plans.length <= maxPlaces)
  const book = reviewBook()
  for (const name of data.plans) check(planLocation(book, name))
  let n = 0
  for (const place of data.places) {
    check(fields(place, ['key', 'label', 'checked', 'complete', 'records']))
    const { key, label, checked, complete, records } = place
    check(typeof key === 'string' && placeKey.test(key) && !book.places.has(key) && validLabel(label))
    check(timestamp(checked) && typeof complete === 'boolean' && Array.isArray(records))
    n += records.length
    check(n <= maxRecords)
    const states = new Map(), tags = new Map(), matches = new Map(), decisions = new Map()
    for (const row of records) {
      check(Array.isArray(row) && (row.length === 2 || data.version >= 2 && row.length === 4 || data.version === 3 && row.length === 5)
        && typeof row[0] === 'string' && digest.test(row[0])
        && !states.has(row[0]) && [0, 1, 2].includes(row[1]))
      states.set(row[0], row[1])
      if (row.length >= 4) {
        check(validReviewTags(row[2]) && (row[3] === null || row[1] > 0 && typeof row[3] === 'string' && digest.test(row[3])))
        if (row[2].length) tags.set(row[0], row[2])
        if (row[3]) matches.set(row[0], row[3])
        if (row.length === 5) {
          check(validDecision(row[4], projects, previous?.places.get(key)?.decisions.get(row[0])))
          decisions.set(row[0], row[4])
        }
      }
    }
    book.places.set(key, { key, label, checked, complete, states, tags, matches, decisions })
  }
  for (const point of data.history) {
    check(fields(point, ['time', 'stages', 'finished', 'locations', 'planned']) && timestamp(point.time))
    const { stages, locations, finished, planned } = point
    check(Array.isArray(stages) && stages.length === 3 && stages.every(count) && count(stages[0] + stages[1] + stages[2]))
    check(count(locations) && count(finished) && finished <= Math.min(locations, stages[2]) && locations <= maxPlaces
      && count(planned) && planned <= maxPlaces && (locations || !stages.some(Boolean)))
    book.history.push(point)
  }
  return book
}
