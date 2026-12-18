import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SpaceReader } from '@atproto/lex-space'
import { account, createPrivateGroup, directory, host, inviteMember } from '../reading-room.mjs'
import { calendarSchema, calendarStore } from './calendar.mjs'
import { checkInSchema, checkInStore } from './check-ins.mjs'
import { mailSchema, mailStore } from './mail.mjs'
import { directoryURL, groupHandle, members } from './roster.mjs'

const path = '/data/family.json'
const didResolver = directory(directoryURL)
const activities = { calendar: calendarSchema, checkins: checkInSchema, mail: mailSchema }
const policy = { publicRead: false, grants: [{ role: 'member', read: true, write: true }] }

async function signIn({ id, port }, create, identifier) {
  const file = `/data/${id}.password`
  if (create && !existsSync(file)) {
    writeFileSync(file, randomBytes(24).toString('base64url'), { flag: 'wx', mode: 0o600 })
  }
  const password = readFileSync(file, 'utf8')
  const session = await account(`http://localhost:${port}`, identifier, didResolver, { password, create })
  return { ...session, id }
}

// An existing lab predates the family handles. Authenticate by pinned DID so
// an interrupted change can resume even if only the directory has been updated.
export async function changeHandles(legacy) {
  const { dids } = JSON.parse(readFileSync(path, 'utf8'))
  const changes = []
  for (const member of members) {
    const { id, handle } = member
    const did = dids[id]
    assert.match(did, /^did:plc:[a-z2-7]{24}$/)
    const seat = await signIn(member, false, did)
    assert.equal(seat.did, did)
    const session = await seat.personal('com.atproto.server.getSession')
    const { alsoKnownAs } = await didResolver.resolve(did)
    const names = [`${id}.test`, handle]
    assert.ok(names.includes(session.handle) && names.some(name => alsoKnownAs.includes(`at://${name}`)))
    const target = legacy ? names[0] : handle
    if (session.handle !== target || !alsoKnownAs.includes(`at://${target}`)) {
      changes.push(() => seat.personal('com.atproto.identity.updateHandle', { handle: target }))
    }
  }
  for (const change of changes) await change()
}

async function provision(seats) {
  const founder = seats.get('natalie')
  const { did: group } = await createPrivateGroup(founder, groupHandle, 'Family Nest')
  for (const [key, schema] of Object.entries(activities)) {
    await founder.cli('space', 'create', group, schema.spaceType, '--skey', key, '--policy', JSON.stringify(policy))
  }
  for (const member of seats.values()) {
    if (member !== founder) await inviteMember(group, founder, member, didResolver, async () => {})
  }
  const dids = Object.fromEntries(Array.from(seats, ([id, member]) => [id, member.did]))
  writeFileSync(path, JSON.stringify({ group, dids }), { flag: 'wx', mode: 0o600 })
}

// Never silently replace a lost identity or repair an unexpected membership change.
export async function openFamily({ setup = false, check = false, legacy = false } = {}) {
  const create = setup && !existsSync(path)
  if (!create && !existsSync(path)) throw new Error('Run node family/setup.mjs setup first')
  const seats = new Map()
  for (const member of members) {
    const handle = legacy ? `${member.id}.test` : member.handle
    const seat = await signIn(member, create, handle)
    assert.ok((await didResolver.resolve(seat.did)).alsoKnownAs.includes(`at://${handle}`))
    const resolution = await seat.personal('com.atproto.identity.resolveHandle', undefined, { handle })
    assert.equal(resolution.did, seat.did)
    seats.set(member.id, seat)
  }
  if (create) await provision(seats)
  const { group, dids } = JSON.parse(readFileSync(path, 'utf8'))
  for (const [id, seat] of seats) assert.equal(seat.did, dids[id])
  assert.equal(new Set([...Object.values(dids), group]).size, members.length + 1)
  const doc = await didResolver.resolve(group)
  assert.ok(doc.alsoKnownAs.includes(`at://${groupHandle}`))
  assert.equal(doc.service.find(s => s.id.endsWith('#atproto_pds')).serviceEndpoint, host)

  const founder = seats.get('natalie')
  const roster = await founder.cli('member', 'list', group)
  assert.ok(!roster.cursor)
  const actual = roster.members.map(m => ({ did: m.actor.did, admin: m.roles.some(r => r.role === 'admin') }))
  const expected = members.map(({ id, admin }) => ({ did: dids[id], admin }))
  const byDid = (a, b) => a.did.localeCompare(b.did)
  assert.deepEqual(actual.sort(byDid), expected.sort(byDid))
  // The other admin slot is reserved for Barry's existing DID, outside this network.
  assert.ok(actual.filter(m => m.admin).length + 1 <= 2)

  const spaces = {}
  for (const [key, schema] of Object.entries(activities)) {
    const space = `at:space/${group}/${schema.spaceType}/${key}`
    spaces[key] = space
    if (check) {
      for (const member of seats.values()) await member.reader(schema, space).authorize()
      const anonymous = SpaceReader.openSpace(schema, space, { didResolver })
      await assert.rejects(() => anonymous.authorize(), { error: 'SpaceNotFound' })
    }
  }

  const names = new Map(members.map(({ id }) => [dids[id], id[0].toUpperCase() + id.slice(1)]))
  const calendar = calendarStore(spaces.calendar, names, async () => {})
  if (create) {
    const tomorrow = Date.now() + 86_400_000
    const time = offset => new Date(tomorrow + offset).toISOString().replace(/\.\d{3}Z$/, 'Z')
    await calendar.save(founder, {
      id: crypto.randomUUID(), parents: [],
      details: { title: 'Pizza night', startsAt: time(0), endsAt: time(3_600_000) },
    })
  }
  return { seats, group, calendar, checkins: checkInStore(spaces.checkins, seats), mail: mailStore(spaces.mail, seats, group) }
}
