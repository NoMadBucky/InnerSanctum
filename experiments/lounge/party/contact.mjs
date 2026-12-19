import { digest, field, Problem, secret } from '../store.mjs'

const unavailable = () => new Problem('We couldn’t send your message. Please try again later.', 503)

// Reserve the send before yielding to the mail service. Keep only short-lived
// abuse counters; neither the message nor the sender's details go into SQLite.
export class Contact {
  constructor(store, env) {
    this.store = store
    this.env = env
    store.db.exec(`CREATE TABLE IF NOT EXISTS contact_limits (
      bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL
    )`)
  }

  reserve(source) {
    const now = Date.now()
    const { db } = this.store
    this.store.transaction(() => {
      db.prepare('DELETE FROM contact_limits WHERE expires<=?').run(now)
      const day = db.prepare('SELECT bucket,attempts FROM contact_limits WHERE bucket LIKE ?').get('day:%')
      const salt = day?.bucket ?? `day:${secret()}`
      const key = digest(`${salt}:${source}`)
      const sender = db.prepare('SELECT attempts FROM contact_limits WHERE bucket=?').get(key)
      if (sender?.attempts >= 3 || day?.attempts >= 30) {
        throw new Problem('Too many messages. Please try again later.', 429)
      }
      const add = db.prepare(`INSERT INTO contact_limits VALUES (?,1,?)
        ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1`)
      add.run(salt, now + 86_400_000)
      add.run(key, now + 3_600_000)
    })
  }

  async send(body, source) {
    const { EMAIL, SUBKEY_CONTACT_TO } = this.env
    if (!EMAIL || !SUBKEY_CONTACT_TO) throw unavailable()
    const { name = '', email = '', message, website = '' } = body
    if (website || Object.keys(body).some(k => !['name', 'email', 'message', 'website'].includes(k))) {
      throw new Problem('Check the form and try again.')
    }
    const alias = field(name, 80, false)
    const reply = field(email, 254, false)
    const text = field(message, 3000)
    if (/[\r\n\0]/.test(name + email) || text.includes('\0') ||
        (reply && !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(reply))) {
      throw new Problem('Check your name and reply address.')
    }
    this.reserve(source)
    try {
      await EMAIL.send({
        from: 'contact@subkey.party',
        to: SUBKEY_CONTACT_TO,
        subject: 'lounge.fyi administrator · Subkey contact form',
        ...(reply && { replyTo: reply }),
        text: `Name or alias: ${alias || 'Not provided'}\nReply address (unverified): ${reply || 'Not provided'}\n\n${text}`,
      })
    } catch {
      // Provider errors can contain recipient and delivery details.
      throw unavailable()
    }
  }
}
