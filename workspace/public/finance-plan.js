import { dollars, parseMoney } from './finance-review.js'

// Two deterministic scenarios, each using just the figures the viewer
// enters. No account selection, net worth or monthly activity feeds this.
function requireValue(valid, message) {
  if (!valid) throw new RangeError(message)
}

function bounded(value) {
  requireValue(Number.isSafeInteger(value), 'This projection is too large to calculate to the cent.')
  return value
}

function amount(value, label) {
  let cents
  try { cents = parseMoney(value) } catch { /* Provide the field name below. */ }
  requireValue(cents >= 0, `${label}: enter zero or a positive dollar amount with up to two decimal places.`)
  return cents
}

function years(value, label) {
  requireValue(typeof value === 'string' && /^\d{1,3}$/.test(value.trim()) && Number(value) <= 100,
    `${label}: use whole years from 0 to 100.`)
  return Number(value)
}

function rate(value, label, min = -100) {
  const text = typeof value === 'string' ? value.trim().replace(/%$/, '') : ''
  requireValue(/^[+-]?\d{1,3}(?:\.\d\d?)?$/.test(text) && Number(text) >= min && Number(text) <= 100,
    `${label}: use ${min}% to 100%, with up to two decimal places.`)
  return parseMoney(text) // Hundredths of a percentage point.
}

// Apply (1 + nominal return) / (1 + inflation) once per year. Round the
// nonnegative end balance to the nearest cent only after the division.
function grow(balance, annualReturn, inflation) {
  const denominator = BigInt(10000 + inflation)
  const numerator = BigInt(balance) * BigInt(10000 + annualReturn)
  return (numerator + denominator / 2n) / denominator
}

// Work backward from zero required at the end. For a future target of T
// cents, the smallest amount that grows to at least T is the ceiling of
// (T * denominator - half a cent of rounding) / multiplier.
function fundingTargets(plan, { wait, rows }, firstReturn) {
  const denominator = BigInt(10000 + plan.inflation)
  let required = 0n
  for (let year = rows.length - 1; year >= wait; year--) {
    if (required) {
      const multiplier = BigInt(10000 + (year === wait ? firstReturn : plan.annualReturn))
      if (!multiplier) return { unavailable: 'No finite amount' }
      required = (required * denominator - denominator / 2n + multiplier - 1n) / multiplier
    }
    required += BigInt(rows[year].needed)
  }
  if (required > Number.MAX_SAFE_INTEGER) return { unavailable: 'Beyond calculation range' }
  const opening = Number(required)
  if (!wait) return { opening }

  // Find the smallest whole-cent monthly saving. Twelve installments are
  // deposited together at year-end, so the last deposit alone bounds it.
  let low = 0n, high = (required + 11n) / 12n
  while (low < high) {
    const monthly = (low + high) / 2n
    let balance = BigInt(plan.savings)
    for (let year = 0; year < wait; year++) {
      balance = grow(balance, plan.annualReturn, plan.inflation) + 12n * monthly
    }
    if (balance >= required) high = monthly
    else low = monthly + 1n
  }
  return { opening, monthly: Number(low) }
}

function project(plan, wait, firstReturn) {
  const rows = []
  let balance = plan.savings, unmet = 0
  for (let year = 0; year < plan.horizon; year++) {
    const retired = year >= wait
    const opening = balance
    const saved = retired ? 0 : plan.saved
    const spending = retired ? plan.spending : 0
    const income = retired && year >= plan.benefitsAfter ? plan.income : 0
    const needed = Math.max(0, spending - income)
    const withdrawn = Math.min(needed, opening)
    const gap = needed - withdrawn
    unmet = bounded(unmet + gap)
    const invested = opening - withdrawn
    balance = bounded(Number(grow(invested, year === wait ? firstReturn : plan.annualReturn, plan.inflation) + BigInt(saved)))
    rows.push({ year, opening, saved, spending, income, needed, withdrawn, gap, growth: balance - invested - saved, balance })
  }
  return { wait, rows, retirement: rows[wait], firstGap: rows.find(row => row.gap), unmet, balance }
}

export function compareRetirement(input) {
  const savings = amount(input.savings, 'Starting savings')
  const saved = bounded(12 * amount(input.saved, 'Monthly savings'))
  const spending = bounded(12 * amount(input.spending, 'Monthly spending'))
  requireValue(spending > 0, 'Enter monthly spending above zero.')
  const income = bounded(12 * amount(input.income, 'Monthly benefits'))
  const benefitsAfter = income ? years(input.benefitsAfter, 'Benefits start') : 0
  const first = years(input.first, 'First retirement date')
  const second = years(input.second, 'Second retirement date')
  const horizon = years(input.horizon, 'Plan length')
  requireValue(first !== second && Math.max(first, second) < horizon,
    'Choose two different retirement dates before the end of the plan.')
  requireValue(!income || benefitsAfter < horizon, 'Benefits begin outside this plan. Adjust the start or enter zero for benefits.')
  const annualReturn = rate(input.annualReturn, 'Annual return')
  const inflation = rate(input.inflation, 'Inflation', 0)
  const firstReturn = input.firstReturn == null || String(input.firstReturn).trim() === '' ? annualReturn
    : rate(input.firstReturn, 'First retirement year')
  const plan = { savings, saved, spending, income, benefitsAfter, horizon, annualReturn, inflation }
  return [first, second].map(wait => {
    const result = project(plan, wait, firstReturn)
    result.targets = fundingTargets(plan, result, firstReturn)
    if (firstReturn !== annualReturn) {
      const normal = project(plan, wait, annualReturn)
      result.normal = { balance: normal.balance, unmet: normal.unmet }
    }
    return result
  })
}

export function bindRetirement({ element, field, samplePlan, today }) {
  const panel = field('retirement'), output = field('plan-output'), status = field('plan-status')
  const inputs = [...panel.querySelectorAll('input')]
  function invalidate() {
    status.textContent = ''
    output.replaceChildren()
  }
  function reset() {
    invalidate()
    for (const input of inputs) input.value = ''
  }
  function table(container, title, headings) {
    const holder = element('div'), table = element('table')
    holder.className = 'finance-table'
    holder.tabIndex = 0
    holder.setAttribute('role', 'region')
    holder.setAttribute('aria-label', title)
    table.setAttribute('aria-label', title)
    holder.append(table)
    container.append(holder)
    const heading = table.createTHead().insertRow()
    for (const name of headings) heading.append(Object.assign(element('th', name), { scope: 'col' }))
    const body = table.createTBody()
    return (name, values) => {
      const row = body.insertRow()
      row.append(Object.assign(element('th', name), { scope: 'row' }))
      for (const value of values) row.append(element('td', value))
    }
  }
  function render(results) {
    const year = Number(today().slice(0, 4))
    const label = result => result.wait ? `${year + result.wait}` : `${year} (now)`
    const addRow = table(output, 'Retirement comparison in today’s dollars', ['Retirement year', ...results.map(label)])
    addRow('Savings at retirement', results.map(r => dollars(r.retirement.opening)))
    addRow('Needed from savings in year one', results.map(r => dollars(r.retirement.needed)))
    addRow('First shortfall', results.map(r => r.firstGap ? `${year + r.firstGap.year} · ${dollars(r.firstGap.gap)}` : 'None in plan'))
    addRow('Total unfunded spending', results.map(r => dollars(r.unmet)))
    addRow('Ending savings', results.map(r => dollars(r.balance)))
    addRow('Savings needed at retirement', results.map(r => r.targets.unavailable || dollars(r.targets.opening)))
    addRow('Monthly savings needed until then', results.map(r =>
      !r.wait ? 'Retiring now' : r.targets.unavailable || dollars(r.targets.monthly)))
    if (results[0].normal) {
      addRow('Unfunded at regular return', results.map(r => dollars(r.normal.unmet)))
      addRow('Ending savings at regular return', results.map(r => dollars(r.normal.balance)))
    }
    for (const result of results) {
      const details = element('details')
      const title = `Year by year · retire in ${label(result)}`
      details.append(element('summary', title))
      const addYear = table(details, title, ['Year', 'Opening', 'Saved', 'Spending', 'Benefits', 'Withdrawn', 'Real growth', 'Ending', 'Shortfall'])
      for (const row of result.rows) {
        addYear(String(year + row.year),
          [row.opening, row.saved, row.spending, row.income, row.withdrawn, row.growth, row.balance, row.gap].map(dollars))
      }
      output.append(details)
    }
    status.textContent = `Today’s dollars · ${results[0].rows.length} annual periods starting ${today()}.` +
      (results[0].normal ? ' Both dates use the first-year override. The last two rows show the regular return throughout.' : '') +
      (results.some(r => r.targets.unavailable === 'No finite amount')
        ? ' A 100% loss leaves no savings to cover later shortfalls, regardless of the starting amount.' : '')
  }
  field('plan-compare').onclick = () => {
    invalidate()
    try {
      render(compareRetirement(Object.fromEntries(inputs.map(input => [input.dataset.plan, input.value]))))
    } catch (error) {
      output.replaceChildren()
      status.textContent = error instanceof RangeError ? error.message : 'Couldn’t calculate these scenarios.'
    }
  }
  field('plan-clear').onclick = reset
  if (samplePlan) {
    const example = field('plan-example')
    example.hidden = false
    example.onclick = () => {
      reset()
      for (const input of inputs) input.value = samplePlan[input.dataset.plan]
    }
  }
  panel.oninput = invalidate
  panel.ontoggle = () => { if (!panel.open) reset() }
  return { clear() { panel.open = false; reset() } }
}
