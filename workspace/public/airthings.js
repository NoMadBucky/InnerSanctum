const hour = 3_600_000
const stamp = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format
const clock = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format
const metrics = [
  ['co2', 'Carbon dioxide', 'ppm'], ['temperature', 'Temperature', '°F'],
  ['humidity', 'Humidity', '%'], ['voc', 'Total VOCs', 'ppb'],
  ['radon', 'Radon · 24 h', 'pCi/L'], ['radonLong', 'Radon · long term', 'pCi/L'], ['pressure', 'Pressure', 'hPa'],
]

export function airValue(key, number, units = metrics.find(metric => metric[0] === key)?.[2]) {
  if (!Number.isFinite(number)) return '—'
  if (units === 'pCi/L') return `${(number / 37).toFixed(2)} pCi/L`
  if (key === 'temperature') return `${(number * 1.8 + 32).toFixed(1)} °F`
  return `${Number(number.toFixed(key === 'humidity' ? 2 : 1))} ${units}`
}

// A temperature difference uses only the scale factor. Humidity changes
// are percentage points, never a percentage of the previous humidity.
export function airChange(key, stats) {
  if (!Number.isFinite(stats?.from) || !Number.isFinite(stats?.to)) return
  const delta = (stats.to - stats.from) * (key === 'temperature' ? 1.8 : 1)
  const amount = Number(Math.abs(delta).toFixed(key === 'humidity' ? 2 : 1))
  const units = key === 'humidity' ? (amount === 1 ? 'point' : 'points') : metrics.find(m => m[0] === key)?.[2]
  if (!amount) return 'unchanged'
  return `${delta > 0 ? 'up' : 'down'} ${amount} ${units}`
}

function comparisonView(element, snapshot, [key, name]) {
  const { comparison, stale, error, rows } = snapshot
  const panel = element('div')
  panel.className = 'air-comparison'
  if (key === 'radon' || key === 'radonLong') {
    panel.append(element('small', `The monitor updates this ${key === 'radon' ? 'rolling 24-hour' : 'long-term'} average hourly. The chart can show several reads of the same average.`))
    return panel
  }
  const stats = comparison?.metrics?.[key]
  if (!stats) return panel
  const change = airChange(key, stats)
  const current = Number.isFinite(rows.at(-1)?.[key])
  const reason = stale || error ? 'Waiting for a fresh monitor reading.'
    : !current ? 'The latest reading has no value for this measurement.'
      : !change ? 'Need 10 of 12 readings in each hour, with no consecutive gaps.' : ''
  const summary = element('div')
  summary.append(element('b', 'Hourly medians'), element('span', reason ? 'Comparison paused' : `${key === 'co2' ? 'CO₂' : name} ${change}`))
  panel.append(summary)
  const intervals = element('div')
  intervals.className = 'air-intervals'
  for (const [title, end, count, value] of [
    ['Previous hour', comparison.end - hour, stats.previous, stats.from],
    ['Last hour', comparison.end, stats.recent, stats.to],
  ]) {
    const block = element('div')
    block.append(element('small', `${title} · ${count}/12`))
    if (!reason) block.append(element('b', airValue(key, value)))
    block.append(element('small', `Ending ${clock(end)}`))
    intervals.append(block)
  }
  panel.append(intervals)
  if (reason) panel.append(element('small', reason))
  return panel
}

function connected(previous, row) {
  return previous && row.time - previous.time <= 8 * 60_000 &&
    Math.floor(row.time / 300_000) - Math.floor(previous.time / 300_000) <= 1
}

function gaps(samples, key) {
  let breaks = 0, longest = 0, previous
  for (const row of samples) {
    if (!Number.isFinite(row[key])) continue
    const last = previous
    previous = row
    if (!last || connected(last, row)) continue
    breaks++
    longest = Math.max(longest, Math.round((row.time - last.time) / 60_000))
  }
  if (!breaks) return ''
  const duration = longest < 60 ? `${longest} min` : `${Math.floor(longest / 60)} h ${longest % 60} min`
  return `${breaks} ${breaks === 1 ? 'gap' : 'gaps'} between readings · Longest ${duration}`
}

function plot(svg, rows, key, start, end, values) {
  svg.replaceChildren()
  const min = Math.min(...values), max = Math.max(...values)
  const x = time => 5 + 590 * (time - start) / (end - start)
  const y = v => max === min ? 58 : 106 - 96 * (v - min) / (max - min)
  function add(name, attrs) {
    const node = document.createElementNS(svg.namespaceURI, name)
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
    svg.append(node)
    return node
  }
  add('path', { d: 'M5 10H595 M5 58H595 M5 106H595', stroke: '#ffffff33' })
  if (end - start === 2 * hour) {
    add('rect', { x: 300, y: 10, width: 295, height: 96, fill: '#b5f9e214' })
    add('line', { x1: 300, x2: 300, y1: 4, y2: 112, stroke: '#ffdc9c99', 'stroke-dasharray': '5 5' })
  }
  let d = '', last
  for (const row of rows) {
    if (!Number.isFinite(row[key])) { last = null; continue }
    // Show actual gaps, including times the Mac was asleep. A very short
    // horizontal segment keeps an isolated reading visible between gaps.
    const point = `${x(row.time).toFixed(1)} ${y(row[key]).toFixed(1)}`
    d += connected(last, row) ? `L${point}` : `M${point}h.1`
    last = row
  }
  add('path', { d, fill: 'none', stroke: '#8be3ce', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  const marker = add('circle', { r: 5, fill: '#ffcf86' })
  return row => {
    marker.toggleAttribute('hidden', !Number.isFinite(row[key]))
    marker.setAttribute('cx', x(row.time))
    if (Number.isFinite(row[key])) marker.setAttribute('cy', y(row[key]))
  }
}

export function bindIndoorAir({ element, icon, request, signal }) {
  const dialog = element('dialog')
  dialog.id = 'indoor-air'
  dialog.setAttribute('aria-label', 'Indoor air')
  document.getElementById('workspace').append(dialog)
  document.getElementById('house-air').onclick = () => open()
  let controller, timer
  function close() {
    controller?.abort()
    controller = undefined
    clearTimeout(timer)
    dialog.close()
    dialog.replaceChildren()
  }
  signal.addEventListener('abort', close, { once: true })
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })
  dialog.onclose = () => { if (!dialog.open) close() }

  function open(metricKey = 'co2', compare = false) {
    if (signal.aborted || dialog.open || document.hidden) return
    controller = new AbortController()
    const active = controller.signal
    const top = element('div'), done = element('button'), heading = element('div')
    top.className = 'dialog-top'
    heading.append(element('small', 'HOME  /  AIRTHINGS WAVE PLUS'), element('h2', 'Indoor air'))
    done.setAttribute('aria-label', 'Close indoor air')
    done.append(icon('close'))
    done.onclick = close
    top.append(heading, done)
    const body = element('div'), tools = element('div'), status = element('p', 'Reading local history…')
    const refresh = element('button', 'Refresh'), grid = element('div'), chart = element('div')
    body.className = 'air-body'
    tools.className = 'air-tools'
    grid.className = 'air-grid'
    chart.className = 'air-chart'
    status.role = 'status'
    tools.append(status, refresh)
    const title = element('strong'), period = element('select'), range = element('small'), label = element('output')
    const comparison = element('section'), gap = element('small')
    comparison.setAttribute('aria-label', 'How the readings changed')
    comparison.setAttribute('aria-live', 'polite')
    gap.className = 'air-gaps'
    period.setAttribute('aria-label', 'History period')
    for (const [name, hours] of [['1 hour', 1], ['2 hours', 2], ['24 hours', 24], ['7 days', 168]]) period.append(new Option(name, hours))
    period.value = compare ? '2' : '24'
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 600 116')
    svg.setAttribute('aria-hidden', 'true')
    const axis = element('div')
    axis.className = 'air-axis'
    const cursor = element('input')
    cursor.type = 'range'
    cursor.min = 0
    cursor.setAttribute('aria-label', 'Saved air reading')
    const line = element('div')
    line.append(title, period)
    chart.append(line, comparison, range, svg, axis, cursor, label, gap)
    grid.hidden = chart.hidden = true
    body.append(tools, grid, chart,
      element('p', 'Choose a measurement to see its history. Cards show the last read. Hourly medians compare two sets of 12 completed five-minute intervals. The chart leaves missing readings blank.'),
      element('p', 'The Mac checks every 5 minutes while awake and keeps 7 days. Radon averages update hourly.'),
      element('p', 'This monitor measures carbon dioxide (CO₂). It cannot detect carbon monoxide (CO) or particulates. Use a dedicated CO alarm.'))
    dialog.append(top, body)
    let snapshot, chosen = metrics.find(([key]) => key === metricKey) ?? metrics[0], selectedTime
    let reveal = compare
    const cards = metrics.map(metric => {
      const button = element('button')
      button.onclick = () => { chosen = metric; selectedTime = undefined; display() }
      grid.append(button)
      return button
    })
    function display() {
      const { rows, checked, stale, error } = snapshot
      const latest = rows.at(-1)
      const message = error === 'permission' ? 'Allow Bluetooth for Inner Sanctum Air on the Mac.' :
        error === 'bluetooth' ? 'Bluetooth is off on the Mac.' : error === 'storage' ? 'Check storage on the Mac.' :
        error ? 'Couldn’t read the monitor. Check Bluetooth range from the Mac.' : ''
      status.textContent = [message, latest ? `${stale ? 'Previous reading' : 'Read by Mac'} · ${stamp(latest.time)}` :
        'Waiting for the first reading.'].filter(Boolean).join(' ')
      status.classList.toggle('air-old', stale)
      grid.hidden = chart.hidden = !latest
      if (!latest) return
      for (const [i, metric] of metrics.entries()) {
        const [key, name, unit] = metric
        const number = latest[key]
        cards[i].setAttribute('aria-pressed', String(chosen === metric))
        cards[i].replaceChildren(element('small', name), element('strong', airValue(key, number, unit)))
        if (Number.isFinite(number) && unit === 'pCi/L') cards[i].append(element('small', `${number} Bq/m³`))
      }
      const [key, name, unit] = chosen
      title.textContent = name
      const aligned = period.value === '2' && snapshot.comparison
      const end = aligned ? snapshot.comparison.end : checked
      const start = end - Number(period.value) * hour
      const samples = rows.filter(row => row.time >= start && (!aligned || row.time < end))
      const view = comparisonView(element, snapshot, chosen)
      if (view.textContent !== comparison.textContent) comparison.replaceChildren(view)
      if (reveal) {
        reveal = false
        if (comparison.getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom) {
          dialog.scrollTop += chart.getBoundingClientRect().top - top.getBoundingClientRect().bottom
        }
      }
      gap.textContent = gaps(samples, key)
      const values = samples.map(row => row[key]).filter(Number.isFinite)
      range.textContent = values.length ? `Low ${airValue(key, Math.min(...values), unit)} · High ${airValue(key, Math.max(...values), unit)} · ${values.length} ${values.length === 1 ? 'reading' : 'readings'}` :
        'No readings for this period.'
      svg.toggleAttribute('hidden', !values.length)
      axis.hidden = label.hidden = !values.length
      cursor.hidden = !values.length || samples.length < 2
      if (!values.length) {
        svg.replaceChildren()
        svg.onpointerdown = svg.onpointermove = cursor.oninput = null
        label.textContent = ''
        return
      }
      const mark = plot(svg, samples, key, start, end, values)
      axis.replaceChildren(element('small', stamp(start)), element('small', stamp(end)))
      cursor.max = samples.length - 1
      const saved = samples.findIndex(row => row.time === selectedTime)
      cursor.value = saved < 0 ? samples.length - 1 : saved
      function inspect() {
        const index = cursor.valueAsNumber
        const sample = samples[index]
        selectedTime = index === samples.length - 1 ? undefined : sample.time
        label.textContent = `${stamp(sample.time)} · ${airValue(key, sample[key], unit)}`
        cursor.setAttribute('aria-valuetext', label.textContent)
        mark(sample)
      }
      // The graph spans real elapsed time, including gaps. The slider steps
      // through saved samples so every point is accessible with the keyboard.
      function seek(event) {
        const rect = svg.getBoundingClientRect()
        const target = start + ((event.clientX - rect.left) * 600 / rect.width - 5) / 590 * (end - start)
        let nearest = 0
        for (let i = 1; i < samples.length; i++) {
          if (Math.abs(samples[i].time - target) < Math.abs(samples[nearest].time - target)) nearest = i
        }
        cursor.value = nearest
        inspect()
      }
      svg.onpointerdown = event => { svg.setPointerCapture(event.pointerId); seek(event) }
      svg.onpointermove = event => { if (svg.hasPointerCapture(event.pointerId)) seek(event) }
      cursor.oninput = inspect
      inspect()
    }
    period.onchange = () => { selectedTime = undefined; display() }
    async function load() {
      clearTimeout(timer)
      refresh.disabled = true
      try {
        const response = await request('/indoor-air', {}, active)
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (active.aborted) return
        snapshot = result
        display()
      } catch {
        if (active.aborted) return
        status.textContent = 'Indoor air history unavailable. Check the reader on the Mac.'
        grid.hidden = chart.hidden = true
      } finally {
        refresh.disabled = false
        if (!active.aborted) timer = setTimeout(load, 60_000)
      }
    }
    refresh.onclick = load
    dialog.showModal()
    dialog.scrollTop = 0
    load()
  }
  return { open, close }
}
