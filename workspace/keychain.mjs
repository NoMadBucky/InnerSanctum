import { execFile } from 'node:child_process'

// The service and account come from fixed application constants. Pass
// restricted, whitespace-free secrets to security(1) on stdin only.
export function passwordItem(service, account, format, failure = () => new Error('Keychain unavailable')) {
  const item = ['-s', service, '-a', account]
  function security(args, input = '') {
    return new Promise((resolve, reject) => {
      const child = execFile('/usr/bin/security', args, { timeout: 15_000, maxBuffer: 4096 },
        (error, stdout) => {
          if (!error) resolve(stdout.trim())
          else if (!input && error.code === 44) resolve(null) // errSecItemNotFound
          else reject(failure())
        })
      child.stdin.on('error', () => reject(failure()))
      child.stdin.end(input)
    })
  }
  const read = () => security(['find-generic-password', ...item, '-w'])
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
