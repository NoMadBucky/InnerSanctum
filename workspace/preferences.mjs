import { randomUUID } from 'node:crypto'
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

// Shortcuts accept private addresses without login material. The Photos
// reader separately requires a matching DSM root in the Mac's configuration.
function nasAddress(value) {
  if (value === '') return ''
  if (typeof value !== 'string' || value.length > 512 || /[\s\\@?#]/.test(value)) return null
  let url
  try { url = new URL(value) } catch { return null }
  if (url.username || url.password || url.href.length > 512) return null
  const host = url.hostname
  const [a, b] = host.split('.').map(Number)
  const ipv4 = /^\d+\.\d+\.\d+\.\d+$/.test(host)
  const tailnetIP = ipv4 && a === 100 && b >= 64 && b < 128
  // HTTP is eligible only for a literal Tailscale IPv4 address at the root.
  // A shared address range alone cannot establish membership in this tailnet.
  if (url.protocol === 'http:') {
    return tailnetIP && (value === url.origin || value === url.origin + '/') ? url.href : null
  }
  if (url.protocol !== 'https:') return null
  const lanName = /^(?!localhost$)[a-z\d][a-z\d-]*$/.test(host)
    || /^(?:[a-z\d][a-z\d-]*\.)+(?:local|lan|home\.arpa|ts\.net)$/.test(host)
  const privateIP = ipv4 && (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || tailnetIP)
  return lanName || privateIP || /^\[f[cd][\da-f]{2}:/.test(host) ? url.href : null
}

export function validDay(value) {
  return value === '' || (typeof value === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value)
}

function validArea(area) {
  return typeof area?.id === 'string' && /^[a-f0-9-]{36}$/.test(area.id)
    && typeof area.name === 'string' && area.name.trim() && area.name.length <= 100
    && typeof area.note === 'string' && area.note.length <= 1000
    && (area.highlight === undefined || typeof area.highlight === 'boolean')
    && (area.terms === undefined || (typeof area.terms === 'string' && area.terms.length <= 400))
    && (area.revisit === undefined || validDay(area.revisit))
    && typeof area.paused === 'boolean'
    && Array.isArray(area.projects) && area.projects.length <= 40
    && area.projects.every(alias => typeof alias === 'string' && /^[a-z0-9-]{1,64}$/.test(alias))
}

// Both passkey origins belong to one owner. Keep these settings separate from
// credentials, source checkouts and the owner's knowledge stores.
export function privateFile(directory, filename, limit = 2_000_000) {
  let fd
  try {
    const parent = lstatSync(directory)
    if (!parent.isDirectory() || parent.uid !== process.getuid() || (parent.mode & 0o077)) return null
    fd = openSync(join(directory, filename), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const info = fstatSync(fd)
    if (!info.isFile() || info.nlink !== 1 || info.uid !== process.getuid()
        || (info.mode & 0o077) || info.size > limit) return null
    return readFileSync(fd)
  } catch (error) {
    if (error.code === 'ENOENT' && fd === undefined) return undefined
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
  // Keep a damaged or unsafe file intact. The rest of the library still works.
  return null
}

export function privateJSON(directory, filename, initial = null, limit) {
  const bytes = privateFile(directory, filename, limit)
  if (bytes === undefined) return initial
  if (bytes === null) return null
  try { return JSON.parse(bytes.toString('utf8')) } catch { return null }
}

export function savePrivateJSON(directory, filename, settings) {
  const temporary = join(directory, `.${filename}-${randomUUID()}`)
  try {
    writeFileSync(temporary, JSON.stringify(settings), { flag: 'wx', mode: 0o600, flush: true })
    renameSync(temporary, join(directory, filename))
  } finally {
    rmSync(temporary, { force: true })
  }
}

export function preferences(directory) {
  const { revision, areas, nas } = privateJSON(directory, 'preferences.json', { revision: 0, areas: [], nas: '' }) ?? {}
  if (Number.isSafeInteger(revision) && revision >= 0 && typeof nas === 'string' && nasAddress(nas) === nas
      && Array.isArray(areas) && areas.length <= 100 && areas.every(validArea)) {
    return { revision, areas, nas }
  }
  return null
}

// Read, compare and replace synchronously in the single workspace process so a
// second tab (including one on the other listener) cannot overwrite newer edits.
export function updatePreferences(directory, input, aliases, { confirmedHTTP } = {}) {
  const settings = preferences(directory)
  if (!settings) return { status: 503 }
  if (input.revision !== settings.revision) return { status: 409 }
  const { areas } = settings
  if (input.action === 'nas') {
    const nas = nasAddress(input.nas)
    if (nas === null) return { status: 400 }
    // Only a local operator can supply confirmedHTTP, separately from the
    // request body. The stored URL pins the exception to that IP and port.
    // Replacing or removing the shortcut also removes its HTTP approval.
    if (nas.startsWith('http:') && nas !== (confirmedHTTP ?? settings.nas)) return { status: 400 }
    settings.nas = nas
  } else if (input.action === 'area') {
    const { id, name, note, projects, paused } = input.area ?? {}
    const area = { id: id ?? randomUUID(), name, note, projects, paused }
    const previous = areas.find(item => item.id === id)
    for (const key of ['highlight', 'terms', 'revisit']) {
      if (input.area?.[key] !== undefined) area[key] = input.area[key]
      else if (previous?.[key] !== undefined) area[key] = previous[key]
    }
    if (!validArea(area) || !projects.every(alias => aliases.has(alias))) return { status: 400 }
    area.name = name.trim()
    area.note = note.trim()
    area.projects = [...new Set(projects)]
    if (id == null) {
      if (areas.length >= 100) return { status: 422 }
      areas.unshift(area)
    } else {
      const index = areas.findIndex(item => item.id === id)
      if (index < 0) return { status: 400 }
      areas[index] = area
    }
  } else if (input.action === 'move') {
    const from = areas.findIndex(area => area.id === input.id)
    const to = areas.findIndex(area => area.id === input.target)
    if (from < 0 || to < 0 || areas[from].paused || areas[to].paused) return { status: 400 }
    ;[areas[from], areas[to]] = [areas[to], areas[from]]
  } else if (input.action === 'remove') {
    const index = areas.findIndex(item => item.id === input.id)
    if (index < 0) return { status: 400 }
    areas.splice(index, 1)
  } else return { status: 400 }

  settings.revision++
  savePrivateJSON(directory, 'preferences.json', settings)
  return { status: 200, settings }
}
