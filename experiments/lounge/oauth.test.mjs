import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { loopbackClient } from './oauth.mjs'
import { photoScope, spaceScope } from './spaces.mjs'

const did = 'did:plc:abcdefghijklmnopqrstuvwx'
const handle = 'friend.example.test'
const pds = 'https://pds.example.test'
const issuer = 'https://auth.example.test'

// Exercise the installed SDK from DID resolution through PAR, code exchange,
// DPoP and an authenticated resource request. No outbound network calls.
test('real OAuth client isolates identity-only and Spaces authorizations', async () => {
  let par
  const client = await loopbackClient(4757, {
    handleResolver: { async resolve(name) { assert.equal(name, handle); return did } },
    async fetch(input, init) {
      const req = new Request(input, init)
      switch (req.url) {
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
          assert.equal(par.get('code_challenge_method'), 'S256')
          assert.equal(par.get('redirect_uri'), 'http://127.0.0.1:4757/oauth/callback')
          return Response.json({ request_uri: 'urn:ietf:params:oauth:request_uri:test', expires_in: 60 }, { status: 201 })
        case `${issuer}/token`: {
          const fields = new URLSearchParams(await req.text())
          assert.ok(req.headers.has('dpop'))
          assert.equal(createHash('sha256').update(fields.get('code_verifier')).digest('base64url'), par.get('code_challenge'))
          return Response.json({
            sub: did, token_type: 'DPoP', access_token: 'test-access', expires_in: 3600, scope: par.get('scope'),
          })
        }
        case `${pds}/xrpc/com.atproto.space.listSpaces`:
          assert.equal(req.headers.get('authorization'), 'DPoP test-access')
          assert.ok(req.headers.has('dpop'))
          return Response.json({ spaces: [] })
        default: throw new Error(`Unexpected SDK request: ${req.url}`)
      }
    },
  })
  for (const scope of ['atproto', spaceScope, photoScope]) {
    const url = await client.authorize(scope === 'atproto' ? handle : did, { scope, state: 'browser-binding' })
    assert.equal(url.origin, issuer)
    assert.equal(par.get('scope'), scope)
    assert.notEqual(par.get('state'), 'browser-binding')
    const params = new URLSearchParams({ state: par.get('state'), iss: issuer, code: 'test-code' })
    const { session, state } = await client.callback(params)
    assert.equal(state, 'browser-binding')
    assert.equal(session.did, did)
    await assert.rejects(client.callback(params))
    if (scope === 'atproto') {
      await assert.rejects(session.getTokenInfo(false))
    } else {
      assert.equal((await session.getTokenInfo(false)).scope, scope)
      assert.equal((await session.fetchHandler('/xrpc/com.atproto.space.listSpaces')).status, 200)
    }
  }
})
