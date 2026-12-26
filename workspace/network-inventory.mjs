import { realpathSync } from 'node:fs'
import { isIPv4 } from 'node:net'
import { privateJSON, validDay } from './preferences.mjs'

// The signed-in view reads a separately prepared report. Never enumerate the
// readiness directory: other files there can contain paths or backup metadata.
const fields = (row, names) => row && typeof row === 'object' && !Array.isArray(row)
  && Object.keys(row).length === names.length && names.every(name => Object.hasOwn(row, name))
const rows = (list, limit, valid) => Array.isArray(list) && list.length <= limit && list.every(valid)
const unique = (list, key) => new Set(list.map(key)).size === list.length
const bytes = n => Number.isSafeInteger(n) && n >= 0
// Summaries use plain prose and model names. File locators, URLs and hardware
// addresses belong outside this report, including in free-text annotations.
const text = (value, max = 420) => typeof value === 'string' && value.length > 0 && value.length <= max
  && value === value.trim() && !/[\p{Cc}\p{Cf}\p{Cs}<>@/\\]/u.test(value)
  && !/(?:[\da-f]{2}[ .:-]){5}[\da-f]{2}|(?:[\da-f]{4}[ .:-]){2}[\da-f]{4}|[\da-f]{12}/i.test(value)
const date = value => !!value && validDay(value) && Date.parse(value) <= Date.now()
const privateIP = value => typeof value === 'string' && isIPv4(value)
  && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(value)

function device(row) {
  return fields(row, ['id', 'name', 'address', 'status', 'connection', 'role'])
    && typeof row.id === 'string' && /^IF-\d{3,5}$/.test(row.id)
    && (row.address === '' || privateIP(row.address)) && ['on', 'off', 'unknown'].includes(row.status)
    && (row.name === '' || (text(row.name, 100)
      && !/[:?=&]|[a-f0-9]{8,}|(?:\d{1,3}\.){3}\d{1,3}/i.test(row.name)))
    && ['Ethernet', 'Wi-Fi', 'Wi-Fi 2.4 GHz', 'Wi-Fi 5 GHz', 'Wi-Fi 6 GHz', 'Other'].includes(row.connection)
    && text(row.role, 60) && !['?', '*'].includes(row.role)
}

function equipment(row) {
  return fields(row, ['name', 'model', 'role', 'source', 'date'])
    && text(row.name, 80) && text(row.model, 140) && text(row.role, 240)
    && text(row.source, 160) && date(row.date)
}

function storage(row) {
  return fields(row, ['kind', 'name', 'date', 'detail', 'next', 'volumes'])
    && ['studio', 'nas', 'capsule', 'other'].includes(row.kind)
    && text(row.name, 80) && date(row.date) && text(row.detail) && text(row.next)
    && rows(row.volumes, 64, volume => fields(volume, ['name', 'total', 'free', 'use'])
      && text(volume.name, 60) && bytes(volume.total) && volume.total > 0
      && bytes(volume.free) && volume.free <= volume.total && text(volume.use, 200))
    && unique(row.volumes, volume => volume.name.toLowerCase())
    && bytes(row.volumes.reduce((sum, volume) => sum + volume.total, 0))
}

function backup(row) {
  return fields(row, ['name', 'date', 'state', 'evidence', 'next'])
    && text(row.name, 80) && date(row.date) && text(row.evidence) && text(row.next)
    && ['Restore tested', 'Local copy', 'Unverified', 'Blocked', 'Not configured', 'Excluded'].includes(row.state)
}

function version(row) {
  return fields(row, ['asset', 'component', 'version', 'basis', 'date', 'source'])
    && text(row.asset, 80) && text(row.component, 100) && text(row.source, 160) && date(row.date)
    && (row.basis === 'Unknown' ? row.version === null
      : ['Installed', 'Advertised', 'Historical'].includes(row.basis)
        && text(row.version, 64) && /^[a-z0-9][a-z0-9 ._()+-]*$/i.test(row.version))
}

function valid(report) {
  if (!fields(report, ['schema', 'access', 'gateway', 'equipment', 'storage', 'review', 'backups', 'versions'])
    || report.schema !== 1 || !['local', 'both'].includes(report.access)
    || !rows(report.equipment, 256, equipment) || !unique(report.equipment, row => row.name.toLowerCase())) return false
  // Only explicitly reviewed names connect models, storage and versions.
  // Gateway labels and IPs can be reused or randomized.
  const known = new Set(report.equipment.map(row => row.name))
  return fields(report.gateway, ['checked', 'devices']) && Number.isSafeInteger(report.gateway.checked)
    && report.gateway.checked > 0 && report.gateway.checked <= Date.now()
    && rows(report.gateway.devices, 4096, device) && unique(report.gateway.devices, row => row.id)
    && rows(report.storage, 64, row => storage(row) && known.has(row.name)) && unique(report.storage, row => row.name)
    && rows(report.review, 50, row => fields(row, ['name', 'date', 'bytes', 'detail'])
      && text(row.name, 80) && date(row.date) && bytes(row.bytes) && text(row.detail))
    && rows(report.backups, 128, backup)
    && rows(report.versions, 512, row => version(row) && known.has(row.asset))
    && unique(report.versions, row => [row.asset, row.component, row.basis, row.date].join('\0'))
}

export function networkInventorySource(directory) {
  return remote => {
    try {
      if (typeof remote !== 'boolean' || realpathSync(directory) !== directory) return
      const record = privateJSON(directory, 'network-inventory.json', null, 1_000_000)
      if (!valid(record) || (remote && record.access !== 'both')) return
      const { gateway, equipment, storage, review, backups, versions } = record
      // Each volume occurs once. Shares, backup sets and client interfaces
      // contribute no capacity. An unmounted disk has unknown free space.
      const stores = storage.map(row => ({
        ...row, total: row.volumes.length ? row.volumes.reduce((n, v) => n + v.total, 0) : null,
        free: row.volumes.length ? row.volumes.reduce((n, v) => n + v.free, 0) : null,
      }))
      const summary = {
        checked: gateway.checked, records: gateway.devices.length,
        on: gateway.devices.filter(d => d.status === 'on').length,
        space: ['nas', 'studio'].flatMap(kind => {
          const sources = stores.filter(row => row.kind === kind)
          if (sources.length !== 1 || sources[0].free === null) return []
          const { date, free } = sources[0]
          return [{ kind, date, free }]
        }),
      }
      return { summary, equipment, devices: gateway.devices, storage: stores, review, backups, versions }
    } catch {
      // A missing or invalid report must never prevent the owner signing in.
      return undefined
    }
  }
}
