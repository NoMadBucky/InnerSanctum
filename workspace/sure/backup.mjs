// Stream PostgreSQL, the complete Active Storage volume, Redis and the
// installation settings into separate authenticated files. No plaintext dump,
// host extraction, docker.sock mount or password in command arguments.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { constants, createWriteStream, existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { validFinanceSettings } from '../finance.mjs'
import { savePrivateJSON } from '../preferences.mjs'
import { connection } from './connection.mjs'
import { ensure, exclusive, privateDirectory, provision, removeRehearsal, testTarget, validState } from './service.mjs'

const names = ['database', 'uploads', 'queue']
const format = 'Inner Sanctum Finance backup 1'
const nonceSize = 12, tagSize = 16
const backupName = /^\d{4}-\d\d-\d\dT\d{6}Z-[0-9a-f]{16}$/

// A receipt identifies the actual local files tested. Check them without
// retrieving the recovery key during status, selection or renewal. Full
// authentication and a real restore remain mandatory for a new receipt.
export function archiveFiles(directory) {
  ensure(backupName.test(basename(privateDirectory(directory))), 'Check the protected backup directory.')
  return ['manifest', ...names].map(name => {
    const info = lstatSync(join(directory, name + '.enc'), { bigint: true })
    ensure(info.isFile() && info.uid === BigInt(process.getuid()) && info.nlink === 1n &&
      !(info.mode & 0o077n) && info.size > BigInt(nonceSize + tagSize), 'Invalid or unprotected backup file.')
    return `${info.dev}:${info.ino}:${info.ctimeNs}:${info.size}`
  })
}

function parameters(key, id, name) {
  ensure(typeof key === 'string' && /^[a-f0-9]{64}$/.test(key) && backupName.test(id) &&
    ['manifest', ...names].includes(name), 'Invalid backup parameters.')
  return { secret: Buffer.from(key, 'hex'), context: Buffer.from(`${format}/${id}/${name}`) }
}

export async function seal(directory, id, name, key, source) {
  const { secret, context } = parameters(key, id, name)
  const nonce = randomBytes(nonceSize)
  const cipher = createCipheriv('aes-256-gcm', secret, nonce)
  cipher.setAAD(context)
  async function* encrypt() {
    yield nonce
    let total = 0
    for await (const chunk of source) {
      total += chunk.length
      yield cipher.update(chunk)
    }
    ensure(total > 0, 'Empty backup component.')
    yield cipher.final()
    yield cipher.getAuthTag()
  }
  await pipeline(encrypt(), createWriteStream(join(privateDirectory(directory), name + '.enc'),
    { flags: 'wx', mode: 0o600, flush: true }))
}

async function openPart(directory, id, name, key) {
  const { secret, context } = parameters(key, id, name)
  const file = await open(join(directory, name + '.enc'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    const end = stat.size - tagSize
    ensure(stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1 && !(stat.mode & 0o077) &&
      end > nonceSize && (name !== 'manifest' || stat.size < 131_072), 'Invalid or unprotected backup component.')
    const nonce = Buffer.alloc(nonceSize), tag = Buffer.alloc(tagSize)
    await file.read(nonce, 0, nonceSize, 0)
    await file.read(tag, 0, tagSize, end)
    async function* decrypt() {
      const current = await file.stat()
      ensure(current.ctimeMs === stat.ctimeMs && current.size === stat.size, 'A backup component changed during recovery.')
      const decipher = createDecipheriv('aes-256-gcm', secret, nonce)
      decipher.setAAD(context)
      decipher.setAuthTag(tag)
      for await (const chunk of file.createReadStream({ start: nonceSize, end: end - 1, autoClose: false })) {
        yield decipher.update(chunk)
      }
      yield decipher.final()
    }
    // Authenticate the entire held file before pg_restore or tar is started.
    const data = []
    for await (const chunk of decrypt()) if (name === 'manifest') data.push(chunk)
    return { file, decrypt, data: Buffer.concat(data) }
  } catch (error) {
    await file.close()
    throw error
  }
}

export async function withArchive(directory, key, use) {
  const id = basename(privateDirectory(directory))
  const parts = {}
  try {
    for (const name of ['manifest', ...names]) parts[name] = await openPart(directory, id, name, key)
    const manifest = JSON.parse(parts.manifest.data.toString())
    const { state, reader } = manifest
    ensure(manifest.format === format && manifest.id === id && validState(state) && state.phase === 'ready' &&
      (reader === null || (validFinanceSettings(reader) && reader.managed?.id === state.id)),
    'Invalid Finance backup manifest.')
    return await use(manifest, parts)
  } finally {
    await Promise.all(Object.values(parts).map(part => part.file.close()))
  }
}

function command(name, restore) {
  if (name === 'database') {
    const args = restore ? ['pg_restore', '--exit-on-error', '--single-transaction', '-U', 'household', '-d', 'household'] :
      ['pg_dump', '-U', 'household', '-Fc', 'household']
    return ['exec', '-T', 'db', ...args]
  }
  const [service, dir] = name === 'uploads' ? ['web', '/rails/storage'] : ['redis', '/data']
  return ['run', '--rm', '-T', '--no-deps', '--entrypoint', 'tar', service, '-C', dir,
    ...(restore ? ['-xpf', '-'] : ['-cf', '-', '.'])]
}

async function transfer(app, name, { directory, id, key, restore }) {
  const child = app.stream(command(name, !!restore))
  const done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => resolve(code))
  })
  if (restore) child.stdout.resume()
  else child.stdin.end()
  try {
    const copy = restore ? pipeline(restore.decrypt(), child.stdin) : seal(directory, id, name, key, child.stdout)
    const [code] = await Promise.all([done, copy])
    ensure(code === 0, `Failed to transfer ${name}.`)
  } finally {
    if (child.exitCode === null) child.kill()
    await done
  }
}

export async function backup(app, key, reader = connection(app)) {
  await app.verify()
  const parent = join(app.target.directory, 'backups')
  mkdirSync(parent, { mode: 0o700, recursive: true })
  const id = new Date().toISOString().replace(/:/g, '').replace(/\.\d+Z$/, 'Z') + '-' + randomBytes(8).toString('hex')
  const destination = join(privateDirectory(parent), id)
  const temporary = mkdtempSync(join(parent, '.incomplete-'))
  try {
    // Refuse new requests before stopping the writers. Both stay stopped
    // across all three reads, including uploads which have no DB transaction.
    try {
      app.stop('gateway', 'web')
      app.stop('worker')
      const counts = app.rails('archive', { apiKey: reader?.managed.apiKey }, true)
      app.stop('redis')
      const manifest = { format, id, state: app.state, counts, reader }
      await seal(temporary, id, 'manifest', key, [Buffer.from(JSON.stringify(manifest))])
      for (const name of names) await transfer(app, name, { directory: temporary, id, key })
      renameSync(temporary, destination)
    } finally {
      await app.up()
    }
    await withArchive(destination, key, () => {})
    return destination
  } finally {
    rmSync(temporary, { recursive: true, force: true })
  }
}

async function restore(app, { state, counts, reader }, parts, replacement) {
  app.start('db')
  for (const name of names) await transfer(app, name, { restore: parts[name] })
  app.start('redis')
  const identity = { id: state.id, apiKey: reader?.managed.apiKey }
  const restored = app.rails('archive', identity, true)
  ensure(JSON.stringify(counts) === JSON.stringify(restored), 'Recovered household counts disagree.')
  ensure(app.rails('restore', { ...identity, newId: app.state.id, replacement }, true).ready, 'Check restored sessions and keys.')
  if (reader?.accounts.length) {
    const { accounts, upcoming, netWorthHistory } = reader
    savePrivateJSON(app.target.directory, 'previous-selection.json', { accounts, upcoming, netWorthHistory })
  }
  app.ready()
}

// A rehearsal creates no HTTP listeners. A real recovery also stops before
// publication, with a fresh TLS identity and no enabled dashboard reader.
export async function recover(directory, key, target, replacement) {
  return withArchive(directory, key, async (manifest, parts) => {
    const app = provision(target, manifest.state)
    return exclusive(target.directory, async () => {
      try { await restore(app, manifest, parts, replacement) } finally { app.stop() }
      return app
    })
  })
}

export async function checkRestore(directory, key) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'finance-restore-'))
  const target = testTarget(base, 'restore')
  console.log(`Checking recovery in ${target.project}`)
  try {
    await recover(directory, key, target)
  } finally {
    if (existsSync(join(target.directory, 'instance.json'))) removeRehearsal(target)
    rmSync(base, { recursive: true, force: true })
  }
}
