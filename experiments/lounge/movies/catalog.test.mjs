import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from './catalog.mjs'

function library(items) {
  return catalog(async (_path, headers) => {
    const offset = Number(headers['X-Plex-Container-Start'])
    return { offset, librarySectionID: 2, totalSize: items.length, Metadata: items.slice(offset, offset + 13) }
  }, '2')
}

const movie = (ratingKey, title) => ({ type: 'movie', ratingKey, title, thumb: `/library/metadata/${ratingKey}/thumb/11` })

test('sorts and searches the entire eligible library before paging, including an unchanging shuffled order', async () => {
  const items = Array.from({ length: 50 }, (_, i) =>
    ({ ...movie(i + 1, `Café & ice ${i + 1}`), year: 1970 + i, rating: i / 5, audienceRating: String(10 - i / 5) }))
  const shelves = library([
    ...items.toReversed(), items[0], movie(51, 'Snow'),
    { ...movie(52, 'Other'), librarySectionID: 3 }, { ...movie(53, 'Pilot'), type: 'episode' },
  ])
  assert.equal((await shelves.page({})).total, 51)
  const list = async (sort, start, seed, direction) => {
    const page = await shelves.page({ sort, start: String(start), q: ' cafe & ICE ', seed, direction })
    assert.equal(page.featured, null)
    assert.equal(page.total, 50)
    return page.movies.map(m => Number(m.id))
  }
  assert.deepEqual(await list('name', 48), [49, 50])
  assert.deepEqual(await list('release', 48), [2, 1])
  assert.equal((await list('critic', 0))[0], 50)
  assert.equal((await list('audience', 24))[0], 25)
  assert.equal((await list('audience', 24, undefined, 'asc'))[0], 26)
  const first = await list('random', 0, 'one')
  const all = [...first, ...await list('random', 24, 'one'), ...await list('random', 48, 'one')]
  assert.deepEqual(new Set(all), new Set(items.map(m => m.ratingKey)))
  assert.deepEqual(await list('random', 0, 'one'), first)
  assert.notDeepEqual(await list('random', 0, 'two'), first)
})

test('release uses the day when known, ratings keep zero, ties use name and missing values stay last', async () => {
  const shelves = library([
    { ...movie(1, 'Zulu'), year: 2020, originallyAvailableAt: '2020-11-01', audienceRating: 0, rating: 5 },
    { ...movie(2, 'Alpha'), year: 2020, originallyAvailableAt: '2020-01-01', audienceRating: '9.4', rating: 5 },
    { ...movie(3, 'Bravo'), year: 1999, rating: 0 },
    { ...movie(4, 'Charlie'), rating: 11, audienceRating: 'unrated' },
  ])
  const ids = async (sort, direction) => (await shelves.page({ sort, direction })).movies.map(m => m.id).join('')
  assert.equal(await ids('release'), '1234')
  assert.equal(await ids('release', 'asc'), '3214')
  assert.equal(await ids('audience'), '2134')
  assert.equal(await ids('audience', 'asc'), '1234')
  assert.equal(await ids('critic'), '2134')
  assert.equal(await ids('critic', 'asc'), '3214')
})

test('the feature agrees across visits, updates at Central midnight across DST and handles missing art', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-08T05:59:59Z') })
  const items = [movie(1, 'Blue'), movie(2, 'Gold'), movie(3, 'Green')]
  const shelves = library(items)
  const first = await shelves.today()
  assert.equal(first.until, Date.parse('2026-03-08T06:00:00Z'))
  assert.deepEqual((await shelves.page({ sort: 'random' })).featured, first)
  assert.deepEqual(await library(items.toReversed()).today(), first)
  t.mock.timers.tick(1000)
  const second = await shelves.today()
  assert.notEqual(second.movie.id, first.movie.id)
  assert.equal(second.until, Date.parse('2026-03-09T05:00:00Z'))
  items.push(movie(4, 'Ruby'))
  t.mock.timers.tick(60_001)
  assert.deepEqual(await shelves.today(), second)
  assert.equal(await library([]).today(), null)
  const noArt = await library([{ ...movie(5, 'Wind'), thumb: '/library/metadata/6/thumb' }]).today()
  assert.equal(noArt.movie.cover, false)
  assert.equal(noArt.movie.title, 'Wind')
})
