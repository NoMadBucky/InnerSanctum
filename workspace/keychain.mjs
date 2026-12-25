import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const unavailable = () => new Error('Keychain unavailable')

function security(args, { input = '', timeout = 15_000, failure = unavailable, signal } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/security', args, { timeout, maxBuffer: 4096, signal },
      (error, stdout) => {
        if (!error) resolve(stdout.trim())
        else if (!input && error.code === 44) resolve(null) // errSecItemNotFound
        else reject(failure())
      })
    child.stdin.on('error', () => reject(failure()))
    child.stdin.end(input)
  })
}

// The service and account come from fixed application constants. Pass
// restricted, whitespace-free secrets to security(1) on stdin only.
export function passwordItem(service, account, format, failure = unavailable) {
  const item = ['-s', service, '-a', account]
  // The native setup dialog can require typing a login password into a
  // separate macOS prompt. Keep the normal dashboard deadline unchanged.
  const read = ({ interactive = false } = {}) => security(['find-generic-password', ...item, '-w'],
    { timeout: interactive ? 60_000 : 15_000, failure })
  return {
    read,
    async save(value) {
      if (typeof value !== 'string' || !format.test(value)) throw failure()
      await security(['-i'], { input: `add-generic-password -U -s ${service} -a ${account} -w ${value}\n`, failure })
      if (await read() !== value) throw failure()
    },
    remove: () => security(['delete-generic-password', ...item], { failure }),
  }
}

// One add-only item in this Mac user's file-based login Keychain. A presence
// check omits -w so opening a panel never retrieves the stored password.
export function loginPasswordItem(service, account, run = security) {
  const file = join(homedir(), 'Library/Keychains/login.keychain-db')
  const item = ['-s', service, '-a', account]
  const has = async signal => await run(['find-generic-password', ...item, file], { signal }) !== null
  const read = signal => run(['find-generic-password', ...item, '-w', file], { signal })
  return {
    has, read,
    async add(value, signal) {
      // Keep the entire command inside a single security -i input line.
      // No -U: even a concurrent add must never replace an existing login.
      if (![service, account, file].every(s => /^[\w./-]+$/.test(s))
          || typeof value !== 'string' || !/^[A-Za-z0-9_][A-Za-z0-9_-]*$/.test(value)) throw unavailable()
      const input = `add-generic-password -s ${service} -a ${account} -w ${value} ${file}\n`
      if (input.length > 4000) throw unavailable()
      await run(['-i'], { input, signal })
      if (await read(signal) !== value) throw unavailable()
    },
    async remove(signal) {
      await run(['delete-generic-password', ...item, file], { signal })
      if (await has(signal)) throw unavailable()
    },
  }
}
