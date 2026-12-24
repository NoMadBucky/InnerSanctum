// Private companion to MailboxSetup. Use the same reader as Home on both
// sides of the Keychain write. Exit codes only; never print mail or secrets.
import { passwordItem } from './keychain.mjs'
import { mailboxSource } from './mailbox.mjs'
import { execFile } from 'node:child_process'

async function check() {
  const mode = process.argv[2]
  if (process.argv.length !== 3 || !['before', 'after'].includes(mode)) return 2
  let supplied = ''
  for await (const chunk of process.stdin) {
    supplied += chunk.toString('utf8')
    if (supplied.length > 4096) return 2
  }
  if (!supplied) return 2
  const key = passwordItem('local.innersanctum.workspace.mailbox', 'personal-imap')
  let failure = 1
  const read = mailboxSource({
    key: { async read() {
      if (mode === 'before') return supplied
      const item = await key.read({ interactive: true })
      if (item !== supplied) throw new Error()
      return item
    } },
    exec(file, args, options, done) {
      return execFile(file, [...args, '--check'], options, (error, output) => {
        if (error?.code >= 10 && error.code <= 17) failure = error.code
        else if (error?.killed) failure = 18
        else if (error) failure = 19
        else failure = 20
        done(error, output)
      })
    },
  })
  const result = await read(new AbortController().signal)
  if (result.error === 'auth') return 3
  return Array.isArray(result.messages) ? 0 : failure
}

try { process.exitCode = await check() } catch { process.exitCode = 1 }
