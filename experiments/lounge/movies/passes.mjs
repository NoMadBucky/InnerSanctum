import { createHmac, timingSafeEqual } from 'node:crypto'
import { digest, Problem, secret } from '../store.mjs'

const missing = () => new Problem('Movies unavailable.', 404)
export const movieLifetime = 6 * 3_600_000

export function movieOrigin(env) {
  const origin = env.SUBKEY_MOVIES_ORIGIN
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin) || new URL(origin).origin !== origin ||
      new URL(origin).hostname === 'subkey.party') {
    throw new Error('Set a dedicated HTTPS SUBKEY_MOVIES_ORIGIN.')
  }
  return origin
}

export function movieConfig(env) {
  const origin = movieOrigin(env)
  const key = env.SUBKEY_MOVIES_KEY
  if (!/^[\w-]{43}$/.test(key)) throw new Error('Set a private SUBKEY_MOVIES_KEY.')
  // The opposite direction has a separate, preview-only credential. It
  // cannot exchange a handoff or validate a playback cookie at the hub.
  const marqueeKey = createHmac('sha256', key).update('subkey:movies:marquee').digest('base64url')
  return { origin, key, marqueeKey }
}

export function acceptsKey(authorization, key) {
  return timingSafeEqual(Buffer.from(digest(authorization ?? '')), Buffer.from(digest(`Bearer ${key}`)))
}

export async function smallBody(response, limit) {
  if (!response.ok || !response.body) throw missing()
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    if ((size += chunk.byteLength) > limit) throw missing()
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

// One pending handoff and one playback pass per login. Only hashes are
// stored. Deleting the original Subkey session also deletes both of these.
export function moviePasses(store, env, transport = fetch) {
  if (!env.SUBKEY_MOVIES_ORIGIN && !env.SUBKEY_MOVIES_KEY) return
  const { origin, key, marqueeKey } = movieConfig(env)
  const { db } = store
  db.exec(`CREATE TABLE IF NOT EXISTS movie_passes (
    session TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,
    kind TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL,
    PRIMARY KEY(session, kind)
  )`)

  function issue(session, kind, duration) {
    const token = secret()
    db.prepare('INSERT OR REPLACE INTO movie_passes VALUES (?,?,?,?)')
      .run(session, kind, digest(token), Date.now() + duration)
    return token
  }

  function checkViewer(token) {
    const person = store.who(token)
    if (!person || !store.access(person, 'badgernomad')) throw missing()
  }

  return {
    // Looking at the TV must never issue a pass or interrupt a movie already
    // playing in another tab. Only the gateway chooses the title and image.
    async marquee(token) {
      checkViewer(token)
      try {
        const response = await transport(`${origin}/marquee`, {
          headers: { Authorization: `Bearer ${marqueeKey}` }, redirect: 'error', signal: AbortSignal.timeout(6000),
        })
        const { title, poster, until } = JSON.parse((await smallBody(response, 48_000)).toString())
        if (typeof title !== 'string' || !title.trim() || title.length > 512 ||
            !Number.isSafeInteger(until) || until <= Date.now() || until > Date.now() + 25 * 3_600_000) throw missing()
        checkViewer(token)
        const image = typeof poster === 'string' && /^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(poster)
        return { title, poster: image ? poster : null, until }
      } catch { throw missing() }
    },
    // POST to the configured cinema so the single-use code never goes
    // into a URL, referrer, public asset or room directory.
    open(token) {
      checkViewer(token)
      const code = issue(digest(token), 'code', 60_000)
      const nonce = secret()
      return {
        policy: `default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action ${origin}; script-src 'nonce-${nonce}'`,
        html: `<!doctype html><html lang="en"><meta charset="utf-8"><title>Opening Movies…</title>
          <form action="${origin}/enter" method="post" autocomplete="off">
            <input type="hidden" name="code" value="${code}"><button>Open Movies</button>
          </form><script nonce="${nonce}">document.forms[0].submit()</script></html>`,
      }
    },
    // Only the movie server can exchange a code or validate a playback
    // cookie. It never receives a Subkey identity or the lounge session.
    authorize(authorization, body) {
      if (!acceptsKey(authorization, key)) throw missing()
      const kind = body?.code ? 'code' : 'pass'
      const token = body?.[kind]
      if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) throw missing()
      const now = Date.now()
      const row = db.prepare(`SELECT session, person FROM movie_passes p JOIN sessions s ON s.hash=p.session
        WHERE p.hash=? AND kind=? AND p.expires>? AND s.expires>?`).get(digest(token), kind, now, now)
      if (!row || !store.access(row.person, 'badgernomad')) throw missing()
      if (kind === 'pass') {
        if (body.close === true) {
          db.prepare('DELETE FROM movie_passes WHERE hash=?').run(digest(token))
          return { closed: true }
        }
        return { valid: true }
      }
      return store.transaction(() => {
        if (!db.prepare('DELETE FROM movie_passes WHERE hash=?').run(digest(token)).changes) throw missing()
        return { pass: issue(row.session, 'pass', movieLifetime) }
      })
    },
    revoke(person) {
      db.prepare('DELETE FROM movie_passes WHERE session IN (SELECT hash FROM sessions WHERE person=?)').run(person)
    },
  }
}
