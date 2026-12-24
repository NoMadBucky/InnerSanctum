const statusURL = 'http://127.0.0.1:18080/api/v1/endpoints/statuses?page=1&pageSize=1'
const staleAfter = 15 * 60_000
const maxBytes = 512 * 1024

export function routeHealthSource(fetchStatus = fetch) {
  let pending
  async function read() {
    const response = await fetchStatus(statusURL, {
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000),
    })
    if (!response.ok || !response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel()
      throw new Error('Unexpected Gatus response')
    }
    const chunks = []
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.byteLength
      if (bytes > maxBytes) throw new Error('Gatus response too large')
      chunks.push(chunk)
    }
    const rows = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!Array.isArray(rows)) throw new Error('Expected a Gatus status list')
    const readAt = Date.now()
    const checks = rows.map(row => {
      if (typeof row?.name !== 'string' || !row.name.trim() || !Array.isArray(row.results)) {
        throw new Error('Unexpected Gatus check')
      }
      const result = row.results[0]
      const recordedAt = typeof result?.timestamp === 'string' ? Date.parse(result.timestamp) : NaN
      const lastCheck = Number.isFinite(recordedAt) && recordedAt > 0 ? recordedAt : null
      let state = 'pending'
      if (lastCheck !== null) {
        if (readAt - lastCheck > staleAfter) state = 'stale'
        else if (result.success === true) state = 'up'
        else if (result.success === false) state = 'down'
      }
      return { name: row.name.slice(0, 160), location: typeof row.group === 'string' ? row.group.slice(0, 80) : '',
        state, lastCheck }
    })
    return { readAt, checks }
  }
  return () => pending ??= read().finally(() => { pending = undefined })
}
