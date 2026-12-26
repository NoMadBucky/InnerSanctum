const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
// Choices only fill the editor. Keep queue writes and LED changes explicit.
const collections = [
  ['Shoreline', [33, 265, 162, 1469]],
  ['Garden', [245, 157, 156]],
  ['Night sky', [37, 517, 1695, 64]],
]
const presets = [
  ['Movie amber', '#ff9a42', 12],
  ['Intermission', '#ffb770', 35],
  ['Reading', '#ffe5ba', 65],
]
const sameLight = (a, b) => a && b && ['effect', 'color', 'brightness', 'speed'].every(field => a[field] === b[field])
const errors = {
  binding: 'The Mac’s Oasis binding changed. Reopen the dashboard after the workspace restarts.',
  identity: 'The address no longer matches the confirmed table. Check the binding on the Mac.',
  offline: 'Couldn’t reach the table. Check its power, Wi-Fi and HTTP mode.',
  unconfirmed: 'The table may have received the command. Refresh and check what changed before trying again.',
  inUse: 'Another Oasis request is still running. Try Refresh in a moment.',
  busy: 'The table is busy and did not receive the command.',
  state: 'The table cannot take commands in its current state.',
  unsupported: 'That change isn’t available with the table’s current settings or queue.',
  queueChanged: 'The queue changed. Review the new order before trying again.',
  lightingChanged: 'The lighting changed. Check the current settings before trying again.',
  changedAfterStop: 'A stop command was sent, then the queue changed. Review the new order before trying again.',
  readOnly: 'The table is connected in read-only mode.',
}

export function oasisControlLink(element, icon) {
  const link = element('a', 'Open Oasis Control')
  link.href = 'https://app.grounded.so/'
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.className = 'map-link'
  link.append(icon('out'))
  return link
}

export function bindOasis({ element, icon, request, signal, confirmAction = message => window.confirm(message) }) {
  const dialog = element('dialog')
  dialog.id = 'oasis-remote'
  dialog.setAttribute('aria-label', 'Oasis Side Table')
  document.getElementById('workspace').append(dialog)
  let controller, timer

  function close() {
    controller?.abort()
    controller = undefined
    clearTimeout(timer)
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
    const active = controller.signal
    let state, catalog, control, pending = false
    let names = new Map(), shownVersion

    function block(tag, style) {
      const node = element(tag)
      node.className = style
      return node
    }
    function button(text, run) {
      const node = element('button', text)
      node.type = 'button'
      node.onclick = run
      return node
    }
    function input(type) {
      const node = element('input')
      node.type = type
      return node
    }
    function label(text, field) {
      const node = element('label')
      node.append(element('span', text), field)
      return node
    }
    const groups = []
    function group(title) {
      const fields = element('fieldset')
      fields.append(element('legend', title))
      groups.push(fields)
      return fields
    }
    function buttons(...children) {
      const row = block('div', 'oasis-actions')
      row.append(...children)
      return row
    }

    const top = block('div', 'dialog-top'), heading = element('div')
    heading.append(element('small', 'HOME / SAND ART'), element('h2', 'Oasis Side Table'))
    const done = button('', close)
    done.setAttribute('aria-label', 'Close Oasis Side Table')
    done.append(icon('close'))
    top.append(heading, done)
    const body = block('div', 'oasis-body'), now = block('div', 'oasis-now')
    const title = element('strong', 'Checking the table…'), detail = element('small')
    const progress = element('progress')
    progress.max = 100
    progress.setAttribute('aria-label', 'Drawing progress')
    progress.hidden = true
    const notice = element('p')
    notice.role = 'status'
    const refresh = button('Refresh', load)
    const info = element('div')
    info.append(title, detail, progress)
    now.append(info, refresh)
    const controls = block('div', 'oasis-groups')
    controls.hidden = true
    const playback = group('Playback')
    const play = button('Play', () => send('play'))
    const pause = button('Pause', () => send('pause'))
    const stop = button('Stop', () => send('stop'))
    const sleep = button('Sleep', () => send('sleep'))
    const prev = button('Previous', () => fromQueue('previous'))
    const next = button('Next', () => fromQueue('next'))
    playback.append(buttons(play, pause, stop, sleep, prev, next))

    const queue = group('Pattern queue')
    const queued = element('select')
    const choose = button('Select pattern', () => fromQueue('select', { index: slot() }))
    const up = button('Move earlier', () => fromQueue('move', { index: slot(), to: slot() - 1 }))
    const down = button('Move later', () => fromQueue('move', { index: slot(), to: slot() + 1 }))
    const remove = button('Remove selected', () => confirmQueue('remove', { index: slot() },
      'Remove the selected pattern? This stops the current drawing.'))
    const clear = button('Clear queue', () => replace([], 'Clear the queue? This stops the current drawing.'))
    const slot = () => queued.value === '' ? -1 : Number(queued.value)
    const search = input('search'), found = element('select'), ids = input('text')
    ids.placeholder = 'Pattern IDs, separated by commas'
    ids.autocomplete = 'off'
    let results = []
    const selection = element('small')
    selection.role = 'status'
    function stagePatterns(patterns) {
      ids.value = patterns.join(', ')
      describePatterns()
    }
    function describePatterns() {
      const values = parsePatterns()
      pickOne.disabled = !(values?.length > 1)
      selection.textContent = !ids.value.trim() ? '' : !values ? 'Check pattern IDs before adding.' :
        values.map(id => name(id)).join(' → ')
    }
    ids.oninput = describePatterns
    found.onchange = () => { if (found.value) stagePatterns([Number(found.value)]) }
    const surprise = button('Random match', () => {
      if (results.length) stagePatterns([results[Math.floor(Math.random() * results.length)][0]])
    })
    const pickOne = button('Pick one from IDs', () => {
      const patterns = parsePatterns()
      if (patterns?.length) stagePatterns([patterns[Math.floor(Math.random() * patterns.length)]])
    })
    pickOne.disabled = true
    const sets = buttons(...collections.map(([title, patterns]) => button(title, () => stagePatterns(patterns))), surprise, pickOne)
    search.oninput = searchPatterns
    queued.onchange = availability
    const add = button('Add to queue', () => changePatterns('append'))
    const replaceQueue = button('Replace queue', () => changePatterns('replace'))
    const finder = block('div', 'oasis-fields')
    finder.append(label('Find a pattern', search), label('Matching patterns', found), label('Pattern IDs', ids))
    queue.append(label('Queued pattern', queued), buttons(choose, up, down, remove, clear), finder, sets,
      element('small', 'Choose a set, enter your favorite IDs or pick a random search match. Check the designs before adding.'), selection, buttons(add, replaceQueue))

    const drawing = group('Drawing settings')
    const speed = input('number'), delay = element('select'), repeat = input('checkbox'), clean = input('checkbox')
    const speedButton = button('Apply speed', () => {
      if (speed.value && speed.reportValidity()) send('speed', { value: speed.valueAsNumber })
    })
    delay.onchange = () => send('autoplay', { value: Number(delay.value) })
    repeat.onchange = () => send('repeat', { value: repeat.checked })
    clean.onchange = () => send('autoClean', { value: clean.checked })
    const settings = block('div', 'oasis-fields')
    settings.append(label('Drawing speed', speed), speedButton, label('Pause between patterns', delay))
    const switches = block('div', 'oasis-switches')
    switches.append(label('Repeat queue', repeat), label('Auto-clean', clean))
    drawing.append(settings, switches)

    const lighting = [lightControls(1), lightControls(2)]
    controls.append(playback, queue, drawing, ...lighting.map(item => item.fields))
    const footer = element('footer')
    footer.append(oasisControlLink(element, icon),
      element('small', 'Schedules, custom designs and device setup are in Oasis Control.'))
    body.append(now, notice, controls, footer)
    dialog.append(top, body)
    dialog.showModal()
    dialog.scrollTop = 0
    load()

    function lightControls(zone) {
      const fields = group(zone === 1 ? 'Lighting' : 'Bottom lighting')
      const effect = element('select'), color = input('color'), brightness = input('number'), speed = input('number')
      speed.min = -90
      speed.max = 90
      brightness.min = 0
      let baseline, lastBrightness, restorable, saved
      const colorHint = element('small')
      colorHint.role = 'status'
      effect.onchange = () => {
        const selected = catalog.effects.find(([id]) => id === Number(effect.value))
        colorHint.textContent = selected?.[2] === false ? 'This effect uses its own colors.' : ''
      }
      const options = block('div', 'oasis-fields')
      options.append(label('LED effect', effect), label('LED color', color), label('Brightness', brightness), label('Effect speed', speed))
      const choices = buttons(...presets.map(([title, rgb, percent]) => {
        const control = button(title, () => {
          effect.value = '0'
          color.value = rgb
          brightness.value = Math.max(1, Math.round(state.maxBrightness * percent / 100))
          colorHint.textContent = `${title} · ${percent}% · Choose Apply lighting to send.`
        })
        control.title = `Solid · ${percent}%`
        return control
      }))
      color.oninput = brightness.oninput = speed.oninput = () => effect.onchange()
      // Only offer a one-step restore after a verified readback. The Mac
      // compares this zone again before writing so a newer change wins.
      async function write(changes, restoring = false) {
        const expected = restorable ? baseline : undefined
        const ok = await send('lights', { zone, changes, expected })
        if (active.aborted) return
        const verified = ok && expected && restorable && sameLight(baseline, { ...expected, ...changes })
        saved = verified && !restoring ? { before: expected, after: baseline } : undefined
        restore.hidden = !saved
        if (ok && expected) colorHint.textContent = !verified ? 'Lighting unconfirmed. Refresh before trying again.'
          : restoring ? 'Lighting restored.' : 'Lighting applied. Restore is available until you close this panel or the lighting changes.'
        else if (!ok && state) colorHint.textContent = notice.textContent
      }
      const restore = button('Restore lighting', () => { if (saved) write(saved.before, true) })
      restore.hidden = true
      const apply = button('Apply lighting', () => {
        if (!brightness.value || !speed.value || !brightness.reportValidity() || !speed.reportValidity()) return
        const proposed = { effect: Number(effect.value), color: color.value, brightness: brightness.valueAsNumber, speed: speed.valueAsNumber }
        const changes = Object.fromEntries(Object.entries(proposed).filter(([key, value]) => baseline[key] !== value))
        if (Object.keys(changes).length) write(changes)
        else colorHint.textContent = 'Already set.'
      })
      const power = button('Lights off', () => write({
        brightness: baseline.brightness ? 0 : Math.min(lastBrightness ?? Math.ceil(state.maxBrightness / 2), state.maxBrightness),
      }))
      fields.append(choices, options, colorHint, buttons(apply, power, restore))
      return { fields, update(strip, asleep, max) {
        fields.hidden = !strip || !max
        restorable = !fields.hidden && !asleep && strip.color && strip.brightness <= max
          && catalog.effects.some(([id]) => id === strip.effect)
        if (!restorable || !sameLight(saved?.after, strip) || saved.before.brightness > max) {
          saved = undefined
          restore.hidden = true
        }
        if (fields.hidden) return
        if (strip.brightness) lastBrightness = strip.brightness
        baseline = { ...strip, color: strip.color ?? '#ffffff', brightness: asleep ? 0 : Math.min(strip.brightness, max) }
        const effects = catalog.effects.map(([id, name]) => new Option(name, id))
        if (!catalog.effects.some(([id]) => id === strip.effect)) effects.push(new Option(`Effect ${strip.effect}`, strip.effect))
        effect.replaceChildren(...effects)
        effect.value = baseline.effect
        color.value = baseline.color
        brightness.max = max
        brightness.value = baseline.brightness
        speed.value = baseline.speed
        power.textContent = baseline.brightness ? 'Lights off' : 'Lights on'
        effect.onchange()
      } }
    }

    function load() {
      send(catalog ? 'status' : 'open')
    }
    function fromQueue(action, fields) {
      if (state) send(action, { version: state.version, ...fields })
    }
    async function confirmQueue(action, fields, message) {
      const version = state?.version
      if (await confirmAction(message, active) && !active.aborted && !document.hidden && state?.version === version) {
        send(action, { ...fields, version, confirm: true })
      }
    }
    function replace(patterns, message) {
      confirmQueue('replace', { patterns }, message)
    }
    function parsePatterns() {
      const text = ids.value.trim()
      if (text.length > 512) return
      const patterns = /^\d+(?:\s*,\s*\d+)*$/.test(text) ? text.split(',').map(Number) : []
      if (patterns.length && patterns.length <= catalog.queueLimit && patterns.every(id => id >= 1 && id <= 0xffffffff)) return patterns
    }
    function changePatterns(action) {
      const patterns = parsePatterns()
      if (!patterns) {
        notice.textContent = `Enter up to ${catalog.queueLimit} positive pattern IDs separated by commas.`
        ids.focus()
        return
      }
      if (action === 'replace') replace(patterns, 'Replace the queue? This stops the current drawing.')
      else send(action, { patterns })
    }
    function searchPatterns() {
      const query = search.value.toLowerCase().trim()
      const number = /^#(\d+)$/.exec(query)?.[1]
      results = catalog.patterns.filter(([id, name]) => number ? String(id) === number
        : String(id) === query || name.toLowerCase().includes(query))
      surprise.disabled = !results.length
      const caption = results.length ? `${results.length} designs${results.length > 50 ? ' · first 50' : ''}` : 'No matching designs'
      found.replaceChildren(new Option(caption, ''), ...results.slice(0, 50).map(([id, name]) => new Option(`${name} · #${id}`, id)))
    }
    function setCatalog(data) {
      catalog = data
      catalog.patterns.sort((a, b) => a[1].localeCompare(b[1]))
      names = new Map(catalog.patterns.map(([id, name, lines]) => [id, { name, lines }]))
      delay.replaceChildren(...catalog.autoplay.map(([id, name]) => new Option(name, id)))
      const [min, max] = catalog.drawSpeeds
      speed.min = min
      speed.max = max
      searchPatterns()
    }
    function name(id) {
      return names.get(id)?.name ?? `Pattern #${id}`
    }
    function availability() {
      refresh.disabled = pending
      for (const fields of groups) fields.disabled = pending || !state?.ready || !control
      if (!state) return
      const start = slot(), length = state.queue.length
      play.disabled = prev.disabled = next.disabled = clear.disabled = !length
      choose.disabled = remove.disabled = start < 0
      up.disabled = start < 1
      down.disabled = start < 0 || start >= length - 1
      add.disabled = length >= catalog.queueLimit
      speed.disabled = speedButton.disabled = state.speed === null
      delay.disabled = state.autoplay === null
      repeat.disabled = state.repeat === null
      clean.disabled = state.autoClean === null
    }
    function display(checked) {
      controls.hidden = !state || !catalog
      progress.hidden = true
      if (!state) {
        lighting.forEach(light => light.update())
        title.textContent = 'Table unavailable'
        detail.textContent = ''
        if (shownVersion !== undefined) queued.replaceChildren()
        shownVersion = undefined
        return
      }
      const id = state.queue[state.index]
      title.textContent = [state.playback, id ? name(id) : '', state.error ? `Error ${state.error}` : ''].filter(Boolean).join(' · ')
      const total = names.get(id)?.lines
      const pct = total && state.lines !== null ? Math.min(100, Math.floor(100 * state.lines / total)) : null
      if (pct !== null && [4, 5].includes(state.code)) {
        progress.value = pct
        progress.hidden = false
        progress.title = `${pct}% drawn`
      }
      const downloading = state.code === 13 && state.download !== null ? `Download ${state.download}%` : ''
      detail.textContent = [downloading, !progress.hidden && `${pct}% drawn`, `Checked ${clock.format(checked)}`, state.firmware && `Firmware ${state.firmware}`,
        !control && 'Read only'].filter(Boolean).join(' · ')
      play.textContent = state.code === 6 ? 'Wake & play' : 'Play'
      if (state.version !== shownVersion) {
        queued.replaceChildren(...state.queue.map((id, index) => new Option(`${index + 1}. ${name(id)}`, index)))
        if (!state.queue.length) queued.append(new Option('Queue is empty', ''))
        else if (state.index !== null) queued.value = state.index
        shownVersion = state.version
      }
      speed.value = state.speed ?? ''
      delay.value = state.autoplay ?? ''
      repeat.checked = state.repeat === true
      clean.checked = state.autoClean === true
      lighting[0].fields.querySelector('legend').textContent = state.lights[1] ? 'Top lighting' : 'Lighting'
      lighting.forEach((light, index) => light.update(state.lights[index], state.code === 6, state.maxBrightness))
    }
    async function send(action, fields = {}) {
      const reading = action === 'open' || action === 'status'
      if (pending || active.aborted || !reading && (!control || !state?.ready)) return
      clearTimeout(timer)
      pending = true
      availability()
      notice.textContent = reading ? 'Reading the table…' : 'Sending command…'
      try {
        const response = await request('/oasis', { action, ...fields }, active)
        const result = await response.json().catch(() => ({}))
        if (active.aborted) return
        if (result.catalog) setCatalog(result.catalog)
        state = result.state
        control = result.control
        display(result.checked)
        notice.textContent = response.ok ? reading ? '' : 'Command sent. Latest table status is shown above.'
          : errors[result.error] ?? 'Couldn’t complete the request. Try Refresh.'
        if (response.ok && ['append', 'replace'].includes(action)) stagePatterns([])
        return response.ok && !!state && control
      } catch {
        if (active.aborted) return
        state = undefined
        display()
        notice.textContent = reading ? errors.offline : errors.unconfirmed
      } finally {
        if (!active.aborted) {
          pending = false
          availability()
          if (state?.busy) timer = setTimeout(load, 5_000)
        }
      }
    }
  }

  return { open, close }
}
