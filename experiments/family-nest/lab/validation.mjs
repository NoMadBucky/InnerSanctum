import { setTimeout as delay } from 'node:timers/promises'

export class LabError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const uuid = value =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)

export function validBytes(value, min, max) {
  if (typeof value !== 'string' || value.length > 4 * Math.ceil(max / 3)) return false
  const bytes = Buffer.from(value, 'base64')
  return bytes.length >= min && bytes.length <= max && bytes.toString('base64') === value
}

// A PDS can accept the first record before the independent group host has
// registered its writer. Don't acknowledge a write that readers can't discover.
export async function confirmWriter(reader, did) {
  const signal = AbortSignal.timeout(5_000)
  for (;;) {
    for await (const entry of reader.writers({ signal })) {
      if (entry.repo === did && entry.$type === 'com.atproto.space.defs#repoWrite') return
    }
    await delay(100, undefined, { signal })
  }
}
