import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { projectMoves } from './catalog.mjs'
import { privateJSON, savePrivateJSON } from './preferences.mjs'

const root = join(import.meta.dirname, '..')
const workProject = 'bho'
const highlights = 'task-highlights.json'
const key = /^(personal|work):[1-9]\d{6}$/
const revision = /^[0-9a-f]{64}$/

function priorities(directory) {
  const saved = privateJSON(directory, highlights, { revision: 0, ids: [] })
  if (!Number.isSafeInteger(saved?.revision) || saved.revision < 0 || !Array.isArray(saved.ids)
      || new Set(saved.ids).size !== saved.ids.length || !saved.ids.every(id => typeof id === 'string' && key.test(id))) return null
  return { revision: saved.revision, ids: saved.ids }
}

function reorder(directory, { id, action, before, version }) {
  const current = priorities(directory)
  if (!current) return { status: 503 }
  if (version !== current.revision) return { status: 409 }
  const ids = current.ids.filter(value => value !== id)
  if (action === 'highlight') {
    const index = before == null ? ids.length : ids.indexOf(before)
    if (index < 0) return { status: 409 }
    ids.splice(index, 0, id)
  }
  const order = { ids, revision: version + 1 }
  savePrivateJSON(directory, highlights, order)
  return { status: 200, result: { order } }
}

function command(python, args) {
  return (input, signal) => new Promise((resolve, reject) => {
    // No task content in argv, environment, error logs or shell commands.
    // A confirmed write must finish even if the browser goes away.
    const child = execFile(python, ['-IB', ...args], {
      env: { HOME: homedir(), PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }, signal,
      timeout: signal ? 60000 : 0, maxBuffer: 8 * 1024 * 1024,
    }, (error, out) => {
      if (error) return reject(new Error('Task adapter failed'))
      try { resolve(JSON.parse(out)) } catch { reject(new Error('Invalid task response')) }
    })
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify(input))
  })
}

// The optional operator file pins the adopted Personal bundle and explicitly
// enables each native integration. No browser field can select any of these.
export function taskSource(directory, fixture) {
  const access = fixture ? { personal: 'write', work: 'write' } : privateJSON(directory, 'task-access.json')
  if (!access || !['read', 'write'].includes(access.personal) || !['read', 'write'].includes(access.work)
      || (!fixture && (root !== join(homedir(), 'GitHub/InnerSanctum') || !revision.test(access.adoption)))) return
  const personal = command(join(root, '.venv/bin/python'), [
    '-m', 'innersanctum.cli', 'task', '--actor', 'human:barry-j-blonien',
    ...fixture ? ['--bundle', join(fixture, 'bundle')] : ['--live-checkout', root, '--expect-adoption', access.adoption],
  ])
  const work = command(join(root, '../BHO/website/.venv/bin/python'), [
    join(root, 'workspace/work_tasks.py'), ...fixture ? ['--fixture', fixture] : ['--live'],
  ])
  return taskService(directory, { personal, work }, access)
}

export function taskService(directory, sources, access) {
  let writing = false
  async function list(session, signal) {
    const token = randomUUID()
    const read = async source => {
      const { items } = await sources[source]({ action: 'list' }, signal)
      if (!Array.isArray(items) || !items.every(item => key.test(item.id) && item.id.startsWith(`${source}:`)
          && (item.project === workProject) === (source === 'work') && revision.test(item.revision))) throw new Error()
      return items
    }
    const names = ['personal', 'work']
    const results = await Promise.allSettled(names.map(read))
    signal.throwIfAborted()
    const items = [], unavailable = [], writable = []
    for (const [i, result] of results.entries()) {
      const source = names[i]
      if (result.status !== 'fulfilled') unavailable.push(source)
      else {
        items.push(...result.value)
        if (access[source] === 'write') writable.push(source)
      }
    }
    items.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity)
      || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    session.tasks = { token, writable, records: new Map(items.map(item => [item.id, {
      revision: item.revision, archived: item.archived, project: item.project, status: item.status,
    }])) }
    const visible = items.map(item => projectMoves.has(item.project)
      ? { ...item, project: projectMoves.get(item.project) } : item)
    return { status: 200, result: { token, items: visible, unavailable, writable, workProject, order: priorities(directory) } }
  }

  return async (input, session, signal) => {
    const { action, id, project } = input
    if (action === 'list') return list(session, signal)
    const selection = session.tasks
    const record = selection?.records.get(id)
    if (!selection || input.token !== selection.token || (action !== 'create' && !record)) return { status: 409 }
    if (action === 'highlight' || action === 'remove') return reorder(directory, input)
    if (!['detail', 'create', 'edit', 'delete', 'complete', 'reopen'].includes(action)) return { status: 400 }
    const create = action === 'create'
    const source = create ? input.source : id.split(':')[0]
    const payload = { action, id, revision: record?.revision }
    if (!create && (input.revision !== record.revision || input.source !== source)) return { status: 409 }
    if (create || action === 'edit') {
      if (typeof project !== 'string' || (project && !session.pages.has(project))
          || (source === 'work') !== (project === workProject)
          || !['title', 'due', 'text'].every(k => typeof input[k] === 'string')
          || !input.title.trim() || input.title.length > 500 || Buffer.byteLength(input.text) > 40000
          || input.due.length > 19 || (create && id !== undefined)) return { status: 400 }
      Object.assign(payload, { title: input.title, project, due: input.due, text: input.text, mine: input.mine === true })
      // Editing a title or due date must preserve the original OKF project
      // tag. An explicit reassignment to another project still takes effect.
      if (!create && projectMoves.get(record.project) === project) payload.project = record.project
    }
    if (action === 'delete') {
      if (input.confirm !== id) return { status: 400 }
      payload.confirm = id
    }
    const write = action !== 'detail'
    if (write) {
      if (writing || !selection.writable.includes(source) || record?.archived) return { status: 409 }
      // Consume once, before yielding. A timeout, duplicate submit or lost
      // response requires an explicit reload; never retry a native publisher.
      delete session.tasks
      payload.requestId = selection.token
      writing = true
    }
    try {
      const result = await sources[source](payload, write ? undefined : signal)
      if (result.conflict) return { status: 409 }
      if (result.referenced) return { status: 422 }
      if (!write) return { status: 200, result: { text: result.text, description: result.description } }
      if (action === 'delete') {
        if (result.deleted !== id) return { status: 503 }
        const order = priorities(directory)
        if (order?.ids.includes(id)) reorder(directory, { id, action: 'remove', version: order.revision })
      } else if (!key.test(result.saved) || !result.saved.startsWith(source + ':') || (!create && result.saved !== id)) {
        return { status: 503 }
      }
      return { status: 200, result: { saved: result.saved, deleted: result.deleted } }
    } finally {
      if (write) writing = false
    }
  }
}
