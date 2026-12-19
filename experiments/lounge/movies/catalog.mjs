import { day, digest } from '../store.mjs'

const pageSize = 24
const names = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago' })
export const id = value => /^[1-9]\d{0,15}$/.test(String(value))

export function thumbnail({ thumb, ratingKey }) {
  if (typeof thumb === 'string' && /^\/library\/metadata\/\d+\/thumb(?:\/\d+)?$/.test(thumb) &&
      thumb.split('/')[3] === String(ratingKey)) return thumb
}

function score(value) {
  return /^\d+(?:\.\d+)?$/.test(String(value)) && Number(value) <= 10 ? Number(value) : null
}

function listing(item) {
  const date = item.originallyAvailableAt
  const year = /^\d{4}$/.test(item.year) ? Number(item.year) : null
  const release = /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) ? date : year && String(year)
  return {
    id: String(item.ratingKey), title: item.title, year, cover: !!thumbnail(item), release,
    audience: score(item.audienceRating), critic: score(item.rating),
  }
}

// Only keep the fields needed on the shelves. Plex can cap the requested
// window, so advance by the raw count, not the number of eligible movies.
async function load(metadata, section) {
  const rows = new Map()
  let start = 0, total
  do {
    const data = await metadata(`/library/sections/${section}/all?type=1&sort=titleSort:asc`, {
      'X-Plex-Container-Start': String(start), 'X-Plex-Container-Size': '256',
    })
    const items = data.Metadata ?? []
    total = Number(data.totalSize ?? (start + items.length))
    if (String(data.librarySectionID ?? section) !== section || Number(data.offset ?? start) !== start ||
        !Number.isSafeInteger(total) || total > 100_000 || (!items.length && total > start)) throw new Error('Invalid shelf')
    for (const item of items) {
      if (item.type !== 'movie' || !id(item.ratingKey) || String(item.librarySectionID ?? section) !== section ||
          typeof item.title !== 'string' || !item.title.trim()) continue
      rows.set(String(item.ratingKey), { name: item.titleSort || item.title, movie: listing(item) })
    }
    start += items.length
  } while (start < total)
  return [...rows.values()].sort((a, b) => names.compare(a.name, b.name) ||
    names.compare(a.movie.id, b.movie.id)).map(row => row.movie)
}

function shuffle(movies, seed) {
  return movies.map(movie => ({ movie, rank: digest(`${seed}:${movie.id}`) }))
    .sort((a, b) => a.rank.localeCompare(b.rank)).map(row => row.movie)
}

function ordered(movies, sort, direction, seed) {
  if (sort === 'random') return shuffle(movies, seed)
  if (sort === 'name') return direction === 'asc' ? movies : movies.toReversed()
  // Stable sort breaks ties by name. A zero score beats a missing score,
  // and unknown dates or ratings stay last in both directions.
  return movies.toSorted((a, b) => {
    const left = a[sort], right = b[sort]
    if (left == null || right == null) return Number(left == null) - Number(right == null)
    if (left === right) return 0
    return (left < right ? -1 : 1) * (direction === 'asc' ? 1 : -1)
  })
}

const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function catalog(metadata, section) {
  let index, expires = 0, loading, pick
  async function shelves() {
    if (Date.now() < expires) return index
    // Coalesce the TV and catalog reads. Never cache a viewer decision.
    loading ??= load(metadata, section).then(rows => {
      index = rows
      expires = Date.now() + 60_000
      return rows
    }).finally(() => { loading = null })
    return loading
  }

  function featured(movies) {
    if (!movies.length) return null
    const today = calendar.format(Date.now())
    const midnightUTC = Date.parse(today)
    // Chicago midnight is 05:00 or 06:00 UTC, including on DST weekends.
    let until = midnightUTC + day + 5 * 3_600_000
    if (calendar.format(until) === today) until += 3_600_000
    let movie = pick?.today === today && movies.find(m => m.id === pick.id)
    if (!movie) {
      const posters = movies.filter(m => m.cover)
      const cycle = shuffle(posters.length ? posters : movies, 'matinee')
      movie = cycle[(midnightUTC / day) % cycle.length]
      pick = { today, id: movie.id }
    }
    return { movie, until }
  }

  return {
    async today() { return featured(await shelves()) },
    async page({ start = '0', q = '', sort = 'name', direction = sort === 'name' ? 'asc' : 'desc', seed = 'default' }) {
      if (typeof start !== 'string' || !/^\d{1,7}$/.test(start) || typeof q !== 'string' || q.length > 120 ||
          !['name', 'release', 'audience', 'critic', 'random'].includes(sort) ||
          !['asc', 'desc'].includes(direction) || typeof seed !== 'string' || !/^[\w-]{1,64}$/.test(seed)) return null
      const all = await shelves()
      const term = fold(q.trim())
      const matches = term ? all.filter(movie => fold(movie.title).includes(term)) : all
      const offset = Number(start)
      return {
        movies: ordered(matches, sort, direction, seed).slice(offset, offset + pageSize),
        pageSize, total: matches.length, featured: !term && !offset ? featured(all) : null,
      }
    },
  }
}
