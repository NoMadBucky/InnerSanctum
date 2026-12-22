const $ = selector => document.querySelector(selector)
const count = value => value.toLocaleString()
const date = value => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
function size(bytes) {
  const unit = Math.min(4, Math.floor(Math.log2(Math.max(1, bytes)) / 10))
  return `${Number((bytes / 1024 ** unit).toFixed(1))} ${['B', 'KB', 'MB', 'GB', 'TB'][unit]}`
}

// Never navigate to file contents. In particular, SVG is rendered as an
// image with an opaque data origin, never as a same-origin blob document.
function imageURL(blob, signal) {
  if (blob.type === 'image/svg+xml') {
    const reader = new FileReader()
    return new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }
  const url = URL.createObjectURL(blob)
  signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
  return url
}

export function bindFiles({ data, projects, request, element, icon, show, input, row, signal, discuss, verifyTab }) {
  const panel = $('#file-browser')
  const items = $('#file-items')
  const project = $('#file-project')
  const kind = $('#file-kind')
  const order = $('#file-sort')
  const week = $('#file-week')
  const working = $('#file-work')
  const hideWorking = working.querySelector('input')
  const browse = $('#file-folder')
  const summary = $('#file-count')
  const warning = $('#file-warning')
  const refresh = $('#refresh-files')
  const verify = $('#verify-files')
  const pinned = $('#pinned-guides')
  const searchLabel = input.getAttribute('aria-label')
  const highlights = $('#file-matches')
  const recent = $('#recent-files')
  const samples = $('#project-samples')
  let snapshot, view, activeRoute, preset, controller, timer
  let folder = ''
  let page = 0
  let selected = ''
  pinned.querySelector('ul').append(...data.files.map(row))

  function leave() {
    clearTimeout(timer)
    controller?.abort()
    items.replaceChildren()
    samples.replaceChildren()
    $('#project-gallery').hidden = true
    highlights.replaceChildren()
    highlights.hidden = true
    recent.replaceChildren()
    recent.hidden = true
    panel.hidden = true
  }
  signal.addEventListener('abort', leave, { once: true })

  function reset(alias = '') {
    folder = ''
    page = 0
    selected = alias
    kind.value = ''
    week.checked = false
    hideWorking.checked = false
    order.value = view === 'assets' ? 'source' : 'recent'
  }
  function enter(next, alias) {
    view = next
    if (next !== 'files' && next !== 'assets') return
    const changed = activeRoute !== location.hash
    if (changed || preset) {
      reset(alias)
      project.replaceChildren(new Option(view === 'assets' ? 'All projects' : 'All locations', ''),
        ...[...projects.values()].map(p => new Option(p.name, p.alias)))
      project.value = selected
      $('#file-crumbs').replaceChildren()
      $('#file-project-link').hidden = browse.hidden = true
    }
    activeRoute = location.hash
    if (preset || (alias && changed)) input.value = ''
    if (preset === 'week') week.checked = true
    else if (preset === 'largest') order.value = preset
    else if (preset) kind.value = preset
    preset = undefined
  }
  for (const button of document.querySelectorAll('[data-preset]')) {
    button.onclick = () => {
      preset = button.dataset.preset
      location.hash = '#files'
    }
  }
  function labelAssets(link) {
    const total = snapshot?.totals[link.dataset.assets]
    const label = total?.available ? `${count(total.assets)} ${total.assets === 1 ? 'asset' : 'assets'}` : 'Browse assets'
    link.replaceChildren(label, icon('right'))
  }
  function assetLink(project) {
    const link = element('a')
    link.dataset.assets = project.alias
    link.className = 'asset-link'
    link.href = `#assets=${project.alias}`
    link.onclick = () => { activeRoute = undefined }
    labelAssets(link)
    return link
  }
  function projectLinks(item) {
    for (const key of ['files', 'assets']) {
      const link = $(`#project-${key}`)
      link.href = `#${key}=${item.alias}`
      link.onclick = () => { activeRoute = undefined }
      const total = snapshot?.totals[item.alias]?.[key]
      link.replaceChildren(icon(key === 'files' ? 'folder' : 'nodes'), key === 'files' ? 'Project files' : 'All project assets')
      if (total !== undefined) link.append(element('span', count(total)))
    }
  }
  async function forProject(item) {
    $('#project-library').hidden = false
    projectLinks(item)
    if (!data.verified) return
    controller = new AbortController()
    const active = controller.signal
    try {
      const response = await request('/library', { view: 'assets', alias: item.alias, order: 'source' }, active)
      if (!response.ok) return
      const result = await response.json()
      if (active.aborted) return
      snapshot = result
      projectLinks(item)
      if (!result.count) return
      const browseAll = $('#browse-assets')
      browseAll.href = `#assets=${item.alias}`
      browseAll.onclick = () => { activeRoute = undefined }
      browseAll.replaceChildren(`View all ${count(result.count)}`, icon('right'))
      $('#project-gallery').hidden = false
      displayItems(samples, result.items.slice(0, 6), true, active)
    } catch { /* The full gallery link and its refresh control remain available. */ }
  }
  function badges(files, assets) {
    $('[data-view=files] span').textContent = files === undefined ? '' : count(files)
    $('[data-view=assets] span').textContent = assets === undefined ? '' : count(assets)
    for (const link of document.querySelectorAll('#cards [data-assets]')) labelAssets(link)
  }

  async function latest() {
    // Only an explicit passkey unlock can populate the Home strip. Request
    // names and dates; don't load previews until a specific file is chosen.
    if (!data.verified) return
    controller = new AbortController()
    const active = controller.signal
    try {
      const response = await request('/library', { view: 'files', order: 'recent' }, active)
      if (!response.ok) return
      const result = await response.json()
      if (active.aborted) return
      snapshot = result
      badges(result.files, result.assets)
      if (!result.count) return
      recent.append(element('small', 'Recently modified'))
      for (const item of result.items.slice(0, 3)) {
        const button = element('button', item.name)
        button.title = `~/${item.path} · ${date(item.modified)}`
        button.onclick = () => show({ ...item, local: true })
        recent.append(button)
      }
      recent.hidden = false
    } catch { /* The Files tab offers a manual retry if the list is unavailable. */ }
  }

  // A library search can surface files even when no registered project matches.
  // Never prompt for a passkey in response to typing.
  function findFiles(query) {
    const link = element('a', data.verified ? 'Search all files' : 'Verify to search files')
    link.href = '#files'
    link.onclick = () => { activeRoute = undefined }
    highlights.hidden = false
    highlights.append(link)
    if (!data.verified || query.length < 2) return
    controller = new AbortController()
    const active = controller.signal
    timer = setTimeout(async () => {
      try {
        const response = await request('/library', { view: 'files', query }, active)
        if (!response.ok) return
        const result = await response.json()
        if (active.aborted) return
        snapshot = result
        badges(result.count, result.matchingAssets)
        link.replaceChildren(icon('folder'), `${count(result.count)} matching ${result.count === 1 ? 'file' : 'files'}`, icon('right'))
        for (const item of result.items.slice(0, 3)) {
          const button = element('button', item.name)
          button.title = `~/${item.path}`
          button.onclick = () => show({ ...item, local: true })
          highlights.append(button)
        }
      } catch { /* The link still leads to the full Files view and retry controls. */ }
    }, 300)
  }
  verify.onclick = async () => {
    verify.disabled = true
    const feedback = $('#verify-feedback')
    feedback.textContent = 'Follow the passkey prompt on your device.'
    try {
      await verifyTab()
      feedback.textContent = ''
    } catch {
      feedback.textContent = 'Verification didn’t finish. Try your passkey again.'
    } finally {
      verify.disabled = false
    }
  }

  async function read(item, signal, page = 1, pdfText = false, thumbnail = false) {
    const response = await request('/library/preview', { id: item.id, page, pdfText, thumbnail }, signal)
    if (!response.ok) throw new Error()
    const blob = await response.blob()
    signal.throwIfAborted()
    return { blob, pages: Number(response.headers.get('X-Page-Count')), token: response.headers.get('X-Text-Preview') }
  }

  function addText(parent, text, token, label, active) {
    if (active.aborted) return
    const body = element('pre', text || 'No readable text found.')
    if (!token || !text.trim()) return parent.append(body)
    const controls = element('div')
    controls.className = 'excerpt-controls'
    const share = element('button', 'Review in Chat')
    share.className = 'map-link'
    share.prepend(icon('bubble'))
    const hint = element('small')
    let excerpt
    function selection() {
      const selected = window.getSelection()
      const range = selected?.rangeCount && selected.getRangeAt(0)
      const within = range && !range.collapsed && range.startContainer === body.firstChild
        && range.endContainer === body.firstChild
      const start = within ? range.startOffset : 0
      const end = within ? range.endOffset : text.length
      excerpt = { label, token, start, end, text: text.slice(start, end) }
      share.disabled = !excerpt.text.trim() || end - start > 6000
      hint.textContent = share.disabled ? 'Select up to 6,000 characters in the text below.'
        : within ? `${(end - start).toLocaleString()} characters selected.`
          : 'Review all the text below or highlight a shorter excerpt.'
    }
    share.onmousedown = event => event.preventDefault()
    share.onclick = () => discuss(null, excerpt)
    controls.append(share, hint)
    parent.append(controls, body)
    document.addEventListener('selectionchange', selection, { signal: active })
    selection()
  }

  async function preview(item, detail, close) {
    const tools = element('div')
    tools.className = 'preview-tools'
    const copy = element('button', 'Copy Mac path')
    copy.className = 'text-button'
    copy.prepend(icon('copy'))
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(`~/${item.path}`)
        copy.textContent = 'Copied'
      } catch { copy.textContent = 'Select the path above to copy it.' }
    }
    tools.append(element('small', `${size(item.size)} · ${date(item.modified)}`), copy)
    if (item.alias && projects.has(item.alias)) {
      const link = element('a', projects.get(item.alias).name)
      link.href = `#project=${item.alias}`
      link.append(icon('right'))
      tools.append(link)
    }
    const content = element('div')
    content.className = 'local-preview'
    detail.append(tools, content)
    if (item.tooLarge || !item.type) {
      content.append(element('p', `${item.tooLarge ? 'This file exceeds the preview limit.' : 'No browser preview for this format.'} Copy the path and paste it into Finder’s Go to Folder (⇧⌘G) on the Mac.`))
      return
    }
    let current
    async function load(page) {
      current?.abort()
      current = new AbortController()
      const active = AbortSignal.any([close, current.signal])
      content.replaceChildren(element('p', 'Loading preview…'))
      const failed = () => {
        if (!active.aborted) content.replaceChildren(element('p',
          'Preview unavailable. Refresh the file list if the original has changed, or open it in Finder on the Mac.'))
      }
      try {
        const { blob, pages, token } = await read(item, active, page)
        if (active.aborted) return
        content.replaceChildren()
        if (item.extract) content.append(element('small', 'Extracted text · formatting and graphics omitted'))
        if (item.type === 'text/plain') {
          const text = await blob.text()
          addText(content, text, token, item.name, active)
        } else if (item.kind === 'font') {
          const face = new FontFace('LibrarySample', await blob.arrayBuffer())
          await face.load()
          if (active.aborted) return
          document.fonts.add(face)
          active.addEventListener('abort', () => document.fonts.delete(face), { once: true })
          const sample = element('p', 'The quick brown fox jumps over the lazy dog. 0123456789')
          sample.className = 'font-sample'
          content.append(sample)
        } else {
          if (pages > 1) {
            const chooser = element('div')
            chooser.className = 'preview-tools'
            const prev = element('button', 'Previous')
            const next = element('button', 'Next')
            prev.onclick = () => load(page - 1)
            next.onclick = () => load(page + 1)
            prev.disabled = page === 1
            next.disabled = page === pages
            chooser.append(prev, element('span', `Page ${page} of ${pages}`), next)
            content.append(chooser)
          }
          const playable = ['video', 'audio'].includes(item.kind)
          const media = element(playable ? item.kind : 'img')
          media.setAttribute('aria-label', item.name)
          media.onerror = failed
          if (playable) {
            media.controls = true
            media.playsInline = true
            media.disablePictureInPicture = true
            media.disableRemotePlayback = true
            active.addEventListener('abort', () => { media.pause(); media.removeAttribute('src') }, { once: true })
          } else {
            media.alt = item.name
            media.onclick = () => media.classList.toggle('zoom')
          }
          media.src = await imageURL(blob, active)
          if (!active.aborted) content.append(media)
          if (item.pages && !active.aborted) {
            const extract = element('button', 'Show page text')
            extract.className = 'text-button'
            content.append(extract)
            extract.onclick = async () => {
              extract.disabled = true
              extract.textContent = 'Reading this page…'
              try {
                const result = await read(item, active, page, true)
                addText(content, await result.blob.text(), result.token, `${item.name} · Page ${page}`, active)
                extract.remove()
              } catch {
                extract.textContent = 'No selectable text available for this page.'
              }
            }
          }
        }
      } catch { failed() }
    }
    await load(1)
  }

  function draw(result, active) {
    snapshot = result
    page = result.page
    const gallery = view === 'assets'
    const noun = gallery ? 'assets' : 'files'
    badges(result.files, result.assets)
    project.replaceChildren(new Option(gallery ? 'All projects' : 'All locations', ''))
    for (const p of projects.values()) {
      const total = result.totals[p.alias]
      project.add(new Option(`${p.name} · ${count(total?.[view] ?? 0)}`, p.alias))
    }
    project.value = selected
    const link = $('#file-project-link')
    link.hidden = !selected
    if (selected) {
      link.href = `#project=${selected}`
      link.replaceChildren(projects.get(selected).name, icon('right'))
    }
    const crumbs = $('#file-crumbs')
    crumbs.replaceChildren()
    const segments = folder ? folder.split('/') : []
    const root = selected ? projects.get(selected).name : gallery ? 'Project folders' : 'This Mac'
    for (const [i, text] of [root, ...segments].entries()) {
      const button = element('button', text)
      if (i === 0) button.prepend(icon('folder'))
      else crumbs.append(icon('right'))
      button.onclick = () => { folder = segments.slice(0, i).join('/'); update() }
      crumbs.append(button)
    }
    browse.replaceChildren(new Option(folder ? 'Subfolders' : 'Browse folders', ''),
      ...result.folders.map(([name, n]) => new Option(`${name} · ${count(n)}`, name)))
    browse.hidden = !result.folders.length
    const units = result.count === 1 ? noun.slice(0, -1) : noun
    summary.textContent = `${count(result.count)} ${units} · Checked ${new Date(result.checked).toLocaleString()}`
    working.hidden = !result.working && !hideWorking.checked
    working.querySelector('span').textContent = `(${count(result.working)})`
    const unavailable = result.roots.filter(root => !root.available || root.errors).map(root => root.name)
    warning.textContent = selected && !result.totals[selected]?.available
      ? 'A project folder is missing or inaccessible. Results may be incomplete.'
      : unavailable.length ? `Missing or partially accessible: ${unavailable.join(', ')}. Check access on the Mac.` : ''
    items.className = gallery ? 'grid' : 'file-list'
    displayItems(items, result.items, gallery, active)
    if (!result.items.length) items.append(element('p', 'No matches here. Clear filters or choose another folder.'))
    $('#file-pages').hidden = result.pages <= 1
    $('#file-prev').disabled = !page
    $('#file-next').disabled = page + 1 >= result.pages
    $('#file-page').value = page + 1
    $('#file-page').max = result.pages
    $('#file-pages span').textContent = count(result.pages)
  }

  function displayItems(container, records, gallery, active) {
    const thumbs = []
    for (const item of records) {
      const button = element('button')
      button.onclick = () => show({ ...item, local: true })
      const ext = item.name.includes('.') ? item.name.split('.').pop().toUpperCase() : 'File'
      const info = element('span')
      const title = element('strong', item.name)
      const path = item.path.slice(0, item.path.lastIndexOf('/'))
      info.append(title, element('small', gallery ? `${projects.get(item.alias)?.name} · ${ext} · ${size(item.size)}` : path))
      if (gallery) {
        button.className = 'tile local-tile'
        const art = element('span', ext)
        art.className = 'art symbol'
        if ((item.kind === 'image' || item.pages) && item.type && !item.tooLarge) thumbs.push({ art, item })
        else if (item.kind === 'audio' || item.kind === 'video') art.replaceChildren(icon('play'))
        if (container !== samples) info.append(element('small', path))
        button.append(art, info)
      } else {
        const type = element('small', ext.slice(0, 8))
        type.className = 'file-extension'
        button.append(type, info, element('small', size(item.size)), element('small', date(item.modified)), icon('right'))
      }
      button.title = `~/${item.path}`
      container.append(button)
    }
    // Bound the number of in-flight images and discard the entire page on navigation.
    async function thumbnails() {
      while (thumbs.length && !active.aborted) {
        const { art, item } = thumbs.shift()
        try {
          const resize = item.type !== 'image/svg+xml' && (item.pages || item.size > 768 * 1024
            || /\.(heic|heif|tiff?|dng|icns|cr2|nef|arw|psd)$/i.test(item.name))
          const { blob } = await read(item, active, 1, false, resize)
          const image = element('img')
          image.alt = ''
          image.onload = () => {
            if (active.aborted) return
            art.classList.remove('symbol')
            art.replaceChildren(image)
          }
          image.src = await imageURL(blob, active)
        } catch { /* Leave the format label if a thumbnail is unavailable. */ }
      }
    }
    for (let i = 0; i < 3; i++) thumbnails()
  }

  function update(target = 0, rescan = false, wait = 0) {
    controller?.abort()
    clearTimeout(timer)
    controller = new AbortController()
    const active = controller.signal
    items.replaceChildren()
    $('#file-pages').hidden = true
    warning.textContent = ''
    summary.textContent = !snapshot || rescan ? 'Reading file names and dates on this Mac…' : 'Searching…'
    refresh.disabled = true
    timer = setTimeout(async () => {
      try {
        const response = await request('/library', { view, alias: selected, folder, query: input.value, page: target,
          kind: kind.value, order: order.value, week: week.checked, hideWorking: hideWorking.checked, refresh: rescan }, active)
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (!active.aborted) draw(result, active)
      } catch {
        if (!active.aborted) summary.textContent = 'Couldn’t read the file list. Try Refresh or check the workspace on the Mac.'
      } finally {
        if (!active.aborted) refresh.disabled = false
      }
    }, wait)
  }
  function render(next) {
    const query = input.value.trim()
    const projectsOnly = location.hash === '#projects'
    $('.library-title h1').textContent = projectsOnly ? 'Projects' : ({ files: 'Files', assets: 'Assets' })[next] ?? 'Library'
    $('#file-shortcuts').hidden = next !== 'projects' || !!query || projectsOnly
    if (!['assets', 'files'].includes(next)) {
      input.placeholder = 'Search the library'
      input.setAttribute('aria-label', searchLabel)
      leave()
      badges(snapshot?.files, snapshot?.assets)
      if (next === 'projects' && query) findFiles(query)
      else if (next === 'projects') latest()
      return
    }
    highlights.hidden = true
    highlights.replaceChildren()
    view = next
    panel.hidden = false
    const gallery = view === 'assets'
    input.placeholder = gallery ? 'Search project assets' : 'Search file names and paths'
    input.setAttribute('aria-label', input.placeholder)
    $('#scope').textContent = gallery ? 'Media, fonts, design files and documents in registered project folders.'
      : 'Browse originals on this Mac. Select a file to preview it or copy its Finder path.'
    $('#file-verify').hidden = data.verified
    $('#file-tools').hidden = !data.verified
    pinned.hidden = gallery
    if (!data.verified) return
    for (const option of kind.options) option.hidden = gallery && ['code', 'other'].includes(option.value)
    update(0, false, input.value ? 180 : 0)
  }
  function changeProject() {
    activeRoute = `#${view}${selected ? `=${selected}` : ''}`
    history.replaceState(null, '', activeRoute)
    folder = ''
    update()
  }
  project.onchange = () => { selected = project.value; changeProject() }
  browse.onchange = () => { if (browse.value) { folder = [folder, browse.value].filter(Boolean).join('/'); update() } }
  kind.onchange = order.onchange = week.onchange = hideWorking.onchange = () => update()
  refresh.onclick = () => update(0, true)
  $('#clear-files').onclick = () => { reset(); input.value = ''; changeProject() }
  function turn(target) {
    update(target)
    panel.scrollIntoView()
  }
  $('#file-prev').onclick = () => turn(page - 1)
  $('#file-next').onclick = () => turn(page + 1)
  $('#file-page').onchange = event => {
    if (event.target.value && event.target.checkValidity()) turn(event.target.valueAsNumber - 1)
    else event.target.value = page + 1
  }
  function home() {
    activeRoute = preset = undefined
    pinned.open = false
    reset()
  }
  return { render, enter, leave, preview, forProject, assetLink, home }
}
