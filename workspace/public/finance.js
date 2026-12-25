import { activityMonths, activityTotals, activityWindow, balanceChanges, compareMonthlyLimit, compareSpending, compareStatement, dollars, expense, spendingByCategory } from './finance-review.js'
import { bindRetirement } from './finance-plan.js'

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dated = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const types = {
  depository: 'Bank', credit_card: 'Credit card', investment: 'Investment', crypto: 'Crypto',
  property: 'Property', vehicle: 'Vehicle', loan: 'Loan', other_asset: 'Other asset', other_liability: 'Other debt',
}
const movements = { transfer: 'Transfer', loan: 'Loan payment', card: 'Card payment',
  contribution: 'Investment contribution', investment: 'Investment activity' }
const bankLabels = { income: 'Income', spending: 'Net spending', card: 'Card payments',
  loan: 'Loan payments', contribution: 'Investment contributions', transfer: 'Transfers, net' }
const category = row => movements[row.group] || row.category || 'Uncategorized'
const uncategorized = row => !movements[row.group] && !row.category
const posting = row => row.outside || row.uncertain
const needsReview = row => uncategorized(row) || posting(row) || row.repeat || row.suggested || row.credit
const shortDay = date => day.format(Date.parse(date))
const fullDay = date => dated.format(Date.parse(date))
const signed = amount => (amount > 0 ? '+' : '') + dollars(amount)
const rangeName = (start, end) => start === end ? shortDay(start) : start.slice(0, 7) === end.slice(0, 7)
  ? `${shortDay(start)}–${Number(end.slice(-2))}` : `${shortDay(start)} – ${shortDay(end)}`

export function bindFinance({ element, request, signal, months = 12, examples, samplePlan, editorURL, visit }) {
  const panel = document.getElementById('finance')
  const field = name => panel.querySelector(`#finance-${name}`)
  const body = field('body'), status = field('status'), refresh = field('refresh')
  const setup = field('setup'), editor = field('editor'), plan = field('retirement')
  const review = body.querySelector('.finance-review')
  const nav = field('nav')
  const statementLink = nav.querySelector('[data-target=statement]')
  const search = field('search'), filter = field('account'), kind = field('kind'), month = field('month')
  const when = field('day'), span = field('span'), ledger = field('ledger'), statement = field('statement')
  const result = field('result')
  const limitPanel = field('limit'), limitAmount = field('limit-amount'), limitCategory = field('limit-category')
  const limitResult = field('limit-result')
  let data, controller, pending, tab, offset = 0, length = 1, limit
  // A plan started without Sure keeps its original local start date when
  // the household is opened, even if the ledger uses another time zone.
  let planDate
  const retirement = bindRetirement({ element, field, samplePlan, today: () => planDate ?? data.today })

  // Follow the section just below the sticky bar. A sliver of the previous
  // section at either edge of the screen shouldn't keep it highlighted.
  const sections = [...body.querySelectorAll('[data-finance-section]')]
  let current
  function mark(section) {
    if (section === current) return
    current = section
    for (const button of nav.children) {
      if ((button.dataset.target ?? 'summary') === section?.dataset.financeSection) button.setAttribute('aria-current', 'location')
      else button.removeAttribute('aria-current')
    }
  }
  function trackSection() {
    if (body.hidden) return
    const top = Math.max(0, nav.getBoundingClientRect().bottom)
    const line = top + 48
    // A short filtered list can reach the end of the page before its
    // heading reaches the bar. Respect an explicit jump to a nearby form.
    if (window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 1) {
      if (current?.contains(document.activeElement) && document.activeElement.getBoundingClientRect().top >= top) return
      return mark(review)
    }
    // Focus or a deliberate jump picks the column on a wide screen.
    const bounds = current?.getBoundingClientRect()
    if (bounds && bounds.top <= line && bounds.bottom > line) return
    mark(sections.find(section => section.getBoundingClientRect().bottom > line) ?? review)
  }
  window.addEventListener('scroll', trackSection, { passive: true, signal })
  window.addEventListener('resize', trackSection, { signal })
  const observer = new ResizeObserver(trackSection)
  observer.observe(body)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  body.addEventListener('focusin', event => {
    const section = event.target.closest('[data-finance-section]')
    if (section) mark(section)
  }, { signal })

  function clear({ keepPlan = false } = {}) {
    controller?.abort()
    pending = null
    data = null
    body.hidden = true
    mark()
    setup.hidden = editor.hidden = field('offline').hidden = true
    field('source').textContent = 'Sure · Read only'
    field('summary').hidden = true
    refresh.disabled = refresh.hidden = false
    editor.removeAttribute('href')
    if (plan.parentElement !== body) body.insertBefore(plan, review)
    for (const name of ['worth', 'checked', 'coverage', 'accounts', 'month', 'period', 'cash', 'flows', 'posting',
      'change-title', 'change-list', 'bank', 'months', 'categories', 'groups', 'account', 'day', 'shortcuts', 'rows',
      'count', 'dates', 'ledger', 'instructions', 'recent', 'comparison-title', 'earlier', 'later', 'differences',
      'worth-title', 'worth-range', 'worth-detail', 'upcoming-title', 'upcoming-range', 'upcoming-rows']) {
      field(name).replaceChildren()
    }
    field('changes').open = false
    field('comparison').open = false
    field('worth-change').open = false
    field('upcoming').open = false
    limitPanel.open = false
    limitCategory.replaceChildren()
    clearLimit()
    statement.open = false
    resetStatement()
    if (!keepPlan) {
      retirement.clear()
      planDate = undefined
    }
    span.checked = false
    search.value = kind.value = status.textContent = ''
    kind.options[1].textContent = 'Needs review'
  }

  function totals(name, items) {
    field(name).classList.toggle('long-amounts', items.some(([, amount]) => amount !== null && dollars(amount).length > 11))
    for (const [title, amount] of items) {
      const group = element('div')
      group.append(element('dt', title), element('dd', amount === null ? '—' : dollars(amount)))
      field(name).append(group)
    }
  }

  function focus(target) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }

  function go(destination, from) {
    tab = destination
    visit?.(destination, from)
    jumpTo(destination)
  }

  function openRows({ account = '', day = '', activity = '' } = {}) {
    return ({ currentTarget }) => {
      // The button identifies the source even after manual scrolling, or
      // on a touch device where activating a button may not give it focus.
      const from = limitPanel.contains(currentTarget) ? 'limit' : currentTarget.closest('[data-finance-section]').dataset.financeSection
      filter.value = account
      when.value = day
      kind.value = activity
      search.value = ''
      quickFilters()
      go('transactions', from)
    }
  }

  function prepareStatement() {
    // Apply the account only when opening the form, never in the middle
    // of comparing a statement. Account zero has the string value "0".
    if (statement.open || !filter.value || ![...ledger.options].some(option => option.value === filter.value)) return
    ledger.value = filter.value
    resetStatement()
  }

  // These are jumps within the current snapshot. Keep the period, filters
  // and any open forms intact. Only a fresh read replaces their contents.
  function jumpTo(destination) {
    if (body.hidden) return
    status.textContent = ''
    if (!destination) {
      mark(sections[0])
      field('title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (destination === 'transactions') {
      focus(field('transactions'))
    } else if (destination === 'accounts' || destination === 'spending') {
      focus(field(`${destination}-title`))
    } else {
      const section = field(destination)
      if (section.hidden) {
        status.textContent = destination === 'limit'
          ? 'Spending limits are paused until the flagged posting dates are resolved.'
          : 'To check a statement, include a bank, card or loan account with daily balances.'
        return focus(status)
      }
      if (section === statement) prepareStatement()
      section.open = true
      focus(section.querySelector('summary'))
    }
  }

  // Account names are not unique. Use the same selection numbers on the
  // balance sheet, statement picker, transaction filters and entry labels.
  function accountName(index) {
    const { name } = data.accounts[index]
    return data.accounts.some((a, i) => i !== index && a.name === name) ? `#${index + 1} · ${name}` : name
  }

  function accounts() {
    filter.add(new Option('All accounts', ''))
    if (data.accounts.some(a => a.type === 'depository')) filter.add(new Option('Bank accounts only', 'banks'))
    const covered = data.accounts.filter(a => a.through === data.today).length
    const unknown = data.accounts.filter(a => !a.through).length
    const earlier = data.accounts.length - covered - unknown
    field('coverage').textContent = `${covered} of ${data.accounts.length} checked through ${shortDay(data.today)}` +
      (earlier ? ` · ${earlier} earlier` : '') +
      (unknown ? ` · ${unknown} unknown` : '')
    for (const liability of [false, true]) {
      const list = element('ul')
      data.accounts.forEach((account, index) => {
        if (account.liability !== liability) return
        const name = accountName(index)
        filter.add(new Option(name, index))
        if (account.history) ledger.add(new Option(name, index))
        const row = element('li'), label = element('div'), button = element('button', name)
        button.setAttribute('aria-label', `View transactions for ${name}`)
        button.onclick = openRows({ account: index })
        const date = account.through ? `Through ${fullDay(account.through)}` : 'Coverage unknown'
        const info = element('small', [types[account.type] ?? 'Account', account.owner, account.source].filter(Boolean).join(' · ') + ' · ')
        const check = element('span', date)
        if (!account.through || account.through < data.today) check.className = 'finance-earlier'
        info.append(check)
        label.append(button, info)
        if (account.uncertain?.length) {
          label.append(element('small', `Check posting: ${account.uncertain.map(shortDay).join(', ')}`))
          if (!account.history) label.append(element('small', 'Sure tracks this balance by valuation. Check the payment account for these entries.'))
        }
        row.append(label, element('strong', dollars(account.balance)))
        list.append(row)
      })
      if (list.childElementCount) field('accounts').append(element('h3', liability ? 'Liabilities' : 'Assets'), list)
    }
    statementLink.hidden = statement.hidden = !ledger.options.length
    resetStatement()
  }

  function breakdown() {
    const list = field('categories')
    limitPanel.hidden = data.spending === null
    if (data.spending === null) {
      list.textContent = 'Totals paused. Check the flagged accounts and dates in Sure, then refresh.'
      return
    }
    limitCategory.add(new Option('All net spending', ''))
    const groups = spendingByCategory(data.transactions)
    if (!groups.size) list.textContent = 'No spending recorded in this period.'
    const positive = [...groups.values()].reduce((sum, value) => sum + Math.max(0, value), 0)
    // A bounded first group keeps the most significant expenses in view.
    // Use a disclosure for the rest so the page scrolls as one on phones.
    const first = 8
    let target = list
    for (const [name, total] of [...groups].sort((a, b) => b[1] - a[1])) {
      const item = element('div'), button = element('button', name)
      const activity = `category:${name}`
      field('groups').append(new Option(name, activity))
      limitCategory.add(new Option(name, name))
      button.onclick = openRows({ activity })
      const bar = element(total < 0 ? 'small' : 'meter')
      if (total < 0) bar.textContent = 'Net refund'
      else {
        bar.max = positive || 1
        bar.value = total
        bar.setAttribute('aria-hidden', 'true')
      }
      item.append(button, bar, element('strong', dollars(total)))
      if (target === list && list.childElementCount === first) {
        target = element('details')
        const count = groups.size - first
        target.append(element('summary', count === 1 ? '1 more category' : `${count} more categories`))
        list.append(target)
      }
      target.append(item)
    }
  }

  function clearLimit() {
    limitAmount.value = limitCategory.value = ''
    limitResult.replaceChildren()
  }

  function checkLimit() {
    limitResult.replaceChildren()
    const category = limitCategory.value
    try {
      const months = compareMonthlyLimit(data, limitAmount.value, category)
      for (const { start, end, recorded, net, difference } of months) {
        const row = element('p', `${rangeName(start, end)} · `)
        if (recorded) {
          const activity = category ? `category:${category}` : 'spending'
          const button = element('button', `${dollars(net)} net spending`)
          button.setAttribute('aria-label', `View ${category || 'net spending'}, ${rangeName(start, end)}: ${dollars(net)}`)
          button.onclick = openRows({ day: length === 2 ? start.slice(0, 7) : '', activity })
          const message = difference === 0 ? 'At limit'
            : `${dollars(Math.abs(difference))} ${difference < 0 ? 'over' : 'below'} limit`
          row.append(button, ' · ', element('strong', message))
        } else row.append('No spending or refunds recorded.')
        limitResult.append(row)
      }
      limitResult.append(element('p', 'Check account coverage. This comparison leaves out future entries and items outside balances.'))
    } catch (error) {
      limitResult.textContent = error instanceof RangeError ? error.message : 'Couldn’t check this limit.'
    }
  }

  function worthChange() {
    const history = data.worthHistory
    field('worth-change').hidden = !history
    if (!history) return
    const detail = field('worth-detail')
    field('worth-title').textContent = `Net worth change · ${rangeName(data.start, data.end)} · ` +
      (history.problem ? 'Unavailable' : signed(history.change))
    field('worth-range').textContent = `${fullDay(data.start)} – ${fullDay(data.end)}`
    if (history.problem) {
      detail.append(element('p', history.problem === 'quota' ? 'API limit reached. Try again later.'
        : `Check balances and activity in Sure for: ${history.missing.map(accountName).join(', ')}. A comparison needs every selected account.`))
      return
    }
    detail.append(element('p', `${dollars(history.opening)} opening → ${dollars(history.closing)} closing`),
      element('h3', 'Effect on net worth'))
    const list = element('ul')
    history.values.forEach(({ initial, last, effect, asOf }, index) => {
      const row = element('li'), label = element('div', accountName(index))
      label.append(element('small', `${dollars(initial)} → ${dollars(last)}`))
      if (asOf < data.end) label.append(element('small', `Last balance: ${fullDay(asOf)}`))
      row.append(label, element('strong', signed(effect)))
      list.append(row)
    })
    detail.append(list, element('p', 'Paying down debt raises net worth. Changes in estimates count here too. The last recorded balance carries forward on quiet days.'))
  }

  function upcoming() {
    field('upcoming').hidden = !data.upcoming
    if (!data.upcoming) return
    const { start, end, entries, problem } = data.upcoming
    const detail = problem === 'limit' ? 'More than 100 records. Review the full list in Sure.'
      : problem === 'quota' ? 'API limit reached. Try again later.'
        : entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'No entries recorded'
    field('upcoming-title').textContent = `Next 30 days · ${detail}`
    field('upcoming-range').textContent = `${fullDay(start)} – ${fullDay(end)}`
    for (const entry of entries ?? []) {
      const row = element('li'), label = element('div', entry.name)
      label.append(element('small', `${shortDay(entry.date)} · ${accountName(entry.account)}`))
      row.append(label, element('strong', signed(entry.amount)))
      field('upcoming-rows').append(row)
    }
  }

  function changes() {
    const groups = balanceChanges(data)
    field('changes').hidden = !groups.length
    if (!groups.length) return
    const first = groups[0]
    field('change-title').textContent = 'Balance changes · ' +
      (first.problem ? 'Check history' : `${first.name} ${signed(first.change)}`)
    for (const group of groups) {
      const row = element('li'), name = element('div', group.name)
      name.append(element('small', group.problem || `${dollars(group.initial)} opening → ${dollars(group.last)} closing`))
      row.append(name, element('strong', group.problem ? '—' : signed(group.change)))
      field('change-list').append(row)
    }
    if (!first.movements) return
    const list = element('ul')
    for (const { group, change } of first.movements) {
      const row = element('li'), button = element('button', bankLabels[group])
      button.setAttribute('aria-label', `Bank accounts: ${bankLabels[group]}, ${signed(change)}`)
      button.onclick = openRows({ account: 'banks', activity: group })
      button.append(element('strong', signed(change)))
      row.append(button)
      list.append(row)
    }
    field('bank').append(element('h3', 'What changed in bank accounts'), list,
      element('p', 'Select a line to see its entries. Card purchases affect cash when you pay the card. Transfers between selected bank accounts cancel out.'))
  }

  function dateFilter(start, end) {
    const value = start === end ? start : `${start}/${end}`
    if (![...when.options].some(option => option.value === value)) when.add(new Option(rangeName(start, end), value))
    return value
  }

  function recent() {
    const list = field('recent')
    if (!data.transactions.length) return
    function action(title, detail, filters) {
      const button = element('button')
      button.append(element('span', title), element('small', detail))
      if (filters.activity === 'review') button.className = 'finance-flagged'
      button.onclick = openRows(filters)
      list.append(button)
    }
    function period(title, start) {
      const { rows, spending, income } = activityWindow(data, start, data.end)
      const detail = spending === null ? 'Check posting' : !rows.length ? 'No entries recorded'
        : rows.every(row => row.outside) ? 'All entries outside balance'
        : `${dollars(spending)} spending · ${dollars(income)} income`
      action(title, detail, { day: dateFilter(start, data.end) })
    }
    period((offset ? '' : 'Today · ') + shortDay(data.end), data.end)
    const week = new Date(Date.parse(data.end) - 6 * 86_400_000).toISOString().slice(0, 10)
    if (week >= data.start) period(rangeName(week, data.end), week)
    const count = data.transactions.length, review = data.transactions.filter(needsReview).length
    action(count === 1 ? 'View 1 entry' : `View all ${count} entries`,
      review ? rangeName(data.start, data.end) : data.spending === null ? 'Check posting dates' : 'No flagged entries', {})
    if (review) action('Needs review', `${review} flagged ${review === 1 ? 'entry' : 'entries'}`, { activity: 'review' })
  }

  function comparison() {
    const result = length === 2 && compareSpending(data)
    field('comparison').hidden = !result
    if (!result) return
    const { previous, current, change, categories } = result
    const difference = change ? `${dollars(Math.abs(change))} ${change > 0 ? 'more' : 'less'}` : 'No change'
    field('comparison-title').textContent = `Compare spending · ${difference} over the first ${result.days === 1 ? 'day' : `${result.days} days`}`
    const periods = [previous, current].map(({ start, end }, index) => {
      const label = rangeName(start, end)
      field(index ? 'later' : 'earlier').textContent = label
      return { label, day: dateFilter(start, end) }
    })
    function add(name, values, difference, activity) {
      const row = field('differences').insertRow()
      row.append(Object.assign(element('th', name), { scope: 'row' }))
      values.forEach((value, index) => {
        const cell = row.insertCell()
        if (value === undefined) {
          cell.textContent = '—'
          return
        }
        const { label, day } = periods[index]
        const button = element('button', dollars(value))
        button.setAttribute('aria-label', `${name}, ${label}: ${dollars(value)}`)
        button.onclick = openRows({ day, activity })
        cell.append(button)
      })
      row.insertCell().textContent = signed(difference)
    }
    add('Net spending', [previous.spending, current.spending], change, 'spending')
    for (const item of categories) add(item.name, [item.earlier, item.later], item.change, `category:${item.name}`)
  }

  function datesAndMonths() {
    const dates = [...new Set(data.transactions.map(row => row.date))].sort().reverse()
    when.add(new Option('All days', ''))
    if (length === 2) {
      for (const { start, income, spending } of activityMonths(data)) {
        const prefix = start.slice(0, 7)
        const label = monthName.format(Date.parse(start))
        when.add(new Option(label, prefix))
        const item = element('div'), button = element('button', label)
        button.onclick = openRows({ day: prefix })
        item.append(button, element('span', spending === null ? 'Check posting' : `${dollars(income)} income · ${dollars(spending)} spending`))
        field('months').append(item)
      }
    }
    for (const date of dates) when.add(new Option(shortDay(date), date))
  }

  // The date and review presets belong to the current account and search.
  // Count the exact rows each preset will show, even across later pages.
  function quickFilters() {
    const rows = matchingRows('', '')
    const quick = field('shortcuts')
    quick.replaceChildren()
    function shortcut(title, { day = '', activity = '' }) {
      const button = element('button', title)
      button.dataset.activity = activity
      button.dataset.day = day
      button.onclick = () => {
        const active = button.getAttribute('aria-pressed') === 'true'
        when.value = active ? '' : day
        kind.value = active ? '' : activity
        transactions()
      }
      quick.append(button)
    }
    const latest = rows.reduce((date, row) => row.date > date ? row.date : date, '')
    if (latest) shortcut(`${latest === data.end && !offset ? 'Today' : 'Latest'} · ${shortDay(latest)}`, { day: latest })
    for (const [title, activity, test] of [['Needs review', 'review', needsReview],
      ['Possible repeats', 'repeat', row => row.repeat], ['Check posting', 'posting', posting]]) {
      const count = rows.filter(test).length
      if (count) shortcut(`${title} (${count})`, { activity })
      if (activity === 'review') kind.options[1].textContent = `${title} (${count})`
    }
    transactions()
  }

  function matchingRows(activity = kind.value, date = when.value) {
    const account = filter.value
    const [start, end] = date.split('/')
    const query = search.value.trim().toLowerCase()
    return data.transactions.filter(row => {
      if (account === 'banks') {
        if (data.accounts[row.account].type !== 'depository') return false
      } else if (account && Number(account) !== row.account) return false
      if (end ? row.date < start || row.date > end : !row.date.startsWith(start)) return false
      if (query && !`${row.name} ${category(row)}`.toLowerCase().includes(query)) return false
      if (activity.startsWith('category:')) return expense(row) && activity === `category:${category(row)}`
      switch (activity) {
        case '': return true
        case 'review': return needsReview(row)
        case 'uncategorized': return uncategorized(row)
        case 'repeat': return row.repeat
        case 'posting': return posting(row)
        case 'spending': return expense(row)
        case 'transfers': return ['transfer', 'loan', 'card'].includes(row.group)
        case 'investments': return ['investment', 'contribution'].includes(row.group)
          || ['investment', 'crypto'].includes(data.accounts[row.account].type)
        default: return !row.outside && activity === row.group
      }
    })
  }

  function transactions(more = false) {
    if (!data) return
    const rows = matchingRows()
    const list = field('rows')
    if (!more) {
      list.replaceChildren()
      limit = 0
    }
    for (const row of rows.slice(limit, limit + 25)) {
      const item = element('li'), who = element('div', row.name), amount = element('strong', dollars(row.amount))
      who.append(element('small', accountName(row.account) + (row.split ? ' · Split' : '')))
      const type = element('span', (row.group === 'refund' ? 'Refund · ' : '') + category(row))
      const flags = [row.outside && 'Outside balance', row.uncertain && 'Check posting', row.repeat && 'Possible repeat',
        row.suggested && 'Possible transfer', row.credit && 'Check credit'].filter(Boolean)
      if (flags.length) type.append(element('small', flags.join(' · ')))
      if (needsReview(row)) type.className = 'uncategorized'
      if (row.group === 'income' || row.group === 'refund') amount.className = 'income'
      const time = element('time', shortDay(row.date))
      time.dateTime = row.date
      item.append(time, who, type, amount)
      list.append(item)
    }
    if (more && list.children[limit]) {
      const firstNew = list.children[limit]
      firstNew.tabIndex = -1
      focus(firstNew)
    }
    limit = list.childElementCount
    field('more').hidden = limit >= rows.length
    const filtered = Boolean(filter.value || kind.value || when.value || search.value)
    field('clear').hidden = !filtered
    for (const button of field('shortcuts').children) {
      const active = button.dataset.activity === kind.value && button.dataset.day === when.value
      button.setAttribute('aria-pressed', String(active))
    }
    let summary = `Showing ${limit} of ${rows.length}`
    if (filtered && data.spending !== null) {
      const { income, spending, refunds } = activityTotals(rows)
      if (rows.some(row => !row.outside && row.group === 'income')) summary += ` · Income ${dollars(income)}`
      if (kind.value === 'refund' && refunds) summary += ` · Refunds ${dollars(refunds)}`
      else if (rows.some(expense)) summary += ` · Spending ${dollars(spending)}`
      else if (filter.value === 'banks' && movements[kind.value]) {
        summary += ` · Net of entries ${signed(rows.reduce((sum, row) => sum + row.amount, 0))}`
      }
    }
    const outside = rows.filter(row => row.outside).length
    if (outside) summary += ` · ${outside} outside balance`
    field('count').textContent = !data.transactions.length && data.spending === null ? 'No entries returned. Check the flagged dates in Sure.'
      : !data.transactions.length ? `No transactions recorded ${length === 1 ? 'this month' : 'in this period'}.`
      : !rows.length ? 'No transactions match these filters.' : `${summary} · Filters apply to this list only.`
  }

  function resetStatement() {
    result.replaceChildren()
    for (const name of ['opening', 'closing', 'lines']) field(name).value = ''
    for (const name of ['start', 'end']) {
      const input = field(name)
      input.min = data?.start ?? ''
      input.max = data?.end ?? ''
      input.value = data?.[name] ?? ''
    }
    field('example').hidden = !examples || !data
    if (!data || !ledger.value) return
    const account = data.accounts[ledger.value]
    const rule = account.liability ? 'Enter debt as positive and a credit balance as negative.' : 'Enter the balances as printed.'
    field('instructions').textContent = `${rule} Loaded: ${fullDay(data.start)} – ${fullDay(data.end)}.` +
      (length === 1 ? ' For a statement spanning two months, choose Include previous month in the summary first.' : '')
  }

  function compare() {
    result.replaceChildren()
    const inputs = Object.fromEntries(['start', 'end', 'opening', 'closing', 'lines'].map(key => [key, field(key).value]))
    try {
      const check = compareStatement(data, Number(ledger.value), inputs)
      const { comparison } = check
      const title = check.agrees ? comparison ? 'Balances and entries agree' : 'Balances agree · entries not checked'
        : 'Differences to review'
      const heading = element('strong', title)
      if (!check.agrees) heading.className = 'finance-earlier'
      result.append(heading, element('p', `Sure: ${dollars(check.initial)} opening · ${dollars(check.change)} change · ${dollars(check.last)} closing`))
      if (check.openingGap || check.closingGap) {
        result.append(element('p', `Statement less Sure: ${dollars(check.openingGap)} opening · ${dollars(check.closingGap)} closing`))
      }
      if (check.asOf < inputs.end) result.append(element('p', `Last Sure balance: ${fullDay(check.asOf)}. No later entries in this period.`))
      if (check.outside) result.append(element('p', `${check.outside} outside the Sure balance, left out of this comparison.`))
      if (comparison) {
        result.append(element('p', `${comparison.matched} matched by date and signed amount. Split purchases and payments count once.`))
        if (comparison.closingGap) {
          result.append(element('p', `Statement closing balance minus opening balance and posted changes: ${dollars(comparison.closingGap)}.`))
        }
        for (const [title, entries] of [['Only on statement', comparison.statementOnly], ['Only in Sure', comparison.ledgerOnly]]) {
          if (!entries.length) continue
          const list = element('ul')
          list.tabIndex = 0
          list.setAttribute('aria-label', title)
          for (const entry of entries) {
            const item = element('li')
            item.append(element('time', fullDay(entry.date)), element('strong', dollars(entry.amount)))
            list.append(item)
          }
          result.append(element('h3', `${title} (${entries.length})`), list)
        }
      }
    } catch (error) {
      result.textContent = error instanceof RangeError ? error.message : 'Couldn’t check this statement.'
    }
  }

  function draw() {
    totals('worth', [[offset ? 'Current net worth' : 'Net worth', data.netWorth], ['Assets', data.assets], ['Liabilities', data.liabilities]])
    const stamp = new Date(data.checked).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    field('checked').textContent = `Current balances · Read ${stamp}`
    accounts()
    worthChange()
    upcoming()
    const date = new Date(data.end.slice(0, 7) + '-01')
    date.setUTCMonth(date.getUTCMonth() + offset)
    for (let i = 0; i < months; i++) {
      month.add(new Option(monthName.format(date), i))
      date.setUTCMonth(date.getUTCMonth() - 1)
    }
    month.value = String(offset)
    span.disabled = offset === months - 1
    const first = data.start.slice(0, 4) === data.end.slice(0, 4) ? shortDay(data.start) : fullDay(data.start)
    field('period').textContent = `${first} – ${fullDay(data.end)} · All selected accounts`
    field('dates').textContent = `${first} – ${fullDay(data.end)}`
    if (months > 1) {
      const change = element('button', 'Change months')
      change.onclick = () => {
        go()
        focus(month)
      }
      field('dates').append(' · ', change)
    }
    field('paused').hidden = data.spending !== null
    const difference = data.spending === null ? null : data.income - data.spending
    totals('cash', [['Income', data.income], ['Spending', data.spending], ['Difference', difference]])
    if (data.refunds) field('flows').textContent = `${dollars(data.spending + data.refunds)} in purchases and expenses less ${dollars(data.refunds)} in refunds.`
    const outside = data.transactions.filter(row => row.outside)
    field('posting').textContent = outside.length
      ? `${outside.length} ${outside.length === 1 ? 'entry' : 'entries'} outside the Sure balance, left out of totals. Check for pending activity or delayed updates.`
      : 'Sure’s transaction list does not confirm bank clearing.'
    changes()
    breakdown()
    datesAndMonths()
    recent()
    comparison()
    quickFilters()
  }

  async function load(selected, expanded = false, destination, { keepPlan = false } = {}) {
    const previous = document.activeElement
    clear({ keepPlan })
    pending = { destination }
    offset = selected
    length = expanded && selected < months - 1 ? 2 : 1
    span.checked = length === 2
    controller = new AbortController()
    const { signal: job } = controller
    status.textContent = 'Reading household accounts…'
    refresh.disabled = true
    try {
      const response = await request('/finance', { month: offset, span: length }, job)
      if (job.aborted) return
      if (response.status === 429) {
        status.textContent = 'Sure’s API request limit is too low to finish this read. Wait for the limit to reset, then refresh.'
        field('offline').hidden = false
        offset = 0
        span.checked = false
        return
      }
      if (!response.ok) throw new Error()
      const snapshot = await response.json()
      if (job.aborted) return
      data = snapshot
      if (editorURL && (location.protocol === 'https:' ? data.remoteEditor : data.localEditor)) {
        editor.href = editorURL
        editor.hidden = false
      }
      if (data.setup) {
        setup.hidden = false
        setup.after(plan)
        status.textContent = ''
        return
      }
      draw()
      status.textContent = ''
      body.hidden = false
      mark(sections[0])
      if (pending.destination) jumpTo(pending.destination)
      else if ((previous === month || previous === span) && document.activeElement === document.body) {
        previous.focus({ preventScroll: true })
      }
    } catch {
      if (job.aborted) return
      clear({ keepPlan })
      offset = 0
      length = 1
      status.textContent = 'Couldn’t verify the full household in Sure. Check access, selected accounts and USD amounts, then refresh for this month.'
      field('offline').hidden = false
    } finally {
      if (controller.signal === job) {
        refresh.disabled = false
        pending = null
        if (keepPlan && !field('offline').hidden) {
          field('offline').hidden = true
          setup.after(plan)
        }
      }
    }
  }

  refresh.onclick = () => load(offset, span.checked, body.hidden ? tab : undefined)
  for (const button of nav.children) button.onclick = () => go(button.dataset.target)
  month.onchange = span.onchange = () => load(Number(month.value), span.checked)
  filter.onchange = search.oninput = quickFilters
  kind.onchange = when.onchange = () => transactions()
  field('clear').onclick = openRows()
  field('more').onclick = () => transactions(true)
  field('limit-check').onclick = checkLimit
  field('limit-clear').onclick = clearLimit
  limitAmount.oninput = limitCategory.onchange = () => limitResult.replaceChildren()
  limitPanel.ontoggle = () => { if (!limitPanel.open) clearLimit() }
  field('compare').onclick = compare
  field('reset').onclick = ledger.onchange = resetStatement
  statement.querySelector('summary').onclick = prepareStatement
  statement.oninput = () => result.replaceChildren()
  statement.ontoggle = () => { if (!statement.open) resetStatement() }
  if (examples) field('example').onclick = () => {
    const example = examples[length === 2 ? months : offset][ledger.value]
    resetStatement()
    for (const key of ['start', 'end', 'opening', 'closing', 'lines']) field(key).value = example[key]
  }
  signal.addEventListener('abort', () => clear(), { once: true })
  return {
    show(active, destination) {
      if (!active && panel.hidden) return
      tab = destination
      panel.hidden = !active
      if (!active) return clear()
      field('title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
      if (!body.hidden) return jumpTo(destination)
      if (destination !== 'retirement') {
        // Follow the newest shortcut without starting a second ledger read.
        if (pending) pending.destination = destination
        // Keep the standalone draft on the first trip to the household.
        else if (setup.hidden) return load(0, false, destination, { keepPlan: plan.open })
        return
      }
      // Opening the standalone planner must never request household balances.
      if (!setup.hidden) {
        plan.open = true
        return focus(plan.querySelector('summary'))
      }
      // Back can interrupt a read or return from a failed one. Restore the
      // planner's own controls and keep the draft in either case.
      clear({ keepPlan: plan.open })
      planDate ??= new Date().toLocaleDateString('sv-SE')
      field('source').textContent = 'In this tab only'
      refresh.hidden = true
      field('summary').hidden = false
      setup.after(plan)
      plan.open = true
      plan.querySelector('summary').focus({ preventScroll: true })
    },
  }
}
