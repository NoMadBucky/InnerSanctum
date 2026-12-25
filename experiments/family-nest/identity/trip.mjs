import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { closeSync, existsSync, openSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { conditionsReader, waveCells } from './conditions.mjs'
import { tripChat } from './chat.mjs'
import { familyLocations } from './locations.mjs'
import { familyAlbum } from './album.mjs'
import { checkPrivate, people } from './directory.mjs'
import { body, googleProof } from './service.mjs'

const origin = 'https://familynest.lounge.fyi'
const redirect = `${origin}/blonien/callback`
const sessionName = '__Host-nest-trip'
const attemptName = '__Host-nest-login'
const lifetime = 12 * 3600
const random = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('base64url')
const role = person => person === 'barry' ? 'admin' : 'member'
const exact = (input, fields) => Object.keys(input).length === fields.length && fields.every(f => Object.hasOwn(input, f))

function cookie(name, value, seconds) {
  const policy = name === attemptName ? 'Lax' : 'Strict'
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${policy}; Max-Age=${seconds}`
}

function readCookie(req, name) {
  const values = (req.headers.cookie || '').split(/;\s*/).filter(c => c.startsWith(`${name}=`))
  const value = values[0]?.slice(name.length + 1)
  return values.length === 1 && /^[\w-]{43}$/.test(value) ? value : ''
}

async function exchange(params) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams(params), redirect: 'error', signal: AbortSignal.timeout(10_000),
  })
  return response.ok && (await response.json()).id_token
}

function privateJSON(path) {
  checkPrivate(path, false)
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { throw new Error('Invalid private trip file') }
}

// One reviewed, receipt-free PDF. Never take a filename from the browser
// or include the file in the periodically refreshed session response.
function passDownload(folder, book, db) {
  if (!book || !Number.isSafeInteger(book.planId) || !book.confirmation ||
      !validDay(book.day) || !/^[a-f0-9]{64}$/.test(book.sha256)) return
  const path = join(folder, 'passes.pdf')
  const match = db.prepare(`SELECT id FROM plan WHERE id=? AND kind='Reservation' AND day=? AND confirmation=?`)
  const registered = () => match.get(book.planId, book.day, book.confirmation)?.id
  function read() {
    try {
      checkPrivate(path, false)
      if (statSync(path).size > 8 * 1024 * 1024) return
      const bytes = readFileSync(path)
      if (bytes.toString('ascii', 0, 5) === '%PDF-' &&
          createHash('sha256').update(bytes).digest('hex') === book.sha256) return bytes
    } catch { /* A missing attachment should not disable the itinerary. */ }
  }
  const available = Boolean(read())
  return { registered, attached: () => available ? registered() : undefined, read }
}

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(+date) && date.toISOString().startsWith(value)
}

// The private itinerary uses local airport dates with explicit UTC offsets.
// Keep the last travel day even when it falls after the vacation ends.
export function lastTravelDay(trip) {
  if (!validDay(trip.start) || !validDay(trip.end) || trip.end < trip.start ||
      !trip.family || !trip.destination || !trip.zone) throw new Error('Invalid trip')
  new Intl.DateTimeFormat('en', { timeZone: trip.zone })
  let last = trip.end
  let previous = 0
  for (const { legs } of trip.flights.journeys) {
    if (!legs.length) throw new Error('Empty journey')
    for (const leg of legs) {
      for (const [code, at] of [[leg.from, leg.departs], [leg.to, leg.arrives]]) {
        const airport = trip.airports[code]
        const date = new Date(at)
        if (!airport?.zone || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00[+-]\d\d:\d\d$/.test(at) ||
            !(+date > previous) || at.slice(0, 10) < trip.start ||
            date.toLocaleString('sv-SE', { timeZone: airport.zone }) !== at.slice(0, 19).replace('T', ' ')) {
          throw new Error('Check flight order, airport and local time')
        }
        previous = +date
        if (at.slice(0, 10) > last) last = at.slice(0, 10)
      }
    }
  }
  if (Date.parse(last) - Date.parse(trip.start) > 90 * 86400_000) throw new Error('Trip is too long')
  return last
}

function openPlans(path, initialPlans, first, last) {
  if (!existsSync(path)) closeSync(openSync(path, 'wx', 0o600))
  checkPrivate(path, false)
  const db = new DatabaseSync(path)
  if (db.prepare('PRAGMA user_version').get().user_version === 1) return db
  try {
    db.exec(`BEGIN;
    CREATE TABLE plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT, version INTEGER NOT NULL DEFAULT 1,
      day TEXT NOT NULL, time TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
      place TEXT NOT NULL, confirmation TEXT NOT NULL, notes TEXT NOT NULL
    ) STRICT;
    CREATE TABLE checkin (
      person TEXT PRIMARY KEY, message TEXT NOT NULL, updated INTEGER NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    `)
    for (const plan of initialPlans) {
      if (savePlan(db, { ...plan, id: 0, version: 0 }, first, last) !== 200) throw new Error('Invalid initial plan')
    }
    db.exec('PRAGMA user_version=1; COMMIT')
  } catch (error) {
    db.close()
    throw error
  }
  return db
}

const planFields = ['day', 'time', 'kind', 'title', 'place', 'confirmation', 'notes']
function savePlan(db, input, first, last) {
  const booking = ['Pending', 'Reservation'].includes(input.kind)
  if (!exact(input, ['id', 'version', ...planFields]) || !Number.isSafeInteger(input.id) ||
      !Number.isSafeInteger(input.version) || !planFields.every(f => typeof input[f] === 'string') ||
      (input.day ? !validDay(input.day) || input.day < first || input.day > last : !booking || input.time) ||
      (input.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) ||
      (!booking && !['Plan', 'Meetup'].includes(input.kind)) ||
      !input.title.trim() || input.title.length > 100 || input.place.length > 200 ||
      input.notes.length > 1500 || input.confirmation.length > 80 ||
      (!booking && input.confirmation)) return 400
  const values = planFields.map(field => input[field].trim())
  if (input.id === 0 && input.version === 0) {
    db.prepare('INSERT INTO plan(day,time,kind,title,place,confirmation,notes) VALUES(?,?,?,?,?,?,?)').run(...values)
    return 200
  }
  const update = db.prepare(`UPDATE plan SET version=version+1,day=?,time=?,kind=?,title=?,place=?,confirmation=?,notes=?
    WHERE id=? AND version=?`)
  return update.run(...values, input.id, input.version).changes ? 200 : 409
}

function deletePlan(db, input, person) {
  if (role(person) !== 'admin') return 403
  if (!exact(input, ['id', 'version']) || !Number.isSafeInteger(input.id) ||
      !Number.isSafeInteger(input.version)) return 400
  return db.prepare('DELETE FROM plan WHERE id=? AND version=?').run(input.id, input.version).changes ? 200 : 409
}

// A phone can reconnect after a lost reply, a new login or a service restart.
// Commit each change and its receipt together. Never replay a create, or apply
// an edit against a different version, even if the original row is now gone.
function nativePlanner(db, first, last) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS native_trip (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), id TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS native_plan_receipt (
      account TEXT NOT NULL, nonce TEXT NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY(account, nonce)
    ) STRICT;
  `)
  db.prepare('INSERT OR IGNORE INTO native_trip VALUES(1,?)').run(randomUUID())
  const tripID = db.prepare('SELECT id FROM native_trip').get().id
  const prior = db.prepare('SELECT digest FROM native_plan_receipt WHERE account=? AND nonce=?')
  const remember = db.prepare('INSERT INTO native_plan_receipt VALUES(?,?,?)')
  function apply(input, profile) {
    const action = Object.hasOwn(input, 'plan') ? 'plan' : 'delete'
    const row = input[action], { nonce } = input
    if (!exact(input, [action, 'nonce']) || typeof nonce !== 'string' || !/^[\w-]{16,64}$/.test(nonce) ||
        !row || typeof row !== 'object' || Array.isArray(row)) return 400
    const fingerprint = digest(JSON.stringify([action, Object.keys(row).sort().map(k => [k, row[k]])]))
    const receipt = prior.get(profile.account, nonce)
    if (receipt) return receipt.digest === fingerprint ? 200 : 409
    db.exec('BEGIN')
    try {
      const status = action === 'plan' ? savePlan(db, row, first, last) : deletePlan(db, row, profile.person)
      if (status === 200) remember.run(profile.account, nonce, fingerprint)
      db.exec(status === 200 ? 'COMMIT' : 'ROLLBACK')
      return status
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return { tripID, apply }
}

export function openTrip(folder, directory, iosClient, options = {}) {
  checkPrivate(folder, true)
  const { rosterDigest, trip, terrain, passBook, initialPlans = [] } = privateJSON(join(folder, 'trip.json'))
  if (!directory.matchesRoster(rosterDigest)) throw new Error('Trip reservations do not match this directory')
  const through = lastTravelDay(trip)
  const { web } = privateJSON(join(folder, 'web-client.json'))
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(web?.client_id) ||
      web.client_id === iosClient || !web.client_secret || !web.redirect_uris?.includes(redirect)) {
    throw new Error('Set up a separate Google web client with the exact trip callback')
  }
  const db = openPlans(join(folder, 'plans.sqlite'), initialPlans, trip.start, through)
  const passes = passDownload(folder, passBook, db)
  const itinerary = db.prepare('SELECT * FROM plan ORDER BY day,time,id')
  const { tripID, apply } = nativePlanner(db, trip.start, through)
  // The flight schedule, clocks and approved attachment are loaded at
  // startup. A replacement PDF can belong to the exact same reservation.
  // Let a small plan refresh tell the phone when to fetch those details.
  const { destination, region, zone, dayZones, start, flights, airports } = trip
  const documents = { destination, region, zone, dayZones, start, through, flights, airports }
  const documentRevision = digest(JSON.stringify([tripID, documents, passBook?.sha256]))
  const chat = tripChat(db)
  const clock = options.clock ?? Date.now
  const now = () => Math.floor(clock() / 1000)
  const attempts = new Map()
  const sessions = new Map()
  const conditions = conditionsReader(options.weather, clock, waveCells(trip.guide))

  const locations = familyLocations(db, chat, now)
  const album = familyAlbum(folder, db, now)
  function authorized(profile) {
    return profile && directory.matchesRoster(rosterDigest) && directory.webMember(profile.account) === profile.person
  }

  function nativeSync(token, route, input, reply) {
    const profile = token && directory.session(token, now())
    if (!authorized(profile)) return reply(401)
    // Bind the queue to one trip, not just to a member of the family.
    if (input.tripID !== tripID) return reply(409)
    const { tripID: _, ...operation } = input
    if (route === '/v1/chat') return chat.handle(operation, profile.person, now(), reply, true)
    if (Object.keys(operation).length) {
      const status = apply(operation, profile)
      if (status !== 200) return reply(status)
    }
    // Normal polling and write acknowledgements need no second copy of
    // the PDF. A missing file must not look like a detached reservation.
    return reply(200, { tripID, documentRevision, nonce: operation.nonce, plans: itinerary.all(),
      passPlanId: passes?.registered(), syncedAt: now() })
  }

  async function nativeAlbum(token, req, res, reply) {
    const profile = token && directory.session(token, now())
    if (!profile) return reply(401)
    const key = createHash('sha256').update(token).digest('hex')
    const valid = () => directory.sessionActive(key, now()) && directory.matchesRoster(rosterDigest) &&
      directory.webMember(profile.account) === profile.person
    if (!valid()) return reply(401)
    const input = await body(req, 720 * 1024)
    if (!input) return reply(400)
    const native = Object.hasOwn(input, 'tripID')
    if (native) {
      if (input.tripID !== tripID) return reply(409)
      delete input.tripID
    }
    const me = profile.person
    return album.handle(input, { key, me, valid, native, admin: role(me) === 'admin' }, res, reply)
  }
  function nativeLocations(token, input, reply) {
    const profile = token && directory.session(token, now())
    if (!authorized(profile)) return reply(401)
    if (input.action === 'chart' && exact(input, ['action'])) {
      const map = trip.guide?.map
      return reply(200, { outline: map?.outline || '', roads: map?.driving?.roads.slice(0, map.driving.primary) || [] })
    }
    const hash = createHash('sha256').update(token).digest('hex')
    const valid = () => directory.sessionActive(hash, now()) && directory.matchesRoster(rosterDigest)
    return locations.handle(input, { key: hash, me: profile.person, expires: profile.expires, valid }, reply)
  }

  function login(res, reply) {
    for (const [id, item] of attempts) if (item.expires <= now()) attempts.delete(id)
    if (attempts.size >= 128) return reply(429)
    const id = random(), state = random(), nonce = random(), verifier = random()
    attempts.set(id, { state, nonce, verifier, expires: now() + 300 })
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.search = new URLSearchParams({
      client_id: web.client_id, redirect_uri: redirect, response_type: 'code', scope: 'openid email',
      prompt: 'select_account', state, nonce, code_challenge: digest(verifier), code_challenge_method: 'S256',
    })
    res.setHeader('Set-Cookie', cookie(attemptName, id, 300))
    reply(200, { url: url.href })
  }

  async function callback(req, res) {
    const id = readCookie(req, attemptName)
    const attempt = attempts.get(id)
    const query = new URL(req.url, origin).searchParams
    const cookies = [cookie(attemptName, '', 0)]
    let location = '/blonien#denied'
    try {
      if (attempt && attempt.expires > now() && query.getAll('state').length === 1 &&
          query.get('state') === attempt.state && query.getAll('code').length === 1 && !query.has('error')) {
        attempts.delete(id)
        const token = await (options.exchange ?? exchange)({
          code: query.get('code'), code_verifier: attempt.verifier, grant_type: 'authorization_code',
          redirect_uri: redirect, client_id: web.client_id, client_secret: web.client_secret,
        })
        const claims = token && await googleProof(token, web.client_id, attempt.nonce, clock, options.keys)
        const account = claims && attempt.expires > now() && directory.matchesRoster(rosterDigest) &&
          directory.webSignIn(claims)
        if (account) {
          const session = random()
          for (const [key, old] of sessions) if (old.account === account) sessions.delete(key)
          sessions.set(digest(session), { account, viewId: random(), expires: now() + lifetime })
          cookies.push(cookie(sessionName, session, lifetime))
          location = '/blonien'
        }
      }
    } catch { /* Never include Google responses or account details in errors. */ }
    res.writeHead(303, { location, 'set-cookie': cookies, 'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer' }).end()
  }

  async function handle(req, res, reply) {
    if (req.method === 'GET' && req.url.startsWith('/blonien/callback?')) return callback(req, res)
    if (req.method !== 'POST' || req.headers.origin !== origin) return reply(403)
    const key = digest(readCookie(req, sessionName))
    const session = sessions.get(key)
    const current = () => session && sessions.get(key) === session && session.expires > now() &&
      directory.matchesRoster(rosterDigest) && directory.webMember(session.account)
    const route = req.url
    const media = route === '/blonien/album'
    if (media && !current()) return reply(401)
    const input = await body(req, media ? 720 * 1024 : undefined)
    if (!input) return reply(400)
    // Cookies are shared across tabs. A view ID detects a replacement
    // login before applying a stale tab's action, including logout. It is
    // independent of the secret cookie and never grants access by itself.
    if (Object.hasOwn(input, 'viewId')) {
      if (input.viewId !== session?.viewId) return reply(401)
      delete input.viewId
    }
    if (route === '/blonien/login' && exact(input, [])) return login(res, reply)
    if (route === '/blonien/logout' && exact(input, [])) {
      sessions.delete(key)
      res.setHeader('Set-Cookie', cookie(sessionName, '', 0))
      return reply(200)
    }
    const me = current()
    if (!me) return reply(401)
    if (media) return album.handle(input, { key, me, valid: current, admin: role(me) === 'admin' }, res, reply)
    if (route === '/blonien/locations') {
      return locations.handle(input, { key, me, expires: session.expires, valid: current }, reply)
    }
    if (route === '/blonien/chat') return chat.handle(input, me, now(), reply)
    if (route === '/blonien/passes') {
      if (!exact(input, ['id']) || !Number.isSafeInteger(input.id)) return reply(400)
      if (passes?.attached() !== input.id) return reply(404)
      const pdf = passes.read()
      if (!pdf) return reply(404)
      res.writeHead(200, {
        'content-type': 'application/pdf', 'content-length': pdf.length,
        'content-disposition': 'attachment; filename="trip-passes.pdf"',
        'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
      })
      return res.end(pdf)
    }
    // Send the elevation grid once, separate from the minute-by-minute check-ins.
    if (route === '/blonien/terrain' && exact(input, []) && trip.guide?.map?.relief && terrain) {
      return reply(200, terrain)
    }
    if (route === '/blonien/conditions' && exact(input, []) && trip.guide) {
      const report = await conditions()
      return current() ? reply(200, report) : reply(401)
    }
    if (route === '/blonien/check-in') {
      const { message, hours } = input
      if (!exact(input, ['message', 'hours']) || typeof message !== 'string' ||
          message.length > 120 || ![1, 4].includes(hours)) return reply(400)
      if (!message.trim()) db.prepare('DELETE FROM checkin WHERE person=?').run(me)
      else {
        db.prepare('INSERT OR REPLACE INTO checkin VALUES(?,?,?,?)').run(me, message.trim(), now(), now() + hours * 3600)
        locations.acknowledge(me)
      }
    } else if (route === '/blonien/save' || route === '/blonien/delete') {
      const status = route === '/blonien/save' ? savePlan(db, input, trip.start, through) : deletePlan(db, input, me)
      if (status !== 200) return reply(status)
    } else if (route !== '/blonien/session' || !exact(input, [])) return reply(400)

    db.prepare('DELETE FROM checkin WHERE expires<=?').run(now())
    const checkins = db.prepare('SELECT * FROM checkin').all()
    const members = people.map(person => ({
      person, role: role(person), checkIn: checkins.find(item => item.person === person),
    }))
    const plans = itinerary.all()
    reply(200, { trip, through, me, members, plans, viewId: session.viewId, locationSharing: true, album: true, passPlanId: passes?.attached(),
      checkRequest: locations.request(), unread: chat.count(me), now: now(), expires: session.expires })
  }

  // Use the authenticated native account, never a browser cookie. Exclude
  // chat, status, location, album and terrain from the itinerary cache.
  function snapshot(profile) {
    if (!authorized(profile)) return
    const id = passes?.registered()
    const pdf = id && passes.read()
    // A failed ticket read must not overwrite a good offline copy.
    if (id && !pdf) throw new Error('Pass unavailable')
    return { account: profile.account, person: profile.person, role: role(profile.person), tripID,
      expires: profile.expires, syncedAt: now(),
      ...documents, documentRevision, plans: itinerary.all(),
      passes: pdf ? { id, pdf: pdf.toString('base64') } : undefined }
  }

  return { handle, snapshot, nativeSync, nativeLocations, nativeAlbum,
    close() { album.close(); locations.close(); sessions.clear(); db.close() } }
}
