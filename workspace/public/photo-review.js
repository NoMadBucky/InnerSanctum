import { imageURL, mediaURL } from './photo-files.js'
import { maxReviewBytes, observeImages, planLocation, readProgress, recordProgress, reviewBook, reviewCounts, reviewedCopies, reviewFlags, reviewStages, writeProgress } from './photo-progress.js'
import { candidate, decideProjects, linkedCount, projectMatch, projectUsage, reviewProjects } from './review-projects.js'
import { gatherImages, macImages, nasBatch, nasImages, nasResult, readImage } from './review-sources.js'
import { bindReviewTags } from './review-tags.js'
import { bindReviewPicker } from './review-picker.js'
import { bindReviewViewer } from './review-viewer.js'

const pageSize = 12
const selectionLimit = 500
const projectScope = 'Open listings only. Missing matches do not rule out project use.'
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

// Persist decisions separately from the short-lived readers in `active`.
export function bindPhotoReview({ element, icon, signal, request, projects = new Map(), mac, synology, locate, prepareAura, offline = false }) {
  const panel = document.getElementById('photo-review')
  const $ = id => document.getElementById('review-' + id)
  const grid = $('grid'), detail = $('detail'), query = $('query'), format = $('format')
  const dialog = $('dialog'), body = $('body'), notice = $('notice')
  const active = new Map(), tiles = new Map(), chosen = new Set(), cursors = new Map()
  const project = $('project'), flag = $('flag'), previewed = new WeakSet()
  for (const [alias, item] of projects) project.add(new Option(item.name, alias))
  project.hidden = !projects.size
  let book = reviewBook(), scope = '', stage = 0, page = 0, selected, results = [], tagFilter
  let view, listing, sheet, rendering, zoom, nas, macStamp, pendingMac, timer, opening, dirty = false
  let revision = null, loadingSaved = false, saving = false, changes = 0
  let autosave, pendingSave = false, matches = new Set()
  let macRevision, openingProject, openingImage, suggestions = [], newSuggestions = false, lastEdit
  let position, returning = false, editingSheet, refreshAfterDialog = false, rangeStart, updateProjectList
  const narrow = matchMedia('(max-width: 860px)')
  const compactFilters = matchMedia('(max-width: 1150px)')
  function sidebar() {
    $('lists').hidden = !narrow.matches
    $('refine').hidden = !compactFilters.matches
    $('sidebar').hidden = narrow.matches && $('lists').getAttribute('aria-expanded') !== 'true'
    const tools = $('tools'), coverage = $('coverage')
    if (narrow.matches && tools.parentNode !== $('sidebar')) {
      $('sidebar').prepend(tools, coverage)
      grid.after($('pages'))
    }
    if (!narrow.matches && tools.parentNode === $('sidebar')) {
      panel.querySelector('.pr-top').append(tools)
      panel.querySelector('.pr-notes').prepend(coverage)
      $('batch').before($('pages'))
    }
  }
  $('refine').onclick = () => $('refine').setAttribute('aria-expanded', String($('refine').getAttribute('aria-expanded') !== 'true'))
  $('lists').onclick = () => {
    $('lists').setAttribute('aria-expanded', String($('sidebar').hidden))
    sidebar()
  }
  narrow.addEventListener('change', sidebar, { signal })
  compactFilters.addEventListener('change', sidebar, { signal })
  sidebar()
  // Wrapping, the selection and the available actions all change the bar's
  // height. Leave at least two thirds of the viewport for the contact sheet.
  const batchBar = $('batch')
  function fitBatch() {
    if (panel.hidden) return
    const height = batchBar.offsetHeight
    const pinned = !narrow.matches && height > 0 && height * 3 <= window.innerHeight
    batchBar.classList.toggle('pr-pinned', pinned)
    grid.style.setProperty('--batch-height', `${pinned ? height : 0}px`)
  }
  const batchSize = new ResizeObserver(fitBatch)
  batchSize.observe(batchBar)
  window.addEventListener('resize', fitBatch, { signal })
  signal.addEventListener('abort', () => batchSize.disconnect(), { once: true })
  $('export').hidden = $('reload').hidden = offline
  if (offline) $('open').textContent = 'Open progress'
  const state = item => book.places.get(item.source).states.get(item.reviewKey)
  const tagsFor = item => book.places.get(item.source).tags.get(item.reviewKey) ?? []
  const decision = item => book.places.get(item.source).decisions.get(item.reviewKey)
  const confirmed = item => decision(item)?.projects?.some(alias => projects.has(alias))
  const tags = bindReviewTags({ element, button, editDialog, close, tagsFor, normalize, byName, count, number })
  const picker = bindReviewPicker({ element, button, count, number, editDialog, close, imageChoice,
    projects, decision, changeLinks, selectionLimit })
  const viewer = bindReviewViewer({ element, icon, button, dialog, number, chosen, selectionLimit, selectRange })
  let evidence = reviewProjects(active, projects, decision)
  const projectName = link => projects.get(link.alias).name
  function rebuild() {
    evidence = reviewProjects(active, projects, decision)
    tags.refresh(active)
    newSuggestions = false
  }
  const placeName = key => active.get(key)?.folder ? `NAS folder · ${active.get(key).folder}` : book.places.get(key).label
  function button(text, run) {
    const b = element('button', text)
    b.onclick = run
    return b
  }
  function scheduleSave() {
    clearTimeout(autosave)
    if (!offline && revision !== null && !saving && !loadingSaved && !signal.aborted && pendingSave) {
      autosave = setTimeout(() => save(false), 700)
    }
  }
  function changed(auto = true) {
    changes++
    dirty = true
    if (auto && !offline) pendingSave = true
    scheduleSave()
    $('save-note').textContent = offline ? 'Practice · Save your changes before reloading.' :
      revision === null ? 'Autosave paused · Load saved progress before saving.' :
        pendingSave ? 'Saving changes…' : 'New listing · Edits save automatically.'
  }
  function close() {
    const reviewing = dialog.classList.contains('pr-viewing')
    zoom?.abort()
    zoom = null
    editingSheet?.abort()
    editingSheet = null
    updateProjectList = null
    body.inert = false
    dialog.close()
    body.replaceChildren()
    $('heading').textContent = ''
    dialog.classList.remove('pr-zoom', 'pr-viewing')
    if (reviewing && !panel.hidden && !signal.aborted) tiles.get(selected)?.pick.focus()
  }
  dialog.querySelector('button').onclick = close
  dialog.oncancel = event => { event.preventDefault(); close() }
  dialog.onclose = () => {
    if (!dialog.open && !panel.hidden && refreshAfterDialog) refreshMatches()
  }
  function modal(title, ...nodes) {
    $('heading').textContent = title
    body.replaceChildren(...nodes)
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }
  function editDialog(...args) {
    editingSheet?.abort()
    editingSheet = new AbortController()
    body.inert = false
    modal(...args)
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
    const { stages, total, places, finished, flags } = reviewCounts(book)
    $('total').textContent = `${number(stages[2])} of ${count(total, 'image')} integrated`
    $('album-count').textContent = count(stages[2], 'album pick')
    $('album-view').disabled = $('album-export').disabled = !stages[2]
    $('archives').textContent = `Archive · ${number(flags.archive)}`
    $('deletions').textContent = `Deletion candidates · ${number(flags.delete)}`
    $('archives').disabled = !flags.archive
    $('deletions').disabled = !flags.delete
    $('flag-export').disabled = !flags.archive && !flags.delete
    // Rounding to 100% while a single record is outstanding is misleading.
    $('percent').textContent = total ? `${Math.floor(stages[2] * 100 / total)}%` : '—'
    $('meter').replaceChildren(bar(stages))
    const options = $('stages')
    options.replaceChildren()
    for (const [i, label] of [[-1, 'All'], ...reviewStages.entries()]) {
      const n = number(i < 0 ? total : stages[i])
      const filter = button('', () => {
        stage = i
        resetPage()
        $('stages').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
      })
      filter.append(element('span', label), element('span', ' · '), element('span', n))
      filter.setAttribute('aria-label', `${label} · ${n}`)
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
    progressButtons()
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
  function progressButtons() {
    const empty = !book.places.size && !book.plans.length
    const busy = !!listing || loadingSaved || saving
    $('record').disabled = saving || loadingSaved || empty
    $('save').disabled = busy || (!offline && revision === null) || (empty && !book.history.length)
    $('export').disabled = busy || (empty && !book.history.length)
    $('open').disabled = $('reload').disabled = busy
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
    notice.textContent = offline ? 'Checkpoint added. Save progress to keep it.' : 'Checkpoint added.'
  }
  function download(text, filename) {
    const link = element('a')
    const url = mediaURL(new Blob([text], { type: 'application/json' }), view.signal)
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
  function exportProgress() {
    confirm('Save private progress?',
    'Download location labels, record identifiers, decisions, review tags, copy identifiers and the last 365 checkpoints. The file is unencrypted. Keep it private.' +
      (offline ? ' Open it here to resume your practice.' : ' Save Gather inventories separately to match selected files again.'),
    'Download progress', () => {
      const next = { ...book, history: [...book.history] }
      if (offline) recordProgress(next)
      let text
      try { text = writeProgress(next) } catch {
        notice.textContent = 'The progress file exceeds 20 MiB. Your changes remain in this tab.'
        return
      }
      download(text, `Photo-${offline ? 'practice' : 'progress'}-${new Date().toISOString().slice(0, 10)}.json`)
      if (offline) {
        book = next
        dirty = false
        $('save-note').textContent = 'Download requested · Check your saved file.'
        chart()
      } else notice.textContent = 'Backup download requested.'
    })
  }
  $('export').onclick = exportProgress
  $('save').onclick = offline ? exportProgress : () => save(true)
  async function save(checkpoint) {
    if (signal.aborted || saving || loadingSaved || offline || revision === null || !checkpoint && !pendingSave) return
    clearTimeout(autosave)
    pendingSave = false
    const stamp = changes
    const next = { ...book, history: [...book.history] }
    if (checkpoint) recordProgress(next)
    saving = true
    progressButtons()
    try {
      const response = await request('/photo-progress', { action: 'save', revision, progress: JSON.parse(writeProgress(next)) }, signal)
      signal.throwIfAborted()
      if (response.status === 409) {
        revision = null
        $('save-note').textContent = 'A newer save exists. Export your changes if needed, then load saved progress.'
        return
      }
      if (!response.ok) throw new Error()
      const saved = await response.json()
      signal.throwIfAborted()
      if (!Number.isSafeInteger(saved.revision) || saved.revision !== revision + 1) throw new Error()
      revision = saved.revision
      book.history = next.history
      dirty = changes !== stamp
      $('save-note').textContent = dirty ? 'Saved earlier changes · New edits are unsaved.' :
        checkpoint ? 'Progress saved privately.' : 'Autosaved privately.'
    } catch {
      if (!signal.aborted) $('save-note').textContent = 'Couldn’t save progress. Your changes are still in this tab.'
    } finally {
      saving = false
      scheduleSave()
      if (!signal.aborted && !panel.hidden) chart()
    }
  }
  async function loadSaved(job, announce = false) {
    const stamp = changes
    clearTimeout(autosave)
    loadingSaved = true
    progressButtons()
    try {
      const response = await request('/photo-progress', { action: 'load' }, job)
      if (!response.ok) throw new Error()
      const saved = await response.json()
      job.throwIfAborted()
      if (changes !== stamp) return
      if (!Number.isSafeInteger(saved.revision) || saved.revision < 0) throw new Error()
      const next = saved.progress ? readProgress(JSON.stringify(saved.progress)) : reviewBook()
      const updated = observeImages(next, active.values())
      forgetEdit()
      book = next
      rebuild()
      revision = saved.revision
      pendingSave = false
      dirty = false
      clearSelection()
      $('save-note').textContent = saved.progress ? 'Saved decisions restored · Autosave on.' : 'Private · Autosave on.'
      if (updated) changed(false)
      if (announce) clear(0)
    } catch {
      if (!job.aborted) $('save-note').textContent = 'Couldn’t load saved progress. Your current decisions are unchanged.'
    } finally {
      if (!job.aborted || view?.signal === job) {
        loadingSaved = false
        scheduleSave()
        if (!signal.aborted && !panel.hidden) progressButtons()
      }
    }
  }
  $('reload').onclick = () => {
    const load = () => loadSaved(view.signal, true)
    if (dirty) confirm('Load saved progress?', 'This replaces unsaved decisions in this tab. Export progress first if you want a backup.', 'Load saved decisions', load)
    else load()
  }
  $('open').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const [file] = $('file').files
    $('file').value = ''
    if (!file || panel.hidden || $('open').disabled) return
    const job = view.signal
    opening = file
    try {
      if (file.size > maxReviewBytes) throw new Error()
      const bytes = await file.arrayBuffer()
      if (job.aborted || opening !== file || dialog.open || $('open').disabled) return
      const next = readProgress(new TextDecoder('utf-8', { fatal: true }).decode(bytes), projects, book)
      if ([...next.places.keys()].some(key => key.startsWith('example:') !== offline)) throw new Error()
      const { total, stages } = reviewCounts(next)
      confirm('Open saved progress?', `${count(total, 'image')} · ${number(stages[2])} integrated. This replaces the current decisions and history, then matches records against open listings. ${offline ? '' : 'Imported decisions will autosave. '}${dirty ? 'You have unsaved changes.' : ''}`,
        'Use this progress', () => {
          let updated
          try { updated = observeImages(next, active.values()) } catch { return invalidFile() }
          forgetEdit()
          book = next
          rebuild()
          clearSelection()
          dirty = false
          $('save-note').textContent = offline ? 'Practice progress opened.' : 'Saved decisions · Availability needs a current listing.'
          if (updated || !offline) changed()
          notice.textContent = offline ? 'Your practice decisions and checkpoints are restored.' :
            'Progress opened. List each source again to see its images. New records start in Needs review.'
          clear(0)
        })
    } catch { if (!job.aborted && opening === file) invalidFile() }
    finally { if (opening === file) opening = null }
    function invalidFile() {
      notice.textContent = 'Choose a matching photo progress file up to 20 MiB. Your current progress is unchanged.'
    }
  }

  function clearSelection() {
    chosen.clear()
    rangeStart = null
  }
  function resetPage() {
    if (editingSheet || zoom) close()
    clearSelection()
    page = 0
    selected = null
    grid.scrollTop = detail.scrollTop = 0
    chart()
    filter()
  }
  function clear(next = -1, decision = '') {
    scope = format.value = query.value = project.value = ''
    tagFilter = undefined
    flag.value = decision
    stage = next
    resetPage()
  }
  $('clear').onclick = () => {
    $('sort').value = 'source'
    $('hide').checked = true
    $('include').checked = false
    clear()
  }
  $('include').onchange = $('hide').onchange = resetPage
  $('by-tag').onclick = () => tags.filter(tagFilter, next => {
    tagFilter = next
    resetPage()
    $('results').focus({ preventScroll: true })
  })
  function showList(next, decision) {
    clear(next, decision)
    $('browse').click()
  }
  $('album-view').onclick = () => showList(2)
  $('archives').onclick = () => showList(-1, 'archive')
  $('deletions').onclick = () => showList(-1, 'delete')
  $('album-export').onclick = () => exportList(false)
  $('flag-export').onclick = () => exportList(true)
  function exportList(flagged) {
    const include = (place, id) => flagged ? candidate(place.decisions.get(id)?.flag) : place.states.get(id) === 2
    confirm(flagged ? 'Export archive and deletion candidates?' : 'Export private album picks?',
      (flagged ? 'Download all archive and deletion flags, including known project links and unconfirmed suggestions. Check project use and backups separately. ' :
        'Download only Integrated records from all locations. ') +
      'Open listings can supply filenames and source details; earlier records may have only a review ID. This unencrypted list contains no photos. Keep it private.',
      flagged ? 'Download flagged list' : 'Download album list', async () => {
      const job = view.signal
      const current = book, snapshot = evidence, edited = lastEdit
      const included = [...active.values()].filter(source =>
        source.items.some(item => include(book.places.get(source.key), item.reviewKey)))
      if (!await checkAccess(job, included.some(s => onNas(s.key)), included.some(s => s.key.startsWith('mac:')), flagged)) return
      if (job.aborted || current !== book || snapshot !== evidence || edited !== lastEdit) return
      const picks = []
      let unlisted = 0
      for (const place of book.places.values()) {
        const { key, label, states, tags, decisions } = place
        const source = active.get(key)
        const listed = new Map()
        for (const item of source?.items ?? []) if (include(place, item.reviewKey)) listed.set(item.reviewKey, item)
        for (const [reviewId, status] of states) {
          if (!include(place, reviewId)) continue
          const item = listed.get(reviewId)
          if (!item) unlisted++
          const saved = decisions.get(reviewId)
          const links = item ? evidence.get(item).links : (saved?.projects ?? []).filter(alias => projects.has(alias))
            .map(alias => ({ alias, reason: 'Confirmed in Review' }))
          // Explicitly project display metadata; never serialize a reader row.
          picks.push({
            reviewId, sourceKey: key, location: label, reviewTags: tags.get(reviewId),
            ...(flagged && { flag: saved.flag, stage: reviewStages[status], projects: links,
              unavailableProjects: saved.projects?.filter(alias => !projects.has(alias)).length || undefined,
              suggestions: item ? evidence.get(item).suggestions : undefined, listedAt: item && source.checked,
              fileLinksUnavailable: item && key.startsWith('mac:') && source.revision == null || undefined }),
            availability: !item ? 'needs-listing' : item.local && !item.attached ? 'inventory-only' : 'listed',
            name: item?.name, sourcePath: item?.path, nasFolderLabel: item && source.folder,
            bytes: item?.size, modified: item?.modified,
          })
        }
      }
      const exportedAt = new Date().toISOString()
      const list = flagged ? {
        type: 'photo-review-candidates',
        projectCoverage: [projectScope, macCoverageNote(), macStamp && macRevision == null && 'File X-Ray links unavailable.']
          .filter(Boolean).join(' '),
        candidates: picks,
      } : { type: 'curated-photo-album-picks', picks }
      const text = JSON.stringify({ version: 1, practice: offline, exportedAt, ...list })
      if (new TextEncoder().encode(text).length > maxReviewBytes) {
        notice.textContent = 'The list exceeds 20 MiB. Your decisions remain in this tab.'
        return
      }
      download(text, `Photo-${flagged ? 'flags' : 'album'}-${offline ? 'practice-' : ''}${exportedAt.slice(0, 10)}.json`)
      notice.textContent = `Download requested · ${count(picks.length, flagged ? 'candidate' : 'pick')}.` +
        (unlisted ? ` Relist sources to recover file details for ${count(unlisted, 'entry')}.` : '')
    })
  }
  $('browse').onclick = () => {
    $('results').focus({ preventScroll: true })
    panel.querySelector('.pr-scope').scrollIntoView({ block: 'start' })
  }
  $('density').onclick = () => {
    const large = grid.classList.toggle('pr-large')
    $('density').setAttribute('aria-pressed', String(large))
    if (selected) tiles.get(selected)?.pick.scrollIntoView({ block: 'nearest' })
  }
  function filters() {
    const before = format.value
    const types = new Set()
    for (const source of active.values()) for (const item of source.items) types.add(item.format)
    format.replaceChildren(new Option('All formats', ''))
    for (const type of [...types].sort()) format.add(new Option(type, type))
    format.value = types.has(before) ? before : ''
    $('by-project').hidden = !projects.size || !types.size
  }
  function matchesProjectFilter(item, info, alias, include) {
    const { links, suggestions } = info
    switch (alias) {
      case '': return true
      case ':linked': return linkedCount(info) > 0
      case ':shared': return linkedCount(info) > 1
      case ':covers': return !!(info.posters?.length || item.cover && item.source.startsWith('mac:'))
      case ':suggested': return !!suggestions.length
      case ':confirmed': return !!confirmed(item)
      case ':dismissed': return !!info.dismissed.length
      case ':matched': return projectMatch(info)
      case ':none': return !linkedCount(info)
      case ':unmatched': return !projectMatch(info)
      default: return links.some(link => link.alias === alias) || include && suggestions.some(link => link.alias === alias)
    }
  }
  const suggestionProject = () => projects.has(project.value) ? project.value : ''
  function suggested(items) {
    const alias = suggestionProject()
    return items.filter(item => evidence.get(item).suggestions.some(link => !alias || link.alias === alias))
  }
  function filter(anchor) {
    clearTimeout(timer)
    timer = null
    refreshAfterDialog = newSuggestions = false
    matches = reviewedCopies(book)
    const type = format.value, alias = project.value, include = $('include').checked, decisionFilter = flag.value
    const hide = stage === 0 && $('hide').checked, sort = $('sort').value
    $('copies').hidden = stage !== 0
    $('proposals').hidden = !projects.has(alias)
    // An empty string selects untagged images; undefined leaves tags unrestricted.
    const tag = tagFilter && normalize(tagFilter)
    const tagLabel = tagFilter === undefined ? '' : tagFilter ? `Tag: ${tagFilter}` : 'No review tags'
    $('by-tag').hidden = !tagLabel && !tags.available()
    $('by-tag').textContent = tagLabel || 'Review tags'
    $('by-tag').classList.toggle('active', !!tagLabel)
    const applied = [type, alias, decisionFilter, tagLabel, sort !== 'source', stage === 0 && !hide].filter(Boolean).length
    $('refine').querySelector('span').textContent = applied ? `Filters · ${applied}` : 'Filters'
    let hidden = 0
    const terms = normalize(query.value.trim()).split(/\s+/).filter(Boolean)
    results = []
    for (const source of active.values()) {
      if (scope && scope !== source.key) continue
      for (const item of source.items) {
        if (stage >= 0 && stage !== state(item) || type && type !== item.format) continue
        if (decisionFilter) {
          const value = decision(item)?.flag ?? 'none'
          if (decisionFilter === ':candidates' ? !candidate(value) : decisionFilter !== value) continue
        }
        if (tag === '' ? tagsFor(item).length : tag && !tagsFor(item).some(value => normalize(value) === tag)) continue
        const info = evidence.get(item)
        if (!matchesProjectFilter(item, info, alias, include)) continue
        if (terms.length) {
          item.fileDate ??= when(item.modified ?? (item.time * 1000))
          const text = normalize([item.path || item.name, source.label, source.path || source.folder,
            item.meta?.camera, item.meta?.date, item.meta?.lens, item.location, item.tags?.join(' '),
            item.fields?.flat().join(' '), item.fileDate, tagsFor(item).join(' '),
            ...info.links.map(projectName), ...info.suggestions.map(projectName)]
            .filter(Boolean).join(' '))
          if (!terms.every(term => text.includes(term))) continue
        }
        if (hide && matches.has(item.match)) {
          hidden++
          continue
        }
        results.push(item)
      }
    }
    if (order[sort]) results.sort(order[sort])
    suggestions = suggested(results)
    // Keep the select-all target intact while the page's previews decode.
    $('select-results').textContent = `Select all ${number(results.length)} results`
    // Automatic duplicate filtering can finish after the user has checked a
    // box. Never leave an excluded occurrence in a cross-page selection.
    if (chosen.size) {
      const visible = new Set(results)
      for (const item of chosen) if (!visible.has(item)) chosen.delete(item)
      if (!visible.has(rangeStart)) rangeStart = null
    }
    // Reselect the intended batch, including rows already at the chosen
    // value, but never an unchecked row or one outside the current results.
    if (lastEdit?.batch.size > 1) {
      const previous = lastEdit.batch
      lastEdit.visible = results.filter(item => previous.has(item))
      const n = lastEdit.visible.length, total = previous.size
      $('reselect').textContent = `Reselect last batch · ${number(n)}` + (n < total ? ` of ${number(total)}` : '')
    }
    $('results').textContent = [scope && placeName(scope), stage >= 0 && reviewStages[stage],
      alias && project.selectedOptions[0].text, decisionFilter && flag.selectedOptions[0].text, type, tagLabel,
      `${count(results.length, 'image')} here`, hidden && `${count(hidden, 'duplicate')} hidden`].filter(Boolean).join(' · ')
    $('clear').hidden = !(scope || terms.length || applied || stage >= 0)
    if (anchor) {
      const index = results.indexOf(anchor)
      if (index >= 0) {
        selected = anchor
        page = Math.floor(index / pageSize)
      }
    }
    renderPage()
  }
  // Let a person finish inspecting a photo or editing a batch before new
  // matches move rows between pages. Reader revocation still clears it now.
  function refreshMatches() {
    if (timer) return
    if (dialog.open) {
      refreshAfterDialog = true
      return
    }
    const focused = document.activeElement
    const entry = [...tiles.values()].find(({ pick, check }) => focused === pick || focused === check)
    filter(selected)
    if (entry && !focused.isConnected) {
      const next = tiles.get(entry.item)
      const target = next ? (focused === entry.check ? next.check : next.pick) : tiles.get(selected)?.pick
      if (target) target.focus({ preventScroll: true })
      else $('results').focus({ preventScroll: true })
    }
    return true
  }
  // Paging through a large index can reuse the filtered, sorted results.
  // A pending search or a new match still needs a full pass.
  function renderPage() {
    const pages = Math.max(1, Math.ceil(results.length / pageSize))
    page = Math.min(page, pages - 1)
    const start = page * pageSize
    const items = results.slice(start, start + pageSize)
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
      const usage = element('span'), marker = element('span')
      usage.className = 'pr-usage'
      marker.className = 'pr-marker'
      pick.append(image, element('strong', item.name), badge, usage, marker)
      const check = element('input')
      check.type = 'checkbox'
      check.setAttribute('aria-label', `Select ${item.name}`)
      check.title = 'Shift-click a second checkbox to select a range.'
      check.onclick = event => selectRange(item, check.checked, event.shiftKey)
      tile.append(pick, check)
      grid.append(tile)
      const entry = { item, image, badge, usage, marker, pick, check }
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
    clearSelection()
    batch()
  }
  format.onchange = flag.onchange = $('sort').onchange = resetPage
  project.onchange = () => {
    $('include').checked = false
    resetPage()
  }
  function jump(n, anchor) {
    page = Math.max(0, n)
    grid.scrollTop = detail.scrollTop = 0
    goToPage(anchor)
    // A just-discovered duplicate can pull the next unseen image onto the
    // preceding page. Focus it there instead of skipping it.
    if (anchor && selected === anchor && page !== n) tiles.get(anchor).pick.focus()
    else $('results').focus()
  }
  const hiddenCopy = item => stage === 0 && $('hide').checked && matches.has(item.match)
  function goToPage(anchor) {
    if (timer) return resetPage()
    if (anchor) selected = anchor
    if (newSuggestions || query.value || [...tiles.keys()].some(hiddenCopy)) filter(anchor)
    else renderPage()
  }
  $('page').onchange = () => jump(Math.floor(+$('page').value || 1) - 1)
  $('prev').onclick = () => jump(page - 1)
  $('next').onclick = () => jump(page + 1, results[(page + 1) * pageSize])
  function clearSheet() {
    if (editingSheet) close()
    if (!dialog.open) refreshAfterDialog = false
    sheet?.abort()
    rendering = null
    tiles.clear()
    grid.replaceChildren()
    detail.replaceChildren()
  }
  function select(item, focus) {
    if (selected !== item) detail.scrollTop = 0
    selected = item
    paint()
    if (focus && narrow.matches) detail.focus()
  }
  function move(item, delta) {
    let i = results.indexOf(item) + delta
    while (results[i] && hiddenCopy(results[i])) i += delta
    if (!results[i]) return
    page = Math.floor(i / pageSize)
    detail.scrollTop = 0
    goToPage(results[i])
    tiles.get(selected)?.pick.focus()
  }
  function projectSummary(item, full = false) {
    const info = evidence.get(item)
    const { links, suggestions, unavailable, posters } = info
    const names = links.map(link => {
      const name = projectName(link)
      if (full && item.alias === link.alias && item.cover) return `${name} (project cover)`
      if (full && posters?.includes(link.alias)) return `${name} (catalog poster path)`
      return name
    }).join(', ')
    return [
      !full && linkedCount(info) > 1 && count(linkedCount(info), 'project'),
      full && names ? `Linked: ${names}` : names,
      unavailable && 'Saved project unavailable',
      suggestions.length && `Suggested: ${suggestions.map(projectName).join(', ')}`,
      full && item.source.startsWith('mac:') && active.get(item.source).revision == null && 'File X-Ray links unavailable',
    ].filter(Boolean).join(' · ')
  }
  function paintLabels() {
    for (const [item, { pick, badge, usage, marker }] of tiles) {
      const i = state(item)
      const value = decision(item)?.flag
      usage.textContent = projectSummary(item)
      usage.hidden = !usage.textContent
      marker.hidden = !value
      marker.dataset.flag = value || ''
      marker.textContent = reviewFlags[value] ?? ''
      pick.setAttribute('aria-pressed', String(item === selected))
      pick.title = [item.name, placeName(item.source), usage.textContent, marker.textContent].filter(Boolean).join(' · ')
      badge.textContent = [item.format, reviewStages[i], ...tagsFor(item)].join(' · ')
      badge.dataset.stage = i
    }
  }
  function paint() {
    paintLabels()
    batch()
    inspect()
  }
  function selectRange(item, checked, extend) {
    const start = extend && rangeStart ? results.indexOf(rangeStart) : -1
    const end = start < 0 ? -1 : results.indexOf(item)
    if (end < 0) {
      if (checked) chosen.add(item)
      else chosen.delete(item)
    } else {
      // Use the displayed sort and filter across pages. A range over the
      // limit must leave the old selection intact, including the last box.
      const next = new Set(chosen)
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
        if (checked) next.add(results[i])
        else next.delete(results[i])
        if (next.size > selectionLimit) {
          batch()
          notice.textContent = `That range would select more than ${number(selectionLimit)} images. Your selection is unchanged.`
          return
        }
      }
      chosen.clear()
      for (const row of next) chosen.add(row)
    }
    rangeStart = item
    batch()
  }
  function batch() {
    const items = [...chosen]
    let here = 0
    for (const [item, entry] of tiles) {
      entry.check.checked = chosen.has(item)
      if (entry.check.checked) here++
      entry.check.disabled = !entry.check.checked && items.length >= selectionLimit
    }
    $('all').checked = !!tiles.size && here === tiles.size
    $('all').indeterminate = !!here && !$('all').checked
    $('all').disabled = items.length + tiles.size - here > selectionLimit
    const summary = items.length ? `${number(items.length)} selected` : ''
    if ($('selected').textContent !== summary) $('selected').textContent = summary
    $('view-selected').hidden = !items.length
    $('select-results').hidden = results.length <= pageSize || items.length === results.length || results.length > selectionLimit
    $('select-group').hidden = !!items.length || results.length <= selectionLimit
    $('reselect').hidden = !!items.length || !lastEdit?.visible?.length
    $('actions').hidden = $('deselect').hidden = !items.length
    $('bulk').disabled = !items.some(item => !state(item) && previewed.has(item))
    $('integrate').disabled = !items.some(item => state(item) < 2 && previewed.has(item))
    $('revisit').hidden = !items.some(state)
    $('tag').disabled = $('link').disabled = $('mark').disabled = !items.length
    $('link').hidden = !projects.size
    $('choices').hidden = !items.some(item => confirmed(item) || evidence.get(item).dismissed.length)
    // Checking a subset narrows both routes to the suggestions dialog.
    // Count only this small batch on checkbox changes, even in a large index.
    const proposed = items.length ? suggested(items).length : suggestions.length
    $('suggestions').hidden = !proposed && !suggestions.length
    $('suggestions').disabled = !!timer || !proposed
    const caption = `${items.length ? 'Suggestions for selection' : 'Review suggestions'} · ${number(proposed)}`
    if ($('suggestions').textContent !== caption) $('suggestions').textContent = caption
    const missing = items.filter(item => !previewed.has(item))
    const unavailable = missing.filter(item => !item.preview).length
    $('unseen').hidden = !missing.some(item => item.preview && !tiles.has(item))
    $('selection-note').textContent = [
      unavailable && `${number(unavailable)} listed only. You can still tag, link or flag them.`,
      missing.length > unavailable && `${number(missing.length - unavailable)} need a working preview on their page before review or integration.`,
      results.length > selectionLimit && `Select up to ${number(selectionLimit)} at once.`,
    ].filter(Boolean).join(' ')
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
        refreshMatches()
      })
  }
  $('all').onchange = () => {
    rangeStart = null
    for (const item of tiles.keys()) {
      if ($('all').checked) chosen.add(item)
      else chosen.delete(item)
    }
    batch()
  }
  $('select-results').onclick = () => {
    if (timer || results.length > selectionLimit) return
    rangeStart = null
    for (const item of results) chosen.add(item)
    batch()
  }
  $('select-group').onclick = () => {
    if (timer || chosen.size || results.length <= selectionLimit) return
    picker.selectGroup(results, results.indexOf(selected), (items, start) => {
      rangeStart = null
      for (const item of items) chosen.add(item)
      jump(Math.floor(start / pageSize), items[0])
      if (chosen.size) $('view-selected').focus()
    })
  }
  $('view-selected').onclick = () => {
    if (timer || !chosen.size) return
    if (newSuggestions || [...tiles.keys()].some(hiddenCopy)) filter(selected)
    // Keep the sequence stable while unchecking and rechecking individual
    // images. Only the checked ones will be included in the next action.
    const sequence = results.filter(item => chosen.has(item))
    if (!sequence.length) return $('results').focus()
    selected = sequence[0]
    page = Math.floor(results.indexOf(selected) / pageSize)
    detail.scrollTop = 0
    renderPage()
    enlarge(tiles.get(selected), { sequence })
  }
  $('reselect').onclick = () => {
    if (chosen.size || !lastEdit?.visible?.length || timer) return
    rangeStart = null
    for (const item of lastEdit.visible) chosen.add(item)
    batch()
    $('deselect').focus({ preventScroll: true })
  }
  $('deselect').onclick = () => {
    clearSelection()
    batch()
    $('all').focus({ preventScroll: true })
  }
  $('unseen').onclick = () => {
    const missing = item => chosen.has(item) && item.preview && !previewed.has(item) && !tiles.has(item)
    const start = (page + 1) * pageSize
    let index = results.findIndex((item, i) => i >= start && missing(item))
    if (index < 0) index = results.findIndex(missing)
    if (index >= 0) jump(Math.floor(index / pageSize), results[index])
  }
  // The passive check also retires superseded Mac listings via
  // inventoryChecked. It cannot start an index or ask DSM for a file.
  async function checkAccess(job, needsNas, needsMac, usesEvidence = false, forAura = false) {
    // A suggestion for a Gather file can come from another open reader.
    if (usesEvidence) {
      needsNas ||= !!nas
      needsMac ||= !!macStamp
    }
    if (!needsNas && !needsMac && !forAura) return true
    const key = nas?.key
    const stamp = macStamp, links = macRevision
    try {
      const response = await request('/check', forAura ? { aura: true } : {}, job)
      job.throwIfAborted()
      if (forAura && response.headers.get('X-Aura-Available') !== '1') {
        close()
        notice.textContent = 'Couldn’t verify Aura access. Reopen Inner Sanctum before sharing.'
        return false
      }
      if (response.ok && (!needsNas || key && key === nas?.key && response.headers.get('X-Photos-Connection') === key)) {
        if (!needsMac) return true
        if (stamp && stamp === macStamp && links === macRevision &&
          response.headers.get('X-Library-Checked') === String(stamp) &&
          (links === undefined || response.headers.get('X-Review-Links') === (links == null ? 'unavailable' : String(links)))) return true
        if (!job.aborted && macStamp) {
          close()
          notice.textContent = 'Couldn’t verify the Mac index and project links. Read the Mac index again.'
        }
        return false
      }
    } catch { if (job.aborted) return false }
    if (needsNas && !job.aborted && key === nas?.key) forgetNas()
    else if (!job.aborted) {
      close()
      notice.textContent = 'Couldn’t check the current listing. No changes made. Try again.'
    }
    return false
  }
  async function current(items, usesEvidence = false, auraJob) {
    const edit = editingSheet?.signal ?? auraJob
    const job = edit ? AbortSignal.any([sheet.signal, edit]) : sheet?.signal
    const before = book, form = body.firstElementChild, snapshot = evidence, edited = lastEdit
    const image = selected
    if (!job || job.aborted || !items.length || body.inert || timer) return false
    // Keep the submitted choices stable during the passive reader check.
    // Escape and the dialog's close button can still cancel a pending edit.
    if (editingSheet) body.inert = true
    const ok = await checkAccess(job, items.some(item => item.nas), items.some(item => item.source.startsWith('mac:')), usesEvidence, !!auraJob)
    if (form === body.firstElementChild) body.inert = false
    return ok && !job.aborted && image === selected && !timer && before === book &&
      snapshot === evidence && edited === lastEdit && form === body.firstElementChild &&
      items.every(item => book.places.get(item.source)?.states.has(item.reviewKey))
  }
  // One undo per open listing. Values in the progress maps are replaced,
  // never edited in place. Save just the fields touched by this operation.
  function forgetEdit() {
    lastEdit = null
    $('undo').hidden = $('reselect').hidden = true
    $('undo').textContent = 'Undo'
  }
  function rememberEdit(items, fields, label, targets = items) {
    const prior = items.map(item => {
      const place = book.places.get(item.source)
      return fields.map(field => place[field].get(item.reviewKey))
    })
    lastEdit = { items, fields, prior, label, batch: new Set(targets) }
    $('undo').textContent = `Undo ${label} · ${number(items.length)}`
    $('undo').hidden = false
  }
  $('undo').onclick = async () => {
    const edit = lastEdit
    if (!edit || !await current(edit.items) || edit !== lastEdit) return
    const { items, fields, prior, label } = edit
    items.forEach((item, i) => {
      const place = book.places.get(item.source)
      fields.forEach((field, j) => {
        const value = prior[i][j]
        if (value === undefined) place[field].delete(item.reviewKey)
        else place[field].set(item.reviewKey, value)
      })
    })
    forgetEdit()
    if (fields.includes('decisions')) rebuild()
    if (fields.includes('tags')) tags.refresh(active)
    clearSelection()
    changed()
    chart()
    filter()
    notice.textContent = `Undid ${label} for ${count(items.length, 'image')}.`
    $('results').focus({ preventScroll: true })
  }
  const canAdvance = (item, value) => state(item) < value && previewed.has(item)
  async function mark(items, value, bulk = '') {
    const control = document.activeElement
    if (!await current(items) || !items.every(item => {
      if (bulk ? !chosen.has(item) : selected !== item) return false
      // Corrections can only step back. Never promote an unseen image
      // alongside earlier album picks being returned to Reviewed.
      return state(item) > value ? bulk !== 'advance' : bulk !== 'revisit' && canAdvance(item, value)
    })) return
    if (bulk) close()
    const fromKeyboard = detail.contains(control) && control === document.activeElement && control.matches(':focus-visible')
    rememberEdit(items, ['states', 'matches'], 'status change', bulk ? chosen : items)
    for (const item of items) {
      const place = book.places.get(item.source)
      place.states.set(item.reviewKey, value)
      if (value && item.match) place.matches.set(item.reviewKey, item.match)
      if (!value) place.matches.delete(item.reviewKey)
    }
    clearSelection()
    changed()
    chart()
    filter()
    notice.textContent = `${count(items.length, 'image')} · ${reviewStages[value]}. Originals are unchanged.`
    if (fromKeyboard) {
      const next = selected === items[0] && value === 1
        ? detail.querySelector('.pr-actions button:first-child:enabled') : tiles.get(selected)?.pick
      const target = next ?? detail
      target.focus()
    } else if (bulk) $('results').focus({ preventScroll: true })
  }
  function bulk(value) {
    const items = [...chosen].filter(item => canAdvance(item, value))
    const skipped = chosen.size - items.length
    const submit = button('Confirm selection', () => mark(items, value, 'advance'))
    submit.className = 'primary compact'
    editDialog(`Mark ${count(items.length, 'image')} ${reviewStages[value].toLowerCase()}?`,
      element('p', (value === 2 ? 'Add these images to your curated album picks. No files will be copied or deleted.' :
        'Record these images as inspected. They stay outside the curated album.') +
        (skipped ? ` ${number(skipped)} selected will stay unchanged because of their status or a missing preview.` : '')),
      submit, button('Cancel', close))
  }
  $('bulk').onclick = () => bulk(1)
  $('integrate').onclick = () => bulk(2)
  $('revisit').onclick = () => {
    const inspected = [...chosen].filter(state)
    const picks = inspected.filter(item => state(item) === 2)
    const choices = element('div')
    choices.className = 'pr-revisit'
    if (picks.length) choices.append(button(`Back to Reviewed · ${number(picks.length)}`, () => mark(picks, 1, 'revisit')))
    choices.append(button(`Reset to Needs review · ${number(inspected.length)}`, () => mark(inspected, 0, 'revisit')))
    editDialog('Reset review status?',
      element('p', `${number(chosen.size)} selected · ${number(picks.length)} integrated · ${number(inspected.length - picks.length)} reviewed · ${number(chosen.size - inspected.length)} need review.`),
      ...(picks.length ? [element('p', 'Both choices remove the selected Integrated images from album picks. Back to Reviewed changes only those picks.')] : []),
      element('small', 'Reset to Needs review returns every selected Reviewed or Integrated image to the queue. Tags, project choices, flags and originals stay in place.'),
      choices, button('Cancel', close))
  }
  $('tag').onclick = () => {
    const items = [...chosen], job = sheet.signal
    tags.edit(items, async updates => {
      if (job.aborted || !await current(items)) return
      if (job.aborted || !items.every(item => chosen.has(item))) {
        close()
        notice.textContent = 'The selection changed. Select the images again to tag them.'
        return
      }
      rememberEdit([...updates.keys()], ['tags'], 'tag change', items)
      for (const [item, next] of updates) {
        const map = book.places.get(item.source).tags
        if (next.length) map.set(item.reviewKey, next)
        else map.delete(item.reviewKey)
      }
      close()
      clearSelection()
      changed()
      tags.refresh(active)
      filter()
      $('results').focus({ preventScroll: true })
      notice.textContent = `Review tags updated for ${count(updates.size, 'image')}. Originals are unchanged.`
    })
  }

  async function applyDecisions(updates, message, { targets, links = false, proposals }) {
    const items = [...updates.keys()]
    if (!await current(items, true)) return false
    // A checksum can establish another possible use while a flag dialog
    // is open. Show that project before accepting the decision.
    if (!links && proposals !== countProposals(items)) {
      flagImages(targets, true)
      return false
    }
    rememberEdit(items, ['decisions'], links ? 'project change' : 'flag change', targets)
    for (const [item, next] of updates) {
      const map = book.places.get(item.source).decisions
      if (Object.keys(next).length) map.set(item.reviewKey, next)
      else map.delete(item.reviewKey)
    }
    const submitted = dialog.open
    if (submitted) close()
    clearSelection()
    if (links) rebuild()
    changed()
    chart()
    filter()
    if (submitted) $('results').focus({ preventScroll: true })
    notice.textContent = message
    return true
  }
  const countProposals = items => items.reduce((n, item) => n + evidence.get(item).suggestions.length, 0)
  function imageChoice(item, box, caption) {
    const label = element(box ? 'label' : 'div')
    label.className = 'pr-choice'
    const description = element('span', item.name)
    const source = active.get(item.source)
    const folder = item.path?.slice(0, -item.name.length).replace(/\/$/, '') || source.path
    const location = placeName(item.source)
    const date = item.time && when(item.time * 1000)
    description.append(element('small', [caption, location, folder && !location.endsWith(` · ${folder}`) && folder,
      source.folder && !folder && source.label, date].filter(Boolean).join(' · ')))
    if (box) label.append(box)
    const url = tiles.get(item)?.url
    if (url) {
      const thumb = element('img')
      thumb.alt = ''
      thumb.src = url
      label.append(thumb)
    }
    label.append(description)
    return label
  }
  // A Gather or NAS image can have project matches on the Mac even when
  // its own listing has no links. Make the scope clear before flagging it.
  function macCoverageNote() {
    if (!mac) return ''
    if (!macStamp) return 'Mac files aren’t included. Choose Read Mac index under Locations to compare project files.'
    const github = active.get('mac:GitHub')
    if (!github?.complete) return 'Mac project folders may be incomplete. Check the index under Locations.'
    const missing = github.missingProjectFolders?.length
    if (missing) return `Mac folders missing for ${count(missing, 'project')}. See Locations.`
    return ''
  }
  function flagImages(items, updated = false) {
    const job = sheet.signal
    // Capture the names actually shown. Changing a checkbox must not accept
    // a new checksum suggestion that arrived while the dialog was open.
    const rows = items.map(item => {
      const { links, suggestions, unavailable, posters } = evidence.get(item)
      const mac = item.source.startsWith('mac:')
      return { item, links: links.map(projectName), suggestions: suggestions.map(projectName), unavailable,
        posters: posters?.map(alias => projects.get(alias).name) ?? [],
        cover: mac && item.cover && projects.get(item.alias)?.name,
        missingLinks: mac && active.get(item.source).revision == null }
    })
    const summary = element('strong'), affected = element('div')
    summary.role = 'status'
    const files = element('details')
    files.className = 'pr-files'
    const list = element('div')
    list.className = 'pr-choices'
    const group = element('div')
    group.className = 'pr-actions'
    const matched = row => row.links.length || row.unavailable || row.suggestions.length
    const picked = row => state(row.item) === 2
    const kept = row => decision(row.item)?.flag === 'keep'
    const uncheck = test => {
      for (const row of rows) if (test(row)) row.box.checked = false
      update()
    }
    const matches = button('Uncheck project matches', () => uncheck(matched))
    const picks = button('Uncheck album picks', () => uncheck(picked))
    const keep = button('Uncheck kept images', () => uncheck(kept))
    const all = button('Check all images', () => {
      for (const row of rows) row.box.checked = true
      update()
    })
    if (rows.some(matched)) group.append(matches)
    if (rows.some(picked)) group.append(picks)
    if (rows.some(kept)) group.append(keep)
    group.append(all)
    files.append(element('summary', 'Check files and project use'), element('small', 'Uncheck images below to leave them out. Project matches include suggestions.'), group, list)
    if (items.length > 1) for (const row of rows) {
      const { item, links, suggestions, unavailable, cover, missingLinks } = row
      const box = row.box = element('input')
      box.type = 'checkbox'
      box.checked = true
      box.onchange = update
      const caption = [
        reviewStages[state(item)], reviewFlags[decision(item)?.flag],
        links.length ? `Linked: ${links.join(', ')}` : !unavailable && 'No recorded link',
        cover && `Project cover: ${cover}`,
        row.posters.length && `Catalog poster path: ${row.posters.join(', ')}`,
        unavailable && 'Saved project unavailable', missingLinks && 'File X-Ray links unavailable',
        suggestions.length && `Suggested: ${suggestions.join(', ')}`,
      ].filter(Boolean).join(' · ')
      list.append(imageChoice(item, box, caption))
    }
    const included = () => rows.filter(row => !row.box || row.box.checked)
    function update() {
      const selected = included()
      const linked = selected.filter(row => row.links.length || row.unavailable).length
      const proposed = selected.filter(row => row.suggestions.length).length
      const album = selected.filter(picked).length
      const keepCount = selected.filter(kept).length
      const unseen = selected.filter(({ item }) => !previewed.has(item)).length
      matches.disabled = !linked && !proposed
      picks.disabled = !album
      keep.disabled = !keepCount
      all.disabled = selected.length === rows.length
      $('heading').textContent = `Flag ${count(selected.length, 'image')}`
      summary.textContent = selected.length ? [
        linked ? `${number(linked)} with project links` : 'No recorded project links here',
        proposed && `${number(proposed)} with suggestions`, album && count(album, 'album pick'),
        keepCount && `${number(keepCount)} marked Keep`,
        unseen && `${number(unseen)} without a preview this visit`,
      ].filter(Boolean).join(' · ') : 'Check at least one image to apply a flag.'
      affected.replaceChildren()
      const coverage = macCoverageNote()
      if (coverage) affected.append(element('small', coverage))
      for (const [field, label] of [['links', 'Linked'], ['suggestions', 'Suggested'], ['posters', 'Catalog poster path']]) {
        const names = new Set(selected.flatMap(row => row[field]))
        if (names.size) affected.append(element('small', `${label}: ${[...names].join(', ')}`))
      }
      const covers = selected.map(row => row.cover).filter(Boolean)
      if (covers.length) affected.append(element('small', `Project cover${covers.length > 1 ? 's' : ''}: ${covers.join(', ')}`))
      if (macStamp && macRevision == null) affected.append(element('small', 'File X-Ray links unavailable.'))
      if (selected.some(row => row.unavailable)) affected.append(element('small', 'Some saved projects are unavailable. Check earlier project use.'))
      affected.hidden = !affected.childElementCount
      for (const action of actions) {
        action.disabled = !selected.some(({ item }) => (decision(item)?.flag ?? '') !== action.dataset.flag)
      }
    }
    function mark(value, label) {
      const control = button(label, () => {
        if (job.aborted) return
        const updates = new Map()
        let proposals = 0
        const targets = included()
        for (const { item, suggestions } of targets) {
          if ((decision(item)?.flag ?? '') === value) continue
          const next = { ...decision(item) }
          if (value) next.flag = value
          else delete next.flag
          updates.set(item, next)
          proposals += suggestions.length
        }
        applyDecisions(updates, `${count(updates.size, 'image')} · ${reviewFlags[value] ?? 'Flag cleared'}. Originals are unchanged.`,
          { targets: targets.map(row => row.item), proposals })
      })
      control.dataset.flag = value
      return control
    }
    const actions = [mark('keep', 'Keep'), mark('', 'Clear flag'), mark('archive', 'Flag for archive'), mark('delete', 'Flag for deletion')]
    const controls = element('div')
    controls.className = 'pr-flags'
    controls.append(...actions)
    const first = items[0]
    const review = element('div')
    review.className = 'pr-flag-review pr-scroll'
    review.append(affected, items.length > 1 ? files :
      imageChoice(first, null, [reviewStages[state(first)], reviewFlags[decision(first)?.flag]].filter(Boolean).join(' · ')))
    editDialog(`Flag ${count(items.length, 'image')}`,
      ...(updated ? [element('p', 'New project suggestions arrived. Check the updated list before choosing a flag.')] : []),
      summary, review,
      element('small', 'Flags replace earlier flags. Files and album picks stay in place. Check project use and backups.'),
      controls, button('Cancel', close))
    update()
  }
  $('mark').onclick = () => flagImages([...chosen])
  function changeLinks(links, action) {
    const updates = new Map()
    for (const [item, aliases] of links) {
      const prior = decision(item)
      if (action === 'projects' && [...aliases].every(alias => prior?.projects?.includes(alias))) continue
      updates.set(item, decideProjects(prior, aliases, action))
    }
    const verb = action === 'projects' ? 'confirmed' : action === 'dismissed' ? 'dismissed' : 'reset'
    return applyDecisions(updates, `Project links ${verb} for ${count(updates.size, 'image')}.`, { links: true, targets: [...links.keys()] })
  }
  $('link').onclick = () => picker.suggest([...chosen], sheet.signal, evidence, suggestionProject())
  $('choices').onclick = () => picker.revise(chosen, sheet.signal)
  $('suggestions').onclick = () => {
    const items = chosen.size ? suggested([...chosen]) : suggestions
    if (items.length && !timer) picker.suggest(items, sheet.signal, evidence, suggestionProject())
  }

  $('by-project').onclick = () => {
    const summary = element('strong'), list = element('div'), warning = element('small')
    summary.role = 'status'
    list.className = 'pr-project-list'
    function show(alias, candidates = false) {
      close()
      project.value = alias
      $('include').checked = projects.has(alias)
      scope = query.value = format.value = ''
      tagFilter = undefined
      flag.value = candidates ? ':candidates' : ''
      stage = -1
      resetPage()
      if (narrow.matches && !$('sidebar').hidden) $('lists').click()
      $('browse').click()
    }
    // Keep the same controls and focus as late checksums supply more matches.
    const entries = new Map()
    for (const [alias, project] of [...projects].sort((a, b) => byName.compare(a[1].name, b[1].name))) {
      const line = element('div'), counts = element('small')
      const open = button('', () => show(alias))
      open.append(element('strong', project.name), counts)
      const flags = button('', () => show(alias, true))
      flags.setAttribute('aria-label', `View archive and deletion candidates for ${project.name}`)
      line.append(open, flags)
      entries.set(alias, { line, counts, flags })
      list.append(line)
    }
    const pending = button('', () => show(':suggested'))
    const shared = button('', () => show(':shared'))
    const flagged = button('', () => show(':matched', true))
    const unmatched = button('', () => show(':unmatched'))
    const shortcuts = element('div')
    shortcuts.className = 'pr-project-shortcuts'
    shortcuts.append(pending, shared, flagged, unmatched)
    updateProjectList = () => {
      const usage = projectUsage(active, evidence, decision)
      summary.textContent = `${number(usage.matched)} of ${count(usage.total, 'image')} linked or suggested`
      list.hidden = !usage.rows.size
      for (const [alias, { line, counts, flags }] of entries) {
        const row = usage.rows.get(alias)
        line.hidden = !row
        if (!row) continue
        const missing = active.get('mac:GitHub')?.missingProjectFolders?.includes(alias)
        counts.textContent = `${number(row.links)} linked · ${number(row.suggestions)} suggested` + (missing ? ' · Missing Mac folder' : '')
        flags.hidden = !(row.archive || row.delete)
        flags.textContent = [row.archive && `${number(row.archive)} archive`, row.delete && `${number(row.delete)} for deletion`].filter(Boolean).join(' · ')
      }
      pending.hidden = !usage.suggested
      pending.textContent = `With suggestions · ${number(usage.suggested)}`
      shared.hidden = !usage.shared
      shared.textContent = `Multiple project links · ${number(usage.shared)}`
      flagged.hidden = !usage.flagged
      flagged.textContent = `Project matches flagged for archive or deletion · ${number(usage.flagged)}`
      unmatched.hidden = usage.matched === usage.total
      unmatched.textContent = `No link or suggestion · ${number(usage.total - usage.matched)}`
      warning.textContent = [
        macCoverageNote(),
        usage.unavailable && `Saved project unavailable for ${count(usage.unavailable, 'image')}.`,
        usage.missingLinks && 'File X-Ray links unavailable.',
        projectScope,
      ].filter(Boolean).join(' ')
    }
    updateProjectList()
    const matches = element('div')
    matches.className = 'pr-scroll'
    matches.append(shortcuts, list)
    editDialog('Images by project', summary,
      element('small', 'Each image counts once per project. Opening a list shows all stages and clears filters and selection.'),
      matches, warning, button('Cancel', close))
  }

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
      const { blob, meta, inspection, match } = await readImage(item, false, { request, nas }, job)
      job.throwIfAborted()
      if (!blob) throw new Error()
      const img = element('img')
      img.alt = ''
      img.src = mediaURL(blob, job)
      await img.decode()
      job.throwIfAborted()
      Object.assign(entry, { url: img.src, blob, inspection })
      previewed.add(item)
      if (match) {
        item.match = match
        if (evidence.matched(item)) {
          newSuggestions = true
          const usage = body.querySelector('.pr-viewer-use')
          if (usage) usage.textContent = projectSummary(selected, true)
        }
      }
      if (state(item) && item.match) {
        const known = book.places.get(item.source).matches
        if (known.get(item.reviewKey) !== item.match) {
          known.set(item.reviewKey, item.match)
          changed()
        }
      }
      if (meta) item.meta = meta
      image.replaceChildren(img)
    } catch (error) {
      if (job.aborted) return
      if (lost.has(error?.code)) return forgetNas()
      previewed.delete(item)
      entry.failed = true
      image.textContent = 'Preview unavailable'
    }
    entry.loading = false
    entry.onThumbnail?.()
    delete entry.onThumbnail
    if (![...tiles.values()].some(tile => tile.loading)) {
      if (newSuggestions) updateProjectList?.()
      if (!rendering && ([...tiles.keys()].some(hiddenCopy) || newSuggestions && (project.value || query.value)) && refreshMatches()) return
      if (newSuggestions) suggestions = suggested(results)
      paintLabels()
      if (selected !== item && !detail.contains(document.activeElement)) inspect()
    }
    if (selected === item) inspect()
    batch()
  }
  function projectDetails(item) {
    const panel = element('section')
    panel.className = 'pr-projects'
    const { links, suggestions, dismissed, unavailable } = evidence.get(item)
    const saved = decision(item)?.projects ?? []
    const heading = element('div')
    heading.className = 'pr-line'
    heading.append(element('strong', 'Project use'), button('Add project', () => picker.manual([item], sheet.signal)))
    panel.append(heading)
    function action(title, alias, key) {
      const control = button(title, async () => {
        if (!await changeLinks(new Map([[item, [alias]]]), key)) return
        if (selected === item) detail.querySelector('.pr-projects button').focus({ preventScroll: true })
        else $('results').focus()
      })
      control.setAttribute('aria-label', `${title} ${projects.get(alias).name}`)
      return control
    }
    for (const { alias, reason } of links) {
      const line = element('div')
      const name = element(offline ? 'strong' : 'a', projects.get(alias).name)
      if (!offline) name.href = `#project=${alias}`
      line.append(name, element('small', reason))
      if (saved.includes(alias)) line.append(action('Remove confirmation', alias, 'reset'))
      panel.append(line)
    }
    if (unavailable) panel.append(element('small', `${count(unavailable, 'saved project')} unavailable. Check earlier project use.`))
    else if (!links.length) panel.append(element('small', 'No recorded link here. Project use may be missing.'))
    if (item.source.startsWith('mac:') && active.get(item.source).revision == null) {
      panel.append(element('small', 'File X-Ray links unavailable.'))
    }
    for (const { alias, reason } of suggestions) {
      const line = element('div')
      line.className = 'pr-proposal'
      line.append(element('strong', `Suggested · ${projects.get(alias).name}`), element('small', reason),
        action('Confirm', alias, 'projects'), action('Dismiss', alias, 'dismissed'))
      panel.append(line)
    }
    if (dismissed.length) {
      const list = element('details')
      list.append(element('summary', `Dismissed · ${dismissed.length}`))
      for (const alias of dismissed) {
        const row = element('div', projects.get(alias).name)
        row.append(action('Restore suggestion', alias, 'reset'))
        list.append(row)
      }
      panel.append(list)
    }
    const selection = active.get(item.source).selectionId
    if (locate && (item.source.startsWith('mac:') || selection)) {
      panel.append(button('Find in Locations and copies', () => locate(item, selection)))
    }
    return panel
  }
  function inspect() {
    detail.replaceChildren()
    const entry = tiles.get(selected)
    if (!entry) {
      detail.append(element('h2', 'How to review'), element('p', 'Select a thumbnail to see the file, its location and available capture details.'),
        element('p', 'Mark a record Reviewed after inspecting it. Choose Integrated to pick it for your curated album once its preview works.'),
        element('small', 'Review decisions do not verify a NAS copy or backup.'))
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
    if (status === 0) {
      const reviewed = button('Mark reviewed', () => mark([item], 1))
      reviewed.disabled = !url
      actions.append(reviewed)
    }
    if (status < 2) {
      const done = button('Mark integrated', () => mark([item], 2))
      done.disabled = !url
      actions.append(done)
    }
    if (status === 2) actions.append(button('Back to reviewed', () => mark([item], 1)))
    if (status) actions.append(button('Reset', () => mark([item], 0)))
    if (canPrepare(entry)) actions.append(button('Prepare for Aura', () => enlarge(entry, { forAura: true })))
    detail.append(actions, element('small', status < 2 && !url ? 'A working preview is required to review or integrate this photo.' :
      'Only Integrated photos are included in your curated album picks.'))
    const flagLine = element('div')
    flagLine.className = 'pr-line pr-decision'
    const value = decision(item)?.flag
    const marker = element('strong', reviewFlags[value] || 'Unflagged')
    marker.dataset.flag = value || ''
    flagLine.append(marker, button(value ? 'Change flag' : 'Flag image', () => flagImages([item])))
    detail.append(flagLine)
    if (projects.size) detail.append(projectDetails(item))
    const list = element('dl')
    const add = (term, value) => {
      if (value) list.append(element('dt', term), element('dd', value))
    }
    const meta = item.meta || {}
    add('Location', placeName(item.source))
    if (source.folder) add('Saved as', source.label)
    add('Path', item.path || source.path)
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
    add('Review tags', tagsFor(item).join(', '))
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
  function canPrepare({ item, url }) {
    return prepareAura && !offline && url && previewed.has(item) && (!item.local || item.attached)
      && state(item) === 2 && !decision(item)?.flag
  }
  async function enlarge(entry, { forAura = false, sequence } = {}) {
    if (timer) return
    const { item } = entry
    zoom = new AbortController()
    const job = zoom.signal
    if (forAura) {
      document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, { signal: job })
    }
    const img = element('img')
    img.alt = item.name
    const note = element('small', 'Opening larger preview…')
    let preview
    dialog.classList.add('pr-zoom')
    if (forAura) modal('Prepare for Aura', img, note)
    else {
      dialog.classList.add('pr-viewing')
      preview = viewer(item, sequence ?? results, !!sequence, job, next => {
        // Keep the order stable until the viewer closes. Crossing a page
        // uses the same thumbnail queue and reader limits as the grid.
        zoom.abort()
        selected = next
        page = Math.floor(results.indexOf(next) / pageSize)
        detail.scrollTop = 0
        renderPage()
        enlarge(tiles.get(next), { sequence })
      })
      const details = element('small', [placeName(item.source), item.path || active.get(item.source).path,
        item.format, reviewStages[state(item)], reviewFlags[decision(item)?.flag], ...tagsFor(item)].filter(Boolean).join(' · '))
      const usage = element('small', projectSummary(item, true))
      usage.className = 'pr-viewer-use'
      modal(item.name, preview.tools, preview.media, usage, details, note)
      preview.focus()
      if (!entry.url) {
        note.textContent = ''
        // A File Station listing needs a separate, explicit preview request.
        // Only wait for thumbnails already requested by the contact sheet.
        if (entry.loading) await new Promise(resolve => {
          entry.onThumbnail = resolve
          job.addEventListener('abort', resolve, { once: true })
        })
        if (job.aborted) return
        if (!entry.url) {
          preview.waiting.textContent = item.issue || (item.nas && !item.space && !entry.failed ?
            'Close this view and choose Create preview to read this NAS image.' : 'Preview unavailable')
          return
        }
        note.textContent = 'Opening larger preview…'
      }
      preview.show(img)
    }
    img.src = entry.url
    try {
      const eligible = async () => !job.aborted && !document.hidden && dialog.open
        && await current([item], false, job) && !job.aborted && tiles.get(item) === entry && canPrepare(entry)
      if (forAura) {
        if (!await eligible()) {
          if (!job.aborted) close()
          return
        }
      } else if (entry.inspection && !await checkAccess(job, true, false)) return
      const result = entry.inspection ? { blob: entry.inspection } : await readImage(item, true, { request, nas }, job)
      if (!result.blob) throw new Error()
      if (forAura) {
        note.textContent = 'Preparing a JPEG from the larger preview…'
        const nodes = await prepareAura({ element, button, blob: result.blob, signal: job, current: eligible })
        if (!job.aborted && tiles.get(item) === entry && canPrepare(entry)) body.replaceChildren(...nodes)
        else if (!job.aborted) close()
        return
      }
      const large = element('img')
      large.src = await imageURL(result.blob, job)
      large.alt = item.name
      await large.decode()
      job.throwIfAborted()
      preview.show(large, true)
      note.textContent = `${item.display} · ${large.naturalWidth} × ${large.naturalHeight} displayed`
      if (result.meta) {
        item.meta = result.meta
        inspect()
      }
    } catch (error) {
      if (job.aborted) return
      if (lost.has(error?.code)) return forgetNas()
      preview?.show(img, true)
      note.textContent = forAura ? 'No JPEG prepared. Reopen the source and check the larger preview.' :
        'Thumbnail only · Larger preview unavailable'
    }
  }

  // A one-time jump must resolve against the same Mac snapshot or the
  // exact selection in this tab, after any NAS connection check.
  function requestedImage(sources, { id, source, checked }) {
    for (const place of sources) {
      if (place.key.startsWith('mac:')) {
        if (source !== 'mac' || place.checked !== checked) continue
      } else if ((place.selectionId ?? place.key) !== source) continue
      const item = place.items.find(item => item.id === id)
      if (item) return item
    }
  }
  // Admission from each reader is atomic. An unavailable source keeps its
  // progress and loses all live rows and image URLs.
  function attach(sources, choose = false, replaceMac = false, resume) {
    const requested = resume?.target && requestedImage(sources, resume.target)
    if (resume?.target && !requested) {
      resetPage()
      return false
    }
    if (observeImages(book, sources)) changed(false)
    forgetEdit()
    if (dialog.open) close()
    if (replaceMac) for (const key of active.keys()) if (key.startsWith('mac:')) active.delete(key)
    for (const source of sources) {
      for (const item of source.items) item.source = source.key
      active.set(source.key, source)
    }
    rebuild()
    if (choose && sources.length) scope = book.places.has(sources[0].key) ? sources[0].key : ''
    filters()
    // Adding the Mac index can explain a selected Gather or NAS photo.
    // Keep that exact row in view, even when sorting mixes the locations.
    if (replaceMac && !resume && selected && !selected.source.startsWith('mac:')) {
      clearSelection()
      chart()
      filter(selected)
      return
    }
    if (resume) {
      const anchor = requested || active.get(resume.source)?.items.find(item => item.reviewKey === resume.key)
      if (requested) stage = -1
      else if (anchor) {
        scope = resume.scope
        stage = resume.stage
        project.value = resume.project
        tagFilter = resume.tag
        format.value = resume.format
        flag.value = resume.flag
        $('include').checked = resume.include
        $('hide').checked = resume.hide
        $('sort').value = resume.sort
      }
      if (anchor) {
        clearSelection()
        chart()
        filter(anchor)
        if (selected === anchor) {
          tiles.get(anchor).pick.focus({ preventScroll: true })
          tiles.get(anchor).pick.scrollIntoView({ block: 'center' })
          return
        }
        // A source of suggestions may be gone. Never land on a different
        // file as if it had been the one the user was reviewing.
        clear(0)
        return
      }
    }
    resetPage()
  }
  function retire(matches) {
    forgetEdit()
    close()
    clearSheet()
    for (const key of active.keys()) if (matches(key)) active.delete(key)
    rebuild()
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
    progressButtons()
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
    progressButtons()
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
  async function index(job, progress, resume, local = []) {
    pendingMac = {}
    const result = await macImages(request, job, progress)
    job.throwIfAborted()
    if (!result || pendingMac.stamp === 0 || pendingMac.stamp > result.checked ||
        pendingMac.revision !== undefined && pendingMac.revision !== result.revision) {
      macStamp = 0
      macRevision = null
      retire(key => key.startsWith('mac:'))
      $('index-info').textContent = 'No current index. Open Files, then return here.'
      if (!active.size && $('sidebar').hidden) $('lists').click()
      return
    }
    const { checked, roots, sources } = result
    const available = sources.filter((s, i) => roots[i].available)
    if (attach([...local, ...available], false, true, resume) === false) {
      $('index-info').textContent = 'Choose Read Mac index to browse the current listing.'
      if ($('sidebar').hidden) $('lists').click()
      return 'The Mac listing changed. No replacement was selected. Reopen the file in Files.'
    }
    macStamp = checked
    macRevision = result.revision
    const gaps = roots.filter(root => !root.available || root.errors).map(root => root.name)
    const missing = active.get('mac:GitHub')?.missingProjectFolders?.map(alias => projects.get(alias)?.name).filter(Boolean)
    $('index-info').textContent = `Index · ${when(checked)}. ${gaps.length ? `Partial or unavailable: ${gaps.join(', ')}.` : 'Eligible folders only.'}` +
      (missing?.length ? ` Missing project folders: ${missing.join(', ')}.` : '') +
      (macRevision == null ? ' File X-Ray links unavailable.' : '')
  }
  $('index').onclick = () => run('Reading Mac index…', index)
  function inventoryChecked(stamp, links) {
    // Session checks can return out of order. An older response cannot
    // revive a snapshot that expired or was replaced during pagination.
    if (pendingMac && pendingMac.stamp !== 0) pendingMac.stamp = stamp && Math.max(stamp, pendingMac.stamp ?? 0)
    const revision = links === 'unavailable' ? null : Number(links)
    if (pendingMac && links !== null && (revision === null || revision > (pendingMac.revision ?? -1))) pendingMac.revision = revision
    const changed = links !== null && macRevision !== undefined && revision !== macRevision &&
      (revision == null || macRevision == null || revision > macRevision)
    if (panel.hidden || !macStamp || stamp === macStamp && !changed || stamp && stamp < macStamp) return
    macStamp = 0
    macRevision = null
    retire(key => key.startsWith('mac:'))
    $('index-info').textContent = changed ? 'Project links changed. Read the Mac index again.' : 'Index expired or replaced. Read the Mac index again.'
    if ($('sidebar').hidden) notice.textContent = $('index-info').textContent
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
  async function enter(job, selection, resume) {
    if (!offline && revision === null && !dirty) await loadSaved(job)
    job.throwIfAborted()
    const local = await gatherImages(selection.local, offline)
    job.throwIfAborted()
    const target = resume?.target
    const unavailable = 'The selection changed. No replacement was selected. Reopen the file in Gather.'
    if (target && resume.mac) return run('Reading Mac index…', (job, progress) => index(job, progress, resume, local))
    const readMac = !target && mac && !selection.nas.length && (project.value || !selection.local.length || resume?.mac)
    // Stage a direct jump with its entire selection. Showing another photo
    // while the selected reader is being checked could misdirect an edit.
    const stageTogether = target && selection.nas.length
    if (!stageTogether && attach(local, false, false, !readMac && resume) === false) {
      notice.textContent = unavailable
      return
    }
    if (!offline && selection.local.some(s => s.kind === 'example')) {
      notice.textContent = 'Gather examples are excluded from your progress.'
    } else if (!local.length && selection.local.length) {
      notice.textContent = 'The Gather selection has no still images. Videos and companion files stay in Gather.'
    }
    if (selection.nas.length) {
      await run('Checking NAS selection…', async job => {
        const client = await reader(job, selection.nas[0].key)
        const incoming = new Map()
        for (const group of selection.nas) {
          if (client.key !== group.key) throw Object.assign(new Error(), { code: 'changed' })
          const previous = incoming.get(group.reviewKey)
          incoming.set(group.reviewKey, { ...group, rows: [...(previous?.rows ?? []), ...group.rows],
            complete: !!group.space && !group.gap && !group.more && group.rows.length === group.total })
        }
        const remote = [...incoming.values()].map(nasImages)
        if (!stageTogether) attach(remote)
        else if (attach([...local, ...remote], false, false, resume) === false) return unavailable
      })
      // A disconnected NAS must not prevent opening the exact local item
      // someone chose. A failed NAS jump cannot fall back to a local copy.
      if (stageTogether && !job.aborted && !active.size && requestedImage(local, target)) {
        attach(local, false, false, resume)
      }
      return
    }
    if (readMac) return run('Reading Mac index…', (job, progress) => index(job, progress, resume))
  }
  function leave() {
    if (!signal.aborted && pendingSave) save(false)
    // Resume only a listed occurrence. Never remember a reader, a NAS
    // selection, search text, an open dialog or a pending batch.
    position = !signal.aborted && selected && !selected.nas ? {
      source: selected.source, key: selected.reviewKey, scope, stage, mac: !!macStamp,
      sort: $('sort').value, format: format.value, project: project.value, flag: flag.value, tag: tagFilter,
      hide: $('hide').checked, include: $('include').checked,
    } : null
    view?.abort()
    loadingSaved = false
    opening = null
    stopListing()
    clearTimeout(timer)
    timer = null
    close()
    forgetEdit()
    clearSheet()
    clearSelection()
    active.clear()
    rebuild()
    clearReaders()
    selected = macStamp = macRevision = null
    results = suggestions = []
    for (const name of ['places', 'planned', 'history', 'format', 'results', 'index-info', 'notice', 'stages', 'total', 'coverage', 'meter', 'percent', 'album-count']) {
      $(name).replaceChildren()
    }
    $('album-view').disabled = $('album-export').disabled = true
    $('name').value = query.value = project.value = flag.value = scope = ''
    tagFilter = undefined
    $('by-tag').textContent = 'Review tags'
    $('by-tag').hidden = true
    $('by-project').hidden = true
    $('batch').hidden = $('suggestions').hidden = true
    page = 0
    stage = 0
    $('hide').checked = true
    $('include').checked = false
    $('sort').value = 'source'
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pendingSave) save(false)
  }, { signal })
  signal.addEventListener('abort', () => {
    clearTimeout(autosave)
    leave()
    book = reviewBook()
    panel.replaceChildren()
  }, { once: true })
  return {
    inventoryChecked,
    openAlbum() {
      if (!prepareAura || !panel.hidden || signal.aborted) return
      stage = 2
      flag.value = 'none'
      location.hash = '#photos=review'
    },
    watchingMac: () => !!(macStamp || pendingMac),
    resume() {
      if (!panel.hidden) return $('browse').click()
      returning = true
      location.hash = '#photos=review'
    },
    forgetPosition() { position = null },
    forImage({ id, source = 'mac', checked }) {
      if (!panel.hidden || signal.aborted || !id || !source || source === 'mac' && (!mac || !checked)) return
      openingImage = { target: { id, source, checked }, mac: source === 'mac' }
      location.hash = '#photos=review'
    },
    forProject(alias) {
      if (!projects.has(alias)) return
      openingProject = alias
      location.hash = '#photos=review'
    },
    connection: () => nas?.key,
    disconnected(key) {
      if (nas?.key === key) forgetNas()
    },
    show(visible, configured, selection, fromProject = false) {
      if (panel.hidden === !visible) return
      panel.hidden = !visible
      if (!visible) return leave()
      view = new AbortController()
      const resume = openingImage || (!openingProject && (fromProject || returning) && !selection.nas.length && position)
      openingImage = null
      position = null
      returning = false
      if (openingProject) {
        stage = -1
        project.value = openingProject
        $('include').checked = true
        openingProject = null
      }
      $('mac').hidden = !mac
      $('nas').hidden = !synology || !configured
      $('lists').setAttribute('aria-expanded', String(!selection.local.length && !selection.nas.length && !mac))
      $('refine').setAttribute('aria-expanded', String(!!project.value))
      sidebar()
      $('locations').hidden = offline
      $('index-info').textContent = 'Use the existing index. No new scan.'
      const job = view.signal
      enter(job, selection, resume).catch(() => {
        if (!job.aborted) notice.textContent = 'Couldn’t read this selection. Reopen Gather and check your inventory.'
      })
    },
  }
}
