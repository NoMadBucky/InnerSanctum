const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dollars = cents => money.format(cents / 100)
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dated = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const types = {
  depository: 'Bank', credit_card: 'Credit card', investment: 'Investment', crypto: 'Crypto',
  property: 'Property', vehicle: 'Vehicle', loan: 'Loan', other_asset: 'Other asset', other_liability: 'Other debt',
}
const movements = { transfer: 'Transfer', loan: 'Loan payment', card: 'Card payment',
  contribution: 'Investment contribution', investment: 'Investment activity' }
const category = row => movements[row.group] || row.category || 'Uncategorized'
const needsReview = row => !movements[row.group] && !row.category

export function bindFinance({ element, request, signal, months = 12 }) {
  const panel = document.getElementById('finance')
  const field = name => panel.querySelector(`#finance-${name}`)
  const body = field('body'), status = field('status'), refresh = field('refresh')
  const search = field('search'), filter = field('account'), kind = field('kind'), month = field('month')
  let data, controller, offset = 0, limit

  function clear() {
    controller?.abort()
    data = null
    body.hidden = true
    for (const name of ['worth', 'checked', 'accounts', 'month', 'period', 'cash', 'categories', 'account', 'rows', 'count']) {
      field(name).replaceChildren()
    }
    search.value = kind.value = status.textContent = ''
    kind.options[1].textContent = 'Uncategorized'
  }

  function totals(name, items) {
    for (const [title, amount] of items) {
      const group = element('div')
      group.append(element('dt', title), element('dd', dollars(amount)))
      field(name).append(group)
    }
  }

  function accounts() {
    filter.add(new Option('All accounts', ''))
    for (const liability of [false, true]) {
      const list = element('ul')
      data.accounts.forEach((account, index) => {
        if (account.liability !== liability) return
        filter.add(new Option(account.name, index))
        const row = element('li'), label = element('div', account.name)
        const date = account.through ? `Through ${dated.format(Date.parse(account.through))}` : 'Coverage unknown'
        label.append(element('small', `${types[account.type] ?? 'Account'} · ${date}`))
        row.append(label, element('strong', dollars(account.balance)))
        list.append(row)
      })
      if (list.childElementCount) field('accounts').append(element('h3', liability ? 'Liabilities' : 'Assets'), list)
    }
  }

  function breakdown() {
    const groups = new Map()
    for (const row of data.transactions) {
      if (row.group !== 'spending') continue
      const name = category(row)
      groups.set(name, (groups.get(name) ?? 0) - row.amount)
    }
    const list = field('categories')
    if (!groups.size) list.textContent = 'No spending recorded this month.'
    for (const [name, total] of [...groups].sort((a, b) => b[1] - a[1])) {
      const item = element('div'), bar = element('meter')
      bar.max = data.spending
      bar.value = total
      bar.setAttribute('aria-hidden', 'true')
      item.append(element('span', name), bar, element('strong', dollars(total)))
      list.append(item)
    }
  }

  function matches(row) {
    if (filter.value && Number(filter.value) !== row.account) return false
    const query = search.value.trim().toLowerCase()
    if (query && !`${row.name} ${category(row)}`.toLowerCase().includes(query)) return false
    switch (kind.value) {
      case '': return true
      case 'review': return needsReview(row)
      case 'transfers': return ['transfer', 'loan', 'card'].includes(row.group)
      case 'investments': return ['investment', 'contribution'].includes(row.group)
        || ['investment', 'crypto'].includes(data.accounts[row.account].type)
      default: return kind.value === row.group
    }
  }

  function transactions(more = false) {
    if (!data) return
    const rows = data.transactions.filter(matches)
    const list = field('rows')
    if (!more) {
      list.replaceChildren()
      limit = 0
    }
    for (const row of rows.slice(limit, limit + 25)) {
      const item = element('li'), who = element('div', row.name), amount = element('strong', dollars(row.amount))
      who.append(element('small', data.accounts[row.account].name))
      const type = element('span', category(row))
      if (needsReview(row)) type.className = 'uncategorized'
      if (row.group === 'income') amount.className = 'income'
      item.append(element('time', day.format(Date.parse(row.date))), who, type, amount)
      list.append(item)
    }
    limit = list.childElementCount
    field('more').hidden = limit >= rows.length
    field('count').textContent = !data.transactions.length ? 'No transactions recorded this month.'
      : !rows.length ? 'No transactions match these filters.'
      : `Showing ${limit} of ${rows.length} · ${month.options[month.selectedIndex].text} · Filters apply to this list only.`
  }

  function draw() {
    totals('worth', [['Net worth', data.netWorth], ['Assets', data.assets], ['Liabilities', data.liabilities]])
    const stamp = new Date(data.checked).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    field('checked').textContent = `Current balances · Read ${stamp}`
    accounts()
    const date = new Date(data.start)
    date.setUTCMonth(date.getUTCMonth() + offset)
    for (let i = 0; i < months; i++) {
      month.add(new Option(monthName.format(date), i))
      date.setUTCMonth(date.getUTCMonth() - 1)
    }
    month.value = String(offset)
    field('period').textContent = `${day.format(Date.parse(data.start))} – ${dated.format(Date.parse(data.end))} · All selected accounts`
    totals('cash', [['Income', data.income], ['Spending', data.spending], ['Difference', data.income - data.spending]])
    breakdown()
    kind.options[1].textContent = `Uncategorized (${data.transactions.filter(needsReview).length})`
    transactions()
  }

  async function load(selected) {
    clear()
    offset = selected
    controller = new AbortController()
    const { signal: job } = controller
    status.textContent = 'Reading household accounts…'
    refresh.disabled = true
    try {
      const response = await request('/finance', { month: offset }, job)
      if (!response.ok) throw new Error()
      const snapshot = await response.json()
      if (job.aborted) return
      data = snapshot
      draw()
      status.textContent = ''
      body.hidden = false
    } catch {
      if (job.aborted) return
      clear()
      offset = 0
      status.textContent = 'Couldn’t verify the full household in Sure. Check access, selected accounts and USD amounts, then refresh for this month.'
    } finally {
      if (controller.signal === job) refresh.disabled = false
    }
  }

  refresh.onclick = () => load(offset)
  month.onchange = () => load(Number(month.value))
  filter.onchange = kind.onchange = search.oninput = () => transactions()
  field('more').onclick = () => transactions(true)
  signal.addEventListener('abort', clear, { once: true })
  return {
    show(active) {
      if (panel.hidden === !active) return
      panel.hidden = !active
      if (active) load(0)
      else clear()
    },
  }
}
