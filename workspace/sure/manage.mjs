// Run in a private Terminal. Nothing in the HTTP server imports this module.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { lstatSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loginPasswordItem } from '../keychain.mjs'
import { editorHost } from '../finance.mjs'
import { privateJSON, savePrivateJSON } from '../preferences.mjs'
import { archiveFiles, backup, checkRestore, recover, withArchive } from './backup.mjs'
import { connect, connection, disconnect, renewReader, requireUnlinked, selectInteractively, unlink } from './connection.mjs'
import { changeEditor, checkPorts, checkVacant, ensure, exclusive, identity, loadService, localTarget, OperatorError, provision, tailnetOwner } from './service.mjs'

const help = `Inner Sanctum Finance · Mac operator

  node workspace/sure/manage.mjs <command>

  preflight                  Check a new installation without creating it
  install --empty-household  Create one owner, verify an empty ledger and test recovery
  status                     Check services, isolation and dashboard access
  start | stop               Start and verify, or stop while keeping all volumes
  editor --private HOST      Prepare the owner-only editor for Tailscale Serve
  editor --local             Restore the Mac-only editor after removing its route
  connect --local            Show Finance on the localhost dashboard
  connect --both             Show Finance on localhost and private HTTPS
  select                     Choose accounts and verify the read-only connection
  renew                      Replace the 90-day reader, keeping selection and access
  disconnect                 Remove the reader and revoke the key in Sure
  backup                     Pause writes, encrypt and test a full restore
  check-backup PATH          Check a copy using the separately held key
  recover --new PATH         Restore on an unused Mac target; leave it stopped

See workspace/sure/README.md for approval, credentials, recovery and rollback.
No command accepts a password, read key, recovery key or account ID.`

const keyFormat = /^[a-f0-9]{64}$/
const receipt = 'last-verified.json'
const requireBackup = 'Create and verify a backup of this installation before enabling Finance.'

function nativeItems() {
  const service = 'local.innersanctum.finance'
  return { owner: loginPasswordItem(service, 'owner'), recovery: loginPasswordItem(service, 'recovery') }
}

// The independent copy is entered in a hidden system dialog, never in a
// command, environment variable, browser, terminal prompt or application log.
function independentKey() {
  const script = 'text returned of (display dialog "Enter the 64-character recovery key for this backup." ' +
    'with title "Inner Sanctum Finance" default answer "" with hidden answer)'
  const result = spawnSync('/usr/bin/osascript', ['-e', script], { encoding: 'utf8', timeout: 300_000, maxBuffer: 4096 })
  const key = result.stdout?.trim()
  ensure(result.status === 0 && keyFormat.test(key), 'Recovery key entry was cancelled or incomplete.')
  return key
}

export function parse(args) {
  const [action, option, path] = args
  if (!args.length || (args.length === 1 && ['--help', 'help'].includes(action))) return { action: 'help' }
  if (args.length === 1 && ['preflight', 'start', 'stop', 'status', 'select', 'renew', 'disconnect', 'backup'].includes(action)) {
    return { action }
  }
  if (args.length === 2 && action === 'install' && option === '--empty-household') return { action }
  if (args.length === 2 && action === 'editor' && option === '--local') return { action }
  if (args.length === 3 && action === 'editor' && option === '--private' && editorHost(path)) return { action, host: path }
  if (args.length === 2 && action === 'connect' && ['--local', '--both'].includes(option)) {
    return { action, access: option.slice(2) }
  }
  if (args.length === 2 && action === 'check-backup' && option && !option.startsWith('-')) return { action, path: resolve(option) }
  if (args.length === 3 && action === 'recover' && option === '--new' && path && !path.startsWith('-')) {
    return { action, path: resolve(path) }
  }
  throw new OperatorError('Unknown command or arguments. Run manage.mjs --help.')
}

async function unused(items) {
  ensure(!await items.owner.has() && !await items.recovery.has(),
    'Finance credentials already exist in the login Keychain. They will not be replaced.')
}

export async function newCredentials(items) {
  await unused(items)
  let password
  do { password = randomBytes(32).toString('base64url') } while (password.startsWith('-'))
  const key = randomBytes(32).toString('hex')
  await items.recovery.add(key)
  await items.owner.add(password)
  ensure(await items.owner.read() === password && await items.recovery.read() === key, 'Check the two new Keychain items.')
  return { password, key }
}

async function preflight(target, items) {
  checkVacant(target)
  requireUnlinked(target)
  await unused(items)
  if (target.project === localTarget().project) await checkPorts()
}

export async function verifiedBackup(app, key) {
  ensure(typeof key === 'string' && keyFormat.test(key), 'Check the Finance recovery key in the login Keychain.')
  const directory = await backup(app, key)
  const files = archiveFiles(directory)
  await checkRestore(directory, key)
  ensure(JSON.stringify(files) === JSON.stringify(archiveFiles(directory)), 'Local backup changed during verification.')
  savePrivateJSON(app.target.directory, receipt, { instance: app.state.id, backup: basename(directory), files })
  return directory
}

export function lastBackup(app) {
  const result = privateJSON(app.target.directory, receipt, null, 1024)
  if (result?.instance !== app.state.id || typeof result.backup !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d{6}Z-[0-9a-f]{16}$/.test(result.backup)) return
  const path = join(app.target.directory, 'backups', result.backup)
  try {
    if (JSON.stringify(archiveFiles(path)) === JSON.stringify(result.files)) return result.backup
  } catch { /* Missing, replaced or no longer private. A fresh backup is required. */ }
}

export async function install(target, items) {
  await preflight(target, items)
  const app = provision(target)
  return exclusive(target.directory, async () => {
    try {
      const { password, key } = await newCredentials(items)
      app.prepare(password)
      ensure((await app.up()).empty, 'Expected an empty installation.')
      const directory = await verifiedBackup(app, key)
      ensure((await app.verify()).empty && !connection(app), 'Check initial Finance state.')
      return directory
    } catch (error) {
      app.stop()
      throw error
    }
  })
}

export async function restoreNew(target, items, path, getKey = independentKey) {
  await preflight(target, items)
  const key = getKey()
  // Verify this key and the supplied archive before touching Keychain or
  // allocating anything on the destination Mac.
  await withArchive(path, key, ({ state }) => {
    ensure(state.zone === Intl.DateTimeFormat().resolvedOptions().timeZone,
      'The destination Mac must use the household time zone before recovery.')
  })
  await preflight(target, items)
  const { password } = await newCredentials(items)
  return recover(path, key, target, password)
}

async function main({ action, access, path, host }) {
  if (action === 'help') return console.log(help)
  const target = localTarget()
  const items = nativeItems()
  if (action === 'preflight') {
    await preflight(target, items)
    return console.log('Target, ports, pinned images, dashboard settings and Keychain names are available.')
  }
  if (action === 'install') {
    const directory = await install(target, items)
    console.log(`Empty Sure household verified. Recovery checked: ${basename(directory)}`)
    console.log('Owner: owner@household.invalid. In Keychain Access, find local.innersanctum.finance (owner and recovery).')
    return console.log('Dashboard disconnected. Keep real records out pending security and recovery review.')
  }
  if (action === 'check-backup') {
    await checkRestore(path, independentKey())
    return console.log('Recovery checked in separate storage. The temporary copy was removed.')
  }
  if (action === 'recover') {
    await restoreNew(target, items, path)
    console.log('Restored and stopped. A fresh owner password and backup key are in Keychain. Check MFA before starting.')
    return console.log('Keep the original recovery key for older archives. Start and back up the new installation before reconnecting.')
  }
  ensure(lstatSync(target.directory, { throwIfNoEntry: false }), 'No local Finance installation found. Check the Mac and user account.')
  await exclusive(target.directory, async () => {
    if (action === 'disconnect') {
      // The first part works even with Docker Desktop shut down.
      unlink(identity(target, true))
      console.log('Dashboard reader disabled. Close or lock open views. Checking revocation in Sure…')
      try {
        disconnect(loadService(target))
      } catch {
        throw new OperatorError('Revocation not confirmed. Check the installation and repeat disconnect with Sure running.')
      }
      return console.log('Read key revoked.')
    }
    const app = loadService(target, { incomplete: action === 'stop' || action === 'status' })
    if (action === 'stop') {
      app.stop()
      ensure(!app.running().length, 'Check Finance services before continuing.')
      return console.log('Finance stopped. Ledger, uploads, keys, backups and configuration retained.')
    }
    if (action === 'start') {
      await app.up()
      return console.log('Finance is running. Owner, private defaults, network and anonymous denial verified.')
    }
    if (action === 'status') {
      console.log(`State: ${app.state.phase}. Last verified local backup: ${lastBackup(app) || 'none found'}.`)
      const link = connection(app)
      console.log(`Dashboard: ${!link ? 'disconnected' : link.managed.access === 'both' ? 'localhost and private HTTPS' : 'localhost only'}.`)
      console.log(`Editor gateway: ${app.editor ? 'Mac and private HTTPS backend (check Serve separately)' : 'Mac only'}.`)
      if (!app.running().length) return console.log('Finance stopped.')
      await app.verify()
      const reader = app.rails('reader', { apiKey: link?.managed.apiKey })
      if (reader.extra) console.log('There is an extra active reader. Complete renewal or disconnect to revoke access.')
      if (link?.accounts.length) {
        console.log(reader.expires ? `Read key expires ${reader.expires.slice(0, 10)} UTC. Use renew before then.`
          : 'Read key expired or revoked. Review the selection and run renew if still authorized.')
      } else if (link) console.log('No accounts selected. No key in the dashboard.')
      return console.log('Finance is running. Owner, private defaults, network and anonymous denial verified.')
    }
    if (action === 'backup') {
      const directory = await verifiedBackup(app, await items.recovery.read())
      return console.log(`Backup verified by isolated restore: ${basename(directory)}`)
    }
    if (action === 'editor') {
      ensure(!connection(app), 'Disconnect the dashboard before changing the editor gateway.')
      if (host) ensure(lastBackup(app), requireBackup)
      await changeEditor(app, host ? tailnetOwner(host) : undefined)
      return console.log(host ? 'Private editor backend verified. Check Serve separately.' : 'Mac-only editor verified.')
    }
    ensure(lastBackup(app), requireBackup)
    await app.verify()
    if (action === 'select') return selectInteractively(app)
    if (action === 'renew') {
      const expiry = await renewReader(app)
      return console.log(`Read key replaced and verified. Refresh Finance. Expires ${expiry.slice(0, 10)} UTC.`)
    }
    await connect(app, access)
    console.log('Dashboard linked without account access. Unlock again to see Household finance on Home.')
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.umask(0o077)
  try {
    await main(parse(process.argv.slice(2)))
  } catch (error) {
    console.error(error instanceof OperatorError ? error.message : 'Finance operation failed. Check private files, Keychain and Docker Desktop.')
    process.exitCode = 1
  }
}
