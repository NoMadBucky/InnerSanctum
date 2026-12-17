import { spaceScope } from './spaces.mjs'

export async function atprotoFetch(transport) {
  const { createSafeFetch } = await import('@atproto-labs/fetch-node')
  const safe = createSafeFetch({ fetch: transport, responseMaxSize: 8_000_000 })
  // DPoP can pass a Request without an explicit redirect option. Require a
  // direct response instead of forwarding signed requests to another URL.
  return (input, init) => safe(input, { ...init, redirect: 'error' })
}

// A separate SDK instance per authorization prevents two browsers signing in
// as the same DID from sharing, revoking or replacing one another's tokens.
export async function loopbackClient(port, options = {}) {
  const { NodeOAuthClient } = await import('@atproto/oauth-client-node')
  const { requestLocalLock } = await import('@atproto/oauth-client')
  const fetch = await atprotoFetch(options.fetch)
  const redirect = `http://127.0.0.1:${port}/oauth/callback`
  const pending = new Map()
  return {
    async authorize(input, { scope, state }) {
      if (scope !== 'atproto' && scope !== spaceScope) throw new Error('Invalid scope')
      const params = new URLSearchParams({ redirect_uri: redirect, scope })
      const credentials = new Map()
      const client = new NodeOAuthClient({
        fetch, handleResolver: options.handleResolver, requestLock: requestLocalLock,
        clientMetadata: {
          client_id: `http://localhost?${params}`,
          redirect_uris: [redirect],
          scope,
          application_type: 'native',
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
          dpop_bound_access_tokens: true,
        },
        stateStore: {
          async set(key, value) {
            pending.set(key, { client, value })
            setTimeout(() => pending.delete(key), 600_000).unref()
          },
          async get(key) { return pending.get(key)?.value },
          async del(key) { pending.delete(key) },
        },
        sessionStore: {
          async set(key, value) { if (scope === spaceScope) credentials.set(key, value) },
          async get(key) { return credentials.get(key) },
          async del(key) { credentials.delete(key) },
        },
      })
      return client.authorize(input, { state, scope })
    },
    async callback(params) {
      const flow = pending.get(params.get('state'))
      if (!flow) throw new Error('Unknown authorization')
      return flow.client.callback(params)
    },
  }
}
