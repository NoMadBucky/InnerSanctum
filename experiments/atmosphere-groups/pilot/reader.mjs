import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { l } from '@atproto/lex-schema'
import { SpaceReader } from '@atproto/lex-space'

// Run explicitly inside the personal PDS. Do not send the account password,
// PDS admin password or personal session to the group host.
const local = 'http://127.0.0.1:3000'
const host = 'https://reading.lounge.fyi'
const handle = 'reader.lounge.fyi'
const proof = '/identity/reader'
const passwordFile = '/data/reader.password'
const [mode, group] = process.argv.slice(2)
assert.ok(['create', 'inbox', 'invites', 'check'].includes(mode))

async function rpc(url, method, { auth, query, body, verb = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${url}/xrpc/${method}?${new URLSearchParams(query)}`, {
    method: verb,
    headers: {
      ...(auth && { authorization: auth }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  })
  const text = await res.text()
  const result = text && res.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : {}
  // Some PDS errors include a private email or other request data.
  if (!res.ok) throw new Error(`${method}: ${res.status} ${result.error}`)
  return result
}

function signOut(session) {
  return rpc(local, 'com.atproto.server.deleteSession', { auth: `Bearer ${session.refreshJwt}`, verb: 'POST' })
}

async function create() {
  assert.equal(process.env.CREATE_READER, '1')
  assert.ok(!existsSync(proof) && !existsSync(passwordFile), 'Inspect or recover the existing account first')
  const email = readFileSync(0, 'utf8').trim()
  assert.ok(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Provide the account email on stdin')
  const { adminPassword } = JSON.parse(readFileSync('/data/secrets.json', 'utf8'))
  const { code } = await rpc(local, 'com.atproto.server.createInviteCode', {
    auth: `Basic ${Buffer.from(`admin:${adminPassword}`).toString('base64')}`,
    body: { useCount: 1 },
  })
  const password = randomBytes(24).toString('base64url')
  writeFileSync(passwordFile, password + '\n', { flag: 'wx', mode: 0o600 })
  const result = await rpc(local, 'com.atproto.server.createAccount', {
    body: { handle, email, password, inviteCode: code },
  })
  assert.equal(result.handle, handle)
  assert.match(result.did, /^did:plc:[a-z2-7]{24}$/)
  writeFileSync(proof, result.did, { flag: 'wx', mode: 0o644 })
  await signOut(result)
  console.log(`Created ${handle}: ${result.did}`)
}

async function participate(session) {
  const { did } = session
  assert.equal(did, readFileSync(proof, 'utf8').trim())
  assert.equal(session.handle, handle)
  const personal = (method, opts) => rpc(local, method, { ...opts, auth: `Bearer ${session.accessJwt}` })
  const read = (schema, uri) => SpaceReader.openSpace(schema, uri, {
    delegationTokenProvider: async space => (await personal('com.atproto.space.getDelegationToken', {
      query: { space: space.toString() },
    })).token,
  })
  async function asReader(method, opts) {
    const { token } = await personal('com.atproto.server.getServiceAuth', {
      query: { aud: 'did:web:reading.lounge.fyi', lxm: method },
    })
    return rpc(host, method, { ...opts, auth: `Bearer ${token}` })
  }

  const mailbox = `at:space/${did}/org.atgrp.inbox/self`
  const inbox = l.space('literal:self', 'org.atgrp.inbox', [
    l.record('any', 'org.atgrp.invite', l.object({ createdAt: l.string({ format: 'datetime' }) })),
  ])
  if (mode === 'inbox') {
    const { space } = await personal('com.atproto.space.createSpace', {
      body: {
        spaceType: 'org.atgrp.inbox', skey: 'self',
        policy: { $type: 'com.atproto.memberspace.policy', publicWrite: true, publicRead: false },
      },
    })
    assert.equal(space, mailbox)
  }
  const owner = read(inbox, mailbox)
  await owner.authorize()
  await assert.rejects(() => SpaceReader.openSpace(inbox, mailbox).authorize(), { error: 'SpaceNotFound' })
  if (mode === 'inbox') {
    console.log('Reader has a private invitation inbox.')
    return
  }

  assert.match(group, /^did:plc:[a-z2-7]{24}$/)
  const query = { group }
  const anon = await rpc(host, 'org.atgrp.internal.getGroup', { query })
  assert.deepEqual(anon, { group: { did: group, handle: 'reading.lounge.fyi' } })
  const { did: resolved } = await rpc(host, 'com.atproto.identity.resolveHandle', {
    query: { handle: anon.group.handle },
  })
  assert.equal(resolved, group)
  const { invites } = await asReader('org.atgrp.internal.getActorInvites', { query })
  const waiting = invites.some(i => i.group.did === group)
  const { group: view } = await asReader('org.atgrp.internal.getGroup', { query })
  assert.equal(view.viewer.member, mode === 'check')
  if (mode === 'invites') {
    if (waiting) {
      let received = false
      for await (const item of owner.allRecords()) {
        if (item.repo === group && item.collection === 'org.atgrp.invite' && item.valid) received = true
      }
      assert.ok(received, 'Invitation listed on the group host but not verified in the inbox')
    }
    console.log('Matching invitation:', waiting)
  } else {
    assert.equal(waiting, false)
    assert.equal(view.joinPolicy, 'invite')
    assert.deepEqual(view.viewer.roles.map(r => r.role), ['member'])
    assert.ok(!view.viewer.actions.includes('invite'))
  }
  for (const type of ['org.atgrp.meta', 'org.atgrp.members']) {
    const schema = l.space('literal:self', type, [])
    const space = `at:space/${group}/${type}/self`
    const reader = read(schema, space)
    const anonymous = SpaceReader.openSpace(schema, space, {})
    await assert.rejects(() => anonymous.authorize(), { error: 'SpaceNotFound' })
    if (mode === 'invites') {
      await assert.rejects(() => reader.authorize(), { error: 'SpaceNotFound' })
    } else {
      await reader.authorize()
      await reader.getLatestCommit({ repo: group })
    }
  }
  console.log(mode === 'invites' ? 'Reader has no group access.' : 'Reader verified both private Spaces.')
}

if (mode === 'create') {
  await create()
} else {
  const password = readFileSync(passwordFile, 'utf8').trim()
  const session = await rpc(local, 'com.atproto.server.createSession', { body: { identifier: handle, password } })
  try {
    await participate(session)
  } finally {
    await signOut(session)
  }
}
