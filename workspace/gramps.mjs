import { responseJSON } from './response-json.mjs'
import { privateJSON } from './preferences.mjs'
import { loginPasswordItem } from './keychain.mjs'

const address = 'http://127.0.0.1:5055/'
export const verifiedTree = 'Verified Wisconsin'
const savedLogin = loginPasswordItem('local.innersanctum.workspace.gramps', 'verified-wisconsin')

function credentials({ username, password }) {
  if (typeof username !== 'string' || !username.trim() || username.length > 256
      || typeof password !== 'string' || !password || password.length > 1024) return null
  return { username: username.trim(), password }
}

// The server has already checked the grant. Never pass it to the reader.
export function genealogyRequest(input) {
  const fields = Object.keys(input).length
  if (fields === 2 && ['status', 'open'].includes(input.action)) return { action: input.action }
  if (fields === 3 && input.action === 'forget' && input.confirm === true) return { action: 'forget', confirm: true }
  const login = credentials(input)
  if (!login) return null
  if (fields === 3) return login
  return fields === 4 && input.remember === true ? { ...login, remember: true } : null
}

// Encode the two fields as one whitespace-free value for security(1)'s stdin.
// Only the Keychain protects it. Never include it in a result or diagnostic.
const encode = login => Buffer.from(JSON.stringify(login)).toString('base64url')
function decode(value) {
  const login = credentials(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')))
  if (!login || encode(login) !== value) throw new Error('Invalid saved sign-in')
  return login
}

// Read only the public application shell. Never forward a dashboard grant.
export async function grampsStatus(signal, get = fetch) {
  const response = await get(address, {
    redirect: 'error', credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
  })
  let html = ''
  if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) {
    for await (const chunk of response.body) {
      if (html.length + chunk.length > 65536) break
      html += Buffer.from(chunk).toString()
      if (html.includes('<gramps-js>')) return { address }
    }
  } else await response.body?.cancel()
  throw new Error('Gramps Web unavailable')
}

const limit = 5000
const text = (value, length = 120) => typeof value === 'string' ? value.trim().slice(0, length) : ''

function lifeEvent(event) {
  const date = text(event?.date, 64)
  return date ? { date, type: text(event.type, 32) } : null
}

// Resolve the private preference only against records visible to this sign-in.
// Return snapshot indices, never the configured identity or a Gramps handle.
function startingPeople(records, preference) {
  const key = s => text(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ')
  const given = key(preference?.given), surname = key(preference?.surname)
  const id = text(preference?.id, 40)
  const matches = []
  records.forEach(({ gramps_id, profile }, index) => {
    if (id) {
      if (gramps_id === id) matches.push(index)
      return
    }
    if (!given || !surname) return
    const begins = name => name === given || name.startsWith(given + ' ')
    const first = key(profile.name_given), last = key(profile.name_surname)
    if (first && last) {
      if (begins(first) && last === surname) matches.push(index)
      return
    }
    const display = key(profile.name_display)
    const [family, personal] = display.split(',').map(part => part.trim())
    if (personal !== undefined ? family === surname && begins(personal)
      : display.endsWith(' ' + surname) && begins(display.slice(0, -surname.length - 1))) matches.push(index)
  })
  return matches
}

// Gramps handles are useful for joining records on the Mac. Return only
// snapshot-local indices for family links and the separate display IDs.
function assemble(metadata, records, groups, checked) {
  const indexes = new Map()
  const people = records.map(({ handle, gramps_id, profile }, index) => {
    if (!text(handle) || indexes.has(handle) || !profile) throw new Error('Invalid person')
    indexes.set(handle, index)
    const name = text(profile.name_display) || [text(profile.name_given), text(profile.name_surname)].filter(Boolean).join(' ')
    return { name, id: text(gramps_id, 40), birth: lifeEvent(profile.birth), death: lifeEvent(profile.death) }
  })
  const visible = handles => [...new Set(handles.filter(handle => indexes.has(handle)).map(handle => indexes.get(handle)))]
  const families = groups.map(row => ({
    parents: visible([row.father_handle, row.mother_handle]),
    children: visible(row.child_ref_list.map(child => child.ref)),
  }))
  const { sources, citations } = metadata.object_counts
  return {
    checked, people, families, home: indexes.get(metadata.default_person) ?? null,
    sources: Number.isSafeInteger(sources) ? sources : null,
    citations: Number.isSafeInteger(citations) ? citations : null,
  }
}

// Both listeners share one reader. Only an explicit open reads the saved
// login. Every open authenticates afresh and checks the database again.
export function genealogySource({ transport = fetch, now = Date.now, directory, keychain = savedLogin } = {}) {
  let busy = false, next = 0
  async function read(input, job) {
    job.throwIfAborted()
    if (input.action === 'status') {
      try { return { saved: await keychain.has(job) } } catch { return { error: 'keychain' } }
    }
    const forget = input.action === 'forget' && input.confirm === true
    if (busy || (!forget && now() < next)) return { error: 'busy' }
    busy = true
    const signal = AbortSignal.any([job, AbortSignal.timeout(30_000)])
    const options = { credentials: 'omit', redirect: 'error', signal }
    try {
      if (forget) {
        try {
          await keychain.remove(signal)
          return { saved: false }
        } catch { return { error: 'keychain' } }
      }
      let login
      if (input.action === 'open') {
        try {
          const value = await keychain.read(signal)
          if (value === null) return { error: 'missing' }
          login = decode(value)
        } catch { return { error: 'keychain' } }
      } else {
        login = credentials(input)
        if (input.action || !login) return { error: 'invalid' }
      }
      signal.throwIfAborted()
      next = now() + 1000
      const auth = await transport(`${address}api/token/`, {
        ...options, method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(login),
      })
      if ([401, 403, 429].includes(auth.status)) {
        await auth.body?.cancel()
        return { error: auth.status === 429 ? 'busy' : 'login' }
      }
      const { access_token: token } = await responseJSON(auth, 32 * 1024)
      if (typeof token !== 'string' || !/^[A-Za-z0-9_.-]{1,16384}$/.test(token)) throw new Error('Invalid session')
      async function get(path, count) {
        signal.throwIfAborted()
        const response = await transport(`${address}api/${path}`, {
          ...options, method: 'GET', headers: { Authorization: `Bearer ${token}` },
        })
        const total = response.headers.get('X-Total-Count')
        const data = await responseJSON(response, 2 * 1024 * 1024)
        if (count !== undefined && total !== null && total !== String(count)) throw new Error('Tree changed during read')
        return data
      }
      const metadata = await get('metadata/')
      if (metadata.database?.name !== verifiedTree) return { error: 'tree' }
      const { people, families } = metadata.object_counts
      if (![people, families].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Missing counts')
      if (people > limit || families > limit) return { error: 'limit' }
      async function list(path, count) {
        const rows = []
        for (let page = 1; rows.length < count; page++) {
          const batch = await get(`${path}&page=${page}&pagesize=250`, count)
          if (!Array.isArray(batch) || batch.length !== Math.min(count - rows.length, 250)) {
            throw new Error('Tree changed during read')
          }
          rows.push(...batch)
        }
        return rows
      }
      const records = await list('people/?keys=handle,gramps_id,profile&profile=self', people)
      const groups = await list('families/?keys=father_handle,mother_handle,child_ref_list', families)
      signal.throwIfAborted()
      const tree = assemble(metadata, records, groups, now())
      const preference = directory && privateJSON(directory, 'genealogy-start.json', null, 1024)
      if (preference) tree.starts = startingPeople(records, preference)
      if (!input.action && input.remember === true) {
        // Save only after the entire verified snapshot passed validation.
        // A storage failure still allows this one authorized visit.
        try {
          if (await keychain.has(signal)) tree.save = 'exists'
          else {
            signal.throwIfAborted()
            await keychain.add(encode(login), signal)
            tree.save = 'saved'
          }
        } catch { tree.save = 'unconfirmed' }
        signal.throwIfAborted()
      }
      return tree
    } finally {
      busy = false
    }
  }
  read.supportsKeychain = true
  return read
}
