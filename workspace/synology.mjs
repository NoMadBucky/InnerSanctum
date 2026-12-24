import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { parseEnv, promisify } from 'node:util'
import { downloadLimit, fileStation } from './file-station.mjs'
import { preferences } from './preferences.mjs'

const auth = 'SYNO.API.Auth'
const session = 'InnerSanctumPhotos'
const pageSize = 24
const cameraErrorLimit = 4096
const additional = ['thumbnail', 'resolution', 'tag', 'address', 'video_meta', 'orientation']
const groups = new Map([
  ['albums', ['Browse.Album', 2, 'album_id']],
  ['invited', ['Sharing.Misc', 2, 'passphrase']],
  ['folders', ['Browse.Folder', 1, 'folder_id']],
  ['people', ['Browse.Person', 1, 'person_id']],
  ['places', ['Browse.Geocoding', 1, 'geocoding_id']],
  ['tags', ['Browse.GeneralTag', 1, 'general_tag_id']],
  ['subjects', ['Browse.Concept', 1, 'concept_id']],
])
const views = new Set(['timeline', 'recent', 'search', ...groups.keys()])
const numeric = value => Number.isSafeInteger(value) && value >= 0
const text = value => typeof value === 'string' ? value.trim().slice(0, 1024) : ''
const invalid = { error: 'invalid' }

class Failure extends Error {}

// Output only: never put review keys in the tab's reference maps. A versioned
// tuple keeps exact strings separate and encodes missing metadata apart from 0.
function reviewFields(address, account) {
  return (...identity) => {
    const data = JSON.stringify(['InnerSanctum.synology.review.v1', address, account, ...identity])
    return { reviewKey: createHash('sha256').update(data).digest('hex') }
  }
}

// An HTTP shortcut is approved only for a literal Tailscale IP. Don't send
// sign-in details to a carrier network that happens to use the same range.
async function onlinePeer(ip) {
  const { stdout } = await promisify(execFile)('/usr/local/bin/tailscale', ['status', '--json'], {
    timeout: 5000, maxBuffer: 4_000_000, env: { HOME: homedir(), PATH: '/usr/bin:/bin' },
  })
  const { BackendState, Peer } = JSON.parse(stdout)
  if (BackendState === 'Running') {
    return Object.values(Peer).find(peer => peer.Online && peer.TailscaleIPs.includes(ip))?.ID
  }
}

// Read only this service's settings. Never load .env into process.env or
// forward its contents to child processes, browser settings or diagnostics.
function settings(file, address) {
  let fd
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1
        || (stat.mode & 0o077) || stat.size > 65536) return
    const {
      SYNOLOGY_DSM_URL: target, SYNOLOGY_DSM_ACCOUNT: account,
      SYNOLOGY_DSM_PASSWORD: password, SYNOLOGY_DSM_DEVICE_ID: device,
    } = parseEnv(readFileSync(fd, 'utf8'))
    if (target !== address || !account || !password) return
    return { account, password, device, version: `${stat.ino}:${stat.ctimeMs}` }
  } catch {
    return
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

async function receive(response, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new Failure('unavailable')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

// The NAS comes only from the saved DSM root. API names, methods, versions
// and form keys are chosen here. No arbitrary DSM request or redirect proxy.
function client(address, transport, peerFor) {
  const url = new URL('/webapi/entry.cgi', address)
  const closed = new AbortController()
  const refs = new WeakMap()
  let sid, token, peer, checking, checked = 0

  async function checkRoute() {
    if (url.protocol !== 'http:' || Date.now() - checked < 5000) return
    // Share a route check across concurrent thumbnails in the same batch.
    checking ??= peerFor(url.hostname).finally(() => { checking = undefined })
    const id = await checking.catch(() => null)
    if (!id || (peer && id !== peer)) throw new Failure('tailnet')
    peer = id
    checked = Date.now()
  }

  async function call(api, method, version, params, signal, bytesRequested) {
    await checkRoute()
    signal.throwIfAborted()
    const body = new URLSearchParams({ api, method, version })
    const headers = {}
    if (sid) headers.Cookie = `id=${sid}`
    if (token) headers['X-SYNO-TOKEN'] = token
    if (bytesRequested) {
      // Fetch adds Accept-Encoding: identity for Range. Adding it here
      // too sends a duplicate value to File Station.
      headers.Range = `bytes=${bytesRequested.from}-${bytesRequested.end - 1}`
    }
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) body.set(key, api === auth ? value : JSON.stringify(value))
    }
    const response = await transport(url.href, {
      method: 'POST', redirect: 'error', credentials: 'omit', body, headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Failure(response.status === 401 ? 'expired' : response.status === 403 ? 'permission' : 'unavailable')
    }
    if (api === 'SYNO.FileStation.Download'
        && /^application\/octet-stream(?:;|$)/i.test(response.headers.get('content-type'))
        && /^attachment(?:;|$)/i.test(response.headers.get('content-disposition'))) {
      if (bytesRequested) {
        const { from, end, size } = bytesRequested
        const range = response.headers.get('content-range')
        const length = response.headers.get('content-length')
        // DSM may ignore Range on POST. A 200 is a single forward stream;
        // an exact 206 is also usable. Never buffer an original in this mode.
        const full = from === 0 && response.status === 200 && range === null && length === String(size)
        const partial = response.status === 206 && range === `bytes ${from}-${end - 1}/${size}`
          && length === String(end - from)
        if ((full || partial) && !response.headers.has('content-encoding') && response.body) {
          return { body: response.body, partial }
        }
        await response.body?.cancel()
        throw new Failure('unavailable')
      }
      return { type: 'application/octet-stream', content: await receive(response, downloadLimit) }
    }
    // Only a small DSM error envelope can follow a range request here.
    // A file named or labelled as JSON is still an attachment.
    if (bytesRequested && (response.status !== 200 || response.headers.has('content-disposition')
        || response.headers.has('content-range') || response.headers.has('content-encoding')
        || Number(response.headers.get('content-length')) > cameraErrorLimit
        || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type')))) {
      await response.body?.cancel()
      throw new Failure('unavailable')
    }
    const image = api.endsWith('.Thumbnail')
    const bytes = await receive(response, bytesRequested ? cameraErrorLimit : (image ? 24 : 4) * 1024 * 1024)
    if (image && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { type: 'image/jpeg', content: bytes }
    }
    const result = JSON.parse(bytes.toString())
    if (result?.success !== true) {
      const code = result?.error?.code
      if (method === 'login') throw new Failure([403, 404].includes(code) ? 'otp' : 'login')
      if ([106, 107, 119].includes(code)) throw new Failure('expired')
      if (code === 105 || (api.startsWith('SYNO.FileStation.') && [403, 407].includes(code))) throw new Failure('permission')
      if (api.startsWith('SYNO.FileStation.') && code === 408) throw new Failure('stale')
      throw new Failure('unsupported')
    }
    if (image || api === 'SYNO.FileStation.Download') throw new Failure('unavailable')
    return result.data
  }

  async function login({ account, password, device, otp }) {
    // Finish the exchange even if the tab closes, so we can log out a late
    // session. Credentials are never cached or replayed after an error.
    const result = await call(auth, 'login', 6, {
      session, format: 'sid', enable_syno_token: 'yes', account, passwd: password, otp_code: otp || undefined,
      device_name: device && !otp ? 'Inner Sanctum' : undefined, device_id: device && !otp ? device : undefined,
    }, closed.signal)
    if (!text(result?.sid) || /[;\s]/.test(result.sid)) throw new Failure('login')
    sid = result.sid
    token = result.synotoken
  }

  async function logout() {
    closed.abort()
    if (sid) await call(auth, 'logout', 6, { session }, AbortSignal.timeout(6000))
  }

  const files = fileStation(call)
  async function read(input, tab, signal, station, review) {
    const job = AbortSignal.any([closed.signal, signal])
    if (station) return files(input, tab, job, review)
    const { action, view, space, id, offset = 0 } = input
    // Keep provider identifiers, share keys and thumbnail cache keys on the
    // Mac. A reconnect or a new tab starts with its own set of references.
    if (!refs.has(tab)) refs.set(tab, new Map())
    const records = refs.get(tab)
    function remember(record) {
      const key = randomUUID()
      if (records.size >= 2048) records.delete(records.keys().next().value)
      records.set(key, record)
      return key
    }
    const ref = records.get(id)
    if (id !== undefined && !ref) return { error: 'stale' }
    if (action === 'preview' || action === 'details') {
      if (!numeric(ref?.item)) return invalid
      if (action === 'preview') {
        if (!ref.thumbnail || !['sm', 'xl'].includes(input.size)) return invalid
        return call(ref.ns + 'Thumbnail', 'get', 2, {
          type: 'unit', size: input.size, id: ref.thumbnail.unit_id ?? ref.item,
          cache_key: ref.thumbnail.cache_key, passphrase: ref.passphrase,
        }, job)
      }
      const data = await call(ref.ns + 'Browse.Item', 'get_exif', 7,
        { id: [ref.item], passphrase: ref.passphrase }, job)
      return { fields: exifFields(data?.list?.find(item => item.id === ref.item)?.exif) }
    }
    const home = action === 'highlights'
    if ((home ? view !== 'timeline' || ref || offset !== 0 : action !== 'browse')
        || !views.has(view) || !['personal', 'shared'].includes(space)
        || !numeric(offset) || (ref && (ref.view !== view || ref.space !== space))
        || (space === 'shared' && ['albums', 'invited'].includes(view))) return invalid
    const ns = space === 'personal' ? 'SYNO.Foto.' : 'SYNO.FotoTeam.'
    const page = { offset, limit: pageSize + 1 }
    const query = (suffix, method, version, params) => call(ns + suffix, method, version, params, job)
    let more = false
    function rows(data) {
      if (!Array.isArray(data?.list)) throw new Failure('unsupported')
      if (data.list.length > pageSize) more = true
      return data.list.slice(0, pageSize)
    }
    const collections = []
    if (groups.has(view) && (!ref || view === 'folders')) {
      const [suffix, version, key] = groups.get(view)
      const data = await query(suffix, view === 'invited' ? 'list_shared_with_me_album' : 'list',
        version, { ...page, id: view === 'folders' ? ref?.filter.folder_id ?? 0 : undefined })
      for (const row of rows(data)) {
        const passphrase = view === 'invited' && text(row.passphrase)
        if (!passphrase && !numeric(row.id)) continue
        const filter = passphrase ? { passphrase } : { [view === 'invited' ? 'album_id' : key]: row.id }
        collections.push({
          id: remember({ space, view, filter }), name: text(row.name) || 'Unnamed',
          count: numeric(row.item_count) ? row.item_count : undefined,
          kind: view === 'albums' ? text(row.type) : '',
        })
      }
      if (!ref) return { collections, items: [], more, pageSize }
    }
    const params = home ? { offset: 0, limit: 3, additional: ['thumbnail'] } : { ...page, additional }
    let data, total
    if (view === 'search') {
      const keyword = text(input.query)
      if (!keyword) return invalid
      data = await query('Search.Search', 'list_item', 7, { ...params, keyword })
    } else if (view === 'recent') {
      data = await query('Browse.RecentlyAdded', 'list', 6, params)
    } else {
      data = await query('Browse.Item', 'list', ref?.filter.album_id != null || ref?.filter.passphrase ? 1 : 7,
        { ...params, sort_by: 'takentime', sort_direction: 'desc', ...ref?.filter })
      if (view === 'timeline') {
        try {
          const result = await query('Browse.Item', 'count', 1, {})
          if (numeric(result?.count)) total = result.count
        } catch (error) {
          if (error.message === 'expired' || job.aborted) throw error
          // A missing count should not hide a page the account can read.
        }
      }
    }
    const timelineReview = action === 'browse' && view === 'timeline' ? review : undefined
    const items = rows(data).slice(0, params.limit).filter(row => numeric(row.id)).map(row => {
      const { thumbnail, resolution, tag, address } = row.additional ?? {}
      const id = remember({ ns, item: row.id, thumbnail, passphrase: ref?.filter.passphrase })
      if (home) return { id, preview: !!thumbnail }
      const time = numeric(row.time) ? row.time : undefined
      const bytes = numeric(row.filesize) ? row.filesize : undefined
      const cache = thumbnail?.cache_key
      return {
        id, name: text(row.filename) || 'Untitled', kind: text(row.type), preview: !!thumbnail, time, bytes,
        dimensions: numeric(resolution?.width) && numeric(resolution.height) ? `${resolution.width} × ${resolution.height}` : '',
        tags: Array.isArray(tag) ? tag.map(t => text(t?.name)).filter(Boolean) : [],
        location: [address?.city, address?.state, address?.country].map(text).filter(Boolean).join(', '),
        ...timelineReview?.('photos.item', space, row.id, typeof row.filename === 'string' ? row.filename : null,
          time, bytes, typeof cache === 'string' || numeric(cache) ? cache : null),
      }
    })
    return { collections, items, more, pageSize, total, ...timelineReview?.('photos.space', space) }
  }
  return { address, key: randomUUID(), login, logout, read, closed: closed.signal }
}

function exifFields(exif) {
  const fields = []
  for (const [key, value] of Object.entries(exif ?? {})) {
    const label = key.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
    if (/^(?:camera|make|model|lens|focal_length|exposure_time|aperture|iso|f_number|latitude|longitude|altitude|flash|date_time_original|orientation|white_balance|exposure_bias)(?:_model|_make)?$/.test(label)
        && (text(value) || Number.isFinite(value))) fields.push([label.replaceAll('_', ' '), String(value).slice(0, 256)])
  }
  return fields
}

// A single owner connects a DSM account for both dashboard listeners. Only
// the DSM session lives in memory. A dashboard grant is checked on every read.
export function synologySource(directory, { file, transport = fetch, peerFor = onlinePeer }) {
  let current, connecting = false, paused
  const tabs = new Set()
  function attach(tab) {
    if (!current || tabs.has(tab)) return
    tabs.add(tab)
    tab.controller.signal.addEventListener('abort', () => {
      tabs.delete(tab)
      if (!tabs.size) retire()?.catch(() => {})
    }, { once: true, signal: current.closed })
  }
  function configuration() {
    const nas = preferences(directory)?.nas
    const address = nas && new URL(nas).pathname === '/' ? nas : ''
    const credentials = address && settings(file, address)
    if (current && (current.address !== address || current.version !== credentials?.version)) {
      retire().catch(() => {})
    }
    return { address, credentials }
  }
  function retire() {
    const old = current
    current = undefined
    tabs.clear()
    return old?.logout()
  }
  async function run(input, tab, signal, station) {
    signal.throwIfAborted()
    const { address, credentials } = configuration()
    const status = () => {
      attach(tab)
      return { address, configured: !!credentials, connection: current?.key ?? '', paused }
    }
    const { action } = input
    if (action === 'status') return status()
    if (!credentials) return { error: 'setup' }
    if (action === 'connect') {
      if (connecting || current) return { error: 'busy' }
      if (input.address !== address) return { error: 'changed' }
      if (input.automatic && paused) return { error: paused }
      if (input.otp !== undefined && (typeof input.otp !== 'string' || input.otp.length > 32)) return invalid
      connecting = true
      const next = client(address, transport, peerFor)
      try {
        await next.login({ ...credentials, otp: input.otp })
        if (configuration().credentials?.version !== credentials.version || signal.aborted) {
          await next.logout()
          return { error: 'changed' }
        }
        next.version = credentials.version
        current = next
        paused = undefined
        return status()
      } catch (error) {
        // Do not replay a failed login on every Home visit or tab resume.
        paused = error instanceof Failure ? error.message : 'unavailable'
        throw error
      } finally { connecting = false }
    }
    if (!current || input.connection !== current.key) return { error: 'changed' }
    if (action === 'disconnect') {
      paused = 'ended'
      try { await retire() } catch { return { error: 'logout' } }
      return status()
    }
    attach(tab)
    const active = current
    try {
      const review = input.review === true ? reviewFields(address, credentials.account) : undefined
      const response = await active.read(input, tab, signal, station, review)
      configuration()
      return active === current ? response : { error: 'changed' }
    } catch (error) {
      if (current !== active) return { error: 'changed' }
      if (error instanceof Failure && error.message === 'expired') retire().catch(() => {})
      throw error
    }
  }
  async function request(input, tab, signal, station = false) {
    try { return await run(input, tab, signal, station) }
    catch (error) { return { error: error instanceof Failure ? error.message : 'unavailable' } }
  }
  // A dashboard keepalive may check an already attached tab. This never
  // signs in, reads credentials, contacts DSM or extends a connection.
  const connection = tab => tabs.has(tab) ? current?.key : undefined
  return { changed() { configuration() }, request, connection }
}
