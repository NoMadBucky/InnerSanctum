const $ = selector => document.querySelector(selector)
const open = item => !['Completed', 'Failed'].includes(item.status)
const source = item => item.id.split(':')[0]
const label = { mine: 'Assigned to me', none: 'Unassigned', others: 'Assigned to others' }

function deadline(item, element) {
  if (!item.due) return element('small', 'No deadline')
  const timed = item.due.includes('T')
  const date = new Date(timed ? item.order : `${item.due}T12:00:00`)
  const stamp = element('time', date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', ...(timed && { hour: 'numeric', minute: '2-digit' }),
  }))
  stamp.dateTime = item.due
  if (open(item) && Date.now() > item.order) {
    stamp.className = 'overdue'
    stamp.prepend('Overdue · ')
  }
  return stamp
}

export function bindTasks({ data, projects, request, element, icon, verifyTab, signal }) {
  const panel = $('#tasks')
  const homePanel = $('#home-tasks')
  const refresh = $('#refresh-tasks')
  const add = $('#add-task')
  const warning = $('#task-warning')
  const notice = $('#task-notice')
  const highlights = $('#priority-list')
  const drop = $('#priority-panel')
  const project = $('#task-project')
  const status = $('#task-status')
  const assignment = $('#task-assignment')
  const search = $('#task-search')
  const list = $('#task-list')
  const dialog = $('#task-editor')
  const form = $('#task-form')
  const destination = $('#task-destination')
  const title = $('#task-title')
  const day = $('#task-date')
  const time = $('#task-time')
  const text = $('#task-text')
  const mine = $('#task-mine input')
  const save = $('#save-task')
  const toggle = $('#change-task-status')
  const remove = $('#delete-task')
  const error = $('#task-error')
  let snapshot, loading, editing, dragging, original
  let onHome = false, saving = false, stale = false
  let plans
  const projectName = alias => projects.get(alias)?.name ?? (alias || 'No project')
  const store = key => key === 'work' ? `${projectName(snapshot.workProject)} Work` : 'Personal'
  const controls = () => [save, toggle, remove]
  $('#open-tasks').hidden = false
  project.add(new Option('All projects', ''))
  project.add(new Option('No project', 'none'))
  for (const [alias, item] of projects) project.add(new Option(item.name, alias))

  async function send(action, fields = {}) {
    const response = await request('/tasks', { action, token: snapshot?.token, ...fields })
    if (!response.ok) {
      const failure = new Error()
      failure.status = response.status
      throw failure
    }
    const result = await response.json()
    signal.throwIfAborted()
    return result
  }

  function button(name, shape, click) {
    const node = element('button')
    node.title = name
    node.setAttribute('aria-label', name)
    node.append(icon(shape))
    node.onclick = click
    return node
  }

  function summary(item) {
    const body = element('span')
    const details = [projectName(item.project)]
    if (source(item) === 'work') details.push(label[item.assignment])
    if (item.status !== 'Pending') details.push(item.status)
    body.append(element('strong', item.title), element('small', details.join(' · ')))
    const next = open(item) && plans?.step(item.id)?.next
    if (next) body.append(element('small', `Next: ${next}`))
    return body
  }

  function row(item, position, ordered) {
    const priority = ordered !== undefined
    const li = element('li')
    li.dataset.key = item.id
    const select = element('button')
    select.className = 'task-entry'
    select.append(summary(item), deadline(item, element))
    select.onclick = () => edit(item)
    const starred = snapshot.order?.ids.includes(item.id)
    const star = button(`${starred ? 'Remove highlight from' : 'Highlight'} ${item.title}`, 'star',
      () => place(item.id, null, starred))
    star.className = 'task-star'
    star.setAttribute('aria-pressed', String(!!starred))
    star.disabled = !snapshot.order
    li.append(star, select)
    if (priority) {
      const up = button(`Move up: ${item.title}`, 'right', () => place(item.id, ordered[position - 1].id))
      const down = button(`Move down: ${item.title}`, 'right', () => place(item.id, ordered[position + 2]?.id))
      up.disabled = position === 0
      down.disabled = position === ordered.length - 1
      const arrows = element('div')
      arrows.append(up, down)
      li.append(arrows)
    }
    li.draggable = !!snapshot.order
    li.ondragstart = event => {
      if (saving || stale) return event.preventDefault()
      dragging = item.id
      // Only an in-page drag is accepted. No task data on the system clipboard.
      event.dataTransfer.setData('application/x-inner-task', 'move')
      event.dataTransfer.effectAllowed = 'move'
      li.classList.add('moving')
      drop.classList.add('waiting')
    }
    li.ondragend = clearDrag
    return li
  }

  function clearDrag() {
    dragging = undefined
    drop.classList.remove('waiting', 'over')
    for (const node of panel.querySelectorAll('.moving, .insert')) node.classList.remove('moving', 'insert')
  }
  function target(y) {
    return [...highlights.children].find(node => {
      const rect = node.getBoundingClientRect()
      return node.dataset.key !== dragging && y < rect.top + rect.height / 2
    })
  }
  drop.ondragover = event => {
    if (!dragging) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    drop.classList.add('over')
    highlights.querySelector('.insert')?.classList.remove('insert')
    target(event.clientY)?.classList.add('insert')
  }
  drop.ondragleave = event => {
    if (!drop.contains(event.relatedTarget)) {
      drop.classList.remove('over')
      highlights.querySelector('.insert')?.classList.remove('insert')
    }
  }
  drop.ondrop = event => {
    event.preventDefault()
    if (!dragging) return
    const id = dragging
    const before = target(event.clientY)?.dataset.key
    clearDrag()
    place(id, before)
  }

  function filter() {
    if (!snapshot) return
    const target = project.value === snapshot.workProject ? 'work' : 'personal'
    add.hidden = project.value ? !snapshot.writable.includes(target) : !snapshot.writable.length
    const query = search.value.trim().toLowerCase()
    const matches = snapshot.items.filter(item =>
      (!project.value || (item.project || 'none') === project.value)
      && (status.value === 'all' || (status.value === 'open' ? open(item) : item.status === status.value))
      && (!assignment.value || item.assignment === assignment.value)
      && `${item.title} ${projectName(item.project)}`.toLowerCase().includes(query))
    list.replaceChildren(...matches.map(item => row(item)))
    $('#task-count').textContent = `${matches.length} of ${snapshot.items.length}`
    if (!matches.length) list.append(element('li', 'No tasks match these filters.'))
  }

  function draw() {
    const items = new Map(snapshot.items.map(item => [item.id, item]))
    const ordered = (snapshot.order?.ids ?? []).map(id => items.get(id)).filter(Boolean)
    highlights.replaceChildren(...ordered.map((item, index) => row(item, index, ordered)))
    homePanel.querySelector('ol').replaceChildren(...ordered.map(item => {
      const li = element('li')
      const link = element('a')
      link.href = '#tasks'
      link.append(summary(item), deadline(item, element))
      li.append(link)
      return li
    }))
    homePanel.hidden = !onHome || !ordered.length
    $('#open-tasks span').textContent = snapshot.unavailable.length ? '' : snapshot.items.filter(open).length
    $('#task-board').hidden = snapshot.unavailable.length === 2
    const issues = snapshot.unavailable.map(key => `${store(key)} tasks are unavailable.`)
    if (!snapshot.order) issues.push('The highlight order is unavailable.')
    warning.textContent = issues.join(' ')
    filter()
  }

  async function load(message = '') {
    if (loading || !data.verified) return
    loading = true
    refresh.disabled = add.disabled = true
    notice.textContent = 'Reading tasks…'
    try {
      snapshot = await send('list')
      stale = false
      clearDrag()
      draw()
      notice.textContent = message
    } catch {
      if (signal.aborted) return
      stale = true
      notice.textContent = ''
      warning.textContent = 'Couldn’t refresh tasks. Check the Mac and refresh before making changes.'
    } finally {
      loading = false
      refresh.disabled = false
      add.disabled = stale
      plans?.draw()
    }
  }
  function ready() {
    return snapshot && !saving && !loading && !stale
  }
  function savingState(busy) {
    saving = busy
    refresh.disabled = busy
    add.disabled = busy || stale
    for (const node of controls()) node.disabled = busy || stale
    dialog.querySelector('.dialog-top button').disabled = busy
  }
  async function place(id, before, unpin = false) {
    if (!ready() || !snapshot.order) return
    savingState(true)
    try {
      const result = await send(unpin ? 'remove' : 'highlight', { id, before, version: snapshot.order.revision })
      snapshot.order = result.order
      const active = document.activeElement
      const focusList = highlights.contains(active) ? highlights : list
      const focus = active.closest('li')?.dataset.key
      draw()
      if (focus) (focusList.querySelector(`[data-key="${focus}"] .task-star`)
        ?? list.querySelector(`[data-key="${focus}"] .task-star`))?.focus({ preventScroll: true })
      notice.textContent = unpin ? 'Highlight removed.' : 'Highlight order saved.'
      plans?.draw()
    } catch (failure) {
      if (signal.aborted) return
      stale = true
      warning.textContent = failure.status === 409
        ? 'Highlights changed in another tab. Refresh to see the current order.'
        : 'Couldn’t confirm this change. Refresh before rearranging highlights.'
    } finally {
      savingState(false)
    }
  }
  for (const select of [project, status, assignment]) select.onchange = filter
  search.oninput = filter
  refresh.onclick = () => load()

  function identify(item) {
    return { id: item.id, revision: item.revision, source: source(item) }
  }
  const targetSource = () => destination.value === snapshot.workProject ? 'work' : 'personal'
  function explain() {
    const work = targetSource() === 'work'
    $('#task-mine').hidden = !!editing || !work
    const readOnly = editing?.archived || !snapshot.writable.includes(targetSource())
    $('#task-store').textContent = `${store(targetSource())} OKF${work ? ' · Shared with the firm' : ' · Private'}${readOnly ? ' · Read only' : ''}`
    const offset = editing?.due.match(/([+-]\d\d:\d\d)$/)?.[1]
    $('#task-zone').textContent = offset ? `Time at the original UTC${offset} offset.` : 'Times use the Mac’s local time.'
    time.disabled = !day.value || readOnly
    if (!day.value) time.value = ''
    title.readOnly = text.readOnly = day.disabled = readOnly
    destination.disabled = readOnly || (!!editing && work)
    save.hidden = readOnly
    toggle.hidden = remove.hidden = readOnly || !editing
  }
  function values() {
    return { title: title.value.trim(), project: destination.value, text: text.value,
      due: day.value + (day.value && time.value ? `T${time.value}` : ''), mine: mine.checked }
  }
  function changed() {
    const dirty = JSON.stringify(values()) !== original
    save.disabled = !dirty || stale || saving
    toggle.disabled = remove.disabled = dirty || stale || saving
    toggle.title = remove.title = dirty ? 'Save or discard your edits first.' : ''
  }
  async function edit(item, draft, fromPlan = false) {
    if (!ready()) return
    const start = location.hash
    let details
    if (item) {
      savingState(true)
      notice.textContent = 'Opening task…'
      try {
        details = await send('detail', identify(item))
        if (fromPlan ? location.hash !== start : panel.hidden) return
      } catch {
        if (!signal.aborted) {
          const target = fromPlan ? $('#planner-status') : warning
          target.textContent = 'Couldn’t open that revision. Refresh the task list.'
        }
        return
      } finally {
        savingState(false)
        notice.textContent = ''
      }
    }
    editing = item
    const step = $('#task-step')
    step.hidden = !item || !open(item) || item.archived || !plans?.available()
    step.onclick = () => plans.editStep(item)
    form.reset()
    error.textContent = ''
    const readOnly = item && (item.archived || !snapshot.writable.includes(source(item)))
    $('#task-heading').textContent = !item ? 'Add task' : readOnly ? 'Task details' : 'Edit task'
    const allowed = key => item ? source(item) === key : snapshot.writable.includes(key)
    destination.replaceChildren()
    if (allowed('personal')) destination.add(new Option('No project', ''))
    for (const [alias, record] of projects) {
      if (allowed(alias === snapshot.workProject ? 'work' : 'personal')) destination.add(new Option(record.name, alias))
    }
    const alias = item?.project ?? draft?.project ?? project.value
    if ([...destination.options].some(option => option.value === alias)) destination.value = alias
    else if (item) destination.add(new Option(projectName(alias), alias, true, true))
    title.value = item?.title ?? ''
    day.value = item?.due.slice(0, 10) ?? ''
    time.value = item?.due.slice(11, 19) ?? ''
    text.value = details?.text ?? ''
    mine.checked = true
    $('#task-description').textContent = details?.description ?? ''
    save.textContent = item ? 'Save changes' : 'Create task'
    toggle.textContent = item && !open(item) ? 'Reopen' : 'Complete'
    explain()
    original = JSON.stringify(values())
    if (draft) {
      title.value = draft.title.slice(0, 500)
      text.value = draft.url || ''
    }
    changed()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  add.onclick = () => edit()
  day.oninput = destination.onchange = () => { explain(); changed() }
  form.oninput = changed
  dialog.querySelector('.dialog-top button').onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    form.reset()
    form.querySelector('textarea').value = ''
    dialog.querySelector('#task-description').textContent = ''
    editing = original = undefined
  }
  async function commit(action) {
    if (!ready()) return
    const payload = editing ? identify(editing) : { source: targetSource() }
    const target = store(payload.source)
    if (action === 'edit' || action === 'create') {
      if (!title.value.trim()) { error.textContent = 'Enter a task title.'; return }
      Object.assign(payload, values())
      if (new TextEncoder().encode(payload.text).length > 40000) {
        error.textContent = 'These notes are too long to save here.'
        return
      }
    }
    if (action === 'delete') {
      if (!confirm(`Delete “${editing.title}” from ${target} OKF? This removes the original task.`)) return
      payload.confirm = editing.id
    } else if (payload.source === 'work' && !confirm(`Save “${title.value.trim()}” to ${target} OKF? This change is shared with the firm.`)) return
    savingState(true)
    form.inert = true
    error.textContent = 'Saving…'
    try {
      await send(action, payload)
      dialog.close()
      if (action === 'create') {
        search.value = assignment.value = ''
        status.value = 'open'
        if (project.value && project.value !== (payload.project || 'none')) project.value = ''
      }
      await load(action === 'delete' ? `Task deleted from ${target} OKF.` : `Saved to ${target} OKF.`)
      if (!signal.aborted && !$('#planner').hidden) $('#planner-status').textContent = stale ? warning.textContent : notice.textContent
    } catch (failure) {
      if (signal.aborted) return
      stale = true
      error.textContent = ({
        409: 'The task or your session changed. Close and refresh to review the latest version.',
        422: 'This task is referenced elsewhere. Close and refresh before making another change.',
      })[failure.status] ?? 'Couldn’t confirm the save. Copy your edits, then close and refresh to check the original before trying again.'
      warning.textContent = error.textContent
    } finally {
      form.inert = false
      savingState(false)
    }
  }
  form.onsubmit = event => { event.preventDefault(); if (!save.disabled && !save.hidden) commit(editing ? 'edit' : 'create') }
  toggle.onclick = () => commit(open(editing) ? 'complete' : 'reopen')
  remove.onclick = () => commit('delete')

  $('#verify-tasks').onclick = async event => {
    const verify = event.currentTarget
    verify.disabled = true
    try {
      await verifyTab()
      if (!panel.hidden) show(true)
    } catch {
      warning.textContent = 'Passkey verification was cancelled or unavailable.'
    } finally { verify.disabled = false }
  }
  function home(visible) {
    const entering = visible && !onHome
    onHome = visible
    homePanel.hidden = !visible || !highlights.childElementCount
    if (entering && data.verified && !saving) load()
  }
  function show(visible) {
    if (dialog.open) dialog.close()
    clearDrag()
    home(false)
    panel.hidden = !visible
    if (!visible) return
    $('#task-verify').hidden = data.verified
    refresh.hidden = !data.verified
    if (data.verified && !saving) load()
  }
  signal.addEventListener('abort', () => {
    dialog.close()
    snapshot = editing = original = undefined
  }, { once: true })
  function reset() {
    search.value = project.value = assignment.value = ''
    status.value = 'open'
  }
  return {
    show, home, reset, load,
    attach(planner) { plans = planner },
    current: () => stale ? undefined : snapshot,
    open(item) { edit(item, undefined, true) },
    ensure() { if (!snapshot && !saving && !stale) load() },
    redraw() { if (snapshot) draw() },
    draft(value) {
      if (!ready() || !snapshot.writable.includes('personal')) return false
      edit(undefined, value)
      return true
    },
  }
}
