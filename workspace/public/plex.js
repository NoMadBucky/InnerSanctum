import { tvApps } from './projector-commands.js'

const localTime = new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  timeZone: 'America/Chicago', timeZoneName: 'short',
}).format

// These buttons use only the existing Android TV pairings. An app launch
// doesn't establish that playback started or that a station was tuned.
export function tvControls({ element, icon, request, signal, homatics, projector, onBusy,
  confirmAction = message => window.confirm(message) }, app, preferred) {
  if (!homatics && !projector) return
  const box = element('fieldset'), row = element('div'), label = element('label', 'Living room screen')
  const screen = element('select'), status = element('p')
  if (homatics) screen.add(new Option('Homatics Dongle Q', 'homatics'))
  if (projector) screen.add(new Option('Projector', 'projector'))
  if (preferred === 'projector' && projector) screen.value = preferred
  screen.onchange = () => { status.textContent = '' }
  label.append(screen)
  row.className = 'home-device-actions'
  status.role = 'status'
  box.className = 'tv-controls'
  box.append(row)
  function button(title, run) {
    const control = element('button', title)
    control.type = 'button'
    control.onclick = run
    row.append(control)
    return control
  }
  row.append(label)
  button(`Open ${app}`, () => send('launch', tvApps[app])).prepend(icon('play'))
  if (app === 'Plex') {
    button('Movie Night', () => send('movieNight'))
    box.append(element('small', 'Movie Night wakes this screen if needed and opens Plex. For automatic lighting, turn on the lamp and the Movie Night helper in Home Assistant before starting the movie.'))
  }
  button('Remote', () => {
    // The remote can switch apps, so the last foreground report expires.
    status.textContent = ''
    const remote = screen.value === 'homatics' ? homatics : projector
    remote.open()
  })
  box.append(status)
  async function send(action, value, job = signal, station) {
    if (box.disabled || job.aborted || document.hidden) return
    const target = screen.value
    const effect = action === 'channel' ? `${station} · Send ${value} and Enter to HDHomeRun? Check that Live TV is open.`
      : action === 'movieNight' ? 'Wake if needed and open Plex? This may interrupt playback.'
        : app === 'HDHomeRun' ? 'Open HDHomeRun? It may start Live TV and use a tuner.'
        : `Open ${app}? This may interrupt playback.`
    const cec = target === 'homatics' ? '\nHDMI-CEC may also affect the connected display.' : ''
    if (!await confirmAction(`Living room · ${screen.selectedOptions[0].text}\n${effect}${cec}`, job)) return
    if (job.aborted || document.hidden || box.disabled || screen.value !== target) return
    const focused = document.activeElement
    box.disabled = true
    onBusy?.(true)
    status.textContent = action === 'channel' ? 'Checking the lineup and tuners…' : 'Sending to the screen…'
    if (action === 'channel') status.scrollIntoView({ block: 'nearest' })
    try {
      const response = await request('/' + target, { action, value, station, confirm: true }, job)
      const result = await response.json().catch(() => ({}))
      if (job.aborted) return
      if (result.error === 'tuner') status.textContent = 'Channel not sent. Refresh the tuners and saved channels.'
      else if (result.error === 'identity') status.textContent = 'Check the screen’s pairing on the Mac.'
      else if (!response.ok) throw new Error()
      else if (action === 'channel') status.textContent = `Sent ${value} and Enter. Check the station on the screen.`
      else status.textContent = result.remote?.power === true && result.remote.app === tvApps[app] ? `${app} is in front.`
        : `Launch sent. Check that ${app} opened on the screen.`
    } catch {
      if (!job.aborted) status.textContent = action === 'channel'
        ? 'Channel unconfirmed. Check the screen and reopen HDHomeRun before trying again.'
        : 'Launch unconfirmed. Check power and the installed app before trying again.'
    } finally {
      box.disabled = false
      onBusy?.(false)
      if (job.aborted) status.textContent = ''
      // Disabling the fieldset can drop keyboard focus. Leave it alone if
      // the person moved to a different control while the command ran.
      else if (box.contains(focused) && document.activeElement === document.body) focused.focus({ preventScroll: true })
    }
  }
  return {
    box, screen,
    channel: (number, name, job) => send('channel', number, job, name),
    clear() { status.textContent = '' },
  }
}

export function bindPlex({ element, icon, request, signal, homatics, projector, schedule, hdHomeRun, confirmAction }) {
  const dialog = element('dialog')
  dialog.id = 'plex'
  dialog.className = 'home-device'
  dialog.setAttribute('aria-label', 'Plex & DVR')
  document.getElementById('workspace').append(dialog)
  let controller
  function close() {
    controller?.abort()
    controller = undefined
    dialog.close()
    dialog.replaceChildren()
  }
  dialog.oncancel = event => { event.preventDefault(); close() }
  dialog.onclose = () => { if (!dialog.open) close() }
  signal.addEventListener('abort', close, { once: true })
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })

  function open() {
    if (signal.aborted || dialog.open || document.hidden) return
    controller = new AbortController()
    const job = controller.signal
    const header = element('div'), heading = element('div'), done = element('button')
    header.className = 'dialog-top'
    heading.append(element('small', 'HOME / LIVING ROOM'), element('h2', 'Plex & DVR'))
    done.type = 'button'
    done.append(icon('close'))
    done.setAttribute('aria-label', 'Close Plex & DVR')
    done.onclick = close
    header.append(heading, done)
    const content = element('div')
    content.className = 'home-device-body'
    const tuner = hdHomeRun && element('button', 'Tuners & channels')
    const tv = tvControls({ element, icon, request, signal: job, homatics, projector, confirmAction,
      // Keep an in-flight wake or app switch visible until it ends or is canceled.
      onBusy: busy => { if (tuner) tuner.disabled = busy },
    }, 'Plex')
    if (tv) content.append(tv.box)
    if (schedule) {
      const actions = element('div'), refresh = element('button', 'Check schedule'), report = element('div')
      actions.className = 'home-device-actions tuner-summary'
      refresh.type = 'button'
      refresh.prepend(icon('calendar'))
      report.className = 'plex-report'
      report.role = 'status'
      actions.append(element('strong', 'Plex recordings'), refresh)
      content.append(actions, report)
      refresh.onclick = async () => {
        if (job.aborted || refresh.disabled) return
        const focused = document.activeElement === refresh
        refresh.disabled = true
        report.textContent = 'Checking the recording schedule…'
        try {
          const response = await request('/plex', { action: 'schedule' }, job)
          if (job.aborted) return
          if (response.status === 404) {
            report.textContent = 'Connection changed. Reopen Inner Sanctum.'
            return
          }
          if (!response.ok) throw new Error()
          const { checked, recording, upcoming, starts, issues, uncertain } = await response.json()
          if (job.aborted) return
          report.replaceChildren(element('strong', `${recording} recording now · ${upcoming} upcoming`))
          for (const [i, start] of starts.entries()) {
            const stamp = element('time', `${i ? '' : 'Next · '}${localTime(start)}`)
            stamp.dateTime = new Date(start).toISOString()
            report.append(stamp)
          }
          if (issues || uncertain) report.append(element('span',
            `${issues} paused or failed · ${uncertain} unclear. Check the full schedule in Plex.`))
          report.append(element('small', `${upcoming > starts.length ? 'First five starts · ' : ''}Checked ${localTime(checked)}`))
          refresh.lastChild.textContent = 'Refresh schedule'
        } catch {
          if (!job.aborted) report.textContent = 'Schedule unavailable. Check the server, DVR setup and access on the Mac.'
        } finally {
          refresh.disabled = false
          if (!job.aborted && focused && document.activeElement === document.body) refresh.focus({ preventScroll: true })
        }
      }
    }
    const links = element('div'), plex = element('a', 'Open Plex Web')
    links.className = 'home-device-actions'
    plex.href = 'https://app.plex.tv/desktop/'
    plex.target = '_blank'
    plex.rel = 'noopener noreferrer'
    plex.className = 'map-link'
    plex.append(icon('out'))
    links.append(plex)
    if (tuner) {
      tuner.type = 'button'
      tuner.prepend(icon('antenna'))
      tuner.onclick = () => {
        tv?.clear()
        hdHomeRun.open(tv?.screen.value)
      }
      links.append(tuner)
    }
    content.append(links, element('small', 'Sign in separately in Plex Web. Use Live TV for the guide, series recordings and conflicts. Locking Inner Sanctum leaves Plex signed in.'))
    dialog.append(header, content)
    dialog.showModal()
    dialog.scrollTop = 0
  }
  return { open, close }
}
