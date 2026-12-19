// Only someone holding the temporary sound code can check its label.
// No account, location, encounter or list of active signals is stored here.
export class Broadcasts {
  constructor(sql, temporary = false) {
    this.sql = sql
    sql.exec(`CREATE ${temporary ? 'TEMP' : ''} TABLE IF NOT EXISTS signals (
      sender TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, kind TEXT
    )`)
    if (!temporary && ![...sql.exec('PRAGMA table_info(signals)')].some(column => column.name === 'kind')) {
      // Old unlabeled codes stay unreadable until they expire.
      sql.exec('ALTER TABLE signals ADD COLUMN kind TEXT')
    }
    sql.exec('CREATE INDEX IF NOT EXISTS signal_expiry ON signals(expires)')
  }

  prune() {
    this.sql.exec('DELETE FROM signals WHERE expires<=?', Date.now())
    return this.sql.exec('SELECT min(expires) AS next FROM signals').one().next
  }

  signal(action, sender, code, duration = 30, kind) {
    this.prune()
    if (action === 'signal') {
      this.sql.exec('INSERT OR REPLACE INTO signals VALUES (?,?,?,?)', sender, code, Date.now() + duration * 1000, kind)
    } else if (action === 'stop') {
      this.sql.exec('DELETE FROM signals WHERE sender=? AND code=?', sender, code)
    } else if (action === 'check') {
      return this.sql.exec('SELECT max(kind) AS kind FROM signals WHERE code=? AND sender<>?', code, sender).one().kind
    }
  }
}

async function hash(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

export async function signalRequest(request, registry, isMember = () => false) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
  const fail = status => Response.json({ error: 'Signal unavailable.' }, { status, headers })
  if (request.method !== 'POST') return fail(405)
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return fail(403)
  if (Number(request.headers.get('Content-Length') ?? Infinity) > 256) return fail(413)
  const input = await request.json().catch(() => null)
  if (!['check', 'signal', 'stop'].includes(input?.action)) return fail(400)
  const { action, duration = 30 } = input
  if (duration !== 30 && duration !== 300) return fail(400)
  const browser = request.headers.get('Cookie')?.match(/(?:^|; *)sk_signal=([a-f0-9-]{36})(?:;|$)/)?.[1] ?? crypto.randomUUID()
  let code = input.code
  let kind
  if (action === 'signal') {
    // Only a confirmed admission can confer the Member label. The client
    // echoes what it showed before consent, never the source of authority.
    kind = isMember() ? 'member' : 'seeking'
    if (input.kind !== kind) return fail(409)
    code = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replaceAll('+', '-').replaceAll('/', '_')
    const secure = request.url.startsWith('https:') ? '; Secure' : ''
    headers.set('Set-Cookie', `sk_signal=${browser}; Path=/api/nearby; Max-Age=${duration}; HttpOnly; SameSite=Strict${secure}`)
  } else if (typeof code !== 'string' || !/^[\w-]{16}$/.test(code)) return fail(400)
  const heard = await registry.signal(action, await hash(browser), await hash(code), duration, kind)
  if (action === 'check') return Response.json(heard ? { nearby: true, kind: heard } : { nearby: false }, { headers })
  return Response.json(action === 'signal' ? { code } : {}, { headers })
}
