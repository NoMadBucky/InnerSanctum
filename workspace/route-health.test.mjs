import assert from 'node:assert/strict'
import { test } from 'node:test'
import { routeHealthSource } from './route-health.mjs'

test('Route Health reads a bounded latest-status response and keeps only display fields', async () => {
  const fresh = new Date().toISOString()
  const old = new Date(Date.now() - 16 * 60_000).toISOString()
  let requests = 0
  const read = routeHealthSource(async (url, options) => {
    requests++
    assert.equal(url, 'http://127.0.0.1:18080/api/v1/endpoints/statuses?page=1&pageSize=1')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    return Response.json([
      { name: 'Story', group: 'Mac Studio', results: [{ timestamp: fresh, success: true, hostname: 'internal.example' }] },
      { name: 'Landing', results: [{ timestamp: fresh, success: false, errors: ['Private error details'] }] },
      { name: 'Old', results: [{ timestamp: old, success: true }] },
      { name: 'New', results: [] },
    ])
  })
  const pending = read()
  assert.equal(read(), pending)
  const { checks } = await pending
  assert.deepEqual(checks, [
    { name: 'Story', location: 'Mac Studio', state: 'up', lastCheck: Date.parse(fresh) },
    { name: 'Landing', location: '', state: 'down', lastCheck: Date.parse(fresh) },
    { name: 'Old', location: '', state: 'stale', lastCheck: Date.parse(old) },
    { name: 'New', location: '', state: 'pending', lastCheck: null },
  ])
  await read()
  assert.equal(requests, 2)
})

test('Route Health rejects an invalid, oversized or unavailable Gatus response', async () => {
  for (const response of [
    Response.json({}),
    Response.json([null]),
    Response.json(['x'.repeat(512 * 1024)]),
    new Response('<html>Unavailable</html>', { status: 503 }),
  ]) await assert.rejects(routeHealthSource(async () => response)())
})
