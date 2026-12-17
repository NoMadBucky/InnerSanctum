// Identity only. No long-lived PDS tokens or Space permissions needed.
export async function loopbackClient(port) {
  const { NodeOAuthClient } = await import('@atproto/oauth-client-node')
  const redirect = `http://127.0.0.1:${port}/oauth/callback`
  const params = new URLSearchParams({ redirect_uri: redirect, scope: 'atproto' })
  const states = new Map()
  return new NodeOAuthClient({
    clientMetadata: {
      client_id: `http://localhost?${params}`,
      redirect_uris: [redirect],
      scope: 'atproto',
      application_type: 'native',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      dpop_bound_access_tokens: true,
    },
    stateStore: {
      async set(key, value) {
        states.set(key, value)
        setTimeout(() => states.delete(key), 600_000).unref()
      },
      async get(key) { return states.get(key) },
      async del(key) { states.delete(key) },
    },
    // The verified callback establishes a Lounge session. Deliberately
    // discard the OAuth token set, including the DPoP private key.
    sessionStore: { async set() {}, async get() {}, async del() {} },
  })
}
