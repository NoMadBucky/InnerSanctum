import { tvControls } from './plex.js'

const time = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/Chicago', timeZoneName: 'short',
}).format

export function bindHDHomeRun({ element, icon, request, signal, homatics, projector, confirmAction }) {
  const dialog = element('dialog')
  dialog.id = 'hdhomerun'
  dialog.className = 'home-device'
  dialog.setAttribute('aria-label', 'HDHomeRun')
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

  function button(label, glyph, run) {
    const control = element('button', label)
    control.type = 'button'
    control.prepend(icon(glyph))
    control.onclick = run
    return control
  }
  function reading(tuner, index) {
    const row = element('div')
    const state = { idle: 'Idle', active: 'In use', unknown: 'Unknown' }[tuner.state]
    row.append(element('strong', `Tuner ${index + 1}`), element('span', state))
    if (tuner.state === 'active') {
      for (const [key, label] of [['strength', 'Signal strength'], ['quality', 'Signal quality'], ['symbol', 'Symbol quality']]) {
        const value = tuner[key]
        row.append(element('small', label), element('small', value === null ? '—' : `${value}%`))
      }
    }
    return row
  }

  function open(preferred) {
    if (signal.aborted || document.hidden || dialog.open) return
    controller = new AbortController()
    const active = controller.signal
    const header = element('div'), heading = element('div')
    const done = button('', 'close', close)
    done.setAttribute('aria-label', 'Close HDHomeRun')
    heading.append(element('small', 'HOME / TV TUNER'), element('h2', 'HDHomeRun'))
    header.className = 'dialog-top'
    header.append(heading, done)
    const content = element('div'), summary = element('div'), status = element('div')
    const refresh = button('Refresh', 'reload', check)
    refresh.setAttribute('aria-label', 'Refresh tuners')
    status.role = 'status'
    summary.className = 'home-device-actions tuner-summary'
    summary.append(status, refresh)
    const slots = element('div'), note = element('small')
    slots.className = 'tuner-pair'
    const controls = element('div'), count = element('small'), lineup = element('div')
    controls.className = 'home-device-actions'
    count.role = 'status'
    lineup.id = 'tuner-lineup'
    const toggle = button('', 'list', () => lineup.hidden ? showChannels() : hideChannels())
    const toggleLabel = element('span')
    toggle.append(toggleLabel)
    toggle.setAttribute('aria-controls', lineup.id)
    controls.append(toggle, count)
    content.className = 'home-device-body'
    const tv = tvControls({ element, icon, request, signal: active, homatics, projector, confirmAction }, 'HDHomeRun', preferred)
    content.append(summary, slots, note)
    if (tv) content.append(tv.box)
    content.append(controls, lineup)
    dialog.append(header, content)
    dialog.showModal()
    dialog.scrollTop = 0
    let loading, canSend
    check()

    function hideChannels() {
      loading?.abort()
      loading = undefined
      tv?.clear()
      toggle.setAttribute('aria-expanded', 'false')
      toggleLabel.textContent = 'Show channels'
      count.textContent = ''
      lineup.hidden = true
      lineup.replaceChildren()
    }
    function reset(message) {
      hideChannels()
      controls.hidden = true
      status.textContent = message
      summary.classList.remove('tuner-busy')
      canSend = false
      slots.replaceChildren()
      note.textContent = ''
    }
    async function check() {
      if (active.aborted || refresh.disabled) return
      const focused = document.activeElement === refresh
      refresh.disabled = true
      reset('Checking tuners…')
      try {
        const response = await request('/hdhomerun', { action: 'status' }, active)
        if (active.aborted) return
        if (response.status === 404) return reset('Connection changed. Reopen Inner Sanctum.')
        if (!response.ok) throw new Error()
        const { checked, model, tuners } = await response.json()
        if (active.aborted) return
        const idle = tuners.filter(tuner => tuner.state === 'idle').length
        const uncertain = tuners.some(tuner => tuner.state === 'unknown')
        const busy = !uncertain && !idle
        canSend = !!tv && !uncertain && !busy
        summary.classList.toggle('tuner-busy', busy)
        const label = uncertain ? 'Availability uncertain' : busy ? 'Both tuners busy' : `${idle} of ${tuners.length} tuners idle`
        status.replaceChildren(element('strong', label), element('small', `${model} · Checked ${time(checked)}`))
        slots.append(...tuners.map(reading))
        const inUse = tuners.filter(tuner => tuner.state === 'active')
        if (busy) note.textContent = 'A recording may be in progress. Wait for a free tuner before changing stations.'
        else if (uncertain) note.textContent = 'Refresh to verify both tuners before changing stations.'
        else if (!inUse.length) note.textContent = 'Signal readings appear when a tuner is in use.'
        else if (inUse.some(tuner => Object.values(tuner).includes(null))) note.textContent = 'A dash means the tuner didn’t report a reading.'
        controls.hidden = false
      } catch {
        if (!active.aborted) reset('Couldn’t verify the tuner. Check its connection and try Refresh.')
      } finally {
        refresh.disabled = false
        if (!active.aborted && focused && document.activeElement === document.body) refresh.focus({ preventScroll: true })
      }
    }
    async function showChannels() {
      loading = new AbortController()
      const job = AbortSignal.any([active, loading.signal])
      toggle.setAttribute('aria-expanded', 'true')
      toggleLabel.textContent = 'Hide channels'
      lineup.hidden = false
      count.textContent = 'Reading saved channels…'
      try {
        const response = await request('/hdhomerun', { action: 'lineup' }, job)
        if (job.aborted) return
        if (response.status === 404) return reset('Connection changed. Reopen Inner Sanctum.')
        if (!response.ok) throw new Error()
        const { channels } = await response.json()
        if (job.aborted) return
        if (!channels.length) {
          count.textContent = 'No saved channels.'
          return
        }
        const search = element('input'), list = element('ul')
        const filters = element('div')
        filters.className = 'home-device-actions'
        // A filter can hide a duplicate, but the TV still receives only a number.
        const counts = new Map()
        for (const { number } of channels) counts.set(number, (counts.get(number) || 0) + 1)
        const stars = channels.filter(channel => channel.favorite).length
        let onlyFavorites = false
        const favorites = button(`Favorites (${stars})`, 'star', () => {
          onlyFavorites = !onlyFavorites
          favorites.setAttribute('aria-pressed', String(onlyFavorites))
          filter()
        })
        favorites.setAttribute('aria-pressed', 'false')
        favorites.disabled = !stars
        search.type = 'search'
        search.placeholder = 'Channel number or station'
        search.setAttribute('aria-label', 'Filter by channel number or station')
        search.autocomplete = 'off'
        search.spellcheck = false
        list.setAttribute('aria-label', 'Saved channels')
        list.tabIndex = 0
        function filter() {
          const query = search.value.trim().toLowerCase()
          const matches = channels.filter(({ name, number, favorite }) => (!onlyFavorites || favorite)
            && (number.includes(query) || name.toLowerCase().includes(query)))
          count.textContent = !matches.length ? 'No matching channels.' : query || onlyFavorites ? `${matches.length} of ${channels.length} channels`
            : `${channels.length} saved channel${channels.length === 1 ? '' : 's'}`
          list.replaceChildren(...matches.map(({ name, number, favorite }) => {
            const item = element('li')
            const selectable = canSend && counts.get(number) === 1
            const row = element(selectable ? 'button' : 'div')
            row.append(element('strong', number), element('span', name))
            if (favorite) {
              const star = element('span', '★')
              star.setAttribute('role', 'img')
              star.setAttribute('aria-label', 'Favorite')
              row.append(star)
            }
            if (selectable) {
              row.type = 'button'
              row.setAttribute('aria-label', `Send channel ${number} · ${name}${favorite ? ' · Favorite' : ''}`)
              row.onclick = () => tv.channel(number, name, job)
            }
            item.append(row)
            return item
          }))
          list.hidden = !matches.length
          list.scrollTop = 0
        }
        search.oninput = filter
        filters.append(search, favorites)
        lineup.append(filters)
        if (canSend) lineup.append(element('small', 'With HDHomeRun Live TV open, choose a station to send its number to the selected screen. Some remotes ignore the decimal point.'))
        if (canSend && counts.size !== channels.length) lineup.append(element('small', 'Stations with duplicate channel numbers are listed for reference only.'))
        lineup.append(list)
        filter()
      } catch {
        if (job.aborted) return
        hideChannels()
        count.textContent = 'Couldn’t read saved channels. Try again.'
      }
    }
  }
  return { open, close }
}
