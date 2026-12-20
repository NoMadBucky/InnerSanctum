import { XrpcHandleResolver } from '@atproto-labs/handle-resolver'
import { identity } from '../identity.mjs'
import { oauthClient } from '../oauth.mjs'
import { Passkeys } from '../passkeys.mjs'
import { PersonalStore } from '../personal.mjs'
import { moviePasses } from '../movies/passes.mjs'
import { photoScope } from '../spaces.mjs'
import { digest, Problem } from '../store.mjs'
import { cloudflareTurn } from '../turn.mjs'
import { durableDatabase } from './sqlite.mjs'
import { sockets } from './sockets.mjs'
import { signalRequest } from './signals.mjs'
import { Contact } from './contact.mjs'
import shell from '../dist/index.html'
import cabin from '../den/cabin.webp'
import cabinMotion from '../den/cabin-motion.webp'
import windows from '../den/windows.webp'
import windowsStill from '../den/windows-still.webp'
import loon from '../den/loon.webp'
import spinner from '../den/spinner.webp'
import tv from '../den/tv.webp'
import badger from '../den/badger.webp'
import flex from '../den/flex.webp'
import musky from '../den/musky.webp'
import lights from '../den/lights.webp'
import boat from '../den/boat.webp'

const cabinArt = new Map([
  ['/api/den/cabin.webp', cabin], ['/api/den/cabin-motion.webp', cabinMotion],
  ['/api/den/windows.webp', windows], ['/api/den/windows-still.webp', windowsStill],
  ['/api/den/loon.webp', loon], ['/api/den/spinner.webp', spinner],
  ['/api/den/tv.webp', tv], ['/api/den/badger.webp', badger],
  ['/api/den/lights.webp', lights], ['/api/den/boat.webp', boat],
  ['/api/den/flex.webp', flex], ['/api/den/musky.webp', musky],
])
export const origin = 'https://subkey.party'
const cookie = '__Host-subkey'
const headers = {
  'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: https://radio.loficafe.net/listen/; style-src 'self' 'unsafe-inline'; connect-src 'self' wss://subkey.party https://public.api.bsky.app; frame-src https://open.spotify.com https://loficafe.net/embed/; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self)',
}
const missing = () => new Problem('Unavailable.', 404)
const ended = () => new Problem('Your session ended. Sign in again.', 401)

// Use Workers' public HTTPS transport, never pass credentials to a redirect
// or use a private-network binding. Bound discovery and PDS responses.
async function publicFetch(input, init) {
  const req = new Request(input, { ...init, redirect: 'manual' })
  const url = new URL(req.url)
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !/\.[a-z]{2,}$/i.test(url.hostname) || url.hostname === 'subkey.party') throw missing()
  const res = await fetch(req, { signal: AbortSignal.timeout(10_000) })
  if (res.status >= 300 && res.status < 400) throw missing()
  if (!res.body) return res
  let size = 0
  const chunks = []
  for await (const chunk of res.body) {
    if ((size += chunk.byteLength) > 8_000_000) throw missing()
    chunks.push(chunk)
  }
  const meta = new Headers(res.headers)
  meta.delete('content-encoding')
  meta.delete('content-length')
  return new Response(Buffer.concat(chunks), { status: res.status, headers: meta })
}

export async function input(request, limit) {
  if (request.headers.get('Origin') !== origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') throw new Problem('Unavailable.', 403)
  if (Number(request.headers.get('Content-Length') ?? Infinity) > limit) throw new Problem('Too large.', 413)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem('Invalid input.')
  return body
}

export function failure(error) {
  const known = error instanceof Problem
  return Response.json({ error: known ? error.message : 'Could not complete that request.' },
    { status: known ? error.status : 500, headers })
}

export class Membership {
  constructor(storage, env) {
    const site = { origin, host: 'subkey.party', hostname: 'subkey.party', secure: true, cookie,
      metadataRoot: '/', callback: `${origin}/oauth/callback`, turn: cloudflareTurn(env) }
    const db = durableDatabase(storage)
    this.store = new PersonalStore(db, env.SUBKEY_OWNER_DID)
    this.store.setPlexHost(env.SUBKEY_PLEX_HOST)
    this.store.movies = moviePasses(this.store, env)
    this.passkeys = new Passkeys(this.store, site)
    this.contact = new Contact(this.store, env)
    this.canContact = !!(env.EMAIL && env.SUBKEY_CONTACT_TO)
    this.photos = env.SUBKEY_PRIVATE_PHOTOS === 'enabled'
    this.grants = new Map()
    this.upgrade = sockets(this.store, site)
    this.calls = !!site.turn
    db.exec(`CREATE TABLE IF NOT EXISTS oauth_pending (
      id TEXT PRIMARY KEY, flow TEXT NOT NULL, expires INTEGER NOT NULL
    )`)
    // A redirect can outlive the isolate. Store one-time SDK state privately,
    // not the resulting identity tokens or a global session indexed by DID.
    this.oauth = oauthClient(site, {
      publicFetch, handleResolver: new XrpcHandleResolver('https://public.api.bsky.app', { fetch: publicFetch }),
      pending: {
        set(key, flow) {
          db.prepare('INSERT INTO oauth_pending VALUES (?,?,?)').run(key, JSON.stringify(flow), Date.now() + 600_000)
        },
        get(key) {
          if (!key) return
          const row = db.prepare('SELECT flow FROM oauth_pending WHERE id=? AND expires>?').get(key, Date.now())
          return row && JSON.parse(row.flow)
        },
        delete(key) { db.prepare('DELETE FROM oauth_pending WHERE id=?').run(key) },
      },
    })
    this.login = this.oauth.then(oauth => identity(this.store, oauth, this.passkeys, { photos: this.photos }))
  }

  prune() {
    const { db } = this.store
    const now = Date.now()
    this.store.expireMeetings()
    this.store.expireMail()
    this.store.sonic.prune()
    for (const table of ['oauth_pending', 'challenges', 'verified_sessions', 'sessions', 'contact_limits']) {
      db.prepare(`DELETE FROM ${table} WHERE expires<=?`).run(now)
    }
    db.exec(`DELETE FROM people WHERE id NOT IN (SELECT person FROM sessions)
      AND id NOT IN (SELECT person FROM accounts) AND id NOT IN (SELECT person FROM identities)`)
    for (const [key, value] of this.grants) if (value.until <= now) this.grants.delete(key)
    return db.prepare(`SELECT min(expires) AS next FROM (
      SELECT expires FROM oauth_pending UNION ALL SELECT expires FROM challenges
      UNION ALL SELECT expires FROM verified_sessions UNION ALL SELECT expires FROM sessions
      UNION ALL SELECT expires FROM meetings UNION ALL SELECT expires FROM mail_keys
      UNION ALL SELECT expires FROM encounters UNION ALL SELECT expires FROM contact_limits
      UNION ALL SELECT expires FROM sonic_notes)`).get().next
  }

  async handle(request) {
    const { store, passkeys } = this
    const url = new URL(request.url)
    const path = url.pathname
    const post = request.method === 'POST'
    if (!post && request.method !== 'GET') throw new Problem('Method unavailable.', 405)
    if (path === '/api/contact') {
      if (!this.canContact) throw missing()
      if (!post) throw new Problem('Method unavailable.', 405)
      await this.contact.send(await input(request, 16_384), request.headers.get('CF-Connecting-IP'))
      return Response.json({ sent: true }, { headers })
    }
    if (/^\/(updates|polo|voice|video)\//.test(path)) return this.upgrade(request)
    const token = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-subkey=([\w-]{43})(?:;|$)/)?.[1] ?? ''
    if (path === '/api/nearby') return signalRequest(request, store.signals, () => {
      const id = token && store.who(token)
      return !!id && store.joined(id)
    })
    const upload = ['/api/do/post', '/api/do/photo-review', '/api/do/send-note'].includes(path)
    const body = post ? await input(request, upload ? 1_433_600 : 65_536) : {}
    if (post && path === '/api/den/movie-access' && store.movies) {
      return Response.json(store.movies.authorize(request.headers.get('authorization'), body), { headers })
    }
    const person = token && store.who(token)
    const req = { token, person, body }
    const meta = new Headers(headers)
    const json = data => Response.json(data, { headers: meta })
    const redirect = destination => new Response(null, { status: 303, headers: { ...Object.fromEntries(meta), Location: destination } })
    const binary = (bytes, type) => new Response(bytes, { headers: { ...headers, 'Content-Type': type } })
    const setCookie = value => meta.set('Set-Cookie',
      `${cookie}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${value ? 2592000 : 0}`)
    function issue(id) {
      req.token = store.session(id)
      req.person = id
      setCookie(req.token)
    }
    const auth = await this.login
    const home = () => {
      if (store.who(req.token) !== req.person) throw ended()
      const result = store.home(req.person, req.token, url.searchParams.get('party') === '1')
      result.oauth = true
      const { personal } = result
      if (this.canContact) personal.contact = true
      if (result.me.username) personal.passkeys = true
      if (!this.calls) personal.audioDisabled = true
      if (!this.photos) delete personal.photos
      else if (personal.photos) personal.photos.authorized = !!actor().agent
      return result
    }
    const actor = () => {
      const grant = this.grants.get(digest(req.token))
      return { ...req, agent: grant?.until > Date.now() ? grant.session : null }
    }
    if (!post) {
      if (path === '/client-metadata.json') return json((await this.oauth).metadata('atproto'))
      if (this.photos && path === '/photos-client-metadata.json') return json((await this.oauth).metadata(photoScope))
      if (path === '/oauth/callback') {
        try {
          const { person: id, grant, path: destination } = await auth.complete(req, url.searchParams)
          this.grants.delete(digest(token))
          issue(id)
          if (grant) this.grants.set(digest(req.token), { session: grant, until: Date.now() + 8 * 3_600_000 })
          else passkeys.verified(req.token)
          return redirect(destination === '/#signed-in' ? '/lounge' : destination.replace('/party/', '/'))
        } catch { return redirect('/enter/#sign-in-failed') }
      }
      if (path === '/api/mix') return json(store.mix(person))
      if (path === '/lounge') {
        if (!person || !store.account(person)) return redirect('/enter/')
        return binary(shell, 'text/html; charset=utf-8')
      }
    }
    if (post && path === '/api/start') {
      if (!person) store.transaction(() => issue(store.guest()))
      return json(home())
    }
    if (!person || store.who(token) !== person) throw ended()
    if (!post) {
      if (path === '/api/home') return json(home())
      if (path === '/api/den/marquee' && store.movies) return json(await store.movies.marquee(token))
      if (path === '/api/den/tv') {
        if (!store.movies) return redirect(store.television(person))
        const { html, policy } = store.movies.open(token)
        meta.set('Content-Type', 'text/html; charset=utf-8')
        meta.set('Content-Security-Policy', policy)
        return new Response(html, { headers: meta })
      }
      if (path === '/api/hosting') return json(store.hosting(person))
      if (path === '/api/cards/badgernomad') return json(store.cards(person, 'badgernomad'))
      if (path === '/api/passkeys') return json(passkeys.list(req))
      const art = cabinArt.get(path)
      if (art) {
        if (!store.access(person, 'badgernomad')) throw missing()
        return binary(art, 'image/webp')
      }
      const [, kind, key] = path.match(/^\/api\/(cards|images|contact-photo|photo-review|sonic-mail)\/([\w-]{36})$/) ?? []
      if (kind === 'cards') return json(store.cards(person, key))
      if (kind === 'sonic-mail') return binary(store.sonic.read(person, key), 'application/octet-stream')
      if (kind === 'images') {
        const bytes = store.image(person, key)
        if (bytes) return binary(bytes, 'image/jpeg')
      }
      if (this.photos && kind === 'photo-review') return binary(store.photos.review(person, key), 'image/jpeg')
      if (this.photos && kind === 'contact-photo') return binary(await store.photos.read(actor(), key), 'image/jpeg')
      throw missing()
    }
    if (path === '/api/sign-out') {
      this.grants.delete(digest(token))
      auth.forget(req)
      setCookie('')
      return json({})
    }
    if (path === '/api/oauth') return json(await auth.begin(req))
    if (path === '/api/passkeys/remove') {
      passkeys.remove(req)
      return json({})
    }
    const passkey = path.match(/^\/api\/passkeys\/(enroll|register|signin)\/(options|verify)$/)
    if (passkey) {
      const [, purpose, step] = passkey
      if (step === 'options') return json(await passkeys.begin(req, purpose))
      const member = await passkeys.finish(req, purpose)
      if (member) store.transaction(() => {
        auth.forget(req)
        issue(member)
        passkeys.verified(req.token)
      })
      return json({})
    }
    if (path === '/api/sonic-mail') return json(store.mail(person, token, body))
    const action = path.match(/^\/api\/do\/([a-z-]+)$/)?.[1]
    if (!action || (action.startsWith('photo-') && !this.photos)) throw missing()
    if (action === 'photo-ask' && !actor().agent) throw missing()
    let result
    if (action === 'photo-save') await store.photos.save(actor(), body.id)
    else result = store.transaction(() => store.action(person, action, body, token))
    return json({ ...home(), ...result })
  }
}
