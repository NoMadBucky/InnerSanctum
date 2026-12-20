import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { isValidDid } from '@atproto/syntax'
import { Store, digest, field, Problem, secret } from './store.mjs'
import { ContactPhotos } from './contact-photos.mjs'
import { Mailboxes, checkChannel, publicPoint } from './sonic.mjs'
import { Broadcasts } from './party/signals.mjs'
import { PartyRadar, today } from './party/counts.mjs'
import { checkStorage, checkUpload, hostedTotals, pilotLimits, storageUsage } from './budgets.mjs'

const unavailable = () => new Problem('This lounge is unavailable.', 404)
const features = ['post', 'reply', 'delete', 'heart', 'pin', 'plan', 'cancel', 'rsvp', 'seen', 'save']
// Send the destinations only with the authorized cabin, never in the public bundle.
const cabinPrints = [
  { spot: 'lamp', image: '/api/den/spinner.webp', alt: 'Hine’s Emerald with a silver and gold prop, shimmering skirt and chartreuse tail',
    title: 'Musky Theory', href: 'https://muskytheory.com/' },
  { spot: 'mantel', image: '/api/den/loon.webp', alt: 'A common loon gliding across green water',
    title: 'Barry’s photography portfolio', href: 'https://adobe.ly/3VVBUwg' },
]

function phrase() {
  const colors = ['Amber', 'Blue', 'Coral', 'Golden', 'Green', 'Indigo', 'Pink', 'Violet']
  const sounds = ['Bass', 'Beat', 'Bell', 'Drum', 'Guitar', 'Horn', 'Piano', 'Vinyl']
  return `${colors[randomInt(colors.length)]} ${sounds[randomInt(sounds.length)]} ${randomInt(100, 1000)}`
}

function link(input, kind) {
  if (!input) return ''
  const value = field(input, 512)
  // Spotify's "Copy embed code" supplies an iframe. Take only the URL;
  // never store or render the pasted HTML, tracking parameters or permissions.
  const embed = kind === 'music' && value.match(/^<iframe\b[^<>]*?\ssrc=["'](https:\/\/open\.spotify\.com\/embed\/[^"'<>\s]+)["'][^<>]*>\s*<\/iframe>$/i)
  const url = URL.parse(embed ? embed[1] : value)
  if (!url || url.protocol !== 'https:' || url.username || url.password) throw new Problem('Use an HTTPS link.')
  if (kind === 'social') return url.href
  const pattern = kind === 'music' ? /^\/(album|playlist|track|artist)\/[a-zA-Z0-9]{22}$/ : /^\/user\/[\w.-]+$/
  const path = kind === 'music' ? url.pathname.replace(/^\/embed\//, '/') : url.pathname
  if (url.host !== 'open.spotify.com' || !pattern.test(path)) {
    throw new Problem(kind === 'music' ? 'Use a Spotify playlist, track, album or artist link.' : 'Use a Spotify profile link.')
  }
  return path
}

export function username(input) {
  // Only an alias is needed to compare the two phones. Never derive it from
  // a credential, provider handle, DID, or address book.
  if (input === undefined || (typeof input === 'string' && !input.trim())) {
    return `vinyl-${randomBytes(5).toString('hex')}`
  }
  const name = field(input, 24).toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]{1,22}[a-z0-9]$/.test(name)) {
    throw new Problem('Use 3–24 letters or numbers, with hyphens or underscores inside.')
  }
  return name
}

function cardContent(input) {
  if (!['disco', 'synth', 'house', 'y2k', 'today'].includes(input?.design)) throw new Problem('Choose a card design.')
  const card = { design: input.design }
  for (const [key, max] of Object.entries({ intro: 200, name: 80, email: 254, phone: 40, address: 300, feed: 512 })) {
    const text = field(input[key] ?? '', max, false)
    if (text) card[key] = key === 'feed' ? link(text, 'social') : text
  }
  if (card.email && !/^[^\s@?&#]+@[^\s@?&#]+$/.test(card.email)) throw new Problem('Check the email address.')
  if (card.phone && !/^\+?[\d(). -]+$/.test(card.phone)) throw new Problem('Check the phone number.')
  return JSON.stringify(card)
}

function audience(value, feed = false) {
  if (['private', 'crew', 'met', 'members'].includes(value) || (feed && value === 'echoes')) return value
  throw new Problem('Choose who can see this.')
}

// Membership, signing in, and hosting a lounge are three distinct things.
// Both credentials and edges reference the stable person, never a username.
export class PersonalStore extends Store {
  personal = true
  cookie = 'subkey'
  chat = new Map()
  locations = new Map()
  present = new Map()
  callers = new Map()
  videoOffers = new Map()
  #plex

  constructor(file, ownerDid, limits = pilotLimits) {
    if (!isValidDid(ownerDid ?? '')) throw new Error('Set SUBKEY_OWNER_DID to the verified host DID.')
    super(file)
    this.limits = limits
    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS oneDen ON rooms(owner);
      CREATE INDEX IF NOT EXISTS authored_records ON records(author);
      CREATE TABLE IF NOT EXISTS accounts (
        person TEXT PRIMARY KEY REFERENCES people, username TEXT UNIQUE COLLATE NOCASE NOT NULL,
        feedDepth INTEGER NOT NULL DEFAULT 2 CHECK(feedDepth BETWEEN 1 AND 4)
      );
      CREATE TABLE IF NOT EXISTS admissions (
        person TEXT PRIMARY KEY REFERENCES accounts, inviter TEXT REFERENCES admissions,
        depth INTEGER NOT NULL, CHECK((inviter IS NULL AND depth=0) OR (inviter IS NOT NULL AND depth>0))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_founder ON admissions(depth) WHERE depth=0;
      CREATE TRIGGER IF NOT EXISTS valid_parent BEFORE INSERT ON admissions
        WHEN NEW.inviter IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM admissions WHERE person=NEW.inviter AND depth=NEW.depth-1
        ) BEGIN SELECT RAISE(ABORT,'Missing admission chain'); END;
      CREATE TRIGGER IF NOT EXISTS fixed_admission BEFORE UPDATE ON admissions
        BEGIN SELECT RAISE(ABORT,'Cannot change an admission'); END;
      CREATE TABLE IF NOT EXISTS connections (
        a TEXT REFERENCES people, b TEXT REFERENCES people, CHECK(a<b), PRIMARY KEY(a,b)
      );
      CREATE INDEX IF NOT EXISTS reverse_edges ON connections(b,a);
      CREATE ${this.temp} VIEW IF NOT EXISTS edges AS SELECT a AS person,b AS peer FROM connections
        UNION ALL SELECT b,a FROM connections;
      CREATE TABLE IF NOT EXISTS encounters (
        a TEXT REFERENCES admissions, b TEXT REFERENCES admissions, sender TEXT REFERENCES admissions,
        accepted INTEGER NOT NULL DEFAULT 0, expires INTEGER, CHECK(a<b), PRIMARY KEY(a,b)
      );
      CREATE ${this.temp} TABLE IF NOT EXISTS meetings (
        host TEXT PRIMARY KEY, hostSession TEXT NOT NULL, code TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL,
        visitor TEXT UNIQUE, visitorSession TEXT, echo TEXT, phrase TEXT, proof TEXT, confirmation TEXT, meetOnly INTEGER
      );
      CREATE TABLE IF NOT EXISTS shared_profiles (
        person TEXT PRIMARY KEY REFERENCES admissions, social TEXT, spotify TEXT, music TEXT
      );
      CREATE TABLE IF NOT EXISTS onboarding (person TEXT PRIMARY KEY REFERENCES admissions);
      CREATE TABLE IF NOT EXISTS sharing (
        person TEXT PRIMARY KEY REFERENCES admissions,
        card TEXT NOT NULL DEFAULT 'private', feed TEXT NOT NULL DEFAULT 'echoes'
      );
      CREATE TABLE IF NOT EXISTS subkey_cards (
        sender TEXT NOT NULL REFERENCES admissions, recipient TEXT NOT NULL REFERENCES admissions,
        revision TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY(sender,recipient)
      );
      CREATE INDEX IF NOT EXISTS incoming_cards ON subkey_cards(recipient,sender);
      CREATE ${this.temp} TABLE IF NOT EXISTS mail_keys (
        session TEXT PRIMARY KEY, person TEXT NOT NULL, peer TEXT NOT NULL,
        fingerprint TEXT NOT NULL UNIQUE, matched TEXT, expires INTEGER NOT NULL
      );
    `)
    this.photos = new ContactPhotos(this)
    this.sonic = new Mailboxes(this)
    const sql = this.db.sql ?? { exec: (statement, ...params) => {
      const rows = this.db.prepare(statement).all(...params)
      return { one: () => rows[0] }
    } }
    this.signals = new Broadcasts(sql, !!this.temp)
    this.snapshot = new PartyRadar(this)
    const existing = this.db.prepare(`SELECT owner, did FROM rooms LEFT JOIN identities ON owner=person
      WHERE id='badgernomad'`).get()
    if (existing && existing.did !== ownerDid) throw new Error('This den belongs to another DID.')
    this.transaction(() => {
      const id = existing?.owner ?? this.person('badgernomad')
      this.cabinOwner = id
      if (!existing) {
        super.identify(id, ownerDid, 'link')
        this.room(id, { name: 'Barry’s Lounge', icon: 'music' }, false, 'badgernomad')
      }
      const founder = this.db.prepare('SELECT person FROM admissions WHERE depth=0').get()
      if (founder && founder.person !== id) throw new Error('Unexpected founder.')
      if (!founder) {
        this.name(id, 'badgernomad')
        this.db.prepare('INSERT INTO admissions VALUES (?,NULL,0)').run(id)
      }
      // A pre-existing room or friendship is not proof of an invitation.
      if (this.db.prepare(`SELECT 1 FROM rooms WHERE owner NOT IN (SELECT person FROM admissions)
        UNION ALL SELECT 1 FROM edges WHERE person NOT IN (SELECT person FROM admissions)`).get()) {
        throw new Error('Unverified memberships in this trial. Use a separate data directory.')
      }
    })
  }

  guest() {
    return this.seats?.get('Friend') ?? this.person('Guest')
  }

  checkWrite(room, author, textBytes, imageBytes) {
    if (imageBytes) checkUpload(this.db, room, imageBytes, this.limits)
    checkStorage(this, author, textBytes + imageBytes)
  }

  hosting(person) {
    if (this.own(person) !== 'badgernomad' || !this.joined(person)) throw unavailable()
    return { ...hostedTotals(this.db), databaseBytes: this.db.sql?.databaseSize }
  }

  identify(person, did, mode) {
    if (mode === 'attach') {
      const account = this.account(person)
      if (!account?.username || account.did) throw unavailable()
      super.identify(person, did, 'link')
      if (this.joined(person)) this.host(person)
      return person
    }
    if (mode !== 'signin' || this.account(person)) throw unavailable()
    const linked = this.db.prepare('SELECT person FROM identities WHERE did=?').get(did)
    return super.identify(person, did, linked ? 'return' : 'link')
  }

  name(person, input) {
    const value = username(input)
    const previous = this.account(person)?.username
    const other = this.db.prepare('SELECT person FROM accounts WHERE username=?').get(value)
    if (other && other.person !== person) throw new Problem('That Subkey username is taken.', 409)
    this.db.prepare(`INSERT INTO accounts(person,username) VALUES (?,?)
      ON CONFLICT(person) DO UPDATE SET username=excluded.username`).run(person, value)
    this.db.prepare("UPDATE people SET name=? WHERE id=? AND name IN ('Guest',?)").run(value, person, previous ?? null)
  }

  account(id) {
    return this.db.prepare(`SELECT p.*,i.did,a.username FROM people p LEFT JOIN identities i ON p.id=i.person
      LEFT JOIN accounts a ON p.id=a.person WHERE p.id=? AND (i.did IS NOT NULL OR a.person IS NOT NULL)`).get(id)
  }

  // Meeting someone doesn't entitle either person to the other's social profile.
  introduction(id) {
    const { name, username } = this.account(id)
    return { id, name, username, avatar: null }
  }

  joined(person) {
    return !!this.db.prepare('SELECT 1 FROM admissions WHERE person=?').get(person)
  }

  radar() {
    const snapshot = this.snapshot.read()
    if (snapshot.day === today()) return snapshot
    const rings = this.db.prepare('SELECT count(*) AS n FROM admissions GROUP BY depth ORDER BY depth').all()
    return this.snapshot.publish(rings.map(row => row.n))
  }

  direct(person, peer) {
    return !!this.db.prepare('SELECT 1 FROM edges WHERE person=? AND peer=?').get(person, peer)
  }

  contacts(person) {
    return this.db.prepare(`SELECT p.*,a.username FROM edges e JOIN people p ON p.id=e.peer
      JOIN accounts a ON a.person=e.peer WHERE e.person=?`).all(person)
  }

  met(person) {
    return this.db.prepare(`SELECT p.id,p.name,NULL AS avatar,a.username,e.sender,e.accepted FROM encounters e
      JOIN admissions first ON first.person=e.a JOIN admissions second ON second.person=e.b
      JOIN people p ON p.id=CASE WHEN e.a=? THEN e.b ELSE e.a END JOIN accounts a ON a.person=p.id
      WHERE e.a=? OR e.b=? ORDER BY e.rowid DESC`).all(person, person, person)
  }

  known(person, peer) {
    return person !== peer && this.joined(person) && this.joined(peer) &&
      (this.direct(person, peer) || !!this.db.prepare('SELECT 1 FROM encounters WHERE a=? AND b=?').get(...[person, peer].sort()))
  }

  // Membership is the outer boundary, even for "Public". The directory
  // includes only opted-in aliases, card revisions and authorized feed links.
  // Check the same rules again on a direct card read, including after removal.
  shared(person, peer = null) {
    const rows = this.db.prepare(`SELECT a.person AS id, a.username, c.revision, l.social, i.did,
        s.card, coalesce(s.feed,'echoes') AS feed, e.peer IS NOT NULL AS crew, m.a IS NOT NULL AS met
      FROM admissions publisher JOIN accounts a ON a.person=publisher.person
      JOIN admissions viewer ON viewer.person=?
      LEFT JOIN sharing s ON s.person=a.person
      LEFT JOIN edges e ON e.person=viewer.person AND e.peer=a.person
      LEFT JOIN encounters m ON m.a=min(viewer.person,a.person) AND m.b=max(viewer.person,a.person)
      LEFT JOIN subkey_cards c ON c.sender=a.person AND c.recipient=a.person
      LEFT JOIN shared_profiles l ON l.person=a.person
      LEFT JOIN identities i ON i.person=a.person
      WHERE a.person<>viewer.person AND (? IS NULL OR a.person=?) ORDER BY a.username`).all(person, peer, peer)
    return rows.flatMap(row => {
      const allows = scope => scope === 'members' || (scope === 'met' && (row.met || row.crew)) ||
        ((scope === 'crew' || scope === 'echoes') && row.crew)
      const card = allows(row.card) ? row.revision : null
      const social = allows(row.feed) ? row.social : null
      if (!card && !social) return []
      const entry = { id: row.id, username: row.username, name: `@${row.username}`, avatar: null }
      if (card) entry.card = card
      if (social) {
        entry.social = social
        if (new URL(social).hostname === 'bsky.app') entry.did = row.did
      }
      return [entry]
    })
  }

  // Individually sent cards are snapshots independent of audience changes.
  cards(person, peer) {
    if (!this.joined(person)) throw unavailable()
    const read = this.db.prepare('SELECT content FROM subkey_cards WHERE sender=? AND recipient=?')
    const get = (from, to) => JSON.parse(read.get(from, to)?.content ?? 'null')
    // The porch link identifies a room, never a mutable username. Only
    // return its host's audience card, not a copy sent to one contact.
    if (peer === 'badgernomad') {
      const [host] = this.shared(person, this.cabinOwner)
      if (!host?.card) throw unavailable()
      return { username: host.username, received: get(host.id, host.id) }
    }
    if (peer === person) return { mine: get(person, person) }
    const published = this.shared(person, peer)[0]?.card ? get(peer, peer) : null
    if (!this.known(person, peer)) {
      if (!published) throw unavailable()
      return { received: published }
    }
    const direct = get(peer, person)
    return { mine: get(person, person), sent: get(person, peer), received: direct ?? published,
      ...(direct && published && { published }) }
  }

  saveCard(person, peer, card, visibility = 'private') {
    if (!this.joined(person) || (peer !== person && !this.known(person, peer))) throw unavailable()
    if (person === peer) this.db.prepare(`INSERT INTO sharing(person,card) VALUES (?,?)
      ON CONFLICT(person) DO UPDATE SET card=excluded.card`).run(person, card === null ? 'private' : audience(visibility))
    if (card === null) {
      this.db.prepare('DELETE FROM subkey_cards WHERE sender=? AND recipient=?').run(person, peer)
    } else {
      const content = cardContent(card)
      const old = this.db.prepare(`SELECT length(CAST(content AS BLOB)) AS bytes FROM subkey_cards
        WHERE sender=? AND recipient=?`).get(person, peer)
      checkStorage(this, person, Buffer.byteLength(content) - (old?.bytes ?? 0))
      this.db.prepare('INSERT OR REPLACE INTO subkey_cards VALUES (?,?,?,?)')
        .run(person, peer, randomUUID(), content)
    }
  }

  forgetContact(person, peer) {
    this.db.prepare(`DELETE FROM subkey_cards WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)`)
      .run(person, peer, peer, person)
    this.endMail(person, peer)
    this.sonic.forget(person, peer)
    this.photos.remove(person, peer)
  }

  // A fresh fingerprint belongs to one authenticated browser and one
  // intended recipient. The QR, private key and message stay on the phones.
  expireMail() {
    this.db.prepare(`DELETE FROM mail_keys WHERE expires<=? OR NOT EXISTS
      (SELECT 1 FROM sessions s WHERE s.hash=mail_keys.session AND s.person=mail_keys.person AND s.expires>?)`)
      .run(Date.now(), Date.now())
  }

  mailState(session) {
    return this.db.prepare(`SELECT k.peer,k.fingerprint, other.fingerprint IS NOT NULL AS ready FROM mail_keys k
      LEFT JOIN mail_keys other ON other.fingerprint=k.matched AND other.matched=k.fingerprint
        AND other.person=k.peer AND other.peer=k.person
      WHERE k.session=?`).get(session)
  }

  endMail(person, peer) {
    this.db.prepare('DELETE FROM mail_keys WHERE (person=? AND peer=?) OR (person=? AND peer=?)')
      .run(person, peer, peer, person)
  }

  mail(person, token, data) {
    const session = digest(token)
    const fingerprint = field(data.fingerprint, 64)
    if (!/^[a-f0-9]{64}$/.test(fingerprint) || this.who(token) !== person) throw unavailable()
    this.expireMail()
    if (data.action === 'close') {
      this.db.prepare('DELETE FROM mail_keys WHERE session=? AND fingerprint=?').run(session, fingerprint)
      return {}
    }
    const peer = field(data.peer, 36)
    if (!this.known(person, peer)) throw unavailable()
    if (data.action === 'open') {
      if (this.db.prepare('SELECT 1 FROM mail_keys WHERE fingerprint=?').get(fingerprint)) throw unavailable()
      this.db.prepare(`INSERT OR REPLACE INTO mail_keys(session,person,peer,fingerprint,expires) VALUES (?,?,?,?,?)`)
        .run(session, person, peer, fingerprint, Date.now() + 300_000)
    } else if (data.action === 'match') {
      const other = field(data.other, 64)
      const changed = this.db.prepare(`UPDATE mail_keys SET matched=?
        WHERE session=? AND fingerprint=? AND peer=? AND matched IS NULL AND EXISTS (
          SELECT 1 FROM mail_keys k WHERE k.person=? AND k.peer=? AND k.fingerprint=?
            AND (k.matched IS NULL OR k.matched=?))`)
        .run(other, session, fingerprint, peer, peer, person, other, fingerprint)
      if (!changed.changes) throw unavailable()
    } else if (data.action === 'check' || data.action === 'enable') {
      const state = this.mailState(session)
      if (!state?.ready || state.peer !== peer || state.fingerprint !== fingerprint) throw unavailable()
      if (data.action === 'enable') this.transaction(() => this.sonic.enable(person, peer, fingerprint, data.channel))
    } else throw unavailable()
    return {}
  }

  // A saved encounter is not an access edge. Either party can forget it.
  // Later invitations require acceptance and a final check by the inviter.
  crew(person, action, peer) {
    const [a,b] = [person, peer].sort()
    this.expireMeetings()
    const pair = this.db.prepare('SELECT * FROM encounters WHERE a=? AND b=?').get(a,b)
    if (!pair || !this.joined(person) || !this.joined(peer)) throw unavailable()
    if (action === 'forget-meeting') {
      this.db.prepare('DELETE FROM encounters WHERE a=? AND b=?').run(a,b)
      this.forgetContact(person, peer)
    } else if (action === 'invite-crew' && !pair.sender && this.own(person)) {
      this.db.prepare('UPDATE encounters SET sender=?,expires=? WHERE a=? AND b=?')
        .run(person, Date.now() + 7 * 86_400_000, a,b)
    } else if (action === 'accept-crew' && pair.sender === peer && !pair.accepted) {
      this.db.prepare('UPDATE encounters SET accepted=1 WHERE a=? AND b=?').run(a,b)
    } else if (action === 'cancel-crew') {
      this.db.prepare('UPDATE encounters SET sender=NULL,accepted=0,expires=NULL WHERE a=? AND b=?').run(a,b)
    } else if (action === 'confirm-crew' && pair.sender === person && pair.accepted) {
      this.connect(person, peer)
    } else throw unavailable()
  }

  // A friend of a friend is Echo 1. UNION bounds cycles to one visit per
  // person per depth. Only return permitted feeds, never mutuals or paths.
  echoes(person) {
    return this.db.prepare(`WITH RECURSIVE reach(id,depth) AS (
        SELECT ?,0 UNION SELECT e.peer,r.depth+1 FROM reach r JOIN edges e ON r.id=e.person
        WHERE r.depth < (SELECT max(feedDepth) FROM accounts)
      ), shortest AS (SELECT id,min(depth) AS depth FROM reach GROUP BY id)
      SELECT p.id,p.name,a.username,p.avatar,i.did,l.social,s.depth-1 AS echo
      FROM shortest s JOIN accounts a ON a.person=s.id JOIN people p ON p.id=s.id
      JOIN identities i ON i.person=s.id JOIN shared_profiles l ON l.person=s.id
      LEFT JOIN sharing v ON v.person=s.id
      WHERE l.social IS NOT NULL AND coalesce(v.feed,'echoes')='echoes'
        AND s.depth BETWEEN 2 AND a.feedDepth ORDER BY echo,a.username`).all(person)
      .map(p => ({ ...p, did: new URL(p.social).hostname === 'bsky.app' ? p.did : undefined }))
  }

  // Minimal directory for the landing page. No posts, DIDs, or guest lists.
  mix(person) {
    const me = person && this.account(person)
    const info = { seats: this.seats && [...this.seats.keys()] }
    if (!me) return info
    if (!this.joined(person)) return { ...info, pending: true, username: me.username }
    const rooms = this.db.prepare(`SELECT r.id,r.owner,p.name,a.username FROM rooms r
      JOIN accounts a ON r.owner=a.person JOIN people p ON p.id=r.owner
      JOIN members m ON m.room=r.id WHERE m.person=? ORDER BY a.username`).all(person)
    return {
      ...info, username: me.username, linked: !!me.did,
      sonic: this.sonic.count(person),
      onboarding: !!this.db.prepare('SELECT 1 FROM onboarding WHERE person=?').get(person),
      rooms: rooms.filter(r => this.access(person, r.id)).map(r => ({
        id: r.id, mine: r.owner === person, username: r.username,
        name: this.roomName(r.id, r.name),
        audio: [...(this.callers.get(r.id)?.keys() ?? [])].some(id => this.access(id, r.id)),
      })),
    }
  }

  roomName(id, name) {
    return id === 'badgernomad' ? 'Barry’s Lounge' : `${name}’s lounge`
  }

  // The private destination stays server-side until a fresh Crew check at
  // click time. Never accept a URL, Plex token or redirect from a visitor.
  setPlexHost(host) {
    this.#plex = undefined
    if (!host) return
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2}ts\.net$/.test(host)) {
      throw new Error('Expected a Tailscale machine name in SUBKEY_PLEX_HOST.')
    }
    // Plex redirects /web/ back to HTTP behind Serve. Use the HTTPS page directly.
    this.#plex = `https://${host}:8443/web/index.html`
  }

  television(person) {
    if (!this.#plex || !this.access(person, 'badgernomad')) throw unavailable()
    return this.#plex
  }

  own(person) {
    return this.db.prepare('SELECT id FROM rooms WHERE owner=?').get(person)?.id
  }

  canVideo(person, peer, room) {
    return this.direct(person, peer) && this.access(person, room) && this.access(peer, room) &&
      (this.own(person) === room || this.own(peer) === room)
  }

  access(person, room) {
    if (!person || !room) return false
    return !!this.db.prepare(`SELECT 1 FROM rooms r JOIN identities h ON h.person=r.owner
      JOIN members m ON m.room=r.id JOIN admissions i ON i.person=m.person
      WHERE r.id=? AND m.person=? AND (m.person=r.owner OR EXISTS (
        SELECT 1 FROM connections WHERE a=min(m.person,r.owner) AND b=max(m.person,r.owner)))`).get(room, person)
  }

  host(person) {
    const id = this.room(person, { name: 'My lounge', icon: 'sofa' })
    for (const peer of this.contacts(person)) this.addMember(id, peer.id)
  }

  admit(host, visitor) {
    const peer = this.account(visitor)
    if (!this.joined(host) || this.joined(visitor) || !peer?.username) throw unavailable()
    this.db.prepare(`INSERT INTO admissions(person,inviter,depth)
      SELECT ?,person,depth+1 FROM admissions WHERE person=?`).run(visitor, host)
    if (peer.did) this.host(visitor)
  }

  connect(host, visitor) {
    if (!this.joined(host) || !this.joined(visitor) || host === visitor || this.direct(host, visitor)) throw unavailable()
    this.db.prepare('DELETE FROM encounters WHERE a=? AND b=?').run(...[host, visitor].sort())
    this.db.prepare('INSERT INTO connections VALUES (?,?)').run(...[host, visitor].sort())
    const mine = this.own(host)
    const theirs = this.own(visitor)
    if (mine) this.addMember(mine, visitor)
    if (theirs) this.addMember(theirs, host)
  }

  remove(person, peer) {
    if (!this.db.prepare('DELETE FROM connections WHERE a=? AND b=?').run(...[person, peer].sort()).changes) throw unavailable()
    for (const [host, member] of [[person, peer], [peer, person]]) {
      const room = this.own(host)
      if (!room) continue
      if (room === 'badgernomad') this.movies?.revoke(member)
      super.action(host, 'remove', { room, member })
      this.locations.delete(`${room}:${member}`)
      this.present.delete(`${room}:${member}`)
    }
    this.db.prepare('DELETE FROM meetings WHERE host IN (?,?)').run(person, peer)
    this.forgetContact(person, peer)
  }

  expireMeetings() {
    this.db.prepare('UPDATE encounters SET sender=NULL,accepted=0,expires=NULL WHERE expires<=?').run(Date.now())
    this.db.prepare(`DELETE FROM meetings WHERE expires<=?
      OR NOT EXISTS (SELECT 1 FROM sessions WHERE hash=hostSession AND expires>?)
      OR (visitor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sessions WHERE hash=visitorSession AND expires>?))`)
      .run(Date.now(), Date.now(), Date.now())
  }

  meeting(person, action, data, token) {
    this.expireMeetings()
    const session = digest(token)
    if (action === 'offer') {
      if (!this.joined(person) || this.db.prepare('SELECT 1 FROM meetings WHERE visitor=?').get(person)) throw unavailable()
      this.db.prepare('INSERT OR REPLACE INTO meetings (host,hostSession,code,expires) VALUES (?,?,?,?)')
        .run(person, session, randomBytes(12).toString('base64url'), Date.now() + 300_000)
      this.db.prepare('INSERT INTO meeting_points(host,inviterKey) VALUES (?,?)').run(person, publicPoint(data.publicKey))
    } else if (action === 'cancel-meeting') {
      this.db.prepare('DELETE FROM meetings WHERE host=? OR visitor=?').run(person, person)
    } else if (action === 'show-meeting') {
      const shown = this.db.prepare(`UPDATE meetings SET proof=? WHERE host=? AND hostSession=?
        AND phrase=? AND code=? AND proof IS NULL AND confirmation IS NULL`)
        .run(secret(), person, session, field(data.phrase, 40), field(data.code, 16))
      if (!shown.changes) throw unavailable()
      this.db.prepare('UPDATE meeting_points SET channel=? WHERE host=?').run(checkChannel(data.channel), person)
    } else if (action === 'scan-meeting') {
      // The inviter displays the QR. Only the original replying browser may
      // spend it. Only the original inviter receives the confirmation secret.
      const scanned = this.db.prepare(`UPDATE meetings SET proof=NULL, confirmation=?
        WHERE host=? AND visitor=? AND visitorSession=? AND proof=? AND phrase=? AND meetOnly=?
          AND host IN (SELECT host FROM meeting_points WHERE channel=?)`)
        .run(secret(), field(data.host, 36), person, session, field(data.proof, 43),
          field(data.phrase, 40), Number(data.meetOnly === true), checkChannel(data.channel))
      if (!scanned.changes) throw new Problem('This QR is invalid, expired or already used.')
    } else if (action === 'hear' || action === 'meet') {
      const code = field(data.code, 16)
      const host = this.db.prepare('SELECT host FROM meetings WHERE code=? AND visitor IS NULL').get(code)?.host
      if (!host || host === person || this.known(person, host) ||
          this.db.prepare('SELECT 1 FROM meetings WHERE host=? OR visitor=?').get(person, person)) {
        throw new Problem('Ask for a fresh invitation or check your existing connections.')
      }
      const meetOnly = this.joined(person)
      if (action === 'hear') return { inviter: this.introduction(host), meetOnly }
      if (host !== data.host || meetOnly !== (data.meetOnly === true)) throw unavailable()
      this.db.prepare('UPDATE meetings SET visitor=?,visitorSession=?,echo=?,meetOnly=? WHERE code=?')
        .run(person, session, randomBytes(12).toString('base64url'), Number(meetOnly), code)
      const point = publicPoint(data.publicKey)
      if (!this.db.prepare('UPDATE meeting_points SET visitorKey=? WHERE host=? AND inviterKey<>?')
        .run(point, host, point).changes) throw unavailable()
    } else {
      const visitor = field(data.visitor, 36)
      const code = field(data.code, 16)
      if (action === 'hear-back') {
        const heard = this.db.prepare(`UPDATE meetings SET echo=NULL, phrase=?
          WHERE host=? AND hostSession=? AND visitor=? AND code=? AND echo=?`)
          .run(phrase(), person, session, visitor, code, field(data.echo, 16))
        if (!heard.changes) throw new Problem('Listen for this person’s reply.')
        return
      }
      if (action !== 'confirm-meeting') throw unavailable()
      const pairing = this.db.prepare('SELECT channel FROM meeting_points WHERE host=?').get(person)
      const matched = this.db.prepare(`DELETE FROM meetings
        WHERE host=? AND hostSession=? AND visitor=? AND code=? AND confirmation=? AND meetOnly=?`)
        .run(person, session, visitor, code, field(data.confirmation, 43), Number(data.meetOnly === true))
      const member = this.joined(visitor)
      if (!matched.changes || !this.joined(person) || this.direct(person, visitor) || member !== (data.meetOnly === true)) {
        throw unavailable()
      }
      if (!member) {
        this.admit(person, visitor)
        this.db.prepare('INSERT INTO onboarding VALUES (?)').run(visitor)
      }
      this.db.prepare('INSERT OR IGNORE INTO encounters(a,b) VALUES (?,?)').run(...[person, visitor].sort())
      this.sonic.create(person, visitor, pairing?.channel)
    }
  }

  home(person, token = '', outside = false) {
    const account = this.account(person)
    const { me, rooms } = outside ? { me: account ?? { id: person }, rooms: [] } : super.home(person)
    const personal = { seats: this.seats && [...this.seats.keys()] }
    if (!account) return { me, personal, rooms: [] }
    me.username = account.username
    this.expireMeetings()
    if (this.joined(person)) {
      // A personal ring number would identify the origin to direct invitees.
      personal.contacts = this.contacts(person)
      const invite = this.videoOffers.get(person)
      if (!outside && invite?.valid()) personal.videoInvite = {
        id: invite.id, room: invite.room, username: this.account(invite.person).username,
      }
      personal.echoes = this.echoes(person)
      personal.met = this.met(person)
      personal.sonic = this.sonic.list(person)
      personal.storage = storageUsage(this, person)
      if (this.own(person) === 'badgernomad') personal.canCheckHosting = true
      const settings = this.db.prepare('SELECT card,feed FROM sharing WHERE person=?').get(person)
      personal.cardAudience = settings?.card ?? 'private'
      personal.social = this.db.prepare('SELECT social FROM shared_profiles WHERE person=?').get(person)?.social ?? ''
      personal.feedAudience = personal.social ? settings?.feed ?? 'echoes' : 'private'
      personal.shared = this.shared(person)
      if (outside) {
        const card = personal.shared.find(p => p.id === this.cabinOwner)?.card
        const visit = this.access(person, 'badgernomad')
        if (card || visit) personal.cabin = { mine: person === this.cabinOwner, visit, card }
      }
      personal.onboarding = !!this.db.prepare('SELECT 1 FROM onboarding WHERE person=?').get(person)
      // Contact details are fetched only when opening a card. The revision
      // lets an open view notice a withdrawal without polling for its contents.
      const peers = new Map([...personal.contacts, ...personal.met].map(p => [p.id, p]))
      for (const entry of personal.shared) {
        const peer = peers.get(entry.id)
        if (peer && entry.card) peer.card = entry.card
      }
      for (const { sender, recipient, revision } of this.db.prepare(
        'SELECT sender,recipient,revision FROM subkey_cards WHERE sender=? OR recipient=?',
      ).all(person, person)) {
        if (sender === recipient) personal.card = revision
        else {
          const peer = peers.get(sender === person ? recipient : sender)
          if (peer && sender === person) peer.sentCard = revision
          else if (peer) peer.card = (peer.card ?? '') + revision
        }
      }
      if (me.did) {
        personal.feedDepth = this.db.prepare('SELECT feedDepth FROM accounts WHERE person=?').get(person).feedDepth
        if (personal.feedAudience === 'echoes' && personal.feedDepth === 1) personal.feedAudience = 'crew'
      }
    }
    personal.photos = this.photos.home(person)
    const now = Date.now()
    const session = digest(token)
    this.expireMail()
    personal.mail = this.mailState(session)
    const offer = this.db.prepare(`SELECT code,visitor,echo IS NOT NULL AS listening,confirmation,meetOnly,phrase,proof,
      inviterKey AS mine,visitorKey AS theirs FROM meetings JOIN meeting_points USING(host)
      WHERE host=? AND hostSession=?`).get(person, session)
    if (offer) personal.offer = { ...offer, visitor: offer.visitor && this.introduction(offer.visitor) }
    const waiting = this.db.prepare(`SELECT echo,host,meetOnly,phrase,confirmation IS NOT NULL AS scanned,
      visitorKey AS mine,inviterKey AS theirs FROM meetings JOIN meeting_points USING(host)
      WHERE visitor=? AND visitorSession=?`).get(person, session)
    if (waiting) personal.waiting = { ...waiting, host: this.introduction(waiting.host) }
    if (outside) return { me, personal, rooms }
    for (const [key, pin] of this.locations) if (pin.until <= now) this.locations.delete(key)
    for (const [key, entry] of this.present) if (now >= entry.until) this.present.delete(key)
    const allowed = rooms.filter(r => this.access(person, r.id))
    for (const room of allowed) {
      const owner = this.account(room.owner)
      const links = this.db.prepare('SELECT * FROM shared_profiles WHERE person=?').get(room.owner)
      const social = room.owner === person ? personal.social : personal.shared.find(p => p.id === room.owner)?.social
      room.profile = {
        ...owner, social: social || '',
        did: social && new URL(social).hostname === 'bsky.app' ? owner.did : undefined,
        spotify: links?.spotify, music: links?.music,
      }
      room.name = this.roomName(room.id, owner.name)
      if (room.id === 'badgernomad') {
        room.prints = cabinPrints
        room.musky = ['Musky Theory made you anglers too smart.', 'I had an escape plan.', 'You had the figure eight.']
        room.magazine = 'https://badgernomad.lounge.fyi/#feed'
        if (this.#plex || this.movies) room.television = '/api/den/tv'
        if (this.movies) room.movies = true
      }
      room.members = room.members.filter(p => this.access(p.id, room.id))
      // Only people present are visible to guests, never the host's address book.
      room.members = room.members.filter(p => this.present.has(`${room.id}:${p.id}`))
      room.announcing = this.present.get(`${room.id}:${person}`)?.session === session
      room.voices = [...(this.callers.get(room.id)?.keys() ?? [])].filter(id => this.access(id, room.id))
      room.messages = (this.chat.get(room.id) ?? []).filter(m => now - Date.parse(m.createdAt) < 86_400_000)
      this.chat.set(room.id, room.messages)
      room.pins = [...this.locations.values()].filter(p => p.room === room.id && p.until > now && this.access(p.author.id, room.id))
    }
    return { me, rooms: allowed, personal }
  }

  image(person, id) {
    const record = this.db.prepare('SELECT room FROM records WHERE id=?').get(id)
    if (record && this.access(person, record.room)) return super.image(person, id)
  }

  action(person, action, data, token) {
    const account = this.account(person)
    if (!account) throw unavailable()
    if (action === 'username') return this.name(person, data.username)
    if (!account.username) throw new Problem('Choose your Subkey username first.')
    if (['send-note', 'collect-note', 'delete-note', 'unpair-notes'].includes(action)) return this.sonic.action(person, action, data)
    if (action === 'clear-former' && this.joined(person)) {
      // Let an author reclaim space without restoring read access to a room.
      this.db.prepare(`DELETE FROM records WHERE author=? AND room NOT IN
        (SELECT room FROM members WHERE person=?)`).run(person, person)
      return
    }
    if (action === 'decline-video') {
      const invite = this.videoOffers.get(person)
      if (!invite || invite.id !== data.id) throw unavailable()
      return invite.decline()
    }
    if (action.startsWith('photo-')) return this.photos.action(person, action, data)
    if (action === 'save-card') return this.saveCard(person, person, data.card, data.cardAudience)
    if (action === 'share-card') {
      const peer = field(data.peer, 36)
      if (peer === person) throw unavailable()
      return this.saveCard(person, peer, data.card)
    }
    if (action === 'profile' || action === 'onboard') {
      const onboarding = action === 'onboard'
      if (onboarding) {
        if (!this.db.prepare('DELETE FROM onboarding WHERE person=?').run(person).changes) throw unavailable()
        if (data.card) this.saveCard(person, person, data.card, data.cardAudience)
        else if (data.cardAudience && data.cardAudience !== 'private') throw new Problem('Create a card first.')
      } else if (data.username !== undefined) this.name(person, data.username)
      if (data.feedDepth !== undefined) {
        if (!this.own(person) || ![1, 2, 3, 4].includes(Number(data.feedDepth))) throw unavailable()
        this.db.prepare('UPDATE accounts SET feedDepth=? WHERE person=?').run(Number(data.feedDepth), person)
      }
      if (data.feedAudience !== undefined || data.shareSocial !== undefined || data.social !== undefined || data.spotify !== undefined || data.music !== undefined) {
        if (!account.did || !this.own(person)) throw unavailable()
        const old = this.db.prepare('SELECT * FROM shared_profiles WHERE person=?').get(person)
        const scope = data.feedAudience !== undefined ? audience(data.feedAudience, true) :
          data.shareSocial === undefined ? undefined : data.shareSocial === true ? 'echoes' : 'private'
        if (scope) this.db.prepare(`INSERT INTO sharing(person,feed) VALUES (?,?)
          ON CONFLICT(person) DO UPDATE SET feed=excluded.feed`).run(person, scope)
        const social = !scope ? old?.social ?? null : scope === 'private' ? null :
          link(data.social, 'social') || `https://bsky.app/profile/${account.did}`
        this.db.prepare('INSERT OR REPLACE INTO shared_profiles VALUES (?,?,?,?)').run(person,
          social, data.spotify === undefined ? old?.spotify ?? null : link(data.spotify, 'spotify'),
          data.music === undefined ? old?.music ?? null : link(data.music, 'music'))
      }
      if (!onboarding && data.name !== undefined) {
        const name = field(data.name, 40, false) || this.account(person).username
        return super.action(person, 'profile', { name })
      }
      return
    }
    if (['hear', 'meet', 'offer', 'cancel-meeting', 'hear-back', 'show-meeting', 'scan-meeting', 'confirm-meeting'].includes(action)) {
      return this.meeting(person, action, data, token)
    }
    if (action === 'disconnect-peer') return this.remove(person, field(data.peer, 36))
    if (['forget-meeting', 'invite-crew', 'accept-crew', 'cancel-crew', 'confirm-crew'].includes(action)) {
      return this.crew(person, action, field(data.peer, 36))
    }
    const room = field(data.room, 36)
    if (!this.access(person, room)) throw unavailable()
    const author = { id: person, name: account.name, avatar: account.avatar }
    if (action === 'presence') {
      const key = `${room}:${person}`
      if (data.share === true) this.present.set(key, { session: digest(token), until: Date.now() + 15_000 })
      else this.present.delete(key)
    } else if (action === 'chat' || action === 'knock') {
      const messages = this.chat.get(room) ?? []
      const previous = messages.at(-1)
      messages.push({ id: randomUUID(), author, createdAt: new Date().toISOString(),
        answer: action === 'knock' && !!previous?.knock && !previous.answer && previous.author.id !== person,
        text: action === 'knock' ? '' : field(data.text, 1000), knock: action === 'knock' })
      this.chat.set(room, messages.slice(-60))
    } else if (action === 'location') {
      const { lat, lon } = data
      const key = `${room}:${person}`
      if (data.stop === true) return void this.locations.delete(key)
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        throw new Problem('Invalid location.')
      }
      this.locations.set(key, { author, room, lat: +lat.toFixed(3), lon: +lon.toFixed(3), until: Date.now() + 900_000 })
    } else if (features.includes(action)) {
      return super.action(person, action, data)
    } else throw unavailable()
  }
}

// Preview seats deliberately have no path to a persistent DB or OAuth.
export function previewStore() {
  const store = new PersonalStore(':memory:', 'did:web:host.example')
  store.cookie = 'subkey_preview'
  const host = store.db.prepare('SELECT owner FROM rooms').get().owner
  const friend = store.identify(store.person('Maya', 'maya'), 'did:web:maya.example', 'signin')
  const other = store.identify(store.person('Omar', 'omar'), 'did:web:omar.example', 'signin')
  store.name(friend, 'maya')
  store.name(other, 'omar')
  store.admit(host, friend)
  store.admit(friend, other)
  store.connect(host, friend)
  store.connect(friend, other)
  const newcomer = store.identify(store.person('Sam'), 'did:web:sam.example', 'signin')
  store.name(newcomer, 'sam')
  const listener = store.person('Jo')
  store.name(listener, 'jojo')
  store.admit(host, listener)
  store.connect(host, listener)
  store.db.prepare('INSERT INTO encounters(a,b) VALUES (?,?)').run(...[host, other].sort())
  store.seats = new Map([['Host', host], ['Friend', friend], ['Second degree', other], ['New visitor', newcomer],
    ['Passkey only', listener], ['Signed out', store.person('Guest')]])
  const room = 'badgernomad'
  for (const [person, text] of [
    [host, 'Fair warning: the left cushion sinks about six inches.'],
    [friend, 'That’s the best one. I call dibs.'],
    [host, 'You’ll have to take that up with the badger.'],
  ]) store.action(person, 'chat', { room, text })
  store.action(host, 'post', { room, text: 'Leave me a song for the next late-night coding session.' })
  return store
}
