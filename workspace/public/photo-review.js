import { mediaURL } from './photo-files.js'
import { maxReviewBytes, observeImages, planLocation, readProgress, recordProgress, reviewBook, reviewCounts, reviewStages, writeProgress } from './photo-progress.js'
import { gatherImages, macImages, nasBatch, nasImages, nasResult, readImage } from './review-sources.js'

const pageSize = 12
const number = n => n.toLocaleString()
const count = (n, word) => `${number(n)} ${n === 1 ? word : word === 'entry' ? 'entries' : word + 's'}`
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const when = ms => Math.abs(ms) <= 8.64e15 ? date.format(ms) : ''
const lost = new Set(['changed', 'expired', 'setup', 'stale', 'permission', 'ended', 'login', 'tailnet', 'otp'])
const onNas = key => key.startsWith('space:') || key.startsWith('folder:')
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const normalize = s => s.normalize().toLowerCase()
const order = {
  recent: (a, b) => (b.modified ?? 0) - (a.modified ?? 0),
  size: (a, b) => (b.size ?? 0) - (a.size ?? 0),
  name: (a, b) => byName.compare(a.name, b.name),
}

// The book outlives the grid, but never the unlocked tab. Its records have
// no access to the separate, short-lived readers in `active`.
export function bindPhotoReview({ element, icon, signal, request, projects, mac, synology, offline = false }) {
  const panel = document.getElementById('photo-review')
  const $ = id => document.getElementById('review-' + id)
  const grid = $('grid'), detail = $('detail'), query = $('query'), format = $('format')
  const dialog = $('dialog'), body = $('body'), notice = $('notice')
  const active = new Map(), tiles = new Map(), chosen = new Set(), cursors = new Map()
  let book = reviewBook(), scope = '', stage = -1, page = 0, selected, results = []
  let view, listing, sheet, rendering, zoom, nas, macStamp, pendingMac, timer, opening, dirty = false
  const state = item => book.places.get(item.source).states.get(item.reviewKey)
  const placeName = key => active.get(key)?.folder ? `NAS folder · ${active.get(key).folder}` : book.places.get(key).label
  function button(text, run) {
    const b = element('button', text)
    b.onclick = run
    return b
  }
  function changed() {
    dirty = true
    $('save-note').textContent = offline ? 'Practice · Save your changes before reloading.' :
      'Unsaved · Save progress before locking or reloading.'
  }
  function close() {
    zoom?.abort()
    zoom = null
    dialog.close()
    body.replaceChildren()
    $('heading').textContent = ''
    dialog.classList.remove('pr-zoom')
  }
  dialog.querySelector('button').onclick = close
  dialog.oncancel = event => { event.preventDefault(); close() }
  function modal(title, ...nodes) {
    $('heading').textContent = title
    body.replaceChildren(...nodes)
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }
  function confirm(title, text, action, apply) {
    const submit = button(action, () => { close(); apply() })
    submit.className = 'primary compact'
    modal(title, element('p', text), submit, button('Cancel', close))
  }

  function bar(stages) {
    const node = element('span')
    node.className = 'pr-bar'
    node.setAttribute('aria-hidden', 'true')
    for (const i of [2, 1, 0]) {
      if (!stages[i]) continue
      const part = element('span')
      part.dataset.stage = i
      part.style.flexGrow = stages[i]
      node.append(part)
    }
    return node
  }
  function chart() {
    const { stages, total, places, finished } = reviewCounts(book)
    $('total').textContent = `${number(stages[2])} of ${count(total, 'image')} integrated`
    // Rounding to 100% while a single record is outstanding is misleading.
    $('percent').textContent = total ? `${Math.floor(stages[2] * 100 / total)}%` : '—'
    $('meter').replaceChildren(bar(stages))
    const options = $('stages')
    options.replaceChildren()
    for (const [i, label] of [[-1, 'All'], ...reviewStages.entries()]) {
      const filter = button(`${label} · ${number(i < 0 ? total : stages[i])}`, () => {
        stage = i
        resetPage()
        $('stages').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
      })
      filter.dataset.stage = i
      filter.setAttribute('aria-pressed', String(i === stage))
      options.append(filter)
    }
    const partial = places.filter(p => !p.complete).length
    const loaded = [...active.values()].reduce((n, place) => n + place.items.length, 0)
    $('coverage').textContent = [
      `${number(finished)} of ${count(places.length, 'location')} integrated`,
      partial && `${number(partial)} partial`, book.plans.length && `${number(book.plans.length)} still to inventory`,
      total > loaded && `${number(total - loaded)} earlier records outside this view`,
    ].filter(Boolean).join(' · ')
    const history = $('history')
    history.replaceChildren()
    if (!book.history.length) {
      history.append(element('small', 'Add a checkpoint to compare today’s counts with your next review. Saving also records a checkpoint.'))
    }
    for (const point of book.history.slice().reverse()) {
      const { stages: [todo, reviewed, done] } = point
      const row = element('div')
      row.setAttribute('role', 'listitem')
      const summary = `${number(done)} / ${number(todo + reviewed + done)}`
      row.append(element('time', when(point.time)), bar(point.stages), element('strong', summary))
      const description = `${number(todo)} need review, ${number(reviewed)} reviewed, ${number(done)} integrated. ${point.finished} of ${point.locations} locations integrated, ${point.planned} still to inventory.`
      row.title = description
      row.setAttribute('aria-label', `${when(point.time)} · ${description}`)
      history.append(row)
    }
    $('record').disabled = !places.length && !book.plans.length
    $('save').disabled = !!listing || $('record').disabled && !book.history.length
    const list = $('places')
    list.replaceChildren()
    for (const p of [{ key: '', label: 'All locations', total }, ...places]) {
      const select = button('', () => {
        scope = p.key
        resetPage()
        $('places').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
      })
      select.setAttribute('aria-pressed', String(scope === p.key))
      select.append(element('strong', p.key ? placeName(p.key) : p.label), element('span', number(p.total)))
      if (p.key) {
        const source = active.get(p.key)
        const n = source?.items.length ?? 0
        const availability = !source ? 'Earlier listing' : source.items.length && source.items.every(i => i.local && !i.attached)
          ? 'Saved only' : n < p.total ? `${number(n)} here` : ''
        const counts = [
          !p.complete && 'Partial',
          p.stages[0] && `${number(p.stages[0])} to review`,
          p.stages[1] && `${number(p.stages[1])} reviewed`,
          p.stages[2] && `${number(p.stages[2])} integrated`,
          availability,
        ].filter(Boolean)
        select.append(bar(p.stages), element('small', counts.join(' · ') || p.status))
        select.title = `${when(p.checked)} · ${p.stages[0]} need review · ${p.stages[1]} reviewed · ${p.stages[2]} integrated`
      }
      list.append(select)
    }
    $('plans').querySelector('summary').textContent = 'Still to inventory' + (book.plans.length ? ` · ${number(book.plans.length)}` : '')
    $('planned').replaceChildren()
    for (const name of book.plans) {
      const remove = button('Remove', () => {
        book.plans.splice(book.plans.indexOf(name), 1)
        changed()
        chart()
      })
      remove.setAttribute('aria-label', `Remove reminder for ${name}`)
      const line = element('div', name)
      line.append(remove)
      $('planned').append(line)
    }
  }
  $('plan').onclick = () => {
    if (!planLocation(book, $('name').value.trim())) {
      notice.textContent = 'Use a different location name.'
      return
    }
    $('name').value = ''
    notice.textContent = 'Location added to the checklist. Remove the reminder once its images are listed.'
    changed()
    chart()
  }
  $('record').onclick = () => {
    recordProgress(book)
    changed()
    chart()
    notice.textContent = 'Checkpoint added. Save progress to keep it.'
  }
  $('save').onclick = () => confirm('Save private progress?',
    'Download location labels, record identifiers, decisions and the last 365 checkpoints. The file is unencrypted. Keep it private.' +
      (offline ? ' Open it here to resume your practice.' : ' Save Gather inventories separately to match selected files again.'),
    'Download progress', () => {
      const link = element('a')
      const next = { ...book, history: [...book.history] }
      recordProgress(next)
      let text
      try { text = writeProgress(next) } catch {
        notice.textContent = 'The progress file exceeds 20 MiB. Your changes remain in this tab.'
        return
      }
      const url = mediaURL(new Blob([text], { type: 'application/json' }), view.signal)
      link.href = url
      link.download = `Photo-${offline ? 'practice' : 'progress'}-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      book = next
      dirty = false
      $('save-note').textContent = 'Download requested · Check your saved file.'
      chart()
    })
  $('open').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const [file] = $('file').files
    $('file').value = ''
    if (!file || panel.hidden || listing) return
    const job = view.signal
    opening = file
    try {
      if (file.size > maxReviewBytes) throw new Error()
      const bytes = await file.arrayBuffer()
      if (job.aborted || opening !== file || dialog.open) return
      const next = readProgress(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      if ([...next.places.keys()].some(key => key.startsWith('example:') !== offline)) throw new Error()
      const { total, stages } = reviewCounts(next)
      confirm('Open saved progress?', `${count(total, 'image')} · ${number(stages[2])} integrated. This replaces the current decisions and history, then matches records against open listings. ${dirty ? 'You have unsaved changes.' : ''}`,
        'Use this progress', () => {
          let updated
          try { updated = observeImages(next, active.values()) } catch { return invalidFile() }
          book = next
          chosen.clear()
          dirty = false
          $('save-note').textContent = offline ? 'Practice progress opened.' : 'Saved decisions · Availability needs a current listing.'
          if (updated) changed()
          notice.textContent = offline ? 'Your practice decisions and checkpoints are restored.' :
            'Progress opened. List each source again to see its images. New records start in Needs review.'
          clear()
        })
    } catch { if (!job.aborted && opening === file) invalidFile() }
    finally { if (opening === file) opening = null }
    function invalidFile() {
      notice.textContent = 'Choose a matching photo progress file up to 20 MiB. Your current progress is unchanged.'
    }
  }

  function resetPage() {
    page = 0
    selected = null
    chart()
    filter()
  }
  function clear() {
    scope = format.value = query.value = ''
    stage = -1
    resetPage()
  }
  $('clear').onclick = clear
  $('browse').onclick = () => {
    $('results').focus({ preventScroll: true })
    panel.querySelector('.pr-images').scrollIntoView({ block: 'start' })
  }
  function filters() {
    const before = format.value
    const types = new Set()
    for (const source of active.values()) for (const item of source.items) types.add(item.format)
    format.replaceChildren(new Option('All formats', ''))
    for (const type of [...types].sort()) format.add(new Option(type, type))
    format.value = types.has(before) ? before : ''
  }
  function filter() {
    clearTimeout(timer)
    const terms = normalize(query.value.trim()).split(/\s+/).filter(Boolean)
    results = []
    for (const source of active.values()) {
      if (scope && scope !== source.key) continue
      for (const item of source.items) {
        if (stage >= 0 && stage !== state(item) || format.value && format.value !== item.format) continue
        if (terms.length) {
          item.fileDate ??= when(item.modified ?? (item.time * 1000))
          const text = normalize([item.path || item.name, source.label, source.path || source.folder,
            item.meta?.camera, item.meta?.date, item.meta?.lens, item.location, item.tags?.join(' '),
            item.fields?.flat().join(' '), item.fileDate]
            .filter(Boolean).join(' '))
          if (!terms.every(term => text.includes(term))) continue
        }
        results.push(item)
      }
    }
    if (order[$('sort').value]) results.sort(order[$('sort').value])
    const pages = Math.max(1, Math.ceil(results.length / pageSize))
    page = Math.min(page, pages - 1)
    const start = page * pageSize
    const items = results.slice(start, start + pageSize)
    $('results').textContent = [scope && placeName(scope), stage >= 0 && reviewStages[stage],
      `${count(results.length, 'image')} here`].filter(Boolean).join(' · ')
    $('clear').hidden = !(scope || terms.length || format.value || stage >= 0)
    $('pages').hidden = pages <= 1
    $('prev').disabled = !page
    $('next').disabled = page === pages - 1
    $('page').value = page + 1
    $('page').max = pages
    $('pages').querySelector('span').textContent = number(pages)
    $('batch').hidden = !items.length
    $('empty').textContent = items.length ? '' : scope && !active.has(scope) ? 'Earlier listing only. Reopen this location to view its images.' :
      [...active.values()].some(s => s.items.length) ? 'No matching images. Try another location or clear filters.' :
      'Gather files or a saved inventory, or list a connected location to start reviewing images.'
    if (!items.includes(selected)) selected = items[0]
    if (items.length === tiles.size && [...tiles.keys()].every((item, i) => item === items[i])) {
      paint()
      return
    }
    // Keep preview blobs only for the exact rows still on the page.
    // Marking a record in a filtered queue should not fetch its neighbors
    // again or require a second whole-file read from File Station.
    const retained = new Map(items.map(item => [item, tiles.get(item)]))
    clearSheet()
    sheet = new AbortController()
    const queue = []
    for (const item of items) {
      const tile = element('div')
      const pick = button('', () => select(item, true))
      pick.onkeydown = e => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        move(item, e.key === 'ArrowLeft' ? -1 : 1)
      }
      const image = element('span', item.issue || 'Loading…')
      image.className = 'pr-image'
      const badge = element('small')
      pick.append(image, element('strong', item.name), badge)
      const check = element('input')
      check.type = 'checkbox'
      check.setAttribute('aria-label', `Select ${item.name}`)
      check.onchange = () => {
        if (check.checked) chosen.add(item)
        else chosen.delete(item)
        batch()
      }
      tile.append(pick, check)
      grid.append(tile)
      const entry = { item, image, badge, pick, check }
      tiles.set(item, entry)
      const previous = retained.get(item)
      if (previous?.blob) {
        const img = element('img')
        img.alt = ''
        img.src = mediaURL(previous.blob, sheet.signal)
        Object.assign(entry, { url: img.src, blob: previous.blob, inspection: previous.inspection })
        image.replaceChildren(img)
      } else if (previous?.failed) {
        entry.failed = true
        image.textContent = 'Preview unavailable'
      } else if (item.nas && !item.space && item.preview) image.textContent = 'Create preview'
      else if (item.preview) {
        entry.loading = true
        queue.push(entry)
      }
    }
    paint()
    const job = sheet.signal
    async function worker() {
      while (!job.aborted && queue.length) await thumbnail(queue.shift(), job)
    }
    for (let i = 0; i < 3; i++) worker()
  }
  query.oninput = () => {
    clearTimeout(timer)
    timer = setTimeout(resetPage, 160)
  }
  format.onchange = $('sort').onchange = resetPage
  function jump(n) {
    page = Math.max(0, n)
    filter()
    $('results').focus()
  }
  $('page').onchange = () => jump(Math.floor(+$('page').value || 1) - 1)
  $('prev').onclick = () => jump(page - 1)
  $('next').onclick = () => jump(page + 1)
  function clearSheet() {
    sheet?.abort()
    rendering = null
    chosen.clear()
    tiles.clear()
    grid.replaceChildren()
    detail.replaceChildren()
  }
  function select(item, focus) {
    selected = item
    paint()
    if (focus && matchMedia('(max-width: 860px)').matches) detail.focus()
  }
  function move(item, delta) {
    const i = results.indexOf(item) + delta
    if (!results[i]) return
    selected = results[i]
    page = Math.floor(i / pageSize)
    filter()
    tiles.get(selected).pick.focus()
  }
  function paint() {
    for (const [item, { pick, badge }] of tiles) {
      const i = state(item)
      pick.setAttribute('aria-pressed', String(item === selected))
      pick.title = `${item.name} · ${placeName(item.source)}`
      badge.textContent = `${item.format} · ${reviewStages[i]}`
      badge.dataset.stage = i
    }
    batch()
    inspect()
  }
  function batch() {
    const items = [...chosen]
    $('all').checked = !!tiles.size && items.length === tiles.size
    $('all').indeterminate = !!items.length && !$('all').checked
    for (const [item, entry] of tiles) entry.check.checked = chosen.has(item)
    $('bulk').disabled = !items.length || items.some(item => state(item) !== 0)
    $('integrate').disabled = !items.length || items.some(item => state(item) !== 1 || !tiles.get(item).url)
    const pending = pendingPreviews()
    $('render').hidden = !rendering && !pending.length
    $('render').textContent = rendering ? 'Stop after this image' : `Preview ${count(pending.length, 'NAS image')} on this page`
  }
  const pendingPreviews = () => [...tiles.values()].filter(({ item, url, loading }) =>
    item.nas && !item.space && item.preview && !url && !loading)
  $('render').onclick = () => {
    if (rendering) {
      rendering.cancelled = true
      $('render').textContent = 'Stopping…'
      return
    }
    const queue = pendingPreviews()
    const job = sheet.signal
    const whole = queue.filter(entry => !entry.item.camera)
    const camera = queue.length - whole.length
    const bytes = whole.reduce((sum, entry) => sum + entry.item.size, 0)
    const reads = [
      camera && `Read ${count(camera, 'embedded camera thumbnail')} using bounded ranges.`,
      whole.length && `Read ${count(whole.length, 'whole file')} in Studio memory (${number(bytes)} bytes, up to 32 MiB each).`,
    ].filter(Boolean).join(' ')
    confirm('Create previews for this page?', `${reads} Originals stay on the NAS. Changing the page cancels remaining reads.`,
      'Create page previews', async () => {
        if (job.aborted) return
        const task = rendering = {}
        batch()
        inspect()
        for (const entry of queue) {
          if (job.aborted || task.cancelled) break
          await thumbnail(entry, job)
        }
        if (job.aborted) return
        rendering = null
        batch()
        inspect()
      })
  }
  $('all').onchange = () => {
    chosen.clear()
    if ($('all').checked) for (const item of tiles.keys()) chosen.add(item)
    batch()
  }
  // Check the dashboard's current connection before relying on a cached
  // NAS preview. This check never asks DSM to log in or read another file.
  async function stillConnected(job) {
    const key = nas?.key
    try {
      const response = await request('/check', {}, job)
      job.throwIfAborted()
      if (response.ok && key && response.headers.get('X-Photos-Connection') === key) return true
    } catch { if (job.aborted) return false }
    if (!job.aborted && key === nas?.key) forgetNas()
    return false
  }
  async function mark(items, value) {
    const job = sheet?.signal
    const current = book
    const control = document.activeElement
    if (!job || job.aborted || !items.length) return
    if (value === 2 && items.some(item => item.nas) && !await stillConnected(job)) return
    if (job.aborted || current !== book || items.some(item => !tiles.has(item) || !book.places.get(item.source)?.states.has(item.reviewKey)
        || (value === 2 && (state(item) !== 1 || !tiles.get(item).url)))) return
    const fromKeyboard = detail.contains(control) && control === document.activeElement && control.matches(':focus-visible')
    for (const item of items) book.places.get(item.source).states.set(item.reviewKey, value)
    chosen.clear()
    changed()
    chart()
    filter()
    notice.textContent = `${count(items.length, 'image')} · ${reviewStages[value]}. Originals are unchanged.`
    if (fromKeyboard) {
      const next = selected === items[0] && value === 1
        ? detail.querySelector('.pr-actions button:first-child:enabled') : tiles.get(selected)?.pick
      const target = next ?? detail
      target.focus()
    }
  }
  function bulk(value) {
    const items = [...chosen]
    const job = sheet.signal
    confirm(`Mark ${count(items.length, 'image')} ${reviewStages[value].toLowerCase()}?`,
      'This changes only your review progress. Files, albums and backups stay as they are.',
      'Confirm selection', () => {
        if (!job.aborted && items.every(item => tiles.has(item) && chosen.has(item) && state(item) === value - 1)) mark(items, value)
      })
  }
  $('bulk').onclick = () => bulk(1)
  $('integrate').onclick = () => bulk(2)

  async function thumbnail(entry, job) {
    const { item, image } = entry
    entry.loading = true
    entry.failed = false
    image.textContent = 'Loading…'
    if (item.nas && !item.space) {
      batch()
      if (selected === item) inspect()
    }
    try {
      const { blob, meta, inspection } = await readImage(item, false, { request, nas }, job)
      job.throwIfAborted()
      if (!blob) throw new Error()
      const img = element('img')
      img.alt = ''
      img.src = mediaURL(blob, job)
      await img.decode()
      job.throwIfAborted()
      Object.assign(entry, { url: img.src, blob, inspection })
      if (meta) item.meta = meta
      image.replaceChildren(img)
    } catch (error) {
      if (job.aborted) return
      if (lost.has(error.code)) return forgetNas()
      entry.failed = true
      image.textContent = 'Preview unavailable'
    }
    entry.loading = false
    if (selected === item) inspect()
    batch()
  }
  function inspect() {
    detail.replaceChildren()
    const entry = tiles.get(selected)
    if (!entry) {
      detail.append(element('h2', 'How to review'), element('p', 'Select a thumbnail to see the file, its location and available capture details.'),
        element('p', 'Mark a record Reviewed after inspecting it. Choose Integrated when the preview works and the image is organized to your satisfaction.'),
        element('small', 'These decisions record your progress. They do not certify an original or a backup.'))
      return
    }
    const { item, url } = entry
    const source = active.get(item.source)
    const status = state(item)
    const back = button('Back to images', () => entry.pick.focus())
    const label = element('strong', reviewStages[status])
    label.dataset.stage = status
    detail.append(back, label)
    if (url) {
      const open = button('', () => enlarge(entry))
      open.setAttribute('aria-label', `Open ${item.name}`)
      const img = element('img')
      img.src = url
      img.alt = item.name
      open.append(img, icon('zoom'))
      open.className = 'pr-open'
      detail.append(open)
    }
    detail.append(element('h2', item.name))
    if (!url) {
      const waiting = item.nas && !item.space && item.preview && !entry.failed
      detail.append(element('small', item.issue || (entry.loading ? 'Loading…' : waiting ? 'Preview on request' : 'Preview unavailable')))
      if (item.preview && !entry.loading && !rendering) {
        const label = item.nas && !item.space ? (entry.failed ? 'Retry preview' : 'Create preview') : 'Retry thumbnail'
        const create = button(label, () => {
          create.disabled = true
          thumbnail(entry, sheet.signal)
        })
        detail.append(create)
        if (item.nas && !item.space) detail.append(element('small', item.camera
          ? 'Read the embedded camera thumbnail.' : 'The Studio reads the entire NAS file in memory, up to 32 MiB.'))
      }
    }
    const actions = element('div')
    actions.className = 'pr-actions'
    if (status === 0) actions.append(button('Mark reviewed', () => mark([item], 1)))
    if (status === 1) {
      const done = button('Mark integrated', () => mark([item], 2))
      done.disabled = !url
      actions.append(done)
    }
    if (status === 2) actions.append(button('Back to reviewed', () => mark([item], 1)))
    if (status) actions.append(button('Reset', () => mark([item], 0)))
    detail.append(actions, element('small', status === 1 && !url ? 'View a working preview before integrating.' :
      'Integrated means you can view this image and have organized it. No file or backup changes.'))
    const list = element('dl')
    const add = (term, value) => {
      if (value) list.append(element('dt', term), element('dd', value))
    }
    const meta = item.meta || {}
    add('Location', placeName(item.source))
    if (source.folder) add('Saved as', source.label)
    add('Path', item.path || source.path)
    add('Project', projects?.get(item.alias)?.name)
    add('Format', item.format)
    add('File size', item.size == null ? '' : `${number(item.size)} bytes`)
    add('Captured', [meta.date, meta.time, meta.offset].filter(Boolean).join(' '))
    add('NAS date', item.time && when(item.time * 1000))
    add('Modified', item.modified && when(item.modified))
    add('Camera', meta.camera)
    add('Lens', meta.lens)
    add('Dimensions', item.dimensions || meta.width && meta.height && `${meta.width} × ${meta.height}`)
    add('Place', item.location)
    add('Tags', item.tags?.join(' · '))
    add('Listed', when(source.checked))
    add('Preview', url && item.display)
    for (const [name, value] of item.fields ?? []) add(name, value)
    detail.append(list)
    if (item.space && !item.fields) {
      const read = button('Read camera details', async () => {
        const job = sheet.signal
        read.disabled = true
        try {
          item.fields = nasResult(await nas.details(item.id, job), job).fields
          if (!item.fields.length) item.fields = [['EXIF', 'No details returned']]
          if (selected === item) inspect()
        } catch (error) {
          if (job.aborted) return
          if (lost.has(error.code)) return forgetNas()
          read.textContent = 'Details unavailable'
        }
      })
      detail.append(read)
    }
  }
  async function enlarge(entry) {
    const { item } = entry
    zoom = new AbortController()
    const job = zoom.signal
    const img = element('img')
    img.alt = item.name
    img.src = entry.url
    const note = element('small', 'Opening larger preview…')
    dialog.classList.add('pr-zoom')
    modal(item.name, img, note)
    try {
      if (entry.inspection && !await stillConnected(job)) return
      const result = entry.inspection ? { blob: entry.inspection } : await readImage(item, true, { request, nas }, job)
      if (!result.blob) throw new Error()
      const large = element('img')
      large.src = mediaURL(result.blob, job)
      large.alt = item.name
      await large.decode()
      job.throwIfAborted()
      img.replaceWith(large)
      note.textContent = `${item.display} · ${large.naturalWidth} × ${large.naturalHeight} displayed`
      if (result.meta) {
        item.meta = result.meta
        inspect()
      }
    } catch (error) {
      if (job.aborted) return
      if (lost.has(error.code)) return forgetNas()
      note.textContent = 'Thumbnail only · Larger preview unavailable'
    }
  }

  // Admission from each reader is atomic. An unavailable source keeps its
  // progress and loses all live rows and image URLs.
  function attach(sources, choose = false, replaceMac = false) {
    if (observeImages(book, sources)) changed()
    if (dialog.open) close()
    if (replaceMac) for (const key of active.keys()) if (key.startsWith('mac:')) active.delete(key)
    for (const source of sources) {
      for (const item of source.items) item.source = source.key
      active.set(source.key, source)
    }
    if (choose && sources.length) scope = book.places.has(sources[0].key) ? sources[0].key : ''
    filters()
    resetPage()
  }
  function retire(matches) {
    close()
    clearSheet()
    for (const key of active.keys()) if (matches(key)) active.delete(key)
    filters()
    resetPage()
  }
  function clearReaders() {
    nas = null
    cursors.clear()
    $('more').hidden = true
    $('more').textContent = ''
    $('more').onclick = null
    for (const space of ['personal', 'shared']) $(space).textContent = space === 'personal' ? 'List Personal' : 'List Shared'
  }
  function forgetNas() {
    stopListing()
    clearReaders()
    retire(onNas)
    notice.textContent = 'Synology access changed. NAS images cleared. Reconnect to check access.'
  }
  function stopListing() {
    listing?.abort()
    listing = null
    pendingMac = null
    for (const node of $('sources').querySelectorAll('button')) node.disabled = false
    $('open').disabled = false
    $('save').disabled = $('record').disabled && !book.history.length
    $('cancel').hidden = true
  }
  $('cancel').onclick = () => {
    stopListing()
    notice.textContent = 'Listing cancelled.'
  }
  async function run(message, task) {
    if (listing || panel.hidden || signal.aborted) return
    opening = null
    listing = new AbortController()
    const job = listing.signal
    for (const node of $('sources').querySelectorAll('button')) node.disabled = true
    $('open').disabled = $('save').disabled = true
    $('cancel').hidden = false
    notice.textContent = message
    try {
      const note = await task(job, (n, total) => {
        if (!job.aborted) notice.textContent = `${message} ${number(n)}${total == null ? '' : ` of ${number(total)}`}`
      })
      if (!job.aborted) notice.textContent = note ?? ''
    } catch (error) {
      if (job.aborted) return
      if (lost.has(error.code)) return forgetNas()
      notice.textContent = error.message?.startsWith('Photo review holds') ? error.message :
        'Couldn’t complete the listing. Check the source and try again.'
    } finally { if (!job.aborted) stopListing() }
  }
  async function index(job, progress) {
    pendingMac = {}
    const result = await macImages(request, job, progress)
    job.throwIfAborted()
    if (!result || pendingMac.stamp === 0 || pendingMac.stamp > result.checked) {
      macStamp = 0
      retire(key => key.startsWith('mac:'))
      $('index-info').textContent = 'No current index. Open Files, then return here.'
      return
    }
    const { checked, roots, sources } = result
    attach(sources.filter((s, i) => roots[i].available), false, true)
    macStamp = checked
    const gaps = roots.filter(root => !root.available || root.errors).map(root => root.name)
    $('index-info').textContent = `Index · ${when(checked)}. ${gaps.length ? `Partial or unavailable: ${gaps.join(', ')}.` : 'Eligible folders only.'}`
  }
  $('index').onclick = () => run('Reading Mac index…', index)
  function inventoryChecked(stamp) {
    // Session checks can return out of order. An older response cannot
    // revive a snapshot that expired or was replaced during pagination.
    if (pendingMac && pendingMac.stamp !== 0) pendingMac.stamp = stamp && Math.max(stamp, pendingMac.stamp ?? 0)
    if (panel.hidden || !macStamp || stamp === macStamp || stamp && stamp < macStamp) return
    macStamp = 0
    retire(key => key.startsWith('mac:'))
    $('index-info').textContent = 'Index expired or replaced. Read the Mac index again.'
  }
  async function reader(job, key = nas?.key) {
    nas = nasResult(await synology(job, key), job)
    return nas
  }
  for (const space of ['personal', 'shared']) {
    $(space).onclick = () => run('Listing Synology Photos…', async (job, progress) => {
      const client = await reader(job)
      const prior = cursors.get(space)
      const { source, next, cursor } = await nasBatch({ space, prior, offset: prior?.next ?? 0,
        read: start => client.timeline(space, start) }, job, progress)
      job.throwIfAborted()
      attach([source], true)
      cursors.set(space, cursor)
      $(space).textContent = next ? `More ${space} · from ${number(next + 1)}` : `Reload ${space}`
      return `${count(source.items.length, 'image')} in this batch. ${next ? 'More pages available.' : 'End of timeline.'}`
    })
  }
  function listFolder(current, path, offset, first, prior) {
    close()
    run('Listing folder…', async (job, progress) => {
      const connection = await reader(job)
      const { source, next, cursor } = await nasBatch({ offset, folder: current.name, first, prior,
        read: start => connection.list(current.id, start) }, job, progress)
      job.throwIfAborted()
      source.path = path
      attach([source], true)
      $('more').hidden = !next
      $('more').textContent = next ? `More from ${current.name} · ${number(next + 1)}` : ''
      $('more').onclick = next ? () => listFolder(current, path, next, null, cursor) : null
      return `${count(source.items.length, 'image')} listed. ${next ? 'More entries available.' : 'Subfolders are separate.'}`
    })
  }
  function folders(trail = [], offset = 0) {
    close()
    run('Reading NAS folders…', async job => {
      const client = await reader(job)
      const current = trail.at(-1)
      const page = nasResult(await client.list(current?.id, offset), job)
      const nav = element('div')
      nav.className = 'pr-actions'
      if (current) nav.append(button('Back', () => folders(trail.slice(0, -1), current.offset)))
      if (offset) nav.append(button('Previous', () => folders(trail, offset - page.pageSize)))
      if (page.more) nav.append(button('Next', () => folders(trail, offset + page.pageSize)))
      const choices = page.items.filter(row => row.folder).map(row => button(row.name, () =>
        folders([...trail, { id: row.id, name: row.name, offset }])))
      const path = trail.map(row => row.name).join(' / ')
      modal('NAS folders', element('strong', path || 'Shared folders'), nav,
        element('small', `Page ${offset / page.pageSize + 1} · ${count(page.total, 'entry')} in this folder. Choose a subfolder or list images directly inside this folder.`),
        ...choices)
      if (!current) return
      const add = button('List images from this page', () => listFolder(current, path, offset, page))
      add.className = 'primary compact'
      body.prepend(add, element('small', 'Up to 480 entries starting here. No file contents until you request a preview.'))
    })
  }
  $('folders').onclick = () => folders()
  async function enter(job, selection) {
    const local = await gatherImages(selection.local, offline)
    job.throwIfAborted()
    attach(local)
    if (!offline && selection.local.some(s => s.kind === 'example')) {
      notice.textContent = 'Gather examples are excluded from your progress.'
    } else if (!local.length && selection.local.length) {
      notice.textContent = 'The Gather selection has no still images. Videos and companion files stay in Gather.'
    }
    if (selection.nas.length) {
      return run('Checking NAS selection…', async job => {
        const client = await reader(job, selection.nas[0].key)
        const incoming = new Map()
        for (const group of selection.nas) {
          if (client.key !== group.key) throw Object.assign(new Error(), { code: 'changed' })
          const previous = incoming.get(group.reviewKey)
          incoming.set(group.reviewKey, { ...group, rows: [...(previous?.rows ?? []), ...group.rows],
            complete: !!group.space && !group.gap && !group.more && group.rows.length === group.total })
        }
        attach([...incoming.values()].map(nasImages))
      })
    }
    if (mac && !selection.local.length) $('index').click()
  }
  function leave() {
    view?.abort()
    opening = null
    stopListing()
    clearTimeout(timer)
    close()
    clearSheet()
    active.clear()
    clearReaders()
    selected = macStamp = null
    results = []
    for (const name of ['places', 'planned', 'history', 'format', 'results', 'index-info', 'notice', 'stages', 'total', 'coverage', 'meter', 'percent']) {
      $(name).replaceChildren()
    }
    $('name').value = query.value = scope = ''
    page = 0
    stage = -1
  }
  signal.addEventListener('abort', () => {
    leave()
    book = reviewBook()
    panel.replaceChildren()
  }, { once: true })
  return {
    inventoryChecked,
    connection: () => nas?.key,
    disconnected(key) {
      if (nas?.key === key) forgetNas()
    },
    show(visible, configured, selection) {
      if (panel.hidden === !visible) return
      panel.hidden = !visible
      if (!visible) return leave()
      view = new AbortController()
      $('mac').hidden = !mac
      $('nas').hidden = !synology || !configured
      $('locations').hidden = offline
      $('index-info').textContent = 'Use the existing index. No new scan.'
      const job = view.signal
      enter(job, selection).catch(() => {
        if (!job.aborted) notice.textContent = 'Couldn’t read this selection. Reopen Gather and check your inventory.'
      })
    },
  }
}
