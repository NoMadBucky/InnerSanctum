import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { l } from '@atproto/lex-schema'
import { SpaceReader } from '@atproto/lex-space'

const run = promisify(execFile)
export const host = 'http://localhost:2600'
const audience = 'did:web:localhost%3A2600'

export function directory(url) {
  return {
    async resolve(did) {
      const response = await fetch(`${url}/${did}`, { signal: AbortSignal.timeout(10_000) })
      assert.ok(response.ok, `Local directory could not resolve ${did}`)
      const doc = await response.json()
      assert.equal(doc.id, did)
      return doc
    },
  }
}

async function rpc(url, method, { token, body, query, refusal, contentType = 'application/json' } = {}) {
  const response = await fetch(`${url}/xrpc/${method}?${new URLSearchParams(query)}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body && { 'content-type': contentType }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: contentType === 'application/json' ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(15_000),
  })
  const text = await response.text()
  const result = text ? JSON.parse(text) : {}
  if (refusal) {
    assert.ok(!response.ok, `${method} unexpectedly succeeded`)
    assert.equal(result.error, refusal)
  } else {
    assert.ok(response.ok, `${method}: ${response.status} ${result.error} ${result.message}`)
  }
  return result
}

export async function account(pds, handle, didResolver, { password = crypto.randomUUID(), create = true } = {}) {
  const { did, accessJwt } = create
    ? await rpc(pds, 'com.atproto.server.createAccount', {
        body: { handle, password, email: `${handle}@example.com` },
      })
    : await rpc(pds, 'com.atproto.server.createSession', { body: { identifier: handle, password } })
  const doc = await didResolver.resolve(did)
  assert.equal(doc.service.find(s => s.id.endsWith('#atproto_pds')).serviceEndpoint, pds)
  const personal = (method, body, query) => rpc(pds, method, { token: accessJwt, body, query })
  return {
    did,
    personal,
    uploadBlob(bytes) {
      return rpc(pds, 'com.atproto.repo.uploadBlob', {
        token: accessJwt, body: bytes, contentType: 'application/octet-stream',
      })
    },
    async call(method, body, refusal) {
      const { token } = await personal('com.atproto.server.getServiceAuth', undefined, {
        aud: audience, lxm: method,
      })
      return rpc(host, method, { token, body, refusal })
    },
    async cli(...args) {
      const { stdout } = await run('/usr/local/bin/atgrp', args, {
        env: { ATGRP_HOST: host, ATGRP_AS: handle, ATGRP_PASSWORD: password, PDS_URL: pds },
        timeout: 30_000,
      })
      return JSON.parse(stdout)
    },
    reader(schema, uri) {
      return SpaceReader.openSpace(schema, uri, {
        didResolver,
        delegationTokenProvider: async space => {
          const query = { space: space.toString() }
          return (await personal('com.atproto.space.getDelegationToken', undefined, query)).token
        },
      })
    },
  }
}

const inbox = l.space('literal:self', 'org.atgrp.inbox', [
  l.record('any', 'org.atgrp.invite', l.object({ message: l.string() })),
])
// Only the credential exchange is needed for the profile and roster.
const profile = l.space('literal:self', 'org.atgrp.meta', [])
const roster = l.space('literal:self', 'org.atgrp.members', [])
export const message = l.record('any', 'com.example.message', l.object({
  text: l.string(), createdAt: l.string({ format: 'datetime' }), replyTo: l.optional(l.string()),
}))
export const chat = l.space('any', 'com.example.chat', [message])

async function checkPrivateSpace(schema, uri, viewer, didResolver, outsider) {
  // A missing Space also gives SpaceNotFound. Check an allowed reader first.
  await viewer.reader(schema, uri).authorize()
  const anon = SpaceReader.openSpace(schema, uri, { didResolver })
  await assert.rejects(() => anon.authorize(), { error: 'SpaceNotFound' }, `Public Space: ${uri}`)
  if (outsider) {
    await assert.rejects(() => outsider.reader(schema, uri).authorize(), { error: 'SpaceNotFound' },
      `Non-member access: ${uri}`)
  }
}

export async function checkPrivateRoom({ group, members, space }, member, didResolver, outsider) {
  const meta = `at:space/${group}/org.atgrp.meta/self`
  assert.equal(members, `at:space/${group}/org.atgrp.members/self`)
  assert.equal(space, `at:space/${group}/${chat.spaceType}/books`)
  for (const [schema, uri] of [[profile, meta], [roster, members], [chat, space]]) {
    await checkPrivateSpace(schema, uri, member, didResolver, outsider)
  }
}

export async function createPrivateGroup(founder, handle, displayName) {
  return founder.call('org.atgrp.internal.createGroup', {
    handle, displayName, joinPolicy: 'invite', metaPublicRead: false,
  })
}

export async function inviteMember(group, inviter, invitee, didResolver, flush) {
  const { space: mailbox } = await invitee.personal('com.atproto.space.createSpace', {
    spaceType: inbox.spaceType, skey: 'self',
    policy: { $type: 'com.atproto.memberspace.policy', publicWrite: true, publicRead: false },
  })
  await checkPrivateSpace(inbox, mailbox, invitee, didResolver, inviter)
  const { uri: invite } = await inviter.cli('invite', 'send', group, invitee.did, '--message', 'Join us')
  await flush()
  const received = []
  for await (const item of invitee.reader(inbox, mailbox).allRecords()) {
    if (item.valid && item.repo === group && item.collection === 'org.atgrp.invite') {
      received.push(`${mailbox}/${item.repo}/${item.collection}/${item.rkey}`)
    }
  }
  assert.deepEqual(received, [invite])
  const admitted = await invitee.call('org.atgrp.requestJoin', { group, invite: received[0] })
  assert.equal(admitted.status, 'admitted')
}

export async function createRoom(alice, bob, didResolver, flush = async () => {}) {
  const { did: group, members } = await createPrivateGroup(alice, 'reading.groups.test', 'Reading Room')
  assert.equal(new Set([alice.did, bob.did, group]).size, 3)
  assert.equal((await didResolver.resolve(group)).service.find(s => s.id.endsWith('#atproto_pds')).serviceEndpoint, host)
  console.log(`Reading Room: ${group}. Alice is admin.`)

  const policy = { publicRead: false, grants: [{ role: 'member', read: true, write: true }] }
  const { space } = await alice.cli('space', 'create', group, chat.spaceType, '--skey', 'books', '--policy', JSON.stringify(policy))
  await checkPrivateRoom({ group, members, space }, alice, didResolver, bob)
  await inviteMember(group, alice, bob, didResolver, flush)
  assert.deepEqual(await admins(bob, group), [alice.did])
  console.log('Bob read the invitation on his own PDS and joined as a member.')

  const { uri: rule } = await alice.cli('rule', 'set', group, '--title', 'New books', '--text', 'Choose one a month.')
  assert.ok(rule.startsWith(`${members}/${group}/org.atgrp.rule/`))
  return { group, members, rule, space }
}

export async function admins(viewer, group) {
  const { members } = await viewer.cli('member', 'list', group)
  return members.filter(m => m.roles.some(r => r.role === 'admin')).map(m => m.actor.did).sort()
}

export async function write(author, space, text, replyTo) {
  return author.personal('com.atproto.space.createRecord', {
    space, repo: author.did, collection: message.$type, rkey: 'one',
    record: message.$build({ text, createdAt: new Date().toISOString(), replyTo }),
  })
}

export async function messages(viewer, space) {
  const result = []
  for await (const item of viewer.reader(chat, space).allRecords()) {
    if (item.collection !== message.$type) continue
    assert.ok(item.valid)
    result.push([item.repo, item.record.text, item.record.replyTo])
  }
  return result.sort()
}

export async function checkRule(bob, { group, members, rule }) {
  const { records } = await bob.cli('space', 'records', group, members, '--uri', rule)
  assert.equal(records[0].value.text, 'Choose one a month.')
}
