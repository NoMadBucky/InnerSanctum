import { createCanonReader } from '../canon-reader.js'
import { displayPhoto, mediaURL, pickedPhoto } from '../public/photo-files.js'
import { maxFiles } from '../public/photo-inventory.js'

const size = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2
  ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1024 ** 2).toFixed(2)} MiB`

// A cancelled slice must release its reader slot even if the provider
// has stalled. Blob.arrayBuffer() has no way to stop a pending read.
function readSlice(blob, job) {
  job.throwIfAborted()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    const cancel = () => {
      reader.abort()
      reject(job.reason)
    }
    reader.onloadend = () => {
      job.removeEventListener('abort', cancel)
      if (reader.result && !job.aborted) resolve(new Uint8Array(reader.result))
      else reject(job.reason ?? reader.error)
    }
    reader.readAsArrayBuffer(blob)
    job.addEventListener('abort', cancel, { once: true })
  })
}

// This adapter is for the offline study only. The browser works on explicitly
// selected, local Files. No picker entry can become a Studio or NAS request.
export function bindCanonStudy(controls) {
  const read = createCanonReader((bytes, orientation, oriented, signal) =>
    displayPhoto({ blob: new Blob([bytes], { type: 'image/jpeg' }),
      cameraJpeg: { orientation: oriented ? 1 : orientation } }, signal))
  const sheet = bindCanonSheet(controls)
  const picker = document.getElementById('canon-files')
  const choose = document.getElementById('canon-choose')
  const message = document.getElementById('gather-message')
  const handles = new Map()
  controls.signal.addEventListener('abort', () => handles.clear(), { once: true })
  choose.onclick = () => picker.click()
  picker.onchange = () => {
    const files = [...picker.files]
    picker.value = ''
    if (!files.length || controls.signal.aborted) return
    if (files.length > maxFiles) {
      message.textContent = `Choose up to ${maxFiles} files. The current view is unchanged.`
      return
    }
    const selected = files.map(pickedPhoto).filter(Boolean)
    if (!selected.length) {
      message.textContent = 'No usable filenames. Choose other local examples.'
      return
    }
    handles.clear()
    for (const { id, file } of selected) handles.set(id, file)
    const rows = selected.map(({ id, title, size, format }) => ({ id, title, size, format }))
    sheet.show(rows, async (id, kind, signal) => {
      const file = handles.get(id)
      if (!file) return
      let requested = 0
      const blob = await read({
        size: file.size, current: () => handles.get(id) === file,
        read(offset, length, job) {
          requested += length
          return readSlice(file.slice(offset, offset + length), job)
        },
      }, kind, signal)
      return { blob, requested }
    })
    message.textContent = files.length === rows.length ? '' : `Skipped ${files.length - rows.length} entries with unsupported names or paths.`
  }
  document.getElementById('canon-clear').onclick = () => {
    handles.clear()
    sheet.clear()
    message.textContent = ''
    choose.focus()
  }
}

// Render one page. The reader receives only an opaque selection ID, size
// choice and cancellation signal. Keep full previews only for the open frame.
export function bindCanonSheet({ element, icon, viewer, signal }) {
  const $ = id => document.getElementById(id)
  const grid = $('gather-grid'), query = $('canon-search'), tally = $('canon-count')
  const previous = $('canon-previous'), next = $('canon-next')
  const guide = $('tips'), filmstrip = $('sample-strip')
  const perPage = 12
  let rows = [], read, page, cells = [], urls, watching

  function stopWatching() {
    watching?.disconnect()
    watching = null
    for (const cell of cells) {
      cell.loading?.abort()
      cell.loading = null
    }
  }
  function paint(cell) {
    const { item, button, art, caption, strip, url, missing } = cell
    const label = item.format !== 'CR2' ? 'Unsupported format' : missing ? 'Thumbnail unavailable' : url ? '' : 'Loading…'
    for (const target of [art, strip]) {
      if (!target) continue
      if (url) {
        const image = element('img')
        image.alt = ''
        image.src = url
        target.replaceChildren(image)
      } else target.replaceChildren(icon('photos'))
    }
    art.append(element('small', item.format))
    if (item.favorite) art.append(icon('heart'))
    if (label) art.append(element('em', label))
    const note = item.failed ? 'Preview unavailable' : url ? `${size(cell.requested)} for tile` : missing ? 'Try opening' : ''
    caption.textContent = [size(item.size), note].filter(Boolean).join(' · ')
    button.setAttribute('aria-label', [item.title, label, note, item.favorite && 'Favorite'].filter(Boolean).join(' · '))
  }
  async function tile(cell) {
    const job = cell.loading = new AbortController()
    let result
    try { result = await read(cell.item.id, 'tile', job.signal) }
    catch { /* Keep failed entries in the grid. */ }
    if (job.signal.aborted) return
    cell.loading = null
    const blob = result?.blob
    if (blob?.type === 'image/jpeg' && blob.size && blob.size <= 512 * 1024) {
      cell.url = mediaURL(blob, urls.signal)
      cell.requested = result.requested
    } else cell.missing = true
    paint(cell)
  }
  function watch() {
    if (document.hidden || guide.open || (cells[0]?.strip && filmstrip.inert)) return stopWatching()
    if (watching || !cells.length || signal.aborted) return
    const targets = new Map()
    const observer = watching = new IntersectionObserver(entries => {
      if (watching !== observer) return
      for (const { target, isIntersecting } of entries) {
        const cell = targets.get(target)
        if (!isIntersecting) {
          cell.loading?.abort()
          cell.loading = null
        } else if (!cell.loading && !cell.url && !cell.missing) tile(cell)
      }
    })
    for (const cell of cells) {
      if (cell.url || cell.missing || cell.item.format !== 'CR2') continue
      const target = cell.strip ?? cell.art
      targets.set(target, cell)
      observer.observe(target)
    }
  }
  function drawInfo(item, info) {
    const list = element('dl')
    function add(title, value = '—') {
      const field = element('dd', value)
      list.append(element('dt', title), field)
      return field
    }
    add('File', item.title)
    add('File size', `${item.size.toLocaleString()} bytes`)
    const displayed = add('Displayed', 'Loading…'), dimensions = add('Preview size'), requested = add('Bytes requested')
    info.replaceChildren(element('h3', 'Camera preview'), list,
      element('p', 'The camera JPEG can differ from your edits. Open the original in a RAW editor to check sensor data and sidecars.'),
      element('p', 'The byte count covers this preview request. Your device may read more.'))
    info.scrollTop = 0
    return { displayed, dimensions, requested }
  }
  async function load(openImages, item, job, fields, { frame, zoom, compare, pinned, pinSignal }) {
    // Keep the pinned rendition while stepping through comparisons. Only
    // the open dialog owns these blobs, at most two even during navigation.
    for (const photo of openImages.keys()) {
      if (photo !== pinned && photo !== item) openImages.delete(photo)
    }
    pinSignal?.addEventListener('abort', () => openImages.delete(pinned), { once: true, signal: job })
    const figures = []
    for (const photo of pinned ? [pinned, item] : [item]) {
      const figure = element('figure')
      let image, result
      try {
        if (photo.format === 'CR2') result = openImages.get(photo) ?? await read(photo.id, 'preview', job)
        job.throwIfAborted()
        const blob = result?.blob
        if (blob?.type === 'image/jpeg' && blob.size && blob.size <= 4 * 1024 * 1024) {
          const img = element('img')
          img.alt = photo.title
          img.src = mediaURL(blob, photo === pinned ? AbortSignal.any([job, pinSignal]) : job)
          await img.decode()
          image = img
        }
      } catch { /* An unavailable inspection cannot substitute a thumbnail. */ }
      if (job.aborted) return
      photo.failed = !image
      if (image) openImages.set(photo, result)
      else openImages.delete(photo)
      figure.append(image ?? element('p', 'Preview unavailable'), element('figcaption', photo.title))
      figures.push(figure)
      if (photo === item) {
        fields.displayed.textContent = image ? 'Embedded camera JPEG' : 'Unavailable'
        if (image) fields.dimensions.textContent = `${image.naturalWidth} × ${image.naturalHeight}`
        if (result) fields.requested.textContent = result.requested.toLocaleString()
        zoom.disabled = !image
        compare.disabled = !image && !pinned
      }
    }
    frame.replaceChildren(...figures)
  }
  function open(position) {
    stopWatching()
    const openImages = new Map()
    viewer.open({
      label: 'Camera JPEGs', items: cells.map(cell => cell.item), drawInfo,
      load: (...args) => load(openImages, ...args),
      canPair: item => item.format === 'CR2' && !item.failed,
      thumbnail(target, item) {
        const cell = cells.find(cell => cell.item === item)
        cell.strip = target
        paint(cell)
      },
      changed() {},
      dismiss(item, index) {
        stopWatching()
        for (const cell of cells) {
          cell.strip = null
          paint(cell)
        }
        watch()
        return cells[index].button
      },
    }, position)
    watch()
  }
  function release() {
    stopWatching()
    viewer.close()
    urls?.abort()
    cells = []
    grid.replaceChildren()
  }
  function list(position) {
    release()
    urls = new AbortController()
    page = position
    const terms = query.value.trim().normalize().toLowerCase().split(/\s+/)
    const matches = rows.filter(item => terms.every(word => item.title.normalize().toLowerCase().includes(word)))
    const pages = Math.ceil(matches.length / perPage)
    previous.disabled = !page
    next.disabled = page + 1 >= pages
    previous.hidden = next.hidden = pages < 2
    tally.textContent = !pages ? 'No matching files' :
      `${matches.length} file${matches.length === 1 ? '' : 's'} · Page ${page + 1} of ${pages}`
    const group = element('div')
    grid.append(group)
    for (const item of matches.slice(page * perPage, (page + 1) * perPage)) {
      const button = element('button'), art = element('span'), caption = element('small')
      const index = cells.length, cell = { item, button, art, caption }
      button.onclick = () => open(index)
      button.title = item.title
      button.append(art, element('strong', item.title), caption)
      group.append(button)
      cells.push(cell)
      paint(cell)
    }
    watch()
  }
  function move(position) {
    list(position)
    tally.focus()
    tally.scrollIntoView({ block: 'nearest' })
  }
  previous.onclick = () => move(page - 1)
  next.onclick = () => move(page + 1)
  query.oninput = () => list(0)
  function clear() {
    release()
    rows = []
    read = undefined
    query.value = tally.textContent = ''
    $('canon-tools').hidden = $('canon-clear').hidden = true
    $('canon-start').hidden = false
    $('canon-choose').textContent = 'Choose CR2 files'
  }
  // An inert filmstrip behind Photo info still intersects the viewport.
  const visibility = new MutationObserver(watch)
  visibility.observe(guide, { attributeFilter: ['open'] })
  visibility.observe(filmstrip, { attributeFilter: ['inert'] })
  document.addEventListener('visibilitychange', watch, { signal })
  signal.addEventListener('abort', () => {
    visibility.disconnect()
    clear()
  }, { once: true })
  return {
    clear,
    show(items, reader) {
      if (signal.aborted) return
      rows = items
      read = reader
      query.value = ''
      $('canon-start').hidden = true
      $('canon-tools').hidden = $('canon-clear').hidden = false
      $('canon-choose').textContent = 'Replace selection'
      move(0)
    },
  }
}
