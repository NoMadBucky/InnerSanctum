const checkedAt = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format

const labels = {
  on: 'Reported on', off: 'Reported off', unknown: 'Status unknown',
  missing: 'No matching entry', ambiguous: 'Multiple matches', unverified: 'Wi-Fi unconfirmed',
}

// Read the same snapshot as Network Devices. Opening this panel never
// contacts the frame, starts traffic sampling or signs in to Aura.
export function bindAura({ element, icon, dashboard, signal, openAlbum, demo = false }) {
  const button = element('button'), summary = element('small')
  button.type = 'button'
  button.id = 'aura-launch'
  button.setAttribute('aria-label', 'Aura Ink')
  button.setAttribute('aria-haspopup', 'dialog')
  summary.id = 'aura-summary'
  button.setAttribute('aria-describedby', summary.id)
  button.append(icon('photos'), element('strong', 'Aura Ink'), summary, icon('right'))
  button.onclick = open

  const dialog = element('dialog')
  dialog.id = 'aura'
  dialog.className = 'home-device'
  dialog.setAttribute('aria-label', 'Aura Ink')
  document.getElementById('workspace').append(dialog)
  let controller, render

  function close() {
    controller?.abort()
    controller = render = undefined
    dialog.close()
    dialog.replaceChildren()
  }
  dialog.oncancel = event => { event.preventDefault(); close() }
  dialog.onclose = () => { if (!dialog.open) close() }
  signal.addEventListener('abort', close, { once: true })
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })

  function update(visible = !button.closest('[hidden]')) {
    const { network, checking, gatewayFailed } = dashboard.house()
    const frame = network?.aura
    const state = checking ? 'Checking Wi-Fi…' : gatewayFailed ? 'Gateway unavailable'
      : !frame ? 'Connection changed' : labels[frame.status]
    const reading = !checking && !gatewayFailed && ['on', 'off', 'unknown'].includes(frame?.status)
    const prefix = reading ? frame.match === 'name' ? 'Possible match · Wi-Fi ' : 'Wi-Fi ' : ''
    summary.textContent = visible ? prefix + (reading ? state.toLowerCase() : state) : ''
    render?.(state, checking, gatewayFailed, network)
  }

  function link(label, href) {
    const anchor = element('a', label)
    anchor.className = 'map-link'
    anchor.href = href
    anchor.rel = 'noopener noreferrer'
    anchor.target = '_blank'
    anchor.append(icon('out'))
    return anchor
  }

  function open() {
    if (signal.aborted || dialog.open || document.hidden) return
    controller = new AbortController()
    const job = controller.signal
    const header = element('div'), heading = element('div'), done = element('button')
    header.className = 'dialog-top'
    done.type = 'button'
    done.append(icon('close'))
    done.setAttribute('aria-label', 'Close Aura Ink')
    done.onclick = close
    heading.append(element('small', 'HOME / E-INK FRAME'), element('h2', 'Aura Ink'))
    header.append(heading, done)
    const content = element('div'), panel = element('div'), status = element('div')
    const title = element('strong'), when = element('small'), activity = element('small'), note = element('p')
    const refresh = element('button', 'Refresh')
    refresh.type = 'button'
    refresh.prepend(icon('reload'))
    refresh.setAttribute('aria-label', 'Refresh Aura Wi-Fi')
    refresh.onclick = () => { if (!job.aborted) dashboard.refreshDevices(job) }
    status.role = 'status'
    status.append(title, when, activity, note)
    panel.className = 'aura-network home-device-actions'
    panel.append(status, refresh)
    content.className = 'home-device-body'
    content.append(panel, element('p', 'Ink displays still photos. Use the Aura Frames app to change photo timing or Wi-Fi settings.'))
    if (!demo) {
      const actions = element('div')
      actions.className = 'home-device-actions'
      const album = element('button', 'Review album picks')
      album.type = 'button'
      album.onclick = () => { close(); openAlbum() }
      actions.append(album)
      actions.append(link('Open Aura uploader', 'https://app.auraframes.com/'),
        link('Aura app help', 'https://help.auraframes.com/hc/en-us/articles/218282928-Finding-the-Aura-app'))
      content.append(actions, element('small', 'To share one photo, select an unflagged Integrated pick and choose Prepare for Aura. Check the JPEG and choose the frame in Aura. Nothing is uploaded automatically.'),
        element('small', 'Ink’s Show Now requires nearby Bluetooth.'))
    }
    dialog.append(header, content)
    render = (state, checking, failed, network) => {
      const frame = network?.aura
      refresh.disabled = checking
      panel.classList.toggle('available', !checking && !failed && frame?.status === 'on')
      title.textContent = state
      when.textContent = activity.textContent = note.textContent = ''
      if (checking) return
      if (failed) {
        note.textContent = 'Check the Mac’s home network connection and try Refresh.'
        return
      }
      if (!frame) {
        note.textContent = 'Reopen Inner Sanctum to check access.'
        return
      }
      const bound = frame.match === 'bound'
      when.textContent = `Gateway checked ${checkedAt(network.checked)}`
      if (frame.status === 'missing') note.textContent = bound
        ? 'The saved frame was absent from this list.' : 'The gateway listed no Wi-Fi device with an Aura name.'
      else if (frame.status === 'ambiguous') note.textContent = 'More than one entry matched. Check the frame in Aura.'
      else if (frame.status === 'unverified') note.textContent = 'The saved entry has no confirmed wireless connection.'
      else {
        title.textContent = `Wi-Fi${frame.band ? ` ${frame.band}` : ''} · ${state}`
        if (frame.activity) activity.textContent = `Last activity: ${frame.activity}`
        note.textContent = (bound ? 'Matched by saved hardware address. ' : 'Possible match by name only. ') +
          'The frame can keep showing a photo without Wi-Fi.'
      }
    }
    update()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  return { button, open, close, update }
}
