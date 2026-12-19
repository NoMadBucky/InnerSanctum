// Temporary front door for the bare domain only.
export default {
  fetch(request) {
    const url = new URL(request.url)
    if (url.host !== 'lounge.fyi' || url.pathname !== '/') return new Response(null, { status: 404 })
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    }
    return new Response(null, {
      status: 302,
      headers: { Location: 'https://subkey.party/', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    })
  },
}
