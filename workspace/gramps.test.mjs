import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { genealogySource } from './gramps.mjs'
import { ancestryFrom } from './public/genealogy.js'

const input = { username: 'fixture', password: 'test-passphrase', grant: 'never forwarded' }
const signal = new AbortController().signal
const metadata = {
  database: { name: 'Verified Wisconsin' }, default_person: 'handle-b',
  object_counts: { people: 2, families: 1, citations: 4, sources: 3 },
  researcher: { email: 'private value' },
}
const people = [
  { handle: 'handle-a', gramps_id: 'I0001', profile: { name_display: 'Test, Alex',
    addresses: [{ street: 'private value' }], birth: { date: 'about 1882', type: 'Birth', place: 'private value' } } },
  { handle: 'handle-b', gramps_id: 'I0002', profile: { name_given: 'Bryn', name_surname: 'Test' } },
]
const families = [{ father_handle: 'handle-a', mother_handle: 'not-visible', child_ref_list: [
  { ref: 'handle-b', citation_list: ['private value'] }, { ref: 'handle-c' },
] }]

test('Gramps sign-in builds a new restricted snapshot from verified metadata and visible relationships', async () => {
  const paths = []
  const read = genealogySource({ transport: async (url, options) => {
    const { pathname, origin, searchParams } = new URL(url)
    paths.push(pathname)
    assert.equal(origin, 'http://127.0.0.1:5055')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.ok(options.signal instanceof AbortSignal)
    if (pathname === '/api/token/') {
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), { username: input.username, password: input.password })
      return Response.json({ access_token: 'fixture-token', refresh_token: 'private value' })
    }
    assert.equal(options.method, 'GET')
    assert.deepEqual(options.headers, { Authorization: 'Bearer fixture-token' })
    assert.equal(options.body, undefined)
    if (pathname === '/api/metadata/') return Response.json(metadata)
    assert.equal(searchParams.get('page'), '1')
    assert.equal(searchParams.get('pagesize'), '250')
    assert.ok(searchParams.get('keys'))
    if (pathname === '/api/people/') {
      assert.equal(searchParams.get('profile'), 'self')
      return Response.json(people)
    }
    assert.equal(pathname, '/api/families/')
    return Response.json(families)
  } })
  const result = await read(input, signal)
  assert.deepEqual(paths, ['/api/token/', '/api/metadata/', '/api/people/', '/api/families/'])
  assert.equal(result.home, 1)
  assert.ok(!('starts' in result))
  assert.equal(result.people[1].name, 'Bryn Test')
  assert.deepEqual(result.people[0].birth, { date: 'about 1882', type: 'Birth' })
  assert.deepEqual(result.families, [{ parents: [0], children: [1] }])
  assert.equal(result.citations, 4)
  assert.doesNotMatch(JSON.stringify(result), /handle-|private value|fixture|passphrase|never forwarded|not-visible/)
})

test('Gramps resolves a private starting preference only inside the signed-in verified tree', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-start-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'genealogy-start.json')
  const records = [...people, ...[
    { name_given: 'Alex Quinn', name_surname: 'Test', name_display: 'A. Test' },
    { name_display: 'Alex M. Test' }, { name_display: 'Test, Alexander' },
    { name_display: 'Chris Alex Test' }, { name_given: 'Alex', name_surname: 'Testson' },
  ].map((profile, i) => ({ handle: `extra-${i}`, gramps_id: `X${i}`, profile }))]
  async function resolve(preference, mode = 0o600) {
    writeFileSync(file, JSON.stringify(preference), { mode: 0o600 })
    chmodSync(file, mode)
    const read = genealogySource({ directory, transport: async url => {
      assert.doesNotMatch(url, /Alex|Test|unknown/)
      if (url.endsWith('/token/')) return Response.json({ access_token: 'fixture' })
      if (url.endsWith('/metadata/')) return Response.json({
        ...metadata, object_counts: { people: records.length, families: 0 },
      })
      return Response.json(records)
    } })
    return read(input, signal)
  }
  assert.deepEqual((await resolve({ given: ' Álex ', surname: 'TEST' })).starts, [0, 2, 3])
  const unique = await resolve({ given: 'Alex Quinn', surname: 'Test' })
  assert.deepEqual(unique.starts, [2])
  assert.equal(unique.home, 1)
  assert.doesNotMatch(JSON.stringify(unique), /Quinn|handle-|name_given/)
  assert.deepEqual((await resolve({ id: 'I0001' })).starts, [0])
  const missing = await resolve({ id: 'unknown', given: 'Alex', surname: 'Test' })
  assert.deepEqual(missing.starts, [])
  assert.doesNotMatch(JSON.stringify(missing), /unknown/)
  assert.equal((await resolve({ id: 'I0001' }, 0o644)).starts, undefined)
})

test('Ancestry follows direct parent links, distinguishes the oldest year from depth and counts a shared ancestor once', () => {
  const records = ['1900', '1860', '1850', 'about 1780', '12 May 1760', 'before 1600', '1671–1678', '1550', '1490']
    .map((date, i) => ({ birth: { type: i === 7 ? 'Baptism' : 'Birth', date } }))
  const parents = new Map([[0, [1, 2]], [1, [3, 4]], [2, [5]], [5, [3]], [3, [6, 7]], [8, [1]]])
  const all = ancestryFrom(records, parents, 0)
  assert.deepEqual(all.levels.map(level => level.length), [2, 2, 1, 2])
  assert.equal(all.route.has(8), false)
  assert.equal(all.earliest, 4)
  assert.deepEqual(all.route.get(3), { depth: 3, child: 5 })
  assert.equal(all.shared, true)
  assert.equal(all.cycle, false)
  const one = ancestryFrom(records, parents, 0, 1)
  assert.deepEqual(one.route.get(3), { depth: 2, child: 1 })
  assert.equal(one.levels.length, 3)
  assert.equal(one.shared, false)
  assert.equal(ancestryFrom(records, parents, 0, 2).earliest, 3)
  assert.deepEqual(ancestryFrom(records, parents, 4).levels, [])
})

test('Ancestry handles 5,000 people and stops circular parent links without dropping other lines', () => {
  const records = Array.from({ length: 5000 }, () => ({}))
  const parents = new Map(records.slice(1).map((_, i) => [i, [i + 1]]))
  parents.set(4998, [0, 4998, 4999])
  const result = ancestryFrom(records, parents, 0)
  assert.equal(result.cycle, true)
  assert.equal(result.earliest, undefined)
  assert.equal(result.levels.length, 4999)
  assert.deepEqual(result.levels.at(-1), [4999])
  assert.deepEqual(result.route.get(0), { depth: 0 })
})

test('Gramps denies login safely and never reads people for an unexpected or oversized tree', async () => {
  for (const [status, data, error] of [
    [403, null, 'login'], [429, null, 'busy'],
    [200, { database: { name: 'Archived' } }, 'tree'],
    [200, { ...metadata, object_counts: { people: 5001, families: 0 } }, 'limit'],
  ]) {
    let calls = 0
    const read = genealogySource({ transport: async url => {
      calls++
      if (url.endsWith('/token/')) return Response.json({ access_token: 'example' }, { status })
      assert.ok(url.endsWith('/metadata/'))
      return Response.json(data)
    } })
    assert.deepEqual(await read(input, signal), { error })
    assert.equal(calls, status === 200 ? 2 : 1)
  }
})

test('Gramps joins relatives across pages, and refuses a changed page count', async () => {
  const records = [...Array.from({ length: 249 }, (_, i) => ({ handle: `person${i}`, profile: {} })), ...people]
  for (const changed of [false, true]) {
    const pages = []
    const read = genealogySource({ transport: async url => {
      const { pathname, searchParams } = new URL(url)
      if (pathname === '/api/token/') return Response.json({ access_token: 'example' })
      if (pathname === '/api/metadata/') return Response.json({
        ...metadata, object_counts: { people: records.length, families: 1 },
      })
      if (pathname === '/api/families/') return Response.json(families)
      const page = Number(searchParams.get('page'))
      pages.push(page)
      return Response.json(records.slice((page - 1) * 250, page * 250), {
        headers: { 'X-Total-Count': String(records.length + (changed && page === 2 ? 1 : 0)) },
      })
    } })
    if (changed) await assert.rejects(read(input, signal), /Tree changed/)
    else {
      const tree = await read(input, signal)
      assert.equal(tree.home, 250)
      assert.deepEqual(tree.families, [{ parents: [249], children: [250] }])
    }
    assert.deepEqual(pages, [1, 2])
  }
})

test('Gramps prevents overlapping sign-ins, aborts on lock and rejects incomplete pages', async () => {
  let calls = 0
  const job = new AbortController()
  const read = genealogySource({ now: () => 2, transport: async () => {
    calls++
    return Response.json({ access_token: 'fixture' })
  } })
  const loading = read(input, job.signal)
  assert.deepEqual(await read(input, signal), { error: 'busy' })
  job.abort()
  await assert.rejects(loading)
  assert.equal(calls, 1)
  const partial = genealogySource({ transport: async url => Response.json(url.endsWith('/token/') ? { access_token: 'fixture' }
    : url.endsWith('/metadata/') ? metadata : people.slice(0, 1)) })
  await assert.rejects(partial(input, signal), /Tree changed/)
})
