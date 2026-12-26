import { bindReading } from './reading.js'
import { bindSpaces } from './spaces.js'
import { bindFeeds, day, clock, label } from './feeds.js'
import { bindQuickNotes } from './quick-notes.js'

const $ = selector => document.querySelector(selector)
const visible = item => !item.archived && !['Completed', 'Failed'].includes(item.status)
const names = { overview: 'Overview', notes: 'Quick notes', reading: 'Reading', ahead: 'Looking ahead', review: 'Weekly review', account: 'Account & Spaces' }
function offset(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return day(date)
}

export function bindPlanning({ data, projects, desk, tasks, element, request, signal }) {
  const panel = $('#planner')
  const spaces = data.spaces && bindSpaces({ request, element, signal })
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
  const search = $('#plan-search'), filter = $('#plan-filter'), sort = $('#plan-sort')
  const observers = new Set()
  function notify() { for (const update of observers) update() }
  let current = '', project, state, loading, saving
  const onDates = () => current === 'ahead' || current === 'review'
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
  const reading = bindReading({ element, request, desk, signal, saved: () => state?.saved, editReference, draft, action,
    blueskyLinks: data.blueskyLinks })
  const notes = bindQuickNotes({ projects, element, action, editor, field, records: () => state?.notes, tasks, draft })
  const feeds = bindFeeds({ data, request, element, signal, headlines: reading.headlines,
    datesChanged() {
      if (onDates()) schedule()
      notify()
    } })

  function accept(result) {
    state = result
    plans = new Map(state.plans.map(plan => [plan.alias, plan]))
    steps = new Map(state.steps.map(entry => [entry.id, entry]))
    tasks?.redraw?.()
    draw()
  }
  async function ensure(reload = false) {
    if (loading || saving || (state && !reload)) return
    loading = refresh.disabled = true
    try {
      const response = await request('/planning', { action: 'list' })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (!signal.aborted) accept(result)
    } catch {
      if (!signal.aborted) status.textContent = 'Saved notes or plans unavailable. Check the Mac and reload.'
    } finally {
      loading = refresh.disabled = false
      if (!state && !signal.aborted) notify()
    }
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
          409: 'Your notes, plans, tasks or interests have changed. Copy your edits and reload before saving.',
          422: 'The private planning file or note list is full. Remove saved items before adding more.',
        })[response.status] ?? 'Plans unavailable. Check the private data folder on the Mac.'
        return
      }
      const result = await response.json()
      if (signal.aborted) return
      if (change.action === 'note' && !change.id && current === 'notes') notes.reset()
      dialog.close()
      accept(result)
      if (change.action === 'note' || change.action === 'remove-note') {
        $('#capture-status').textContent = change.action === 'note' ? 'Saved to Quick notes.' : 'Quick note removed.'
      }
    } catch {
      if (!signal.aborted) warning.textContent = 'Couldn’t confirm this save. Reload before trying again.'
    } finally { saving = form.inert = false }
  }

  $('#plan-editor .dialog-top button').onclick = () => { if (!saving) dialog.close() }
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    if (dialog.open) return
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
    const note = discard?.action === 'remove-note'
    remove.textContent = note ? 'Remove note' : 'Remove saved item'
    if (discard) remove.onclick = () => {
      if (confirm(note ? 'Permanently remove this quick note and its link?' : 'Remove this saved reference and your note?')) save(discard, revision)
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
      return () => ({ action: 'save', url, source: story.source, note: note.value.trim(),
        areas: [...choices.querySelectorAll('input:checked')].map(input => input.value) })
    }, bookmark && { action: 'unsave', url })
  }

  function cell(title, ...details) {
    const body = element('span')
    body.append(element('strong', title))
    for (const text of details) if (text) body.append(element('small', text))
    return body
  }
  const dueDate = task => task?.due?.includes('T') ? day(new Date(task.order)) : task?.due
  function firstDate(plan, task) {
    if (!plan || plan.state === 'Complete') return ''
    return [plan.deadline, plan.revisit, dueDate(task), task && step(task.id)?.follow].filter(Boolean).sort()[0] ?? ''
  }
  function projectRow(item, overview) {
    const plan = plans.get(item.alias)
    const next = lead(plan)
    const row = element('div')
    row.className = 'plan-row'
    const link = element('a')
    link.href = `#project=${item.alias}`
    const date = firstDate(plan, next)
    const urgency = date && date <= offset(0) && (date < offset(0) ? 'Overdue' : 'Due today')
    link.append(cell(item.name, plan?.state ?? 'No plan yet', urgency))
    if (urgency) link.lastChild.lastChild.className = 'overdue'
    const button = action('', () => editPlan(item))
    button.className = 'plan-details'
    button.setAttribute('aria-label', `Edit plan: ${item.name}`)
    const progress = plan?.progress || (plan ? 'Update progress' : item.note || 'No recorded update')
    const when = plan ? `Plan reviewed ${label(plan.reviewed)}` : `Registry · ${item.date ?? 'Undated'}`
    const status = cell(progress, when)
    if (!plan) status.className = 'registry-summary'
    const task = next ? cell(step(next.id)?.next || next.title, step(next.id)?.next && next.title,
      next.due && `Due ${label(dueDate(next))}`, step(next.id)?.follow && `Follow up ${label(step(next.id).follow)}`)
      : cell(plan?.lead ? 'Task unavailable or closed' : tasks ? 'Choose a task' : 'Task access is off')
    const goal = cell(plan?.goal || 'Set a goal', plan?.target && `Target · ${label(plan.target)}`,
      plan?.milestone, plan?.deadline && `Due ${label(plan.deadline)}`, plan?.revisit && `Review ${label(plan.revisit)}`)
    button.append(status, task, goal)
    row.append(link, button)
    if (next) row.append(action('Edit next step', () => editStep(next)))
    if (overview && plan) {
      const registry = element('details')
      registry.append(element('summary', `Registry · ${item.date ?? 'Undated'}`),
        element('p', item.note || 'No recorded update'))
      row.append(registry)
    }
    return row
  }
  function table(target, list) {
    const header = element('div')
    header.className = 'plan-columns-title'
    for (const title of ['Project', 'Where it stands', 'Next step', 'Long-term goal']) header.append(element('span', title))
    target.replaceChildren(header, ...list.map(item => projectRow(item, target.id === 'plan-rows')))
    if (!list.length) target.append(element('p', 'No matching projects. Try another search or status.'))
  }
  function projectList() {
    const today = offset(0)
    const terms = search.value.trim().normalize().toLowerCase().split(/\s+/)
    const order = tasks?.current?.()?.order?.ids ?? []
    const matches = []
    for (const item of projects.values()) {
      const plan = plans.get(item.alias), next = lead(plan)
      const date = firstDate(plan, next)
      const due = !!date && date <= today
      const status = plan?.state ?? 'none'
      if (filter.value && !(filter.value === 'due' ? due : status === filter.value)) continue
      const text = [item.name, item.alias, item.address, item.note, item.date, plan?.state, plan?.progress,
        plan?.goal, plan?.milestone, next?.title, next && step(next.id)?.next].join(' ').normalize().toLowerCase()
      if (!terms.every(term => text.includes(term))) continue
      const rank = next ? order.indexOf(next.id) : -1
      const group = due ? 0 : rank >= 0 ? 1 : ({ Active: 2, Waiting: 3, none: 4, Paused: 5, Complete: 6 })[status]
      matches.push({ item, group, rank, date: date || '9999-12-31' })
    }
    matches.sort((a, b) => {
      if (sort.value === 'name') return a.item.name.localeCompare(b.item.name)
      if (sort.value === 'date') return (b.item.date ?? '').localeCompare(a.item.date ?? '')
      return a.group - b.group || (a.group === 1 ? a.rank - b.rank : a.date.localeCompare(b.date))
    })
    $('#plan-count').textContent = `${matches.length} of ${projects.size}`
    table($('#plan-rows'), matches.map(({ item }) => item))
  }
  search.oninput = filter.onchange = sort.onchange = projectList
  function overview() {
    const records = tasks?.current?.()
    $('#plan-overview a[href="#tasks"]').hidden = !tasks
    const open = new Map(items().map(item => [item.id, item]))
    const priorities = (records?.order?.ids ?? []).map(id => open.get(id)).filter(Boolean)
    const taskRows = $('#overview-tasks')
    taskRows.replaceChildren(...priorities.map(item => {
      const row = action('', () => editStep(item))
      row.append(cell(item.title, step(item.id)?.next, [name(item.project), item.due && label(dueDate(item))].filter(Boolean).join(' · ')))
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
    projectList()
  }
  $('#manage-areas').onclick = () => desk.showAreas()

  function datedWork(open, add) {
    for (const item of open) {
      const timed = item.due?.includes('T')
      const date = timed && new Date(item.order)
      const detail = [name(item.project), item.assignment === 'others' && 'Assigned to others', step(item.id)?.next].filter(Boolean).join(' · ')
      add('Deadline', dueDate(item), item.title, detail, () => editStep(item), timed ? clock(date) : '', item.order)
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
  }
  // Home and the Orb use the same in-memory snapshot as Looking ahead.
  // Opening Today never starts a task, calendar or network read.
  function today() {
    const now = new Date(), date = day(now)
    const records = tasks?.current?.()
    const open = items().filter(item => item.assignment !== 'others')
    const byId = new Map(open.map(item => [item.id, item]))
    const priorities = (records?.order?.ids ?? []).map(id => byId.get(id)).filter(Boolean)
      .map(item => ({ title: item.title, detail: step(item.id)?.next || name(item.project), edit: () => editStep(item) }))
    const due = []
    datedWork(open, (kind, value, title, detail, edit, time) => {
      if (kind === 'Target' || !value || value > date) return
      due.push({ value, title, detail: [value < date ? `Overdue · ${label(value)}` : 'Today', time, kind, detail].filter(Boolean).join(' · '), edit })
    })
    due.sort((a, b) => a.value.localeCompare(b.value))
    const events = (feeds.events() ?? []).filter(event => event.start <= date && event.until > now)
    const warnings = [
      !state && 'Private plans unavailable.',
      tasks && (!records || records.unavailable.length) && 'Some tasks may be missing.',
      data.calendar && !feeds.current() && (feeds.events() ? 'Calendar results may be incomplete or out of date.' : 'Calendar not loaded.'),
    ].filter(Boolean)
    return { due, priorities, events, warnings, active: [...plans.values()].filter(p => projects.has(p.alias) && p.state === 'Active').length }
  }
  function schedule() {
    const week = current === 'review'
    const today = offset(0), through = offset(7)
    const dates = []
    const add = (kind, value, title, detail, edit, time = '', instant = 0) => {
      if (!value || (week && (kind === 'Target' || value > through)) || (!week && dateFilter.value && dateFilter.value !== kind)) return
      dates.push({ kind, value, title, detail, edit, time, instant, sort: kind === 'Target' ? `${value}-99` : value })
    }
    const open = items().filter(item => !hideOthers.checked || item.assignment !== 'others')
    datedWork(open, add)
    const events = feeds.events()
    for (const event of events ?? []) {
      add('Calendar', event.start, event.title, `Personal${event.detail}`, null, event.time, event.instant)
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
    if (week && state) {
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
    if (!list.childElementCount && (state || events)) {
      list.append(element('p', week && state ? 'Nothing due for review.' : 'No dates in this view.'))
    }
  }
  dateFilter.onchange = hideOthers.onchange = schedule
  function related(item) {
    const section = $('#project-related'), { alias } = item
    const count = state.notes.filter(note => note.alias === alias && !note.archived).length
    section.replaceChildren(element('h2', 'Related work'),
      action(`Quick notes · ${count}`, () => notes.open(alias)),
      action('Capture a note', () => notes.capture(alias)))
    if (tasks) {
      const total = items().filter(task => task.project === alias).length
      const partial = !tasks.current() || tasks.current().unavailable.length
      section.append(action(partial ? 'Project tasks' : `Open tasks · ${total}`, () => tasks.forProject(alias)))
    }
    for (const area of desk.areas()) {
      if (!area.paused && area.projects.includes(alias)) section.append(action(`Area · ${area.name}`, () => desk.showAreas(area.id)))
    }
    section.hidden = false
  }
  function draw() {
    if (signal.aborted) return
    notify()
    if (onDates()) schedule()
    if (current === 'reading') reading.draw()
    if (current === 'notes') notes.draw()
    if (!state) return
    if (current === 'overview') overview()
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
      related(project)
    }
  }
  function show(view, item) {
    if (spaces) spaces.show(view === 'account')
    current = view
    project = item
    if (dialog.open) dialog.close()
    $('#capture-status').textContent = ''
    if (view !== 'notes') $('#note-list').replaceChildren()
    if (!onDates()) $('#date-rows').replaceChildren()
    panel.hidden = !view
    $('#project-plan').hidden = $('#project-related').hidden = true
    const parent = view ? $('#planning-navigation') : home
    parent.append(nav)
    for (const link of nav.children) {
      if (link.hash === `#${view}`) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    ensure()
    if (item || view) tasks?.ensure?.()
    if (!view) return draw()
    $('#planner-title').textContent = names[view]
    refresh.hidden = ['reading', 'account'].includes(view)
    for (const id of ['overview', 'notes', 'reading', 'account', 'dates']) {
      const selected = id === 'dates' ? onDates() : view === id
      $(`#plan-${id}`).hidden = !selected
    }
    feeds.show(false, onDates())
    $('#week-hint').hidden = view !== 'review'
    dateFilter.hidden = view === 'review'
    if (view === 'reading' || view === 'account') reading.load()
    draw()
  }
  refresh.onclick = () => { ensure(true); if (tasks) tasks.load() }
  signal.addEventListener('abort', () => {
    state = undefined
    observers.clear()
    plans.clear()
    steps.clear()
    dialog.close()
  })
  const planner = {
    show, draw, editStep, editPlan, step, today, available: () => !!state,
    capture: () => notes.capture(project?.alias),
    findNotes: () => notes.open(),
    observe(callback) { observers.add(callback) },
    project(alias) {
      const plan = plans.get(alias)
      const task = lead(plan)
      return { plan, task, step: task && step(task.id), loading: !!loading && !state }
    },
    read: reading.open,
    home(visible) {
      feeds.show(visible)
      home.hidden = !visible
      $('#home-plans').hidden = true
      if (visible) draw()
    },
    reset() {
      reading.reset()
      notes.reset()
      search.value = filter.value = ''
      sort.value = 'priority'
      dateFilter.value = ''
      hideOthers.checked = false
    },
  }
  if (tasks) tasks.attach(planner)
  return planner
}
