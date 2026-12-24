import assert from 'node:assert/strict'
import test from 'node:test'
import { branches, clusters } from './clusters.mjs'

function record(path, kind = 'other', { asset = false, ...fields } = {}) {
  const item = Object.freeze({ id: path, path, kind, size: 0, modified: 0, ...fields })
  return Object.freeze({ item, asset, work: false, search: path.normalize().toLowerCase() })
}

test('direct kinds and immediate folders partition a filtered search, even with identical names', () => {
  const prefix = 'GitHub/Studio/🗂 [draft]/'
  const first = record(`${prefix}a.jpg`, 'image', { modified: 9, size: 10, asset: true })
  const second = record(`${prefix}b.jpg`, 'image', { modified: 7 })
  const nested = record(`${prefix}image/a.jpg`, 'image', { modified: 5, size: 4 })
  const deep = record(`${prefix}image/raw/a.jpg`, 'image', { modified: 6, size: 1, asset: true })
  const code = record(`${prefix}a.js`, 'code')
  const bare = record(`${prefix}README`, 'other', { modified: -1 })
  const matches = Object.freeze([first, second, deep, nested, code, bare])
  assert.deepEqual(clusters(matches, prefix), [
    { type: 'folder', name: 'image', count: 2, bytes: 5, assets: 1, latest: 6, examples: [deep.item, nested.item] },
    { type: 'kind', name: 'image', count: 2, bytes: 10, assets: 1, latest: 9, examples: [first.item, second.item] },
    { type: 'kind', name: 'code', count: 1, bytes: 0, assets: 0, latest: 0, examples: [code.item] },
    { type: 'kind', name: 'other', count: 1, bytes: 0, assets: 0, latest: -1, examples: [bare.item] },
  ])
  assert.deepEqual(clusters([deep, nested], `${prefix}image/`).map(group => [group.type, group.name]), [
    ['kind', 'image'], ['folder', 'raw'],
  ])
  assert.deepEqual(clusters([], ''), [])
})

test('root grouping preserves literal names and orders ties consistently across search orders', () => {
  const names = ['__proto__', 'constructor', 'toString', 'kind:image', 'a\\b', 'é', 'e\u0301', ' %2F ']
  const matches = names.map(name => record(`${name}/README`))
  const direct = record('no-extension')
  const groups = clusters([direct, ...matches], '')
  assert.deepEqual(groups.map(group => group.name), [...names, 'other'].sort())
  assert.deepEqual(groups, clusters([...matches.reverse(), direct], ''))
  for (const { type, name, examples } of groups) {
    assert.deepEqual(examples.map(item => item.path), type === 'folder' ? [`${name}/README`] : ['no-extension'])
  }
})

test('every occurrence counts, but duplicate IDs do not crowd out distinct examples', () => {
  const a = record('notes/a', 'other', { size: 8, modified: 5, asset: true })
  const b = record('notes/b', 'other', { size: 4, modified: 5 })
  const c = record('notes/c', 'other', { modified: 4 })
  assert.deepEqual(clusters([a, a, b, c], ''), [
    { type: 'folder', name: 'notes', count: 4, bytes: 20, assets: 2, latest: 5, examples: [a.item, b.item, c.item] },
  ])
})

test('examples favor images and PDFs, then recency, independently of the requested file sort', () => {
  const text = record('media/a.md', 'document', { modified: 100 })
  const old = record('media/b.jpg', 'image', { modified: 2 })
  const image = record('media/c.png', 'image', { modified: 4 })
  const pdf = record('media/d.pdf', 'document', { modified: 3, pages: true })
  const recent = record('media/e.PDF', 'document', { modified: 6 })
  const [group] = clusters([text, old, image, pdf, recent], '')
  assert.equal(group.latest, 100)
  assert.deepEqual(group.examples, [recent.item, image.item, pdf.item])
  assert.deepEqual(clusters([text, old], '')[0].examples, [old.item, text.item])
})

test('small maps keep IDs in search order inside the exact immediate folder', () => {
  const prefix = 'GitHub/Studio/Proofs/'
  const note = record(`${prefix}art/notes.txt`, 'document', { id: 'note', modified: 8, size: 2 })
  const sibling = record(`${prefix}artwork/a.jpg`, 'image', { id: 'sibling' })
  const direct = record(`${prefix}art.jpg`, 'image', { id: 'direct' })
  const deep = record(`${prefix}art/raw/a.jpg`, 'image', { id: 'deep', modified: 3, size: 7, asset: true })
  const third = record(`${prefix}other/art/a.jpg`, 'image', { id: 'third' })
  const matches = Object.freeze([note, sibling, direct, deep, third])
  assert.deepEqual(branches(matches, prefix, 0), {
    groups: [], groupPages: 1, groupPage: 0,
    containers: [
      { type: 'folder', name: 'art', count: 2, bytes: 9, assets: 1, latest: 8,
        examples: [deep.item, note.item], ids: ['note', 'deep'] },
      { type: 'folder', name: 'artwork', count: 1, bytes: 0, assets: 0, latest: 0,
        examples: [sibling.item], ids: ['sibling'] },
      { type: 'folder', name: 'other', count: 1, bytes: 0, assets: 0, latest: 0,
        examples: [third.item], ids: ['third'] },
    ],
  })
})

test('containers require one to three folders and stop at one page of files', () => {
  const empty = { groups: [], groupPages: 1, groupPage: 0 }
  const flat = Array.from({ length: 12 }, (_, i) => record(`${i}.jpg`, 'image'))
  assert.deepEqual(branches([], '', 0), empty)
  assert.deepEqual(branches(flat, '', 0), empty)
  assert.deepEqual(branches(['a', 'b', 'c', 'd'].map(name => record(`${name}/file`)), '', 0), empty)

  const photos = Array.from({ length: 13 }, (_, i) => record(`shoot/${i}.jpg`, 'image', { id: `id-${i}` }))
  const dozen = photos.slice(0, 12)
  const small = branches(dozen, '', 0)
  assert.deepEqual(small.groups, [])
  assert.deepEqual(small.containers.map(group => group.ids), [dozen.map(({ item }) => item.id)])
  const large = branches(photos, '', 1)
  assert.equal(large.containers, undefined)
  assert.deepEqual(large.groups.map(({ type, name, count }) => [type, name, count]), [['folder', 'shoot', 13]])
})

test('direct kinds stay disjoint from matching files in a same-named folder', () => {
  const prefix = 'GitHub/Studio/'
  const images = Array.from({ length: 7 }, (_, i) => record(`${prefix}${i}.jpg`, 'image', { asset: true, size: 2 }))
  const notes = Array.from({ length: 6 }, (_, i) => record(`${prefix}${i}.txt`, 'document', { size: 1 }))
  const nested = Array.from({ length: 7 }, (_, i) => record(`${prefix}image/${i}.jpg`, 'image', { size: 3 }))
  const direct = [...images, ...notes]
  const examples = records => records.slice(0, 3).map(({ item }) => item)
  const kinds = [
    { type: 'kind', name: 'image', count: 7, bytes: 14, assets: 7, latest: 0, examples: examples(images) },
    { type: 'kind', name: 'document', count: 6, bytes: 6, assets: 0, latest: 0, examples: examples(notes) },
  ]
  assert.deepEqual(branches(direct, prefix, 1).groups, kinds)
  assert.deepEqual(branches([...direct, ...nested], prefix, 0).groups, [
    { type: 'folder', name: 'image', count: 7, bytes: 21, assets: 0, latest: 0, examples: examples(nested) },
    ...kinds,
  ])
})

test('group pages reconstruct the ranked folders with examples on each page', () => {
  const names = Array.from({ length: 25 }, (_, i) => `set-${i}`)
  const matches = Object.freeze(names.flatMap((name, i) =>
    Array.from({ length: i + 1 }, (_, j) => record(`${name}/${j}.png`, 'image', { modified: j }))))
  const pages = [0, 1, 2].map(i => branches(matches, '', 1, i))
  assert.deepEqual(pages.map(({ groupPage, groupPages, groupCount, groups }) =>
    [groupPage, groupPages, groupCount, groups.length]), [[0, 3, 25, 12], [1, 3, 25, 12], [2, 3, 25, 1]])
  assert.deepEqual(branches(matches, '', 0, 99), pages[2])
  assert.deepEqual(clusters(matches, '', 1).filter(group => group.examples.length), pages[1].groups)
  const groups = pages.flatMap(page => page.groups)
  assert.deepEqual(groups.map(group => group.name), names.toReversed())
  for (const [i, group] of groups.toReversed().entries()) {
    assert.equal(group.count, i + 1)
    assert.deepEqual(group.examples.map(item => item.path),
      Array.from({ length: Math.min(i + 1, 3) }, (_, j) => `${names[i]}/${i - j}.png`))
  }
})

test('10,000 matches retain exact summaries and at most 36 examples from the first 12 ranked groups', () => {
  const prefix = 'GitHub/Paper/'
  const names = Array.from({ length: 100 }, (_, i) => `folder-${String(i).padStart(2, '0')}`)
  const matches = names.toReversed().flatMap(name => Array.from({ length: 100 }, (_, i) =>
    record(`${prefix}${name}/deep/${i}.png`, 'image', { size: 99 - i, modified: i, asset: i % 5 === 0 })))
  matches.sort((a, b) => b.item.size - a.item.size)
  const groups = clusters(Object.freeze(matches), prefix)
  const tail = branches(matches, prefix, 0, 99)
  assert.equal(tail.groupPages, 9)
  assert.equal(tail.groupPage, 8)
  assert.equal(tail.groups.length, 4)
  assert.equal(tail.groups[0].examples.length, 3)
  assert.equal(groups.length, 100)
  assert.equal(groups.reduce((total, group) => total + group.count, 0), matches.length)
  assert.equal(groups.flatMap(group => group.examples).length, 36)
  for (const [i, { examples, ...summary }] of groups.entries()) {
    const name = names[i]
    assert.deepEqual(summary, { type: 'folder', name, count: 100, bytes: 4950, assets: 20, latest: 99 })
    assert.deepEqual(examples.map(item => item.path),
      i < 12 ? [99, 98, 97].map(n => `${prefix}${name}/deep/${n}.png`) : [])
  }
})

test('following every range link reconstructs the search order across the 144-file boundary', () => {
  for (const [count, depth] of [[13, 1], [144, 1], [145, 2], [301, 2]]) {
    const matches = Object.freeze(Array.from({ length: count }, (_, i) => record(`${count - i}.jpg`, 'image')))
    let pages = [0]
    for (let level = 0; level < depth; level++) {
      pages = pages.flatMap(page => branches(matches, '', page, 0, level).groups.map(group => {
        const start = group.page * 12
        assert.equal(group.type, 'range')
        assert.equal(group.name, `${start + 1}–${start + group.count}`)
        assert.deepEqual(group.examples, matches.slice(start, start + Math.min(3, group.count)).map(r => r.item))
        return group.page
      }))
    }
    const reconstructed = pages.flatMap(page => {
      const leaf = branches(matches, '', page, 0, depth)
      assert.deepEqual(leaf.groups, [])
      assert.deepEqual(leaf.range, [page * 12 + 1, Math.min(count, (page + 1) * 12)])
      return matches.slice(leaf.range[0] - 1, leaf.range[1])
    })
    assert.deepEqual(reconstructed, matches)
  }
})

test('a flat 10,000-file shoot opens in at most three steps with no skipped or duplicated pages', () => {
  const prefix = 'GitHub/Paper/Shoot/'
  const matches = Array.from({ length: 10_000 }, (_, i) =>
    record(`${prefix}${i}.jpg`, 'image', { size: 7, asset: true, modified: i }))
  for (const page of [0, 1, 11, 12, 143, 144, 499, 833]) {
    let range = [1, 10000]
    for (let level = 0; level <= 3; level++) {
      const result = branches(matches, prefix, page, 0, level)
      assert.deepEqual(result.range, range)
      if (!result.groups.length) {
        assert.equal(level, 3)
        assert.equal(range[0], page * 12 + 1)
        assert.equal(range[1], Math.min(matches.length, (page + 1) * 12))
        break
      }
      assert.ok(result.groups.length <= 12)
      let first = range[0]
      for (const group of result.groups) {
        assert.equal(group.type, 'range')
        assert.equal(group.page * 12 + 1, first)
        assert.equal(group.count, group.assets)
        assert.equal(group.bytes, group.count * 7)
        first += group.count
        assert.equal(group.examples[0].modified, first - 2)
      }
      assert.equal(first, range[1] + 1)
      range = result.groups.findLast(group => group.page <= page).name.split('–').map(Number)
    }
  }
})
