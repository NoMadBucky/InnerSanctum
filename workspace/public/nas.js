const $ = selector => document.querySelector(selector)
const sizes = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const size = bytes => bytes < 1024 ? `${bytes} B`
  : bytes < 1048576 ? `${sizes.format(bytes / 1024)} KiB` : `${sizes.format(bytes / 1048576)} MiB`

// File Station uses the Photos panel's DSM login, status and page controls.
// Only a deliberate file selection reads bytes. Keep these out of Mac search
// and the separate, opt-in Chat excerpt flow.
export function bindNas({ send, element, icon, report }) {
  const tools = $('#nas-tools')
  const path = $('#nas-trail')
  const search = $('#nas-search')
  const input = search.querySelector('input')
  const status = $('#photo-status')
  const rows = $('#nas-rows')
  const pages = $('#photo-pages')
  const dialog = $('#nas-preview')
  const title = $('#nas-title')
  const content = $('#nas-content')
  let page, preview, trail, offset, filter

  function clearPreview() {
    preview?.abort()
    title.textContent = ''
    content.replaceChildren()
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclose = () => { if (!dialog.open) clearPreview() }
  function clear() {
    page?.abort()
    dialog.close()
    clearPreview()
    path.replaceChildren()
    rows.replaceChildren()
    pages.hidden = true
    $('#photo-prev').onclick = $('#photo-next').onclick = null
  }
  function reset() {
    clear()
    trail = []
    filter = input.value = ''
    offset = 0
    tools.hidden = true
  }
  async function open(item) {
    clearPreview()
    preview = new AbortController()
    const job = preview.signal
    title.textContent = item.name
    content.textContent = 'Reading file…'
    dialog.showModal()
    const { file, error } = await send({ action: 'download', id: item.id }, job)
    if (job.aborted || !dialog.open) return
    if (!file) {
      dialog.close()
      return report(error)
    }
    const url = blob => {
      const link = URL.createObjectURL(blob)
      job.addEventListener('abort', () => URL.revokeObjectURL(link), { once: true })
      return link
    }
    const save = element('a', `Save a copy · ${size(file.size)}`)
    save.className = 'map-link'
    save.download = item.name
    save.href = url(file)
    content.replaceChildren(save)
    const format = item.name.split('.').pop().toLowerCase()
    if (['png', 'gif', 'webp', 'jpg', 'jpeg'].includes(format)) {
      const image = element('img')
      image.alt = item.name
      image.src = url(file.slice(0, file.size, `image/${format === 'jpg' ? 'jpeg' : format}`))
      content.append(image)
    } else if (['txt', 'md', 'csv', 'json'].includes(format) && file.size <= 2 * 1024 * 1024) {
      const text = await file.text()
      if (!job.aborted) content.append(element('pre', text))
    } else content.append(element('p', 'No inline preview for this file.'))
  }
  function crumbs() {
    const names = ['Shared folders', ...trail.map(item => item.name)]
    for (const [depth, name] of names.entries()) {
      if (depth) path.append(icon('right'))
      if (depth === trail.length) return path.append(element('strong', name))
      const button = element('button', name)
      button.onclick = () => {
        ;({ offset, filter } = trail[depth])
        trail.length = depth
        load()
      }
      path.append(button)
    }
  }
  async function load() {
    clear()
    page = new AbortController()
    const job = page.signal
    tools.hidden = false
    crumbs()
    search.hidden = !trail.length
    input.value = filter
    status.textContent = 'Reading folders…'
    const result = await send({ action: 'list', id: trail.at(-1)?.id, offset, filter }, job)
    if (job.aborted) return
    if (result.error) return report(result.error)
    const { items, pageSize, more, total, skipped } = result
    status.textContent = total ? `${offset + 1}–${Math.min(total, offset + pageSize)} of ${total.toLocaleString()}`
      + (skipped ? ` · ${skipped} excluded on this page` : '') : filter ? 'No matches in this folder.' : 'Nothing here yet.'
    for (const item of items) {
      const { folder, name, modified, bytes, downloadable } = item
      const row = element(folder || downloadable ? 'button' : 'div')
      const summary = [folder ? 'Folder' : bytes != null ? size(bytes) : 'File']
      if (modified) summary.push(new Date(modified * 1000).toLocaleString())
      if (!folder && !downloadable) summary.push('Open in DSM')
      row.append(icon(folder ? 'folder' : 'book'), element('strong', name), element('small', summary.join(' · ')))
      if (folder || downloadable) {
        row.append(icon('right'))
        row.onclick = () => {
          if (!folder) return open(item)
          trail.push({ id: item.id, name, offset, filter })
          filter = ''
          offset = 0
          load()
          status.focus()
        }
      }
      rows.append(row)
    }
    pages.hidden = !offset && !more
    pages.querySelector('span').textContent = `Page ${offset / pageSize + 1}`
    for (const [id, step, enabled] of [['#photo-prev', -pageSize, offset], ['#photo-next', pageSize, more]]) {
      $(id).disabled = !enabled
      $(id).onclick = () => { offset += step; load(); status.focus(); tools.scrollIntoView() }
    }
  }
  search.onsubmit = search.onreset = event => {
    event.preventDefault()
    filter = event.type === 'reset' ? '' : input.value.trim()
    offset = 0
    load()
  }
  return { load, reset }
}
