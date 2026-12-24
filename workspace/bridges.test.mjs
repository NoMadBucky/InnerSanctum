import assert from 'node:assert/strict'
import test from 'node:test'
import { directed, projectBridges } from './public/bridges.js'
import { connectionStyle } from './public/roots.js'

const projects = new Map(['lake', 'island', 'studio'].map(alias => [alias, { alias, name: alias }]))
const reviewed = '2026-12-23'
const item = { id: 'draw', name: 'Proof.png', alias: 'lake', path: 'Lake/Proof.png' }
const record = (projects, relations = []) => ({ item, display: { projects, relations }, reviewed })

test('one shared file retains location, distinct owner claims and evidence for each end', () => {
  const links = [{ to: 'island', kind: 'requires', reason: 'Print' }, { to: 'studio', kind: 'references', reason: 'Guide' }]
  const [bridge] = projectBridges(projects, [], { files: [record(links)] })
  assert.equal(bridge.item, item)
  assert.deepEqual(bridge.ends.map(end => [end.alias, end.kind, end.reason]), [
    ['lake', 'contains', 'Mac inventory · Lake/Proof.png'],
    ['island', 'requires', `Owner · ${reviewed} · Print`],
    ['studio', 'references', `Owner · ${reviewed} · Guide`],
  ])
  const uses = { to: 'lake', kind: 'uses', reason: 'Chosen layout' }
  const [both] = projectBridges(projects, [], { files: [record([uses, ...links])] })
  assert.deepEqual(both.ends.map(e => e.kind), ['uses', 'requires', 'references'])
  assert.deepEqual(projectBridges(projects, [], { files: [record([uses])] }), [])
})

test('lineage uses resolved endpoints, never filename matches or inaccessible projects', () => {
  const proof = { ...item, alias: 'island', id: 'proof' }
  const files = [record([], [{ to: proof.id, kind: 'derived', reason: 'Crop' }])]
  for (const other of [item, { ...proof, alias: 'lake' }, { ...proof, alias: 'unknown' }, { ...proof, id: 'different' }]) {
    assert.deepEqual(projectBridges(projects, [], { files, targets: [{ item: other }] }), [])
  }
  const [route] = projectBridges(projects, [], { files, targets: [{ item: proof }] })
  assert.deepEqual(route.ends.map(end => end.item), [item, proof])
  assert.equal(route.kind, 'derived')
  assert.equal(route.reason, `Owner · ${reviewed} · Crop`)
  assert.ok(directed(route.kind))
})

test('a common service preserves different roles; shared locations remain undirected', () => {
  const entries = [{ alias: 'lake', relation: 'requires', date: reviewed, detail: 'Publishing' },
    { alias: 'studio', relation: 'used', date: '2026-12-10', detail: 'Trial' }]
  const paths = projectBridges(projects, [
    { id: 'service', kind: 'operation', name: 'Service', entries },
    { id: 'unused', kind: 'operation', name: 'Unused', entries: entries.slice(0, 1) },
    { id: 'location', kind: 'checkout', name: 'Folder', entries: entries.map(({ alias }) => ({ alias })) },
  ])
  assert.equal(paths.length, 2)
  assert.deepEqual(paths[0].ends.map(e => e.kind), ['requires', 'used'])
  assert.deepEqual(paths[1].ends.map(e => directed(e.kind)), [false, false])
  assert.equal(paths[1].location, true)
  assert.match(paths[0].ends[1].reason, /2026-12-10 · Trial/)
  assert.equal(directed('related'), false)
  assert.equal(directed('companion'), false)
  assert.equal(directed('revision'), true)
})

test('membership strength increases per decade then saturates; semantic styles ignore counts', () => {
  const counts = [1, 10, 100, 1000, 10000]
  for (const [i, count] of counts.entries()) {
    const style = connectionStyle(undefined, count)
    if (i) {
      const before = connectionStyle(undefined, counts[i - 1])
      assert.ok(before.alpha < style.alpha && before.width < style.width)
    }
    assert.deepEqual(connectionStyle('requires', count), connectionStyle('requires'))
  }
  assert.deepEqual(connectionStyle('', 100000), connectionStyle('', 10000))
  assert.ok(connectionStyle('requires').width > connectionStyle('used').width)
  assert.ok(connectionStyle('used').width > connectionStyle('references').width)
  assert.notEqual(connectionStyle('constructor').label, 'Contains')
})
