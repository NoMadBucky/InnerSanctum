const weatherClock = options => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', ...options }).format
const tick = weatherClock({ hour: 'numeric' })
const hourLabel = weatherClock({ weekday: 'short', hour: 'numeric', timeZoneName: 'short' })
const checkedAt = weatherClock({ weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
const unit = (n, suffix) => Number.isFinite(n) ? `${n}${suffix}` : '—'

function svg(tag, attributes, text = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  node.textContent = text
  return node
}

// Share the axes across locations so a change of property preserves scale.
function axis(rows, field) {
  const values = rows.map(row => row[field]).filter(Number.isFinite)
  if (!values.length) return
  const low = Math.min(...values), high = Math.max(...values)
  const step = [2, 5, 10, 20, 50, 100].find(n => Math.ceil(high / n) - Math.floor(low / n) <= 4)
  const start = (Math.round((low + high) / (2 * step)) - 2) * step
  return { labels: Array.from({ length: 5 }, (_, i) => start + i * step), y: n => 143 - (n - start) * 31 / step }
}

const width = 704
const x = i => 76 + i * 24
function drawWeather(chart, rows, axes, index) {
  chart.replaceChildren()
  for (let i = 0; i <= 4; i++) {
    const y = 143 - i * 31
    chart.append(svg('path', { d: `M64 ${y}H640`, stroke: '#ffffff29', 'stroke-width': 1 }))
    if (axes.temperature) chart.append(svg('text', { x: 57, y: y + 5, 'text-anchor': 'end', fill: '#ffcf86' }, `${axes.temperature.labels[i]}°`))
    if (axes.pressure && i % 2 === 0) chart.append(svg('text', { x: 647, y: y + 5, fill: '#83e8ce' }, axes.pressure.labels[i]))
  }
  rows.forEach((row, i) => {
    const height = row.chance * 1.24
    chart.append(svg('rect', { x: x(i) - 7, y: 143 - height, width: 14, height, fill: '#66c7ff70', rx: 2 }),
      svg('path', { d: `M${x(i)} 0v${i % 3 ? 5 : 11}`, stroke: '#e7f4ed99' }))
    if (!(i % 3)) chart.append(svg('text', { x: x(i), y: 169, 'text-anchor': 'middle', fill: '#e8f2f3' }, tick(row.time)))
  })
  chart.append(svg('path', { d: `M${x(index)} 7V147`, stroke: 'white', 'stroke-width': 1.5 }))
  for (const [field, color] of [['pressure', '#83e8ce'], ['temperature', '#ffc572']]) {
    if (!axes[field]) continue
    const { y } = axes[field]
    let d = '', command = 'M'
    rows.forEach((row, i) => {
      if (row[field] === null) { command = 'M'; return }
      d += `${command}${x(i)} ${y(row[field])}`
      command = 'L'
    })
    chart.append(svg('path', { d, stroke: color, 'stroke-width': 3 }))
    if (rows[index][field] !== null) chart.append(svg('circle', { cx: x(index), cy: y(rows[index][field]), r: 5, fill: color, stroke: '#17383c' }))
  }
}

export function conditions({ element, data, request, signal, onChange }) {
  const panel = element('div'), dial = element('div'), current = element('div')
  panel.className = 'system-weather'
  dial.className = 'weather-dial'
  const summary = element('small', data.weather ? 'Checking weather…' : 'Weather unavailable')
  const picker = element('div'), readout = element('div'), details = element('div')
  picker.className = 'weather-picker'
  readout.className = 'weather-readout'
  const chart = svg('svg', { viewBox: `0 0 ${width} 181`, 'aria-hidden': 'true' })
  const cursor = element('input')
  cursor.type = 'range'
  cursor.min = 0
  cursor.value = 0
  cursor.setAttribute('aria-label', 'Weather hour')
  const legend = element('small'), comparison = element('small'), credit = element('small')
  const provider = element('a', 'Open-Meteo')
  provider.href = 'https://open-meteo.com/'
  provider.rel = 'noopener noreferrer'
  provider.target = '_blank'
  const status = element('small')
  status.role = 'status'
  const refresh = element('button', 'Refresh weather')
  refresh.className = 'text-button'
  refresh.hidden = !data.weather || !!data.demo
  const air = element('button', 'Indoor air · Wave Plus')
  air.className = 'text-button'
  air.id = 'house-air'
  air.setAttribute('aria-haspopup', 'dialog')
  const names = { house: data.places.house.name, cabin: 'Cabin' }
  const buttons = {}
  let selected = 'house', selectedTime, snapshot, axes, timer, job, visible = false, failed = false
  const other = () => selected === 'house' ? 'cabin' : 'house'
  function plot() {
    const { hours } = snapshot[selected]
    const index = cursor.valueAsNumber
    const row = hours[index]
    if (!row) return
    selectedTime = index ? row.time : undefined
    const parts = [hourLabel(row.time), unit(row.temperature, '°F'), unit(row.chance, '% precip.'), unit(row.pressure, ' hPa')]
    cursor.setAttribute('aria-valuetext', parts.join(' · '))
    readout.replaceChildren(...parts.map((part, i) => element(i ? 'span' : 'strong', part)))
    const match = snapshot[other()].hours.find(item => item.time === row.time)
    const previous = match && snapshot[other()].previousForecast ? ' · Previous forecast' : ''
    comparison.textContent = `${names[other()]} at this hour · ${match ? `${unit(match.temperature, '°F')} · ${unit(match.chance, '% precip.')} · ${unit(match.pressure, ' hPa')}${previous}` : 'Forecast unavailable'}`
    drawWeather(chart, hours, axes, index)
  }
  function choose(key) {
    selected = key
    air.hidden = key !== 'house'
    for (const [name, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(name === key))
    const { observed, station, airport, area, hours, forecastAt, previousForecast } = snapshot[key]
    const source = data.demo ? 'Sample readings' : `NWS · ${airport} (${station})`
    details.replaceChildren(element('strong', source))
    if (observed) {
      const o = observed
      const direction = o.wind && o.direction != null ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(o.direction / 45) % 8] : ''
      details.append(element('small', [o.stale ? 'Previous reading' : 'Observed', checkedAt(o.time), o.description].filter(Boolean).join(' · ')))
      const row = element('div')
      row.className = 'weather-metrics'
      for (const [title, value] of [['Humidity', unit(o.humidity, '%')], ['Wind', `${direction} ${unit(o.wind, ' mph')}`.trim()], ['Dew point', unit(o.dewpoint, '°F')]]) {
        const block = element('div')
        block.append(element('small', title), element('strong', value))
        row.append(block)
      }
      details.append(row)
    } else details.append(element('small', 'Station observation unavailable.'))
    if (!hours.length) {
      dial.replaceChildren(element('p', `Hourly forecast unavailable for ${area}.`))
      return
    }
    legend.textContent = `${area} · Hourly forecast${previousForecast ? ' · Previous forecast' : ''}`
    cursor.max = hours.length - 1
    cursor.value = Math.max(0, hours.findIndex(row => row.time === selectedTime))
    if (data.demo) credit.textContent = 'Simulated forecast · Sample day'
    else credit.replaceChildren('Forecast: ', provider, ` · Retrieved ${checkedAt(forecastAt)}`)
    dial.replaceChildren(legend, readout, chart, cursor, comparison, credit)
    plot()
  }
  for (const [key, name] of Object.entries(names)) {
    const button = element('button')
    button.append(element('span', name), element('strong', '—'), element('small'))
    button.disabled = true
    button.onclick = () => choose(key)
    buttons[key] = button
    picker.append(button)
  }
  function display(result) {
    snapshot = result
    const summaries = []
    for (const [key, button] of Object.entries(buttons)) {
      const { observed, area } = result[key]
      const reading = unit(observed?.temperature, '°F')
      button.disabled = false
      button.querySelector('strong').textContent = reading
      button.querySelector('small').textContent = `${area}${observed?.stale ? ' · Previous' : ''}`
      summaries.push(`${key === 'house' ? 'House' : 'Cabin'} ${reading}${observed?.stale ? ' (old)' : ''}`)
    }
    summary.textContent = data.demo ? 'House & cabin · Demo' : summaries.join(' · ')
    const rows = [...result.house.hours, ...result.cabin.hours]
    axes = { temperature: axis(rows, 'temperature'), pressure: axis(rows, 'pressure') }
    choose(selected)
    status.textContent = data.demo ? 'Simulated weather' : `Checked ${checkedAt(result.checked)} · Outdoor weather`
  }
  async function load() {
    if (job || !visible || !data.weather) return
    const controller = new AbortController()
    job = controller
    refresh.disabled = true
    status.textContent = 'Checking weather…'
    try {
      const response = await request('/weather', {}, controller.signal)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (!controller.signal.aborted) {
        display(result)
        failed = false
      }
    } catch {
      if (controller.signal.aborted) return
      failed = true
      summary.textContent = snapshot ? 'Previous weather' : 'Weather unavailable'
      status.textContent = snapshot ? `Refresh failed · Showing previous readings from ${checkedAt(snapshot.checked)}` : 'Weather unavailable. Try refreshing.'
      if (!snapshot) dial.replaceChildren(element('p', 'Hourly forecast unavailable.'))
    } finally {
      if (controller === job) {
        job = undefined
        refresh.disabled = false
        timer = setTimeout(load, 5 * 60_000)
        onChange?.()
      }
    }
  }
  function show(home) {
    const active = home && !document.hidden && !signal.aborted
    if (visible === active) return
    visible = active
    if (active) load()
    else {
      clearTimeout(timer)
      job?.abort()
      job = undefined
    }
  }
  document.addEventListener('visibilitychange', () => show(!panel.parentElement?.hidden), { signal })
  signal.addEventListener('abort', () => show(false))
  refresh.onclick = () => { clearTimeout(timer); load() }
  cursor.oninput = plot
  function seek(event) {
    const rect = chart.getBoundingClientRect()
    cursor.value = Math.round(((event.clientX - rect.left) * width / rect.width - x(0)) / 24)
    plot()
  }
  chart.onpointerdown = event => { chart.setPointerCapture(event.pointerId); seek(event) }
  chart.onpointermove = event => { if (chart.hasPointerCapture(event.pointerId)) seek(event) }
  dial.append(element('p', data.weather ? 'Checking hourly forecast…' : 'Weather source unavailable.'))
  current.append(picker, details, status, refresh)
  if (data.airthings) current.append(air)
  panel.append(dial, current)
  return {
    panel, summary, show,
    house: () => ({ observed: snapshot?.house.observed, station: snapshot?.house.station, failed, checked: snapshot?.checked }),
    selectHouse() { if (snapshot) choose('house') },
  }
}
