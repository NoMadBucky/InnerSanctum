import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { knowledgeSource } from './knowledge.mjs'
import { indexConcepts, neighborhood } from './public/knowledge.js'
import { exampleGraph } from './public/knowledge-example.js'

test('Knowledge graph: Personal requires its own private read permission and explicit listener scope', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'sanctum-knowledge-access-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const reader = knowledgeSource(directory)
  const permission = { adoption: '6'.repeat(64), personal: 'read', access: 'local' }
  const set = (name, data) => writeFileSync(join(directory, name), JSON.stringify(data), { mode: 0o600 })
  set('task-access.json', permission)
  assert.equal(reader.available(false), false)
  assert.equal(await reader(new AbortController().signal, false), undefined)
  for (const settings of [null, {}, { ...permission, personal: 'write' }, { ...permission, adoption: null },
    { ...permission, access: 'remote' }, { ...permission, adoption: 'wrong' }]) {
    set('knowledge-access.json', settings)
    assert.equal(reader.available(false), false)
    assert.equal(reader.available(true), false)
  }
  // Check permission changes only. A positive permission never triggers a read.
  const canonical = join(import.meta.dirname, '..') === join(homedir(), 'GitHub/InnerSanctum')
  set('knowledge-access.json', permission)
  assert.equal(reader.available(false), canonical)
  assert.equal(reader.available(true), false)
  set('knowledge-access.json', { ...permission, access: 'both' })
  assert.equal(reader.available(true), canonical)
  const setting = join(directory, 'knowledge-access.json')
  chmodSync(setting, 0o644)
  assert.equal(reader.available(false), false)
  rmSync(setting)
  symlinkSync(join(directory, 'task-access.json'), setting)
  assert.equal(reader.available(false), false)
  rmSync(setting)
  set('knowledge-access.json', null)
  assert.equal(reader.available(true), false)
})

test('Knowledge graph: all fictional strands connect real endpoints without asserting duplicate pairs', () => {
  const data = exampleGraph(), model = indexConcepts(data)
  assert.equal(model.nodes.length, data.nodes.length)
  assert.equal(model.edges.length, data.links.length)
  assert.equal(new Set(data.links.map(e => JSON.stringify([e.source, e.target]))).size, data.links.length)
  assert.ok(model.nodes.some(node => !node.neighbors.size))
  assert.deepEqual(exampleGraph(), data)
})

const point = id => ({ id: String(id), title: `Point ${id}`, type: 'Note', tags: [] })
const edge = (source, target) => ({ source: String(source), target: String(target), via: ['Markdown'] })
test('Knowledge graph: matching display names retain distinct OKF paths and links', () => {
  const nodes = ['A', 'B', 'C'].map(id => ({ ...point(id), title: 'Reef chart' }))
  const model = indexConcepts({ nodes: [point('sea'), ...nodes], links: [edge('sea', 'A'), edge('B', 'sea')] })
  const sea = model.byId.get('sea')
  assert.equal(sea.outgoing[0].node.id, 'A')
  assert.equal(sea.incoming[0].node.id, 'B')
  assert.equal(model.byId.get('C').neighbors.size, 0)
  assert.equal(model.nodes.filter(node => node.duplicateTitle).length, 3)
})

test('Knowledge graph: hop traversal follows both directions and retains only edges inside the view', () => {
  const model = indexConcepts({ nodes: [1, 2, 3, 4, 5, 6].map(point),
    links: [edge(1, 2), edge(3, 1), edge(2, 3), edge(3, 4), edge(4, 5), edge(9, 1)] })
  const current = model.byId.get('1')
  assert.deepEqual(current.incoming.map(entry => entry.node.id), ['3'])
  assert.deepEqual(current.outgoing.map(entry => entry.node.id), ['2'])
  const near = neighborhood(model, current, 1), far = neighborhood(model, current, 2)
  assert.deepEqual(near.nodes.map(node => node.id).sort(), ['1', '2', '3'])
  assert.equal(near.links.length, 3)
  assert.deepEqual(far.nodes.map(node => node.id).sort(), ['1', '2', '3', '4'])
  assert.equal(far.links.length, 4)
  assert.equal(neighborhood(model, current, 0).nodes.length, 6)
})

test('Knowledge graph: drawing limits preserve the current concept, full index and complete connection lists', () => {
  const nodes = Array.from({ length: 1601 }, (_, i) => point(i))
  const links = []
  for (let i = 1; i <= 1600; i++) {
    for (let j = 1; j <= 5; j++) links.push(edge(i, (i + j) % 1600 + 1))
    links.push(edge(0, i))
  }
  const model = indexConcepts({ nodes, links })
  const view = neighborhood(model, model.byId.get('0'), 0)
  assert.equal(view.limited, true)
  assert.equal(view.nodes.length, 1500)
  assert.equal(view.links.length, 3000)
  assert.equal(view.links.filter(link => link.from.id === '0').length, 1499)
  assert.equal(model.nodes.length, 1601)
  assert.equal(model.byId.get('0').outgoing.length, 1600)
  assert.equal(neighborhood(model, model.byId.get('1600'), 0).nodes[0].id, '1600')
})
