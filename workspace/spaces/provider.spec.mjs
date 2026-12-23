import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cidForRawBytes } from '@atproto/lex-data'
import { l } from '@atproto/lex-schema'
import { SpaceReader, SpaceRef } from '@atproto/lex-space'
import { authorize, reader, scope } from './provider.mjs'

const did = 'did:plc:abcdefghijklmnopqrstuvwx'
const member = 'did:plc:bcdefghijklmnopqrstuvwxy'
const handle = 'reader.example.test'
const pds = 'https://pds.example.test'
const issuer = 'https://login.example.test'
const space = `at:space/${member}/test.example.room/trip`

test('real SDK authorizes a native read-only client, binds the account, and lists shared spaces via DPoP', async t => {
  const controller = new AbortController()
  t.after(() => controller.abort())
  let par, connection, granted = scope
  const options = {
    handleResolver: { async resolve(name) { assert.equal(name, handle); return did } },
    async fetch(input, init) {
      const req = new Request(input, init)
      const url = new URL(req.url)
      assert.equal(req.redirect, 'error')
      switch (url.origin + url.pathname) {
        case `https://plc.directory/${encodeURIComponent(did)}`:
          return Response.json({ id: did, alsoKnownAs: [`at://${handle}`], service: [
            { id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds },
          ] })
        case `${pds}/.well-known/oauth-protected-resource`:
          return Response.json({ resource: pds, authorization_servers: [issuer] })
        case `${issuer}/.well-known/oauth-authorization-server`:
          return Response.json({
            issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
            pushed_authorization_request_endpoint: issuer + '/par', response_types_supported: ['code'],
            token_endpoint_auth_methods_supported: ['none'], grant_types_supported: ['authorization_code', 'refresh_token'],
            code_challenge_methods_supported: ['S256'], dpop_signing_alg_values_supported: ['ES256'],
            client_id_metadata_document_supported: true, scopes_supported: ['atproto'],
          })
        case `${issuer}/par`:
          par = new URLSearchParams(await req.text())
          return Response.json({ request_uri: 'urn:ietf:params:oauth:request_uri:test', expires_in: 60 }, { status: 201 })
        case `${issuer}/token`:
          assert.ok(req.headers.has('dpop'))
          return Response.json({ sub: did, token_type: 'DPoP', access_token: 'sample-token', expires_in: 3600, scope: granted })
        case `${pds}/xrpc/com.atproto.space.listSpaces`:
          assert.equal(req.headers.get('authorization'), 'DPoP sample-token')
          assert.ok(req.headers.has('dpop'))
          return Response.json({ spaces: [{ space }], cursor: 'more' })
        default: throw new Error('Unexpected endpoint')
      }
    },
  }
  const login = await authorize(handle, controller.signal, value => { connection = value }, options)
  assert.equal(login.error, undefined)
  assert.equal(new URL(login.url).origin, issuer)
  assert.equal(par.get('scope'), 'atproto space:*?authority=*&action=read')
  assert.equal(par.get('code_challenge_method'), 'S256')
  const callback = new URL(par.get('redirect_uri'))
  assert.equal(callback.hostname, '127.0.0.1')
  callback.search = new URLSearchParams({ iss: issuer, state: 'foreign', code: 'test' })
  assert.equal((await fetch(callback)).status, 400)
  assert.equal(connection, undefined)
  callback.searchParams.set('state', par.get('state'))
  const done = await fetch(callback)
  assert.equal(done.headers.get('cache-control'), 'no-store')
  assert.equal(done.status, 200)
  assert.equal(connection.did, did)
  assert.deepEqual(await connection.read({ action: 'list' }, controller.signal), { spaces: [space], cursor: 'more' })
  granted = scope + '&action=update'
  await authorize(handle, controller.signal, value => { connection = value }, options)
  const changed = new URL(par.get('redirect_uri'))
  changed.search = new URLSearchParams({ iss: issuer, state: par.get('state'), code: 'test' })
  assert.equal((await fetch(changed)).status, 400)
  assert.equal(connection, null)
})

test('any active writer and collection are readable, including nested attachments, while removals take effect', async () => {
  const bytes = Buffer.from('sample text')
  const ref = await cidForRawBytes(bytes)
  const value = { $type: 'test.example.note', text: 'A note', nested: [{ $type: 'blob', ref, mimeType: 'text/plain', size: bytes.length }] }
  const base = { space, repo: member, collection: value.$type, rkey: 'test', cid: 'sample-cid' }
  let removed = false, fetched = 0
  const open = (agent, target) => {
    assert.equal(target.toString(), space)
    return {
      async *writers() {
        for (const repo of [did, member]) yield { $type: 'com.atproto.space.defs#repoWrite', repo }
        if (removed) yield { $type: 'com.atproto.space.defs#repoRemoved', repo: member }
      },
      async listRecords({ repo, cursor }) {
        assert.equal(repo, member)
        assert.equal(cursor, 'next')
        return { body: { records: [{ ...base, value }] } }
      },
      async getRecord(collection, rkey, { repo }) {
        assert.deepEqual([collection, rkey, repo], [base.collection, base.rkey, base.repo])
        return { body: { cid: base.cid, value } }
      },
      async getBlob({ cid, repo }) {
        assert.equal(cid, ref.toString())
        assert.equal(repo, member)
        fetched++
        return { body: bytes }
      },
    }
  }
  const read = reader({ did, fetchHandler() { throw Error() } }, undefined, open)
  const ask = (action, args) => read({ ...base, action, ...args }, new AbortController().signal)
  assert.deepEqual((await ask('writers')).writers, [did, member])
  assert.match((await ask('records', { cursor: 'next' })).records[0].text, /A note/)
  const result = await ask('record')
  assert.equal(result.record.text, 'A note')
  assert.equal(result.attachments[0].mime, 'text/plain')
  const blob = result.attachments[0].cid
  assert.deepEqual((await ask('attachment', { blob })).content, bytes)
  assert.equal((await ask('attachment', { blob: 'unrelated' })).error, 'changed')
  assert.equal((await ask('attachment', { blob, cid: 'stale' })).error, 'changed')
  removed = true
  assert.equal((await ask('attachment', { blob })).error, 'changed')
  assert.equal(fetched, 1)
  assert.equal((await ask('writers', { space: 'https://example.test' })).error, 'invalid')
  assert.equal((await ask('putRecord')).error, 'invalid')
  class Fixture extends SpaceReader {
    async repoXrpc() { return { body: Buffer.from('other bytes') } }
  }
  const fixture = new Fixture(l.space('any', 'test.example.room', []), SpaceRef.parse(space))
  await assert.rejects(fixture.getBlob({ repo: member, cid: ref.toString() }), { name: 'SpaceRepoVerificationError' })
})
