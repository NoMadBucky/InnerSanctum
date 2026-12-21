import { createHash, randomBytes } from 'node:crypto'
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { conditionsReader, waveCells } from './conditions.mjs'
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

export function openTrip(folder, directory, iosClient, options = {}) {
  checkPrivate(folder, true)
  const { rosterDigest, trip, terrain, initialPlans = [] } = privateJSON(join(folder, 'trip.json'))
  if (!directory.matchesRoster(rosterDigest)) throw new Error('Trip reservations do not match this directory')
  const through = lastTravelDay(trip)
  const { web } = privateJSON(join(folder, 'web-client.json'))
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(web?.client_id) ||
      web.client_id === iosClient || !web.client_secret || !web.redirect_uris?.includes(redirect)) {
    throw new Error('Set up a separate Google web client with the exact trip callback')
  }
  const db = openPlans(join(folder, 'plans.sqlite'), initialPlans, trip.start, through)
  const clock = options.clock ?? Date.now
  const now = () => Math.floor(clock() / 1000)
  const attempts = new Map()
  const sessions = new Map()
  const conditions = conditionsReader(options.weather, clock, waveCells(trip.guide))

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
          sessions.set(digest(session), { account, expires: now() + lifetime })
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
    const input = await body(req)
    if (!input) return reply(400)
    const route = req.url
    if (route === '/blonien/login' && exact(input, [])) return login(res, reply)
    const key = digest(readCookie(req, sessionName))
    if (route === '/blonien/logout' && exact(input, [])) {
      sessions.delete(key)
      res.setHeader('Set-Cookie', cookie(sessionName, '', 0))
      return reply(200)
    }
    const session = sessions.get(key)
    const current = () => session && sessions.get(key) === session && session.expires > now() &&
      directory.matchesRoster(rosterDigest) && directory.webMember(session.account)
    const me = current()
    if (!me) return reply(401)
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
      else db.prepare('INSERT OR REPLACE INTO checkin VALUES(?,?,?,?)').run(me, message.trim(), now(), now() + hours * 3600)
    } else if (route === '/blonien/save' || route === '/blonien/delete') {
      if (role(me) !== 'admin') return reply(403)
      if (route === '/blonien/save') {
        const status = savePlan(db, input, trip.start, through)
        if (status !== 200) return reply(status)
      } else {
        if (!exact(input, ['id', 'version']) || !Number.isSafeInteger(input.id) ||
            !Number.isSafeInteger(input.version)) return reply(400)
        if (!db.prepare('DELETE FROM plan WHERE id=? AND version=?').run(input.id, input.version).changes) return reply(409)
      }
    } else if (route !== '/blonien/session' || !exact(input, [])) return reply(400)

    db.prepare('DELETE FROM checkin WHERE expires<=?').run(now())
    const checkins = db.prepare('SELECT * FROM checkin').all()
    const members = people.map(person => ({
      person, role: role(person), checkIn: checkins.find(item => item.person === person),
    }))
    const plans = db.prepare('SELECT * FROM plan ORDER BY day,time,id').all()
    reply(200, { trip, through, me, members, plans, now: now(), expires: session.expires })
  }

  return { handle, close: () => db.close() }
}
