import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

// Ask the CLI for these fields only. Its full JSON includes commands, paths
// and arbitrary labels that do not belong in an inventory.
const fields = ['.ID', '.Names', '.Image', '.State', '.Status', '.Ports',
  '.Label "com.docker.compose.project"', '.Label "com.docker.compose.service"']
const format = `[${fields.map(field => `{{json (${field})}}`).join(',')}]`

export function containerSource(run = promisify(execFile)) {
  let pending
  async function list() {
    const home = homedir()
    const socket = join(home, '.docker/run/docker.sock')
    const { stdout } = await run('/usr/local/bin/docker',
      ['--host', `unix://${socket}`, 'container', 'ls', '--all', '--format', format],
      { env: { HOME: home, PATH: '/usr/bin:/bin:/usr/local/bin' }, maxBuffer: 4 * 1024 * 1024, timeout: 8000 })
    const containers = stdout.split(/\r?\n/).filter(Boolean).map(line => {
      const row = JSON.parse(line)
      if (!Array.isArray(row) || row.length !== fields.length || !row.every(value => typeof value === 'string')) {
        throw new Error('Unexpected container record')
      }
      const [id, name, image, state, status, ports, group, service] = row
      return { id, name, image, state, status, ports, group, service }
    })
    containers.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name))
    return { checked: Date.now(), containers }
  }
  return () => pending ??= list().finally(() => { pending = undefined })
}
