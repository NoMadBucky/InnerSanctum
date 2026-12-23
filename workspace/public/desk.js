const $ = selector => document.querySelector(selector)
const topicName = name => name.toLowerCase().replace(/\s+/g, '')

export function bindDesk({ initial, suggestions, projects, currentAlias, request, element, icon, render, showAreas, read, guides, show, signal }) {
  let settings = initial
  let editing
  let saving = false
  const editor = $('#editor')
  // Apply moves in the view. Only an explicit edit to an area saves its links.
  const areas = () => (settings?.areas ?? []).map(area => ({
    ...area, projects: [...new Set(area.projects.map(currentAlias))],
  }))
  const active = () => areas().filter(area => !area.paused)
  const highlighted = () => active().filter(area => area.highlight !== false)
  const hasPhotos = () => !!settings?.nas && new URL(settings.nas).pathname === '/'
  const close = $('#editor .dialog-top button')
  close.onclick = () => editor.close()
  editor.oncancel = event => { if (saving) event.preventDefault() }
  editor.onclose = () => {
    if (signal.aborted) return
    $('#area-form').reset()
    $('#nas-form').reset()
    $('#area-projects').replaceChildren()
    editing = undefined
  }
  const unavailable = 'Private settings are unavailable. Check the workspace data folder on the Mac.'
  if (!settings) {
    $('#desk-error').textContent = unavailable
    for (const id of ['#add-area', '#new-area', '#edit-nas']) $(id).disabled = true
  }

  async function save(change) {
    if (saving || !settings) return
    const error = $(editor.open ? '#editor-error' : '#desk-error')
    error.textContent = ''
    saving = true
    const buttons = document.querySelectorAll('#editor button, #desk button, #areas button')
    for (const button of buttons) button.disabled = true
    try {
      const result = await request('/preferences', { ...change, revision: settings.revision })
      if (signal.aborted) return
      if (!result.ok) {
        const invalid = change.action === 'nas'
          ? 'Enter a private HTTPS address. HTTP is limited to the confirmed Tailscale address and port.'
          : 'Check the area name and related projects.'
        error.textContent = ({
          400: invalid, 409: 'Your settings changed in another tab. Reload to see the latest version.',
          422: 'You can keep up to 100 areas. Remove one before adding another.',
        })[result.status] ?? unavailable
        return
      }
      settings = await result.json()
      if (signal.aborted) return
      if (editor.open) editor.close()
      $('#desk-error').textContent = ''
      if (change.action === 'area' && !change.area.id) $('input[type=search]').value = ''
      render()
    } catch {
      if (!signal.aborted) error.textContent = 'Couldn’t confirm the save. Check your connection to the Mac.'
    } finally {
      saving = false
      for (const button of buttons) button.disabled = false
    }
  }

  function edit(area, nas = false) {
    if (saving || !settings) return
    editing = area
    $('#editor-title').textContent = nas ? 'Synology NAS' : area?.id ? 'Edit area' : 'Add area'
    $('#editor-error').textContent = ''
    $('#area-form').hidden = nas
    $('#nas-form').hidden = !nas
    if (nas) {
      $('#nas-url').value = settings.nas
      $('#nas-hint').textContent = settings.nas.startsWith('http:')
        ? 'Connect Tailscale before opening DSM. This HTTP exception ends if you replace or remove the shortcut.'
        : 'Use the private HTTPS address for DSM or File Station. Synology handles sign-in in a new tab.'
      $('#remove-nas').hidden = !settings.nas
    } else {
      $('#area-name').value = area?.name ?? ''
      $('#area-note').value = area?.note ?? ''
      $('#area-terms').value = area?.terms ?? ''
      $('#area-revisit').value = area?.revisit ?? ''
      $('#area-highlight').checked = area?.highlight !== false
      $('#remove-area').hidden = !area?.id
      for (const { alias, name } of projects.values()) {
        const label = element('label')
        const input = element('input')
        input.type = 'checkbox'
        input.value = alias
        input.checked = area?.projects.includes(alias) ?? false
        label.append(input, name)
        $('#area-projects').append(label)
      }
    }
    editor.showModal()
    editor.scrollTop = 0
    $(nas ? '#nas-url' : '#area-name').focus()
  }
  $('#add-area').onclick = $('#new-area').onclick = () => edit()
  $('#edit-nas').onclick = () => edit(undefined, true)
  $('#area-form').onsubmit = event => {
    event.preventDefault()
    const checked = document.querySelectorAll('#area-projects input:checked')
    save({ action: 'area', area: {
      id: editing?.id, name: $('#area-name').value, note: $('#area-note').value,
      terms: $('#area-terms').value.trim(), revisit: $('#area-revisit').value, highlight: $('#area-highlight').checked,
      projects: [...checked].map(box => box.value), paused: editing?.paused ?? false,
    } })
  }
  $('#remove-area').onclick = () => {
    if (editing && confirm(`Remove “${editing.name}” and its note? Linked projects will stay in the library.`)) {
      save({ action: 'remove', id: editing.id })
    }
  }
  $('#nas-form').onsubmit = event => {
    event.preventDefault()
    save({ action: 'nas', nas: $('#nas-url').value.trim() })
  }
  $('#remove-nas').onclick = () => {
    if (confirm('Remove the Synology shortcut from Inner Sanctum?')) save({ action: 'nas', nas: '' })
  }

  function overview() {
    const nas = settings?.nas
    const name = $('#nas-name')
    name.textContent = 'Synology NAS'
    $('#edit-nas').textContent = nas ? 'Edit' : 'Set up'
    const photos = $('#nas-photos')
    photos.removeAttribute('href')
    if (nas) {
      const link = element('a', 'Synology NAS')
      link.href = nas
      link.title = new URL(nas).host
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.append(icon('out'))
      name.replaceChildren(link)
      if (link.protocol === 'http:') name.append(element('small', 'HTTP · Connect Tailscale first'))
      // Only a DSM root can launch the package. Keep the same approved
      // origin and let DSM handle sign-in; never copy a session token.
      if (link.pathname === '/') {
        photos.href = new URL('?launchApp=SYNO.Foto.AppInstance', link.href).href
      }
    }
    const highlights = $('#highlights')
    const current = highlighted()
    const choices = $('#area-suggestions')
    choices.replaceChildren()
    highlights.replaceChildren()
    if (!current.length) {
      const hint = active().length ? 'Highlight an area to keep it here.'
        : areas().length ? 'All areas are paused.' : 'Keep a question or research topic in view.'
      highlights.append(element('p', settings ? hint : 'Settings unavailable'))
    }
    if (settings) {
      for (const [name, terms, note] of suggestions) {
        if (areas().some(area => topicName(area.name) === topicName(name))) continue
        const add = element('button', `+ ${name}`)
        add.onclick = () => edit({ name, terms, note, projects: [] })
        choices.append(add)
      }
    }
    for (const area of current.slice(0, 4)) {
      const chip = element('button', area.name)
      chip.title = area.note
      chip.onclick = () => showAreas(area.id)
      highlights.append(chip)
    }
    if (current.length > 4) {
      const more = element('button', `+${current.length - 4} more`)
      more.onclick = () => showAreas()
      highlights.append(more)
    }
  }

  function areaCard(area) {
    const row = element('article')
    row.id = `area-${area.id}`
    row.tabIndex = -1
    const info = element('div')
    info.append(element('h3', area.name))
    if (area.note) info.append(element('p', area.note))
    if (area.revisit) info.append(element('small', `Revisit ${area.revisit}`))
    const links = element('div')
    const guide = guides.get(area.name.toLowerCase())
    if (guide) {
      const button = element('button', 'Integration plan')
      button.className = 'text-button'
      button.onclick = () => show(guide)
      links.append(button)
    }
    for (const alias of area.projects) {
      const project = projects.get(alias)
      if (!project) continue
      const link = element('a', project.name)
      link.href = `#project=${alias}`
      link.append(icon('right'))
      links.append(link)
    }
    info.append(links)
    const actions = element('div')
    actions.className = 'actions'
    const editArea = element('button', 'Edit')
    editArea.onclick = () => edit(area)
    const pause = element('button', area.paused ? 'Resume' : 'Pause')
    pause.onclick = () => save({ action: 'area', area: { ...area, paused: !area.paused } })
    if (!area.paused) {
      const star = element('button')
      star.className = 'area-star'
      star.append(icon('star'))
      const marked = area.highlight !== false
      star.setAttribute('aria-pressed', String(marked))
      star.setAttribute('aria-label', `${marked ? 'Unhighlight' : 'Highlight'} ${area.name}`)
      star.onclick = () => save({ action: 'area', area: { ...area, highlight: !marked } })
      const list = active(), index = list.findIndex(row => row.id === area.id)
      actions.append(star)
      for (const [direction, target] of [['up', list[index - 1]], ['down', list[index + 1]]]) {
        const move = element('button', direction === 'up' ? '↑' : '↓')
        move.setAttribute('aria-label', `Move ${direction}: ${area.name}`)
        move.disabled = !target
        move.onclick = () => save({ action: 'move', id: area.id, target: target.id })
        actions.append(move)
      }
      const reading = element('button', 'Read')
      reading.onclick = () => read(area.id)
      actions.append(reading)
    }
    actions.append(editArea, pause)
    row.append(info, actions)
    return row
  }

  return {
    areas, highlighted, edit, showAreas, hasPhotos,
    related(alias) {
      const names = active().filter(area => area.projects.includes(alias)).map(area => area.name)
      return names.length ? `Active areas: ${names.join(' · ')}` : ''
    },
    render(view, filter, projectsOnly) {
      $('#desk').hidden = view !== 'projects' || !!filter || projectsOnly
      $('#photos-row').hidden = $('#desk').hidden || !hasPhotos()
      $('#areas').hidden = view !== 'areas'
      if (!$('#desk').hidden) overview()
      const matches = areas().filter(area => [area.name, area.note, area.terms,
        ...area.projects.map(alias => projects.get(alias)?.name),
      ].join(' ').toLowerCase().includes(filter))
      if (view === 'areas') {
        const current = matches.filter(area => !area.paused)
        const paused = matches.filter(area => area.paused)
        const empty = filter ? 'No active areas match your search.' : 'Add a topic or question to get started.'
        $('#active-areas').replaceChildren(...current.map(areaCard))
        if (!current.length && settings) $('#active-areas').append(element('p', empty))
        $('#paused-title').hidden = !paused.length
        $('#paused-areas').replaceChildren(...paused.map(areaCard))
      }
      return matches
    },
  }
}
