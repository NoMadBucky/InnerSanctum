const day = 86_400_000
export const today = () => new Date(Date.now()).toISOString().slice(0, 10)

// Public snapshots contain just a UTC day and a histogram. Array index is
// distance in original invitations, starting at the single anonymous origin.
export class PartyRadar {
  constructor(sql) {
    this.sql = sql
    sql.exec('CREATE TABLE IF NOT EXISTS radar (id INTEGER PRIMARY KEY, day TEXT NOT NULL, rings TEXT NOT NULL)')
  }
  read() {
    const row = this.sql.exec('SELECT max(day) AS day, rings FROM radar WHERE id=1').one()
    return { day: row.day, rings: row.rings ? JSON.parse(row.rings) : [] }
  }
  published() {
    // The first admission exists before invitations open. Seed it once,
    // without sending the founder's identity to the public application.
    const snapshot = this.read()
    return snapshot.day ? snapshot : this.publish([1])
  }
  publish(rings) {
    let total = 0
    if (!Array.isArray(rings) || rings[0] !== 1) throw new Error('Invalid starting point')
    for (const count of rings) {
      if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(total += count)) {
        throw new Error('Invalid invitation count')
      }
    }
    // A single frozen view each day; never reveal successive individual joins.
    this.sql.exec(`INSERT INTO radar VALUES (1,?,?) ON CONFLICT(id)
      DO UPDATE SET day=excluded.day, rings=excluded.rings WHERE excluded.day>radar.day`, today(), JSON.stringify(rings))
    return this.read()
  }
}

export async function radarRequest(request, counter) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  if (request.method !== 'GET') return new Response(null, { status: 405, headers })
  const { day, rings } = await counter.radar()
  return Response.json({ day, rings }, { headers })
}

// The Worker and the disposable preview share this rolling-window logic.
// Never store the IP address, user agent, raw cookie or any member identifier.
export class Counter {
  constructor(sql, radar) {
    this.sql = sql
    this.radar = radar
    sql.exec('CREATE TABLE IF NOT EXISTS visits (key TEXT PRIMARY KEY, expires INTEGER NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS by_expiry ON visits(expires)')
  }
  prune(now) {
    this.sql.exec('DELETE FROM visits WHERE expires <= ?', now)
  }
  summary(key, now = Date.now()) {
    this.prune(now)
    if (key) this.sql.exec('INSERT OR REPLACE INTO visits VALUES (?,?)', key, now + day)
    const members = this.radar().rings.reduce((sum, n) => sum + n, 0)
    const { visitors } = this.sql.exec('SELECT count(*) AS visitors FROM visits').one()
    return { members, visitors }
  }
}

export async function countRequest(request, counter) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
  let key = null
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== new URL(request.url).origin || request.headers.get('X-Subkey') !== 'counter') {
      return new Response(null, { status: 403 })
    }
    const cookie = request.headers.get('Cookie')?.match(/(?:^|; *)sk_visit=([a-f0-9-]{36})(?:;|$)/)?.[1] ?? crypto.randomUUID()
    const secure = request.url.startsWith('https:') ? '; Secure' : ''
    headers.set('Set-Cookie', `sk_visit=${cookie}; Path=/counts; Max-Age=86400; HttpOnly; SameSite=Strict${secure}`)
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cookie))
    key = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('')
  } else if (request.method !== 'GET') return new Response(null, { status: 405 })
  return Response.json(await counter.summary(key), { headers })
}
