import { photoScope, spaceScope } from './spaces.mjs'

export async function atprotoFetch(transport) {
  const { createSafeFetch } = await import('@atproto-labs/fetch-node')
  const safe = createSafeFetch({ fetch: transport, responseMaxSize: 8_000_000 })
  // DPoP can pass a Request without an explicit redirect option. Require a
  // direct response instead of forwarding signed requests to another URL.
  return (input, init) => safe(input, { ...init, redirect: 'error' })
}

export async function loopbackClient(port, options = {}) {
  return oauthClient({ callback: `http://127.0.0.1:${port}/oauth/callback` }, options)
}

// A separate SDK instance per authorization prevents two browsers signing in
// as the same DID from sharing, revoking or replacing one another's tokens.
export async function oauthClient(site, options = {}) {
  const { NodeOAuthClient } = await import('@atproto/oauth-client-node')
  const { requestLocalLock } = await import('@atproto/oauth-client')
  const fetch = options.publicFetch ?? await atprotoFetch(options.fetch)
  const redirect = site.callback
  const pending = options.pending ?? new Map()
  function metadata(scope) {
    const params = new URLSearchParams({ redirect_uri: redirect, scope })
    const file = scope === photoScope ? 'photos-client-metadata.json' : 'client-metadata.json'
    return {
      ...(site.secure && {
        client_name: 'Subkey Lounge', client_uri: `${site.origin}/`,
        tos_uri: `${site.origin}/party/terms.html`, policy_uri: `${site.origin}/party/terms.html`,
      }),
      client_id: site.secure ? `${site.origin}${site.metadataRoot ?? '/oauth/'}${file}` : `http://localhost?${params}`,
      redirect_uris: [redirect],
      scope,
      application_type: site.secure ? 'web' : 'native',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      dpop_bound_access_tokens: true,
    }
  }
  function clientFor(scope) {
    if (!['atproto', spaceScope, photoScope].includes(scope) || (site.secure && scope === spaceScope)) {
      throw new Error('Invalid scope')
    }
    const credentials = new Map()
    return new NodeOAuthClient({
      fetch, handleResolver: options.handleResolver, requestLock: requestLocalLock,
      clientMetadata: metadata(scope),
      stateStore: {
        async set(key, value) {
          pending.set(key, { scope, value })
          if (!options.pending) setTimeout(() => pending.delete(key), 600_000).unref()
        },
        async get(key) {
          // Claim synchronously before any asynchronous verification. A
          // callback on another isolate can rebuild the client from this row.
          const flow = pending.get(key)
          pending.delete(key)
          if (flow?.scope === scope) return flow.value
        },
        async del(key) { pending.delete(key) },
      },
      sessionStore: {
        async set(key, value) { if (scope !== 'atproto') credentials.set(key, value) },
        async get(key) { return credentials.get(key) },
        async del(key) { credentials.delete(key) },
      },
    })
  }
  return {
    metadata,
    async authorize(input, { scope, state, create }) {
      const client = clientFor(scope)
      if (create) {
        const { metadata } = await client.oauthResolver.resolve(input)
        if (!metadata.prompt_values_supported?.includes('create')) throw new Error('Sign-up unavailable')
      }
      return client.authorize(input, { state, scope, prompt: create ? 'create' : undefined })
    },
    async callback(params) {
      const flow = pending.get(params.get('state'))
      if (!flow) throw new Error('Unknown authorization')
      return clientFor(flow.scope).callback(params)
    },
  }
}
