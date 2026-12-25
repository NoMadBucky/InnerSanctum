import { spawn } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync,
  renameSync, rmSync, statSync, unlinkSync, writeSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkPrivate } from './directory.mjs'

const chunk = 512 * 1024, limit = 32 * 1024 * 1024
const quota = 2 * 1024 ** 3
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const ffmpeg = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find(existsSync)

function validGPS(value) {
  return value && typeof value === 'object' &&
    Object.keys(value).every(k => ['latitude', 'longitude', 'altitude'].includes(k)) &&
    Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90 &&
    Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180 &&
    (!Object.hasOwn(value, 'altitude') ||
      (Number.isFinite(value.altitude) && value.altitude >= -12000 && value.altitude <= 100000))
}

// Write one small, fixed-layout EXIF APP1 segment on the normalized JPEG.
// Only the explicitly shared coordinates go in it. No client-supplied EXIF,
// filenames, device identifiers, timestamps or arbitrary strings survive.
function gpsSegment({ latitude, longitude, altitude }) {
  const count = altitude === undefined ? 5 : 7
  const gps = 26 // TIFF header + one root entry pointing to the GPS directory
  const values = gps + 2 + count * 12 + 4
  const tiff = Buffer.alloc(values + 48 + (count === 7 ? 8 : 0))
  tiff.write('II')
  tiff.writeUInt16LE(42, 2)
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(1, 8)
  function entry(at, key, type, length, value) {
    tiff.writeUInt16LE(key, at)
    tiff.writeUInt16LE(type, at + 2)
    tiff.writeUInt32LE(length, at + 4)
    tiff.writeUInt32LE(value, at + 8)
  }
  entry(10, 0x8825, 4, 1, gps)
  tiff.writeUInt16LE(count, gps)
  const tag = (key, type, length, value) => entry(gps + 2 + key * 12, key, type, length, value)
  const rational = (at, numerator, denominator) => {
    tiff.writeUInt32LE(numerator, at)
    tiff.writeUInt32LE(denominator, at + 4)
  }
  function coordinate(key, value, reference, at) {
    tag(key, 2, 2, reference.charCodeAt(0))
    tag(key + 1, 5, 3, at)
    const seconds = Math.round(Math.abs(value) * 3600 * 1e6)
    rational(at, Math.floor(seconds / 3.6e9), 1)
    rational(at + 8, Math.floor(seconds / 6e7) % 60, 1)
    rational(at + 16, seconds % 6e7, 1e6)
  }
  tag(0, 1, 4, 0x0302) // GPS version 2.3.0.0
  coordinate(1, latitude, latitude < 0 ? 'S' : 'N', values)
  coordinate(3, longitude, longitude < 0 ? 'W' : 'E', values + 24)
  if (altitude !== undefined) {
    tag(5, 1, 1, altitude < 0 ? 1 : 0)
    tag(6, 5, 1, values + 48)
    rational(values + 48, Math.round(Math.abs(altitude) * 100), 100)
  }
  const header = Buffer.from('ffe10000457869660000', 'hex')
  header.writeUInt16BE(tiff.length + 8, 2)
  return Buffer.concat([header, tiff])
}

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
  ) STRICT;
  CREATE TABLE IF NOT EXISTS removed_media (id TEXT PRIMARY KEY) STRICT;`)
  const find = db.prepare('SELECT * FROM family_media WHERE id=?')
  const removed = db.prepare('SELECT 1 FROM removed_media WHERE id=?')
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
  async function handle(input, { key, me, valid, admin, native = false }, res, reply) {
    const { action, id, as, before, kind, offset, size, data } = input
    const fields = (...keys) => Object.keys(input).length === keys.length + 2 && keys.every(k => Object.hasOwn(input, k))
    if (!valid()) return reply(401)
    if (as !== me) return reply(409)
    const known = native && before === 0 && fields('before', 'known') && Array.isArray(input.known) &&
      input.known.length <= 12 && input.known.every(id => typeof id === 'string' && idPattern.test(id))
    if (action === 'list' && (fields('before') || known) && Number.isSafeInteger(before) && before >= 0) {
      const entries = db.prepare('SELECT * FROM family_media WHERE seq<? ORDER BY seq DESC LIMIT 13')
        .all(before || Number.MAX_SAFE_INTEGER)
      // The IDs are permanent and a shared file is immutable. A foreground
      // poll over cellular usually needs neither disk reads nor thumbnails.
      if (known && input.known.length === Math.min(12, entries.length) &&
          input.known.every((id, i) => entries[i].id === id)) {
        return reply(200, { unchanged: true, more: entries.length > 12 })
      }
      return reply(200, { more: entries.length > 12, items: entries.slice(0, 12).map(entry => ({
        ...entry, removable: admin || entry.person === me, thumbnail: readFileSync(mediaPath(entry, true)).toString('base64'),
      })) })
    }
    if (typeof id !== 'string' || !idPattern.test(id)) return reply(400)
    const saved = find.get(id)
    if (native && action === 'resume' && fields('id', 'kind', 'size') && ['photo', 'video'].includes(kind) &&
        Number.isSafeInteger(size) && size > 0 && size <= limit) {
      if (removed.get(id)) return reply(404)
      if (saved) return saved.person === me && saved.kind === kind ? reply(200, { next: size }) : reply(409)
      const prior = pending.get(me)
      if (prior?.converting) return reply(409)
      // Only resume this login's still-open descriptor. A restart or new
      // login starts from the encrypted phone copy at byte zero.
      const same = prior && prior.key === key && prior.id === id && prior.kind === kind &&
        prior.size === size && prior.until > now()
      return reply(200, { next: same ? prior.offset : 0 })
    }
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
        // A disconnected sender may still be retrying the final part.
        // Never recreate an item removed after its first successful upload.
        try {
          db.exec('BEGIN')
          try {
            remove.run(id)
            db.prepare('INSERT INTO removed_media VALUES(?)').run(id)
            db.exec('COMMIT')
          } catch (error) { db.exec('ROLLBACK'); throw error }
        } catch (error) { renameSync(staged, path); throw error }
        rmSync(staged, { recursive: true })
        return reply(200)
      }
      // Reading a large video must not block chat or location updates.
      const media = await readFile(mediaPath(saved, false))
      if (!valid()) return reply(401)
      if (find.get(id)?.seq !== saved.seq) return reply(404)
      // Only a full download can carry the coordinates. The browser uses
      // this hint to warn before someone saves a tagged copy.
      if (saved.kind === 'photo' && media.readUInt16BE(2) === 0xffe1 && media.toString('ascii', 6, 10) === 'Exif') {
        res.setHeader('X-Photo-Location', 'included')
      }
      res.writeHead(200, { 'content-type': saved.kind === 'photo' ? 'image/jpeg' : 'video/mp4',
        'content-length': media.length, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
      return res.end(media)
    }
    const tagged = Object.hasOwn(input, 'cameraGPS')
    if (action !== 'part' || !fields('id', 'kind', 'offset', 'size', 'data', ...(tagged ? ['cameraGPS'] : [])) ||
        !['photo', 'video'].includes(kind) ||
        !Number.isSafeInteger(offset) || offset < 0 || offset % chunk || !Number.isSafeInteger(size) ||
        size <= offset || typeof data !== 'string') return reply(400)
    if (size > limit || data.length > Math.ceil(chunk / 3) * 4) return reply(413)
    if (tagged && (!native || kind !== 'photo' || size - offset > chunk || !validGPS(input.cameraGPS))) return reply(400)
    if (removed.get(id)) return reply(404)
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
      if (tagged && type !== 'jpeg_pipe') return reply(400)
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
    if (tagged && item.format !== 'jpeg_pipe') return reply(400)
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
      const segment = tagged ? gpsSegment(input.cameraGPS) : null
      const length = statSync(file).size + (segment?.length ?? 0), preview = statSync(thumb).size
      if (!length || !preview || length > limit || preview > 256 * 1024) return reply(413)
      if (segment) {
        const jpeg = await readFile(file)
        if (format(jpeg) !== 'jpeg_pipe') return reply(415)
        await writeFile(file, Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]))
        if (pending.get(me) !== item || !valid()) return reply(401)
      }
      if (space.get().used + length + preview > quota) return reply(507)
      const staged = join(root, `stage-${id}`)
      if (removed.get(id)) return reply(404)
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
