import { randomUUID } from 'node:crypto'
import { people } from './directory.mjs'

const fields = (input, ...keys) => Object.keys(input).length === keys.length && keys.every(k => Object.hasOwn(input, k))

// Store a single outstanding roll call and acknowledgements. Only explicit
// text goes into the existing check-in table. Never pass a fix to SQLite.
export function familyLocations(db, chat, now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS family_request (
      id TEXT PRIMARY KEY, person TEXT NOT NULL, sent INTEGER NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS family_answer (person TEXT PRIMARY KEY, sent INTEGER NOT NULL) STRICT;
  `)
  const active = db.prepare('SELECT * FROM family_request WHERE expires>?')
  const answers = db.prepare('SELECT person, sent FROM family_answer')
  const record = db.prepare('INSERT OR IGNORE INTO family_answer VALUES(?,?)')
  const reset = () => db.exec('DELETE FROM family_request; DELETE FROM family_answer;')
  const checkins = db.prepare('SELECT * FROM checkin WHERE expires>?')
  const checkIn = db.prepare('INSERT OR REPLACE INTO checkin VALUES(?,?,?,?)')
  function request() {
    const row = active.get(now())
    if (row) return { ...row, answers: answers.all() }
  }
  function acknowledge(me) {
    if (active.get(now())) record.run(me, now())
  }

  // Exactly one publisher per person across web and native. An update needs
  // both the current login and the unpredictable grant from an explicit start.
  const shares = new Map()
  function prune() {
    for (const [person, share] of shares) {
      if (share.until <= now() || !share.valid()) shares.delete(person)
      else if (share.pin?.expires <= now()) delete share.pin
    }
  }
  const sweep = setInterval(() => {
    try {
      prune()
      if (db.prepare('SELECT 1 FROM family_request WHERE expires<=?').get(now())) reset()
    } catch { shares.clear() }
  }, 5000).unref()

  function handle(input, login, reply) {
    prune()
    const { me, key, expires, valid } = login
    // Reject an action composed before another tab switched accounts.
    if (Object.hasOwn(input, 'as') && input.as !== me) return reply(409)
    const { action, token, lat, lon, accuracy, at, id, message } = input
    const current = request()
    const share = shares.get(me)
    const result = () => reply(200, { me, now: now(), people, checkRequest: request(),
      // The owner can revoke a paused device even after its last pin expired.
      sharingUntil: shares.get(me)?.token ? shares.get(me).until : undefined,
      checkins: checkins.all(now()), pins: [...shares.values()].flatMap(s => s.pin ? [s.pin] : []) })
    if (action === 'list' && fields(input, 'action')) return result()
    const matches = (...keys) => fields(input, 'action', ...keys) || fields(input, 'action', 'as', ...keys)
    if (action === 'request' && matches()) {
      if (current && (current.answers.length < people.length || now() - current.sent < 60)) return reply(409)
      const nonce = randomUUID()
      db.exec('BEGIN')
      try {
        reset()
        db.prepare('INSERT INTO family_request VALUES(?,?,?,?)').run(nonce, me, now(), now() + 14400)
        chat.handle({ text: 'Please check in with the family. Open Family to reply with a message or a one-time pin within four hours.',
          parent: 0, nonce }, me, now(), status => { if (status !== 200) throw Error('Check-in request failed') })
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
      return result()
    }
    if (action === 'close' && matches('id')) {
      if (!current || id !== current.id) return reply(409)
      if (current.person !== me) return reply(403)
      reset()
      return result()
    }
    if (action === 'answer' && matches('id', 'message')) {
      if (!current || id !== current.id) return reply(409)
      if (typeof message !== 'string' || !message.trim() || message.length > 120) return reply(400)
      checkIn.run(me, message.trim(), now(), now() + 3600)
      acknowledge(me)
      return result()
    }
    if (action === 'start' && fields(input, 'action', 'as')) {
      const until = Math.min(expires, now() + 3600)
      const grant = randomUUID()
      shares.set(me, { key, valid, until, token: grant })
      return reply(200, { token: grant, until, now: now() })
    }
    if (action === 'clear' && fields(input, 'action', 'as')) {
      shares.delete(me)
      return result()
    }
    if (action === 'stop' && fields(input, 'action', 'token')) {
      if (!share || key !== share.key || !share.token || token !== share.token) return reply(409)
      shares.delete(me)
      return reply(200)
    }
    const once = action === 'once'
    if (once) {
      if (!fields(input, 'action', 'id', 'as', 'lat', 'lon', 'accuracy', 'at')) return reply(400)
      if (!current || id !== current.id || share?.token ||
          current.answers.some(a => a.person === me)) return reply(409)
    } else {
      if (action !== 'update' || !fields(input, 'action', 'token', 'lat', 'lon', 'accuracy', 'at')) return reply(400)
      if (!share || key !== share.key || !share.token || token !== share.token) return reply(409)
    }
    // Accept recent, already rounded fixes in the Kauaʻi map bounds only.
    if (![lat, lon].every(n => Number.isFinite(n) && Number(n.toFixed(3)) === n) ||
        lat < 21.84 || lat > 22.26 || lon < -159.82 || lon > -159.27 ||
        !Number.isInteger(accuracy) || accuracy < 100 || accuracy > 5000 ||
        !Number.isSafeInteger(at) || at > now() + 5 || at < now() - 30 ||
        at <= share?.pin?.at) return reply(400)
    const end = Math.min(once ? expires : share.until, Math.min(at, now()) + 120)
    const pin = { person: me, lat, lon, accuracy, at, expires: end, once }
    if (once) {
      acknowledge(me)
      shares.set(me, { key, valid, until: end, pin })
      return result()
    }
    share.pin = pin
    return reply(200)
  }
  return { handle, request, acknowledge, close() { clearInterval(sweep); shares.clear() } }
}
