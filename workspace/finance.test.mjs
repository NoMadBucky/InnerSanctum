import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { financeSource } from './finance.mjs'
import { savePrivateJSON } from './preferences.mjs'

const checking = randomUUID(), card = randomUUID(), brokerage = randomUUID()
const key = 'a'.repeat(64)
const now = () => new Date(2026, 0, 26, 12).getTime()
const job = new AbortController().signal

function setup(t, accounts = [{ id: checking }]) {
  const directory = mkdtempSync(join(tmpdir(), 'sure-settings-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const save = options => savePrivateJSON(directory, 'sure.json', options)
  save({ key, accounts })
  return { save, directory }
}

function account(id, changes) {
  return { id, status: 'active', exclude_from_reports: false, currency: 'USD', classification: 'asset',
    name: 'Checking', account_type: 'depository', balance_cents: 100000, institution_name: 'Private Bank', ...changes }
}

function row(amount, changes) {
  return { id: randomUUID(), account: { id: checking }, signed_amount_cents: amount, date: '2026-01-25',
    name: 'Payment', currency: 'USD', kind: 'standard', excluded: false, split_parent: false, ...changes }
}

function page(rows, number = 1, count = rows.length) {
  return Response.json({ transactions: rows, pagination: {
    page: number, per_page: 100, total_count: count, total_pages: Math.max(1, Math.ceil(count / 100)),
  } })
}

test('Finance needs a private file, a key and an explicit, distinct set of account IDs on every read', async t => {
  const { directory, save } = setup(t)
  const options = { directory, transport: assert.fail }
  const read = financeSource(options)
  for (const invalid of [{}, { key, accounts: [] }, { key, accounts: [{ id: checking }, { id: checking }] },
    { key, accounts: [{ id: '../transactions' }] }, { key, accounts: [{ id: card, through: '2026-02-29' }] },
    { key: `${key}\n`, accounts: [{ id: checking }] }]) {
    save(invalid)
    assert.equal(financeSource(options), undefined)
  }
  save({ key, accounts: [{ id: checking }] })
  chmodSync(join(directory, 'sure.json'), 0o644)
  assert.equal(financeSource(options), undefined)
  await assert.rejects(read(0, job), /Incomplete household/)
  rmSync(join(directory, 'sure.json'))
  assert.equal(financeSource(options), undefined)
})

test('Finance keeps selected USD balances, split children and gross flows separate from internal movements', async t => {
  const { directory } = setup(t, [{ id: checking, through: '2026-01-08' }, { id: card }, { id: brokerage }])
  const accounts = [
    account(checking), account(card, { name: 'Card', account_type: 'credit_card', classification: 'liability', balance_cents: 435 }),
    account(brokerage, { name: 'Brokerage', account_type: 'investment', balance_cents: 2500 }),
  ]
  const rows = [
    row(50001, { notes: 'private memo', external_id: 'external number', merchant: { name: 'private merchant' } }),
    row(-5000, { split_parent: true, name: 'Parent' }), row(-2000), row(-3000, { category: { name: 'Groceries' } }),
    row(-195, { excluded: true, name: 'Omit this' }), row(-5000, { kind: 'cc_payment' }),
    row(5000, { kind: 'funds_movement', account: { id: card } }),
    row(-8600, { kind: 'loan_payment' }), row(-2500, { kind: 'investment_contribution' }),
    row(2500, { kind: 'funds_movement', account: { id: brokerage } }),
    row(400, { account: { id: brokerage }, name: 'Dividend' }), row(-199, { kind: 'one_time' }),
    row(-15, { transfer: { other_account: { name: 'Unselected counterparty' } } }),
  ]
  const paths = []
  function transport(url, options) {
    const target = new URL(url)
    assert.equal(target.origin, 'http://127.0.0.1:3077')
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.deepEqual(options.headers, { Accept: 'application/json', 'X-Api-Key': key })
    paths.push(target.pathname)
    if (paths.length <= 3) return Response.json(accounts[paths.length - 1])
    assert.deepEqual(target.searchParams.getAll('account_ids[]'), [checking, card, brokerage])
    assert.equal(target.searchParams.get('start_date'), '2026-01-01')
    assert.equal(target.searchParams.get('end_date'), '2026-01-26')
    return page(rows)
  }
  const source = financeSource({ directory, transport, now })
  assert.equal(paths.length, 0)
  const result = await source(0, job)
  assert.deepEqual(paths, [...accounts.map(a => `/api/v1/accounts/${a.id}`), '/api/v1/transactions'])
  assert.deepEqual([result.assets, result.liabilities, result.netWorth], [102500, 435, 102065])
  assert.deepEqual([result.income, result.spending], [50001, 5214])
  assert.equal(result.accounts[0].through, '2026-01-08')
  assert.equal(result.accounts[1].through, null)
  assert.deepEqual(result.transactions.map(r => r.group), ['income', 'spending', 'spending', 'card',
    'transfer', 'loan', 'contribution', 'transfer', 'investment', 'spending', 'spending'])
  const json = JSON.stringify(result)
  assert.doesNotMatch(json, /private|external number|Parent|Omit this|Unselected/i)
  for (const secret of [checking, card, brokerage, key, rows[0].id]) assert(!json.includes(secret))
})

test('Finance handles an empty prior year month, credits on a card and complete, stable pagination', async t => {
  const { directory } = setup(t)
  const rows = Array.from({ length: 101 }, () => row(-10, { date: '2025-12-31' }))
  let next = () => page(rows.slice(100), 2, 101)
  function transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking,
      { classification: 'liability', account_type: 'credit_card', balance_cents: -200 }))
    const params = new URL(url).searchParams
    if (params.get('start_date') === '2025-11-01') return page([])
    assert.equal(params.get('start_date'), '2025-12-01')
    assert.equal(params.get('end_date'), '2025-12-31')
    return params.get('page') === '1' ? page(rows.slice(0, 100), 1, 101) : next()
  }
  const read = financeSource({ directory, transport, now })
  const prior = await read(1, job)
  assert.equal(prior.netWorth, 200)
  assert.equal(prior.spending, 1010)
  assert.deepEqual((await read(2, job)).transactions, [])
  for (next of [() => page([rows[0]], 2, 101), () => page([], 2, 101), () => page([], 2, 100),
    () => page([rows[100]], 1, 101), () => new Response('not JSON')]) {
    await assert.rejects(read(1, job))
  }
})

test('Finance refuses partial selections, foreign currency, unsafe totals, unknown activity and stale requests', async t => {
  const { directory } = setup(t)
  let selected = {}, rows = []
  function transport(url) {
    return url.includes('/accounts/') ? Response.json(account(checking, selected)) : page(rows)
  }
  const read = financeSource({ directory, transport, now })
  for (selected of [{ status: 'draft' }, { currency: 'EUR' }, { exclude_from_reports: true },
    { id: randomUUID() }, { classification: null }, { balance_cents: 1.5 }]) {
    await assert.rejects(read(0, job))
  }
  selected = {}
  for (const change of [{ account: { id: brokerage } }, { currency: 'EUR' }, { date: '2026-01-27' },
    { signed_amount_cents: '100' }, { split_parent: null }, { kind: 'unknown' }]) {
    rows = [row(15, change)]
    await assert.rejects(read(0, job))
  }
  rows = [row(Number.MAX_SAFE_INTEGER), row(1)]
  await assert.rejects(read(0, job))
  const blocked = financeSource({ directory, transport: assert.fail, now })
  for (const month of [-1, 12, '0', null]) await assert.rejects(blocked(month, job), /Incomplete household/)
  await assert.rejects(blocked(0, AbortSignal.abort()), { name: 'AbortError' })
})
