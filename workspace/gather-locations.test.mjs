import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { bindPhotoGather } from './public/photo-gather.js'
import { readPhotoInventory, readPhotoSnapshot, writePhotoInventory } from './public/photo-inventory.js'

const file = (name, bytes = 'abc') => new File([bytes], name, { lastModified: 123 })
const sha256 = createHash('sha256').update('abc').digest('hex')

// Drive Gather's picker and confirmation handlers with in-memory sidecars.
// Only the controls need stand-ins; the inventory and file reads are real.
function fixture(t) {
  const controls = new Map()
  function element(tag, text) {
    const node = {
      value: '', isConnected: true, querySelector() { return this },
      append() {}, prepend() {}, replaceChildren() {}, add() {}, setAttribute() {}, focus() {}, showModal() {}, close() {},
    }
    if (tag === 'button' && text) controls.set(text, node)
    if (tag === 'input') controls.set('picker', node)
    return node
  }
  function get(name) {
    if (!controls.has(name)) controls.set(name, element())
    return controls.get(name)
  }
  get('personal').value = 'personal'
  get('spaces').querySelectorAll = () => [get('personal')]
  globalThis.document = { getElementById: id => get(id.replace(/^gather-/, '')) }
  globalThis.window = new EventTarget()
  globalThis.Option = class {}
  const tab = new AbortController()
  t.after(() => {
    tab.abort()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.Option
  })
  const gather = bindPhotoGather({
    element, icon: element, viewer: { close() {} }, signal: tab.signal, sample: { examples: { mosaic: [] } },
    synology: async () => ({ timeline: async () => ({ pageSize: 1, items: [{ name: 'nas.jpg', bytes: 3 }] }) }),
  })
  const click = name => get(name).onclick()
  function pick(name, files) {
    get(name).files = files
    get(name).onchange()
  }
  // Gather closes the progress dialog in the same turn it commits the batch.
  const run = start => new Promise(resolve => {
    get('dialog').close = resolve
    start()
  })
  return { gather, tab, get, click, pick, submit: name => run(() => click(name)), open: list => run(() => pick('ledger', [list])) }
}

function assertFresh(time, start) {
  assert.equal(new Date(time).toISOString(), time)
  assert.ok(Date.parse(time) >= start && Date.parse(time) <= Date.now())
}

test('locations returns independent local records, with times only for successful byte checks', async t => {
  const { gather, tab, get, pick, click, submit } = fixture(t)
  const files = [file('one.xmp'), file('two.xmp')]
  t.mock.method(files[1], 'arrayBuffer', async () => { throw new Error('unreadable') })
  for (const f of files) {
    pick('directory', [Object.assign(f, { webkitRelativePath: `Roll/${f.name}` })])
    await submit('Add to view')
  }
  await submit('personal')
  assert.match(get('count').textContent, /1 NAS preview/)
  const before = gather.locations()
  assert.deepEqual(JSON.parse(JSON.stringify(before)), before)
  assert.deepEqual(before.map(s => s.label), ['Roll', 'Roll (2)'])
  assert.notEqual(before[0].selectionId, before[1].selectionId)
  const review = gather.review(id => before[1].selectionId === id ? ['journal'] : [])
  assert.deepEqual(review.local.map(s => [s.label, s.selectionId]), before.map(s => [s.label, s.selectionId]))
  assert.deepEqual(review.local.map(s => s.groups), [[], ['journal']])
  const { id, selectionId, added, items } = before[0]
  assert.match(selectionId, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
  assert.deepEqual(before[0], {
    id, selectionId, added, label: 'Roll', kind: 'folder', saved: false, observedAt: null,
    items: [{ id: items[0].id, name: 'one.xmp', path: 'Roll/one.xmp', modified: 123, size: 3,
      attached: true, sha256: null, checkedAt: null }],
  })
  const copy = gather.locations()
  copy[0].items[0].name = 'changed'
  copy[0].label = 'changed'
  copy.pop()
  assert.deepEqual(gather.locations(), before)
  click('check')
  const start = Date.now()
  await submit('Check files')
  gather.show(false)
  const checked = gather.locations()
  const { checkedAt } = checked[0].items[0]
  assertFresh(checkedAt, start)
  assert.equal(items[0].checkedAt, null)
  assert.deepEqual(checked, [{ ...before[0], items: [{ ...items[0], sha256, checkedAt }] }, before[1]])
  tab.abort()
  assert.deepEqual(gather.locations(), [])
})

test('inventory time stays separate from reconnects; reopening resets selection identity and evidence', async t => {
  const { gather, pick, click, submit, open } = fixture(t)
  const saved = {
    id: crypto.randomUUID(), kind: 'files', label: 'Trip', added: '2020-01-01T00:00:00Z',
    items: ['one.xmp', 'two.xmp'].map(name => ({
      id: crypto.randomUUID(), name, path: name, modified: null, size: 3, sha256, favorite: true, meta: { camera: 'Private' },
    })),
  }
  const observedAt = '2020-01-02T00:00:00Z'
  const forged = { selectionId: crypto.randomUUID(), checkedAt: observedAt, attached: true, file: {}, related: ['bad'], url: 'blob:bad' }
  const text = writePhotoInventory([saved]).trimEnd().split('\n')
    .map(line => JSON.stringify({ ...JSON.parse(line), observedAt, ...forged })).join('\n')
  assert.deepEqual(readPhotoInventory(text), [saved])
  assert.deepEqual(readPhotoSnapshot(text), { observedAt, sources: [saved] })
  const list = file('trip.jsonl', text)
  await open(list)
  const [source] = gather.locations()
  assert.notEqual(source.selectionId, forged.selectionId)
  assert.notEqual(source.selectionId, saved.id)
  assert.deepEqual(source, {
    ...saved, selectionId: source.selectionId, saved: true, observedAt,
    items: saved.items.map(({ meta, favorite, ...item }) => ({ ...item, attached: false, checkedAt: null })),
  })
  click('reconnect')
  pick('picker', [file('one.xmp'), file('two.xmp', 'xyz')])
  const start = Date.now()
  await submit('Check and reconnect')
  const [connected] = gather.locations()
  const { checkedAt } = connected.items[0]
  assertFresh(checkedAt, start)
  assert.deepEqual(connected, { ...source, items: [{ ...source.items[0], attached: true, checkedAt }, source.items[1]] })
  const exported = writePhotoInventory([{
    ...saved, selectionId: source.selectionId, items: saved.items.map(item => ({ ...item, checkedAt, attached: true })),
  }])
  assert.doesNotMatch(exported, /selectionId|checkedAt|attached/)
  click('clear')
  click('Clear view')
  await open(list)
  const [reopened] = gather.locations()
  assert.notEqual(reopened.selectionId, source.selectionId)
  assert.deepEqual(reopened, { ...source, selectionId: reopened.selectionId })
})
