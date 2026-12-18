import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { createRemoteJWKSet, errors, jwtVerify } from 'jose'

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const issuers = ['https://accounts.google.com', 'accounts.google.com']
const random = () => randomBytes(32).toString('base64url')

async function body(req) {
  if (req.headers['content-type'] !== 'application/json') return null
  let size = 0
  const bytes = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16_384) return null
    bytes.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(bytes))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {}
  return null
}

// One process for this small, private directory. Restarting discards in-flight
// sign-ins, not the subject pins. No lab credentials or proxy to the lab.
export function identityService(directory, clientID, keys = googleKeys, clock = Date.now) {
  if (!/^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/.test(clientID)) {
    throw new Error('Set FAMILY_GOOGLE_CLIENT_ID to the Google iOS OAuth client ID')
  }
  const attempts = new Map()
  const now = () => Math.floor(clock() / 1000)

  async function finish({ attempt, idToken }) {
    const expected = attempts.get(attempt)
    attempts.delete(attempt)
    if (!expected || expected.expires <= now() || typeof idToken !== 'string') return null
    const { payload } = await jwtVerify(idToken, keys, {
      algorithms: ['RS256'], issuer: issuers, audience: clientID, currentDate: new Date(clock()),
      requiredClaims: ['iat', 'exp', 'sub', 'nonce', 'email', 'email_verified'],
      maxTokenAge: 300, clockTolerance: 5,
    })
    if (payload.aud !== clientID || (payload.azp !== undefined && payload.azp !== clientID) ||
        payload.nonce !== expected.nonce || expected.expires <= now()) return null
    return directory.signIn(payload, now())
  }

  return createServer({ requestTimeout: 15_000 }, async (req, res) => {
    function reply(status, data = {}) {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'private, no-store' })
      res.end(JSON.stringify(data))
    }
    try {
      if (req.method !== 'POST' || req.headers.origin) return reply(403)
      const input = await body(req)
      if (!input) return reply(400)
      const fields = Object.keys(input)
      if (req.url === '/v1/google/finish') {
        if (fields.length !== 2 || !fields.includes('attempt') || !fields.includes('idToken')) return reply(400)
        const profile = await finish(input)
        return profile ? reply(200, profile) : reply(403)
      }
      if (fields.length) return reply(400)
      if (req.url === '/v1/google/begin') {
        for (const [id, item] of attempts) if (item.expires <= now()) attempts.delete(id)
        if (attempts.size >= 256) return reply(429)
        const attempt = random(), nonce = random()
        attempts.set(attempt, { nonce, expires: now() + 300 })
        return reply(200, { attempt, nonce })
      }
      const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization)?.[1]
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
