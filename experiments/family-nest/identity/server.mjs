import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { file, openDirectory } from './directory.mjs'
import { identityService } from './service.mjs'

process.umask(0o077)
const directory = openDirectory(file)
const reader = fileURLToPath(new URL('./calendar-reader', import.meta.url))
const pending = new Map()
async function calendar(zone) {
  if (pending.has(zone)) return pending.get(zone)
  if (pending.size >= 4) throw new Error('Busy')
  const result = promisify(execFile)(reader, ['agenda', zone], {
    env: { HOME: process.env.HOME, TZ: zone }, timeout: 35_000, maxBuffer: 4_000_000,
  }).then(({ stdout }) => JSON.parse(stdout))
  pending.set(zone, result)
  try { return await result } finally { pending.delete(zone) }
}
const server = identityService(directory, process.env.FAMILY_GOOGLE_CLIENT_ID, undefined, undefined, calendar)
server.listen(4782, '127.0.0.1', () => console.log('Family Nest identity listening on Mac loopback.'))
server.on('close', () => directory.close())
process.once('SIGTERM', () => server.close())
process.once('SIGINT', () => server.close())
