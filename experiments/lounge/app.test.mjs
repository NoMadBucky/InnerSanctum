import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { appFor } from './app.mjs'
import { lounge, spaceOptions, spaceScope } from './spaces.mjs'
import { SpaceService, spaceNetwork } from './space-service.mjs'
import { cidForRawBytes, parseCid } from '@atproto/lex-data'
import { Store } from './store.mjs'
import { previewStore } from './personal.mjs'
import { movieConfig, moviePasses } from './movies/passes.mjs'
import { capacity } from './hosting.mjs'
import { newKey } from './src/soundKeys.ts'
import { openNote, sealNote } from './src/noteKeys.ts'

async function fixture(t, oauth, network, db = new Store(':memory:')) {
  const server = appFor(db, oauth, network && new SpaceService(db, network)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); db.db.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  return async function device(invited = true) {
    let cookie = ''
    let signalCookie = ''
    async function send(path, data, status = 200, headers = {}) {
      const nearby = path === '/api/nearby'
      const res = await fetch(base + path, {
        method: data ? 'POST' : 'GET', redirect: 'manual',
        headers: { cookie: nearby && signalCookie ? `${cookie}; ${signalCookie}` : cookie, Origin: base, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(data),
      })
      assert.equal(res.status, status, `${path} returned ${res.status}`)
      const issued = res.headers.get('set-cookie')?.split(';')[0]
      if (nearby) signalCookie = issued ?? signalCookie
      else cookie = issued ?? cookie
      if (status !== 200 || !res.headers.get('content-type')?.startsWith('application/json')) return res
      return res.json()
    }
    const { me } = await send('/api/start', { invited })
    const act = (action, data, status) => send(`/api/do/${action}`, data, status)
    return { me, act, send, home: () => send('/api/home'), cookie: () => cookie }
  }
}

const fields = { name: 'The Usual', icon: 'sofa' }
const did = 'did:plc:abcdefghijklmnopqrstuvwx'

async function preview(t, store = previewStore()) {
  const device = await fixture(t, null, null, store)
  return async seat => {
    const browser = await device()
    await browser.send('/api/seat', { seat })
    browser.me = (await browser.home()).me
    return browser
  }
}

test('the recipient scans the inviter’s QR; joining Subkey and joining a crew require separate consent', async t => {
  const store = previewStore()
  store.setPlexHost('media.example.ts.net')
  const seat = await preview(t, store)
  const host = await seat('Host')
  const other = await seat('Host')
  const guest = await seat('New visitor')
  const second = await seat('Second degree')
  const room = 'badgernomad'
  const cabin = '/api/den/cabin.webp'
  const { prints, television } = (await host.home()).rooms.find(r => r.id === room)
  assert.equal(prints.length, 2)
  assert.equal(television, '/api/den/tv')
  const artwork = [cabin, '/api/den/cabin-motion.webp', '/api/den/lights.webp', '/api/den/boat.webp', '/api/den/badger.webp',
    '/api/den/windows.webp', '/api/den/windows-still.webp', '/api/den/flex.webp', '/api/den/musky.webp',
    '/api/den/tv.webp', ...prints.map(p => p.image)]
  async function locked(visitor) {
    for (const path of [...artwork, television]) await visitor.send(path, undefined, 404)
    assert.ok(!(await visitor.home()).rooms.some(r => r.id === room || r.musky))
  }
  await locked(second)
  await locked(guest)
  await second.act('chat', { room, text: 'Hello?' }, 404)
  const a = await newKey(), b = await newKey()
  await host.act('offer', {}, 404)
  const { personal: { offer: { code } } } = await host.act('offer', { publicKey: a.share })
  const { inviter } = await guest.act('hear', { code })
  assert.equal(inviter.username, host.me.username)
  assert.equal(inviter.did, undefined)
  await guest.act('meet', { code, host: host.me.id, publicKey: a.share }, 404)
  const { personal: { waiting } } = await guest.act('meet', { code, host: host.me.id, publicKey: b.share })
  assert.ok(waiting.echo && !waiting.proof)
  const otherGuest = await seat('New visitor')
  assert.equal((await otherGuest.home()).personal.waiting, undefined)
  const pair = { code, visitor: guest.me.id }
  await host.act('show-meeting', { code, phrase: 'Not yet' }, 404)
  await other.act('hear-back', { ...pair, echo: waiting.echo }, 400)
  const { personal: { offer: { phrase, theirs } } } = await host.act('hear-back', { ...pair, echo: waiting.echo })
  const tx = await a.pair(theirs), rx = await b.pair(waiting.theirs)
  assert.equal(tx.check, rx.check)
  const { channel } = await tx.recordings()
  assert.equal((await guest.home()).personal.waiting.phrase, phrase)
  await other.act('show-meeting', { code, phrase }, 404)
  const { personal: { offer: { proof } } } = await host.act('show-meeting', { code, phrase, channel })
  assert.ok(proof && !(await guest.home()).personal.waiting.proof)
  const scan = { host: host.me.id, phrase, proof, channel: (await rx.recordings()).channel }
  await guest.act('scan-meeting', { ...scan, channel: '0'.repeat(32) }, 400)
  await host.act('scan-meeting', scan, 400)
  await otherGuest.act('scan-meeting', scan, 400)
  await guest.act('scan-meeting', { ...scan, phrase: 'Wrong' }, 400)
  const scanned = await guest.act('scan-meeting', scan)
  assert.ok(scanned.personal.waiting.scanned && !scanned.personal.waiting.confirmation)
  const { confirmation } = (await host.home()).personal.offer
  await guest.act('scan-meeting', scan, 400)
  await host.act('show-meeting', { code, phrase }, 404)
  await other.act('confirm-meeting', { ...pair, confirmation }, 404)
  await guest.send(cabin, undefined, 404)
  assert.deepEqual((await guest.home()).rooms, [])
  await host.act('photo-ask', { peer: guest.me.id }, 404)
  const admitted = await host.act('confirm-meeting', { ...pair, confirmation })
  await host.act('confirm-meeting', { ...pair, confirmation }, 404)
  assert.ok(admitted.personal.met.some(p => p.id === guest.me.id))
  assert.equal(admitted.personal.sonic[0].channel, channel)
  assert.equal((await guest.home()).personal.invitationDepth, undefined)
  assert.equal((await guest.home()).personal.onboarding, true)
  assert.equal((await guest.act('onboard', {})).personal.onboarding, false)
  await guest.act('onboard', { shareSocial: true }, 404)
  assert.ok(admitted.personal.photos.invitees.includes(guest.me.id))
  const ask = await host.act('photo-ask', { peer: guest.me.id })
  await guest.act('photo-cancel', { id: ask.personal.photos.request.id })
  assert.ok((await guest.home()).personal.met.some(p => p.id === host.me.id))
  await locked(guest)
  await host.act('invite-crew', { peer: guest.me.id })
  await host.act('confirm-crew', { peer: guest.me.id }, 404)
  await host.act('accept-crew', { peer: guest.me.id }, 404)
  await guest.act('accept-crew', { peer: host.me.id })
  await locked(guest)
  await host.act('confirm-crew', { peer: guest.me.id })
  await host.act('photo-ask', { peer: guest.me.id }, 404)
  const { rooms } = await guest.home()
  const peerRoom = rooms.find(r => r.owner === guest.me.id)
  assert.equal(peerRoom.prints, undefined)
  assert.deepEqual(rooms.filter(r => r.musky).map(r => r.id), [room])
  assert.equal(rooms.find(r => r.id === room).musky, 'Damn you, Musky Theory')
  assert.deepEqual(rooms.filter(r => r.magazine).map(r => [r.id, r.magazine]),
    [[room, 'https://badgernomad.lounge.fyi/#feed']])
  assert.deepEqual(rooms.filter(r => r.television === television).map(r => r.id), [room])
  assert.ok(!JSON.stringify(rooms).includes('.ts.net'))
  assert.deepEqual(rooms.find(r => r.id === room).prints, prints)
  assert.ok((await host.home()).rooms.some(r => r.id === peerRoom.id))
  for (const path of artwork) {
    const media = await guest.send(path)
    assert.match(media.headers.get('cache-control'), /no-store/)
    assert.equal(media.headers.get('content-type'), 'image/webp')
    assert.ok((await media.arrayBuffer()).byteLength > 0)
  }
  const redirect = await guest.send(television, undefined, 303)
  assert.equal(redirect.headers.get('location'), 'https://media.example.ts.net:8443/web/index.html')
  assert.equal(redirect.headers.get('referrer-policy'), 'no-referrer')
  assert.match(redirect.headers.get('cache-control'), /no-store/)
  await guest.act('disconnect-peer', { peer: host.me.id })
  await locked(guest)
  assert.ok(!(await guest.home()).rooms.some(r => r.prints || r.magazine))
  assert.ok((await guest.home()).personal.contacts)
  await host.act('invite-crew', { peer: guest.me.id }, 404)
  await host.act('chat', { room: peerRoom.id, text: 'Hello?' }, 404)
})

test('private TV requires a configured Serve host and a live session, including after sign-out', async t => {
  const store = previewStore()
  const seat = await preview(t, store)
  const owner = await seat('Host')
  const crew = await seat('Passkey only')
  const tv = '/api/den/tv'
  assert.ok(!(await owner.home()).rooms.some(r => r.television))
  await owner.send(tv, undefined, 404)
  for (const host of ['example.org', 'https://media.example.ts.net', 'media.example.ts.net:443', 'media.example.ts.net/other']) {
    assert.throws(() => store.setPlexHost(host), /SUBKEY_PLEX_HOST/)
  }
  store.setPlexHost('media.example.ts.net')
  await owner.send(tv, undefined, 303)
  await crew.send(tv, undefined, 303)
  await owner.send('/api/den/marquee', undefined, 404)
  for (const path of ['/api/mix', '/api/home?party=1']) {
    assert.doesNotMatch(JSON.stringify(await crew.send(path)), /television|\.ts\.net/)
  }
  const cookie = crew.cookie()
  await crew.send('/api/sign-out', {})
  for (const path of [tv, '/api/home', '/api/den/cabin.webp', '/api/den/tv.webp']) {
    await crew.send(path, undefined, 401, { cookie })
  }
  await owner.send(tv, undefined, 303)
})

test('movie handoffs are one-use, Crew-only and tied to the original session', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const store = previewStore()
  const key = 'a'.repeat(43)
  const origin = 'https://movies.example.org'
  const env = { SUBKEY_MOVIES_KEY: key, SUBKEY_MOVIES_ORIGIN: origin }
  const { marqueeKey } = movieConfig(env)
  const pick = { title: 'Snow', poster: 'data:image/jpeg;base64,ZmFrZQ==', until: Date.now() + 8 * 3_600_000 }
  let requests = 0, during
  store.movies = moviePasses(store, env, async (url, options) => {
    requests++
    assert.equal(url, `${origin}/marquee`)
    assert.equal(options.redirect, 'error')
    assert.deepEqual(options.headers, { Authorization: `Bearer ${marqueeKey}` })
    await during?.()
    return Response.json({ ...pick, extra: key })
  })
  const seat = await preview(t, store)
  const host = await seat('Host')
  const crew = await seat('Passkey only')
  const second = await seat('Second degree')
  const guest = await seat('New visitor')
  const tv = '/api/den/tv'
  const screen = '/api/den/marquee'
  await guest.send(tv, undefined, 404)
  await second.send(tv, undefined, 404)
  await guest.send(screen, undefined, 404)
  await second.send(screen, undefined, 404)
  assert.equal(requests, 0)
  assert.doesNotMatch(JSON.stringify(await crew.home()), /movies\.example\.org|Bearer /)
  const check = (data, status = 200, auth = key) =>
    guest.send('/api/den/movie-access', data, status, { Authorization: `Bearer ${auth}` })
  async function ticket(viewer) {
    const page = await viewer.send(tv)
    assert.match(page.headers.get('content-security-policy'), /form-action https:\/\/movies\.example\.org;/)
    assert.match(page.headers.get('cache-control'), /no-store/)
    const text = await page.text()
    assert.ok(text.includes(`action="${origin}/enter" method="post"`) && !text.includes(key))
    return { code: text.match(/name="code" value="([\w-]{43})"/)[1] }
  }
  const expired = await ticket(crew)
  t.mock.timers.tick(60_000)
  await check(expired, 404)
  const timed = await check(await ticket(crew))
  t.mock.timers.tick(6 * 3_600_000)
  await check(timed, 404)
  const closed = await check(await ticket(crew))
  assert.deepEqual(await check({ ...closed, close: true }), { closed: true })
  await check(closed, 404)
  const code = await ticket(crew)
  await check(code, 404, 'wrong')
  await check(code, 404, marqueeKey)
  assert.deepEqual(await crew.send(screen), pick)
  const pass = await check(code)
  await check(code, 404)
  assert.deepEqual(await crew.send(screen), pick)
  assert.deepEqual(await check(pass), { valid: true })
  const pending = await ticket(crew)
  during = () => host.act('disconnect-peer', { peer: crew.me.id })
  await crew.send(screen, undefined, 404)
  during = null
  await crew.send(screen, undefined, 404)
  assert.equal(requests, 3)
  await check(pass, 404)
  await check(pending, 404)
  await crew.send(tv, undefined, 404)
  const owner = await check(await ticket(host))
  assert.deepEqual(await host.send(screen), pick)
  await host.send('/api/sign-out', {})
  await host.send(screen, undefined, 401)
  await check(owner, 404)
})

async function confirm(host, guest, meetOnly = false) {
  const a = await newKey(), b = await newKey()
  const { code } = (await host.act('offer', { publicKey: a.share })).personal.offer
  const { inviter } = await guest.act('hear', { code })
  const { echo, theirs } = (await guest.act('meet', { code, host: inviter.id, meetOnly, publicKey: b.share })).personal.waiting
  const pair = { code, visitor: guest.me.id, meetOnly }
  const offer = (await host.act('hear-back', { ...pair, echo })).personal.offer
  const { phrase } = offer
  const sender = await (await a.pair(offer.theirs)).recordings()
  const recipient = await (await b.pair(theirs)).recordings()
  const { proof } = (await host.act('show-meeting', { code, phrase, channel: sender.channel })).personal.offer
  await guest.act('scan-meeting', { host: inviter.id, phrase, proof, meetOnly, channel: recipient.channel })
  const { confirmation } = (await host.home()).personal.offer
  await host.act('confirm-meeting', { ...pair, confirmation })
  return { sender, recipient }
}

test('Sonic mail is bound to one confirmed pair, survives Crew promotion and ends on removal', async t => {
  const seat = await preview(t)
  const host = await seat('Host'), guest = await seat('New visitor'), friend = await seat('Friend')
  const { sender, recipient } = await confirm(host, guest)
  const other = await confirm(friend, guest, true)
  const from = host.me.id, to = guest.me.id
  const id = crypto.randomUUID()
  const path = `/api/sonic-mail/${id}`
  const clip = new Blob(['private voice note'], { type: 'audio/mp4' })
  const packet = await sealNote(sender, id, from, to, clip)
  const data = { peer: to, channel: sender.channel, id, packet }
  await friend.act('send-note', data, 404)
  await host.act('send-note', data)
  await host.act('send-note', data, 409)
  await friend.send(path, undefined, 404)
  await host.send(path, undefined, 404)
  const res = await guest.send(path)
  assert.match(res.headers.get('cache-control'), /no-store/)
  const bytes = await res.arrayBuffer()
  const opened = await openNote(recipient, id, from, to, bytes)
  assert.equal(opened.type, clip.type)
  assert.equal(await opened.text(), await clip.text())
  assert.equal(recipient.rx.extractable, false)
  await assert.rejects(openNote(other.recipient, id, from, to, bytes))
  await assert.rejects(openNote(recipient, crypto.randomUUID(), from, to, bytes))
  assert.equal((await guest.send('/api/mix')).sonic, 1)
  await host.act('invite-crew', { peer: to })
  await guest.act('accept-crew', { peer: from })
  await host.act('confirm-crew', { peer: to })
  await guest.send(path)
  const video = new Blob(['private video'], { type: 'video/webm' })
  const reply = crypto.randomUUID()
  await guest.act('send-note', { peer: from, channel: recipient.channel, id: reply,
    packet: await sealNote(recipient, reply, to, from, video) })
  const response = await host.send(`/api/sonic-mail/${reply}`)
  assert.equal(await (await openNote(sender, reply, to, from, await response.arrayBuffer())).text(), 'private video')
  await host.act('disconnect-peer', { peer: to })
  await guest.send(path, undefined, 404)
  await host.send(`/api/sonic-mail/${reply}`, undefined, 404)
  await host.act('send-note', data, 404)
  assert.equal((await guest.send('/api/mix')).sonic, 0)
})

test('Earshot pickup is recipient-only, retryable and releases the sender’s space for text, voice and video', async t => {
  const seat = await preview(t)
  const host = await seat('Host'), guest = await seat('New visitor'), other = await seat('Friend')
  const { sender, recipient } = await confirm(host, guest)
  const from = host.me.id, to = guest.me.id
  const before = (await host.home()).personal.storage
  assert.equal(before.limit, 10_000_000)
  await guest.send('/api/hosting', undefined, 404)
  await other.send('/api/hosting', undefined, 404)
  assert.equal((await guest.home()).rooms.some(r => r.owner === from), false)
  for (const type of ['text/plain', 'audio/mp4', 'video/webm']) {
    const id = crypto.randomUUID()
    const clip = new Blob(['An Earshot, not Crew 🎶'], { type })
    const packet = await sealNote(sender, id, from, to, clip)
    const sent = await host.act('send-note', { peer: to, channel: sender.channel, id, packet })
    assert.equal(sent.personal.storage.used, before.used + clip.size + 29)
    assert.equal((await host.send('/api/hosting')).mailBytes, clip.size + 29)
    const { personal } = await guest.send('/api/home?party=1')
    assert.equal(personal.storage.mail, 0)
    assert.equal(JSON.stringify(personal).includes('An Earshot'), false)
    const { expires } = personal.sonic[0].notes[0]
    const receipt = { peer: from, channel: sender.channel, id, expires }
    const path = `/api/sonic-mail/${id}`
    await other.act('collect-note', receipt, 404)
    await host.act('collect-note', { ...receipt, peer: to }, 404)
    await guest.act('collect-note', { ...receipt, expires: expires - 1 }, 404)
    // A read alone (interrupted save, reload, etc.) must not consume the envelope.
    const bytes = await (await guest.send(path)).arrayBuffer()
    assert.deepEqual(await (await guest.send(path)).arrayBuffer(), bytes)
    const local = await openNote(recipient, id, from, to, bytes)
    assert.equal(local.type, type)
    assert.equal(await local.text(), await clip.text())
    await guest.act('collect-note', receipt)
    await guest.act('collect-note', receipt)
    await guest.send(path, undefined, 404)
    assert.equal((await guest.send('/api/mix')).sonic, 0)
    assert.equal((await host.send('/api/hosting')).mailBytes, 0)
    assert.deepEqual((await host.home()).personal.storage, before)
  }
})

test('either Earshot can remove recordings; limits and expiry apply before mailbox cleanup', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const seat = await preview(t)
  const host = await seat('Host'), guest = await seat('New visitor')
  const { sender } = await confirm(host, guest)
  const data = { peer: guest.me.id, channel: sender.channel, packet: Buffer.alloc(100).toString('base64') }
  const ids = Array.from({ length: 8 }, () => crypto.randomUUID())
  for (const id of ids) await host.act('send-note', { ...data, id })
  await host.act('send-note', { ...data, id: crypto.randomUUID() }, 413)
  await host.act('delete-note', { ...data, id: ids[0] })
  await guest.send(`/api/sonic-mail/${ids[0]}`, undefined, 404)
  await guest.act('delete-note', { ...data, peer: host.me.id, id: ids[1] })
  assert.equal((await guest.send('/api/mix')).sonic, 6)
  assert.equal((await host.home()).personal.storage.mail, 600)
  t.mock.timers.tick(7 * 86_400_000)
  assert.equal((await host.home()).personal.storage.mail, 0)
  await guest.send(`/api/sonic-mail/${ids[2]}`, undefined, 404)
  assert.deepEqual((await guest.home()).personal.sonic[0].notes, [])
  await host.act('send-note', { ...data, id: ids[0] })
  await guest.act('forget-meeting', { peer: host.me.id })
  await guest.send(`/api/sonic-mail/${ids[0]}`, undefined, 404)
  assert.deepEqual((await host.home()).personal.sonic, [])
})

test('a date-only radar stays frozen until the first count of the next UTC day', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 31, 23, 45, 12) })
  const store = previewStore()
  t.after(() => store.db.close())
  // The previous Worker saved the day but not the time of its count.
  store.db.exec(`INSERT INTO radar VALUES (1,'2026-12-31','[1]')`)
  assert.deepEqual(store.radar(), { day: '2026-12-31', asOf: null, rings: [1] })
  t.mock.timers.tick(32 * 60_000)
  const snapshot = { day: '2027-01-01', asOf: '2027-01-01T00:17Z', rings: [1, 2, 1] }
  assert.deepEqual(store.radar(), snapshot)
  t.mock.timers.tick(3_600_000)
  assert.deepEqual(store.radar(), snapshot)
})

test('a second-generation invitation stays at its original depth through a shorter path, a new meeting and a disconnection', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 18, 12) })
  const db = previewStore()
  const seat = await preview(t, db)
  const host = await seat('Host')
  const friend = await seat('Friend')
  const guest = await seat('New visitor')
  const radar = () => host.send('/radar')
  const initial = { day: '2026-12-18', asOf: '2026-12-18T12:00Z', rings: [1, 2, 1], preview: true }
  assert.deepEqual(await radar(), initial)
  await confirm(friend, guest)
  await guest.act('onboard', { shareSocial: true, feedDepth: '2' })
  assert.deepEqual(await radar(), initial)
  assert.equal((await host.home()).personal.echoes.length, 0)
  await friend.act('invite-crew', { peer: guest.me.id })
  await guest.act('accept-crew', { peer: friend.me.id })
  await friend.act('confirm-crew', { peer: guest.me.id })
  const [echo] = (await host.home()).personal.echoes
  assert.equal(echo.echo, 1)
  assert.equal(echo.did, guest.me.did)
  await confirm(host, guest, true)
  assert.equal((await guest.home()).personal.onboarding, false)
  assert.ok((await host.home()).personal.met.some(p => p.id === guest.me.id))
  await guest.send('/api/den/cabin.webp', undefined, 404)
  await host.act('invite-crew', { peer: guest.me.id })
  await guest.act('accept-crew', { peer: host.me.id })
  await host.act('confirm-crew', { peer: guest.me.id })
  assert.equal((await host.home()).personal.echoes.length, 0)
  await guest.send('/api/den/cabin.webp')
  t.mock.timers.tick(86_400_000)
  assert.deepEqual(await radar(), { day: '2026-12-19', asOf: '2026-12-19T12:00Z', rings: [1, 2, 2], preview: true })
  await host.act('disconnect-peer', { peer: guest.me.id })
  await guest.send('/api/den/cabin.webp', undefined, 404)
  assert.equal((await host.home()).personal.echoes.length, 1)
  await guest.act('profile', { feedDepth: 1 })
  assert.deepEqual((await host.home()).personal.echoes, [])
  await guest.act('profile', { shareSocial: false })
  assert.ok(!JSON.stringify(await friend.home()).includes(guest.me.did))
  t.mock.timers.tick(86_400_000)
  assert.deepEqual(await radar(), { day: '2026-12-20', asOf: '2026-12-20T12:00Z', rings: [1, 2, 2], preview: true })
  assert.throws(() => db.db.prepare('UPDATE admissions SET depth=1 WHERE person=?').run(guest.me.id))
})

test('a private card is opt-in, directional, scoped to one confirmed contact and removable', async t => {
  const seat = await preview(t)
  const host = await seat('Host')
  const guest = await seat('New visitor')
  const friend = await seat('Friend')
  const mine = { design: 'synth', intro: 'Collecting singles', name: 'J', email: 'j@example.org',
    phone: '+1 555 0100', address: 'Box 7', feed: 'https://example.org/feed' }
  const path = `/api/cards/${guest.me.id}`
  await guest.act('save-card', { card: mine }, 404)
  await host.act('share-card', { peer: guest.me.id, card: mine }, 404)
  await confirm(host, guest)
  await guest.act('onboard', { card: { ...mine, feed: 'javascript:alert(1)' } }, 400)
  assert.equal((await guest.home()).personal.onboarding, true)
  await guest.act('onboard', { card: mine })
  assert.deepEqual((await guest.send(path)).mine, mine)
  assert.equal((await host.send(path)).received, null)
  assert.ok(!JSON.stringify(await host.home()).includes(guest.me.did))
  const card = { design: 'disco', email: mine.email, feed: mine.feed }
  await guest.act('share-card', { peer: host.me.id, card: { ...card, did: guest.me.did, unknown: true } })
  await guest.act('save-card', { card: null })
  assert.deepEqual((await host.send(path)).received, card)
  assert.equal((await host.send(path)).sent, null)
  assert.ok(!JSON.stringify(await host.home()).includes(mine.email))
  await friend.send(path, undefined, 404)
  await guest.act('share-card', { peer: friend.me.id, card }, 404)
  await host.act('invite-crew', { peer: guest.me.id })
  await guest.act('accept-crew', { peer: host.me.id })
  await host.act('confirm-crew', { peer: guest.me.id })
  assert.deepEqual((await host.send(path)).received, card)
  await guest.act('share-card', { peer: host.me.id, card: null })
  assert.equal((await host.send(path)).received, null)
  await guest.act('share-card', { peer: host.me.id, card })
  await host.act('disconnect-peer', { peer: guest.me.id })
  await host.send(path, undefined, 404)
  await confirm(host, guest, true)
  assert.equal((await host.send(path)).received, null)
  await guest.act('share-card', { peer: host.me.id, card })
  await guest.act('forget-meeting', { peer: host.me.id })
  await host.send(path, undefined, 404)
})

test('card and feed audiences follow confirmed meetings and Crew, never signals or pending accounts', async t => {
  const seat = await preview(t)
  const host = await seat('Host')
  const crew = await seat('Friend')
  const met = await seat('Second degree')
  const guest = await seat('New visitor')
  const anon = await seat('Signed out')
  const path = `/api/cards/${host.me.id}`
  const card = { design: 'y2k', intro: 'Sunset radio', email: 'radio@example.org' }
  const shared = async viewer => (await viewer.home()).personal.shared?.find(p => p.id === host.me.id)
  const canSeeFeed = async viewer => JSON.stringify(await viewer.home()).includes(host.me.did)
  const publish = cardAudience => host.act('save-card', { card, cardAudience })
  const feed = feedAudience => host.act('profile', { feedAudience })
  await publish('members')
  await feed('members')
  for (const viewer of [anon, guest]) {
    assert.equal(await shared(viewer), undefined)
    await viewer.send(path, undefined, 404)
    assert.equal(await canSeeFeed(viewer), false)
  }
  await confirm(crew, guest)
  const setup = { card, cardAudience: 'met', feedAudience: 'crew' }
  await guest.act('onboard', { ...setup, cardAudience: 'web' }, 400)
  await guest.act('onboard', { ...setup, feedAudience: 'web' }, 400)
  assert.equal((await guest.home()).personal.card, undefined)
  const { personal } = await guest.act('onboard', setup)
  assert.equal(personal.cardAudience, 'met')
  assert.equal(personal.feedAudience, 'crew')
  assert.deepEqual((await crew.send(`/api/cards/${guest.me.id}`)).received, card)
  assert.ok(!JSON.stringify(await crew.home()).includes(guest.me.did))
  assert.deepEqual(await guest.send(path), { received: card })
  assert.equal((await shared(guest)).did, host.me.did)
  assert.ok(!(await guest.home()).rooms.some(r => r.owner === host.me.id))
  assert.ok(!JSON.stringify(await guest.send('/api/mix')).includes(host.me.did))
  await publish('met')
  await feed('crew')
  const { code } = await host.send('/api/nearby', { action: 'signal', kind: 'member' })
  await guest.send('/api/nearby', { action: 'check', code })
  await guest.send(path, undefined, 404)
  assert.equal(await shared(guest), undefined)
  assert.deepEqual((await met.send(path)).received, card)
  assert.equal(await canSeeFeed(met), false)
  assert.equal(await canSeeFeed(crew), true)
  await feed('met')
  await publish('crew')
  assert.equal(await canSeeFeed(met), true)
  assert.equal((await met.send(path)).received, null)
  await host.act('invite-crew', { peer: met.me.id })
  await met.act('accept-crew', { peer: host.me.id })
  assert.equal((await met.send(path)).received, null)
  await host.act('confirm-crew', { peer: met.me.id })
  assert.deepEqual((await met.send(path)).received, card)
  assert.equal(await canSeeFeed(met), true)
  await host.act('disconnect-peer', { peer: met.me.id })
  await met.send(path, undefined, 404)
  assert.equal(await canSeeFeed(met), false)
  await feed('private')
  await publish('private')
  assert.equal(await canSeeFeed(crew), false)
  assert.equal((await crew.send(path)).received, null)
})

test('the porch links to the cabin owner’s audience card, never a namesake, direct copy or lounge grant', async t => {
  const seat = await preview(t)
  const host = await seat('Host')
  const friend = await seat('Passkey only')
  const pending = await seat('New visitor')
  const path = '/api/cards/badgernomad'
  const card = { design: 'house', intro: 'Come for the records' }
  const direct = { design: 'disco', phone: '+1 555 0100' }
  await host.act('profile', { username: 'new-alias' })
  await friend.act('profile', { username: 'badgernomad' })
  await friend.act('save-card', { card: direct, cardAudience: 'members' })
  await host.act('share-card', { peer: friend.me.id, card: direct })
  await host.act('save-card', { card, cardAudience: 'members' })
  await pending.send(path, undefined, 401, { cookie: '' })
  await pending.send(path, undefined, 404)
  assert.equal((await pending.send('/api/home?party=1')).personal.cabin, undefined)
  assert.deepEqual(await friend.send(path), { username: 'new-alias', received: card })
  assert.equal((await friend.send('/api/home?party=1')).personal.cabin.visit, true)
  await host.act('disconnect-peer', { peer: friend.me.id })
  assert.deepEqual(await friend.send(path), { username: 'new-alias', received: card })
  const party = await friend.send('/api/home?party=1')
  assert.ok(party.personal.cabin.card && !party.personal.cabin.visit)
  assert.ok(!JSON.stringify(party).includes(card.intro))
  await friend.send('/api/den/loon.webp', undefined, 404)
  await host.act('save-card', { card, cardAudience: 'crew' })
  await friend.send(path, undefined, 404)
  assert.equal((await friend.send('/api/home?party=1')).personal.cabin, undefined)
})

test('Spotify embed code becomes a Crew-only soundtrack path, without markup or tracking', async t => {
  const seat = await preview(t)
  const host = await seat('Host')
  const friend = await seat('Friend')
  const path = '/playlist/1234567890123456789012'
  const source = `https://open.spotify.com/embed${path}?utm_source=generator&si=private`
  const code = `<iframe data-testid="embed-iframe" src="${source}" width="100%" height="352" loading="lazy"></iframe>`
  const soundtrack = async () => (await friend.home()).rooms.find(r => r.id === 'badgernomad').profile.music
  await host.act('profile', { music: code })
  assert.equal(await soundtrack(), path)
  assert.ok(!JSON.stringify(await friend.send('/api/home?party=1')).includes(path))
  for (const music of [code.replace('open.spotify.com', 'open.spotify.com.example.org'), `${code}<script></script>`,
    'https://open.spotify.com/embed/user/1234567890123456789012']) {
    await host.act('profile', { music }, 400)
  }
  assert.equal(await soundtrack(), path)
  await host.act('profile', { music: '' })
  assert.equal(await soundtrack(), '')
  await host.act('profile', { music: source })
  assert.equal(await soundtrack(), path)
  await host.act('disconnect-peer', { peer: friend.me.id })
  assert.ok(!JSON.stringify(await friend.home()).includes(path))
})

test('hosts and guests can share a single rounded, revocable pin only inside the chosen lounge', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const seat = await preview(t)
  const host = await seat('Host')
  const member = await seat('Passkey only')
  const outsider = await seat('Second degree')
  const pin = { room: 'badgernomad', lat: 25.123456, lon: -71.234678 }
  const pins = async viewer => (await viewer.home()).rooms.flatMap(r => r.pins)
  await outsider.act('location', pin, 404)
  await member.act('location', { ...pin, lat: 99 }, 400)
  await member.act('location', pin)
  await host.act('location', pin)
  assert.deepEqual(await pins(outsider), [])
  assert.equal((await pins(member)).length, 2)
  await host.act('location', { room: pin.room, stop: true })
  const [guestPin] = await pins(host)
  assert.equal(guestPin.author.id, member.me.id)
  assert.equal(guestPin.lat, 25.123)
  assert.equal(guestPin.lon, -71.235)
  t.mock.timers.tick(900_000)
  assert.deepEqual(await pins(host), [])
  await member.act('location', pin)
  await host.act('disconnect-peer', { peer: member.me.id })
  assert.deepEqual(await pins(host), [])
  await member.act('location', pin, 404)
})

test('passkey-only members can use an alias and a card without publishing a feed or appearing in a room', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const seat = await preview(t)
  const host = await seat('Host')
  const member = await seat('Passkey only')
  const another = await seat('Passkey only')
  const room = 'badgernomad'
  const visible = async () => (await host.home()).rooms.find(r => r.id === room).members.map(p => p.id)
  await member.act('profile', { username: 'MAYA' }, 409)
  const { me } = await member.act('profile', { username: '', name: '' })
  assert.equal(me.name, me.username)
  assert.match(me.username, /^vinyl-[a-f0-9]+$/)
  assert.equal(me.did, null)
  await member.act('profile', { shareSocial: true, social: 'https://example.org/' }, 404)
  await member.act('share-card', { peer: host.me.id, card: { design: 'house' } })
  assert.deepEqual((await host.send(`/api/cards/${me.id}`)).received, { design: 'house' })
  assert.deepEqual(await visible(), [])
  await member.act('presence', { room, share: true })
  assert.deepEqual(await visible(), [me.id])
  assert.equal((await another.home()).rooms[0].announcing, false)
  t.mock.timers.tick(15_000)
  assert.deepEqual(await visible(), [])
})

test('hosted media budgets hold across lounges and a post deletion frees room for another upload', async t => {
  const store = previewStore()
  store.limits = { room: 4, total: 4 }
  const seat = await preview(t, store)
  const host = await seat('Host')
  const friend = await seat('Friend')
  const room = 'badgernomad'
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const mine = (await friend.home()).rooms.find(r => r.owner === friend.me.id).id
  const result = await host.act('post', { image, room, text: '' })
  const target = result.rooms[0].notes.find(n => n.image).id
  await friend.act('post', { image, room, text: '' }, 413)
  await friend.act('post', { image, room: mine, text: '' }, 413)
  await friend.act('post', { text: 'Still here', room })
  assert.equal(capacity(store.db).imageBytes, 4)
  await host.act('delete', { room, target })
  assert.equal(capacity(store.db).imageBytes, 0)
  await friend.act('post', { image, room: mine, text: '' })
})

test('one author budget across rooms, cards and pending mail; cleanup never grants room access', async t => {
  const store = previewStore()
  const seat = await preview(t, store)
  const host = await seat('Host'), friend = await seat('Friend'), guest = await seat('New visitor')
  const { sender } = await confirm(friend, guest)
  const { channel } = sender
  const usage = async () => (await friend.home()).personal.storage
  const room = 'badgernomad'
  const mine = (await friend.home()).rooms.find(r => r.owner === friend.me.id).id
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  await friend.act('post', { room, image, text: '🎶', author: host.me.id })
  const first = (await usage()).used
  assert.ok(first > 4)
  await friend.act('post', { room: mine, image, text: '🎶' })
  assert.equal((await usage()).lounge, first * 2)
  const card = { design: 'today', intro: '🎶' }
  await friend.act('save-card', { card })
  const withCard = await usage()
  assert.equal(withCard.cards, Buffer.byteLength(JSON.stringify(card)))
  store.limits = { ...store.limits, member: withCard.used + 100 }
  const note = { peer: guest.me.id, channel, packet: Buffer.alloc(100).toString('base64') }
  const results = await Promise.allSettled([1, 2].map(() => friend.act('send-note', { ...note, id: crypto.randomUUID() })))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal((await usage()).used, store.limits.member)
  await friend.act('send-note', { ...note, id: crypto.randomUUID() }, 413)
  await friend.act('post', { room, text: 'Too much' }, 413)
  await friend.act('post', { room: mine, image, text: '' }, 413)
  await friend.act('share-card', { peer: guest.me.id, card }, 413)
  await friend.act('save-card', { card: { ...card, intro: 'bigger' } }, 413)
  await friend.act('save-card', { card })
  await friend.act('profile', { username: 'same-person' })
  await friend.act('chat', { room, text: 'Temporary' })
  assert.equal((await usage()).used, store.limits.member)
  await friend.act('save-card', { card: null })
  await friend.act('forget-meeting', { peer: guest.me.id })
  assert.equal((await usage()).used, first * 2)
  const target = (await host.home()).rooms.find(r => r.id === room).notes.find(n => n.image)
  await host.act('reply', { room, target: target.id, text: 'A reply' })
  const hostBefore = (await host.home()).personal.storage.used
  await host.act('disconnect-peer', { peer: friend.me.id })
  assert.equal((await usage()).former, first)
  await friend.send(target.image, undefined, 404)
  await friend.act('clear-former', { author: host.me.id, room: mine })
  assert.equal((await usage()).used, first)
  assert.ok((await host.home()).personal.storage.used < hostBefore)
  assert.ok((await host.home()).rooms.find(r => r.id === room).notes.length)
  await friend.send(target.image, undefined, 404)
  await friend.act('post', { room: mine, image, text: '🎶' })
})

test('the invitee controls capture and approval of a specific photo; refusal preserves access', async t => {
  const seat = await preview(t)
  const host = await seat('Host')
  const peer = await seat('Friend')
  const other = await seat('Second degree')
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const ask = await host.act('photo-ask', { peer: peer.me.id })
  const { id } = ask.personal.photos.request
  const path = `/api/photo-review/${id}`
  await host.act('photo-allow', { id }, 404)
  await host.act('photo-review', { id, image }, 404)
  await peer.act('photo-allow', { id })
  await peer.act('photo-approve', { id }, 404)
  await host.act('photo-review', { id, image })
  await host.act('photo-review', { id, image }, 404)
  await host.act('photo-approve', { id }, 404)
  await host.send(path)
  await peer.act('photo-approve', { id }, 404)
  await other.send(path, undefined, 404)
  const photo = await peer.send(path)
  assert.match(photo.headers.get('cache-control'), /no-store/)
  assert.equal(Buffer.from(await photo.arrayBuffer()).toString('base64'), '/9j/2Q==')
  await host.act('photo-save', { id }, 404)
  await peer.act('photo-cancel', { id })
  await host.send(path, undefined, 404)
  await host.act('photo-ask', { peer: peer.me.id }, 404)
  assert.ok((await peer.home()).rooms.some(r => r.id === 'badgernomad'))
})

test('discovery verifies the signal label, ignores self and never creates an Earshot or a grant', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const seat = await preview(t)
  const host = await seat('Host')
  const member = await seat('Second degree')
  const guest = await seat('New visitor')
  const anon = await seat('Signed out')
  const broadcast = { action: 'signal', kind: 'member' }
  const seeking = { action: 'signal', kind: 'seeking' }
  await anon.send('/api/nearby', broadcast, 409)
  await guest.send('/api/nearby', broadcast, 409)
  await host.send('/api/nearby', seeking, 409)
  await host.send('/api/nearby', { action: 'signal' }, 409)
  const pending = await guest.send('/api/nearby', seeking)
  assert.deepEqual(await member.send('/api/nearby', { action: 'check', code: pending.code }), { nearby: true, kind: 'seeking' })
  await guest.send('/api/nearby', { action: 'stop', code: pending.code })
  assert.deepEqual(await member.send('/api/nearby', { action: 'check', code: pending.code }), { nearby: false })
  const { code } = await host.send('/api/nearby', broadcast)
  const query = { action: 'check', code }
  assert.deepEqual(await host.send('/api/nearby', query), { nearby: false })
  for (const listener of [member, guest, anon]) {
    assert.deepEqual(await listener.send('/api/nearby', query), { nearby: true, kind: 'member' })
  }
  const { code: response } = await anon.send('/api/nearby', seeking)
  assert.deepEqual(await host.send('/api/nearby', { ...query, code: response }), { nearby: true, kind: 'seeking' })
  await anon.act('offer', {}, 404)
  await guest.act('offer', {}, 404)
  await guest.act('hear', { code }, 400)
  const offer = (await host.act('offer', { publicKey: (await newKey()).share })).personal.offer
  await anon.send('/api/nearby', { action: 'signal', duration: 301 }, 400)
  const longer = await anon.send('/api/nearby', { ...seeking, duration: 300 })
  t.mock.timers.tick(30_000)
  assert.deepEqual(await member.send('/api/nearby', query), { nearby: false })
  await guest.act('hear', { code: offer.code })
  t.mock.timers.tick(269_999)
  const check = { action: 'check', code: longer.code }
  assert.deepEqual(await member.send('/api/nearby', check), { nearby: true, kind: 'seeking' })
  assert.deepEqual(await anon.send('/api/nearby', check), { nearby: false })
  t.mock.timers.tick(1)
  assert.deepEqual(await member.send('/api/nearby', check), { nearby: false })
  await guest.act('meet', { code: offer.code, host: host.me.id }, 400)
})

test('same names never grant access; revoked and concurrent invitations fail closed', async t => {
  const device = await fixture(t)
  const owner = await device(false)
  const outsider = await device(false)
  const { rooms: [room] } = await owner.home()
  const { rooms: [other] } = await outsider.home()
  assert.equal(room.name, other.name)
  assert.notEqual(other.id, room.id)
  await outsider.act('post', { room: room.id, text: 'no' }, 404)
  await outsider.act('heart', { room: other.id, target: room.notes[0].id }, 404)
  const issue = () => owner.act('invite', { room: room.id })
  const old = await issue()
  const current = await issue()
  await outsider.act('join', { token: old.token }, 404)
  await owner.act('revoke', { room: room.id })
  await outsider.act('join', { token: current.token }, 404)
  const { token } = await issue()
  const third = await device()
  const attempts = await Promise.allSettled([third, outsider].map(d => d.act('join', { token })))
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1)
  assert.equal((await owner.home()).rooms[0].members.length, room.members.length + 1)
  await third.act('join', { token }, 404)
})

test('a member can share and reply; direct image, write and saved access end on removal', async t => {
  const device = await fixture(t)
  const host = await device()
  const guest = await device()
  const { selected: room } = await host.act('create', fields)
  const { token } = await host.act('invite', { room })
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const { rooms: [{ notes: [post] }] } = await host.act('post', {
    room, text: 'Coffee?', place: 'Booth', drawing: true, image, author: guest.me.id,
  })
  assert.equal(post.author.id, host.me.id)
  await guest.send(post.image, undefined, 404)
  await guest.act('join', { token, name: 'Friend' })
  const photo = await guest.send(post.image)
  assert.match(photo.headers.get('cache-control'), /no-store/)
  assert.equal((await photo.arrayBuffer()).byteLength, 4)
  const target = post.id
  for (const action of ['invite', 'pin', 'delete', 'edit', 'remove']) {
    await guest.act(action, { room, target }, 403)
  }
  await guest.act('save', { room, target })
  await guest.act('reply', { room, target, text: 'Yes' })
  const hostView = (await host.home()).rooms[0].notes[0]
  assert.equal(hostView.replies[0].author.id, guest.me.id)
  assert.equal(hostView.saved, false)
  assert.equal((await guest.home()).rooms[0].notes[0].saved, true)
  await host.act('remove', { room, member: guest.me.id })
  assert.deepEqual((await guest.home()).rooms, [])
  await guest.send(post.image, undefined, 404)
  await guest.act('reply', { room, target, text: 'No' }, 404)
  await guest.act('post', { room, text: 'No' }, 404)
  await guest.act('join', { token }, 404)
})

test('local collections validate as Space records; authority and author stay separate', async t => {
  const device = await fixture(t)
  const host = await device()
  const guest = await device()
  const { selected: room } = await host.act('create', fields)
  const { token } = await host.act('invite', { room })
  await guest.act('join', { token })
  const { skey, policy } = spaceOptions(room)
  assert.equal(policy.$type, 'com.atproto.memberspace.policy')
  assert.equal(String(lounge.spaceRefFor(did, skey)), `at:space/${did}/fyi.lounge.room/${room}`)
  const { rooms: [{ plans: [plan] }] } = await guest.act('plan', {
    room, name: 'Brunch', startsAt: '2099-02-10T12:00:00Z', details: '',
  })
  assert.equal(plan.$type, 'fyi.lounge.plan')
  assert.equal(plan.author.id, guest.me.id)
  await host.act('rsvp', { room, target: plan.id })
  assert.equal((await guest.home()).rooms[0].plans[0].going.length, 2)
  await host.act('cancel', { room, target: plan.id }, 403)
  await guest.act('cancel', { room, target: plan.id })
  assert.deepEqual((await host.home()).rooms[0].plans, [])
})

test('only the initiating browser can link a verified DID; returning restores the same profile', async t => {
  // Substitute only the OAuth SDK boundary. No external account, password or PDS.
  let state
  const device = await fixture(t, {
    async authorize(_handle, options) {
      assert.equal(options.scope, 'atproto')
      state = options.state
      return new URL('https://example.org/authorize')
    },
    async callback() { return { session: { did }, state } },
  })
  const first = await device()
  const second = await device()
  const { selected: room } = await first.act('create', fields)
  assert.equal((await second.act('profile', { name: 'A', did })).me.did, null)
  const login = (d, mode) => d.send('/api/oauth', { handle: 'member.example.org', mode })
  const callback = async d => (await d.send('/oauth/callback', undefined, 302)).headers.get('location')
  await login(first, 'link')
  assert.equal(await callback(second), '/#sign-in-failed')
  const old = first.cookie()
  assert.equal(await callback(first), '/#signed-in')
  assert.notEqual(first.cookie(), old)
  await first.send('/api/home', undefined, 401, { cookie: old })
  await login(second, 'link')
  assert.equal(await callback(second), '/#sign-in-failed')
  assert.deepEqual((await second.home()).rooms, [])
  await login(second, 'return')
  assert.equal(await callback(second), '/#signed-in')
  const restored = await second.home()
  assert.equal(restored.me.id, first.me.id)
  assert.equal(restored.me.did, did)
  assert.equal(restored.rooms[0].id, room)
  assert.equal(restored.rooms[0].spaceUri, null)
  await second.send('/api/do/create', fields, 403, { origin: 'https://example.org' })
})

// Use the real SpaceClient and MemberspacePolicyManager against disposable
// XRPC endpoints. Substitute the verified repo snapshots (no live PDSes).
function pilot() {
  const grants = new Set()
  const records = new Map()
  const network = spaceNetwork(async () => { throw new Error('No network in tests') })
  let state, scope, subject, uri, jpeg, cid
  function agent(account) {
    return {
      did: account,
      async getTokenInfo() { return { sub: account, scope } },
      async fetchHandler(path, init) {
        const method = path.split('/xrpc/')[1].split('?')[0]
        if (method === 'com.atproto.repo.uploadBlob') {
          jpeg = init.body
          cid = String(await cidForRawBytes(jpeg))
          return Response.json({ blob: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: jpeg.length } })
        }
        if (method === 'com.atproto.space.getBlob') return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
        const input = init.body && JSON.parse(init.body)
        if (method === 'com.atproto.space.createSpace') {
          assert.equal(account, did)
          assert.equal(input.policy.$type, 'com.atproto.memberspace.policy')
          uri = `at:space/${account}/${input.spaceType}/${input.skey}`
          grants.add(account)
          return Response.json({ space: uri })
        }
        if (method === 'com.atproto.space.getSpace') {
          assert.equal(account, did)
          return Response.json({ space: uri, policy: { $type: 'com.atproto.memberspace.policy' } })
        }
        assert.equal(input.space, uri)
        if (method === 'com.atproto.memberspace.putMembers') {
          assert.equal(account, did)
          const [member] = input.members
          assert.ok(member.read && member.write)
          grants.add(member.did)
          return new Response(null, { status: 200 })
        }
        if (method === 'com.atproto.memberspace.removeMembers') {
          assert.equal(account, did)
          grants.delete(input.dids[0])
          return new Response(null, { status: 200 })
        }
        assert.ok(grants.has(account))
        assert.equal(input.repo, account)
        function put({ collection, record, rkey = `item${records.size}` }) {
          const key = `${uri}/${account}/${collection}/${rkey}`
          if (record.image) record.image.ref = parseCid(record.image.ref.$link)
          records.set(key, { valid: true, repo: account, record, rkey, collection })
          return { uri: key, cid }
        }
        switch (method) {
          case 'com.atproto.space.applyWrites':
            for (const op of input.writes) put({ ...op, record: op.value })
            return Response.json({})
          case 'com.atproto.space.createRecord':
          case 'com.atproto.space.putRecord':
            return Response.json(put(input))
          case 'com.atproto.space.deleteRecord':
            records.delete(`${uri}/${account}/${input.collection}/${input.rkey}`)
            return Response.json({})
          default: throw new Error(`Unexpected method: ${method}`)
        }
      },
    }
  }
  const sdkOpen = network.open
  network.open = (user, name) => {
    const space = sdkOpen(user, name)
    space.allRecords = async function* () {
      if (!grants.has(user.did) || uri !== name) throw new Error('No current grant')
      yield* [...records.values()].reverse()
    }
    return space
  }
  return {
    network, records, grants,
    oauth: {
      async authorize(input, options) {
        state = options.state
        scope = options.scope
        subject = input === 'host.example.org' ? did : input === 'friend.example.org' ? 'did:plc:zyxwvutsrqponmlkjihgfedc' : input
        return new URL('https://example.org/authorize')
      },
      async callback() { return { state, session: agent(subject) } },
    },
    async authenticate(device, mode, handle, wrongAccount = false) {
      await device.send('/api/oauth', { mode, handle })
      assert.equal(scope, mode === 'spaces' ? spaceScope : 'atproto')
      if (wrongAccount) subject = 'did:plc:zzzzzzzzzzzzzzzzzzzzzzzz'
      const response = await device.send('/oauth/callback', undefined, 302)
      assert.equal(response.headers.get('location'), wrongAccount ? '/#spaces-failed' : '/#signed-in')
    },
  }
}

test('Space access requires separate matching consent and a current grant, including on reconnect and image reads', async t => {
  const { network, oauth, authenticate, grants, records } = pilot()
  const device = await fixture(t, oauth, network)
  const owner = await device()
  const friend = await device()
  const outsider = await device()
  await owner.send('/api/oauth', { mode: 'spaces' }, 403)
  await authenticate(owner, 'link', 'host.example.org')
  await authenticate(owner, 'spaces', undefined, true)
  await owner.act('create-space', fields, 403)
  await authenticate(owner, 'spaces')
  const { selected: room, rooms: [space] } = await owner.act('create-space', { ...fields, displayName: 'Host' })
  assert.equal(space.members[0].name, 'Host')
  assert.equal(space.spaceUri, `at:space/${did}/fyi.lounge.room/${room}`)
  assert.equal(records.size, 0)
  await owner.act('invite', { room }, 403)
  await owner.act('grant', { room, did: 'did:plc:unknown' }, 400)
  await authenticate(friend, 'link', 'friend.example.org')
  const friendDid = (await friend.home()).me.did
  await owner.act('grant', { room, did: friendDid })
  assert.ok(grants.has(friendDid))
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.act('post', { room, text: 'Only linked' }, 403)
  await authenticate(friend, 'spaces')
  const { rooms: [{ notes: [item] }] } = await owner.act('post', {
    room, text: 'Our table', image: 'data:image/jpeg;base64,/9j/2Q==', drawing: true, place: 'Window',
  })
  await owner.send(item.image)
  await outsider.send(item.image, undefined, 404)
  await outsider.act('post', { room, text: 'No' }, 404)
  const target = item.id
  await friend.act('grant', { room, did }, 403)
  await friend.act('pin', { room, target }, 403)
  await friend.act('delete', { room, target }, 403)
  await friend.act('reply', { room, target, text: 'Hi' })
  const child = [...records.values()].find(e => e.collection === 'fyi.lounge.reply')
  assert.equal(child.repo, friendDid)
  assert.equal(child.record.subject, `${space.spaceUri}/${did}/fyi.lounge.note/item0`)
  await friend.act('save', { room, target })
  assert.equal(records.size, 2)
  const view = (await owner.home()).rooms[0].notes[0]
  assert.equal(view.saved, false)
  assert.equal(view.replies[0].text, 'Hi')
  await owner.act('pin', { room, target })
  assert.ok((await friend.home()).rooms[0].notes[0].pinned)
  const { rooms: [{ plans: [event] }] } = await friend.act('plan', {
    room, name: 'Lunch', startsAt: '2099-10-15T10:00:00Z', details: 'Bring a friend',
  })
  assert.equal(event.going[0].id, friend.me.id)
  await owner.act('rsvp', { room, target: event.id })
  assert.equal((await friend.home()).rooms[0].plans[0].going.length, 2)
  // Revoke at the PDS with the old local membership still present.
  grants.delete(friendDid)
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.send(item.image, undefined, 404)
  await friend.act('reply', { room, target, text: 'No' }, 502)
  grants.add(friendDid)
  await friend.send('/api/disconnect', {})
  assert.deepEqual((await friend.home()).rooms, [])
  await authenticate(friend, 'spaces')
  assert.equal((await friend.home()).rooms[0].notes[0].saved, true)
  await owner.act('remove', { room, member: friend.me.id })
  assert.ok(!grants.has(friendDid))
  assert.deepEqual((await friend.home()).rooms, [])
  await friend.act('post', { room, text: 'After removal' }, 404)
  await owner.act('delete', { room, target })
  assert.deepEqual((await owner.home()).rooms[0].notes, [])
  await owner.send(item.image, undefined, 404)
})
