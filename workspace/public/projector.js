import { confirmation, keys, mediaTypes, tvApps } from './projector-commands.js'
import { rate } from './network-devices.js'

export function bytes(value) {
  if (value == null || !/^\d+$/.test(String(value))) return '—'
  const n = Number(value)
  const index = Math.min(5, Math.floor(Math.log10(Math.max(1, n)) / 3))
  return `${Number((n / 1000 ** index).toPrecision(4))} ${['B', 'KB', 'MB', 'GB', 'TB', 'PB'][index]}`
}

function clock(n) {
  if (!Number.isFinite(n) || n < 0) return '—'
  const seconds = Math.floor(n)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const time = checked => new Date(checked).toLocaleTimeString()
const onOff = flag => flag == null ? 'Unknown' : flag ? 'On' : 'Off'

export function deviceSummary(record, address) {
  if (!address || record?.version !== 1 || record.device !== address || record.packets > 50000
      || ![record.packets, record.sent, record.received, record.durationMs].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Invalid device summary')
  }
  if (!record.packets) return 'No packets for this address were visible in the sample.'
  return `${record.packets.toLocaleString()} packets over ${record.durationMs / 1000}s · ${bytes(record.sent)} sent · ${bytes(record.received)} received`
}

// Sample the dongle's own gateway counters only while its Traffic tab is open.
// The remote's TCP counters below cover just the Mac's control connections.
function wifiActivity({ element, button, request, signal }) {
  const panel = element('div')
  const heading = element('div'), status = element('p'), cards = element('div'), history = element('div')
  heading.className = 'pj-activity-head'
  cards.className = 'pj-directions'
  status.role = 'status'
  let controller, timer
  const toggle = button('Stop sampling', () => controller ? stop() : start())
  heading.append(element('h3', 'Homatics Wi-Fi'), toggle)
  panel.append(heading, status, cards, history,
    element('p', 'Includes every app and local transfers. Activity is averaged over each interval. Gateway totals can reset when the device reconnects.'))

  function stop() {
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
    toggle.textContent = 'Start sampling'
    status.textContent = 'Sampling stopped.'
    cards.replaceChildren()
    history.replaceChildren()
  }
  function draw({ checked, client }) {
    cards.replaceChildren()
    const interval = client?.interval
    if (!interval) history.replaceChildren()
    if (!client) {
      status.textContent = `Checked ${time(checked)} · No unique Wi-Fi counter for the dongle. Checking again shortly.`
      return
    }
    const ms = interval && checked - interval.start
    const duration = `${Math.round(ms / 100) / 10}s`
    status.textContent = interval
      ? `${time(interval.start)} – ${time(checked)} · ${duration} average`
      : `Checked ${time(checked)} · Waiting for a second reading. This can take about 45 seconds.`
    for (const [key, name] of [['received', '↓ Download'], ['sent', '↑ Upload']]) {
      const card = element('div')
      const delta = interval && Number(interval[key])
      const state = !interval ? 'Waiting' : delta > 0 ? 'Active' : 'Idle'
      const label = element('span', state)
      if (state === 'Active') label.className = 'active'
      card.append(element('strong', name), label, element('b', interval ? rate(delta * 8000 / ms) : '—'),
        element('small', interval ? `${bytes(interval[key])} in ${duration}` : 'Measuring…'),
        element('small', `Total: ${bytes(client[key])}`))
      cards.append(card)
    }
    if (interval) {
      const row = element('div')
      row.className = 'pj-counter'
      row.append(element('strong', time(checked)), element('span', `↓ ${bytes(interval.received)}`),
        element('span', `↑ ${bytes(interval.sent)}`))
      history.prepend(row)
      if (history.childElementCount > 8) history.lastElementChild.remove()
    }
  }
  async function poll(active) {
    let delay = 5000
    try {
      const response = await request('/homatics', { action: 'traffic' }, active)
      if (!response.ok) throw new Error()
      const sample = await response.json()
      if (!active.aborted) draw(sample)
    } catch {
      if (active.aborted) return
      delay = 30000
      cards.replaceChildren()
      history.replaceChildren()
      status.textContent = 'Wi-Fi readings unavailable. Check the gateway and the dongle. Retrying in 30 seconds.'
    }
    if (!active.aborted) timer = setTimeout(() => poll(active), delay)
  }
  function start() {
    if (controller || signal.aborted) return
    controller = new AbortController()
    toggle.textContent = 'Stop sampling'
    status.textContent = 'Reading Wi-Fi counters… Allow about 90 seconds for the first rates.'
    poll(controller.signal)
  }
  signal.addEventListener('abort', stop, { once: true })
  return { panel, start, stop }
}

function usagePanel({ element, button, request, gateway, signal, homatics }) {
  const panel = element('section')
  const device = homatics ? 'Homatics' : 'projector'
  const activity = homatics && gateway && wifiActivity({ element, button, request, signal })
  if (activity) panel.append(activity.panel)
  else if (homatics) panel.append(element('p', 'Enable the gateway reader on the Mac to see Wi-Fi downloads and uploads.'))
  const total = element('div')
  const movie = element('div')
  const summary = element('p')
  const code = element('code')
  const open = element('input')
  const label = element('label', 'Open device summary ')
  open.type = 'file'
  open.accept = '.json,application/json'
  label.append(open)
  summary.role = 'status'
  let address
  const counts = { sent: 0, received: 0 }
  let readings = 0, missing = false
  function row(name, sent, received) {
    const line = element('div')
    line.className = 'pj-counter'
    line.append(element('strong', name), element('span', `↑ ${sent}`), element('span', `↓ ${received}`))
    return line
  }
  panel.append(element('h3', 'This remote connection'), total,
    element('p', 'TCP bytes sent and received by the Mac for remote, Cast and status requests since opening. Streaming and other apps use separate connections.'), movie,
    element('h3', homatics ? 'Saved traffic sample' : 'Projector traffic'),
    element('p', `${homatics ? '' : 'The gateway has no per-device Ethernet counter. '}Use a saved sample from a point that sees the device’s traffic. The result covers only visible IPv4 frames.`),
    code, label, summary)
  open.onchange = async () => {
    const file = open.files[0]
    open.value = ''
    if (!file) return
    try {
      if (file.size > 4096) throw new Error()
      const record = JSON.parse(await file.text())
      if (!signal.aborted) summary.textContent = deviceSummary(record, address)
    } catch {
      summary.textContent = 'Choose a device summary for this address.'
    }
  }
  if (gateway && !homatics) {
    const internet = element('div'), lan = element('div')
    async function read(action, output) {
      output.textContent = action === 'lan' ? 'Reading Ethernet ports. Allow up to 65 seconds…' : 'Reading internet totals…'
      try {
        const response = await request('/network-devices', { action }, signal)
        if (!response.ok) throw new Error()
        const { checked, totals, rows, seconds } = await response.json()
        if (signal.aborted) return
        output.replaceChildren(element('small', `Checked ${time(checked)} · ${seconds ? `${seconds}s average` : 'Read again for rates'}`))
        for (const item of totals.filter(t => t.label === 'Internet' || /^Ethernet Port \d+$/.test(t.label))) {
          const sample = rows.find(r => r.label === item.label)
          output.append(row(item.label, bytes(item.sent), bytes(item.received)))
          if (sample) output.append(row('Rate', rate(sample.sending), rate(sample.receiving)))
        }
      } catch {
        if (!signal.aborted) output.textContent = 'Gateway counters unavailable. Try again later.'
      }
    }
    const refresh = button('Read gateway counters', async () => {
      refresh.disabled = true
      await Promise.all([read('internet', internet), read('lan', lan)])
      refresh.disabled = false
    })
    panel.append(element('h3', 'Shared connections'), element('p', 'Gateway totals since its last counter reset. Internet covers the household; each port includes all connected devices and local transfers. These figures overlap.'),
      refresh, internet, lan)
  }
  return {
    panel, activity,
    add(result) {
      address = result.address
      code.textContent = `node workspace/wireshark-summary.mjs capture.pcapng --device ${address} > "$HOME/device.json"`
      movie.replaceChildren()
      if (result.tourUsage) {
        movie.append(element('h3', 'SimLake · local video'),
          element('strong', `${bytes(result.tourUsage.sent)} sent from the Mac`),
          element('p', `Video bytes served since this loop started, including buffering and repeated requests. One copy is ${bytes(result.tourUsage.size)}. Refresh to update.`))
      }
      for (const reading of Object.values(result.usage ?? {})) {
        if (!reading) { missing = true; continue }
        readings++
        counts.sent += reading.sent
        counts.received += reading.received
      }
      total.replaceChildren(row(`Mac ↔ ${device}`, readings ? bytes(counts.sent) : '—', readings ? bytes(counts.received) : '—'))
      if (missing) total.append(element('small', 'Some socket counters were unavailable.'))
    },
  }
}

export function bindRemote({ element, icon, request, signal, gateway, wake, tour, winter, homatics = false,
  confirmAction = message => window.confirm(message) }) {
  const device = homatics ? 'Homatics' : 'projector'
  const name = homatics ? 'Homatics' : 'Projector'
  const endpoint = homatics ? '/homatics' : '/projector'
  function button(name, run) {
    const node = element('button', name)
    node.type = 'button'
    node.onclick = run
    return node
  }
  const dialog = element('dialog')
  dialog.id = homatics ? 'homatics' : 'projector'
  dialog.className = 'pj-remote'
  dialog.setAttribute('aria-label', `Home ${device}`)
  document.getElementById('workspace').append(dialog)
  let selected, controller
  function close() {
    controller?.abort()
    controller = undefined
    dialog.close()
    dialog.replaceChildren()
  }
  signal.addEventListener('abort', close, { once: true })
  dialog.oncancel = event => { event.preventDefault(); close() }
  dialog.onclose = () => { if (!dialog.open) close() }
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })

  function show(tab = 'Remote') {
    if (signal.aborted || selected !== 'house' || dialog.open || document.hidden) return
    controller = new AbortController()
    const active = controller.signal
    const heading = element('div')
    heading.className = 'dialog-top'
    const title = element('div')
    title.append(element('small', 'HOME  /  LIVING ROOM'), element('h2', `${name} remote`))
    const done = button('', close)
    done.setAttribute('aria-label', `Close ${device}`)
    done.append(icon('close'))
    heading.append(title, done)
    const card = element('div'), tools = element('div'), status = element('p')
    card.className = 'pj-now'
    tools.className = 'pj-tools'
    const refresh = button('Refresh', () => send('status'))
    refresh.prepend(icon('reload'))
    status.role = 'status'
    tools.append(status, refresh)
    const tabs = element('div')
    tabs.className = 'pj-tabs'
    const remote = element('fieldset'), cast = element('fieldset'), privacy = element('section')
    const usage = usagePanel({ element, button, request, gateway, signal: active, homatics })
    const panels = { Remote: remote, Cast: cast, [homatics ? 'Traffic' : 'Usage']: usage.panel, Privacy: privacy }
    function switchTo(name) {
      for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== name
      for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.textContent === name))
      if (usage.activity) {
        if (usage.panel.hidden) usage.activity.stop()
        else usage.activity.start()
      }
    }
    for (const key of Object.keys(panels)) tabs.append(button(key, () => switchTo(key)))
    dialog.append(heading, card, tools, tabs, ...Object.values(panels))
    switchTo(tab)
    let snapshot = {}, busy = false
    const describe = value => element('p', value)
    function group(...nodes) {
      const box = element('div')
      box.className = 'pj-group'
      box.append(...nodes)
      return box
    }
    function key(name, symbol) {
      const control = button(symbol || keys[name], () => send(name))
      if (symbol) control.setAttribute('aria-label', keys[name])
      return control
    }
    const pad = group(key('DPAD_UP', '↑'), key('DPAD_LEFT', '←'), key('DPAD_CENTER'),
      key('DPAD_RIGHT', '→'), key('DPAD_DOWN', '↓'))
    pad.className = 'pj-pad'
    const volume = element('strong')
    const navigation = element('div')
    navigation.append(pad, group(key('BACK'), key('HOME'), key('MENU')), group(key('SEARCH'), key('ALL_APPS'), key('SETTINGS')))
    const audio = element('div')
    audio.append(volume, group(key('VOLUME_DOWN'), key('VOLUME_MUTE'), key('VOLUME_UP')),
      group(key('MEDIA_PREVIOUS'), key('MEDIA_PLAY_PAUSE'), key('MEDIA_NEXT')),
      group(key('MEDIA_REWIND'), key('MEDIA_STOP'), key('MEDIA_FAST_FORWARD')))
    const main = element('div')
    main.className = 'pj-main'
    main.append(navigation, audio)
    const power = group(...(homatics ? [] : [key('TV_INPUT')]), key('WAKEUP'), key('SLEEP'), key('POWER'))
    const wakeButton = button('Wake over Ethernet', () => send('wakeLan'))
    if (wake) tools.after(wakeButton)
    function more(name, ...nodes) {
      const details = element('details')
      details.append(element('summary', name), ...nodes)
      return details
    }
    function field(name, placeholder, action, maxLength) {
      const input = element('input')
      input.autocomplete = 'off'
      input.placeholder = placeholder
      input.setAttribute('aria-label', placeholder)
      input.maxLength = maxLength
      const submit = button(name, () => {
        if (input.value) send(action, input.value)
        if (action === 'text') input.value = ''
      })
      input.onkeydown = event => { if (event.key === 'Enter') submit.click() }
      return group(input, submit)
    }
    const apps = new Map([[tvApps.Plex, 'Plex'], [tvApps.HDHomeRun, 'HDHomeRun'],
      ['com.netflix.ninja', 'Netflix'], ['com.google.android.youtube.tv', 'YouTube'],
      ['com.spotify.tv.android', 'Spotify'], ['com.amazon.amazonvideo.livingroom', 'Prime Video']])
    const shortcuts = group(...Array.from(apps, ([id, title]) => button(title, () => send('launch', id))))
    const launch = more('Open an app', shortcuts,
      field('Launch', 'Installed Android package ID', 'launch', 180), describe('Shortcuts require the matching app on the device.'))
    const typing = more(`Type on the ${device}`, describe('Focus a search field on the TV first. Avoid passwords and other secrets.'),
      field('Send', 'Search text', 'text', 256), group(key('DEL'), key('CLEAR'), key('ENTER')))
    remote.append(main)
    if (homatics) remote.append(shortcuts, describe('Volume and power can also affect the TV through HDMI-CEC.'))
    remote.append(power, launch, typing)
    if (!homatics) remote.append(more('HDMI and picture', describe('The projector may ignore individual Android keys. Use Settings for picture modes.'),
      group(...[1, 2, 3, 4].map(i => key(`TV_INPUT_HDMI_${i}`))),
      group(key('BRIGHTNESS_DOWN'), key('BRIGHTNESS_UP'), key('TV_ZOOM_MODE'), key('3D_MODE'))))
    remote.append(more('More playback controls', group(...['MEDIA_PLAY', 'MEDIA_PAUSE', 'CAPTIONS', 'MEDIA_AUDIO_TRACK', 'MEDIA_TOP_MENU',
        'MEDIA_SKIP_BACKWARD', 'MEDIA_SKIP_FORWARD', 'MEDIA_STEP_BACKWARD', 'MEDIA_STEP_FORWARD'].map(name => key(name)))),
      more('Channels and keypad', group(...['CHANNEL_DOWN', 'CHANNEL_UP', 'LAST_CHANNEL', 'GUIDE', 'INFO', 'PAGE_UP', 'PAGE_DOWN', 'APP_SWITCH'].map(name => key(name))),
        group(...Array.from('1234567890', n => key(n)), key('PERIOD', '.'), key('ENTER'))))

    const controls = element('div')
    const type = element('select')
    type.setAttribute('aria-label', 'Media type')
    type.append(...mediaTypes.map(item => new Option(item, item)))
    if (tour || winter) {
      cast.append(element('h3', 'SimLake · Local movies'),
        describe('Silent 1080p loops from the Mac over the home network. Keep the Mac awake.'))
      if (winter) cast.append(group(button('Loop winter holiday', () => send('tour', 'winter')),
        element('span', '2:00 · Snowmobiles, snowfall and Christmas at the cabin')))
      if (tour) cast.append(group(button('Loop drone lake tour', () => send('tour')),
        element('span', '2:48 · Summer flight over the lakes')))
    }
    cast.append(controls, element('h3', 'Cast a direct media link'),
      describe('Use a public HTTPS file the receiver can play. The receiver contacts that site directly. Avoid private links.'),
      type, field('Cast media', 'https://…', 'load', 2048))
    const flags = element('div')
    const settings = key('SETTINGS')
    privacy.append(element('h3', 'Google Cast · read only'), flags,
      describe('These settings cannot tell us what leaves the device, whether an app used a microphone, or whether spyware is present. Android TV Remote has its own pairing.'),
      element('h3', `Check on the ${device}`), describe('Look in Device Preferences for Usage & diagnostics, Location and the Android security patch date under About. Review app permissions, especially microphone, camera and location. Check Play Protect and unknown app installs. Menu names vary.'),
      settings, describe('This opens the on-screen menu. Use the Remote tab to navigate. Inner Sanctum sends no voice input and keeps no playback history.'))

    function slider(name, action, value, max = 100) {
      const input = element('input'), output = element('output')
      input.type = 'range'
      input.min = 0
      input.max = max
      input.value = Math.floor(value)
      input.setAttribute('aria-label', name)
      input.oninput = () => { output.value = action === 'seek' ? clock(input.valueAsNumber) : `${input.value}%` }
      input.oninput()
      return group(input, output, button(action === 'seek' ? 'Seek & play' : 'Set volume', () => send(action, input.valueAsNumber)))
    }
    function drawCast(info) {
      controls.replaceChildren()
      if (!info) return controls.append(describe('Cast is unavailable. Refresh to check again.'))
      const supports = name => info.actions.includes(name)
      const m = info.media
      for (const [name, source, prefix] of [['Receiver', info, ''], ['Stream', m, 'stream_']]) {
        if (!source || !(supports(prefix + 'volume') || supports(prefix + 'mute'))) continue
        controls.append(element('h3', `${name} volume · ${source.volume}%${source.muted ? ' · Muted' : ''}`))
        if (supports(prefix + 'volume')) controls.append(slider(`${name} volume`, prefix + 'volume', source.volume))
        if (supports(prefix + 'mute')) controls.append(button(source.muted ? `Unmute ${name}` : `Mute ${name}`,
          () => send(prefix + 'mute', !source.muted)))
      }
      if (m) {
        controls.append(element('h3', 'Playback'), group(...[['queue_prev', 'Previous'], ['play', 'Play'],
          ['pause', 'Pause'], ['stop', 'Stop'], ['queue_next', 'Next']].filter(([k]) => supports(k))
          .map(([action, name]) => button(name, () => send(action)))))
        if (supports('seek') && m.duration > 0) controls.append(slider('Seek position', 'seek', m.position, Math.floor(m.duration)))
        if (supports('speed')) controls.append(group(...[0.5, 0.75, 1, 1.25, 1.5, 2].map(n => button(`${n}×`, () => send('speed', n)))))
        if (supports('subtitles')) controls.append(group(button('Subtitles off', () => send('subtitles', -1)),
          ...info.tracks.map(t => button(t.name || `Track ${t.id}`, () => send('subtitles', t.id)))))
      } else controls.append(describe('No media session was reported.'))
      if (supports('quit')) controls.append(button('End Cast session', () => send('quit')))
    }
    function draw() {
      const { remote: tv, cast: info, privacy: report } = snapshot
      const m = info?.media
      const caption = [info?.app, m?.state, m?.repeat].filter(Boolean).join(' · ')
      card.replaceChildren(element('small', `${tv.maker || name} ${tv.model || ''} · ${onOff(tv.power)}${report?.ethernet ? ' · Ethernet' : ''}`),
        element('strong', m?.title || apps.get(tv.app) || tv.app || 'No title reported'),
        element('span', [m?.artist, caption, m && `${clock(m.position)} / ${clock(m.duration)}`].filter(Boolean).join(' · ')))
      if (m?.duration > 0) {
        const progress = element('progress')
        progress.setAttribute('aria-label', 'Playback progress')
        progress.max = m.duration
        progress.value = m.position || 0
        card.append(progress)
      }
      if (tv.app && m?.title) card.append(element('small', `Foreground · ${tv.app}`))
      if (homatics && tv.app === 'com.netflix.ninja') {
        card.append(element('small', 'Netflix may ignore Android TV commands. Use the physical remote if playback doesn’t respond.'))
      }
      volume.textContent = tv.volume ? `Volume ${tv.volume.level} / ${tv.volume.max}${tv.volume.muted ? ' · Muted' : ''}` : 'Volume unknown'
      launch.hidden = shortcuts.hidden = !tv.features.includes('APP_LINK')
      typing.hidden = !tv.features.includes('IME')
      flags.replaceChildren(...[['Statistics sharing', report?.statistics], ['Cloud IPC', report?.cloud],
        ['Secure pairing flag', report?.securePairing]].map(([name, value]) => group(element('span', name), element('strong', onOff(value)))),
      describe(`Android TV Remote service ${tv.service || 'unknown'} · ${snapshot.address}`))
      drawCast(info)
    }
    async function send(action, value) {
      if (busy || active.aborted || selected !== 'house' || !dialog.open) return
      const command = { action }
      if (value !== undefined) command.value = value
      if (action === 'load') command.type = type.value
      if (['tour', 'load'].includes(action) || snapshot.cast?.actions.includes(action)) command.session = snapshot.cast.session
      if (confirmation(action, value)) {
        const effect = keys[action] ?? ({ launch: `Open ${apps.get(value) ?? value}`, load: 'Replace playback with this link',
          tour: `Replace current playback and loop the silent SimLake ${value === 'winter' ? 'winter holiday movie' : 'drone lake tour'} from the Mac`,
          wakeLan: 'Send a Wake-on-LAN packet', stop: 'Stop playback', quit: 'End the Cast session' })[action] ?? `Set volume to ${value}%`
        const resume = action !== 'launch' ? ''
          : homatics && value === 'com.netflix.ninja' ? '\nNetflix may resume playback.'
            : value === tvApps.HDHomeRun ? '\nHDHomeRun may start Live TV and use a tuner.'
              : value === tvApps.Plex ? '\nThis may interrupt playback.' : ''
        if (!await confirmAction(`Home · Living room ${homatics ? 'Homatics Dongle Q' : 'projector'}\n${effect}?${resume}`, active)) return
        if (busy || active.aborted || !dialog.open || document.hidden) return
        command.confirm = true
      }
      busy = true
      const focused = document.activeElement
      refresh.disabled = settings.disabled = remote.disabled = cast.disabled = wakeButton.disabled = true
      status.textContent = action === 'status' ? `Checking ${device}…` : ['tour', 'load'].includes(action) ? 'Starting playback…' : 'Sending…'
      try {
        const response = await request(endpoint, command, active)
        const result = await response.json().catch(() => ({}))
        if (active.aborted) return
        if (!response.ok) {
          if (result.error === 'identity') throw new Error('identity')
          if (response.status === 409) throw new Error('changed')
          throw new Error()
        }
        if (result.wakeSent) {
          status.textContent = 'Wake packet sent. Refresh to check power.'
          return
        }
        if (action !== 'status' && !Object.hasOwn(result, 'cast')) {
          // A remote key can change apps. Retire the prior media session.
          snapshot.cast = null
        }
        snapshot = { ...snapshot, ...result }
        usage.add(result)
        draw()
        status.textContent = action === 'status' ? `Checked ${time(result.checked)}` : `Sent at ${time(result.checked)} · Refresh to verify`
      } catch (error) {
        if (active.aborted) return
        snapshot = {}
        volume.textContent = 'Volume unknown'
        card.replaceChildren(element('strong', error.message === 'identity' ? 'Verify the pairing on the Mac' :
          error.message === 'changed' ? 'Busy or session changed' : `${name} unavailable`))
        controls.replaceChildren()
        flags.replaceChildren('Unavailable')
        status.textContent = action === 'status' ? 'Check power and refresh.' : 'Result uncertain. Refresh before retrying.'
      } finally {
        busy = false
        refresh.disabled = wakeButton.disabled = false
        remote.disabled = settings.disabled = !snapshot.remote?.features.includes('KEY')
        cast.disabled = !snapshot.cast
        if (!active.aborted && focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true })
      }
    }
    dialog.addEventListener('keydown', event => {
      if (remote.hidden || remote.disabled || event.target.matches('input,select,textarea') ||
          event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
      const name = { ArrowLeft: 'DPAD_LEFT', ArrowUp: 'DPAD_UP', ArrowRight: 'DPAD_RIGHT', ArrowDown: 'DPAD_DOWN' }[event.key]
      if (!name) return
      event.preventDefault()
      send(name)
    }, { signal: active })
    dialog.showModal()
    dialog.scrollTop = 0
    send('status')
  }
  return {
    select(place) {
      selected = place
      if (selected !== 'house') close()
    },
    open: () => show(), traffic: () => show('Traffic'), close,
  }
}
