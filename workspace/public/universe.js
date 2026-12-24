// Owner annotations describe the view. File IDs and project aliases always
// come from the current authorized readers. Display text is never interpreted.
const $ = selector => document.querySelector(selector)
const themes = { emerald: 'Emerald', amber: 'Amber', blue: 'Blue' }
const tabs = { files: 'Files', assets: 'Media assets', links: 'Connections' }
const roles = { source: 'Source', reference: 'Reference', export: 'Export', proof: 'Proof', guide: 'Guide', other: 'Other' }
const projectLinks = { requires: 'Requires', uses: 'Uses', related: 'Related to' }
const fileUses = { uses: 'Used by', requires: 'Required by', references: 'Referenced by' }
const fileLinks = { derived: 'Derived from', revision: 'Revision of', companion: 'Companion to', references: 'References' }
const reverse = { requires: 'Required by', uses: 'Used by', related: 'Related to',
  derived: 'Source for', revision: 'Revised as', companion: 'Companion to', references: 'Referenced by' }
const projectDefaults = { accent: 'emerald', start: 'files', purpose: '', relations: [], cover: '' }
const fileDefaults = { role: 'other', version: '', note: '', featured: false, projects: [], relations: [] }
const local = item => ({ ...item, local: true })

export function bindUniverse({ projects, data, request, show, element, signal }) {
  const dialog = $('#metadata-editor')
  const form = dialog.querySelector('form')
  const fields = $('#metadata-fields')
  const warning = $('#metadata-warning')
  const reset = $('#reset-metadata')
  const settings = $('#project-metadata')
  const covers = new Map()
  const originals = new WeakMap()
  let state = data.universe, reader, thumbnails, editor, saving, redraw, project, inspected
  let checked = 0, resolved = false, scans = 0
  // Locations can see a newer revision without fetching the map or its
  // covers. Do not assign that revision to older, still-displayed metadata.
  let latestRevision = state?.revision ?? 0
  const currentFile = item => resolved && item.checked === checked
  const world = alias => state?.projects.find(row => row.alias === alias)
  const description = alias => world(alias)?.display ?? projectDefaults
  const file = id => state?.files.find(row => row.item.id === id)
  const target = id => (file(id) ?? state?.targets.find(row => row.item.id === id))?.item
  const cover = alias => covers.get(alias)?.item
  const eligible = item => item.alias && item.kind === 'image' && item.type && item.type !== 'image/svg+xml' && !item.tooLarge
  function button(name, click) {
    const node = element('button', name)
    node.type = 'button'
    node.onclick = click
    return node
  }
  function projectLink(alias, text) {
    const link = element('a', text)
    link.href = `#explore=${alias}`
    link.onclick = () => { if (link.hash === location.hash) $('#preview').close() }
    return link
  }

  // The owner can replace a project's artwork without changing the pinned
  // poster, copying the original or publishing it through the public shell.
  function paint(img, alias, url) {
    if (signal.aborted) return
    if (alias) {
      img.dataset.poster = alias
      originals.set(img, url)
    }
    img.src = covers.get(alias)?.url || url
  }
  function repaint() {
    for (const img of document.querySelectorAll('#workspace img[data-poster]')) {
      const url = covers.get(img.dataset.poster)?.url || originals.get(img)
      if (url && img.src !== url) img.src = url
    }
    if (project) {
      const button = $('#cover')
      button.setAttribute('aria-label', `View ${cover(project.alias)?.name ?? button.dataset.original}`)
    }
  }
  function clearCovers() {
    thumbnails?.abort()
    for (const { url } of covers.values()) URL.revokeObjectURL(url)
    covers.clear()
  }
  async function updateCovers(snapshot) {
    thumbnails?.abort()
    thumbnails = new AbortController()
    const active = thumbnails.signal
    for (const [alias, prior] of covers) {
      if (description(alias).cover === prior.item.id) continue
      URL.revokeObjectURL(prior.url)
      covers.delete(alias)
    }
    repaint()
    for (const { alias, display } of snapshot?.projects ?? []) {
      if (active.aborted) return
      if (!display.cover || covers.has(alias)) continue
      const item = target(display.cover)
      if (item?.alias !== alias || !eligible(item)) continue
      let url
      try {
        const reply = await request('/library/preview', { id: item.id, thumbnail: true }, active)
        if (!reply.ok || reply.headers.get('Content-Type') !== 'image/png') continue
        const blob = await reply.blob()
        if (active.aborted || signal.aborted || state !== snapshot) return
        url = URL.createObjectURL(blob)
        const image = new Image()
        image.src = url
        await image.decode()
        if (active.aborted || signal.aborted || state !== snapshot) return
        covers.set(alias, { url, item: local(item) })
        url = null
        repaint()
      } catch { /* Retain the reviewed artwork when a thumbnail is unavailable. */ }
      finally { if (url) URL.revokeObjectURL(url) }
    }
  }
  function accept(result, changed = false) {
    const annotated = state?.files.length || result?.files.length
    state = result
    updateCovers(state)
    if (project) describe(project)
    if (inspected) drawFile(inspected)
    redraw?.(changed || !!annotated)
  }
  function retire() {
    reader?.abort()
    reader = null
    resolved = false
    // Clear every reference to a retired ID together, including choices in
    // the project editor. The server preserves an unresolved cover on save.
    if (!state || !inspected && !state.files.length && !state.targets.length) return
    const projects = state.projects.map(row => ({ ...row, display: { ...row.display, cover: '' } }))
    accept({ revision: state.revision, projects, files: [], targets: [] })
  }
  function scanning() {
    if (++scans === 1) retire()
  }
  function cachedIndex({ checked: next, revision }) {
    if (scans || next && next < checked) return
    if (revision > latestRevision) latestRevision = revision
    // A passive Locations lookup can discover a replacement, an expired
    // index or a newer map. Defer resolving its covers until a normal read.
    if (next > checked || (reader || resolved) && (!next || revision !== state?.revision)) {
      checked = Math.max(next, checked)
      retire()
    }
  }
  function index(stamp, rescan) {
    const next = Number(stamp)
    if (next > checked) {
      checked = next
      if (!scans) retire()
    }
    if (rescan) scans--
    if (!next || scans || resolved || reader || saving || data.universe === undefined) return
    resolveIndex()
  }
  function apply(response, result, changed = false) {
    // A newer revision can arrive via a list while a write response is in
    // transit. A newer scan can also change every ID at the same revision.
    const stamp = Number(response.headers.get('X-Library-Checked'))
    if (scans || result.revision < latestRevision || stamp && stamp < checked) return
    latestRevision = result.revision
    // Zero means the Mac has no active index (for example after expiry).
    // A project-only edit can still succeed; keep the last scan watermark.
    if (stamp) checked = stamp
    resolved = !!stamp
    accept(result, changed)
  }
  async function resolveIndex() {
    reader = new AbortController()
    const active = reader.signal
    const prior = state
    try {
      const response = await request('/universe', { action: 'list' }, active)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (!active.aborted && !signal.aborted) apply(response, result)
    } catch {
      if (!signal.aborted && !active.aborted && state === prior) accept(null)
    } finally {
      if (reader?.signal === active) reader = null
    }
  }
  function ensure() {
    if (!resolved && !reader && !scans && data.macFiles && latestRevision) {
      request('/library', { view: 'coverage' }).catch(() => {})
    }
  }
  function related(alias) {
    const entries = []
    for (const row of state?.projects ?? []) {
      for (const { to, kind, reason } of row.display.relations) {
        const outgoing = row.alias === alias
        if (!outgoing && to !== alias) continue
        const other = projects.get(outgoing ? to : row.alias)
        const relation = outgoing ? projectLinks[kind] : reverse[kind]
        if (other) entries.push({ name: other.name, project: other, href: `#explore=${other.alias}`,
          tie: kind, direction: kind === 'related' ? 'both' : outgoing ? 'out' : 'in',
          reason: `${relation} · Owner · ${row.reviewed} · ${reason}` })
      }
    }
    for (const row of state?.files ?? []) {
      const use = row.display.projects.find(edge => edge.to === alias)
      const featured = row.display.featured && row.item.alias === alias
      const front = row.item.id === description(alias).cover
      if (!use && !featured && !front) continue
      const detail = use ? `${use.kind === 'requires' ? 'Requires' : use.kind === 'uses' ? 'Uses' : 'References'} · ${use.reason}`
        : front ? 'Project cover' : 'Featured file'
      entries.push({ ...local(row.item), tie: use?.kind, direction: use ? 'out' : '', reason: `${detail} · Owner · ${row.reviewed}` })
    }
    const image = target(description(alias).cover)
    if (image && !file(image.id)) entries.push({ ...local(image), reason: `Project cover · Owner · ${world(alias).reviewed}` })
    return entries
  }
  function relationList(parent, entries) {
    for (const entry of entries) {
      const go = entry.project ? projectLink(entry.project.alias, entry.name) : button(entry.name, () => show(entry))
      go.append(element('small', entry.reason))
      parent.append(go)
    }
  }
  function describe(item) {
    project = item
    const { purpose, accent, start, cover } = description(item.alias)
    settings.hidden = false
    const top = element('div')
    top.className = 'split'
    top.append(element('h2', 'Project map'))
    settings.replaceChildren(top)
    if (state) top.append(button('Edit project details', () => edit(item)))
    else settings.append(element('small', 'Private map settings unavailable.'))
    if (purpose) settings.append(element('p', purpose))
    const poster = target(cover)
    settings.append(element('p', `${themes[accent]} · Opens with ${tabs[start]} · Cover: ${poster?.name ?? 'Reviewed artwork'}`))
    if (poster) settings.append(element('small', poster.path))
    relationList(settings, related(item.alias))
  }
  function drawFile(item) {
    const pane = $('#file-xray')
    if (!pane) return
    const record = file(item.id)
    const section = element('div')
    section.id = 'file-metadata'
    pane.querySelector('#file-metadata')?.remove()
    const project = projects.get(item.alias)
    const front = description(item.alias).cover === item.id
    const title = element('h4', 'In the project map')
    section.append(title)
    if (record) {
      const { role, version, note, featured } = record.display
      section.append(element('strong', [roles[role], version, featured && 'Featured'].filter(Boolean).join(' · ')))
      if (note) section.append(element('p', note))
      section.append(element('small', `Owner · Reviewed ${record.reviewed}`))
    }
    if (front) section.append(element('strong', `Cover of ${project.name}`))
    if (state && currentFile(item)) {
      const actions = element('div')
      actions.append(button('Edit file details', () => edit(item)))
      if (!front && project && eligible(item)) actions.append(button('Use as project cover', () => edit(project, item)))
      section.append(actions)
    } else {
      const message = !state ? 'Private map settings unavailable.'
        : !resolved && (scans || reader || saving) ? 'Checking the latest map details…'
        : 'Refresh the Mac inventory and reopen this file to edit its details.'
      const status = element('p', message)
      status.role = 'status'
      section.append(status)
    }
    for (const { to, kind, reason } of record?.display.projects ?? []) {
      const link = projectLink(to, `${fileUses[kind]} ${projects.get(to).name}`)
      link.append(element('small', reason))
      section.append(link)
    }
    for (const row of state?.files ?? []) {
      for (const { to, kind, reason } of row.display.relations) {
        const outgoing = row.item.id === item.id
        if (!outgoing && to !== item.id) continue
        const other = outgoing ? target(to) : row.item
        if (!other) continue
        const link = button(`${outgoing ? fileLinks[kind] : reverse[kind]} ${other.name}`, () => show(local(other)))
        link.append(element('small', `${reason} · ${row.reviewed}`), element('small', other.path))
        section.append(link)
      }
    }
    pane.querySelector('.xray-heading').after(section)
  }
  function inspect(item, active) {
    inspected = item
    drawFile(item)
    active.addEventListener('abort', () => { inspected = null }, { once: true })
  }

  function field(parent, label, value, options, limit = 320) {
    const wrap = element('label', label)
    const input = element(options ? 'select' : limit > 100 ? 'textarea' : 'input')
    input.setAttribute('aria-label', label)
    if (options) for (const [key, text] of Object.entries(options)) input.add(new Option(text, key))
    else {
      input.maxLength = limit
      input.spellcheck = false
      input.rows = 2
    }
    input.value = value
    wrap.append(input)
    parent.append(wrap)
    return input
  }
  function relations(title, item, existing, types, files = false) {
    const block = element('fieldset')
    block.append(element('legend', title))
    fields.append(block)
    const list = element('div')
    const rows = new Set()
    const add = button(files ? 'Link a file' : 'Link a project', () => create())
    block.append(list, add)
    function create(edge) {
      const row = element('div')
      row.className = 'metadata-link'
      list.append(row)
      const kind = field(row, 'Relationship', edge?.kind || Object.keys(types)[0], types)
      const choices = { '': files ? 'Choose a result' : 'Choose a project' }
      if (files && edge) choices[edge.to] = target(edge.to).path
      if (!files) for (const project of projects.values()) {
        if (item.local || project !== item) choices[project.alias] = project.name
      }
      const to = field(row, files ? 'Related file' : 'Related project', edge?.to || '', choices)
      if (files) {
        const find = field(row, 'Find a Mac file', '', null, 100)
        to.parentElement.before(find.parentElement)
        find.type = 'search'
        find.placeholder = 'Name or path'
        const active = editor.signal
        let timer, search
        const cancel = () => { clearTimeout(timer); search?.abort() }
        active.addEventListener('abort', cancel, { once: true })
        find.oninput = () => {
          cancel()
          to.replaceChildren(new Option('Type two or more characters', ''))
          if (find.value.trim().length < 2) return
          to.replaceChildren(new Option('Searching…', ''))
          search = new AbortController()
          const job = search.signal
          timer = setTimeout(async () => {
            try {
              const response = await request('/library', { view: 'files', query: find.value }, job)
              if (!response.ok) throw new Error()
              const { items } = await response.json()
              if (job.aborted) return
              const results = items.filter(other => other.id !== item.id)
              to.replaceChildren(new Option(results.length ? 'Choose a result' : 'No matching files', ''),
                ...results.map(other => new Option(other.path, other.id)))
            } catch { if (!job.aborted) to.replaceChildren(new Option('Search unavailable', '')) }
          }, 180)
        }
      }
      const reason = field(row, 'Why are they connected?', edge?.reason || '', null, 240)
      reason.required = to.required = true
      const read = () => ({ kind: kind.value, to: to.value, reason: reason.value.trim() })
      rows.add(read)
      row.append(button('Remove link', () => { rows.delete(read); row.remove(); add.disabled = false; add.focus() }))
      add.disabled = rows.size >= 8
      if (!edge) kind.focus()
    }
    existing.forEach(create)
    return () => Array.from(rows, read => read())
  }
  function edit(item, image) {
    const source = item.local ? item : image
    if (!state || saving || dialog.open || source && !currentFile(source)) return
    editor = new AbortController()
    const revision = state.revision
    const returnTo = item.local || image ? '#file-metadata > div button'
      : project ? '#project-metadata .split button' : '#edit-map'
    const record = item.local ? file(item.id) : world(item.alias)
    const current = record?.display ?? (item.local ? fileDefaults : projectDefaults)
    const action = item.local ? 'file' : 'project'
    const key = item.local ? { id: item.id } : { alias: item.alias }
    $('#metadata-title').textContent = item.name
    fields.replaceChildren(element('p', 'Private map details stay on the Mac. Saving leaves the original files and access permissions unchanged.'))
    warning.textContent = ''
    let read, clearCover
    if (item.local) {
      const role = field(fields, 'File role', current.role, roles)
      const version = field(fields, 'Version label', current.version, null, 64)
      const note = field(fields, 'How this file is used', current.note)
      const featured = element('input')
      featured.type = 'checkbox'
      featured.checked = current.featured
      const pin = element('label', ' Feature on the project map')
      pin.prepend(featured)
      fields.append(pin)
      const uses = relations('Project uses', item, current.projects, fileUses)
      const edges = relations('Related files', item, current.relations, fileLinks, true)
      read = () => ({ role: role.value, version: version.value.trim(), note: note.value.trim(), featured: featured.checked,
        projects: uses(), relations: edges() })
    } else {
      const poster = image || target(current.cover)
      const choices = { '': 'Reviewed artwork' }
      if (poster) choices[poster.id] = poster.name
      const cover = field(fields, 'Project cover', poster?.id || '', choices)
      if (poster) fields.append(element('small', poster.path))
      fields.append(element('small', 'Choose another image in File X-Ray. This cover appears on the shelf, in the Orb and on the project map.'))
      const purpose = field(fields, 'Purpose in the larger project', current.purpose)
      const accent = field(fields, 'Map color', current.accent, themes)
      const start = field(fields, 'Open project with', current.start, tabs)
      const edges = relations('Project connections', item, current.relations, projectLinks)
      read = () => ({ purpose: purpose.value.trim(), accent: accent.value, start: start.value, cover: cover.value, relations: edges() })
      clearCover = () => current.cover && !cover.value
    }
    async function save(remove) {
      if (saving) return
      if (source && !currentFile(source)) {
        warning.textContent = 'The Mac inventory changed. Reopen this file before saving.'
        return
      }
      const change = remove ? { action: `reset-${action}` } : { action, display: read() }
      if (!remove && clearCover?.()) change.clearCover = true
      saving = form.inert = true
      warning.textContent = 'Saving…'
      try {
        const response = await request('/universe', { ...change, revision, ...key })
        if (signal.aborted) return
        if (!response.ok) {
          warning.textContent = ({ 400: 'Check the cover and relationships. Choose a previewable image and give each destination one reason.',
            409: 'These records changed. Close this editor and refresh the page before saving.',
            422: 'The private map is full. Reset unused details before adding more.' })[response.status] || 'Map settings unavailable.'
          return
        }
        const result = await response.json()
        if (signal.aborted) return
        const restore = dialog.open
        dialog.close()
        apply(response, result, true)
        if (restore) $(returnTo)?.focus({ preventScroll: true })
      } catch { if (!signal.aborted) warning.textContent = 'Couldn’t confirm this save. Refresh to check your changes.' }
      finally {
        saving = form.inert = false
        if (!signal.aborted && checked && !resolved && !reader && !scans) resolveIndex()
      }
    }
    reset.hidden = !record
    reset.onclick = () => { if (confirm('Remove these map details and outgoing links? Original files will stay in place.')) save(true) }
    form.onsubmit = event => { event.preventDefault(); save(false) }
    dialog.showModal()
    dialog.scrollTop = 0
  }
  dialog.querySelector('.dialog-top button').onclick = () => { if (!saving) dialog.close() }
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    if (dialog.open) return
    editor?.abort()
    fields.replaceChildren()
    reset.onclick = form.onsubmit = null
  }
  function close() {
    project = null
    dialog.close()
    settings.replaceChildren()
  }
  signal.addEventListener('abort', () => {
    close()
    reader?.abort()
    editor?.abort()
    clearCovers()
    state = inspected = redraw = null
  }, { once: true })
  return { paint, cover, scanning, index, cachedIndex, inspect, describe, close, related, description, file, edit, ensure, editable: () => !!state,
    inventory: () => ({ checked, revision: latestRevision, resolved, scanning: !!scans }),
    snapshot: () => state,
    observe(callback) { redraw = callback } }
}
