import { bindReading } from './reading.js'

const $ = selector => document.querySelector(selector)
const visible = item => !item.archived && !['Completed', 'Failed'].includes(item.status)
const names = { overview: 'Overview', reading: 'Reading', ahead: 'Looking ahead', review: 'Weekly review', account: 'Account & Spaces' }
const day = date => new Date(date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
function offset(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return day(date)
}
function label(value) {
  const month = value.length === 7
  return new Date(`${value}${month ? '-01' : ''}T12:00`).toLocaleDateString(undefined,
    { month: month ? 'long' : 'short', year: 'numeric', day: month ? undefined : 'numeric' })
}
const clock = date => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

export function bindPlanning({ data, projects, desk, tasks, element, request, verifyTab, signal }) {
  const panel = $('#planner')
  const nav = $('#plan-nav')
  const home = $('#home-planning')
  const status = $('#planner-status')
  const refresh = $('#refresh-plans')
  const dialog = $('#plan-editor')
  const form = $('#plan-form')
  const fields = $('#plan-fields')
  const warning = $('#plan-error')
  const remove = $('#remove-reference')
  const dateFilter = $('#date-filter')
  const hideOthers = $('#own-dates')
  let current = '', project, state, loading, saving, calendar
  let steps = new Map(), plans = new Map()
  const items = () => tasks?.current?.()?.items.filter(visible) ?? []
  const name = alias => projects.get(alias)?.name ?? (alias || 'No project')
  const step = id => steps.get(id)
  const lead = plan => plan?.lead && items().find(item => item.id === plan.lead && item.project === plan.alias)
  const action = (title, click) => {
    const button = element('button', title)
    button.className = 'text-button'
    button.type = 'button'
    button.onclick = click
    return button
  }
  function draft(title, url, area) {
    const alias = area?.projects.length === 1 ? area.projects[0] : ''
    const destination = alias === tasks?.current?.()?.workProject ? '' : alias
    if (!tasks || !tasks.draft({ title, url, project: destination })) {
      status.textContent = 'Wait for Personal tasks to load, or refresh Tasks to check write access.'
    }
  }
  const reading = bindReading({ element, request, desk, signal, saved: () => state?.saved ?? [], editReference, draft, action })

  function accept(result) {
    state = result
    plans = new Map(state.plans.map(plan => [plan.alias, plan]))
    steps = new Map(state.steps.map(entry => [entry.id, entry]))
    tasks?.redraw?.()
    draw()
  }
  async function ensure(reload = false) {
    if (!data.verified || loading || saving || (state && !reload)) return
    loading = refresh.disabled = true
    try {
      const response = await request('/planning', { action: 'list' })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (!signal.aborted) accept(result)
    } catch {
      if (!signal.aborted) status.textContent = 'Plans unavailable. Check the Mac and refresh.'
    } finally { loading = refresh.disabled = false }
  }
  async function save(change, revision) {
    if (saving) return
    saving = form.inert = true
    warning.textContent = 'Saving…'
    try {
      const response = await request('/planning', { ...change, revision })
      if (!response.ok) {
        warning.textContent = ({
          400: 'Check the selected fields and dates.',
          409: 'Your plans, tasks or interests have changed. Copy your edits and reload before saving.',
          422: 'The private planning file is full. Remove saved items before adding more.',
        })[response.status] ?? 'Plans unavailable. Check the private data folder on the Mac.'
        return
      }
      const result = await response.json()
      if (signal.aborted) return
      dialog.close()
      accept(result)
    } catch {
      if (!signal.aborted) warning.textContent = 'Couldn’t confirm this save. Reload before trying again.'
    } finally { saving = form.inert = false }
  }

  $('#plan-editor .dialog-top button').onclick = () => { if (!saving) dialog.close() }
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    fields.replaceChildren()
    form.onsubmit = remove.onclick = null
  }
  function field(title, value = '', type = 'text', options = [], limit = 500) {
    const wrap = element('label', title)
    const node = element(['textarea', 'select'].includes(type) ? type : 'input')
    node.setAttribute('aria-label', title)
    if (node.tagName === 'INPUT') node.type = type
    if (type === 'textarea') node.rows = 3
    if (type === 'text' || type === 'textarea') node.maxLength = limit
    if (type === 'month') { node.placeholder = 'YYYY-MM'; node.pattern = '[0-9]{4}-[0-9]{2}' }
    for (const [key, title] of options) node.add(new Option(title, key))
    node.value = value
    node.spellcheck = false
    wrap.append(node)
    fields.append(wrap)
    return node
  }
  function editor(title, build, discard) {
    if (!state || saving || dialog.open) return
    const revision = state.revision
    $('#plan-heading').textContent = title
    fields.replaceChildren()
    warning.textContent = ''
    remove.hidden = !discard
    if (discard) remove.onclick = () => {
      if (confirm('Remove this saved reference and your note?')) save(discard, revision)
    }
    const change = build()
    form.onsubmit = event => { event.preventDefault(); save(change(), revision) }
    dialog.showModal()
    dialog.scrollTop = 0
    fields.querySelector('input, textarea, select')?.focus({ preventScroll: true })
  }
  function editPlan(item) {
    const alias = item.alias
    const plan = plans.get(alias) ?? {}
    editor(item.name, () => {
      const state = field('Status', plan.state ?? 'Active', 'select',
        ['Active', 'Waiting', 'Paused', 'Complete'].map(name => [name, name]))
      const progress = field('Where it stands', plan.progress, 'textarea')
      const options = items().filter(task => task.project === alias).map(task => [task.id, task.title])
      if (plan.lead && !lead(plan)) options.unshift([plan.lead, 'Previous selection unavailable · keep reference'])
      const next = field('Next task', plan.lead, 'select', [['', 'No task selected'], ...options])
      if (!options.length) fields.append(element('small', 'Add an open task for this project in Tasks to select it here.'))
      const goal = field('Long-term goal', plan.goal, 'textarea')
      const target = field('Target month', plan.target, 'month')
      const milestone = field('Milestone', plan.milestone, 'text', [], 240)
      const deadline = field('Firm deadline', plan.deadline, 'date')
      const revisit = field('Review on', plan.revisit, 'date')
      return () => ({ action: 'plan', plan: { alias, state: state.value, progress: progress.value.trim(),
        lead: next.value, goal: goal.value.trim(), target: target.value, milestone: milestone.value.trim(),
        deadline: deadline.value, revisit: revisit.value } })
    })
  }
  function editStep(item) {
    editor('Task next step', () => {
      fields.append(element('p', item.title))
      if (!$('#task-editor').open && current) {
        fields.append(action('Open original task', () => {
          dialog.close()
          tasks.open(item)
        }))
      }
      const next = field('Next step', step(item.id)?.next, 'textarea')
      const follow = field('Follow up on', step(item.id)?.follow, 'date')
      return () => ({ action: 'step', id: item.id, next: next.value.trim(), follow: follow.value })
    })
  }
  function editReference(story, bookmark, area) {
    const url = story.url
    editor(bookmark ? 'Edit saved item' : 'Save to research', () => {
      fields.append(element('p', story.title))
      const note = field('Why keep this?', bookmark?.note, 'textarea', [], 1000)
      const choices = element('fieldset')
      choices.append(element('legend', 'Related interests · optional'))
      for (const item of desk.areas()) {
        const label = element('label')
        const input = element('input')
        input.type = 'checkbox'
        input.value = item.id
        input.checked = bookmark ? bookmark.areas.includes(item.id) : area?.id === item.id
        label.append(input, item.name)
        choices.append(label)
      }
      if (choices.childElementCount > 1) fields.append(choices)
      return () => ({ action: 'save', url, note: note.value.trim(),
        areas: [...choices.querySelectorAll('input:checked')].map(input => input.value) })
    }, bookmark && { action: 'unsave', url })
  }

  function cell(title, ...details) {
    const body = element('span')
    body.append(element('strong', title))
    for (const text of details) if (text) body.append(element('small', text))
    return body
  }
  function projectRow(item) {
    const plan = plans.get(item.alias)
    const next = lead(plan)
    const row = element('div')
    row.className = 'plan-row'
    const link = element('a')
    link.href = `#project=${item.alias}`
    link.append(cell(item.name, plan?.state ?? 'No plan yet'))
    const button = action('', () => editPlan(item))
    button.className = 'plan-details'
    button.setAttribute('aria-label', `Edit plan: ${item.name}`)
    const progress = plan?.progress || (plan ? 'Update progress' : item.note || 'No recorded update')
    const when = plan ? `Reviewed ${label(plan.reviewed)}` : `Registry · ${item.date ?? 'Undated'}`
    const status = cell(progress, when)
    if (!plan) status.className = 'registry-summary'
    const task = next ? cell(step(next.id)?.next || next.title, step(next.id)?.next && next.title,
      next.due && `Due ${label(next.due.slice(0, 10))}`) : cell(plan?.lead ? 'Task unavailable or closed' : 'Choose a task')
    const goal = cell(plan?.goal || 'Set a goal', plan?.target && `Target · ${label(plan.target)}`,
      plan?.milestone, plan?.deadline && `Due ${label(plan.deadline)}`, plan?.revisit && `Review ${label(plan.revisit)}`)
    button.append(status, task, goal)
    row.append(link, button)
    if (next) row.append(action('Edit next step', () => editStep(next)))
    return row
  }
  function table(target, list) {
    const header = element('div')
    header.className = 'plan-columns-title'
    for (const title of ['Project', 'Where it stands', 'Next step', 'Long-term goal']) header.append(element('span', title))
    target.replaceChildren(header, ...list.map(projectRow))
  }
  function overview() {
    const records = tasks?.current?.()
    $('#plan-overview a[href="#tasks"]').hidden = !tasks
    const open = new Map(items().map(item => [item.id, item]))
    const priorities = (records?.order?.ids ?? []).map(id => open.get(id)).filter(Boolean)
    const taskRows = $('#overview-tasks')
    taskRows.replaceChildren(...priorities.map(item => {
      const row = action('', () => editStep(item))
      row.append(cell(item.title, step(item.id)?.next, [name(item.project), item.due && label(item.due.slice(0, 10))].filter(Boolean).join(' · ')))
      return row
    }))
    if (!priorities.length) taskRows.append(element('small', tasks ? 'Use a star in Tasks to highlight an open task.' : 'Task access is off.'))
    const areas = $('#overview-areas')
    areas.replaceChildren(...desk.highlighted().map(area => {
      const row = element('div')
      const edit = action('', () => desk.edit(area))
      edit.append(cell(area.name, area.note, area.revisit && `Revisit ${label(area.revisit)}`))
      row.append(edit, action('Read', () => reading.open(area.id)), action('Draft task', () => draft(area.name, '', area)))
      return row
    }))
    if (!areas.childElementCount) areas.append(action('Add a research interest', () => desk.edit()))
    table($('#plan-rows'), [...projects.values()])
  }
  $('#manage-areas').onclick = () => desk.showAreas()

  function schedule() {
    const week = current === 'review'
    const today = offset(0), through = offset(7)
    const dates = []
    const add = (kind, value, title, detail, edit, time = '', instant = 0) => {
      if (!value || (week && (kind === 'Target' || value > through)) || (!week && dateFilter.value && dateFilter.value !== kind)) return
      dates.push({ kind, value, title, detail, edit, time, instant, sort: kind === 'Target' ? `${value}-99` : value })
    }
    const open = items().filter(item => !hideOthers.checked || item.assignment !== 'others')
    for (const item of open) {
      const timed = item.due?.includes('T')
      const date = timed && new Date(item.order)
      const detail = [name(item.project), item.assignment === 'others' && 'Assigned to others', step(item.id)?.next].filter(Boolean).join(' · ')
      add('Deadline', timed ? day(date) : item.due, item.title, detail, () => editStep(item), timed ? clock(date) : '', item.order)
      add('Review', step(item.id)?.follow, item.title, detail, () => editStep(item))
    }
    for (const plan of plans.values()) {
      const item = projects.get(plan.alias)
      if (!item || plan.state === 'Complete') continue
      const edit = () => editPlan(item)
      add('Deadline', plan.deadline, plan.milestone || plan.goal || 'Project deadline', item.name, edit)
      add('Target', plan.target, plan.goal || 'Project goal', item.name, edit)
      add('Review', plan.revisit, item.name, plan.progress || plan.state, edit)
    }
    for (const area of desk.areas()) add('Review', area.revisit, area.name, 'Research interest', () => desk.edit(area))
    for (const event of calendar?.events ?? []) {
      const timed = event.start.includes('T')
      const date = timed ? day(new Date(event.start)) : event.start
      const end = timed ? day(new Date(event.end)) : event.end
      const time = timed ? clock(new Date(event.start)) : 'All day'
      const until = timed ? end : day(new Date(Date.parse(`${end}T00:00:00`) - 1))
      const range = until > date ? ` · Through ${label(until)}` : ''
      const finish = timed && event.end !== event.start ? ` · Ends ${clock(new Date(event.end))}` : ''
      add('Calendar', date, event.title, `Personal${range}${finish}`, null, time, timed ? Date.parse(event.start) : 0)
    }
    const list = $('#date-rows')
    list.replaceChildren()
    function row(kind, title, detail, when, edit) {
      const entry = edit ? action('', edit) : element('div')
      entry.className = 'date-entry'
      entry.dataset.kind = kind
      entry.append(element('span', kind), cell(title, detail), element('small', when))
      list.append(entry)
    }
    let month
    for (const date of dates.sort((a, b) => a.sort.localeCompare(b.sort) || a.instant - b.instant)) {
      const key = date.value.slice(0, 7)
      if (month !== key) list.append(element('h3', label(key)))
      month = key
      const late = date.value < today && ['Deadline', 'Review'].includes(date.kind)
      row(date.kind, date.title, date.detail, [late && 'Overdue', date.kind === 'Target' ? 'During the month' : label(date.value),
        date.time].filter(Boolean).join(' · '), date.edit)
    }
    if (week) {
      for (const item of projects.values()) {
        const plan = plans.get(item.alias)
        if (plan && ['Complete', 'Paused'].includes(plan.state)) continue
        const flags = []
        if (!plan) flags.push('Start a plan')
        else {
          if (plan.reviewed < offset(-7)) flags.push(`Last reviewed ${label(plan.reviewed)}`)
          if (!plan.progress) flags.push('Update progress')
          if (!lead(plan)) flags.push('Choose a next task')
          if (!plan.goal) flags.push('Set a goal')
          if (plan.state === 'Waiting' && !plan.revisit && !step(plan.lead)?.follow) flags.push('Set a follow-up')
        }
        if (flags.length) row('Project', item.name, flags.join(' · '), 'Edit plan', () => editPlan(item))
      }
      for (const item of open) {
        if (!step(item.id)?.next) row('Task', item.title, name(item.project), 'Set next step', () => editStep(item))
      }
    }
    if (!list.childElementCount) list.append(element('p', week ? 'Nothing due for review.' : 'No dates in this view.'))
  }
  dateFilter.onchange = hideOthers.onchange = schedule
  const fetchCalendar = $('#load-calendar')
  const clearCalendar = $('#clear-calendar')
  const calendarStatus = $('#calendar-status')
  const calendarHint = calendarStatus.textContent
  clearCalendar.onclick = () => {
    calendar = undefined
    clearCalendar.hidden = true
    fetchCalendar.textContent = 'Load calendar'
    calendarStatus.textContent = calendarHint
    schedule()
  }
  fetchCalendar.onclick = async () => {
    fetchCalendar.disabled = clearCalendar.disabled = true
    calendarStatus.textContent = 'Reading your personal calendar…'
    try {
      const response = await request('/calendar', { action: 'load' })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted) return
      if (!result.events) throw new Error()
      calendar = result
      clearCalendar.hidden = false
      fetchCalendar.textContent = 'Refresh calendar'
      calendarStatus.textContent = `${result.events.length} events · 90 days · ${clock(new Date())}.`
        + (result.partial ? ' Some events may be missing. Check Google Calendar.' : '')
      schedule()
    } catch {
      if (!signal.aborted) calendarStatus.textContent = 'Calendar unavailable. Check Keychain access on the Mac.'
        + (calendar ? ' Showing the previous results.' : '')
    } finally { fetchCalendar.disabled = clearCalendar.disabled = false }
  }

  function draw() {
    if (signal.aborted || !data.verified || !state) return
    const missing = tasks?.current?.()?.unavailable ?? []
    status.textContent = missing.length ? `Task data unavailable: ${missing.join(', ')}. Dates and next steps may be incomplete.`
      : tasks && !tasks.current() ? 'Waiting for tasks. Refresh if the list stays unavailable.' : ''
    if (!home.hidden) {
      const selected = [...projects.values()].filter(item => plans.has(item.alias) && plans.get(item.alias).state !== 'Complete')
      $('#home-plans').hidden = !selected.length
      if (selected.length) table($('#home-rows'), selected)
    }
    if (project) {
      $('#project-plan').hidden = false
      table($('#project-plan'), [project])
    }
    if (!current) return
    if (current === 'overview') overview()
    if (['ahead', 'review'].includes(current)) schedule()
    if (current === 'reading') reading.draw()
  }
  function show(view, item) {
    current = view
    project = item
    if (dialog.open) dialog.close()
    panel.hidden = !view
    $('#project-plan').hidden = true
    const parent = view ? $('#planning-navigation') : home
    parent.append(nav)
    for (const link of nav.children) {
      if (link.hash === `#${view}`) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    ensure()
    if (data.verified && (item || view)) tasks?.ensure?.()
    if (!view) return draw()
    $('#planner-title').textContent = names[view]
    $('#plan-verify').hidden = data.verified
    refresh.hidden = !data.verified || ['reading', 'account'].includes(view)
    for (const id of ['overview', 'reading', 'account', 'dates']) {
      const selected = id === 'dates' ? ['ahead', 'review'].includes(view) : view === id
      $(`#plan-${id}`).hidden = !data.verified || !selected
    }
    $('#calendar-controls').hidden = !data.calendar
    $('#week-hint').hidden = view !== 'review'
    dateFilter.hidden = view === 'review'
    if (data.verified && ['reading', 'account'].includes(view)) reading.load()
    draw()
  }
  $('#verify-plans').onclick = async event => {
    const button = event.currentTarget
    button.disabled = true
    try {
      await verifyTab()
      if (!signal.aborted && current) show(current)
    } catch {
      status.textContent = 'Passkey verification was cancelled or unavailable.'
    } finally { button.disabled = false }
  }
  refresh.onclick = () => { ensure(true); if (tasks) tasks.load() }
  signal.addEventListener('abort', () => {
    state = calendar = undefined
    plans.clear()
    steps.clear()
    dialog.close()
  })
  const planner = {
    show, ensure, draw, editStep, step, available: () => !!state,
    read: reading.open,
    home(visible) {
      home.hidden = !visible
      $('#home-plans').hidden = true
      if (visible) draw()
    },
    reset() {
      reading.reset()
      dateFilter.value = ''
      hideOthers.checked = false
    },
  }
  if (tasks) tasks.attach(planner)
  return planner
}
