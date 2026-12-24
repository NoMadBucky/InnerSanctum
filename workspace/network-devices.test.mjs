import assert from 'node:assert/strict'
import { test } from 'node:test'
import { networkDeviceSource, parseDeviceList } from './network-devices.mjs'

// Each BGW320 device occupies multiple key/value rows, including optional IPv6 rows.
const sample = `<h1>Device List</h1><table>
  <tr><th>MAC Address</th><td>02:00:00:00:00:01</td></tr>
  <tr><th>IPv4 Address / Name</th><td>192.0.2.1 / demo</td></tr>
  <tr><th>Status</th><td>on</td></tr>
  <tr><th>Connection Type</th><td><pre>Wi-Fi   5 GHz</pre></td></tr>
  <tr><th>Last Activity</th><td>Today</td></tr>
  <tr><th>IPv6 Address</th><td>2001:db8::1</td></tr>
  <tr><td colspan="2"></td></tr>
  <tr><th>MAC Address</th><td>02:00:00:00:00:02</td></tr>
  <tr><th>Name</th><td>Printer &amp; scanner</td></tr>
  <tr><th>Status</th><td>off</td></tr>
</table>`

test('BGW320 HTML is reduced to device-list fields and fails closed on unexpected pages', () => {
  assert.deepEqual(parseDeviceList(sample), [
    { name: '', address: '192.0.2.1 / demo', status: 'on', connection: 'Wi-Fi 5 GHz', activity: 'Today' },
    { name: 'Printer & scanner', address: '', status: 'off', connection: '', activity: '' },
  ])
  assert.throws(() => parseDeviceList('<h1>Device List</h1><input type="password">'))
  assert.throws(() => parseDeviceList('<h1>Device List</h1><table></table>'))
  assert.throws(() => parseDeviceList(sample.replace('<th>Status</th><td>off</td>', '<td></td>')))
})

test('concurrent gateway checks share a read, and subsequent checks retry after a failure', async () => {
  let reads = 0
  const source = networkDeviceSource(async function* () {
    if (++reads === 1) throw new Error('Unavailable')
    yield Buffer.from(sample)
  })
  const first = source()
  assert.equal(source(), first)
  await assert.rejects(first, /Unavailable/)
  const second = source()
  assert.equal(source(), second)
  assert.equal((await second).devices.length, 2)
  await source()
  assert.equal(reads, 3)
})
