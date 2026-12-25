// Pure calculations. The reader and local filters use the same definition
// of spending. Only the open browser view receives statement inputs.
export function activityTotals(rows, uncertain) {
  if (uncertain) return { income: null, spending: null, refunds: null }
  let income = 0, spending = 0, refunds = 0
  for (const row of rows) {
    if (row.outside) continue
    if (row.group === 'income') income += row.amount
    if (row.group === 'spending') spending -= row.amount
    if (row.group === 'refund') refunds += row.amount
  }
  return { income, spending: spending - refunds, refunds }
}

// A mismatch can exist even when Sure returned no transaction for that day.
// Take the account warnings into account before narrowing the visible list.
export function activityWindow(data, start, end) {
  const includes = date => date >= start && date <= end
  const rows = data.transactions.filter(row => includes(row.date))
  const uncertain = data.accounts.some(account => account.uncertain?.some(includes))
  return { start, end, rows, ...activityTotals(rows, uncertain) }
}

export const expense = row => !row.outside && (row.group === 'spending' || row.group === 'refund')

export function spendingByCategory(rows) {
  const totals = new Map()
  for (const row of rows) {
    if (!expense(row)) continue
    const category = row.category || 'Uncategorized'
    totals.set(category, (totals.get(category) ?? 0) - row.amount)
  }
  return totals
}

const previousDay = date => new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10)

// The reader always loads one or two calendar months, newest month first
// in the controls. Keep the actual days of each month for the limit check.
export function activityMonths(data) {
  const latest = data.end.slice(0, 8) + '01'
  const months = [activityWindow(data, latest, data.end)]
  if (latest > data.start) months.push(activityWindow(data, data.start, previousDay(latest)))
  return months
}

// Compare the same number of calendar days, even in February or across New
// Year. Do not extrapolate a partial month or mix in a longer month's tail.
export function compareSpending(data) {
  const start = data.end.slice(0, 8) + '01'
  if (start === data.start || data.spending === null) return null
  const previousEnd = previousDay(start)
  const days = Math.min(Number(previousEnd.slice(-2)), Number(data.end.slice(-2)))
  const period = first => activityWindow(data, first, first.slice(0, 8) + String(days).padStart(2, '0'))
  const previous = period(data.start), current = period(start)
  if (previous.spending === null || current.spending === null) return null
  const before = spendingByCategory(previous.rows), after = spendingByCategory(current.rows)
  const categories = [...new Set([...before.keys(), ...after.keys()])].map(name => {
    const earlier = before.get(name), later = after.get(name)
    return { name, earlier, later, change: (later ?? 0) - (earlier ?? 0) }
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.name.localeCompare(b.name))
  return { days, previous, current, change: current.spending - previous.spending, categories }
}

function exact(value) {
  if (!Number.isSafeInteger(value)) throw new RangeError('This amount is too large to compare to the cent.')
  return value
}

const whole = new Intl.NumberFormat('en-US')
// Dividing a large safe integer by 100 can round away a cent.
export function dollars(cents) {
  const digits = String(Math.abs(cents)).padStart(3, '0')
  return `${cents < 0 ? '-' : ''}$${whole.format(digits.slice(0, -2))}.${digits.slice(-2)}`
}

export function parseMoney(text) {
  const match = typeof text === 'string' && text.length <= 32 &&
    /^([+-]?)\$?(\d{1,14}|\d{1,3}(?:,\d{3}){1,4})(?:\.(\d\d?))?$/.exec(text.trim())
  if (!match) throw new RangeError('Use dollars and up to two decimal places, such as 1250.00 or -5.25.')
  const cents = Number(match[2].replaceAll(',', '') + (match[3] ?? '').padEnd(2, '0'))
  return exact(match[1] === '-' && cents ? -cents : cents)
}

// A temporary limit in the open tab. No budget or rollover data from Sure
// is needed. A month without entries differs from a purchase fully refunded.
export function compareMonthlyLimit(data, amount, category = '') {
  const limit = parseMoney(amount)
  if (limit < 0) throw new RangeError('Enter zero or a positive monthly limit.')
  if (category && !spendingByCategory(data.transactions).has(category)) {
    throw new RangeError('Choose a category from the loaded activity.')
  }
  return activityMonths(data).map(({ start, end, rows, spending }) => {
    if (data.spending === null || spending === null) throw new RangeError('Check posting in Sure before comparing a limit.')
    const groups = spendingByCategory(rows)
    const recorded = category ? groups.has(category) : groups.size > 0
    const net = category ? groups.get(category) ?? 0 : spending
    return { start, end, recorded, net, difference: exact(limit - net) }
  })
}

function isoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

function parseLines(text, start, end) {
  if (text.length > 160_000) throw new RangeError('The statement is too long. Paste only dates and signed amounts.')
  if (!text.trim()) return null
  const lines = text.trim().split(/\r\n?|\n/)
  if (/^date[,\t]amount$/i.test(lines[0])) lines.shift()
  if (!lines.length || lines.length > 4000) throw new RangeError('Paste between 1 and 4,000 statement lines.')
  return lines.map((line, index) => {
    const cells = line.split(line.includes('\t') ? '\t' : ',')
    const date = cells[0].trim()
    if (cells.length !== 2 || !isoDate(date) || date < start || date > end) {
      throw new RangeError(`Line ${index + 1}: use a date in the statement period and one amount, like YYYY-MM-DD,-12.50.`)
    }
    try {
      return { date, amount: parseMoney(cells[1]) }
    } catch {
      throw new RangeError(`Line ${index + 1}: check the signed dollar amount and cents.`)
    }
  })
}

function ledgerLines(rows) {
  const splits = new Map(), entries = []
  for (const row of rows) {
    if (!row.split) entries.push({ date: row.date, amount: row.amount })
    else {
      const entry = splits.get(row.split) ?? { date: row.date, amount: 0 }
      entry.amount = exact(entry.amount + row.amount)
      splits.set(row.split, entry)
    }
  }
  return entries.concat([...splits.values()])
}

// Consume one occurrence at a time. Equal totals can hide a missing entry
// and an extra one, or the same amount recorded on two different dates.
function compareLines(ledger, statement) {
  const key = row => `${row.date}:${row.amount}`
  const remaining = new Map()
  for (const row of ledger) remaining.set(key(row), (remaining.get(key(row)) ?? 0) + 1)
  const statementOnly = [], ledgerOnly = []
  function take(row) {
    const count = remaining.get(key(row))
    if (!count) return false
    remaining.set(key(row), count - 1)
    return true
  }
  for (const row of statement) if (!take(row)) statementOnly.push(row)
  for (const row of ledger) if (take(row)) ledgerOnly.push(row)
  return { matched: statement.length - statementOnly.length, statementOnly, ledgerOnly }
}

// A balance change is useful only when we know the opening and can
// explain the closing with the same entries we show in the dashboard.
export function accountPeriod(data, index, start, end) {
  const account = data.accounts[index]
  const includes = date => date >= start && date <= end
  const first = account?.history?.[0] ?? account?.prior
  if (!first || first.date > start) {
    throw new RangeError('Sure has no opening balance for these dates. Check the account history or choose a later start.')
  }
  const days = account.history.filter(day => includes(day.date))
  // Sure stops recording dates after the latest entry. Carry that closing
  // balance over quiet trailing days only, never across missing activity
  // (including a gap *before* a requested sub-period).
  const last = days.at(-1) ?? account.history.at(-1) ?? account.prior
  if (account.uncertain.some(date => includes(date) || date > last.date && date <= end)) {
    throw new RangeError('Some entries disagree with Sure’s daily totals. Check for pending purchases or a delayed update in Sure.')
  }
  if (days.some(day => day.adjustment || day.excluded)) {
    throw new RangeError('This period has a balance adjustment or an excluded entry. Review it in Sure before comparing.')
  }
  const rows = data.transactions.filter(row => row.account === index && includes(row.date))
  const reflected = rows.filter(row => !row.outside)
  const initial = days[0]?.opening ?? last.closing
  const sign = account.liability ? -1 : 1
  const change = exact(reflected.reduce((total, row) => exact(total + row.amount), 0) * sign)
  if (exact(initial + change) !== last.closing) {
    throw new RangeError('The visible entries do not explain the change in Sure. Review this period in Sure.')
  }
  return { initial, change, last: last.closing, asOf: last.date, outside: rows.length - reflected.length, reflected }
}

// Explain the bank balance change with only the bank side of each payment.
// Two legs between selected bank accounts cancel; a transfer out of the
// selection still changes cash. Refunds offset purchases on the same basis
// as the spending filter, but the sign here is the effect on cash.
function bankMovements(rows) {
  const amounts = new Map()
  for (const row of rows) {
    const group = expense(row) ? 'spending' : row.group
    amounts.set(group, exact((amounts.get(group) ?? 0) + row.amount))
  }
  return ['income', 'spending', 'card', 'loan', 'contribution', 'transfer']
    .filter(group => amounts.has(group))
    .map(group => ({ group, change: amounts.get(group) }))
}

// Use balances, not spending, to show what happened to bank cash and
// debt. Never give a partial subtotal when one account cannot be checked.
export function balanceChanges(data) {
  const groups = []
  for (const [type, name] of [['depository', 'Bank accounts'], ['credit_card', 'Card debt'], ['loan', 'Loan debt']]) {
    const indexes = data.accounts.flatMap((account, index) => account.type === type ? [index] : [])
    if (!indexes.length) continue
    let initial = 0, change = 0, last = 0
    const bankRows = []
    try {
      for (const index of indexes) {
        const period = accountPeriod(data, index, data.start, data.end)
        initial = exact(initial + period.initial)
        change = exact(change + period.change)
        last = exact(last + period.last)
        if (type === 'depository') bankRows.push(...period.reflected)
      }
      const result = { name, initial, change, last }
      if (bankRows.length) {
        result.movements = bankMovements(bankRows)
        if (result.movements.reduce((sum, row) => exact(sum + row.change), 0) !== change) {
          throw new RangeError('The transaction groups do not explain the bank balance change.')
        }
      }
      groups.push(result)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      groups.push({ name, problem: error.message })
    }
  }
  return groups
}

export function compareStatement(data, index, { start, end, opening, closing, lines = '' }) {
  if (!isoDate(start) || !isoDate(end) || start > end || start < data.start || end > data.end) {
    throw new RangeError('Choose dates in order within the loaded activity period.')
  }
  const { reflected, ...period } = accountPeriod(data, index, start, end)
  const account = data.accounts[index]
  const first = parseMoney(opening), final = parseMoney(closing)
  const statement = parseLines(lines, start, end)
  if (statement && account.unlinked?.some(date => date >= start && date <= end)) {
    throw new RangeError('Split details are incomplete. Load a shorter period or compare balances alone.')
  }
  const comparison = statement && compareLines(ledgerLines(reflected), statement)
  if (comparison) {
    const sign = account.liability ? -1 : 1
    const expected = statement.reduce((balance, row) => exact(balance + sign * row.amount), first)
    comparison.closingGap = exact(final - expected)
  }
  const openingGap = exact(first - period.initial), closingGap = exact(final - period.last)
  return {
    ...period, openingGap, closingGap, comparison,
    agrees: !openingGap && !closingGap && (!comparison ||
      !comparison.closingGap && !comparison.statementOnly.length && !comparison.ledgerOnly.length),
  }
}
