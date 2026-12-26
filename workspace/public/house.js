import { airChange, airValue } from './airthings.js'

const stamp = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format
const dated = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago',
}).format
const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago' }).format

// The gateway supplies hints, never identities or command destinations. Display
// only the family and a count. A device name can also be the owner's name.
const families = [
  [/^google[- ]home(?:[- ](?:mini|max))?$/i, 'Google Home', 'Google Cast', 'Check speaker volume and availability.'],
  [/^(?:google[- ])?nest[- ]hub(?:[- ]max)?$|^fuchsia-[a-f0-9-]+$/i, 'Possible smart display', 'Confirm model', 'Match the display to a Cast receiver.'],
  [/^hdhr-[a-f0-9]+$|^hdhomerun\b/i, 'HDHomeRun', 'Local option', 'Check tuner availability and signal quality.'],
  [/^aura[- ]\w+$/i, 'Possible Aura frame', 'Vendor app', 'Network status only. Keep photos and schedules private.'],
  [/^nest[- ]hello(?:[- ]|$)/i, 'Nest Hello', 'Google account', 'Review doorbell events separately from camera access.'],
  [/^nest[- ]connect(?:[- ]|$)/i, 'Nest Connect', 'Bridge', 'Network status does not indicate lock state.'],
  [/^typhur\b.*air fryer/i, 'Typhur air fryer', 'Vendor app', 'Keep heat and start controls on the appliance.'],
  [/^oasis[- ](?:mini|side|table|control)\b|^ST\d{9}$/i, 'Possible Oasis table', 'Confirm model', 'Compare the label in Oasis Control before binding a table.'],
  [/^wemo(?:[- ]|$)/i, 'WeMo', 'Confirm model', 'Identify the connected load before considering controls.'],
]

export function gatewayHints(devices) {
  const counts = new Map()
  for (const device of devices) {
    if (device.status !== 'on') continue
    const names = [device.name, device.address?.split(/\s*\/\s*/)[1]]
    const family = families.find(([pattern]) => names.some(name => name && pattern.test(name.trim())))
    if (family) counts.set(family, (counts.get(family) ?? 0) + 1)
  }
  return families.filter(family => counts.has(family)).map(family => {
    const [, name, path, note] = family
    return { name, path, note, count: counts.get(family) }
  })
}

function assistantCard(card, element, icon, request) {
  card.id = 'home-assistant'
  card.tabIndex = -1
  card.role = 'group'
  card.setAttribute('aria-label', 'Home Assistant Green')
  const heading = element('div'), status = element('small'), links = element('div'), network = element('small')
  const remote = location.protocol === 'https:'
  let expiry, checking
  const refresh = element('button', 'Refresh')
  refresh.type = 'button'
  refresh.setAttribute('aria-label', 'Refresh Home Assistant')
  refresh.prepend(icon('reload'))
  heading.className = 'house-heading'
  heading.append(element('strong', 'Home Assistant Green'), refresh)
  status.role = 'status'
  links.className = 'assistant-links'
  network.className = 'assistant-network'
  card.append(heading, status, network, links)

  function clear() {
    clearTimeout(expiry)
    checking?.abort()
    refresh.onclick = null
    refresh.disabled = false
    status.textContent = network.textContent = ''
    status.classList.remove('previous')
    links.replaceChildren()
  }
  function offerLinks(job) {
    network.textContent = 'Tailscale · Home network unconfirmed'
    const confirm = element('button', 'I’m on home Wi-Fi · Show links')
    confirm.type = 'button'
    const warning = element('small', 'On other networks, these HTTP links could open the wrong device.')
    warning.id = 'assistant-wifi-warning'
    confirm.setAttribute('aria-describedby', warning.id)
    confirm.onclick = () => check(job, true)
    links.replaceChildren(warning, confirm)
  }
  async function check(job, homeWifi = false) {
    if (job.aborted || refresh.disabled) return
    clear()
    checking = new AbortController()
    const active = AbortSignal.any([job, checking.signal])
    refresh.disabled = true
    status.textContent = 'Checking the Green…'
    network.textContent = remote ? 'Private Tailscale' : 'This Mac · Localhost'
    function changed() {
      if (active.aborted) return
      clear()
      network.textContent = 'Tailscale · Network changed. Refresh to check again.'
      refresh.onclick = () => check(job)
    }
    if (remote) {
      window.addEventListener('offline', changed, { signal: active })
      window.addEventListener('online', changed, { signal: active })
      // Ignore changes in estimated throughput. Some browsers also expose
      // the transport (e.g. Wi-Fi → cellular), but never the Wi-Fi name.
      const transport = navigator.connection?.type
      navigator.connection?.addEventListener?.('change', () => {
        if (navigator.connection.type !== transport) changed()
      }, { signal: active })
    }
    try {
      const fields = { action: 'status' }
      if (homeWifi) fields.homeWifi = true
      const response = await request('/home-assistant', fields, active)
      if (response.status === 404) {
        if (!active.aborted) status.textContent = 'Connection changed. Reopen Inner Sanctum.'
        return
      }
      if (!response.ok) throw new Error()
      const { checked, version, address, path } = await response.json()
      if (active.aborted) return
      status.textContent = `Reached ${dated(checked)} · Core ${version}`
      if (remote) {
        if (homeWifi) network.textContent = 'Tailscale · Home Wi-Fi confirmed by you'
        else if (path === 'self') network.textContent = 'Tailscale · This Mac'
        else if (path === 'direct') network.textContent = 'Tailscale · Likely on home network'
        else return offerLinks(job)
      }
      if (!address) throw new Error()
      const until = Date.now() + 120_000
      for (const [label, target] of [
        ['Overview', '/lovelace/0'], ['Automations', '/config/automation/dashboard'],
        ['ESPHome', '/config/integrations/integration/esphome'],
      ]) {
        const link = element('a', label)
        link.href = new URL(target, address)
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.setAttribute('aria-description', 'Opens Home Assistant in a new tab on the home network.')
        if (remote) link.onclick = link.onauxclick = event => {
          if (active.aborted || Date.now() >= until) {
            event.preventDefault()
            if (!active.aborted) offerLinks(job)
          }
        }
        link.append(icon('out'))
        links.append(link)
      }
      if (remote) {
        if (homeWifi) links.firstElementChild.focus({ preventScroll: true })
        expiry = setTimeout(() => offerLinks(job), 120_000)
      }
    } catch {
      if (active.aborted) return
      links.replaceChildren()
      status.classList.add('previous')
      status.textContent = 'Couldn’t verify the Green. If it’s updating, refresh after it restarts.'
    } finally {
      if (!active.aborted) {
        refresh.disabled = false
        refresh.onclick = () => check(job)
      }
    }
  }
  return { check, clear }
}

export function bindHouse({ data, element, icon, request, signal, dashboard, air, aura, homatics, projector, oasis, nest, googleHome, hdHomeRun, plex, presence }) {
  const cover = document.getElementById('expand-place')
  const scene = document.getElementById('place')
  const detail = scene.querySelector('.place-detail')
  const board = element('div')
  board.id = 'house-board'
  board.hidden = true
  cover.before(board)
  function action(label, run, glyph, isDialog = true) {
    const button = element('button', label)
    if (glyph) button.prepend(icon(glyph))
    button.type = 'button'
    if (isDialog) button.setAttribute('aria-haspopup', 'dialog')
    button.onclick = () => run()
    return button
  }
  function group(className) {
    const block = element('div')
    block.className = className
    board.append(block)
    return block
  }
  const airStatus = element('small')
  airStatus.role = 'status'
  const readings = new Map()
  let compare, change, evidenceLine, metric, indoor
  if (air) {
    const header = group('house-heading')
    const open = action('Indoor air', air.open)
    open.append(icon('right'))
    header.append(open, airStatus)
    const row = group('house-readings')
    for (const [key, label] of [['temperature', 'Temperature'], ['humidity', 'Humidity'], ['co2', 'CO₂'], ['radon', 'Radon · 24 h']]) {
      const button = action('', () => air.open(key)), number = element('strong', '—')
      button.append(element('small', label), number)
      readings.set(key, number)
      row.append(button)
    }
    compare = action('', () => air.open(metric, true))
    compare.className = 'house-change'
    compare.setAttribute('aria-label', 'Compare hours')
    compare.setAttribute('aria-describedby', 'house-difference')
    const text = element('span')
    text.id = 'house-difference'
    change = element('strong')
    evidenceLine = element('small')
    text.append(change, evidenceLine)
    compare.append(text, element('span', 'Compare hours'), icon('right'))
    compare.hidden = true
    board.append(compare)
  }
  if (presence) {
    const row = group('house-presence')
    const open = action('Room presence', presence.open, 'radar')
    open.setAttribute('aria-label', 'Room presence')
    open.append(element('small', 'View live'), icon('right'))
    row.append(open)
  }
  // Keep the two observation sources together, ahead of the controls.
  const outside = element('strong'), station = element('small'), difference = element('small')
  const count = element('strong'), lastCheck = element('small')
  if (data.weather || data.networkDevices) {
    const row = group('house-context')
    if (data.weather) {
      const weather = action('', () => {
        scene.close()
        dashboard.selectHouse()
        if (location.hash === '#conditions') dashboard.open('conditions')
        else location.hash = 'conditions'
      }, null, false)
      weather.append(element('span', 'Outside'), outside, icon('right'), station, difference)
      row.append(weather)
    }
    if (data.networkDevices) {
      const link = element('a')
      link.href = '#connection=network-devices'
      link.append(element('span', 'Network'), count, icon('right'), lastCheck)
      row.append(link)
    }
  }
  if (projector || homatics || plex) {
    const header = group('house-heading')
    header.append(element('strong', 'Living room'))
    if (plex) {
      const movies = action('Plex & DVR', plex.open, 'play')
      movies.append(icon('right'))
      header.append(movies)
    }
    if (homatics && data.homatics.traffic) {
      const traffic = action('Homatics Wi-Fi', homatics.traffic)
      traffic.append(icon('right'))
      header.append(traffic)
    }
    const row = (projector || homatics) && group('house-remotes')
    for (const [source, name, hint, glyph] of [
      [projector, 'Projector remote', 'Display & HDMI', 'mac'],
      [homatics, 'Homatics remote', 'Streaming & apps', 'play'],
    ]) {
      if (!source) continue
      const button = action('', source.open, glyph)
      const text = element('span')
      text.append(element('strong', name), element('small', hint))
      button.className = 'pj-launch'
      button.setAttribute('aria-label', name)
      button.append(text)
      row.append(button)
    }
  }
  if (oasis || nest || googleHome || hdHomeRun) {
    const row = group('house-remotes house-extra-remotes')
    for (const [source, name, hint, glyph] of [
      [oasis, 'Oasis Side Table', 'Sand patterns & lighting', 'levels'],
      [nest, 'Nest thermostat', 'Temperature & climate', 'thermostat'],
      [googleHome, 'Google Home', 'Speaker & display volume', 'speaker'],
      [hdHomeRun, 'HDHomeRun', 'Tuners & channels', 'antenna'],
    ]) {
      if (!source) continue
      const button = action('', source.open, glyph)
      const text = element('span')
      text.append(element('strong', name), element('small', hint))
      button.className = 'pj-launch'
      button.setAttribute('aria-label', name)
      button.append(text)
      row.append(button)
    }
  }
  if (aura) board.append(aura.button)
  const assistant = data.homeAssistant ? assistantCard(group('house-assistant'), element, icon, request) : null

  // Keep the technical inventory in the expanded view, apart from controls.
  const sources = element('div')
  sources.id = 'house-sources'
  sources.hidden = true
  detail.append(sources)
  const list = element('div'), evidence = element('small')
  evidence.role = 'status'
  function entry(name, path, note) {
    const line = element('div')
    line.append(element('strong', name), element('span', path), element('small', note))
    return line
  }
  const connected = element('div')
  if (air) connected.append(entry('Wave Plus', 'Bluetooth · Read only', 'The Mac checks every 5 minutes while awake and keeps 7 days.'))
  if (homatics) connected.append(entry('Homatics Dongle Q', 'Paired · Streaming', 'Android TV Remote and Google Cast · Status on open.'))
  if (projector) connected.append(entry('Projector', 'Paired · Display', 'Android TV Remote and Google Cast · Status on open.'))
  if (data.plex) connected.append(entry('Plex DVR', 'Local · Read only', 'Recording counts and start times on request. Manage recordings in Plex.'))
  if (oasis) connected.append(entry('Oasis Side Table', 'Local · Sand art', 'Status on open. Controls use the table confirmed on the Mac.'))
  if (nest) connected.append(entry('Nest thermostat', 'Google Device Access', 'Reads the approved thermostat on open.'))
  if (googleHome) connected.append(entry('Google Home', 'Local · Google Cast', 'Volume and mute for confirmed speakers and displays.'))
  if (hdHomeRun) connected.append(entry('HDHomeRun', 'Local · Read only', 'Tuner availability and reception on open. Station buttons use a paired TV remote.'))
  if (aura) connected.append(entry('Aura Ink', 'Gateway · Read only', 'Wi-Fi status from the device list. Choose photos and the destination separately.'))
  if (presence) connected.append(entry('Room presence', 'Local · Read only', 'Two mmWave sensors via ESPHome. Live while open. No history in Inner Sanctum.'))
  if (assistant) connected.append(entry('Home Assistant Green', 'Local · Read only', 'The Mac checks reachability and Core version. Devices and automations stay in Home Assistant.'))
  if (data.networkDevices) connected.append(entry('Gateway', 'Local · Read only', 'Device list on sign-in. Traffic sampling starts on request.'))
  if (data.weather) connected.append(entry('Outdoor weather', 'Regional · Read only', 'Nearby NWS station and Open-Meteo forecast.'))
  sources.append(element('h3', 'Data sources'), connected)
  let refresh
  if (data.networkDevices) {
    refresh = action('Refresh device list', () => dashboard.refreshDevices(), 'reload', false)
    refresh.className = 'text-button'
    sources.append(element('h3', 'Other devices to check'), evidence, list, refresh)
  }
  let active, timer, selected = false
  function context() {
    aura?.update(!!active)
    if (!active) return
    const { weather, network, gatewayFailed, checking } = dashboard.house()
    const o = weather.observed
    const previous = o?.stale || weather.failed || Date.now() - o?.time > 90 * 60_000
    outside.textContent = Number.isFinite(o?.temperature) ? `${o.temperature}°F` : '—'
    station.classList.toggle('previous', !!previous || (!o && !!weather.checked))
    station.textContent = o ? `${previous ? 'Previous · ' : ''}${weather.station} · ${previous ? dated(o.time) : stamp(o.time)}` :
      weather.failed || weather.checked ? 'Station unavailable' : 'Checking station…'
    difference.textContent = ''
    // A regional station is a useful comparison only when the two readings
    // are close in time. The hourly forecast never substitutes for a report.
    if (!previous && Number.isFinite(indoor?.temperature) && Number.isFinite(o?.temperature)
        && Math.abs(indoor.time - o.time) <= 30 * 60_000) {
      const delta = Math.round(indoor.temperature * 1.8 + 32 - o.temperature)
      difference.textContent = delta === 0 ? 'Within 1°F of indoors'
        : `Station ${Math.abs(delta)}°F ${delta > 0 ? 'cooler' : 'warmer'} than indoors`
    }
    count.textContent = network ? `${network.devices.filter(d => d.status === 'on').length} online` : '—'
    lastCheck.classList.toggle('previous', gatewayFailed && !checking)
    const when = network && (day(network.checked) === day(Date.now()) ? stamp : dated)(network.checked)
    lastCheck.textContent = checking ? 'Checking gateway…' : network ? `${gatewayFailed ? 'Previous' : 'Gateway'} · ${when}` :
      gatewayFailed ? 'Gateway unavailable' : 'Checking gateway…'
    if (sources.hidden || !refresh) return
    refresh.disabled = checking
    const hints = network ? gatewayHints(network.devices).filter(item =>
      (!hdHomeRun || item.name !== 'HDHomeRun') && (!aura || item.name !== 'Possible Aura frame')) : []
    const status = checking ? 'Checking gateway…' : gatewayFailed && network ? `Refresh failed · ${lastCheck.textContent}` : lastCheck.textContent
    evidence.textContent = network ? `${status} · Possible matches based on device names. Confirm each model before connecting.` : status
    list.replaceChildren(...hints.map(item => entry(item.name + (item.count > 1 ? ` × ${item.count}` : ''), item.path, item.note)))
    if (network && !hints.length) list.append(element('small', 'No matching names in this list.'))
  }
  dashboard.onHouseUpdate = context
  function display(snapshot, message) {
    const row = snapshot?.rows.at(-1)
    const stale = snapshot?.stale
    airStatus.classList.toggle('previous', !!(row && stale) || !!snapshot?.error || message === 'Wave Plus unavailable')
    airStatus.textContent = message || (row ? stale ? `Previous · ${dated(row.time)}` : `Wave Plus · ${stamp(row.time)}` :
      snapshot?.error ? 'Wave Plus unavailable' : 'Waiting for Wave Plus')
    for (const [key, number] of readings) number.textContent = airValue(key, row?.[key])
    indoor = !stale && !snapshot?.error && Number.isFinite(row?.temperature)
      ? { temperature: row.temperature, time: row.time } : undefined
    if (compare) {
      compare.hidden = !row || !snapshot?.comparison || !!stale || !!snapshot?.error
      change.textContent = evidenceLine.textContent = ''
      metric = 'co2'
      if (!compare.hidden) {
        const labels = { co2: 'CO₂', humidity: 'Humidity', temperature: 'Temperature', voc: 'Total VOCs' }
        const stats = snapshot.comparison.metrics
        metric = Object.keys(labels).find(key => airChange(key, stats[key])) ?? 'co2'
        const shift = airChange(metric, stats[metric])
        change.textContent = shift ? `${labels[metric]} median ${shift}` : 'Hourly comparison paused'
        evidenceLine.textContent = shift ? `Last hour vs. previous · ${stats[metric].previous + stats[metric].recent}/24 readings`
          : 'Waiting for two hours of reliable readings'
      }
    }
    context()
  }
  async function load(job) {
    try {
      const response = await request('/indoor-air', { view: 'latest' }, job)
      if (!response.ok) throw new Error()
      const snapshot = await response.json()
      if (!job.aborted) display(snapshot)
    } catch {
      if (!job.aborted) display(null, 'Wave Plus unavailable')
    }
    if (!job.aborted) timer = setTimeout(() => load(job), 60_000)
  }
  function update() {
    const visible = selected && !document.hidden && !signal.aborted &&
      (scene.open || (!document.getElementById('collection').hidden && !document.getElementById('daybook').hidden))
    board.hidden = !visible
    sources.hidden = !visible || !scene.open
    if (scene.open && selected) {
      if (board.parentElement !== detail) sources.before(board)
    } else if (board.parentElement !== cover.parentElement) cover.before(board)
    if (sources.hidden) {
      list.replaceChildren()
      evidence.textContent = ''
    }
    if (!visible) {
      presence?.close()
      active?.abort()
      active = undefined
      clearTimeout(timer)
      display(null, 'Checking Wave Plus…')
      assistant?.clear()
      for (const field of [outside, station, difference, count, lastCheck]) field.textContent = ''
      return
    }
    if (!active) {
      active = new AbortController()
      assistant?.check(active.signal)
      if (air) {
        display(null, 'Checking Wave Plus…')
        load(active.signal)
      }
    }
    context()
  }
  document.addEventListener('visibilitychange', update, { signal })
  scene.addEventListener('close', update, { signal })
  signal.addEventListener('abort', update, { once: true })
  return {
    select(place) {
      selected = place === 'house'
      if (!selected) air?.close()
      update()
    },
    update,
  }
}
