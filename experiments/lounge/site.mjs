// A den has one canonical origin. Neither OAuth nor WebAuthn derives an
// identity boundary from a request header. The HTTPS origin is served by a
// TLS proxy that preserves Host and sets X-Forwarded-Proto.
export function denSite(port, publicOrigin) {
  const secure = publicOrigin !== undefined
  if (secure && publicOrigin !== 'https://badgernomad.lounge.fyi') {
    throw new Error('Unexpected SUBKEY_PUBLIC_ORIGIN.')
  }
  const origin = publicOrigin ?? `http://localhost:${port}`
  const { hostname, host } = new URL(origin)
  return {
    origin, hostname, host, secure,
    callback: `${secure ? origin : `http://127.0.0.1:${port}`}/oauth/callback`,
    cookie: secure ? '__Host-subkey' : 'subkey',
  }
}

export function acceptsHost(req, site) {
  if (site) {
    return req.headers.host === site.host && (!site.secure || req.headers['x-forwarded-proto'] === 'https')
  }
  return [`127.0.0.1:${req.socket.localPort}`, `localhost:${req.socket.localPort}`].includes(req.headers.host)
}

export function sameOrigin(req, site) {
  return req.headers.origin === (site?.origin ?? `http://${req.headers.host}`)
}
