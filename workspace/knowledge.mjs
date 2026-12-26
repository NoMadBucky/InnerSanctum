import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { privateJSON, validDay } from './preferences.mjs'

const checkout = join(import.meta.dirname, '..')

function permits(config, remote) {
  return typeof remote === 'boolean' && config?.personal === 'read'
    && (config.access === 'both' || (!remote && config.access === 'local'))
    && typeof config.adoption === 'string' && /^[0-9a-f]{64}$/.test(config.adoption)
}

function personalAccess(directory, remote) {
  const personal = privateJSON(directory, 'knowledge-access.json', null, 1024)
  if (permits(personal, remote)) return personal
}

// Archive summaries require a second, snapshot-specific permission. Both
// scopes must cover the requesting listener and the same adopted checkout.
export function knowledgeTarget(directory, remote, home = homedir()) {
  const personal = personalAccess(directory, remote)
  if (!personal) return
  const target = ['--live-checkout', checkout, '--expect-adoption', personal.adoption]
  const archive = privateJSON(directory, 'knowledge-archive-access.json', null, 1024)
  if (permits(archive, remote) && archive.adoption === personal.adoption && archive.snapshot
      && validDay(archive.snapshot) && typeof archive.sha256 === 'string' && /^[0-9a-f]{64}$/.test(archive.sha256)) {
    const index = archive.index === 'personal-graph-v1'
    if (!index && (archive.index !== undefined || archive.sourceSha256 !== undefined)) return target
    const root = join(home, 'Family History', index ? 'Personal graph indexes.noindex' : '',
      `Knowledge archive - ${archive.snapshot}`)
    // Even two "both" grants cannot expose a local-only archive. Keep the
    // regular OKF reader available when the snapshot cannot be shared.
    if (remote || index) {
      const seal = privateJSON(root, 'SEALED.json', null, 4096)
      if (seal?.snapshot !== archive.snapshot || seal.sha256 !== archive.sha256
          || (remote && seal.localOnly !== false)) return target
      if (index && (seal.format !== archive.index || typeof seal.localOnly !== 'boolean'
          || typeof archive.sourceSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(archive.sourceSha256)
          || seal.sourceSha256 !== archive.sourceSha256)) return target
    }
    target.push('--archive', root, '--expect-archive', archive.sha256)
  }
  return target
}

// The server owns both the target and the reader's scope. Task permissions
// never enable this reader. Only disposable tests pass a standalone bundle.
export function knowledgeSource(directory, fixture) {
  const canonical = checkout === join(homedir(), 'GitHub/InnerSanctum')
  function permission(remote) {
    if (fixture) return ['--bundle', fixture]
    if (canonical) return knowledgeTarget(directory, remote)
  }
  const reader = async (signal, remote) => {
    const target = permission(remote)
    if (!target) return
    const output = await new Promise((resolve, reject) => {
      execFile(join(checkout, '.venv/bin/python'), ['-IB', '-m', 'innersanctum.cli', 'graph', ...target], {
        env: { HOME: homedir(), PATH: '/usr/bin:/bin' }, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, signal,
      }, (error, text) => error ? reject(new Error('Knowledge graph unavailable')) : resolve(text))
    })
    signal.throwIfAborted()
    if (isDeepStrictEqual(permission(remote), target)) return JSON.parse(output)
  }
  // No archive files are inspected while unlocking the dashboard.
  reader.available = remote => !!fixture || (canonical && !!personalAccess(directory, remote))
  return reader
}
