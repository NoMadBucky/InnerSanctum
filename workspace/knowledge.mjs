import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { privateJSON } from './preferences.mjs'

const checkout = join(import.meta.dirname, '..')

// The server owns both the target and the reader's scope. Task permissions
// never enable this reader. Only disposable tests pass a standalone bundle.
export function knowledgeSource(directory, fixture) {
  function permission(remote) {
    if (fixture) return 'fixture'
    if (checkout !== join(homedir(), 'GitHub/InnerSanctum')) return
    const config = privateJSON(directory, 'knowledge-access.json', null, 1024)
    if (config?.personal !== 'read' || !['local', 'both'].includes(config.access)
        || (remote && config.access !== 'both') || typeof config.adoption !== 'string'
        || !/^[0-9a-f]{64}$/.test(config.adoption)) return
    return config.adoption
  }
  const reader = async (signal, remote) => {
    const adoption = permission(remote)
    if (!adoption) return
    const target = fixture ? ['--bundle', fixture] : ['--live-checkout', checkout, '--expect-adoption', adoption]
    const output = await new Promise((resolve, reject) => {
      execFile(join(checkout, '.venv/bin/python'), ['-IB', '-m', 'innersanctum.cli', 'graph', ...target], {
        env: { HOME: homedir(), PATH: '/usr/bin:/bin' }, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, signal,
      }, (error, text) => error ? reject(new Error('Knowledge graph unavailable')) : resolve(text))
    })
    signal.throwIfAborted()
    if (permission(remote) === adoption) return JSON.parse(output)
  }
  reader.available = remote => !!permission(remote)
  return reader
}
