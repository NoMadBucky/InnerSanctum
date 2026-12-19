import { today } from './party/counts.mjs'

// Pilot on a dedicated Realtime account (TURN only). Count all keys, even
// after rotation. Analytics lag and outstanding credentials mean this is
// an early stop, not a provider-enforced spending limit.
export const dailyTurnBytes = 20_000_000_000
export const voiceSeconds = 3600
export const videoSeconds = 300
const validId = value => /^[a-f0-9]{32}$/i.test(value)

async function post(url, token, body, transport) {
  const response = await transport(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Cloudflare Realtime request failed.')
  return response
}

// No locations, member identifiers, credential names or individual calls.
export async function turnUsage(env, from = today(), transport = fetch) {
  const { SUBKEY_TURN_ACCOUNT_ID: account, SUBKEY_TURN_ANALYTICS_TOKEN: token } = env
  const through = today()
  if (!validId(account) || !token || !/^\d{4}-\d\d-\d\d$/.test(from) || from > through ||
      !Number.isFinite(Date.parse(from)) || new Date(from).toISOString().slice(0, 10) !== from) {
    throw new Error('Check the TURN analytics account, read token and UTC start date.')
  }
  const query = `query { viewer { accounts(filter: {accountTag: "${account}"}) {
    callsTurnUsageAdaptiveGroups(limit: 1, filter: {date_geq: "${from}", date_leq: "${through}"}) {
      sum { egressBytes }
    }
  } } }`
  const res = await post('https://api.cloudflare.com/client/v4/graphql', token, { query }, transport)
  const { data, errors } = await res.json()
  const accounts = data?.viewer?.accounts
  const rows = accounts?.[0]?.callsTurnUsageAdaptiveGroups
  const bytes = rows?.length === 0 ? 0 : rows?.[0]?.sum?.egressBytes
  if (errors?.length || accounts?.length !== 1 || !Array.isArray(rows) || rows.length > 1 ||
      !Number.isSafeInteger(bytes) || bytes < 0) throw new Error('TURN usage unavailable.')
  return { from, through, egressBytes: bytes }
}

export function cloudflareTurn(env, transport = fetch) {
  const { SUBKEY_TURN_KEY_ID: key, SUBKEY_TURN_KEY_TOKEN: token } = env
  if (!key && !token) return null
  if (!validId(key) || !token || !validId(env.SUBKEY_TURN_ACCOUNT_ID) || !env.SUBKEY_TURN_ANALYTICS_TOKEN) {
    throw new Error('Set the TURN key ID, key token, account ID and read-only analytics token together.')
  }
  const base = `https://rtc.live.cloudflare.com/v1/turn/keys/${key}/credentials`
  let next = 0
  let pending, last
  // Share one measurement among concurrent callers. Never issue credentials
  // on a missing, failed or expired reading.
  async function measure() {
    const usage = await turnUsage(env, today(), transport).catch(() => null)
    const bytes = usage?.egressBytes
    const state = !usage ? 'unavailable' : bytes >= dailyTurnBytes ? 'paused' :
      bytes >= dailyTurnBytes / 2 ? 'warning' : 'ok'
    if (state !== last && state !== 'ok') console.warn(`Subkey TURN: ${state}`, usage ?? 'No usage reading.')
    last = state
    return state === 'ok' || state === 'warning'
  }
  function check() {
    if (Date.now() >= next || !pending) {
      next = Date.now() + 60_000
      pending = measure()
    }
    return pending
  }
  return {
    check,
    async issue(video) {
      if (!await check()) return null
      const ttl = video ? videoSeconds : voiceSeconds
      const res = await post(`${base}/generate-ice-servers`, token, { ttl }, transport)
      const { iceServers } = await res.json()
      const entry = iceServers?.find(s => s.username && s.credential && Array.isArray(s.urls))
      // Exclude standalone STUN and any unexpected hosts. Prefer UDP, with
      // TURN over TLS for networks that block it.
      const urls = entry?.urls.filter(url => /^turn:turn\.cloudflare\.com:(3478|443)\?transport=udp$|^turns:turn\.cloudflare\.com:(5349|443)\?transport=tcp$/.test(url))
      if (!urls?.length || typeof entry.username !== 'string' || typeof entry.credential !== 'string') {
        throw new Error('No usable TURN server.')
      }
      return { urls, username: entry.username, credential: entry.credential }
    },
    async revoke(username) {
      await post(`${base}/${encodeURIComponent(username)}/revoke`, token, {}, transport)
    },
  }
}
