import { get } from 'node:http'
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

export function parseDeviceList(html) {
  const document = parse(html)
  const elements = Array.from(nodes(document))
  if (!elements.some(node => node.nodeName === 'h1' && text(node) === 'Device List')
      || elements.some(node => node.nodeName === 'input'
        && node.attrs.some(({ name, value }) => name === 'type' && value.toLowerCase() === 'password'))) {
    throw new Error('Expected the gateway Device List')
  }

  for (const body of elements.filter(node => node.nodeName === 'tbody')) {
    const devices = []
    let device
    for (const row of body.childNodes.filter(node => node.nodeName === 'tr')) {
      const [label, value] = row.childNodes.filter(node => node.tagName)
      if (label?.nodeName !== 'th' || value?.nodeName !== 'td') continue
      const heading = text(label)
      if (heading === 'MAC Address') {
        // The MAC row starts each record. Its value is not needed by the dashboard.
        device = { name: '', address: '', connection: '', activity: '' }
        devices.push(device)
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
    return devices
  }
  throw new Error('Gateway device records were not found')
}

async function* readDeviceList() {
  const response = await new Promise((resolve, reject) => {
    get(deviceList, { agent: false, signal: AbortSignal.timeout(8000) }, resolve).once('error', reject)
  })
  if (response.statusCode !== 200 || !/^text\/html(?:\s*;|$)/i.test(response.headers['content-type'] ?? '')) {
    response.destroy()
    throw new Error('Unexpected gateway response')
  }
  yield* response
}

export function networkDeviceSource(read = readDeviceList) {
  let pending
  async function list() {
    const chunks = []
    let bytes = 0
    for await (const chunk of read()) {
      bytes += chunk.length
      if (bytes > maxBytes) throw new Error('Gateway response too large')
      chunks.push(chunk)
    }
    return { checked: Date.now(), devices: parseDeviceList(Buffer.concat(chunks).toString('utf8')) }
  }
  return () => pending ??= list().finally(() => { pending = undefined })
}
