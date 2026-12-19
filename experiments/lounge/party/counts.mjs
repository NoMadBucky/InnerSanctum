const visitWindow = 86_400_000
export const today = () => new Date(Date.now()).toISOString().slice(0, 10)

// The timestamp belongs to the whole histogram, never to a member. Array
// index is distance in original invitations from the anonymous origin.
export class PartyRadar {
  constructor(store) {
    this.store = store
    this.db = store.db
    // Keep radar's three columns intact: older Workers insert by position.
    // A snapshot written by one of them has a known day but no known time.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS radar (id INTEGER PRIMARY KEY, day TEXT NOT NULL, rings TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS radar_time (id INTEGER PRIMARY KEY, day TEXT NOT NULL, asOf TEXT NOT NULL);
    `)
  }
  read() {
    const row = this.db.prepare('SELECT day, asOf, rings FROM radar LEFT JOIN radar_time USING (id, day) WHERE id=1').get()
    return row ? { ...row, rings: JSON.parse(row.rings) } : { day: null, asOf: null, rings: [] }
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
    // Freeze the count and its publication minute together on first use.
    const asOf = new Date().toISOString().slice(0, 16) + 'Z'
    const day = asOf.slice(0, 10)
    return this.store.transaction(() => {
      const { changes } = this.db.prepare(`INSERT INTO radar VALUES (1,?,?) ON CONFLICT(id)
        DO UPDATE SET day=excluded.day, rings=excluded.rings WHERE excluded.day>radar.day`).run(day, JSON.stringify(rings))
      if (changes) this.db.prepare('INSERT OR REPLACE INTO radar_time VALUES (1,?,?)').run(day, asOf)
      return this.read()
    })
  }
}

export async function radarRequest(request, counter) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  if (request.method !== 'GET') return new Response(null, { status: 405, headers })
  const { day, asOf, rings } = await counter.radar()
  return Response.json({ day, asOf, rings }, { headers })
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
    if (key) this.sql.exec('INSERT OR REPLACE INTO visits VALUES (?,?)', key, now + visitWindow)
    const { day, asOf, rings } = this.radar()
    const members = rings.reduce((sum, n) => sum + n, 0)
    const { visitors } = this.sql.exec('SELECT count(*) AS visitors FROM visits').one()
    return { members, day, asOf, visitors }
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
