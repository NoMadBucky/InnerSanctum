// The file list describes the original. Preview headers and the browser's
// decoder describe what we're showing, which can be a smaller rendition.
export function fileXRay({ item, project, detail, element, icon, size, locate, reviewImage }) {
  const dialog = detail.closest('dialog')
  const content = element('div')
  content.id = 'file-preview'
  content.className = 'local-preview'
  content.role = 'region'
  content.setAttribute('aria-label', 'File preview')
  content.tabIndex = 0
  const info = element('aside')
  info.id = 'file-xray'
  info.setAttribute('aria-label', 'File X-Ray')
  info.tabIndex = 0

  // On a phone the two panes share the same space. Keep both mounted so
  // inspecting a file doesn't fetch it again or lose the page or zoom.
  const views = element('div')
  views.className = 'xray-views'
  views.role = 'group'
  views.setAttribute('aria-label', 'File view')
  const preview = element('button', 'Preview')
  const inspect = element('button', 'File X-Ray')
  preview.prepend(icon('expand'))
  inspect.prepend(icon('info'))
  preview.setAttribute('aria-controls', content.id)
  inspect.setAttribute('aria-controls', info.id)
  function select(details) {
    preview.setAttribute('aria-pressed', String(!details))
    inspect.setAttribute('aria-pressed', String(details))
    if (details) content.querySelector('video, audio')?.pause()
  }
  preview.onclick = () => select(false)
  inspect.onclick = () => select(true)
  views.append(preview, inspect)
  select(false)

  const tools = element('div')
  tools.className = 'preview-tools xray-tools'
  const heading = element('div')
  heading.className = 'xray-heading'
  const title = element('h3', 'File X-Ray')
  title.prepend(icon('levels'))
  heading.append(title)
  function link(view, name) {
    const anchor = element('a', name)
    anchor.href = `#${view}=${item.alias}`
    anchor.append(icon('right'))
    // Following a link back to the current map won't fire hashchange.
    anchor.onclick = event => {
      if (anchor.hash !== location.hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      dialog?.close()
    }
    return anchor
  }
  if (project && /^[a-z0-9-]+$/.test(item.alias)) {
    const projectLink = link('project', project.name)
    projectLink.prepend(icon('folder'))
    tools.append(projectLink)
    heading.append(link('explore', 'Project map'))
  } else {
    const mac = element('span', 'This Mac')
    mac.prepend(icon('mac'))
    tools.append(mac)
  }

  const path = element('code', `~/${item.path}`)
  const copy = element('button')
  const label = element('span', 'Copy Mac path')
  label.setAttribute('aria-live', 'polite')
  copy.className = 'text-button'
  copy.append(icon('copy'), label)
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(path.textContent)
      label.textContent = 'Copied'
    } catch {
      if (!path.isConnected) return
      select(true)
      path.tabIndex = -1
      path.focus()
      window.getSelection()?.selectAllChildren(path)
      label.textContent = 'Copy selected path manually'
    }
  }
  tools.append(copy)

  function timestamp(value) {
    const date = new Date(value)
    if (value == null || !Number.isFinite(date.getTime())) return 'Unknown'
    const time = element('time', date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'long' }))
    time.dateTime = time.title = date.toISOString()
    return time
  }
  function row(list, key, value) {
    const entry = element('dd')
    entry.append(value)
    list.append(element('dt', key), entry)
  }
  function group(name) {
    const list = element('dl')
    info.append(element('h4', name), list)
    return list
  }
  info.append(heading)
  const original = group('Original file')
  const extension = item.name.match(/\.([^.]+)$/)?.[1].toUpperCase()
  const kind = item.kind === 'other' ? 'file' : item.kind
  row(original, 'Type', extension ? `${extension} ${kind}` : kind)
  const bytes = `${item.size.toLocaleString()} ${item.size === 1 ? 'byte' : 'bytes'}`
  row(original, 'Size', item.size < 1024 ? bytes : `${size(item.size)} · ${bytes}`)
  row(original, 'Modified', timestamp(item.modified))
  const facts = group('Preview')
  facts.setAttribute('aria-live', 'polite')
  const locationInfo = group('Location')
  const parts = item.path.split('/')
  row(locationInfo, 'Source', `This Mac · ${parts[0]}`)
  row(locationInfo, 'Folder', parts.at(-2) ?? 'Unknown')
  row(locationInfo, 'List checked', timestamp(item.checked))
  const scope = element('p', 'The Mac file list doesn’t check for other copies or compare checksums. Version labels and relationships come from your project map.')
  scope.className = 'xray-scope'
  info.append(path, scope)
  for (const [name, symbol, open] of [['Locations and copies', 'copy', locate], ['Review this image', 'photos', reviewImage]]) {
    if (!open) continue
    const action = element('button', name)
    action.className = 'text-button'
    action.prepend(icon(symbol))
    action.onclick = () => {
      dialog?.close()
      open(item)
    }
    info.append(action)
  }
  detail.replaceChildren(views, tools, content, info)
  // A link to another file can replace the focused button inside an open dialog.
  if (dialog?.open && !dialog.contains(document.activeElement)) dialog.querySelector('.dialog-top button')?.focus()

  function status(message, key = 'Showing') {
    facts.replaceChildren()
    row(facts, key, message)
  }
  function media(node, page, pages) {
    const rendered = item.type === 'image/png' && !/\.png$/i.test(item.name)
    status(item.pages ? 'Rendered PDF page (PNG)' : rendered ? 'Rendered image (PNG)' : `Original ${item.kind}`)
    if (item.pages && pages) row(facts, 'Page', `${page} of ${pages}`)
    const width = node.naturalWidth || node.videoWidth
    const height = node.naturalHeight || node.videoHeight
    if (width && height) row(facts, item.type === 'image/svg+xml' ? 'Display size' : 'Dimensions', `${width} × ${height} px`)
    if (Number.isFinite(node.duration)) row(facts, 'Duration', duration(node.duration))
  }
  function textCount(text) {
    // Count code points without making a second copy of the document.
    let count = 0
    for (const character of text) count++
    row(facts, 'Text shown', `${count.toLocaleString()} ${count === 1 ? 'character' : 'characters'}`)
  }
  function image(node, page, pages, direction, load) {
    const controls = element('div')
    controls.className = 'xray-controls'
    const frame = element('div')
    frame.className = 'xray-frame'
    frame.role = 'group'
    frame.setAttribute('aria-label', 'Image preview')
    frame.append(node)
    content.append(controls, frame)
    if (pages > 1) {
      const chooser = element('div')
      chooser.className = 'preview-tools'
      const prev = element('button', 'Previous')
      const next = element('button', 'Next')
      prev.onclick = () => load(page - 1, -1)
      next.onclick = () => load(page + 1, 1)
      prev.disabled = page === 1
      next.disabled = page === pages
      chooser.append(prev, element('span', `Page ${page} of ${pages}`), next)
      controls.append(chooser)
      if (direction && document.activeElement === content) {
        const target = direction > 0 ? next : prev
        if (target.disabled) chooser.querySelector(':enabled').focus()
        else target.focus()
      }
    }
    const zoom = element('button', 'Zoom in')
    zoom.prepend(icon('zoom'))
    zoom.onclick = node.onclick = () => {
      const on = node.classList.toggle('zoom')
      zoom.replaceChildren(icon(on ? 'expand' : 'zoom'), on ? 'Fit preview' : 'Zoom in')
      frame.tabIndex = on ? 0 : -1
    }
    controls.append(zoom)
    return controls
  }
  return { content, status, media, textCount, image }
}

function duration(seconds) {
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const pad = value => String(value).padStart(2, '0')
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(total % 60)}`
}
