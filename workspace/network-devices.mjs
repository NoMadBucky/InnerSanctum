import { get } from 'node:http'
import { isIPv4 } from 'node:net'
import { parse } from 'parse5'

const deviceList = 'http://192.168.1.254/cgi-bin/devices.ha'
const maxBytes = 1024 * 1024

function* nodes(root) {
  const pending = [root]
  while (pending.length) {
    const node = pending.pop()
    yield node
    if (node.childNodes) pending.push(...node.childNodes.toReversed())
  }
}

function text(node) {
  return Array.from(nodes(node), part => part.value ?? '').join('').replace(/\s+/g, ' ').trim()
}

const fields = new Map([
  ['Name', 'name'], ['IPv4 Address / Name', 'address'],
  ['Connection Type', 'connection'], ['Last Activity', 'activity'], ['Status', 'status'],
])

function deviceRecords(html, frameMac) {
  const document = parse(html)
  const elements = Array.from(nodes(document))
  if (!elements.some(node => node.nodeName === 'h1' && text(node) === 'Device List')
      || elements.some(node => node.nodeName === 'input'
        && node.attrs.some(({ name, value }) => name === 'type' && value.toLowerCase() === 'password'))) {
    throw new Error('Expected the gateway Device List')
  }

  for (const body of elements.filter(node => node.nodeName === 'tbody')) {
    const devices = [], matched = []
    let device
    for (const row of body.childNodes.filter(node => node.nodeName === 'tr')) {
      const [label, value] = row.childNodes.filter(node => node.tagName)
      if (label?.nodeName !== 'th' || value?.nodeName !== 'td') continue
      const heading = text(label)
      if (heading === 'MAC Address') {
        // Compare only the approved radio. No record retains a MAC address.
        device = { name: '', address: '', connection: '', activity: '' }
        devices.push(device)
        if (frameMac && text(value).toLowerCase() === frameMac) matched.push(device)
      } else if (device && fields.has(heading)) {
        device[fields.get(heading)] = text(value).slice(0, 160)
      }
    }
    if (!devices.length) continue
    if (devices.some(device => !device.status)) throw new Error('Incomplete gateway device records')
    for (const device of devices) {
      const status = device.status.toLowerCase()
      device.status = status === 'on' || status === 'off' ? status : 'unknown'
    }
    return { devices, matched }
  }
  throw new Error('Gateway device records were not found')
}

export function parseDeviceList(html) {
  return deviceRecords(html).devices
}

async function* readGateway(url, timeout = 8000) {
  const response = await new Promise((resolve, reject) => {
    get(url, { agent: false, signal: AbortSignal.timeout(timeout) }, resolve).once('error', reject)
  })
  if (response.statusCode !== 200 || !/^text\/html(?:\s*;|$)/i.test(response.headers['content-type'] ?? '')) {
    response.destroy()
    throw new Error('Unexpected gateway response')
  }
  yield* response
}

async function page(stream) {
  const chunks = []
  let bytes = 0
  for await (const chunk of stream) {
    bytes += chunk.length
    if (bytes > maxBytes) throw new Error('Gateway response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function counters(html, internet) {
  const elements = Array.from(nodes(parse(html)))
  if (elements.some(node => node.nodeName === 'input' &&
    node.attrs.some(attr => attr.name === 'type' && attr.value.toLowerCase() === 'password'))) {
    throw new Error('Unexpected login page')
  }
  const entries = new Map(), addresses = new Set(), macs = new Set(), ambiguous = new Set()
  function add(id, label, sending, receiving) {
    if (!/^\d{1,20}$/.test(sending) || !/^\d{1,20}$/.test(receiving)) return
    entries.set(id, { label, sending: BigInt(sending), receiving: BigInt(receiving) })
  }
  for (const table of elements.filter(node => node.nodeName === 'table')) {
    const rows = Array.from(nodes(table)).filter(node => node.nodeName === 'tr')
      .map(row => row.childNodes.filter(cell => ['th', 'td'].includes(cell.nodeName)).map(text))
    const [head = [], ...clients] = rows
    const tx = rows.find(row => row[0] === 'Transmit Bytes')
    const rx = rows.find(row => row[0] === 'Receive Bytes')
    if (internet) {
      if (tx?.length === 2 && rx?.length === 2) add('wan', 'Internet', tx[1], rx[1])
      continue
    }
    // LAN transmit is toward the client; receive is from the client.
    if (head.includes('MAC Address') && head.includes('Authentication State')) {
      for (const row of clients) {
        const field = name => row[head.indexOf(name)]
        if (field('Authentication State')?.toLowerCase() !== 'connected') continue
        // Count all connected rows before discarding malformed counters or
        // merging tables. Even a partial second row makes attribution unsafe.
        const ip = field('IP Address')
        if (isIPv4(ip)) {
          if (addresses.has(ip)) ambiguous.add(ip)
          addresses.add(ip)
        }
        const mac = field('MAC Address')?.toLowerCase()
        if (!/^([\da-f]{2}:){5}[\da-f]{2}$/.test(mac)) continue
        if (macs.has(mac)) ambiguous.add(mac)
        macs.add(mac)
        add(mac, isIPv4(ip) ? ip : 'Unassigned Wi-Fi client', field('Receive Bytes'), field('Transmit Bytes'))
      }
    } else if (tx && rx) {
      const state = rows.find(row => row[0] === 'State')
      head.forEach((label, i) => {
        if (/^Port \d+$/.test(label) && state?.[i]?.toLowerCase() !== 'down') {
          add(label, `Ethernet ${label}`, rx[i], tx[i])
        }
      })
    }
  }
  if (!entries.size) throw new Error('No gateway counters')
  return { entries, ambiguous }
}

function sampler(read, name, timeout) {
  const url = `http://192.168.1.254/cgi-bin/${name}.ha`
  const internet = name === 'broadbandstatistics'
  let pending, previous, expiry
  async function sample() {
    const { entries, ambiguous } = counters(await page(read(url, timeout)), internet)
    const checked = Date.now()
    const elapsed = checked - previous?.checked
    const rows = []
    const wifi = new Map()
    for (const [id, current] of entries) {
      const old = previous?.entries.get(id)
      const valid = old && old.label === current.label && elapsed > 0 && elapsed <= 90000 &&
        current.sending >= old.sending && current.receiving >= old.receiving
      const rate = key => valid ? Number(current[key] - old[key]) * 8000 / elapsed : null
      rows.push({ label: current.label, sending: rate('sending'), receiving: rate('receiving') })
      // Only a unique, connected Wi-Fi client can supply device totals.
      // Compare the same gateway MAC and IP before subtracting exact counters.
      if (!internet && isIPv4(current.label) && !ambiguous.has(current.label) && !ambiguous.has(id)) {
        wifi.set(current.label, {
          sent: String(current.sending), received: String(current.receiving),
          interval: valid && previous.wifi.get(current.label) ? {
            start: previous.checked, sent: String(current.sending - old.sending),
            received: String(current.receiving - old.receiving),
          } : null,
        })
      }
    }
    rows.sort((a, b) => (b.sending + b.receiving) - (a.sending + a.receiving))
    // Byte counters may exceed Number.MAX_SAFE_INTEGER. Retain their exact
    // values for connection totals without exposing device MAC addresses.
    const totals = Array.from(entries.values(), ({ label, sending, receiving }) =>
      ({ label, sent: String(sending), received: String(receiving) }))
    const result = { checked, rows, totals, seconds: previous ? Math.round(elapsed / 1000) : null }
    previous = { checked, entries, result, wifi }
    clearTimeout(expiry)
    expiry = setTimeout(() => { previous = undefined }, 90000).unref()
    return result
  }
  function latest() {
    if (previous && Date.now() - previous.checked < 4500) return previous.result
    return pending ??= sample().finally(() => { pending = undefined })
  }
  if (!internet) {
    latest.wifi = async address => {
      const result = await latest()
      if (previous?.result !== result) throw new Error('Expired LAN sample')
      return { checked: result.checked, client: previous.wifi.get(address) ?? null }
    }
  }
  return latest
}

export function networkDeviceSource(read = readGateway, frame) {
  let pending
  async function list() {
    // A large device list on this gateway can take more than eight seconds.
    const { devices, matched } = deviceRecords(await page(read(deviceList, 25_000)), frame?.mac)
    const result = { checked: Date.now(), devices }
    if (frame) result.aura = frame.report(devices, matched)
    return result
  }
  const source = remote => {
    const current = pending ??= list().finally(() => { pending = undefined })
    if (!frame) return current
    // Share the gateway read, never a listener's permission to identify the
    // frame. A withdrawn binding leaves the ordinary inventory available.
    const allowed = frame.available(remote)
    return current.then(result => allowed && frame.available(remote)
      ? result : { checked: result.checked, devices: result.devices })
  }
  source.aura = frame?.available
  source.internet = sampler(read, 'broadbandstatistics', 8000)
  source.lan = sampler(read, 'lanstatistics', 65000)
  return source
}
