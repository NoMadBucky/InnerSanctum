// A signed-in trial catalog. Only approved sample IDs reach the preview
// reader. Favorites, album membership and covers live in this tab's copy.
const $ = selector => document.querySelector(selector)
const needsReview = item => item.nas !== 'Verified' || item.backup !== 'Verified'
const count = n => `${n} item${n === 1 ? '' : 's'}`
const date = (value, options) => value ? new Date(`${value}T12:00`).toLocaleDateString(undefined, options) : 'Undated'
const edits = {
  Monochrome: 'grayscale(1) contrast(1.16)',
  Amber: 'sepia(.46) contrast(1.1) saturate(1.45)',
  Cyanotype: 'grayscale(1) sepia(.85) hue-rotate(145deg) saturate(1.9) contrast(1.18)',
}

// Keep each month in reading order. Divide the available width by the
// aspect ratios in each row, balancing the final two rows to avoid orphans.
function fitRows(group, columns) {
  const width = group.clientWidth
  if (!width) return
  const tiles = [...group.children]
  const gap = parseFloat(getComputedStyle(group).columnGap)
  for (let i = 0; i < tiles.length;) {
    const left = tiles.length - i
    const n = left === columns + 1 && columns > 2 ? columns - 1 : Math.min(left, columns)
    const row = tiles.slice(i, i + n)
    const total = row.reduce((sum, tile) => sum + Number(tile.dataset.ratio), 0)
    const height = Math.min((width - gap * (n - 1)) / total, width / columns)
    for (const tile of row) {
      tile.style.width = `${Math.floor(height * Number(tile.dataset.ratio))}px`
      tile.style.height = `${Math.round(height)}px`
    }
    i += n
  }
}

export function bindPhotoSample({ sample, request, element, icon, image, signal, viewer }) {
  const { items, albums } = sample
  const byId = new Map(items.map(item => [item.id, item]))
  const panel = $('#photo-sample')
  const title = $('#sample-title')
  const grid = $('#sample-grid')
  const query = $('#sample-search')
  const year = $('#sample-year')
  const month = $('#sample-month')
  const format = $('#sample-format')
  const storage = $('#sample-storage')
  const density = $('#sample-density input')
  const refine = $('#sample-refine')
  const clear = $('#reset-sample')
  const back = $('#all-albums')
  const collections = [
    { name: 'All photos', icon: 'squares', include: () => true },
    { name: 'Favorites', icon: 'heart', include: item => item.favorite },
    { name: 'Videos', icon: 'play', include: item => item.video },
    { name: 'Needs review', icon: 'storage', include: needsReview },
  ]
  const albumList = { name: 'Albums', icon: 'albums' }
  let view = collections[0]
  let results = [], dirty = false
  const members = collection => collection.ids ? collection.ids.map(id => byId.get(id)) : items.filter(collection.include)
  const cover = album => byId.get(album.cover ?? album.ids[0])
  const inAlbums = item => albums.filter(album => album.ids.includes(item.id))
  const copyFilters = {
    'NAS verified': item => item.nas === 'Verified',
    'NAS incomplete': item => item.nas !== 'Verified',
    'Backup unverified': item => item.backup !== 'Verified',
  }

  function thumbnail(target, item) {
    if (!item) return target.append(icon('albums'))
    const img = element('img')
    img.alt = ''
    img.draggable = false
    img.onerror = () => img.replaceWith(element('span', 'Preview unavailable'))
    target.append(img)
    image({ id: `sample:${item.id}:thumb`, type: 'image/webp' }).then(url => {
      if (img.isConnected && !signal.aborted) img.src = url
    }, img.onerror)
  }
  function clearFilters() {
    query.value = year.value = month.value = format.value = storage.value = ''
    months()
  }
  function choose(collection) {
    view = collection
    clearFilters()
    refine.setAttribute('aria-expanded', 'false')
    render()
    title.focus({ preventScroll: true })
    if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' })
  }
  const links = new Map()
  for (const collection of [...collections, albumList, ...albums]) {
    const button = element('button')
    button.append(element('span'), collection.name, element('small'))
    button.onclick = () => choose(collection)
    if (collection.icon) button.firstChild.append(icon(collection.icon))
    $(collection.ids ? '#sample-albums' : '#sample-views').append(button)
    links.set(collection, button)
  }
  function updateRail() {
    for (const [collection, button] of links) {
      if (collection === view) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
      const n = collection === albumList ? albums.length : members(collection).length
      button.lastChild.textContent = n
      button.setAttribute('aria-label', `${collection.name}, ${n}`)
      if (collection.ids) {
        button.firstChild.replaceChildren()
        thumbnail(button.firstChild, cover(collection))
      }
    }
  }
  back.onclick = () => choose(albumList)
  $('.sample-home').onclick = () => $('#go-home').click()
  const years = [...new Set(items.map(item => item.date?.slice(0, 4)).filter(Boolean))]
  year.add(new Option('All years', ''))
  for (const value of years) year.add(new Option(value, value))
  if (items.some(item => !item.date)) year.add(new Option('Undated', 'undated'))
  function months() {
    const values = items.filter(item => item.date?.startsWith(year.value)).map(item => item.date.slice(5, 7))
    month.replaceChildren(new Option('All months', ''))
    for (const value of [...new Set(values)].sort()) {
      month.add(new Option(date(`2000-${value}-01`, { month: 'long' }), value))
    }
    month.disabled = !values.length
  }
  months()
  format.add(new Option('All formats', ''))
  const formats = new Set(items.map(item => item.format))
  for (const value of [...formats].sort()) format.add(new Option(value, value))
  storage.add(new Option('All copies', ''))
  for (const value of Object.keys(copyFilters)) storage.add(new Option(value, value))
  year.onchange = () => { months(); render() }
  month.onchange = format.onchange = storage.onchange = query.oninput = () => render()
  refine.onclick = () => refine.setAttribute('aria-expanded', String(refine.getAttribute('aria-expanded') !== 'true'))
  clear.onclick = () => { clearFilters(); render(); query.focus() }

  let fittedWidth = 0
  function fit() {
    const width = grid.clientWidth
    if (!width) return
    fittedWidth = width
    const sizes = width < 620 ? [Math.max(3, Math.round(width / 96)), Math.max(2, Math.round(width / 172)), 1]
      : [Math.max(6, Math.round(width / 130)), Math.max(4, Math.round(width / 210)),
        Math.max(3, Math.round(width / 330)), Math.max(2, Math.round(width / 525)), Math.round(width / 875)]
    if (Number(density.max) !== sizes.length) {
      const level = (density.valueAsNumber - 1) / (Number(density.max) - 1)
      density.max = sizes.length
      density.valueAsNumber = 1 + Math.round(level * (sizes.length - 1))
    }
    for (const group of grid.querySelectorAll('.sample-tiles')) fitRows(group, sizes[density.valueAsNumber - 1])
    $('#sample-density button:first-child').disabled = density.value === density.min
    $('#sample-density button:last-child').disabled = density.value === density.max
  }
  // A row resize changes the height of the grid. Only refit for a width
  // change, outside the observer delivery cycle (including WebKit).
  let pendingFit
  const resize = new ResizeObserver(() => {
    if (grid.clientWidth === fittedWidth || !grid.clientWidth) return
    cancelAnimationFrame(pendingFit)
    pendingFit = requestAnimationFrame(fit)
  })
  resize.observe(grid)
  density.oninput = fit
  $('#sample-density button:first-child').onclick = () => { density.stepDown(); fit() }
  $('#sample-density button:last-child').onclick = () => { density.stepUp(); fit() }

  function albumTile(album) {
    const button = element('button')
    const art = element('span')
    thumbnail(art, cover(album))
    button.append(art, element('strong', album.name), element('small', count(album.ids.length)))
    button.onclick = () => choose(album)
    return button
  }
  function photoTile(item, position) {
    const button = element('button')
    button.dataset.ratio = Math.min(2, Math.max(.85, item.ratio))
    const review = item.nas !== 'Verified' ? `NAS: ${item.nas}` : `Backup: ${item.backup}`
    const description = [item.title, item.place, item.format, item.favorite && 'Favorite', needsReview(item) && review]
    button.setAttribute('aria-label', description.filter(Boolean).join(' · '))
    thumbnail(button, item)
    const type = element('small', item.video ?? item.format)
    if (item.video) type.prepend(icon('play'))
    const marks = element('span')
    marks.className = 'tile-marks'
    if (item.favorite) marks.append(icon('heart'))
    if (needsReview(item)) {
      const pending = element('span')
      pending.title = `NAS: ${item.nas} · Backup: ${item.backup}`
      pending.append(icon('storage'))
      marks.append(pending)
    }
    button.append(type, marks, element('strong', item.title))
    if (view.include === needsReview) button.append(element('em', review))
    button.onclick = () => open(position)
    return button
  }
  function render() {
    const listing = view === albumList
    grid.replaceChildren()
    grid.classList.toggle('cover-grid', listing)
    title.textContent = view.name
    back.hidden = !view.ids
    query.parentElement.hidden = $('#sample-tools').hidden = listing
    updateRail()
    if (listing) {
      $('#sample-tally').textContent = `${albums.length} albums`
      grid.append(...albums.map(albumTile))
      return
    }
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const filters = [year, month, format, storage].filter(input => input.value).length
    refine.querySelector('span').textContent = filters || ''
    clear.hidden = !(words.length || filters)
    results = members(view).filter(item => {
      if (year.value && (item.date?.slice(0, 4) ?? 'undated') !== year.value) return false
      if (month.value && item.date?.slice(5, 7) !== month.value) return false
      if (format.value && item.format !== format.value) return false
      if (storage.value && !copyFilters[storage.value](item)) return false
      if (!words.length) return true
      const text = [item.title, item.place, item.date, date(item.date, { month: 'long' }), item.camera, item.source,
        item.format, item.files, item.exposure, item.video && 'video', item.favorite && 'favorite',
        `NAS ${item.nas}`, `Backup ${item.backup}`, ...inAlbums(item).map(album => album.name)].filter(Boolean).join(' ').toLowerCase()
      return words.every(word => text.includes(word))
    })
    const videos = results.filter(item => item.video).length
    const photos = results.length - videos
    $('#sample-tally').textContent = [
      photos && `${photos} photo${photos === 1 ? '' : 's'}`, videos && `${videos} video${videos === 1 ? '' : 's'}`,
    ].filter(Boolean).join('  ·  ') || 'No items'
    if (!results.length) {
      grid.append(element('p', clear.hidden ? 'This collection is empty. Open a photo in All photos to add it here.'
        : 'No matches in this collection. Try another search or clear the filters.'))
      return
    }
    let previous, group
    for (const [position, item] of results.entries()) {
      const label = view.ids ? '' : date(item.date, { month: 'long', year: 'numeric' })
      if (previous !== label) {
        previous = label
        if (label) grid.append(element('h2', label))
        group = element('div')
        group.className = 'sample-tiles'
        grid.append(group)
      }
      group.append(photoTile(item, position))
    }
    fit()
  }

  function drawInfo(item, info) {
    const fields = element('dl')
    const add = (label, value, status = false) => {
      const field = element('dd', value)
      if (status) field.className = value === 'Verified' ? 'copy-ok' : 'copy-check'
      fields.append(element('dt', label), field)
      return field
    }
    add('Location', item.place)
    add('Captured', date(item.date, { dateStyle: 'long' }))
    add('Camera', item.camera)
    add('Settings', item.exposure)
    add('Format', item.format)
    add('Source files', item.files)
    const rendition = add('Displayed', 'Loading…')
    add('Source', item.source)
    add('Synology NAS', item.nas, true)
    add('Backup', item.backup, true)
    const membership = element('div')
    membership.className = 'album-membership'
    for (const album of albums) {
      const label = element('label')
      const box = element('input')
      box.type = 'checkbox'
      box.checked = album.ids.includes(item.id)
      label.append(box, album.name)
      const pin = element('button')
      function updateCover() {
        pin.hidden = !box.checked
        pin.disabled = album.cover === item.id
        pin.textContent = pin.disabled ? 'Cover' : 'Set cover'
        pin.setAttribute('aria-label', `${pin.textContent} · ${album.name}`)
      }
      box.onchange = () => {
        if (box.checked) album.ids.push(item.id)
        else album.ids = album.ids.filter(id => id !== item.id)
        if (!album.ids.includes(album.cover)) album.cover = album.ids[0]
        dirty = true
        updateCover()
      }
      pin.onclick = () => {
        album.cover = item.id
        dirty = true
        updateCover()
        box.focus()
      }
      updateCover()
      const row = element('div')
      row.append(label, pin)
      membership.append(row)
    }
    const note = 'Source files and copy status are simulated.'
    info.replaceChildren(element('h3', 'Sample metadata'), element('p', item.video ? note : `${note} This sample displays a WebP preview.`),
      fields, element('h3', 'Albums'), membership,
      element('p', 'Changes last until you lock or reload.'), element('small', `Credit: ${item.credit}`))
    info.scrollTop = 0
    return rendition
  }

  async function load(item, job, rendition, { frame, zoom, compare }) {
    const video = item.video && element('video')
    const candidates = video ? [
      ['mp4', 'video/mp4', 'avc1.64001F, mp4a.40.2'], ['webm', 'video/webm', 'vp9, opus'],
    ].filter(([, type, codecs]) => video.canPlayType(`${type}; codecs="${codecs}"`)) : [['', 'image/webp']]
    let poster
    if (video) {
      poster = element('img')
      poster.alt = `${item.title} · Still frame`
      image({ id: `sample:${item.id}:poster`, type: 'image/webp' }).then(url => {
        if (job.aborted) return
        video.poster = poster.src = url
      }).catch(() => {})
    }
    function fail() {
      if (job.aborted) return
      frame.replaceChildren(element('p', video ? 'This browser could not play the sample clip.' : 'Preview unavailable.'))
      rendition.textContent = 'Unavailable'
      if (video) {
        poster.onload = () => {
          if (job.aborted) return
          frame.prepend(poster)
          rendition.textContent = 'Still frame only'
        }
        if (poster.naturalWidth) poster.onload()
      }
      compare.disabled = zoom.disabled = true
    }
    async function attempt() {
      if (job.aborted) return
      const choice = candidates.shift()
      if (!choice) return fail()
      const [extension, type] = choice
      const id = `sample:${item.id}` + (extension ? `:${extension}` : '')
      try {
        const response = await request('/preview', { id }, job)
        if (!response.ok || response.headers.get('Content-Type') !== type) return attempt()
        const blob = await response.blob()
        if (job.aborted) return
        const url = URL.createObjectURL(blob)
        job.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
        if (video) {
          video.controls = video.playsInline = video.disablePictureInPicture = video.disableRemotePlayback = true
          video.setAttribute('aria-label', item.title)
          video.onerror = attempt
          video.onloadeddata = () => { rendition.textContent = extension === 'mp4' ? 'MP4 · H.264' : 'WebM · VP9' }
          video.src = url
          frame.replaceChildren(video)
          return
        }
        const original = element('img')
        original.alt = item.title
        original.src = url
        await original.decode()
        if (job.aborted) return
        const edit = original.cloneNode()
        edit.alt = `${item.title} · ${item.edit} edit`
        edit.style.filter = edits[item.edit]
        const figure = (img, label) => {
          const node = element('figure')
          node.append(img, element('figcaption', label))
          return node
        }
        frame.replaceChildren(figure(original, 'Original preview'), figure(edit, `Sample edit · ${item.edit}`))
        rendition.textContent = item.format === 'Live Photo' ? 'WebP · Still only' : 'WebP preview'
        compare.disabled = zoom.disabled = false
      } catch { if (!job.aborted) return attempt() }
    }
    if (video) job.addEventListener('abort', () => {
      video.onerror = video.onloadeddata = null
      video.pause()
      video.removeAttribute('src')
      video.load()
    }, { once: true })
    await attempt()
  }
  function open(position) {
    dirty = false
    viewer.open({ label: 'Sample library', items: results, thumbnail, drawInfo, load,
      changed() { dirty = true },
      dismiss(item, index) {
        if (dirty) render()
        const buttons = grid.querySelectorAll('.sample-tiles button')
        return buttons[results.indexOf(item)] ?? buttons[Math.min(index, buttons.length - 1)] ?? title
      },
    }, position)
  }
  signal.addEventListener('abort', () => {
    resize.disconnect()
    cancelAnimationFrame(pendingFit)
  }, { once: true })
  return {
    show(visible) {
      if (panel.hidden === !visible) return
      panel.hidden = !visible
      if (visible) render()
      else {
        viewer.close()
        grid.replaceChildren()
        clearFilters()
        refine.setAttribute('aria-expanded', 'false')
        view = collections[0]
      }
    },
  }
}

// Both contact sheets use one dialog. The caller owns its file references,
// thumbnails and details. Every change of frame cancels the previous load.
export function bindPhotoViewer({ signal, element, icon }) {
  const viewer = $('#sample-viewer')
  const overlay = matchMedia('(max-width: 1049px)')
  const strip = $('#sample-strip')
  const frame = $('#sample-frame')
  const info = $('#sample-info')
  const details = $('#sample-details')
  const compare = $('#sample-compare')
  const zoom = $('#sample-zoom')
  const favorite = $('#sample-favorite')
  const prev = $('#viewer-prev')
  const next = $('#viewer-next')
  let sheet, index, media, pinned, pairing
  const active = () => sheet?.items[index]
  function unpin() {
    pairing?.abort()
    pairing = pinned = null
  }
  function stop() {
    media?.abort()
    frame.replaceChildren()
  }
  function setDetails(visible) {
    info.hidden = !visible
    details.setAttribute('aria-expanded', String(visible))
    const covered = visible && overlay.matches
    strip.inert = frame.parentElement.inert = covered
    if (covered) {
      frame.querySelector('video')?.pause()
      info.focus({ preventScroll: true })
    } else if (!visible) details.focus({ preventScroll: true })
  }
  overlay.addEventListener('change', () => { if (viewer.open) setDetails(false) }, { signal })
  function display(mode = '') {
    if (overlay.matches && !info.hidden && mode) setDetails(false)
    frame.dataset.mode = mode
    compare.title = !sheet.canPair ? 'Compare with edit (C)' : pinned ? 'End comparison (C)' : 'Pin this photo and compare with another (C)'
    compare.setAttribute('aria-pressed', String(mode === 'compare'))
    zoom.setAttribute('aria-pressed', String(mode === 'zoom'))
    frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2
    frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2
    frame.tabIndex = mode === 'zoom' ? 0 : -1
    if (mode === 'zoom') frame.focus({ preventScroll: true })
    else if (document.activeElement === frame) zoom.focus({ preventScroll: true })
  }
  function go(position) {
    if (!sheet || position < 0 || position >= sheet.items.length) return
    const focused = document.activeElement
    const fromStrip = strip.contains(focused)
    const fromInfo = info.contains(focused)
    stop()
    index = position
    const item = active()
    if (pinned && (pinned === item || !sheet.canPair(item))) unpin()
    $('#sample-caption').textContent = item.title
    const type = item.cameraJpeg ? 'CR2 · Camera JPEG' : item.format
    $('#sample-position').textContent = `${sheet.label} · ${index + 1} of ${sheet.items.length} · ${type}`
    prev.disabled = index === 0
    next.disabled = index === sheet.items.length - 1
    favorite.setAttribute('aria-pressed', String(!!item.favorite))
    compare.hidden = zoom.hidden = !!item.video
    if (sheet.canPair) compare.hidden = !sheet.canPair(item) || !sheet.items.some(other => other !== item && sheet.canPair(other))
    compare.disabled = zoom.disabled = true
    display(pinned ? 'compare' : '')
    const rendition = sheet.drawInfo(item, info, go)
    const current = strip.querySelector('[aria-current]')
    if (current) {
      current.removeAttribute('aria-current')
      current.tabIndex = -1
    }
    const selected = strip.children[index]
    selected.tabIndex = 0
    selected.setAttribute('aria-current', 'true')
    if (fromInfo) info.focus({ preventScroll: true })
    else if (fromStrip || !viewer.contains(document.activeElement) || focused.disabled || focused.hidden) {
      const target = strip.inert ? info : selected
      target.focus({ preventScroll: true })
    }
    strip.scrollLeft += selected.getBoundingClientRect().left + selected.offsetWidth / 2
      - strip.getBoundingClientRect().left - strip.clientWidth / 2
    frame.append(element('p', 'Loading preview…'))
    media = new AbortController()
    sheet.load(item, media.signal, rendition, { frame, zoom, compare, pinned, pinSignal: pairing?.signal })
  }
  function open(options, position) {
    sheet = options
    info.setAttribute('aria-label', sheet.label + ' details')
    for (const [i, item] of sheet.items.entries()) {
      const button = element('button')
      button.tabIndex = -1
      button.setAttribute('aria-label', item.title)
      sheet.thumbnail(button, item)
      if (item.video) button.append(icon('play'))
      button.onclick = () => go(i)
      strip.append(button)
    }
    viewer.showModal()
    setDetails(!overlay.matches)
    go(position)
  }
  function close() {
    stop()
    unpin()
    sheet = touch = null
    viewer.close()
    info.replaceChildren()
    strip.replaceChildren()
    $('#sample-caption').textContent = $('#sample-position').textContent = ''
  }
  function dismiss() {
    const item = active(), current = sheet
    close()
    const target = current.dismiss(item, index)
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest' })
  }
  viewer.oncancel = event => {
    event.preventDefault()
    if (overlay.matches && !info.hidden) setDetails(false)
    else dismiss()
  }
  $('#sample-close').onclick = dismiss
  details.onclick = () => setDetails(info.hidden)
  favorite.onclick = () => {
    active().favorite = !active().favorite
    sheet.changed()
    favorite.setAttribute('aria-pressed', String(active().favorite))
  }
  prev.onclick = () => go(index - 1)
  next.onclick = () => go(index + 1)
  compare.onclick = () => {
    if (!sheet.canPair) return display(frame.dataset.mode === 'compare' ? '' : 'compare')
    if (pinned) {
      unpin()
      return go(index)
    }
    pinned = active()
    pairing = new AbortController()
    const eligible = (item, i) => i !== index && sheet.canPair(item)
    const after = sheet.items.findIndex((item, i) => i > index && eligible(item, i))
    go(after < 0 ? sheet.items.findIndex(eligible) : after)
  }
  zoom.onclick = () => {
    if (pinned) {
      unpin()
      frame.querySelector('figure')?.remove()
    }
    display(frame.dataset.mode === 'zoom' ? '' : 'zoom')
  }
  frame.onclick = event => { if (event.target.tagName === 'IMG') zoom.click() }
  viewer.onkeydown = event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.target.tagName === 'VIDEO') return
    const key = event.key.toLowerCase()
    if (event.target === frame && frame.dataset.mode === 'zoom' && key.startsWith('arrow')) return
    const action = { arrowleft: prev, arrowright: next, c: compare, z: zoom, f: favorite, i: details }[key]
    if (!action || action.hidden || action.disabled) return
    event.preventDefault()
    action.click()
  }
  let touch
  frame.addEventListener('touchstart', event => {
    touch = !active()?.video && frame.dataset.mode !== 'zoom' && event.touches.length === 1 ? event.touches[0] : null
  }, { passive: true, signal })
  frame.addEventListener('touchcancel', () => { touch = null }, { signal })
  frame.addEventListener('touchend', event => {
    if (!touch) return
    const dx = event.changedTouches[0].clientX - touch.clientX
    const dy = event.changedTouches[0].clientY - touch.clientY
    if (Math.abs(dx) > Math.max(45, 2 * Math.abs(dy))) go(index + (dx > 0 ? -1 : 1))
    touch = null
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) frame.querySelector('video')?.pause()
  }, { signal })
  signal.addEventListener('abort', close, { once: true })
  return { open, close }
}
