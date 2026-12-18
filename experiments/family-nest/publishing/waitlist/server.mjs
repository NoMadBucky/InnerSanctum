import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

// Write-only public surface. No account directory, invitations or mail provider.
process.umask(0o077)
const db = new DatabaseSync('/data/waitlist.sqlite')
db.exec(`CREATE TABLE IF NOT EXISTS signup (
  email TEXT PRIMARY KEY COLLATE NOCASE, joined TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT`)
const add = db.prepare('INSERT INTO signup(email) VALUES (?) ON CONFLICT(email) DO NOTHING')

function valid(email) {
  if (!email || email.length > 254 || /[\s\x00-\x1f\x7f]/.test(email)) return false
  const [local, host, ...extra] = email.split('@')
  if (extra.length || !host?.includes('.') || local.length > 64 ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false
  return host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
}

createServer({ requestTimeout: 10_000 }, async (req, res) => {
  const reply = (code, fragment) => {
    res.setHeader('Cache-Control', 'private, no-store')
    if (fragment) res.setHeader('Location', `/join#${fragment}`)
    res.writeHead(code).end()
  }
  if (req.method === 'GET' && req.url === '/health') return reply(204)
  if (req.method !== 'POST' || req.url !== '/waitlist') return reply(404)
  if (req.headers.origin !== 'https://familynest.lounge.fyi') return reply(403)
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return reply(415)
  try {
    let body = ''
    for await (const chunk of req) {
      if (body.length + chunk.length > 1024) return reply(413)
      body += chunk.toString('utf8')
    }
    const form = new URLSearchParams(body)
    const email = form.get('email')?.trim()
    if (form.size !== 1 || !valid(email)) return reply(303, 'invalid')
    add.run(email)
    // Identical for a new signup and a duplicate. Never echo the address.
    return reply(303, 'thanks')
  } catch {
    return reply(303, 'busy')
  }
}).listen(8080, '0.0.0.0')
