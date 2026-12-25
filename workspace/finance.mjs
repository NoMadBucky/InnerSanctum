import { privateJSON } from './preferences.mjs'
import { responseJSON } from './response-json.mjs'

// Only the Mac can select accounts or supply a key. A Sure family may include
// other people's accounts, and its v1 response doesn't identify their owners.
const address = 'http://127.0.0.1:3077/api/v1/'
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const kinds = new Map([
  ['funds_movement', 'transfer'], ['cc_payment', 'card'], ['loan_payment', 'loan'],
  ['investment_contribution', 'contribution'],
])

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

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

function date(year, month, day) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

function settings(directory) {
  const config = privateJSON(directory, 'sure.json', null, 16_384)
  const accounts = config?.accounts
  if (typeof config?.key !== 'string' || !/^[a-f0-9]{64}$/.test(config.key)
      || !Array.isArray(accounts) || !accounts.length || accounts.length > 32
      || accounts.some(a => typeof a?.id !== 'string' || !uuid.test(a.id) || (a.through != null && !validDate(a.through)))
      || new Set(accounts.map(a => a.id)).size !== accounts.length) return null
  return config
}

// Keep each account's signed balance: an overpaid card is a credit. Sure
// reports debt as positive. Transaction signs, by contrast, are cash flows.
function account(row, selection, today) {
  check(row.id === selection.id && row.status === 'active' && row.exclude_from_reports === false
    && row.currency === 'USD' && ['asset', 'liability'].includes(row.classification)
    && (selection.through == null || selection.through <= today))
  return {
    name: label(row.name), type: label(row.account_type), liability: row.classification === 'liability',
    balance: cents(row.balance_cents), through: selection.through ?? null,
  }
}

function activity(row, account, index) {
  const amount = cents(row.signed_amount_cents)
  let group = kinds.get(row.kind)
  if (!group) {
    check(row.kind === 'standard' || row.kind === 'one_time')
    // An unconfirmed transfer suggestion can also have a transfer object.
    // Only confirmed legs carry the corresponding transaction kinds.
    group = ['investment', 'crypto'].includes(account.type) ? 'investment' : amount < 0 ? 'spending' : 'income'
  }
  return { account: index, date: row.date, name: label(row.name), amount, group,
    category: row.category == null ? '' : label(row.category.name) }
}

export function financeSource({ directory, transport = fetch, now = Date.now }) {
  if (!settings(directory)) return
  return async (month, job) => {
    const config = settings(directory)
    check(config && Number.isInteger(month) && month >= 0 && month < 12)
    const checked = now()
    const local = new Date(checked)
    const year = local.getFullYear(), current = local.getMonth()
    const today = date(year, current, local.getDate())
    const start = date(year, current - month, 1)
    const end = month ? date(year, current - month + 1, 0) : today
    const signal = AbortSignal.any([job, AbortSignal.timeout(15_000)])
    async function read(path) {
      signal.throwIfAborted()
      const response = await transport(address + path, {
        method: 'GET', credentials: 'omit', redirect: 'error', signal,
        headers: { Accept: 'application/json', 'X-Api-Key': config.key },
      })
      return responseJSON(response, 2 * 1024 * 1024)
    }

    const accounts = [], indexes = new Map()
    const params = new URLSearchParams({ start_date: start, end_date: end, per_page: 100 })
    let assets = 0, liabilities = 0
    for (const selection of config.accounts) {
      const item = account(await read(`accounts/${selection.id}`), selection, today)
      if (item.liability) liabilities = cents(liabilities + item.balance)
      else assets = cents(assets + item.balance)
      indexes.set(selection.id, accounts.length)
      params.append('account_ids[]', selection.id)
      accounts.push(item)
    }

    const transactions = [], seen = new Set()
    let count, income = 0, spending = 0
    for (let page = 1; ; page++) {
      const { transactions: rows, pagination: meta } = await read(`transactions?${params}&page=${page}`)
      if (page === 1) count = meta.total_count
      check(Number.isInteger(count) && count >= 0 && count <= 2000 && meta.total_count === count
        && meta.page === page && meta.per_page === 100 && meta.total_pages === Math.max(1, Math.ceil(count / 100))
        && Array.isArray(rows) && rows.length === Math.min(100, count - seen.size))
      for (const row of rows) {
        const index = indexes.get(row.account?.id)
        check(index !== undefined && typeof row.id === 'string' && uuid.test(row.id) && !seen.has(row.id)
          && validDate(row.date) && row.date >= start && row.date <= end
          && typeof row.excluded === 'boolean' && typeof row.split_parent === 'boolean')
        seen.add(row.id)
        if (row.excluded || row.split_parent) continue
        check(row.currency === 'USD')
        const item = activity(row, accounts[index], index)
        if (item.group === 'income') income = cents(income + item.amount)
        if (item.group === 'spending') spending = cents(spending - item.amount)
        transactions.push(item)
      }
      if (seen.size === count) break
    }
    signal.throwIfAborted()
    return { checked, start, end, accounts, assets, liabilities, netWorth: cents(assets - liabilities),
      income, spending, transactions }
  }
}
