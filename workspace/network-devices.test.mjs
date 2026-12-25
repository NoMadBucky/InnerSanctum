import assert from 'node:assert/strict'
import { test } from 'node:test'
import { networkDeviceSource, parseDeviceList } from './network-devices.mjs'

test('gateway rates use elapsed time, device perspective and separate WAN counters', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 })
  let bytes = 100
  const source = networkDeviceSource(async function* (url) {
    if (url.endsWith('/broadbandstatistics.ha')) {
      yield Buffer.from(`<table><tr><th>Transmit Bytes</th><td>${bytes}</td></tr>
        <tr><th>Receive Bytes</th><td>20</td></tr></table>`)
      return
    }
    assert.equal(url, 'http://192.168.1.254/cgi-bin/lanstatistics.ha')
    yield Buffer.from(`<table><tr><th>MAC Address</th><th>Authentication State</th>
      <th>IP Address</th><th>Transmit Bytes</th><th>Receive Bytes</th></tr>
      <tr><td>02:00:00:00:00:01</td><td>Connected</td><td>192.0.2.1</td><td>${bytes}</td><td>10</td></tr>
      <tr><td>02:00:00:00:00:02</td><td>Disconnected</td><td>192.0.2.2</td><td>3</td><td>4</td></tr></table>
      <table><tr><th></th><th>Port 1</th><th>Port 2</th></tr>
      <tr><td>State</td><td>up</td><td>down</td></tr>
      <tr><td>Transmit Bytes</td><td>42</td><td>0</td></tr>
      <tr><td>Receive Bytes</td><td>${bytes * 2}</td><td>0</td></tr></table>`)
  })
  const first = source.lan()
  assert.equal(source.lan(), first)
  assert.equal((await first).rows[0].sending, null)
  await source.internet()
  bytes += 5000
  t.mock.timers.tick(10000)
  assert.deepEqual((await source.lan()).rows, [
    { label: 'Ethernet Port 1', sending: 8000, receiving: 0 },
    { label: '192.0.2.1', sending: 0, receiving: 4000 },
  ])
  assert.deepEqual((await source.internet()).rows, [{ label: 'Internet', sending: 4000, receiving: 0 }])
  bytes = 0
  t.mock.timers.tick(5000)
  assert.equal((await source.lan()).rows[0].sending, null)
  await assert.rejects(networkDeviceSource(async function* () { yield Buffer.from('<html>') }).lan())
})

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
