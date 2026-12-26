import { privateJSON } from './preferences.mjs'

const absent = Symbol('no frame binding')

function valid(config) {
  return typeof config?.mac === 'string' && /^[\da-f][02468ace](?::[\da-f]{2}){5}$/.test(config.mac)
    && config.mac !== '00:00:00:00:00:00' && ['local', 'both'].includes(config.access)
    && Object.keys(config).length === 2
}

// Unbound names are hints only, including historical rows for a sleeping
// device. Never fall back to a name when a particular radio was approved.
function named(device) {
  return [device.name, device.address.split(/\s*\/\s*/)[1]].some(name =>
    /^aura(?:[-_ ]?(?:ink|frames?))?(?:[-_ ][a-z\d][a-z\d_-]*)?(?:\.local)?$/i.test(name?.trim() ?? ''))
}

// BGW320 cells can put the radio band immediately after “Wi-Fi” across
// an HTML line break. Accept a joined band, never an arbitrary name suffix.
const wifi = /^(?:wi[ -]?fi|wireless)(?:\s*\(?(2\.4|[56](?:\.0)?)\s*GHz\b|\b)/i

function lastActivity(value) {
  // The gateway supplies local wall time. Keep its clock separate from the
  // Mac's check time, and never echo arbitrary text from the device list.
  if (/^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2} \d\d:\d\d:\d\d \d{4}$/.test(value)) return value
  return /^(?:\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})[ T]\d{1,2}:\d\d(?::\d\d)?(?: [AP]M|Z|[+-]\d\d:?\d\d)?$/.test(value)
    ? value : null
}

export function auraFrame(directory) {
  const read = () => privateJSON(directory, 'aura.json', absent, 1024)
  const original = read()
  const mac = valid(original) ? original.mac : undefined
  return {
    mac,
    available(remote) {
      if (typeof remote !== 'boolean') return false
      const current = read()
      if (original === absent) return current === absent
      return !!mac && valid(current) && current.mac === mac && current.access === original.access
        && (!remote || current.access === 'both')
    },
    report(devices, matched) {
      const rows = mac ? matched : devices.filter(device => wifi.test(device.connection) && named(device))
      const match = mac ? 'bound' : 'name'
      if (!rows.length) return { match, status: 'missing' }
      if (rows.length > 1) return { match, status: 'ambiguous' }
      const [device] = rows
      // Never copy the raw connection description: it can include the SSID.
      const radio = wifi.exec(device.connection)
      if (!radio) return { match, status: 'unverified' }
      const [, band] = radio
      return { match, status: device.status, band: band ? `${Number(band)} GHz` : null, activity: lastActivity(device.activity) }
    },
  }
}
