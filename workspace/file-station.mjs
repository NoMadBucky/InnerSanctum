import { randomUUID } from 'node:crypto'
import { studioPreview, studioExtension } from './studio-preview.mjs'

const pageSize = 48
export const downloadLimit = 32 * 1024 * 1024
const invalid = { error: 'invalid' }
const stale = { error: 'stale' }
const integer = n => Number.isSafeInteger(n) && n >= 0
const libraryPackage = /\.(?:photoslibrary|photolibrary|aplibrary|lrdata|lrlibrary|app|bundle)(?:\/|$)/i
const renderable = ref => !ref.folder && ref.bytes > 0 && ref.bytes <= downloadLimit && integer(ref.modified)
  && !!studioExtension(ref.name) && !libraryPackage.test(ref.path)

// Only a direct child of a previously listed directory can become a handle.
// DSM remains responsible for permissions, including at download time.
function entry(row, parent) {
  const name = row?.name
  if (typeof name !== 'string' || !name.trim() || name.length > 1024
      || /[/\\\x00-\x1f\x7f]/.test(name) || /^[.@#]/.test(name)
      || /^(?:OKF|SourceFiles|id_(?:rsa|ed25519|ecdsa)|credentials(?:\..*)?)$/i.test(name)
      || /\.(?:pem|key|p12|pfx|kdbx|keychain-db)$/i.test(name)
      || typeof row.isdir !== 'boolean' || (!parent && !row.isdir)
      || row.path !== `${parent}/${name}` || row.path.length > 4096
      || row.islink || row.issym || row.additional?.mount_point_type) return
  const bytes = row.additional?.size
  const modified = row.additional?.time?.mtime
  return {
    name, folder: row.isdir,
    bytes: !row.isdir && integer(bytes) ? bytes : undefined,
    modified: integer(modified) ? modified : undefined,
  }
}

export function fileStation(call) {
  const tabs = new WeakMap()
  const additional = ['size', 'time', 'mount_point_type']
  let downloading = false
  return async function files({ action, id, offset = 0, filter = '' }, tab, job) {
    if (!tabs.has(tab)) tabs.set(tab, new Map())
    const refs = tabs.get(tab)
    const ref = refs.get(id)
    if (id !== undefined && !ref) return stale
    const list = (method, params) => call('SYNO.FileStation.List', method, 2, params, job)
    if (action === 'download' || action === 'render') {
      if (!ref || ref.folder || !integer(ref.bytes) || !integer(ref.modified)) return invalid
      if (ref.bytes > downloadLimit) return { error: 'large' }
      if (action === 'render' && !renderable(ref)) return invalid
      if (downloading) return { error: 'busy' }
      downloading = true
      try {
        const path = [ref.path]
        const data = await list('getinfo', { path, additional })
        const fresh = data?.files?.length === 1 && entry(data.files[0], ref.parent)
        if (!fresh || fresh.folder || fresh.name !== ref.name || fresh.bytes !== ref.bytes
            || fresh.modified !== ref.modified) return stale
        job.throwIfAborted()
        const result = await call('SYNO.FileStation.Download', 'download', 2, { path, mode: 'download' }, job)
        job.throwIfAborted()
        if (result?.type !== 'application/octet-stream' || result.content?.length !== ref.bytes) return stale
        if (action === 'download') return result
        // A Studio request always returns a derivative or an error. Never
        // fall back to the original or expose DSM paths/attachment headers.
        try {
          const preview = await studioPreview(result.content, job, studioExtension(fresh.name))
          job.throwIfAborted()
          return { jpeg: preview.content.toString('base64'), meta: preview.meta }
        } catch {
          job.throwIfAborted()
          return { error: 'decode' }
        }
      } finally { downloading = false }
    }
    if (action !== 'list' || (ref && !ref.folder) || !integer(offset) || offset % pageSize
        || typeof filter !== 'string' || filter.length > 128 || /[/\\\x00-\x1f\x7f]/.test(filter)
        || (!ref && filter)) return invalid
    const page = { offset, limit: pageSize, sort_by: 'name', sort_direction: 'asc' }
    const data = ref
      ? await list('list', { ...page, folder_path: ref.path, additional, pattern: filter.trim() || undefined })
      : await list('list_share', { ...page, onlywritable: false })
    const rows = ref ? data?.files : data?.shares
    if (!Array.isArray(rows) || !integer(data.total) || data.offset !== offset) return { error: 'unsupported' }
    const parent = ref?.path ?? ''
    const items = []
    for (const row of rows.slice(0, pageSize)) {
      const item = entry(row, parent)
      if (!item) continue
      const key = randomUUID()
      if (refs.size >= 2048) refs.delete(refs.keys().next().value)
      const record = { ...item, path: row.path, parent }
      refs.set(key, record)
      items.push({
        ...item, id: key, renderable: renderable(record),
        downloadable: !item.folder && item.bytes <= downloadLimit && integer(item.modified),
      })
    }
    return { items, total: data.total, pageSize, more: offset + pageSize < data.total, skipped: rows.length - items.length }
  }
}
