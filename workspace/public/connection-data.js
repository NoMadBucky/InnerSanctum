export function metrics(element, pairs) {
  const list = element('dl')
  list.className = 'connection-metrics'
  for (const [label, value] of pairs) {
    const pair = element('div')
    pair.append(element('dt', label), element('dd', String(value)))
    list.append(pair)
  }
  return list
}

export function statusBadge(element, label, state) {
  const badge = element('span', label)
  badge.className = 'connection-status'
  badge.dataset.state = state
  return badge
}

export function dataTable(element, title, columns, rows) {
  const region = element('div')
  region.className = 'connection-table'
  region.tabIndex = 0
  region.role = 'region'
  region.setAttribute('aria-label', title)
  const table = element('table')
  const head = table.createTHead().insertRow()
  for (const label of columns) {
    const column = element('th', label)
    column.scope = 'col'
    head.append(column)
  }
  const body = table.createTBody()
  for (const values of rows) {
    const row = body.insertRow()
    values.forEach((value, index) => {
      const cell = element(index === 0 ? 'th' : 'td')
      if (index === 0) cell.scope = 'row'
      cell.append(value)
      row.append(cell)
    })
  }
  region.append(table)
  return region
}
