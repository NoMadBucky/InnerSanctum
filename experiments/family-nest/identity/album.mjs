import { spawn } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync,
  renameSync, rmSync, statSync, unlinkSync, writeSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkPrivate } from './directory.mjs'

const chunk = 512 * 1024, limit = 32 * 1024 * 1024
const quota = 2 * 1024 ** 3
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const ffmpeg = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find(existsSync)

// Never serve the bytes supplied by a client. Accept a small set of
// containers, give the decoder only the open descriptor, and re-encode
// pixels/audio. No filenames, sidecar files, playlists or remote inputs.
function format(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg_pipe'
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png_pipe'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp_pipe'
  if (bytes.toString('ascii', 4, 8) === 'ftyp') return 'mov'
  if (bytes.subarray(0, 4).toString('hex') === '1a45dfa3') return 'matroska'
}

function convert(upload, folder) {
  const video = upload.kind === 'video'
  const map = ['-map', '0:V:0', '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1']
  const scale = size => `scale=w='min(${size},iw)':h='min(${size},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`
  const photo = ['-frames:v', '1', '-c:v', 'mjpeg', '-q:v', '3', '-update', '1']
  const movie = ['-map', '0:a:0?', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast',
    '-threads', '2', '-crf', '23', '-fpsmax', '30', '-c:a', 'aac', '-ac', '2', '-b:a', '128k',
    '-movflags', '+faststart', '-fs', String(limit + 65536)]
  const args = ['-nostdin', '-v', 'error', '-xerror', '-max_alloc', '268435456', '-threads', '2',
    '-max_pixels', '52000000', '-protocol_whitelist', 'fd', '-f', upload.format, '-i', 'fd:',
    ...map, '-vf', scale(video ? 1280 : 2560), ...(video ? movie : photo), video ? 'share.mp4' : 'share.jpg',
    ...map, '-vf', scale(320), ...photo, 'small.jpg']
  return new Promise(resolve => {
    const task = spawn(ffmpeg, args, { cwd: folder, stdio: [upload.fd, 'ignore', 'ignore'],
      timeout: 26000, killSignal: 'SIGKILL', env: { PATH: '/usr/bin:/bin' } })
    task.once('error', () => resolve(false))
    task.once('close', code => resolve(code === 0))
  })
}

export function familyAlbum(folder, db, now) {
  const root = join(folder, 'album')
  db.exec(`CREATE TABLE IF NOT EXISTS family_media (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, person TEXT NOT NULL,
    sent INTEGER NOT NULL, kind TEXT NOT NULL, bytes INTEGER NOT NULL
  ) STRICT`)
  const find = db.prepare('SELECT * FROM family_media WHERE id=?')
  const space = db.prepare('SELECT COALESCE(SUM(bytes),0) AS used FROM family_media')
  const remove = db.prepare('DELETE FROM family_media WHERE id=?')
  const pending = new Map()
  if (existsSync(root)) {
    checkPrivate(root, true)
    for (const name of readdirSync(root)) {
      if (/^work-[\w-]{6}$/.test(name)) rmSync(join(root, name), { recursive: true, force: true })
      if (name.startsWith('incoming-') && idPattern.test(name.slice(9))) unlinkSync(join(root, name))
      // A process exit can fall between a directory rename and the SQLite
      // commit. A row means the album must keep this normalized copy.
      if (name.startsWith('stage-') && idPattern.test(name.slice(6))) {
        const id = name.slice(6), staged = join(root, name)
        checkPrivate(staged, true)
        if (existsSync(join(root, id))) throw Error('Conflicting private album copies')
        if (find.get(id)) renameSync(staged, join(root, id))
        else rmSync(staged, { recursive: true })
      }
    }
  }
  function discard(item) {
    if (pending.get(item.person) !== item) return
    pending.delete(item.person)
    closeSync(item.fd)
  }
  const sweep = setInterval(() => {
    for (const item of pending.values()) if (!item.converting && (item.until <= now() || !item.valid())) discard(item)
  }, 15000).unref()
  function mediaPath(entry, thumbnail) {
    const path = join(root, entry.id, thumbnail ? 'small.jpg' : entry.kind === 'photo' ? 'share.jpg' : 'share.mp4')
    checkPrivate(root, true)
    checkPrivate(join(root, entry.id), true)
    checkPrivate(path)
    if (statSync(path).size > (thumbnail ? 256 * 1024 : limit)) throw Error('Invalid media size')
    return path
  }
  async function handle(input, { key, me, valid, admin }, res, reply) {
    const { action, id, as, before, kind, offset, size, data } = input
    const fields = (...keys) => Object.keys(input).length === keys.length + 2 && keys.every(k => Object.hasOwn(input, k))
    if (!valid()) return reply(401)
    if (as !== me) return reply(409)
    if (action === 'list' && fields('before') && Number.isSafeInteger(before) && before >= 0) {
      const entries = db.prepare('SELECT * FROM family_media WHERE seq<? ORDER BY seq DESC LIMIT 13')
        .all(before || Number.MAX_SAFE_INTEGER)
      return reply(200, { more: entries.length > 12, items: entries.slice(0, 12).map(entry => ({
        ...entry, removable: admin || entry.person === me, thumbnail: readFileSync(mediaPath(entry, true)).toString('base64'),
      })) })
    }
    if (typeof id !== 'string' || !idPattern.test(id)) return reply(400)
    const saved = find.get(id)
    if ((action === 'get' || action === 'remove') && fields('id')) {
      if (!saved) return reply(404)
      if (action === 'remove') {
        if (!admin && saved.person !== me) return reply(403)
        checkPrivate(root, true)
        // Make a failed removal retryable. Never delete the database row
        // before its private files have been moved out of the serving path.
        const path = join(root, id)
        const staged = join(root, `stage-${id}`)
        checkPrivate(path, true)
        renameSync(path, staged)
        try { remove.run(id) }
        catch (error) { renameSync(staged, path); throw error }
        rmSync(staged, { recursive: true })
        return reply(200)
      }
      // Reading a large video must not block chat or location updates.
      const media = await readFile(mediaPath(saved, false))
      if (!valid()) return reply(401)
      if (find.get(id)?.seq !== saved.seq) return reply(404)
      res.writeHead(200, { 'content-type': saved.kind === 'photo' ? 'image/jpeg' : 'video/mp4',
        'content-length': media.length, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
      return res.end(media)
    }
    if (action !== 'part' || !fields('id', 'kind', 'offset', 'size', 'data') || !['photo', 'video'].includes(kind) ||
        !Number.isSafeInteger(offset) || offset < 0 || offset % chunk || !Number.isSafeInteger(size) ||
        size <= offset || typeof data !== 'string') return reply(400)
    if (size > limit || data.length > Math.ceil(chunk / 3) * 4) return reply(413)
    if (saved) {
      if (saved.person !== me || saved.kind !== kind) return reply(409)
      return reply(200, { next: size })
    }
    const bytes = Buffer.from(data, 'base64')
    if (bytes.length !== Math.min(size - offset, chunk) || bytes.toString('base64') !== data) return reply(400)
    let item = pending.get(me)
    if (item?.converting) return reply(409)
    if (offset === 0) {
      if (!ffmpeg) return reply(503)
      const type = format(bytes)
      if (!type || (kind === 'video' && !['mov', 'matroska'].includes(type))) return reply(415)
      if (space.get().used >= quota) return reply(507)
      if (item) discard(item)
      if (!existsSync(root)) mkdirSync(root, { mode: 0o700 })
      checkPrivate(root, true)
      // Unlink immediately. A crash or abandoned upload cannot leave an
      // original file containing EXIF or QuickTime location metadata.
      const path = join(root, `incoming-${id}`)
      const fd = openSync(path, 'wx+', 0o600)
      try { unlinkSync(path) } catch (error) { closeSync(fd); throw error }
      item = { fd, key, valid, person: me, id, size, kind, format: type, offset: 0, until: now() + 120 }
      pending.set(me, item)
    }
    if (!item || item.key !== key || item.id !== id || item.size !== size || item.kind !== kind ||
        item.offset !== offset || item.until <= now()) return reply(409)
    item.until = now() + 120
    if (writeSync(item.fd, bytes, 0, bytes.length, offset) !== bytes.length) return reply(503)
    item.offset += bytes.length
    if (item.offset < size) return reply(200, { next: item.offset })
    const work = mkdtempSync(join(root, 'work-'))
    item.converting = true
    try {
      if (!await convert(item, work)) return reply(415)
      if (pending.get(me) !== item || !valid()) return reply(401)
      const file = join(work, kind === 'photo' ? 'share.jpg' : 'share.mp4')
      const thumb = join(work, 'small.jpg')
      if (!existsSync(file) || !existsSync(thumb)) return reply(415)
      const length = statSync(file).size, preview = statSync(thumb).size
      if (!length || !preview || length > limit || preview > 256 * 1024) return reply(413)
      if (space.get().used + length + preview > quota) return reply(507)
      const staged = join(root, `stage-${id}`)
      if (find.get(id) || existsSync(join(root, id)) || existsSync(staged)) return reply(409)
      chmodSync(file, 0o600)
      chmodSync(thumb, 0o600)
      renameSync(work, staged)
      try {
        db.prepare('INSERT INTO family_media(id,person,sent,kind,bytes) VALUES(?,?,?,?,?)')
          .run(id, me, now(), kind, length + preview)
        renameSync(staged, join(root, id))
      } catch (error) {
        remove.run(id)
        rmSync(staged, { recursive: true, force: true })
        throw error
      }
      return reply(200, { next: size })
    } finally {
      discard(item)
      rmSync(work, { recursive: true, force: true })
    }
  }
  return { handle, close() { clearInterval(sweep); for (const item of pending.values()) discard(item) } }
}
