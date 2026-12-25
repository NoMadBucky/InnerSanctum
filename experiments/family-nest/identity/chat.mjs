import { randomUUID } from 'node:crypto'

// One room per private trip database. The authenticated seat supplies the
// author for every operation. No message text is sent in a session refresh.
const fields = (input, ...names) => Object.keys(input).length === names.length && names.every(n => Object.hasOwn(input, n))
const cursor = n => Number.isSafeInteger(n) && n >= 0
const pageSize = 40

export function tripChat(db) {
  // Keep the original plan schema and version readable on rollback.
  db.exec(`
    CREATE TABLE IF NOT EXISTS message (
      id INTEGER PRIMARY KEY, person TEXT NOT NULL, sent INTEGER NOT NULL,
      text TEXT NOT NULL, parent INTEGER REFERENCES message(id), nonce TEXT NOT NULL,
      UNIQUE(person, nonce)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reaction (
      message INTEGER REFERENCES message(id), person TEXT NOT NULL, symbol TEXT NOT NULL,
      PRIMARY KEY(message,person,symbol)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS chat_read (person TEXT PRIMARY KEY, through INTEGER NOT NULL) STRICT;
  `)
  const unread = db.prepare(`SELECT count(*) AS total FROM message WHERE person<>? AND text<>''
    AND id>coalesce((SELECT through FROM chat_read WHERE person=?),0)`)
  const mark = db.prepare(`INSERT INTO chat_read VALUES(?,?) ON CONFLICT(person) DO UPDATE
    SET through=excluded.through WHERE through<excluded.through`)
  const find = db.prepare('SELECT person,text FROM message WHERE id=?')
  const latest = db.prepare('SELECT max(id) AS id FROM message')
  const list = db.prepare(`SELECT m.id,m.person,m.text,m.sent,m.parent,p.person AS originalAuthor,m.nonce,
    CASE WHEN m.text<>'' THEN substr(p.text,1,100) END AS originalText
    FROM message m LEFT JOIN message p ON m.parent=p.id
    WHERE m.id<? ORDER BY m.id DESC LIMIT ?`)
  const reactions = db.prepare('SELECT message,person,symbol FROM reaction WHERE message BETWEEN ? AND ? ORDER BY symbol,person')
  const insert = db.prepare('INSERT INTO message(person,sent,text,parent,nonce) VALUES(?,?,?,?,?)')
  const retry = db.prepare('SELECT id,text,parent FROM message WHERE person=? AND nonce=?')
  const add = db.prepare('INSERT OR IGNORE INTO reaction VALUES(?,?,?)')
  const remove = db.prepare('DELETE FROM reaction WHERE message=? AND person=? AND symbol=?')
  const erase = db.prepare("UPDATE message SET text='' WHERE id=? AND person=?")
  const clear = db.prepare('DELETE FROM reaction WHERE message=?')
  // This process is the only writer. Invalidate cached pages across a
  // restart and on changes from either client, including check-in requests.
  // Read positions are per member and returned even when the page is current.
  let revision = randomUUID()
  function count(person) {
    return unread.get(person, person).total
  }
  function handle(input, person, now, reply, native = false) {
    if (fields(input, 'seen')) {
      if (!cursor(input.seen)) return reply(400)
      if (input.seen && find.get(input.seen)) mark.run(person, input.seen)
      return reply(200, { unread: count(person) })
    }
    const conditional = native && input.before === 0 && fields(input, 'before', 'known') &&
      typeof input.known === 'string' && /^[a-f0-9-]{36}$/.test(input.known)
    if (conditional && input.known === revision) return reply(200, { unchanged: true, unread: count(person) })
    if (fields(input, 'before') || conditional) {
      if (!cursor(input.before)) return reply(400)
      const rows = list.all(input.before || Number.MAX_SAFE_INTEGER, pageSize + 1)
      const messages = rows.slice(0, pageSize).reverse()
      const votes = messages.length ? reactions.all(messages[0].id, messages.at(-1).id) : []
      for (const row of messages) {
        // Only the sender's phone needs to reconcile unacknowledged sends.
        if (!native || row.person !== person) delete row.nonce
        row.reactions = votes.filter(v => v.message === row.id)
      }
      const page = { messages, older: rows.length > pageSize, latest: latest.get().id, unread: count(person) }
      if (native && !input.before) page.revision = revision
      return reply(200, page)
    }
    if (fields(input, 'text', 'parent', 'nonce')) {
      const { text, parent, nonce } = input
      if (typeof text !== 'string' || !text.trim() || text.length > 2000 || !cursor(parent) ||
          typeof nonce !== 'string' || !/^[\w-]{16,64}$/.test(nonce)) return reply(400)
      const prior = retry.get(person, nonce)
      if (prior) return prior.text === text.trim() && prior.parent === (parent || null)
        ? reply(200, { id: prior.id }) : reply(409)
      if (parent && !find.get(parent)?.text) return reply(409)
      const saved = insert.run(person, now, text.trim(), parent || null, nonce)
      revision = randomUUID()
      return reply(200, { id: saved.lastInsertRowid })
    }
    if (fields(input, 'id', 'reaction', 'active')) {
      const { id, reaction, active } = input
      if (!cursor(id) || !['👍', '❤️', '😂', '✅'].includes(reaction) || typeof active !== 'boolean') return reply(400)
      if (!find.get(id)?.text) return reply(409)
      const change = active ? add : remove
      if (change.run(id, person, reaction).changes) revision = randomUUID()
      return reply(200)
    }
    if (fields(input, 'remove') && cursor(input.remove)) {
      if (find.get(input.remove)?.person !== person) return reply(403)
      // Replies reference their parent instead of keeping a copy of its text.
      erase.run(input.remove, person)
      revision = randomUUID()
      clear.run(input.remove)
      return reply(200)
    }
    return reply(400)
  }
  return { handle, count }
}
