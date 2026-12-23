import { projectMoves } from './catalog.mjs'
import { preferences, privateJSON, savePrivateJSON, validDay } from './preferences.mjs'

const file = 'planning.json'
const text = (value, limit) => typeof value === 'string' && value.length <= limit
const taskID = id => typeof id === 'string' && /^(personal|work):[1-9]\d{6}$/.test(id)
const month = value => value === '' || (text(value, 7) && validDay(`${value}-01`))
const states = ['Active', 'Waiting', 'Paused', 'Complete']

export function webLink(value) {
  if (!text(value, 2048) || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return
  try {
    const url = new URL(value)
    if (!url.username && !url.password && url.href.length <= 2048) return url.href
  } catch {}
}

function validPlan(plan) {
  return plan && text(plan.alias, 64) && /^[a-z0-9-]+$/.test(plan.alias)
    && states.includes(plan.state) && text(plan.progress, 500) && text(plan.goal, 500)
    && text(plan.milestone, 240) && validDay(plan.deadline) && validDay(plan.revisit)
    && month(plan.target) && (plan.lead === '' || taskID(plan.lead)) && !!plan.reviewed && validDay(plan.reviewed)
}
const validStep = item => taskID(item?.id) && text(item.next, 500) && validDay(item.follow)
function validReference(item) {
  return item && !!webLink(item.url) && text(item.title, 500) && text(item.source, 100)
    && text(item.note, 1000) && Array.isArray(item.areas) && item.areas.length <= 100
    && item.areas.every(id => text(id, 36) && /^[a-f0-9-]{36}$/.test(id))
    && (!item.discussion || !!webLink(item.discussion))
}

function read(directory) {
  const data = privateJSON(directory, file, { revision: 0, plans: [], steps: [], saved: [] })
  if (!Number.isSafeInteger(data?.revision) || data.revision < 0) return
  for (const [list, key, valid] of [[data.plans, 'alias', validPlan], [data.steps, 'id', validStep],
    [data.saved, 'url', validReference]]) {
    if (!Array.isArray(list) || !list.every(valid) || new Set(list.map(item => item[key])).size !== list.length) return
  }
  return data
}

// A pointer can only be selected from the signed-in tab's own open tasks.
// A missing store, completion or reassignment never silently picks a new task.
function openTask(session, id) {
  const task = session.tasks?.records.get(id)
  if (task && !task.archived && !['Completed', 'Failed'].includes(task.status)) return task
}

function today() {
  const now = new Date()
  return new Date(now - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export function planning(directory, input, session) {
  const data = read(directory)
  if (!data) return { status: 503 }
  const { action, revision } = input
  if (action === 'list') return { status: 200, result: data }
  if (revision !== data.revision) return { status: 409 }
  const { plans, steps, saved } = data
  if (action === 'plan') {
    const { alias, state, progress, goal, milestone, deadline, target, revisit, lead } = input.plan ?? {}
    const plan = { alias, state, progress, goal, milestone, deadline, target, revisit, lead, reviewed: today() }
    if (!session.pages.has(alias) || !validPlan(plan)) return { status: 400 }
    const index = plans.findIndex(item => item.alias === alias)
    if (lead && lead !== plans[index]?.lead) {
      const task = openTask(session, lead)
      if (!task || (projectMoves.get(task.project) ?? task.project) !== alias) return { status: 409 }
    }
    if (index < 0) plans.push(plan)
    else plans[index] = plan
  } else if (action === 'step') {
    const { id, next, follow } = input
    if (!validStep({ id, next, follow })) return { status: 400 }
    if (!openTask(session, id)) return { status: 409 }
    data.steps = steps.filter(item => item.id !== id)
    if (next || follow) data.steps.push({ id, next, follow })
  } else if (action === 'save' || action === 'unsave') {
    const { url, areas, note } = input
    const existing = saved.find(item => item.url === url)
    const story = existing ?? session.stories?.find(item =>
      item.url === url && (input.source === undefined || input.source === item.source))
    if (!story || (!existing && action === 'unsave')) return { status: 409 }
    data.saved = saved.filter(item => item !== existing)
    if (action === 'save') {
      const { title, source, discussion } = story
      const item = { title, source, url, discussion, areas, note }
      if (!validReference(item)) return { status: 400 }
      const settings = preferences(directory)
      if (!settings || !areas.every(id => settings.areas.some(area => area.id === id))) return { status: 409 }
      data.saved.unshift(item)
    }
  } else return { status: 400 }
  data.revision++
  if (Buffer.byteLength(JSON.stringify(data)) > 1_900_000) return { status: 422 }
  savePrivateJSON(directory, file, data)
  return { status: 200, result: data }
}
