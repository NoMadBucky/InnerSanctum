const modeNames = { HEAT: 'Heat', COOL: 'Cool', HEATCOOL: 'Heat & cool', OFF: 'Off', MANUAL_ECO: 'Eco' }
const errors = {
  authorize: 'Check the thermostat’s permission in Google Partner Connections on the Mac.',
  binding: 'This device’s Mac binding changed. Reopen the dashboard after the workspace restarts.',
  busy: 'Another request is in progress. Try Refresh in a moment.',
  changed: 'The thermostat changed in Google Home. Review the current settings before trying again.',
  identity: 'This receiver could not be matched to the Google Home device confirmed on the Mac.',
  offline: 'Google reports that the thermostat is offline.',
  readOnly: 'This device is connected in read-only mode.',
  unconfirmed: 'The device may have received the command. Refresh and check it before trying again.',
  unavailable: 'Couldn’t reach the device. Try Refresh.',
  unsupported: 'That command isn’t available in the device’s current state.',
}

export function bindHomeDevice({ element, icon, request, signal, speakers }) {
  const googleHome = !!speakers
  const name = googleHome ? 'Google Home' : 'Nest thermostat'
  const dialog = element('dialog')
  dialog.id = googleHome ? 'google-home' : 'nest-thermostat'
  dialog.className = 'home-device'
  dialog.setAttribute('aria-label', name)
  document.getElementById('workspace').append(dialog)
  let controller

  function close() {
    controller?.abort()
    controller = undefined
    dialog.close()
    dialog.replaceChildren()
  }
  dialog.onclose = () => { if (!dialog.open) close() }
  signal.addEventListener('abort', close, { once: true })
  window.addEventListener('hashchange', close, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal })

  function open() {
    if (signal.aborted || document.hidden || dialog.open) return
    controller = new AbortController()
    const active = controller.signal
    let pending = false
    const header = element('div'), heading = element('div')
    header.className = 'dialog-top'
    heading.append(element('small', googleHome ? 'HOME / LOCAL CAST' : 'HOME / GOOGLE DEVICE ACCESS'), element('h2', name))
    const done = button('', close)
    done.setAttribute('aria-label', `Close ${name}`)
    done.append(icon('close'))
    header.append(heading, done)
    const content = element('div'), tools = element('div'), status = element('p'), detail = element('small')
    content.className = 'home-device-body'
    tools.className = 'home-device-actions'
    status.role = 'status'
    const refresh = button('Refresh', () => send('status'))
    const picker = select((speakers ?? []).map(({ id, label }) => [id, label]))
    picker.onchange = () => { settings.replaceChildren(); send('status') }
    if (googleHome) tools.append(label('Device', picker))
    tools.append(refresh)
    const settings = element('fieldset')
    settings.setAttribute('aria-label', `${name} settings`)
    content.append(tools, status, detail, settings)
    dialog.append(header, content)
    dialog.showModal()
    dialog.scrollTop = 0
    send('status')

    function button(text, action) {
      const node = element('button', text)
      node.type = 'button'
      node.onclick = action
      return node
    }
    function select(entries, selected) {
      const node = element('select')
      for (const [value, title] of entries) node.append(new Option(title, value))
      if (selected !== undefined) node.value = selected ?? ''
      return node
    }
    function label(text, control) {
      const node = element('label')
      node.append(element('span', text), control)
      return node
    }
    function number(value, min, max, step) {
      const field = element('input')
      field.type = 'number'
      field.value = value ?? ''
      field.min = min
      field.max = max
      field.step = step
      field.required = true
      return field
    }
    function row(...nodes) {
      const line = element('div')
      line.className = 'home-device-actions'
      line.append(...nodes)
      return line
    }
    function speaker(state, writable) {
      const volume = number(state.volume, 0, 100, 1)
      volume.disabled = !writable || !state.adjustable
      const apply = button('Apply volume', () => {
        if (volume.reportValidity()) send('volume', { value: volume.valueAsNumber })
      })
      apply.disabled = volume.disabled
      const mute = button(state.muted ? 'Unmute' : 'Mute', () => send('mute', { value: !state.muted }))
      mute.disabled = volume.disabled || state.muted === null
      settings.append(element('h3', 'Sound'), row(label('Volume (%)', volume), apply, mute))
      if (!state.adjustable && state.volume !== null) settings.append(element('small', 'This receiver reports fixed volume.'))
    }
    function thermostat(state, writable) {
      const fahrenheit = state.scale === 'FAHRENHEIT'
      const unit = fahrenheit ? '°F' : '°C'
      const degrees = celsius => fahrenheit ? celsius * 1.8 + 32 : celsius
      const temperature = value => value === null ? '—' : `${Number(degrees(value).toFixed(1))} ${unit}`
      const encode = value => Number((fahrenheit ? (value - 32) / 1.8 : value).toFixed(2))
      const writing = writable && state.online === 'ONLINE'
      const update = (action, fields) => send(action, { version: state.version, ...fields })
      const eco = state.eco === 'MANUAL_ECO'
      const reading = element('div')
      reading.className = 'home-device-reading'
      reading.append(element('strong', temperature(state.temperature)),
        element('span', state.humidity === null ? 'Humidity —' : `${state.humidity}% humidity`),
        element('span', state.hvac === 'OFF' ? 'HVAC idle' : state.hvac ? `HVAC ${state.hvac.toLowerCase()}` : 'HVAC state unknown'))
      settings.append(reading)
      if (state.online !== 'ONLINE') settings.append(element('small', state.online === 'OFFLINE' ? errors.offline : 'Thermostat connectivity is unknown.'))
      for (const [action, title, values, value] of [
        ['mode', 'Thermostat mode', state.modes, state.mode], ['eco', 'Eco mode', state.ecoModes, state.eco],
      ]) {
        if (!values.length) continue
        const menu = select(values.map(option => [option, modeNames[option]]), value)
        menu.disabled = !writing || (action === 'mode' && eco)
        const apply = button(`Apply ${title.toLowerCase()}`, () => { if (menu.value) update(action, { value: menu.value }) })
        apply.disabled = menu.disabled
        settings.append(row(label(title, menu), apply))
      }
      if (eco) {
        settings.append(element('small', `Eco targets · Heat: ${temperature(state.ecoHeat)} · Cool: ${temperature(state.ecoCool)}`))
      } else {
        const heat = state.mode === 'HEAT' || state.mode === 'HEATCOOL'
        const cool = state.mode === 'COOL' || state.mode === 'HEATCOOL'
        if ((heat || cool) && (!heat || state.heat !== null) && (!cool || state.cool !== null)) {
          const fields = {}
          const targets = row()
          for (const [enabled, key, title] of [[heat, 'heat', 'Heating target'], [cool, 'cool', 'Cooling target']]) {
            if (!enabled) continue
            const field = number(Number(degrees(state[key]).toFixed(1)), degrees(0), degrees(50), .1)
            field.disabled = !writing
            fields[key] = field
            targets.append(label(`${title} (${unit})`, field))
          }
          const apply = button('Apply target temperature', () => {
            if (!Object.values(fields).every(field => field.reportValidity())) return
            const targets = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, encode(field.valueAsNumber)]))
            if (heat && cool && targets.heat >= targets.cool) {
              status.textContent = 'The cooling target must be higher than the heating target.'
              return
            }
            update('setpoints', targets)
          })
          apply.disabled = !writing
          targets.append(apply)
          settings.append(targets)
        }
      }
      if (state.fan) {
        const minutes = number(15, 1, 720, 1)
        minutes.disabled = !writing
        const start = button('Start fan timer', () => {
          if (minutes.reportValidity()) update('fan', { seconds: minutes.valueAsNumber * 60 })
        })
        const stop = button('Stop fan timer', () => update('fan', { seconds: 0 }))
        start.disabled = !writing
        stop.disabled = !writing || state.fan === 'OFF'
        const until = state.fan === 'ON' && state.fanUntil
          ? ` · Until ${new Date(state.fanUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''
        settings.append(element('p', `Fan timer ${state.fan.toLowerCase()}${until}`),
          row(label('Fan timer (minutes)', minutes), start, stop))
      }
    }
    async function send(action, fields = {}) {
      if (active.aborted || pending) return
      pending = refresh.disabled = picker.disabled = settings.disabled = true
      const reading = action === 'status'
      status.textContent = reading ? 'Reading the device…' : 'Sending command…'
      try {
        const response = await request(googleHome ? '/google-home' : '/nest', {
          action, ...fields, ...(googleHome && { id: picker.value }),
        }, active)
        const result = await response.json().catch(() => ({}))
        if (active.aborted) return
        settings.replaceChildren()
        detail.textContent = ''
        if (result.state) {
          const time = new Date(result.checked).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
          detail.textContent = `Checked ${time}${result.control ? '' : ' · Read only'}`
          if (googleHome) speaker(result.state, result.control)
          else thermostat(result.state, result.control)
        }
        status.textContent = response.ok ? reading ? '' : 'Command sent. Latest device status is shown below.'
          : errors[result.error] ?? errors.unavailable
      } catch {
        if (active.aborted) return
        settings.replaceChildren()
        detail.textContent = ''
        status.textContent = reading ? errors.unavailable : errors.unconfirmed
      } finally {
        if (!active.aborted) pending = refresh.disabled = picker.disabled = settings.disabled = false
      }
    }
  }
  return { open, close }
}
