import { X509Certificate } from 'node:crypto'
import { request as httpsRequest } from 'node:https'
import { Readable } from 'node:stream'
import { privateJSON, validDay } from './preferences.mjs'
import { responseJSON } from './response-json.mjs'
import { accountPeriod, activityTotals } from './public/finance-review.js'

// Only the Mac can select accounts or supply a key. A Sure family may include
// other people's accounts, and its v1 response doesn't identify their owners.
const address = 'http://127.0.0.1:3077/api/v1/'
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const assetTypes = new Set(['depository', 'investment', 'crypto', 'property', 'vehicle', 'other_asset'])
const debtTypes = new Set(['credit_card', 'loan', 'other_liability'])
const statementTypes = new Set(['depository', 'credit_card', 'loan'])
const kinds = new Map([
  ['funds_movement', 'transfer'], ['cc_payment', 'card'], ['loan_payment', 'loan'],
  ['investment_contribution', 'contribution'],
])

export class FinanceRateLimit extends Error {}

// A shared key can run out of quota between requests, even when the last
// response said there was room. Only optional reads may use a fallback.
async function optional(request, fallback) {
  try {
    return await request()
  } catch (error) {
    if (!(error instanceof FinanceRateLimit)) throw error
    return fallback
  }
}

function check(condition) {
  if (!condition) throw new Error('Incomplete household data')
}

function cents(value) {
  check(Number.isSafeInteger(value))
  return value
}

function label(value) {
  check(typeof value === 'string' && value.trim() && value.length <= 512)
  return value.trim()
}

function date(year, month, day) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

// The installed reader has its own TLS listener. Never fall back to HTTP if
// Docker is down or another process takes the port. Trust only this leaf, for
// this request; nothing is added to the Mac's system or browser trust store.
export function pinnedReader(certificate, port = 3078) {
  const leaf = new X509Certificate(certificate)
  check(leaf.checkIP('127.0.0.1') && !leaf.ca && leaf.toString().trim() === certificate.trim())
  return (path, { headers, signal }) => new Promise((resolve, reject) => {
    const request = httpsRequest({
      host: '127.0.0.1', port, path, method: 'GET', agent: false, headers, signal,
      ca: certificate, rejectUnauthorized: true, minVersion: 'TLSv1.3',
      checkServerIdentity: (_, peer) => peer.raw.equals(leaf.raw) ? undefined : new Error('Unknown Finance service'),
    }, response => {
      const { statusCode: status, headers } = response
      const empty = [204, 205, 304].includes(status)
      if (empty) response.resume()
      resolve(new Response(empty ? null : Readable.toWeb(response), { status, headers }))
    })
    request.on('error', reject)
    request.end()
  })
}

export const editorHost = host => typeof host === 'string' &&
  /^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(host)

export function validFinanceSettings(config) {
  const accounts = config?.accounts
  if (!Array.isArray(accounts) || accounts.length > 32
      || ['upcoming', 'netWorthHistory'].some(key => config[key] !== undefined && typeof config[key] !== 'boolean')
      || accounts.some(a => typeof a?.id !== 'string' || !uuid.test(a.id)
        || (a.through != null && (!a.through || !validDay(a.through)))
        || [a.owner, a.source].some(value => value != null &&
          (typeof value !== 'string' || !value.trim() || value.length > 64 || /[\x00-\x1f]/.test(value))))
      || new Set(accounts.map(a => a.id)).size !== accounts.length) return false
  const key = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  if (config.managed === undefined) return accounts.length > 0 && key(config.key)
  const managed = config.managed
  if (config.key !== undefined || typeof managed?.id !== 'string' || !/^[a-f0-9]{32}$/.test(managed.id)
      || !['local', 'both'].includes(managed.access) || typeof managed.certificate !== 'string'
      || (managed.editor !== undefined && (managed.access !== 'both' || !editorHost(managed.editor)))
      || (accounts.length ? !key(managed.apiKey) : managed.apiKey !== undefined)) return false
  try { pinnedReader(managed.certificate) } catch { return false }
  return true
}

function settings(directory, remote, transport) {
  const config = privateJSON(directory, 'sure.json', null, 24_576)
  if (!validFinanceSettings(config) || (remote && config.managed?.access === 'local')) return null
  // Only the disposable in-container trial and test doubles supply a custom
  // transport. A legacy unpinned file can never enable the live dashboard.
  if (!config.managed && !transport) return null
  return config
}

// Evaluate at sign-in and again on every read. The Mac can connect or remove
// Finance without restarting the dashboard or changing its other sources.
export function dashboardFinance(directory, tailnet) {
  const read = (month, job, span, remote) => financeSource({ directory, remote, tailnet })?.(month, job, span)
  read.available = remote => !!settings(directory, remote)
  return read
}

// Keep each account's signed balance: an overpaid card is a credit. Sure
// reports debt as positive. Transaction signs, by contrast, are cash flows.
function account(row, selection, today) {
  check(row.id === selection.id && row.status === 'active' && row.exclude_from_reports === false
    && row.currency === 'USD' && ['asset', 'liability'].includes(row.classification)
    && (row.classification === 'asset' ? assetTypes : debtTypes).has(row.account_type)
    && (selection.through == null || selection.through <= today))
  return {
    name: label(row.name), type: row.account_type, liability: row.classification === 'liability',
    balance: cents(row.balance_cents), through: selection.through ?? null,
    owner: selection.owner?.trim(), source: selection.source?.trim(),
  }
}

function transactionCents(row) {
  const amount = cents(row.signed_amount_cents)
  // v1 rounds signed cents. A four-place value must actually represent
  // whole US cents before summing the children of a split.
  const parts = typeof row.amount_decimal === 'string' && /^(-?)(\d{1,15})(?:\.(\d{1,2})0{0,2})?$/.exec(row.amount_decimal)
  check(parts && Number(parts[2] + (parts[3] ?? '').padEnd(2, '0')) * (parts[1] ? 1 : -1) === amount)
  return amount
}

function activity(row, account, index) {
  const amount = transactionCents(row)
  let group = kinds.get(row.kind)
  const movement = Boolean(group)
  if (!group) {
    check(row.kind === 'standard' || row.kind === 'one_time')
    group = ['investment', 'crypto'].includes(account.type) ? 'investment' : amount < 0 ? 'spending' : 'income'
  }
  check(Array.isArray(row.tags) && row.tags.every(tag => typeof tag?.name === 'string'))
  if (row.tags.some(tag => tag.name === 'IS:refund')) {
    check(group === 'income' && amount > 0)
    group = 'refund'
  }
  const item = { account: index, date: row.date, amount, group }
  if (row.excluded) return { ...item, excluded: true }
  item.name = label(row.name)
  item.category = row.category == null ? '' : label(row.category.name)
  // A suggestion has a transfer object before the two legs change kinds.
  // Never expose its counterparty, which may be outside the selection.
  if (!movement && row.transfer != null) item.suggested = true
  if (group === 'income' && account.liability) item.credit = true
  return item
}

function markRepeats(rows) {
  const groups = Map.groupBy(rows, row =>
    JSON.stringify([row.account, row.date, row.amount, row.name.toLowerCase().replace(/\s+/g, ' ')]))
  for (const group of groups.values()) {
    if (group.length < 2 || group.every(row => row.split && row.split === group[0].split)) continue
    for (const row of group) row.repeat = true
  }
}

function flow(cash, other) {
  check(cents(cash) >= 0 && cents(other) >= 0)
  return cents(cash + other)
}

// Sure includes pending entries in /transactions but omits their status.
// /balances excludes them. Check each direction separately: a purchase and
// a deposit of the same size must never cancel away a posting discrepancy.
function history(response, selection, account, rows, start, end, current) {
  const { balances, pagination: meta } = response
  check(Array.isArray(balances) && balances.length <= 62 && meta.page === 1 && meta.per_page === 100
    && meta.total_pages === 1 && meta.total_count === balances.length)
  const byDate = Map.groupBy(rows, row => row.date)
  const days = []
  const sign = account.liability ? -1 : 1
  for (const row of balances.reverse()) {
    const date = row.date, previous = days.at(-1)
    check(row.account?.id === selection.id && row.currency === 'USD' && row.flows_factor === sign
      && validDay(date) && date >= start && date <= end
      && (!previous || Date.parse(date) - Date.parse(previous.date) === 86_400_000))
    const opening = cents(row.start_balance_cents), closing = cents(row.end_balance_cents)
    const incoming = flow(row.cash_inflows_cents, row.non_cash_inflows_cents)
    const outgoing = flow(row.cash_outflows_cents, row.non_cash_outflows_cents)
    const adjustment = cents(cents(row.cash_adjustments_cents) + cents(row.non_cash_adjustments_cents))
    check(row.net_market_flows_cents === 0
      && closing === cents(cents(opening + sign * (incoming - outgoing)) + adjustment)
      && (!previous || previous.closing === opening))
    const day = { date, opening, closing }
    if (row.cash_adjustments_cents || row.non_cash_adjustments_cents) day.adjustment = true
    const items = byDate.get(date) ?? []
    if (items.some(item => item.excluded)) day.excluded = true
    for (const direction of [1, -1]) {
      const entries = items.filter(item => item.amount * direction > 0)
      const listed = entries.reduce((sum, item) => cents(sum + Math.abs(item.amount)), 0)
      const recorded = direction === 1 ? incoming : outgoing
      if (listed === recorded) continue
      // Zero in this direction lets us set the entire group aside. A mixed
      // day gives no evidence of *which* purchase was left out.
      if (!recorded) {
        for (const item of entries) item.outside = true
      } else {
        day.uncertain = true
        for (const item of entries) item.uncertain = true
      }
    }
    byDate.delete(date)
    days.push(day)
  }
  if (current && days.length) check(days.at(-1).closing === account.balance)
  for (const entries of byDate.values()) {
    for (const item of entries) item.uncertain = true
  }
  account.history = days
  account.uncertain = [...byDate.keys(), ...days.filter(d => d.uncertain).map(d => d.date)].sort()
}

// Sure orders balances newest first and stops after the last recorded change.
// Read just one closing balance through a boundary, even for an old valuation.
async function closingThrough(read, id, account, end) {
  const params = new URLSearchParams({ account_id: id, end_date: end, per_page: 1 })
  const { balances, pagination: meta } = await read(`balances?${params}`)
  check(Array.isArray(balances) && Number.isSafeInteger(meta.total_count) && meta.total_count >= 0
    && meta.page === 1 && meta.per_page === 1 && meta.total_pages === Math.max(1, meta.total_count)
    && balances.length === Math.min(1, meta.total_count))
  if (!balances.length) return null
  const [row] = balances
  check(row.account?.id === id && row.currency === 'USD' && row.flows_factor === (account.liability ? -1 : 1)
    && row.date && validDay(row.date) && row.date <= end)
  return { date: row.date, closing: cents(row.end_balance_cents) }
}

async function netWorthHistory(read, selections, data, byAccount, remaining) {
  const { accounts, start, end, today } = data
  const before = new Date(Date.parse(start) - 86_400_000).toISOString().slice(0, 10)
  const reads = accounts.reduce((n, a) => n + (a.history ? Number(!a.history.length && !a.uncertain.length) : 2), 0)
  if (remaining < reads) return { problem: 'quota' }
  const values = [], missing = []
  let opening = 0, closing = 0
  for (const [index, account] of accounts.entries()) {
    const id = selections[index].id
    const sign = account.liability ? -1 : 1
    let initial, last, asOf
    if (account.history) {
      // A quiet month may have no daily rows at all. Never carry a prior
      // amount over an entry that Sure hasn't reflected in its balances.
      if (!account.history.length && !account.uncertain.length) {
        account.prior = await closingThrough(read, id, account, before)
      }
      try {
        const period = accountPeriod(data, index, start, end)
        initial = period.initial
        last = period.last
        asOf = period.asOf
      } catch (error) {
        if (!(error instanceof RangeError)) throw error
        missing.push(index)
        continue
      }
    } else {
      // Only balance snapshots for estimates and other non-statement assets.
      // No history of holdings, trades or prices is required.
      const first = await closingThrough(read, id, account, before)
      const final = await closingThrough(read, id, account, end)
      if (final && end === today) check(final.closing === account.balance)
      // An excluded entry can also affect a balance. Check its date on the
      // server without sending the hidden entry to the browser.
      if (!first || !final || account.uncertain?.length ||
          byAccount.get(index)?.some(row => row.date > final.date)) {
        missing.push(index)
        continue
      }
      check(final.date >= start || (first.date === final.date && first.closing === final.closing))
      initial = first.closing
      last = final.closing
      asOf = final.date
    }
    if (account.history && end === today) check(last === account.balance)
    opening = cents(opening + sign * initial)
    closing = cents(closing + sign * last)
    values.push({ initial, last, asOf, effect: cents(account.liability ? initial - last : last - initial) })
  }
  if (missing.length) return { problem: 'history', missing }
  if (end === today) check(closing === data.netWorth)
  return { opening, closing, change: cents(closing - opening), values }
}

// Recombine a split for comparison with one bank statement line, while
// retaining only the children for categories, expenses and account flows.
async function linkSplits(read, parents, items) {
  for (const [index, row] of parents.entries()) {
    const details = await optional(() => read(`transactions/${row.id}/split`))
    if (details === undefined) return index
    const { transaction_id, currency, amount_cents, children } = details
    check(transaction_id === row.id && currency === 'USD' && amount_cents === Math.abs(row.amount)
      && Array.isArray(children) && children.length >= 2 && children.length <= items.size)
    let sum = 0, outside = 0
    for (const child of children) {
      const item = items.get(child.id)
      check(item && !item.split && child.account?.id === row.account && child.date === row.date
        && item.account === row.index && item.date === row.date && child.currency === 'USD'
        && child.split_parent === false && child.excluded === Boolean(item.excluded)
        && transactionCents(child) === item.amount)
      item.split = index + 1
      sum = cents(sum + item.amount)
      if (item.outside) outside++
    }
    check(sum === row.amount && (!outside || outside === children.length))
  }
  return parents.length
}

export function financeSource({ directory, transport, now = Date.now, remote = false, readerPort = 3078, tailnet }) {
  if (!settings(directory, remote, transport)) return
  return async (month, job, span = 1) => {
    const config = settings(directory, remote, transport)
    check(config && Number.isInteger(month) && month >= 0 && [1, 2].includes(span) && month + span <= 12)
    const checked = now()
    const local = new Date(checked)
    const year = local.getFullYear(), current = local.getMonth()
    const today = date(year, current, local.getDate())
    const start = date(year, current - month - span + 1, 1)
    const end = month ? date(year, current - month + 1, 0) : today
    const signal = AbortSignal.any([job, AbortSignal.timeout(15_000)])
    const gateway = config.managed && pinnedReader(config.managed.certificate, readerPort)
    const finish = data => {
      signal.throwIfAborted()
      check(JSON.stringify(settings(directory, remote, transport)) === JSON.stringify(config))
      if (gateway && !remote) data.localEditor = true
      if (gateway && remote && tailnet && config.managed.editor === tailnet) data.remoteEditor = true
      return data
    }
    if (!config.accounts.length) {
      const health = await gateway('/up', { signal })
      await health.body?.cancel()
      check(health.status === 200)
      return finish({ setup: true, today })
    }
    let remaining = Infinity
    async function read(path) {
      signal.throwIfAborted()
      if (!remaining) throw new FinanceRateLimit()
      const options = {
        method: 'GET', credentials: 'omit', redirect: 'error', signal,
        headers: { Accept: 'application/json', 'X-Api-Key': config.managed?.apiKey ?? config.key },
      }
      const response = gateway ? await gateway('/api/v1/' + path, options) : await transport(address + path, options)
      if (response.status === 429) {
        remaining = 0
        await response.body?.cancel()
        throw new FinanceRateLimit()
      }
      const available = response.headers.get('X-RateLimit-Remaining')
      remaining = /^\d{1,9}$/.test(available) ? Number(available) : remaining - 1
      return responseJSON(response, 2 * 1024 * 1024)
    }

    const accounts = [], indexes = new Map(), seen = new Set()
    let assets = 0, liabilities = 0
    for (const selection of config.accounts) {
      const item = account(await read(`accounts/${selection.id}`), selection, today)
      if (item.liability) liabilities = cents(liabilities + item.balance)
      else assets = cents(assets + item.balance)
      indexes.set(selection.id, accounts.length)
      accounts.push(item)
      // Leave room for the other selected accounts and at least one page
      // of transactions. There is no useful partial household snapshot.
      if (remaining < config.accounts.length - accounts.length + 1) throw new FinanceRateLimit()
    }

    async function transactionPage(from, through, page, expected) {
      const params = new URLSearchParams({ start_date: from, end_date: through, per_page: 100 })
      for (const id of indexes.keys()) params.append('account_ids[]', id)
      const { transactions: rows, pagination: meta } = await read(`transactions?${params}&page=${page}`)
      const count = meta.total_count
      check(Number.isSafeInteger(count) && count >= 0 && (expected === undefined || count === expected)
        && meta.page === page && meta.per_page === 100 && meta.total_pages === Math.max(1, Math.ceil(count / 100))
        && Array.isArray(rows) && rows.length === Math.min(100, count - (page - 1) * 100))
      for (const row of rows) {
        check(indexes.has(row.account?.id) && typeof row.id === 'string' && uuid.test(row.id) && !seen.has(row.id)
          && validDay(row.date) && row.date >= from && row.date <= through && row.currency === 'USD'
          && typeof row.excluded === 'boolean' && typeof row.split_parent === 'boolean' && (!row.split_parent || row.excluded))
        seen.add(row.id)
      }
      return { rows, count, pages: meta.total_pages }
    }

    const histories = accounts.filter(item => statementTypes.has(item.type)).length
    if (remaining < histories + 1) throw new FinanceRateLimit()
    const items = new Map(), parents = [], monthCounts = new Map()
    let count, volume = 0
    for (let page = 1; ; page++) {
      const batch = await transactionPage(start, end, page, count)
      count = batch.count
      check(count <= span * 2000)
      if (remaining < histories + batch.pages - page) throw new FinanceRateLimit()
      for (const row of batch.rows) {
        const index = indexes.get(row.account.id)
        const period = row.date.slice(0, 7)
        monthCounts.set(period, (monthCounts.get(period) ?? 0) + 1)
        check(monthCounts.get(period) <= 2000)
        if (row.split_parent) {
          const amount = transactionCents(row)
          if (statementTypes.has(accounts[index].type)) {
            parents.push({ id: row.id, index, date: row.date, account: row.account.id, amount })
          }
          continue
        }
        const item = activity(row, accounts[index], index)
        volume = cents(volume + Math.abs(item.amount))
        items.set(row.id, item)
      }
      if (page === batch.pages) break
    }
    const byAccount = Map.groupBy(items.values(), item => item.account)
    for (const [index, item] of accounts.entries()) {
      const rows = byAccount.get(index) ?? []
      if (!statementTypes.has(item.type)) {
        // Sure's valuation-only accounts have no daily transaction flows.
        // An expense entered on a car, for example, may also be on a card.
        const unverified = rows.filter(row => !row.excluded && ['income', 'spending', 'refund'].includes(row.group))
        if (unverified.length) {
          for (const row of unverified) row.uncertain = true
          item.uncertain = [...new Set(unverified.map(row => row.date))].sort()
        }
        continue
      }
      const selection = config.accounts[index]
      const query = new URLSearchParams({ account_id: selection.id, start_date: start, end_date: end, per_page: 100 })
      history(await read(`balances?${query}`), selection, item, rows, start, end, !month)
    }
    // Bound the extra detail requests. On heavy months the activity view
    // still works; statement lines on unlinked split dates need a manual check.
    const linked = await linkSplits(read, parents.slice(0, Math.min(20, remaining)), items)
    for (const row of parents.slice(linked)) (accounts[row.index].unlinked ??= []).push(row.date)

    // Only explicit future-dated entries. Sure's recurring next_expected_date
    // can stay stale even after a bill is paid. Use one separate, optional
    // page and never let it enter balances, spending or statement matching.
    let upcoming
    if (config.upcoming && !month) {
      upcoming = { start: date(year, current, local.getDate() + 1), end: date(year, current, local.getDate() + 30) }
      const batch = await optional(() => transactionPage(upcoming.start, upcoming.end, 1))
      if (!batch) upcoming.problem = 'quota'
      else if (batch.pages > 1) upcoming.problem = 'limit'
      else upcoming.entries = batch.rows.filter(row => !row.excluded).map(row => ({
        account: indexes.get(row.account.id), date: row.date, name: label(row.name), amount: transactionCents(row),
      })).sort((a, b) => a.date.localeCompare(b.date))
    }
    const transactions = [...items.values()].filter(item => !item.excluded)
    markRepeats(transactions)
    const totals = activityTotals(transactions, accounts.some(item => item.uncertain?.length))
    const data = { checked, today, start, end, accounts, assets, liabilities, netWorth: cents(assets - liabilities),
      ...totals, transactions, upcoming }
    if (config.netWorthHistory) {
      data.worthHistory = await optional(() => netWorthHistory(read, config.accounts, data, byAccount, remaining),
        { problem: 'quota' })
    }
    return finish(data)
  }
}
