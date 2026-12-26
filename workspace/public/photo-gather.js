import { canCheck, canReconnect, checkPhoto, describePhoto, displayPhoto, mediaURL, pickedPhoto, preparePhoto, reconnectCandidates, stopMovie, studioPhoto } from './photo-files.js'
import { immichFormats, immichVersion } from './photo-formats.js'
import { maxFiles, maxInventoryBytes, photoLabel, photoMatches, readPhotoSnapshot, writePhotoInventory } from './photo-inventory.js'

const numberOf = (n, noun) => `${n.toLocaleString()} ${noun}${n === 1 ? '' : 's'}`
function bytes(n) {
  if (n < 1024) return numberOf(n, 'byte')
  const level = Math.min(4, Math.floor(Math.log2(n) / 10))
  return `${(n / 1024 ** level).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${['', 'KiB', 'MiB', 'GiB', 'TiB'][level]}`
}
const sum = items => items.reduce((total, item) => total + (item.size || 0), 0)
const month = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', timeZone: 'UTC' })
const monthOf = item => item.meta.date ? month.format(new Date(item.meta.date)) : 'Undated'
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const expired = new Set(['changed', 'expired', 'setup', 'stale', 'permission', 'ended'])
const maxStudio = 24

// This is a tab-local selection, never a dashboard data source. File objects,
// search terms and inventories have no path to the server or to Chat.
export function bindPhotoGather({ element, icon, viewer, signal, synology, request, image, sample, reviewImage, offline = false }) {
  const panel = document.getElementById('photo-gather')
  const $ = name => document.getElementById('gather-' + name)
  const dialog = $('dialog'), body = $('body'), options = $('options')
  const query = $('query'), view = $('view'), format = $('format'), sort = $('sort')
  const grid = $('grid'), message = $('message'), rail = $('sources')
  let sources = [], selection = null, results = [], matches, job, urls, artwork = false
  const all = () => sources.flatMap(s => s.items)
  const connections = () => sources.filter(s => s.kind === 'synology')
  const focus = () => $(sources.length ? 'heading' : 'title').focus({ preventScroll: true })
  const local = () => sources.filter(s => s.kind !== 'synology')

  // Reopening a saved source reuses its inventory ID but starts a new selection.
  const selectionIds = new WeakMap()
  function selectionId(s) {
    if (!selectionIds.has(s)) selectionIds.set(s, crypto.randomUUID())
    return selectionIds.get(s)
  }

  function button(text, click, symbol) {
    const node = element('button', text)
    if (symbol) node.prepend(icon(symbol))
    node.onclick = click
    return node
  }
  function cancel() {
    job?.abort()
    job = null
    $('entry').append(options)
    body.replaceChildren()
    dialog.close()
    $('action').textContent = ''
  }
  function prompt(title, ...content) {
    $('action').textContent = title
    body.replaceChildren(...content)
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }
  function confirm(title, description, action, run, field) {
    const submit = button(action, run)
    submit.className = 'primary compact'
    const actions = element('div')
    actions.className = 'gather-actions'
    actions.append(submit, button('Cancel', cancel))
    prompt(title, element('p', description), ...(field ? [field] : []), actions)
    const initial = field?.querySelector('input') ?? submit
    if (initial !== submit) initial.onkeydown = event => {
      if (!event.isComposing && event.key === 'Enter') submit.click()
    }
    initial.focus()
  }
  dialog.querySelector('button').onclick = cancel
  dialog.oncancel = event => { event.preventDefault(); cancel() }
  $('more').onclick = () => {
    message.textContent = ''
    prompt('Add a source', options)
  }

  // Prepare the entire selection off-screen. Cancelling, leaving, or locking
  // discards a partial batch and prevents late reads from changing the grid.
  async function work(title, task) {
    if (job || signal.aborted || panel.hidden) return
    job = new AbortController()
    const abort = job.signal
    const progress = element('progress')
    progress.setAttribute('aria-label', title)
    const detail = element('p')
    detail.setAttribute('role', 'status')
    prompt(title, progress, detail, button('Cancel', cancel))
    const update = (n, total) => {
      progress.max = total
      progress.value = n
      detail.textContent = `${n} of ${numberOf(total, 'file')}`
    }
    let done
    try {
      done = await task(abort, update)
      abort.throwIfAborted()
    } catch (error) {
      if (abort.aborted) return
      cancel()
      if (expired.has(error?.code)) return dropSynology()
      return prompt('Couldn’t add this selection', element('p', error?.notice || 'Check the files and try again. The current collection is unchanged.'), button('Done', cancel))
    }
    cancel()
    done()
  }
  async function each(items, abort, update, process, limit = 2) {
    let index = 0, completed = 0
    update(0, items.length)
    const worker = async () => {
      while (index < items.length) {
        abort.throwIfAborted()
        const position = index++
        await process(items[position], abort, position)
        abort.throwIfAborted()
        update(++completed, items.length)
      }
    }
    await Promise.all(Array.from({ length: limit }, worker))
  }
  const source = (kind, label, items) => ({ id: crypto.randomUUID(), kind, label, items, added: new Date().toISOString() })
  function resetFilters() {
    query.value = view.value = format.value = ''
  }
  function update(next, note = '') {
    viewer.close()
    urls?.abort()
    urls = null
    sources = next
    for (const s of sources) {
      for (const item of s.items) {
        item.source = s
        delete item.url
      }
    }
    matches = photoMatches(sources)
    resetFilters()
    selection = null
    message.textContent = note
    render()
    focus()
  }
  function stage(files) {
    if (!files.length || job || signal.aborted || panel.hidden) return
    const left = maxFiles - all().length
    if (files.length > left) {
      return prompt('Choose a smaller batch', element('p', `You chose ${numberOf(files.length, 'file')}. There’s room for ${left} more in this tab. Nothing was added.`), button('Done', cancel))
    }
    const items = files.map(pickedPhoto).filter(Boolean)
    if (!items.length) return prompt('No eligible files', element('p', 'Choose exported files outside hidden folders, protected stores and application libraries.'), button('Done', cancel))
    const folder = items[0].path.includes('/') && items[0].path.split('/')[0]
    const label = element('label', 'Source name')
    const input = element('input')
    input.autocomplete = 'off'
    input.maxLength = 80
    input.spellcheck = false
    input.oninput = () => input.setCustomValidity('')
    const fallback = photoLabel(folder) ? folder : `Selection ${sources.length + 1}`
    input.value = fallback
    label.append(input)
    const skipped = files.length - items.length
    confirm('Add to this view?', [
      `${numberOf(items.length, 'file')} · ${bytes(sum(items))}.`,
      skipped && `${skipped} skipped (hidden, protected or unsupported paths).`,
      'Read capture details and make previews on this device. Nothing will be uploaded or changed.',
      reviewImage && items.some(filters.photo) && 'Photo review can suggest links if you include a distinctive project name below.',
    ].filter(Boolean).join(' '), 'Add to view', () => {
      const name = input.value.trim() || fallback
      if (!photoLabel(name)) {
        input.setCustomValidity('Use a short source name without a web address or special control characters.')
        input.reportValidity()
        return
      }
      const s = source(folder ? 'folder' : 'files', name, items)
      work('Preparing previews', async (abort, progress) => {
        await each(items, abort, progress, preparePhoto)
        return () => update([...sources, s])
      })
    }, label)
  }
  for (const [open, picker] of [['add', 'files'], ['folder', 'directory'], ['import', 'ledger']]) {
    const input = $(picker)
    $(open).onclick = () => input.click()
    input.onchange = () => {
      const files = Array.from(input.files)
      input.value = ''
      if (picker === 'ledger') readList(files[0])
      else stage(files)
    }
  }
  $('folder').hidden = !('webkitdirectory' in $('directory'))
  for (const name of ['dragover', 'drop']) {
    window.addEventListener(name, event => {
      if (panel.hidden || !event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      if (name === 'drop' && !document.querySelector('dialog[open]')) {
        if ([...event.dataTransfer.items].some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
          prompt('Choose a folder', element('p', 'Use Choose folder to include files in subfolders.'), button('Done', cancel))
        } else stage([...event.dataTransfer.files])
      }
    }, { signal })
  }

  function readList(file) {
    if (!file) return
    work('Reading inventory', async abort => {
      let snapshot
      try {
        if (file.size > maxInventoryBytes) throw new Error()
        snapshot = readPhotoSnapshot(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
        if (!snapshot.sources.length) throw new Error()
      } catch {
        throw { notice: 'Choose a complete Gather photos inventory (.jsonl, up to 8 MiB).' }
      }
      abort.throwIfAborted()
      const { sources: list, observedAt } = snapshot
      if (list.flatMap(s => s.items).length + all().length > maxFiles) throw { notice: 'This would exceed 500 files. Open the inventory in an empty tab.' }
      const known = new Set([...sources, ...all()].map(row => row.id.toLowerCase()))
      for (const s of list) {
        if ([s, ...s.items].some(r => known.has(r.id.toLowerCase()))) throw { notice: 'This inventory overlaps a selection already open. No records were replaced.' }
        s.saved = true
        s.observedAt = observedAt
        for (const item of s.items) Object.assign(item, describePhoto(item), { issue: 'Inventory only · No media attached' })
      }
      return () => update([...sources, ...list])
    })
  }
  $('save').onclick = () => {
    const items = local().flatMap(s => s.items)
    const tip = items.some(canCheck) ? ' Use Check for matches before saving to reconnect eligible files later.' : ''
    confirm('Save private inventory?', `Download ${numberOf(items.length, 'record')} with names, relative paths, favorites, capture details and any checksums. No media or Synology previews. Keep this unencrypted list private.${tip}`, 'Download list', () => {
      let text
      try { text = writePhotoInventory(sources) }
      catch { return prompt('Couldn’t save inventory', element('p', 'Check the source labels and paths, or try a smaller selection.'), button('Done', cancel)) }
      const link = element('a')
      link.download = `Photos-${new Date().toISOString().slice(0, 10)}.jsonl`
      link.href = mediaURL(new Blob([text], { type: 'application/octet-stream' }), urls.signal)
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
      cancel()
    })
  }
  $('compatibility').onclick = () => {
    const rows = immichFormats(results)
    const listed = rows.reduce((n, row) => row.kind === 'media' ? n + row.count : n, 0)
    const report = element('div')
    report.className = 'gather-formats'
    for (const { title, count, formats, note, kind } of rows) {
      const row = element('section')
      row.className = kind
      row.append(element('strong', `${title} · ${count}`), element('small', formats), element('p', note))
      report.append(row)
    }
    const coverage = `Listed media extensions: ${listed} of ${numberOf(results.length, 'item')} in this view.`
    prompt(`Immich ${immichVersion}`, element('p', `${coverage} This checks filenames only. Decoding, edits and playback still need testing.`),
      report, element('small', 'Calculated in this tab. No files or names are sent to Immich.'), button('Done', cancel))
  }
  // Only a full read in this tab can supply a check time. The inventory
  // timestamp describes the snapshot, even when it includes a checksum.
  async function readChecksum(item, abort) {
    try {
      const sha256 = await checkPhoto(item, abort)
      if (sha256) return { sha256, checkedAt: new Date().toISOString() }
    } catch { abort.throwIfAborted() }
  }
  $('check').onclick = () => {
    const items = all().filter(canCheck)
    confirm('Check for identical files?', `Read ${numberOf(items.length, 'local file')} (${bytes(sum(items))}) on this device to compare full SHA-256 checksums. Skips files over 32 MiB, empty or unknown files, listings and NAS previews. All copies stay separate.`, 'Check files', () => {
      work('Checking files', async (abort, progress) => {
        const checked = new Map()
        await each(items, abort, progress, async item => {
          checked.set(item, await readChecksum(item, abort))
        }, 1)
        return () => {
          for (const [item, result] of checked) {
            if (result) Object.assign(item, result)
            item.failed = !result
          }
          matches = photoMatches(sources)
          const failed = items.filter(item => item.failed).length
          message.textContent = `Checked ${items.length - failed} of ${items.length}. ${matches.identical.size} records have matching checksums.${failed ? ` ${failed} couldn’t be read.` : ''}`
          render()
        }
      })
    })
  }
  function remove(s) {
    confirm(s ? 'Remove source?' : 'Clear this view?', 'This discards the selection and its unsaved favorites in this tab. Original files and downloads stay in place.', s ? 'Remove from view' : 'Clear view', () => {
      cancel()
      update(s ? sources.filter(other => s !== other) : [])
    })
  }
  $('clear').onclick = () => remove()

  // Demonstrate the real picker path on public-domain bytes. The repeated
  // frame has a different name. No simulated source formats or backup claims.
  async function examples(abort, progress) {
    const seen = new Set()
    const batches = sample.examples.sources.map(([label, ids]) => source('example', label, ids.map(id => {
      const repeat = seen.has(id)
      seen.add(id)
      return { id, repeat }
    })))
    const clip = element('video').canPlayType('video/mp4; codecs="avc1.64001F, mp4a.40.2"') ? 'mp4' : 'webm'
    await each(batches.flatMap(s => s.items), abort, progress, async entry => {
      const item = sample.items.find(i => i.id === entry.id)
      const id = `sample:${item.id}` + (item.video ? `:${clip}` : '')
      const response = await request('/preview', { id }, abort)
      if (!response.ok) throw new Error()
      const name = entry.repeat ? 'Bird study' : item.title
      const file = new File([await response.blob()], `${name}.${item.video ? clip : 'webp'}`)
      Object.assign(entry, pickedPhoto(file), { modified: null, credit: item.credit })
    })
    return batches
  }
  $('examples').onclick = () => work('Preparing examples', async (abort, progress) => {
    const batches = await examples(abort, progress)
    await each(batches.flatMap(s => s.items), abort, progress, preparePhoto)
    return () => { sort.value = 'source'; update(batches) }
  })

  // Records never authorize reads. Work only on new, explicitly selected
  // Files or the bundled collection. Commit matches together after checking.
  async function reconnect(pairs, abort, progress) {
    const connected = []
    await each(pairs, abort, progress, async ({ item, record }) => {
      const result = await readChecksum(item, abort)
      if (!result || result.sha256 !== record.sha256) return
      await preparePhoto(item, abort)
      connected.push({ record, item, checkedAt: result.checkedAt })
    }, 1)
    return () => {
      for (const { record, item, checkedAt } of connected) {
        // Keep the saved occurrence, dates and favorites.
        const { file, blob, cameraJpeg, thumb, dimensions, duration, credit, issue } = item
        Object.assign(record, { file, blob, cameraJpeg, thumb, dimensions, duration, credit, issue, checkedAt })
      }
      const left = all().filter(i => i.source.saved && !i.file).length
      update(sources, `Reconnected ${connected.length} of ${pairs.length} candidates. ${left} saved records still have no file attached.`)
    }
  }
  function reconnectPicker(s) {
    const picker = element('input')
    picker.type = 'file'
    picker.hidden = picker.multiple = true
    if (s.kind === 'folder') picker.webkitdirectory = true
    picker.onchange = () => {
      if (panel.hidden || !picker.isConnected || !picker.files.length) return
      if (picker.files.length > maxFiles) return prompt('Choose up to 500 files', button('Done', cancel))
      const files = [...picker.files].map(pickedPhoto).filter(Boolean)
      const pairs = reconnectCandidates(s.items, files)
      if (!pairs.length) return prompt('No candidates', element('p', 'Choose the same source with matching names, folders, sizes and saved checksums. Duplicate paths are skipped.'), button('Done', cancel))
      const size = bytes(sum(pairs.map(p => p.item)))
      confirm('Reconnect to this list?', `Read ${numberOf(pairs.length, 'file')} (${size}) for ${s.title}. Only matching SHA-256 checksums will attach a preview. Other files stay separate.`, 'Check and reconnect',
        () => work('Comparing saved checksums', (abort, progress) => reconnect(pairs, abort, progress)))
    }
    const open = button(`${s.kind === 'folder' ? 'Choose folder' : 'Choose files'} · ${s.title}`, () => picker.click())
    open.disabled = s.kind === 'folder' && !('webkitdirectory' in picker)
    return [open, picker]
  }
  $('reconnect').onclick = () => {
    const saved = sources.filter(s => s.saved && s.items.some(canReconnect))
    const buttons = saved.filter(s => s.kind !== 'example').flatMap(reconnectPicker)
    const bundled = saved.filter(s => s.kind === 'example')
    if (bundled.length) buttons.push(button('Reconnect examples', () => work('Checking example files', async (abort, progress) => {
      const batches = await examples(abort, progress)
      const pairs = bundled.flatMap(s => {
        const batch = batches.find(b => b.label === s.label)
        return batch ? reconnectCandidates(s.items, batch.items) : []
      })
      return reconnect(pairs, abort, progress)
    })))
    prompt('Reconnect files', element('p', 'Choose a saved source. Only unique relative paths with the same size and full checksum can reconnect. Files over 32 MiB stay listed.'), ...buttons)
  }

  function dropSynology() {
    cancel()
    update(local(), 'Synology access changed. Those previews were cleared. Reopen NAS files or Synology Photos to reconnect.')
  }
  function checked(result, abort) {
    abort.throwIfAborted()
    if (!result.error) return result
    if (expired.has(result.error) && connections().length) throw { code: result.error }
    const notice = {
      busy: 'The Studio is busy. Try again after the current transfer finishes.',
      permission: 'DSM denied access to this selection. Check the account permissions.',
      stale: 'The selection changed or expired. Open the folder again.',
    }[result.error]
    throw { notice: notice || 'Check the connection in NAS files or Synology Photos and try again.' }
  }
  async function reader(abort, previous = connections()[0]?.key) {
    return checked(await synology(abort, previous), abort)
  }
  function readSpace(space) {
    const current = connections().find(s => s.space === space)
    const label = space === 'shared' ? 'Synology · Shared' : 'Synology · Personal'
    work(label, async (abort, progress) => {
      const offset = current?.offset ?? 0
      const nas = await reader(abort)
      const page = checked(await nas.timeline(space, offset), abort)
      const checkedAt = Date.now()
      if (current && current.reviewKey !== page.reviewKey) throw { code: 'changed' }
      if (!page.items.length) throw { notice: 'No more items were returned for this space.' }
      if (page.items.length + all().length > maxFiles) throw { notice: 'There isn’t room for this page. Remove a source or clear this view first.' }
      const items = page.items.map(row => {
        const date = row.time && new Date(row.time * 1000)
        const day = date && Number.isFinite(date.getTime()) ? date.toLocaleDateString('sv-SE') : undefined
        return {
          id: crypto.randomUUID(), name: row.name, ...describePhoto(row), kind: row.kind === 'video' ? 'video' : 'photo',
          meta: { date: day }, location: row.location, tags: row.tags, dimensions: row.dimensions,
          video: false, size: row.bytes, read: row.preview && ((size, job) => nas.picture(row.id, size, job)),
        }
      })
      await each(items, abort, progress, async item => {
        if (item.read) {
          const { image, error } = await item.read('sm', abort)
          if (expired.has(error)) checked({ error }, abort)
          item.thumb = image
        }
        if (!item.thumb) item.issue = 'No Synology preview'
      }, 4)
      return () => {
        const s = current ?? { ...source('synology', label, []), rows: [], reviewKey: page.reviewKey, checked: checkedAt }
        if (current && current.total !== page.total || !Number.isSafeInteger(page.total)
            || s.rows.length !== offset || page.more && page.items.length !== page.pageSize) s.gap = true
        s.rows.push(...page.items)
        s.items.push(...items)
        Object.assign(s, { space, key: nas.key, offset: offset + page.pageSize, more: page.more, total: page.total })
        update(current ? sources : [...sources, s])
      }
    })
  }
  const spaces = $('spaces').querySelectorAll('button[value]')
  for (const node of spaces) node.onclick = () => readSpace(node.value)

  // File Station listings carry short-lived IDs. Never infer a file path
  // from a Synology Photos item, an imported record or a local filename.
  function browseFolder(trail = [], offset = 0, previous) {
    work('Reading NAS folders', async abort => {
      const nas = await reader(abort, previous)
      const page = checked(await nas.list(trail.at(-1)?.id, offset), abort)
      return () => {
        const used = connections().filter(s => s.studio).reduce((n, s) => n + s.items.length, 0)
        const limit = Math.min(12, maxStudio - used, maxFiles - all().length)
        if (!limit) return prompt('This view is full', element('p', 'Keep up to 24 Studio previews and 500 items in all. Remove a source to make room.'), button('Done', cancel))
        const name = trail.at(-1)?.name ?? 'Shared folders'
        const navigate = (next, start = 0) => browseFolder(next, start, nas.key)
        const list = element('div'), nav = element('div'), actions = element('div')
        list.className = 'gather-folders'
        nav.className = 'gather-pages'
        actions.className = 'gather-actions'
        const selected = new Set()
        const submit = button('Create previews', () => readStudio(name, [...selected], nas.key, page.reviewKey))
        submit.className = 'primary compact'
        const count = element('small')
        count.setAttribute('role', 'status')
        actions.append(submit, button('Cancel', cancel))
        function updateSelection() {
          submit.disabled = !selected.size || selected.size > limit
          for (const node of [...list.querySelectorAll('button'), ...nav.querySelectorAll('button')]) node.disabled = !!selected.size
          count.textContent = selected.size
            ? `${selected.size} selected · ${bytes([...selected].reduce((n, row) => n + row.bytes, 0))} on NAS. ${selected.size > limit ? `Choose up to ${limit}.` : 'Uncheck all to navigate.'}`
            : `Choose up to ${limit} stills on this page.`
        }
        if (trail.length) nav.append(button('Back', () => navigate(trail.slice(0, -1), trail.at(-1).offset), 'arrow-left'))
        if (offset) nav.append(button('Previous', () => navigate(trail, offset - page.pageSize)))
        nav.append(element('small', `Page ${offset / page.pageSize + 1}`))
        if (page.more) nav.append(button('Next', () => navigate(trail, offset + page.pageSize), 'right'))
        for (const row of page.items) {
          if (row.folder) {
            list.append(button(row.name, () => navigate([...trail, { id: row.id, name: row.name, offset }]), 'folder'))
            continue
          }
          const label = element('label')
          const box = element('input')
          box.type = 'checkbox'
          box.disabled = !row.camera && !row.renderable
          box.onchange = () => {
            if (box.checked) selected.add(row)
            else selected.delete(row)
            updateSelection()
          }
          const size = row.bytes == null ? 'Unknown size' : bytes(row.bytes)
          const detail = row.camera ? `${size} · Camera JPEG` : row.renderable ? size : `${size} · Unavailable`
          label.append(box, element('span', row.name), element('small', detail))
          list.append(label)
        }
        if (!page.items.length) list.append(element('p', 'No visible items on this page.'))
        if (page.skipped) list.append(element('small', `${page.skipped} hidden or excluded`))
        updateSelection()
        prompt('NAS files · Mac Studio', element('p', 'For CR2s marked “Camera JPEG”, the Mac reads the start of the file for a thumbnail and loads the larger JPEG on open. Other stills are read in full (up to 32 MiB).'),
          element('strong', name), nav, list, count, actions)
      }
    })
  }
  function readStudio(name, rows, key, reviewKey) {
    work('Creating previews on the Studio', async (abort, progress) => {
      const nas = await reader(abort, key)
      const items = []
      await each(rows, abort, progress, async (row, job, position) => {
        const camera = row.camera && ((kind, job) => nas.camera(row.id, kind, job))
        const result = camera ? await camera('tile', job) : await nas.render(row.id, job)
        job.throwIfAborted()
        if (result.error !== 'decode') checked(result, job)
        const item = await studioPhoto(row, result, job)
        if (camera) item.read = camera
        items[position] = item
      }, rows.every(row => row.camera) ? 2 : 1)
      const s = { ...source('synology', `Studio · ${name}`, items), key, studio: true, rows, reviewKey, folder: name }
      return () => update([...sources, s])
    })
  }
  $('studio').onclick = () => browseFolder()

  function thumbnail(target, item) {
    if (!item.thumb) return target.append(icon(item.kind === 'sidecar' ? 'book' : 'photos'))
    const img = element('img')
    img.alt = ''
    img.loading = 'lazy'
    img.draggable = false
    img.src = item.url ??= mediaURL(item.thumb, urls.signal)
    target.append(img)
  }
  function choose(s) {
    selection = s
    resetFilters()
    render()
    focus()
  }
  function sourcesList() {
    rail.replaceChildren()
    const used = new Set()
    for (const s of [null, ...sources]) {
      const row = element('div')
      const name = s?.label ?? 'All sources'
      let title = name, n = 1
      while (used.has(title)) title = `${name} (${++n})`
      used.add(title)
      if (s) s.title = title
      const pick = button('', () => choose(s))
      const art = element('span')
      const cover = s?.items.find(item => item.thumb)
      if (cover) thumbnail(art, cover)
      else art.append(icon(s ? 'folder' : 'squares'))
      const label = element('span', s?.title ?? name)
      if (s) label.append(element('small', s.saved ? `Saved · ${s.items.filter(i => i.file).length} connected` : ({
        folder: 'Folder', files: 'Files', example: 'Example', synology: s.studio ? 'NAS · Studio previews' : s.total == null ? 'Previews only' : `Of ${s.total} · Previews`,
      })[s.kind]))
      pick.append(art, label, element('small', s ? s.items.length : all().length))
      if (s === selection) pick.setAttribute('aria-current', 'true')
      row.append(pick)
      if (s) {
        const close = button('', () => remove(s), 'close')
        close.setAttribute('aria-label', `Remove ${s.title}`)
        close.title = `Remove ${s.title} from this view`
        row.append(close)
      }
      rail.append(row)
    }
    for (const node of spaces) {
      const s = connections().find(s => s.space === node.value)
      node.disabled = !!s && !s.more
      const name = node.value === 'personal' ? 'Personal' : 'Shared'
      node.textContent = s ? `${name} · ${s.more ? 'Next page' : 'Loaded'}` : name
    }
    const items = all()
    $('check').disabled = !crypto.subtle || !items.some(canCheck)
    $('reconnect').hidden = !crypto.subtle || !items.some(canReconnect)
    $('save').disabled = !local().length
  }
  function drawInfo(item, info, go) {
    const s = item.source, meta = item.meta
    const list = element('dl')
    function add(label, text) {
      const value = element('dd', text)
      if (text) list.append(element('dt', label), value)
      return value
    }
    add('Source', s.title)
    add('File', item.path || item.name)
    const rendition = add('Displayed', 'Loading…')
    add(s.space ? 'NAS date¹' : 'Captured', [meta.date, meta.time, meta.offset].filter(Boolean).join(' ') || 'Undated')
    add('Camera', meta.camera)
    add('Lens', meta.lens)
    add('Dimensions', item.dimensions || (meta.width && meta.height && `${meta.width} × ${meta.height}`))
    if (item.duration) add('Duration', `${item.duration.toFixed(1)} s`)
    add('Size', item.size != null ? `${item.size.toLocaleString()} bytes` : '')
    add('Location', item.location)
    add('Tags', item.tags?.join(' · '))
    add('Credit', item.credit)
    if (s.kind !== 'synology') add(s.saved ? 'Saved SHA-256' : 'SHA-256', item.sha256 || (item.failed ? 'Read failed' : 'Not checked'))
    info.replaceChildren(element('h3', 'File details'), list)
    if (reviewImage && s.kind !== 'example' && filters.photo(item)) {
      const review = button('Review this image', () => {
        // The viewer can be sorted or filtered independently of its source.
        // Resolve a NAS item in the original selection before closing it.
        if (s.kind === 'synology') {
          const row = s.rows[s.items.indexOf(item)]
          reviewImage({ id: row.id, source: `${s.space ? 'space' : 'folder'}:${s.reviewKey}` })
        } else reviewImage({ id: item.id, source: selectionId(s) })
      })
      review.className = 'gather-related'
      list.before(review)
    }
    if (s.space) info.append(element('p', '¹ Synology time in your device’s zone. Previews only. Open Synology Photos for originals or playback.'))
    if (item.cameraJpeg) info.append(element('p', 'This preview uses the JPEG inside the CR2. Open the original in a RAW editor to check the sensor data and edits.'))
    else if (s.studio) info.append(element('p', 'The Mac makes a JPEG up to 2048 px from the NAS file. A preview can use an embedded image. Check the full original separately.'))
    if (s.saved) info.append(element('p', item.file ? 'Reconnected by path, size and SHA-256. Details come from the saved record.'
      : canReconnect(item) ? 'Saved record only. Use Reconnect files to compare the selected file with the saved checksum.' : 'Saved record only. Add the file as another source to see it.'))
    for (const [label, map] of [['Matching checksums', matches.identical], ['Possible companions', matches.related]]) {
      const others = map.get(item.id)
      if (!others?.length) continue
      info.append(element('h3', label))
      for (const other of others) {
        const text = `${other.name} · ${other.source.title}`
        const index = results.indexOf(other)
        if (index === -1) info.append(element('p', `${text} · Outside this view`))
        else {
          const link = button(text, () => go(index))
          link.className = 'gather-related'
          info.append(link)
        }
      }
    }
    if (matches.related.has(item.id) || matches.identical.has(item.id)) {
      info.append(element('p', 'Names suggest pairs. Saved checksums describe earlier reads. Every copy stays separate; backup status is unknown.'))
    }
    info.scrollTop = 0
    return rendition
  }
  async function load(inspections, item, abort, rendition, { frame, zoom, compare, pinned, pinSignal }) {
    // Changing frames revokes the old URLs. Reuse only the active and pinned
    // camera JPEGs, including when comparison ends without changing frames.
    for (const photo of inspections.keys()) {
      if (photo !== item && photo !== pinned) inspections.delete(photo)
    }
    pinSignal?.addEventListener('abort', () => inspections.delete(pinned), { once: true, signal: abort })
    const fail = () => {
      if (abort.aborted) return
      const advice = item.read && item.cameraJpeg ? 'Preview unavailable' : !item.blob && !item.read ? item.issue
        : 'This browser couldn’t open the file. Try a compatible viewer or select the file again.'
      frame.replaceChildren(element('p', advice))
      rendition.textContent = 'Unavailable'
      if (pinned) compare.disabled = false
    }
    if (!item.blob && !item.read) return fail()
    if (item.video) {
      const video = element('video')
      video.controls = video.playsInline = video.disablePictureInPicture = video.disableRemotePlayback = true
      video.setAttribute('aria-label', item.title)
      if (item.thumb) video.poster = item.url
      video.onerror = fail
      video.onloadedmetadata = () => { rendition.textContent = 'Selected video' }
      abort.addEventListener('abort', () => {
        video.onerror = video.onloadedmetadata = null
        stopMovie(video)
      }, { once: true })
      video.src = mediaURL(item.blob, abort)
      frame.replaceChildren(video)
      return
    }
    async function figure(photo) {
      let blob = photo.read ? inspections.get(photo) : await displayPhoto(photo, abort)
      if (photo.read && !blob) {
        const result = await photo.read(photo.cameraJpeg ? 'preview' : 'xl', abort)
        abort.throwIfAborted()
        // The other half of a comparison may already have failed. Handle
        // access loss here even if Promise.all has already rejected.
        if (expired.has(result.error)) return dropSynology()
        blob = result.image
      }
      if (!blob) throw new Error()
      const img = element('img')
      img.alt = photo.name
      img.src = mediaURL(blob, photo === pinned ? AbortSignal.any([abort, pinSignal]) : abort)
      await img.decode()
      abort.throwIfAborted()
      if (photo.cameraJpeg && photo.read) inspections.set(photo, blob)
      const figure = element('figure')
      figure.append(img, element('figcaption', `${photo.cameraJpeg ? 'Camera JPEG · ' : ''}${photo.name} · ${photo.source.title}`))
      return figure
    }
    try {
      const frames = await Promise.all((pinned ? [pinned, item] : [item]).map(figure))
      if (abort.aborted) return
      frame.replaceChildren(...frames)
      rendition.textContent = item.cameraJpeg ? 'Embedded camera JPEG' : item.read ? 'Synology still preview'
        : item.source.studio ? 'Mac Studio · JPEG preview' : 'Selected image'
      zoom.disabled = compare.disabled = false
    } catch { fail() }
  }
  function open(index) {
    const inspections = new Map()
    let dirty = false
    viewer.open({
      label: 'Photos', items: results, drawInfo, thumbnail, changed() { dirty = true },
      load: (...args) => load(inspections, ...args),
      canPair: item => !!item.cameraJpeg || (item.kind === 'photo' && !!(item.blob || item.read)),
      dismiss(item, last) {
        if (dirty) renderGrid()
        const buttons = grid.querySelectorAll('button')
        return buttons[results.indexOf(item)] ?? buttons[Math.min(last, buttons.length - 1)] ?? $('heading')
      },
    }, index)
  }
  function tile(item, index) {
    const node = button('', () => open(index))
    const art = element('span')
    thumbnail(art, item)
    const label = element('small', item.cameraJpeg ? 'CR2 · Preview' : item.format)
    if (item.kind === 'video') label.prepend(icon('play'))
    art.append(label)
    if (item.favorite) art.append(icon('heart'))
    const note = item.issue || (matches.identical.has(item.id) ? 'Matching checksum' :
      matches.related.has(item.id) ? 'Possible companion' : item.kind === 'video' && item.read ? 'Still only' : '')
    if (note) art.append(element('em', note))
    node.title = `${item.name} · ${item.source.title}`
    node.setAttribute('aria-label', [node.title, item.cameraJpeg && 'Camera JPEG', item.favorite && 'Favorite', note].filter(Boolean).join(' · '))
    node.append(art, element('strong', item.name), element('small', item.source.title))
    return node
  }
  const filters = {
    photo: item => ['photo', 'raw', 'still'].includes(item.kind), video: item => item.kind === 'video',
    favorite: item => item.favorite, review: item => item.issue || item.failed,
    related: item => matches.related.has(item.id), identical: item => matches.identical.has(item.id),
    undated: item => !item.meta.date,
  }
  function renderGrid() {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const filter = filters[view.value]
    results = (selection?.items ?? all()).filter(item => {
      if ((format.value && item.format !== format.value) || (filter && !filter(item))) return false
      if (!words.length) return true
      const text = [item.name, item.path, item.meta.date, monthOf(item), item.meta.camera, item.meta.lens,
        item.kind, item.source.title, item.location, item.tags?.join(' '), item.issue].filter(Boolean).join(' ').toLowerCase()
      return words.every(word => text.includes(word))
    })
    if (sort.value === 'date') results.sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || '')
      || (b.meta.time || '').localeCompare(a.meta.time || ''))
    if (sort.value === 'name') results.sort((a, b) => byName.compare(a.name, b.name))
    $('heading').textContent = selection?.title ?? 'All sources'
    const n = new Set(results.map(item => item.source)).size
    const previews = results.filter(item => item.source.kind === 'synology').length
    $('compatibility').disabled = !results.length
    $('count').textContent = [
      numberOf(results.length, 'item'), n && numberOf(n, 'source'),
      previews && numberOf(previews, 'NAS preview'), !previews && bytes(sum(results)),
    ].filter(Boolean).join(' · ')
    $('reset').hidden = !(words.length || filter || format.value)
    $('note').textContent = ({
      related: 'Same base name in one folder. Check the files before treating them as a pair.',
      identical: 'Equal size and SHA-256. Saved inventories report earlier checks. Use Check for matches to read eligible local files.',
      review: 'Files without previews, saved listings and read errors.',
    })[view.value] || (results.some(i => i.source.saved && !i.file)
      ? 'Saved lists contain no media. Reconnect checked files or add a new source.'
      : connections().length ? 'NAS previews clear when you leave this view. Use Add source for more.' : '')
    grid.replaceChildren()
    if (!results.length) return grid.append(element('p', 'No matches. Try another source or reset the filters.'))
    let previous, group
    for (const [i, item] of results.entries()) {
      const label = sort.value === 'date' ? monthOf(item) : sort.value === 'source' ? item.source.title : ''
      if (previous !== label) {
        previous = label
        if (label) grid.append(element('h2', label))
        group = element('div')
        grid.append(group)
      }
      group.append(tile(item, i))
    }
  }
  function render() {
    urls ??= new AbortController()
    $('start').hidden = !!sources.length
    $('library').hidden = !sources.length
    sourcesList()
    const before = format.value
    format.replaceChildren(new Option('All formats', ''))
    for (const ext of [...new Set(all().map(item => item.format))].sort()) format.add(new Option(ext, ext))
    format.value = before
    if (sources.length) renderGrid()
    else {
      results = []
      grid.replaceChildren()
      $('heading').textContent = $('count').textContent = $('note').textContent = ''
      sort.value = 'date'
      if (artwork) return
      artwork = true
      for (const id of sample.examples.mosaic) {
        const img = element('img')
        img.alt = ''
        $('mosaic').append(img)
        image({ id: `sample:${id}`, type: 'image/webp' }).then(url => {
          if (!signal.aborted) img.src = url
        }).catch(() => img.remove())
      }
    }
  }
  query.oninput = view.onchange = format.onchange = sort.onchange = renderGrid
  $('reset').onclick = () => { resetFilters(); renderGrid(); query.focus() }
  $('density').onclick = () => $('density').setAttribute('aria-pressed', grid.classList.toggle('compact'))
  $('home').onclick = () => document.getElementById('go-home').click()
  $('home').hidden = $('sample').hidden = offline
  $('review').hidden = offline
  signal.addEventListener('abort', () => {
    cancel()
    urls?.abort()
    sources = results = []
    selection = matches = null
    panel.replaceChildren()
  }, { once: true })
  return {
    focus,
    connection: () => connections()[0]?.key,
    disconnected(key) {
      if (connections().some(s => s.key === key)) dropSynology()
    },
    // Only the direct transition to Photo review can carry the selected
    // NAS listing. Its previews are always discarded here and read afresh.
    review(groupsFor) {
      return {
        local: local().map(s => ({
          id: s.id, kind: s.kind, label: s.title ?? s.label, added: s.added, observedAt: s.observedAt,
          selectionId: selectionId(s), groups: groupsFor(selectionId(s)),
          items: s.items.map(({ id, name, path, size, modified, meta, thumb, issue, dimensions, cameraJpeg, file, blob, sha256, checkedAt }) => ({
            id, name, path, size, modified, meta, thumb, issue, dimensions, cameraJpeg, attached: !!file,
            sha256, checkedAt,
            open: blob && (job => displayPhoto({ blob, cameraJpeg }, job)),
          })),
        })),
        nas: connections().map(({ key, reviewKey, space, folder, rows, checked, total, more, gap }) =>
          ({ key, reviewKey, space, folder, rows, checked, total, more, gap })),
      }
    },
    locations() {
      return local().map(s => ({
        id: s.id, selectionId: selectionId(s), label: s.title ?? s.label, kind: s.kind, added: s.added,
        observedAt: s.observedAt ?? null, saved: !!s.saved,
        items: s.items.map(item => ({
          id: item.id, name: item.name, path: item.path, size: item.size, modified: item.modified ?? null,
          attached: !!item.file, sha256: item.sha256 ?? null, checkedAt: item.checkedAt ?? null,
        })),
      }))
    },
    show(visible, configured = false) {
      if (panel.hidden === !visible) return
      panel.hidden = !visible
      if (visible) {
        $('nas').hidden = $('spaces').hidden = !synology || !configured
        return render()
      }
      cancel()
      viewer.close()
      urls?.abort()
      urls = null
      sources = local()
      if (selection?.kind === 'synology') selection = null
      for (const item of all()) delete item.url
      results = []
      matches = photoMatches(sources)
      grid.replaceChildren()
      rail.replaceChildren()
      resetFilters()
      $('heading').textContent = $('count').textContent = $('note').textContent = message.textContent = ''
    },
  }
}
