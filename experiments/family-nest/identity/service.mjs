import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { createRemoteJWKSet, errors, jwtVerify } from 'jose'

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const issuers = ['https://accounts.google.com', 'accounts.google.com']
const random = () => randomBytes(32).toString('base64url')

export async function body(req, limit = 16384) {
  if (req.headers['content-type'] !== 'application/json') return null
  let size = 0
  const bytes = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) return null
    bytes.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(bytes))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {}
  return null
}

export async function googleProof(idToken, clientID, nonce, clock, keys = googleKeys) {
  const { payload } = await jwtVerify(idToken, keys, {
    algorithms: ['RS256'], issuer: issuers, audience: clientID, currentDate: new Date(clock()),
    requiredClaims: ['iat', 'exp', 'sub', 'nonce', 'email', 'email_verified'],
    maxTokenAge: 300, clockTolerance: 5,
  })
  if (payload.aud !== clientID || (payload.azp !== undefined && payload.azp !== clientID) ||
      payload.nonce !== nonce) return null
  return payload
}

// One process for this small, private directory. Restarting discards in-flight
// sign-ins, not the subject pins. No lab credentials or proxy to the lab.
export function identityService(directory, clientID, keys = googleKeys, clock = Date.now, calendar, trip) {
  if (!/^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/.test(clientID)) {
    throw new Error('Set FAMILY_GOOGLE_CLIENT_ID to the Google iOS OAuth client ID')
  }
  const attempts = new Map()
  const now = () => Math.floor(clock() / 1000)

  async function finish({ attempt, idToken }) {
    const expected = attempts.get(attempt)
    attempts.delete(attempt)
    if (!expected || expected.expires <= now() || typeof idToken !== 'string') return null
    const payload = await googleProof(idToken, clientID, expected.nonce, clock, keys)
    if (!payload || expected.expires <= now()) return null
    return directory.signIn(payload, now())
  }

  return createServer({ requestTimeout: 15_000 }, async (req, res) => {
    function reply(status, data = {}) {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'private, no-store' })
      res.end(JSON.stringify(data))
    }
    try {
      if (trip && req.url.startsWith('/blonien/')) return await trip.handle(req, res, reply)
      if (req.method !== 'POST' || req.headers.origin) return reply(403)
      const sync = req.url === '/v1/chat' || req.url === '/v1/plans'
      if (req.headers.cookie && (sync || ['/v1/locations', '/v1/trip', '/v1/album'].includes(req.url))) return reply(401)
      const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization)?.[1]
      if (req.url === '/v1/album' && trip) return await trip.nativeAlbum(token, req, res, reply)
      const input = await body(req)
      if (!input) return reply(400)
      const fields = Object.keys(input)
      if (req.url === '/v1/google/finish') {
        if (fields.length !== 2 || !fields.includes('attempt') || !fields.includes('idToken')) return reply(400)
        const profile = await finish(input)
        return profile ? reply(200, profile) : reply(403)
      }
      if (req.url === '/v1/locations' && trip) return trip.nativeLocations(token, input, reply)
      if (sync && trip) return trip.nativeSync(token, req.url, input, reply)
      // The native snapshot uses the phone session, independent of web login.
      if (req.url === '/v1/trip' && trip) {
        const profile = token && directory.session(token, now())
        if (!profile) return reply(401)
        if (fields.length) return reply(400)
        const view = trip.snapshot(profile)
        return view ? reply(200, view) : reply(401)
      }
      if (req.url === '/v1/calendar' && calendar) {
        if (!token || !directory.session(token, now())) return reply(401)
        // A caller can choose its local day boundary, never the upstream URL.
        const { zone } = input
        if (fields.length !== 1 || typeof zone !== 'string' || zone.length > 80 ||
            !/^[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*$/.test(zone)) return reply(400)
        try { new Intl.DateTimeFormat('en', { timeZone: zone }) } catch { return reply(400) }
        const agenda = await calendar(zone)
        // Sign-out or device replacement can happen during the Google fetch.
        return directory.session(token, now()) ? reply(200, agenda) : reply(401)
      }
      if (fields.length) return reply(400)
      if (req.url === '/v1/google/begin') {
        for (const [id, item] of attempts) if (item.expires <= now()) attempts.delete(id)
        if (attempts.size >= 256) return reply(429)
        const attempt = random(), nonce = random()
        attempts.set(attempt, { nonce, expires: now() + 300 })
        return reply(200, { attempt, nonce })
      }
      if (!token) return reply(401)
      if (req.url === '/v1/session') {
        const profile = directory.session(token, now())
        return profile ? reply(200, profile) : reply(401)
      }
      if (req.url === '/v1/sign-out') {
        directory.signOut(token)
        return reply(200)
      }
      return reply(404)
    } catch (error) {
      // Never serialize parser errors, Google tokens or a private roster.
      return reply(error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout) ? 403 : 503)
    }
  })
}
