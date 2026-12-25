import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { FinanceRateLimit, financeSource } from './finance.mjs'
import { activityWindow, balanceChanges, compareMonthlyLimit, compareSpending, compareStatement, dollars } from './public/finance-review.js'
import { compareRetirement } from './public/finance-plan.js'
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
  const decimal = String(Math.abs(amount)).padStart(3, '0')
  return { id: randomUUID(), account: { id: checking }, signed_amount_cents: amount, date: '2026-01-25',
    amount_decimal: `${amount > 0 ? '-' : ''}${decimal.slice(0, -2)}.${decimal.slice(-2)}`,
    name: 'Payment', currency: 'USD', kind: 'standard', excluded: false, split_parent: false, tags: [], ...changes }
}

function page(rows, number = 1, count = rows.length) {
  return Response.json({ transactions: rows, pagination: {
    page: number, per_page: 100, total_count: count, total_pages: Math.max(1, Math.ceil(count / 100)),
  } })
}

function day(incoming, outgoing, changes) {
  return {
    account: { id: checking }, date: '2026-01-25', currency: 'USD', flows_factor: 1,
    start_balance_cents: 100000 - incoming + outgoing, end_balance_cents: 100000,
    cash_inflows_cents: incoming, cash_outflows_cents: outgoing, cash_adjustments_cents: 0,
    non_cash_inflows_cents: 0, non_cash_outflows_cents: 0, non_cash_adjustments_cents: 0,
    net_market_flows_cents: 0, ...changes,
  }
}

function history(balances, changes) {
  return Response.json({ balances, pagination: { page: 1, per_page: 100, total_count: balances.length, total_pages: 1, ...changes } })
}

function single(t, rows, balances, options = {}) {
  const { directory } = setup(t)
  return financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking, options.account))
    if (url.includes('/balances?')) return history(balances, options.meta)
    if (url.endsWith('/split')) return Response.json(options.split)
    return page(rows)
  } })
}

test('Finance needs a private file, a key and an explicit, distinct set of account IDs on every read', async t => {
  const { directory, save } = setup(t)
  const options = { directory, transport: assert.fail }
  const read = financeSource(options)
  for (const invalid of [{}, { key, accounts: [] }, { key, accounts: [{ id: checking }, { id: checking }] },
    { key, accounts: [{ id: '../transactions' }] }, { key, accounts: [{ id: card, through: '2026-02-29' }] },
    { key, accounts: [{ id: checking, source: ' ' }] }, { key, accounts: [{ id: checking, owner: 33 }] },
    { key, accounts: [{ id: checking, owner: 'x'.repeat(65) }] }, { key, accounts: [{ id: checking, through: '' }] },
    { key, accounts: [{ id: checking }], upcoming: 'true' }, { key, accounts: [{ id: checking }], netWorthHistory: 1 },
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
  const { directory } = setup(t, [{ id: checking, through: '2026-01-08', owner: 'Household', source: 'Statement' },
    { id: card }, { id: brokerage }])
  const accounts = [
    account(checking), account(card, { name: 'Card', account_type: 'credit_card', classification: 'liability', balance_cents: 435 }),
    account(brokerage, { name: 'Brokerage', account_type: 'investment', balance_cents: 2500 }),
  ]
  const rows = [
    row(50001, { notes: 'private memo', external_id: 'external number', merchant: { name: 'private merchant' } }),
    row(-5000, { split_parent: true, excluded: true, name: 'Parent' }), row(-2000), row(-3000, { category: { name: 'Groceries' } }),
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
    if (target.pathname.endsWith('/split')) {
      return Response.json({ transaction_id: rows[1].id, currency: 'USD', amount_cents: 5000, children: rows.slice(2, 4) })
    }
    assert.equal(target.searchParams.get('start_date'), '2026-01-01')
    assert.equal(target.searchParams.get('end_date'), '2026-01-26')
    if (target.pathname.endsWith('/balances')) {
      const selected = target.searchParams.get('account_id')
      if (selected === checking) return history([day(50001, 21509)])
      assert.equal(selected, card)
      return history([day(5000, 0, {
        account: { id: card }, flows_factor: -1, start_balance_cents: 5435, end_balance_cents: 435,
      })])
    }
    assert.deepEqual(target.searchParams.getAll('account_ids[]'), [checking, card, brokerage])
    return page(rows)
  }
  const source = financeSource({ directory, transport, now })
  assert.equal(paths.length, 0)
  const result = await source(0, job)
  assert.deepEqual(paths, [...accounts.map(a => `/api/v1/accounts/${a.id}`), '/api/v1/transactions',
    '/api/v1/balances', '/api/v1/balances', `/api/v1/transactions/${rows[1].id}/split`])
  assert.deepEqual([result.assets, result.liabilities, result.netWorth], [102500, 435, 102065])
  assert.deepEqual([result.income, result.spending], [50001, 5214])
  assert.equal(result.accounts[0].through, '2026-01-08')
  assert.equal(result.accounts[0].owner, 'Household')
  assert.equal(result.accounts[0].source, 'Statement')
  assert(result.accounts[0].history[0].excluded)
  assert.equal(result.transactions.at(-1).suggested, true)
  assert.deepEqual(result.transactions.filter(r => r.split).map(r => r.split), [1, 1])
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
    if (url.includes('/balances?')) return history(params.get('start_date') === '2025-11-01' ? [] :
      [day(0, 1010, { date: '2025-12-31', flows_factor: -1, start_balance_cents: 5, end_balance_cents: 1015 })])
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
    if (url.includes('/balances?')) return history([])
    return url.includes('/accounts/') ? Response.json(account(checking, selected)) : page(rows)
  }
  const read = financeSource({ directory, transport, now })
  for (selected of [{ status: 'draft' }, { currency: 'EUR' }, { exclude_from_reports: true },
    { id: randomUUID() }, { classification: null }, { balance_cents: 1.5 }, { account_type: 'unknown' },
    { account_type: 'loan' }, { classification: 'liability' }, { balance_cents: 2 ** 53 }]) {
    await assert.rejects(read(0, job))
  }
  selected = {}
  for (const change of [{ account: { id: brokerage } }, { currency: 'EUR' }, { date: '2026-01-27' },
    { signed_amount_cents: '100' }, { split_parent: null }, { kind: 'unknown' }, { amount_decimal: '0.15' },
    { amount_decimal: '-0.1501' }, { amount_decimal: '-0.1499' }, { tags: null }, { tags: [{ id: 'refund' }] }]) {
    rows = [row(15, change)]
    await assert.rejects(read(0, job))
  }
  rows = [row(Number.MAX_SAFE_INTEGER), row(1)]
  await assert.rejects(read(0, job))
  const blocked = financeSource({ directory, transport: assert.fail, now })
  for (const month of [-1, 12, '0', null]) await assert.rejects(blocked(month, job), /Incomplete household/)
  for (const [month, span] of [[0, 0], [11, 2], [1, '2'], [0, 3]]) await assert.rejects(blocked(month, job, span))
  await assert.rejects(blocked(0, AbortSignal.abort()), { name: 'AbortError' })
})

const period = { start: '2026-01-25', end: '2026-01-26', opening: '1000', closing: '1000' }
const tagged = { tags: [{ name: 'IS:refund' }, { name: 'Other private tag' }] }
const debt = { account_type: 'credit_card', classification: 'liability' }

function closing(id, date, amount, changes = {}, meta = {}) {
  const balances = date ? [{ account: { id }, currency: 'USD', date, end_balance_cents: amount, flows_factor: 1,
    name: 'Private valuation', ...changes }] : []
  const count = balances.length ? 13 : 0
  return history(balances, { per_page: 1, total_pages: count || 1, total_count: count, ...meta })
}

test('Net worth history compares the same accounts, including an estimate and a debt, separately from spending', async t => {
  const car = randomUUID(), loan = randomUUID()
  const accounts = [checking, car, loan].map(id => ({ id }))
  const { directory, save } = setup(t, accounts)
  const values = new Map([
    [checking, account(checking)],
    [car, account(car, { name: 'Car', account_type: 'vehicle', balance_cents: 500000 })],
    [loan, account(loan, { name: 'Other debt', account_type: 'other_liability', classification: 'liability', balance_cents: 150000 })],
  ])
  let dates = [], quota = null, missing = false
  const source = financeSource({ directory, now, transport(url, options) {
    assert.equal(options.method, 'GET')
    const { pathname, searchParams: params } = new URL(url)
    if (pathname.includes('/accounts/')) return Response.json(values.get(pathname.split('/').at(-1)))
    if (pathname === '/api/v1/transactions') return page([row(-2000, { date: '2026-01-01' })])
    assert.equal(pathname, '/api/v1/balances')
    const id = params.get('account_id')
    if (id === checking) {
      const response = history([day(0, 2000, { date: '2026-01-01' })])
      if (quota != null) response.headers.set('X-RateLimit-Remaining', String(quota))
      return response
    }
    const end = params.get('end_date')
    assert.equal(params.get('per_page'), '1')
    assert.equal(params.has('start_date'), false)
    dates.push([id, end])
    if (id === car) return end === '2025-12-31' ? closing(car, missing ? null : '2025-11-10', 520000)
      : closing(car, '2026-01-09', 500000)
    assert.equal(id, loan)
    return closing(loan, end, end === '2025-12-31' ? 155000 : 150000, { flows_factor: -1 })
  } })
  const ordinary = await source(0, job)
  assert.equal(ordinary.worthHistory, undefined)
  assert.deepEqual(dates, [])
  save({ key, accounts, netWorthHistory: true })
  const data = await source(0, job)
  assert.deepEqual(dates, [car, loan].flatMap(id => [[id, '2025-12-31'], [id, '2026-01-26']]))
  assert.equal(data.netWorth, 450000)
  assert.equal(data.spending, 2000)
  assert.deepEqual(data.worthHistory, { opening: 467000, closing: 450000, change: -17000, values: [
    { initial: 102000, last: 100000, effect: -2000, asOf: '2026-01-01' },
    { initial: 520000, last: 500000, effect: -20000, asOf: '2026-01-09' },
    { initial: 155000, last: 150000, effect: 5000, asOf: '2026-01-26' },
  ] })
  const text = JSON.stringify(data)
  for (const value of [checking, car, loan, 'Private valuation']) assert(!text.includes(value))
  missing = true
  assert.deepEqual((await source(0, job)).worthHistory, { problem: 'history', missing: [1] })
  dates = []
  quota = 3
  assert.deepEqual((await source(0, job)).worthHistory, { problem: 'quota' })
  assert.deepEqual(dates, [])
})

test('Net worth history can carry a quiet prior close but never copies today’s balance into the past', async t => {
  const accounts = [{ id: checking }]
  const { directory, save } = setup(t, accounts)
  save({ key, accounts, netWorthHistory: true })
  let rows = [], balances = [], prior = () => closing(checking, '2025-10-18', 95000), reads = 0
  const source = financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking))
    if (url.includes('/transactions?')) return page(rows)
    const params = new URL(url).searchParams
    if (params.has('start_date')) return history(balances)
    reads++
    assert.equal(params.get('account_id'), checking)
    assert.equal(params.get('per_page'), '1')
    assert.equal(params.get('end_date'), '2025-11-30')
    return prior()
  } })
  const quiet = await source(1, job)
  assert.equal(quiet.netWorth, 100000)
  assert.deepEqual(quiet.worthHistory, { opening: 95000, closing: 95000, change: 0, values: [
    { initial: 95000, last: 95000, effect: 0, asOf: '2025-10-18' },
  ] })
  assert.equal(balanceChanges(quiet)[0].last, 95000)
  const check = compareStatement(quiet, 0, { start: quiet.start, end: quiet.end, opening: '950', closing: '950' })
  assert(check.agrees)
  assert.equal(check.asOf, '2025-10-18')
  prior = () => closing(checking, null)
  const lost = await source(1, job)
  assert.deepEqual(lost.worthHistory, { problem: 'history', missing: [0] })
  assert.equal(lost.netWorth, 100000)
  rows = [row(-500, { date: '2025-12-01' })]
  const pending = await source(1, job)
  assert.deepEqual(pending.worthHistory, { problem: 'history', missing: [0] })
  assert.equal(pending.spending, null)
  rows = []
  balances = [day(0, 0, { date: '2025-12-02' })]
  assert.deepEqual((await source(1, job)).worthHistory, { problem: 'history', missing: [0] })
  assert.equal(reads, 2)
})

test('Net worth history rejects wrong account, date, currency, signs, stale totals and broken pages', async t => {
  const accounts = [{ id: checking }]
  const { directory, save } = setup(t, accounts)
  save({ key, accounts, netWorthHistory: true })
  let prior, final
  const source = financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking, { account_type: 'property' }))
    if (url.includes('/transactions?')) return page([])
    return new URL(url).searchParams.get('end_date') === '2025-12-31' ? prior() : final()
  } })
  const normal = () => closing(checking, '2025-12-18', 100000)
  prior = final = normal
  assert.equal((await source(0, job)).worthHistory.change, 0)
  for (const changes of [{ date: '2026-01-01' }, { date: '' }, { date: '2025-02-29' }, { account: { id: card } },
    { currency: 'EUR' }, { flows_factor: -1 }, { end_balance_cents: 1.5 }, { end_balance_cents: 2 ** 53 },
    { end_balance_cents: 100001 }]) {
    prior = () => closing(checking, '2025-12-18', 100000, changes)
    await assert.rejects(source(0, job), /Incomplete household/)
  }
  prior = normal
  for (const meta of [{ page: 2 }, { per_page: 2 }, { total_count: 0 }, { total_count: 2.5 }, { total_pages: 1 }]) {
    final = () => closing(checking, '2026-01-26', 100000, {}, meta)
    await assert.rejects(source(0, job), /Incomplete household/)
  }
  final = () => closing(checking, '2026-01-26', 100001)
  await assert.rejects(source(0, job), /Incomplete household/)
  prior = () => closing(checking, null)
  await assert.rejects(source(0, job), /Incomplete household/)
})

test('Net worth history does not carry a valuation past an excluded entry or disclose the entry', async t => {
  const { directory, save } = setup(t)
  save({ key, accounts: [{ id: checking }], netWorthHistory: true })
  const hidden = row(-2500, { excluded: true, name: 'Hidden payment' })
  let last = '2026-01-24'
  const source = financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking, { account_type: 'other_asset' }))
    if (url.includes('/transactions?')) return page([hidden])
    const end = new URL(url).searchParams.get('end_date')
    return closing(checking, end === '2025-12-31' ? end : last, 100000)
  } })
  const result = await source(0, job)
  assert.deepEqual(result.worthHistory, { problem: 'history', missing: [0] })
  assert.equal(result.spending, 0)
  assert.deepEqual(result.transactions, [])
  assert.doesNotMatch(JSON.stringify(result), /Hidden payment|2500|2026-01-25/)
  last = hidden.date
  assert.equal((await source(0, job)).worthHistory.change, 0)
})

test('Upcoming entries require opt-in, keep the 30-day boundary and never enter the current ledger', async t => {
  const { directory, save } = setup(t)
  const config = { key, accounts: [{ id: checking }] }
  const past = row(-200, { name: 'Already spent' })
  const early = row(-500, { date: '2026-01-27', name: 'First day', notes: 'Private note', external_id: 'Private ID' })
  const late = row(100000, { date: '2026-02-25', name: 'Last day' })
  let upcoming = [late, row(-100, { date: early.date, name: 'Hidden', excluded: true }),
    row(-200, { date: early.date, name: 'Parent', split_parent: true, excluded: true }), early]
  let reads = 0, quota = false
  const source = financeSource({ directory, now, transport(url, options) {
    const target = new URL(url)
    assert.equal(options.method, 'GET')
    if (target.pathname === `/api/v1/accounts/${checking}`) return Response.json(account(checking))
    const params = target.searchParams
    if (target.pathname === '/api/v1/balances') {
      const result = history(params.get('start_date') === '2025-12-01' && params.get('end_date') === '2025-12-31' ? [] : [day(0, 200)])
      if (quota) result.headers.set('X-RateLimit-Remaining', '0')
      return result
    }
    assert.equal(target.pathname, '/api/v1/transactions')
    assert.deepEqual(params.getAll('account_ids[]'), [checking])
    if (params.get('end_date') === '2025-12-31') return page([])
    if (params.get('end_date') === '2026-01-26') return page([past])
    reads++
    assert.equal(params.get('start_date'), early.date)
    assert.equal(params.get('end_date'), late.date)
    assert.equal(params.get('page'), '1')
    return page(upcoming.slice(0, 100), 1, upcoming.length)
  } })
  const ordinary = await source(0, job)
  assert.equal(ordinary.upcoming, undefined)
  save({ ...config, upcoming: true })
  assert.equal((await source(1, job)).upcoming, undefined)
  assert.equal(reads, 0)
  const data = await source(0, job)
  assert.deepEqual(data, { ...ordinary, upcoming: { start: early.date, end: late.date, entries: [
    { date: early.date, account: 0, name: 'First day', amount: -500 },
    { date: late.date, account: 0, name: 'Last day', amount: 100000 },
  ] } })
  assert.equal(reads, 1)
  assert.equal(data.spending, 200)
  assert.equal(data.income, 0)
  assert(compareStatement(data, 0, { ...period, opening: '1002', lines: `${period.start},-2` }).agrees)
  assert.doesNotMatch(JSON.stringify(data), /Hidden|Parent|Private note|Private ID/)
  for (const change of [{ date: '2026-01-26' }, { date: '2026-02-26' }, { id: past.id },
    { currency: 'CAD' }, { amount_decimal: '5.0001' }, { account: { id: card } }, { split_parent: true }]) {
    upcoming = [{ ...early, ...change }]
    await assert.rejects(source(0, job), /Incomplete household/)
  }
  upcoming = []
  assert.deepEqual((await source(0, job)).upcoming.entries, [])
  upcoming = Array.from({ length: 101 }, () => row(-500, { date: late.date }))
  assert.deepEqual((await source(0, job)).upcoming, { start: early.date, end: late.date, problem: 'limit' })
  quota = true
  const before = reads
  assert.deepEqual((await source(0, job)).upcoming, { start: early.date, end: late.date, problem: 'quota' })
  assert.equal(reads, before)
})

test('Finance counts interest, nets explicit refunds, and flags other credits without guessing their purpose', async t => {
  const entries = [row(-5000), row(-475, { name: 'Interest' }), row(800, tagged),
    row(200, { tags: [{ name: 'refund' }] }), row(2500, { kind: 'funds_movement' })]
  const data = await single(t, entries, [day(3500, 5475, { flows_factor: -1, start_balance_cents: 98025 })],
    { account: debt })(0, job)
  assert.deepEqual([data.income, data.refunds, data.spending], [200, 800, 4675])
  assert.deepEqual(data.transactions.map(item => item.group), ['spending', 'spending', 'refund', 'income', 'transfer'])
  assert.deepEqual(data.transactions.map(item => Boolean(item.credit)), [false, false, false, true, false])
  assert.doesNotMatch(JSON.stringify(data), /IS:refund|Other private tag/)
  const statement = { ...period, opening: '980.25', lines: [-50, -4.75, 8, 2, 25].map(n => `${period.start},${n}`).join('\n') }
  const check = compareStatement(data, 0, statement)
  assert.equal(check.change, 1975)
  assert.equal(check.comparison.matched, 5)
  assert(check.agrees)
  for (const entry of [row(-800, tagged), row(0, tagged), row(800, { ...tagged, kind: 'cc_payment' })]) {
    await assert.rejects(single(t, [entry], [])(0, job))
  }
  const refund = await single(t, [row(800, tagged)], [day(800, 0)])(0, job)
  assert.equal(refund.spending, -800)
  assert.equal(refund.income, 0)
})

test('Balance changes combine bank accounts, offset internal transfers and show signed card and loan debt', () => {
  const bank = (type, opening, closing) => ({ type, liability: type !== 'depository', uncertain: [],
    history: [{ date: period.start, opening, closing }] })
  const accounts = [bank('depository', 50000, 30500), bank('depository', 0, 10000),
    bank('credit_card', 500, -1000), bank('loan', 100000, 92500), { type: 'property', balance: 200000 }]
  const entry = (account, amount, group) => ({ date: period.start, account, amount, group })
  const transactions = [entry(0, -10000, 'transfer'), entry(1, 10000, 'transfer'),
    entry(0, -1500, 'card'), entry(2, 1500, 'transfer'), entry(0, -7500, 'loan'), entry(3, 7500, 'transfer'),
    entry(0, -500, 'spending'), { ...entry(0, -200, 'spending'), outside: true }]
  const data = { ...period, accounts, transactions }
  const expected = [
    { name: 'Bank accounts', initial: 50000, change: -9500, last: 40500, movements: [
      { group: 'spending', change: -500 }, { group: 'card', change: -1500 },
      { group: 'loan', change: -7500 }, { group: 'transfer', change: 0 },
    ] },
    { name: 'Card debt', initial: 500, change: -1500, last: -1000 },
    { name: 'Loan debt', initial: 100000, change: -7500, last: 92500 },
  ]
  assert.deepEqual(balanceChanges(data), expected)
  for (const unavailable of [{ history: [] }, { uncertain: [period.start] },
    { history: [{ ...accounts[1].history[0], adjustment: true }] }, { history: [{ ...accounts[1].history[0], excluded: true }] }]) {
    const changed = accounts.with(1, { ...accounts[1], ...unavailable })
    const [bankGroup, ...others] = balanceChanges({ ...data, accounts: changed })
    assert(bankGroup.problem && bankGroup.change === undefined && bankGroup.last === undefined && !bankGroup.movements)
    assert.deepEqual(others, expected.slice(1))
  }
  const large = bank('depository', Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
  const [overflow] = balanceChanges({ ...period, accounts: [large, large], transactions: [] })
  assert.match(overflow.problem, /too large/)
})

test('Bank movements include only the bank side of a payment and explain every cent even with a net refund', async t => {
  const rows = [
    row(10000), row(-1200), row(2000, tagged), row(-2000, { kind: 'cc_payment' }),
    row(-4000, { kind: 'loan_payment' }), row(-1000, { kind: 'investment_contribution' }),
    row(200, { kind: 'funds_movement' }),
  ]
  const data = await single(t, rows, [day(12200, 8200, { date: '2026-01-25' })])(0, job)
  const changes = updated => balanceChanges({ ...data, start: period.start, ...updated })[0]
  const result = changes()
  assert.equal(result.change, 4000)
  assert.deepEqual(result.movements, [
    { group: 'income', change: 10000 }, { group: 'spending', change: 800 }, { group: 'card', change: -2000 },
    { group: 'loan', change: -4000 }, { group: 'contribution', change: -1000 }, { group: 'transfer', change: 200 },
  ])
  const unknown = changes({ transactions: data.transactions.map(row => row.group === 'income' ? { ...row, group: 'unknown' } : row) })
  assert.match(unknown.problem, /do not explain/)
  assert.equal(unknown.movements, undefined)
})

test('Daily totals include refunds and honor posting warnings even on a missing transaction date', () => {
  const data = {
    accounts: [{ uncertain: ['2026-01-19'] }, {}],
    transactions: [
      { date: '2026-01-20', amount: -8000, group: 'spending' },
      { date: '2026-01-23', amount: 1000, group: 'refund' },
      { date: '2026-01-24', amount: -50000, group: 'loan' },
      { date: '2026-01-25', amount: -200, group: 'spending', outside: true },
      { date: '2026-01-26', amount: 5000, group: 'income' },
    ],
  }
  const week = activityWindow(data, '2026-01-20', '2026-01-26')
  assert.deepEqual([week.rows.length, week.income, week.spending, week.refunds], [5, 5000, 7000, 1000])
  const refund = activityWindow(data, '2026-01-23', '2026-01-23')
  assert.deepEqual([refund.rows.length, refund.income, refund.spending], [1, 0, -1000])
  const missing = activityWindow(data, '2026-01-19', '2026-01-25')
  assert.deepEqual([missing.rows.length, missing.income, missing.spending], [4, null, null])
})

test('Spending comparison uses equal calendar spans, including leap years, partial months and New Year', () => {
  const data = {
    start: '2024-02-01', end: '2024-03-31', accounts: [{ uncertain: [] }],
    transactions: [
      { date: '2024-02-01', group: 'spending', category: 'Groceries', amount: -3000 },
      { date: '2024-02-29', group: 'spending', category: 'Transit', amount: -325 },
      { date: '2024-03-01', group: 'spending', category: 'Groceries', amount: -1900 },
      { date: '2024-03-01', group: 'refund', category: 'Groceries', amount: 2000 },
      { date: '2024-03-01', group: 'transfer', amount: -100000 },
      { date: '2024-03-29', group: 'spending', amount: -500 },
      { date: '2024-03-29', group: 'spending', amount: -750, outside: true },
      { date: '2024-03-30', group: 'spending', category: 'Groceries', amount: -8000 },
    ],
  }
  const result = compareSpending(data)
  assert.deepEqual([result.days, result.previous.end, result.current.end], [29, '2024-02-29', '2024-03-29'])
  assert.deepEqual([result.previous.spending, result.current.spending, result.change], [3325, 400, -2925])
  assert.deepEqual(result.categories, [
    { name: 'Groceries', earlier: 3000, later: -100, change: -3100 },
    { name: 'Uncategorized', earlier: undefined, later: 500, change: 500 },
    { name: 'Transit', earlier: 325, later: undefined, change: -325 },
  ])
  assert.equal(compareSpending({ ...data, spending: null }), null)
  assert.equal(compareSpending({ ...data, accounts: [{ uncertain: ['2024-02-05'] }] }), null)
  assert.equal(compareSpending({ ...data, start: '2024-03-01' }), null)
  const partial = compareSpending({ ...data, end: '2024-03-01' })
  assert.deepEqual([partial.days, partial.previous.end, partial.current.spending], [1, '2024-02-01', -100])
  const quiet = { accounts: [], transactions: [], start: '2025-02-01', end: '2025-03-31' }
  assert.equal(compareSpending(quiet).current.end, '2025-03-28')
  const january = compareSpending({ ...quiet, start: '2025-12-01', end: '2026-01-07' })
  assert.deepEqual([january.previous.end, january.current.end, january.change], ['2025-12-07', '2026-01-07', 0])
})

test('Monthly limits use each month separately, including its last day, net refunds and repeated purchases', () => {
  const data = {
    start: '2025-12-01', end: '2026-01-02', accounts: [{ uncertain: [] }], transactions: [
      { date: '2025-12-31', group: 'spending', category: 'Dining', amount: -1600 },
      { date: '2026-01-01', group: 'spending', category: 'Dining', amount: -500 },
      { date: '2026-01-02', group: 'refund', category: 'Dining', amount: 500 },
      ...[1, 2].map(() => ({ date: '2026-01-02', group: 'spending', category: 'Travel', amount: -325, repeat: true })),
      { date: '2026-01-02', group: 'spending', category: 'Travel', amount: -901, outside: true },
      { date: '2026-01-02', group: 'refund', amount: 800 },
      { date: '2026-01-02', group: 'income', amount: 20000 },
      { date: '2026-01-02', group: 'card', amount: -900 },
    ],
    upcoming: { entries: [{ date: '2026-01-03', amount: -900 }] },
  }
  assert.deepEqual(compareMonthlyLimit(data, '$10.00'), [
    { start: '2026-01-01', end: '2026-01-02', net: -150, difference: 1150, recorded: true },
    { start: '2025-12-01', end: '2025-12-31', net: 1600, difference: -600, recorded: true },
  ])
  const travel = compareMonthlyLimit(data, '6.50', 'Travel')
  assert.deepEqual(travel.map(row => [row.net, row.difference, row.recorded]), [[650, 0, true], [0, 650, false]])
  assert.deepEqual(compareMonthlyLimit(data, '0', 'Dining').map(row => [row.difference, row.recorded]), [[0, true], [-1600, true]])
  const month = { ...data, start: '2026-01-01', transactions: data.transactions.slice(1) }
  assert.deepEqual(compareMonthlyLimit(month, '0.01', 'Uncategorized').map(row => row.difference), [801])
  for (const amount of ['-0.01', '1.001', '', '1e3', '90071992547409.91']) {
    assert.throws(() => compareMonthlyLimit(data, amount), RangeError)
  }
  assert.throws(() => compareMonthlyLimit(data, '10', 'Rent'), /category/)
  assert.throws(() => compareMonthlyLimit({ ...data, spending: null }, '10'), /posting/)
  assert.throws(() => compareMonthlyLimit({ ...data, accounts: [{ uncertain: ['2025-12-20'] }] }, '10'), /posting/)
})

test('Finance checks inflows and outflows separately, including pending amounts which net to zero', async t => {
  const data = await single(t, [row(-3750), row(3750, tagged)], [day(0, 0)])(0, job)
  assert.deepEqual([data.income, data.spending, data.refunds], [0, 0, 0])
  assert(data.transactions.every(item => item.outside && !item.uncertain))
  const result = compareStatement(data, 0, period)
  assert(result.agrees)
  assert.equal(result.outside, 2)
  assert.equal(result.comparison, null)
  const mixed = await single(t, [row(500), row(-3750), row(-4210)], [day(500, 4210)])(0, job)
  assert.deepEqual([mixed.income, mixed.spending, mixed.refunds], [null, null, null])
  assert.deepEqual(mixed.transactions.map(item => !!item.uncertain), [false, true, true])
  assert.deepEqual(mixed.accounts[0].uncertain, [period.start])
  assert.equal(mixed.netWorth, 100000)
  assert.throws(() => compareStatement(mixed, 0, period), /pending/)
  const absent = await single(t, [], [day(500, 500)])(0, job)
  assert.equal(absent.spending, null)
  assert.throws(() => compareStatement(absent, 0, period), /daily totals/)
})

test('Finance keeps valuations in net worth but pauses on purchases without verifiable daily flows', async t => {
  for (const account_type of ['property', 'vehicle', 'other_asset', 'other_liability']) {
    const liability = account_type === 'other_liability'
    const options = { account: { account_type, classification: liability ? 'liability' : 'asset' } }
    const move = row(-300, { kind: 'funds_movement' })
    const data = await single(t, [move, row(-10), row(300, tagged)], [], options)(0, job)
    assert.equal(data.netWorth, liability ? -100000 : 100000)
    assert.equal(data.accounts[0].history, undefined)
    assert.deepEqual(data.accounts[0].uncertain, [period.start])
    assert.deepEqual(data.transactions.map(item => !!item.uncertain), [false, true, true])
    assert.deepEqual([data.spending, data.refunds, data.income], [null, null, null])
    const quiet = await single(t, [move, row(-10, { excluded: true })], [], options)(0, job)
    assert.equal(quiet.spending, 0)
    assert.equal(quiet.accounts[0].uncertain, undefined)
  }
})

test('Finance withholds a comparison across missing history, corrections or hidden entries', async t => {
  const empty = await single(t, [row(20)], [])(0, job)
  assert.equal(empty.income, null)
  assert(empty.transactions[0].uncertain)
  assert.throws(() => compareStatement(empty, 0, period), /no opening/)
  const earlier = day(0, 0, { date: '2026-01-24' })
  const gap = await single(t, [row(-200)], [earlier])(0, job)
  assert.throws(() => compareStatement(gap, 0, { ...period, start: period.end }), /pending/)
  const quiet = await single(t, [], [earlier])(0, job)
  assert.equal(compareStatement(quiet, 0, period).asOf, '2026-01-24')
  assert.throws(() => compareStatement(quiet, 0, { ...period, start: quiet.start }), /no opening/)
  const correction = await single(t, [], [day(0, 0, { start_balance_cents: 99900, cash_adjustments_cents: 100 })])(0, job)
  assert.throws(() => compareStatement(correction, 0, period), /adjustment/)
  const excluded = await single(t, [row(-500, { excluded: true, name: 'Hidden' })], [day(0, 500)])(0, job)
  assert.equal(excluded.spending, 0)
  assert.equal(excluded.transactions.length, 0)
  assert.doesNotMatch(JSON.stringify(excluded), /Hidden/)
  assert.throws(() => compareStatement(excluded, 0, period), /excluded/)
  assert(compareStatement(excluded, 0, { ...period, start: period.end }).agrees)
})

test('Finance rejects broken daily balance pages, account identity, ordering, signs and inconsistent arithmetic', async t => {
  const today = day(0, 0)
  for (const meta of [{ total_pages: 2 }, { total_count: 2 }, { page: 2 }, { per_page: 50 }]) {
    await assert.rejects(single(t, [], [today], { meta })(0, job))
  }
  for (const changes of [{ currency: 'CAD' }, { account: { id: card } }, { flows_factor: -1 },
    { date: '2026-01-27' }, { date: '2025-12-31' }, { date: '' }, { net_market_flows_cents: 1 },
    { start_balance_cents: 100001 }, { start_balance_cents: 99999, end_balance_cents: 99999 },
    { cash_inflows_cents: -100, non_cash_inflows_cents: 100 }, { cash_adjustments_cents: 0.1 },
    { cash_inflows_cents: Number.MAX_SAFE_INTEGER, non_cash_inflows_cents: 1 }]) {
    await assert.rejects(single(t, [], [{ ...today, ...changes }])(0, job))
  }
  for (const earlier of [today, day(0, 0, { date: '2026-01-23' }), day(0, 0, { date: period.end }),
    day(0, 0, { date: '2026-01-24', start_balance_cents: 99999, end_balance_cents: 99999 })]) {
    await assert.rejects(single(t, [], [today, earlier])(0, job))
  }
})

test('Finance combines two months across New Year, preserving split parts in spending and one statement line', async t => {
  const date = '2026-01-01', previous = '2025-12-31'
  const parent = row(-500, { date, split_parent: true, excluded: true })
  const children = [row(-300, { date, kind: 'loan_payment' }), row(-200, { date, name: 'Interest' })]
  const rows = [parent, ...children, row(500, { date: previous })]
  const balances = [day(0, 500, { date }), day(500, 0, { date: previous, start_balance_cents: 100000, end_balance_cents: 100500 })]
  const split = { transaction_id: parent.id, amount_cents: 500, currency: 'USD', children }
  const data = await single(t, rows, balances, { split })(0, job, 2)
  assert.deepEqual([data.start, data.end, data.today], ['2025-12-01', '2026-01-26', '2026-01-26'])
  assert.deepEqual([data.income, data.spending], [500, 200])
  const statement = { ...period, start: previous, end: date, lines: 'Date\tAmount\r\n2026-01-01\t-5.00\r\n2025-12-31\t+$5.0' }
  const result = compareStatement(data, 0, statement)
  assert(result.agrees)
  assert.equal(result.comparison.matched, 2)
  const incorrect = compareStatement(data, 0, { ...statement, lines: statement.lines.replace('-5.00', '-5.01') })
  assert(!incorrect.agrees)
  assert.deepEqual(incorrect.comparison, {
    matched: 1, statementOnly: [{ date, amount: -501 }], ledgerOnly: [{ date, amount: -500 }], closingGap: 1,
  })
  for (const change of [{ transaction_id: randomUUID() }, { amount_cents: 499 }, { currency: 'EUR' },
    { children: [children[0]] }, { children: [children[0], children[0]] },
    ...[{ date: previous }, { currency: 'EUR' }, { account: { id: card } }, { split_parent: true }, { excluded: true },
      { signed_amount_cents: -299, amount_decimal: '2.99' }].map(values => ({ children: [{ ...children[0], ...values }, children[1]] }))]) {
    await assert.rejects(single(t, rows, balances, { split: { ...split, ...change } })(0, job, 2))
  }
})

test('Finance keeps real identical fares and matches dates, signs and occurrences even when amounts balance', async t => {
  const rows = [row(-325, { name: 'Transit fare' }), row(-325, { name: 'TRANSIT  FARE' })]
  const data = await single(t, rows, [day(0, 650)])(0, job)
  assert.equal(data.spending, 650)
  assert(data.transactions.every(item => item.repeat))
  const fare = `${period.start},-3.25`
  const statement = { ...period, opening: '$1,006.50', lines: `${fare}\n${fare}` }
  assert(compareStatement(data, 0, statement).agrees)
  const different = lines => compareStatement(data, 0, { ...statement, lines })
  assert.equal(different(fare).comparison.ledgerOnly.length, 1)
  assert.equal(different(`${fare}\n${fare}\n${fare}`).comparison.statementOnly.length, 1)
  const date = different(`${fare}\n${period.end},-3.25`)
  assert(!date.agrees)
  assert.deepEqual([date.openingGap, date.closingGap, date.comparison.closingGap], [0, 0, 0])
  assert.equal(date.comparison.matched, 1)
  assert.equal(different(`${fare}\n${period.start},3.25`).comparison.closingGap, -650)
  const oneCent = compareStatement(data, 0, { ...statement, opening: '1006.49', closing: '1,000.01' })
  assert.deepEqual([oneCent.agrees, oneCent.openingGap, oneCent.closingGap], [false, -1, 1])
  assert.throws(() => compareStatement({ ...data, transactions: rows.slice(1) }, 0, statement), /do not explain/)
})

test('Finance checks signed card credit balances and exact cents without floating point display loss', async t => {
  const data = await single(t, [row(325, { kind: 'funds_movement' })],
    [day(325, 0, { start_balance_cents: 125, end_balance_cents: -200, flows_factor: -1 })],
    { account: { ...debt, balance_cents: -200 } })(0, job)
  const statement = { ...period, opening: '1.25', closing: '-$2', lines: `${period.start},+3.25` }
  const check = compareStatement(data, 0, statement)
  assert(check.agrees)
  assert.deepEqual([check.initial, check.change, check.last, data.netWorth], [125, -325, -200, 200])
  assert.equal(dollars(0), '$0.00')
  assert.equal(dollars(-8), '-$0.08')
  assert.equal(dollars(Number.MAX_SAFE_INTEGER), '$90,071,992,547,409.91')
  assert.equal(dollars(-Number.MAX_SAFE_INTEGER + 4), '-$90,071,992,547,409.87')
  assert.throws(() => compareStatement(data, 0, { ...statement, closing: '90071992547409.91' }), /too large/)
})

test('Statement input rejects invalid, out-of-period, ambiguous, excessive and unsafe values', async t => {
  const data = await single(t, [], [day(0, 0)])(0, job)
  const invalid = change => assert.throws(() => compareStatement(data, 0, { ...period, ...change }), RangeError)
  for (const opening of ['1,00', '$ 20', '-50.009', '01e3', '1+1', '5.', '.', '90071992547409.92',
    '1'.repeat(50), '2 000.00', '', null, 1000]) invalid({ opening })
  for (const lines of ['date,amount', '2026-01-25', '2026-01-25,1,000.00', '2026-01-25,2.456',
    '2026-01-24,3', '2026-01-27,-1', '1/25/2026,-1', '2026-01-25,-1,Other', '2026-01-25,=A2',
    '2026-01-25,2\n\n2026-01-25,4', '2026-01-25,90071992547409.91', '2026-01-25,1\n'.repeat(4001), ' '.repeat(160001)]) {
    invalid({ lines })
  }
  for (const change of [{ start: '' }, { end: '2026-01-27' }, { start: '2025-12-31' }, { end: '2026-01-24' },
    { start: '2026-02-29' }, { end: '2026-01-26T00:00:00Z' }]) invalid(change)
  assert.throws(() => compareStatement(data, 1, period), /no opening/)
})

test('Finance bounds split reads and requires all details for statement lines, including under a low API quota', async t => {
  const { directory } = setup(t)
  const parents = Array.from({ length: 21 }, () => row(-200, { split_parent: true, excluded: true }))
  const parts = new Map(parents.map((entry, i) => [entry.id, [row(-100, { name: `Split ${i}` }), row(-100, { name: `Split ${i}` })]]))
  const rows = [...parents, ...[...parts.values()].flat()]
  let quota, reads
  function transport(url) {
    const response = url.includes('/accounts/') ? Response.json(account(checking))
      : url.includes('/balances?') ? history([day(0, 4200)]) : url.endsWith('/split') ? split(url) : page(rows)
    if (quota != null) response.headers.set('X-RateLimit-Remaining', String(--quota))
    return response
  }
  function split(url) {
    reads++
    const id = url.split('/').at(-2)
    return Response.json({ transaction_id: id, currency: 'USD', amount_cents: 200, children: parts.get(id) })
  }
  const read = financeSource({ directory, now, transport })
  for (const [available, count] of [[null, 20], [4, 1], [3, 0]]) {
    quota = available
    reads = 0
    const data = await read(0, job)
    assert.equal(reads, count)
    assert.equal(data.spending, 4200)
    assert.equal(data.transactions.filter(row => row.split && !row.repeat).length, count * 2)
    const balances = { ...period, opening: '1042' }
    assert(compareStatement(data, 0, balances).agrees)
    assert.throws(() => compareStatement(data, 0, { ...balances, lines: `${period.start},-2` }), /Split details/)
  }
  quota = 2
  await assert.rejects(read(0, job), FinanceRateLimit)
  assert.equal(quota, 1)
  const limited = financeSource({ directory, now, transport: () => new Response('Private reason', { status: 429 }) })
  await assert.rejects(limited(0, job), FinanceRateLimit)
})

test('A surprise HTTP 429 on an optional read preserves verified amounts and stops further requests', async t => {
  const { directory, save } = setup(t)
  const car = randomUUID(), date = '2026-01-01'
  save({ key, accounts: [{ id: checking }, { id: car }], upcoming: true, netWorthHistory: true })
  const parent = row(-300, { date, split_parent: true, excluded: true })
  const children = [row(-100, { date }), row(-200, { date })]
  let stop, extra
  const source = financeSource({ directory, now, transport(url) {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith(checking)) return Response.json(account(checking))
    if (pathname.endsWith(car)) return Response.json(account(car, { account_type: 'vehicle' }))
    if (searchParams.get('start_date') === date) {
      if (pathname.endsWith('transactions')) return page([parent, ...children])
      return history([day(0, 300, { date })])
    }
    extra++
    if (extra === stop) return new Response('Private details', { status: 429 })
    if (pathname.endsWith('/split')) return Response.json({ transaction_id: parent.id, currency: 'USD', amount_cents: 300, children })
    if (pathname.endsWith('transactions')) return page([])
    return closing(car, searchParams.get('end_date'), 100000)
  } })
  for (stop of [1, 2, 3, 4]) {
    extra = 0
    const data = await source(0, job)
    assert.equal(extra, stop)
    assert.deepEqual([data.spending, data.netWorth], [300, 200000])
    assert.deepEqual(data.worthHistory, { problem: 'quota' })
    if (stop <= 2) assert.equal(data.upcoming.problem, 'quota')
    else assert.deepEqual(data.upcoming.entries, [])
    const input = { start: date, end: data.end, opening: '1003', closing: '1000' }
    assert(compareStatement(data, 0, input).agrees)
    const checkLines = () => compareStatement(data, 0, { ...input, lines: `${date},-3` })
    if (stop === 1) assert.throws(checkLines, /Split details/)
    else assert(checkLines().agrees)
    assert.doesNotMatch(JSON.stringify(data), /Private details/)
  }
})

test('Finance enforces the per-month row limit in a combined read and discards a result if selection changed', async t => {
  const { directory, save } = setup(t)
  const rows = Array.from({ length: 2001 }, () => row(-1))
  const full = financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking))
    const number = Number(new URL(url).searchParams.get('page'))
    return page(rows.slice((number - 1) * 100, number * 100), number, rows.length)
  } })
  await assert.rejects(full(0, job, 2), /Incomplete household/)
  const changed = financeSource({ directory, now, transport(url) {
    if (url.includes('/accounts/')) return Response.json(account(checking))
    if (url.includes('/transactions?')) return page([])
    save({ key, accounts: [{ id: card }] })
    return history([])
  } })
  await assert.rejects(changed(0, job), /Incomplete household/)
})

const assumptions = {
  savings: '$1,500', saved: '50', spending: '100', income: '50', benefitsAfter: '1',
  first: '0', second: '1', horizon: '3', annualReturn: '2.5%', inflation: '2.50',
}

test('Retirement compares the same horizon, includes a bridge to benefits and never counts unrelated balances', () => {
  const [now, later] = compareRetirement({ ...assumptions, netWorth: 30000000, accounts: [{ balance: 30000000 }] })
  assert.equal(now.rows.length, 3)
  assert.equal(later.rows.length, 3)
  assert.deepEqual(now.retirement, { year: 0, opening: 150000, saved: 0, spending: 120000, income: 0,
    needed: 120000, withdrawn: 120000, gap: 0, growth: 0, balance: 30000 })
  assert.deepEqual([now.firstGap.year, now.firstGap.gap, now.unmet, now.balance], [1, 30000, 90000, 0])
  assert.equal(now.normal, undefined)
  assert.deepEqual([later.rows[0].saved, later.rows[0].spending, later.rows[0].income], [60000, 0, 0])
  assert.deepEqual([later.retirement.opening, later.retirement.needed, later.balance], [210000, 60000, 90000])
  assert.equal(later.firstGap, undefined)
  const surplus = compareRetirement({ ...assumptions, income: '200', benefitsAfter: '0' })[1]
  assert.equal(surplus.rows[0].income, 0)
  assert.equal(surplus.retirement.withdrawn, 0)
  assert.equal(surplus.balance, 210000)
})

test('Retirement deducts spending before returns, saves at year-end, and applies a shock once per retirement date', () => {
  const [now, later] = compareRetirement({ ...assumptions, annualReturn: '10', inflation: '0', firstReturn: '-20' })
  assert.equal(now.retirement.balance, 24000)
  assert.equal(now.normal.unmet, 87000)
  assert.equal(later.retirement.opening, 225000)
  assert.equal(later.retirement.balance, 132000)
  assert.equal(later.balance, 79200)
  assert.equal(later.normal.balance, 133650)
  const [lost] = compareRetirement({ ...assumptions, firstReturn: '-100' })
  assert.equal(lost.retirement.balance, 0)
  assert.equal(lost.unmet, 120000)
  const [rounded] = compareRetirement({ ...assumptions, inflation: '0', annualReturn: '50', savings: '1.01', spending: '0.01' })
  assert.equal(rounded.retirement.balance, 134)
  const [real] = compareRetirement({ ...assumptions, savings: '2300', inflation: '10', annualReturn: '5', income: '0' })
  assert.equal(real.retirement.balance, 105000)
  assert.equal(real.retirement.growth, -5000)
})

test('Retirement funding targets cover the annual withdrawals and fail at one cent less', () => {
  const sample = { savings: '10000', saved: '1200', spending: '3200', income: '2000', benefitsAfter: '18',
    first: '14', second: '18', horizon: '40', annualReturn: '5', inflation: '2.5', firstReturn: '-20' }
  const results = compareRetirement(sample)
  assert.deepEqual(results.map(result => result.targets), [
    { opening: 47913278, monthly: 235605 }, { opening: 32213367, monthly: 114795 },
  ])
  for (const [index, { wait, targets }] of results.entries()) {
    const atRetirement = { ...sample, first: '0', second: '1', horizon: String(40 - wait), benefitsAfter: String(18 - wait) }
    for (const adjustment of [0, -1]) {
      const savings = dollars(targets.opening + adjustment)
      const saved = dollars(targets.monthly + adjustment)
      const opening = compareRetirement({ ...atRetirement, savings })[0]
      const monthly = compareRetirement({ ...sample, saved })[index]
      assert.equal(opening.unmet > 0, adjustment < 0)
      assert.equal(monthly.unmet > 0, adjustment < 0)
    }
  }
})

test('Retirement distinguishes zero contributions, immediate retirement and losses that erase future savings', () => {
  const [now, later] = compareRetirement(assumptions)
  assert.deepEqual(now.targets, { opening: 240000 })
  assert.deepEqual(later.targets, { opening: 120000, monthly: 0 })
  const fullyCovered = compareRetirement({ ...assumptions, benefitsAfter: '0', income: '100', firstReturn: '-100' })
  assert.deepEqual(fullyCovered[1].targets, { opening: 0, monthly: 0 })
  const wipeout = compareRetirement({ ...assumptions, firstReturn: '-100', second: '2' })
  assert.equal(wipeout[0].targets.unavailable, 'No finite amount')
  assert.deepEqual(wipeout[1].targets, { opening: 60000, monthly: 0 })
  const noGrowth = compareRetirement({ ...assumptions, savings: '0', annualReturn: '-100', second: '2' })
  assert.deepEqual(noGrowth[1].targets, { opening: 60000, monthly: 5000 })
  const extreme = compareRetirement({ ...assumptions, horizon: '100', annualReturn: '-99.99' })
  assert.equal(extreme[0].targets.unavailable, 'Beyond calculation range')
})

test('Retirement refuses invalid years, unsafe cents, missing assumptions and impossible growth rates', () => {
  for (const invalid of [{ first: '1' }, { first: '-1' }, { second: '1.5' }, { second: '3' }, { horizon: '101' },
    { benefitsAfter: '3' }, { savings: '-1' }, { saved: '1.034' }, { income: '' }, { spending: '0' },
    { annualReturn: '-100.01%' }, { inflation: '-1' }, { firstReturn: 'NaN' }, { annualReturn: '1e2' },
    { firstReturn: '101' }, { saved: '90071992547409.90' },
    { savings: '90071992547409.91', annualReturn: '10' }, { spending: '7505999378950', savings: '0' }]) {
    assert.throws(() => compareRetirement({ ...assumptions, ...invalid }), RangeError, JSON.stringify(invalid))
  }
})
