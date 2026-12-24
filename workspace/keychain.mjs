import { execFile } from 'node:child_process'

// The service and account come from fixed application constants. Pass
// restricted, whitespace-free secrets to security(1) on stdin only.
export function passwordItem(service, account, format, failure = () => new Error('Keychain unavailable')) {
  const item = ['-s', service, '-a', account]
  function security(args, input = '', timeout = 15_000) {
    return new Promise((resolve, reject) => {
      const child = execFile('/usr/bin/security', args, { timeout, maxBuffer: 4096 },
        (error, stdout) => {
          if (!error) resolve(stdout.trim())
          else if (!input && error.code === 44) resolve(null) // errSecItemNotFound
          else reject(failure())
        })
      child.stdin.on('error', () => reject(failure()))
      child.stdin.end(input)
    })
  }
  // The native setup dialog can require typing a login password into a
  // separate macOS prompt. Keep the normal dashboard deadline unchanged.
  const read = ({ interactive = false } = {}) => security(['find-generic-password', ...item, '-w'], '', interactive ? 60_000 : 15_000)
  return {
    read,
    async save(value) {
      if (typeof value !== 'string' || !format.test(value)) throw failure()
      await security(['-i'], `add-generic-password -U -s ${service} -a ${account} -w ${value}\n`)
      if (await read() !== value) throw failure()
    },
    remove: () => security(['delete-generic-password', ...item]),
  }
}
