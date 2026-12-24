import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { passwordItem } from './keychain.mjs'

// Keep the Keychain item opaque here. Only the isolated reader decodes it.
function inbox(exec, item, signal) {
  return new Promise((resolve, reject) => {
    const child = exec('/usr/bin/python3', ['-IB', join(import.meta.dirname, 'mailbox.py')], {
      cwd: '/', env: { PATH: '/usr/bin:/bin' }, signal, timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024,
    }, (error, output) => error ? reject(new Error()) : resolve(output))
    child.stdin.on('error', () => reject(new Error()))
    child.stdin.end(item)
  })
}

const count = value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff
const label = (value, max) => typeof value === 'string' && value && [...value].length <= max
  && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]|(?:\/\/|www\.|mailto:|data:|javascript:|tel:)\S/iu.test(value)

// Project only the four display fields. A worker failure or unexpected reply
// must never return diagnostics, identifiers or extra IMAP data to the caller.
function summary(output) {
  const { error, total, unread, messages, partial } = JSON.parse(output)
  if (error === 'auth') return { error }
  if (error !== undefined || !count(total) || (unread !== null && (!count(unread) || unread > total))
      || !Array.isArray(messages) || messages.length > Math.min(8, total)) throw new Error()
  const rows = messages.map(({ sender, subject, date, unread }) => {
    if (!label(sender, 120) || !label(subject, 240) || typeof unread !== 'boolean'
        || (date !== null && (!Number.isSafeInteger(date) || Math.abs(date) > 8.64e15))) throw new Error()
    return { sender, subject, date, unread }
  })
  return { messages: rows, total, unread, ...(partial === true ? { partial } : {}) }
}

// One fresh INBOX read per call. Newest arrivals first; dates are epoch ms or
// null. A missing STATUS count gives unread: null; partial marks skipped rows.
export function mailboxSource({
  key = passwordItem('local.innersanctum.workspace.mailbox', 'personal-imap'), exec = execFile,
} = {}) {
  return async signal => {
    signal.throwIfAborted()
    // security(1) has its own timeout. Stop waiting immediately on lock and
    // never start IMAP from a late Keychain reply. execFile kills a running read.
    let abort
    const cancelled = new Promise(resolve => { abort = () => resolve(null) })
    signal.addEventListener('abort', abort, { once: true })
    try {
      const item = await Promise.race([key.read(), cancelled])
      signal.throwIfAborted()
      if (item == null) return { error: 'setup' }
      if (typeof item !== 'string' || !item.length || item.length > 4096) return { error: 'auth' }
      const output = await Promise.race([inbox(exec, item, signal), cancelled])
      signal.throwIfAborted()
      return summary(output)
    } catch {
      signal.throwIfAborted()
      return { error: 'unavailable' }
    } finally {
      signal.removeEventListener('abort', abort)
    }
  }
}
