// Offline review of the paused Synology trial. No DSM client or authority
// to change accounts. The operator must independently check the peer, use
// a fresh administrator login and bind each observation to that window.
import { isDeepStrictEqual } from 'node:util'

// Can run entirely in the private administrator window. Project the two
// unfiltered Resource Monitor lists to full account names only, retaining
// the server's separate totals. Never export a row, file path or username.
export function trialActivity(administrator, connected, accessed) {
  const trial = ['studiopilotread', 'studiopilotdata']
  function name(value) {
    if (typeof value !== 'string' || value.length > 512) return
    const text = value.normalize('NFKC').trim().toLowerCase()
    // Unknown display values, redactions and abbreviations are inconclusive.
    // NFKC also expands an ellipsis to three periods.
    const match = /^(?:([^\\@]+)\\)?([^\\@]+)(?:@([^\\@]+))?$/u.exec(text)
    if (!match || text.includes('...')) return
    for (const part of match.slice(1)) {
      if (part !== undefined && (!/^[\p{L}\p{N}._ -]+$/u.test(part) || !/[\p{L}\p{N}]/u.test(part) ||
          /^(?:unknown|none|null|undefined|unavailable|redacted|hidden)$/.test(part.trim()))) return
    }
    return match[2].trim()
  }
  const control = name(administrator)
  if (!control || trial.includes(control)) return
  function count(list, requireControl) {
    if (!Array.isArray(list?.users) || Object.keys(list).length !== 2 ||
        !Object.hasOwn(list, 'users') || !Object.hasOwn(list, 'total') ||
        list.total !== list.users.length || list.total >= 500) return
    let seen = false, matches = 0
    for (const user of list.users) {
      const account = name(user)
      if (!account) return
      if (user === administrator) seen = true
      if (trial.includes(account)) matches++
    }
    if (!requireControl || seen) return matches
  }
  const sessions = count(connected, true), files = count(accessed, false)
  if (sessions !== undefined && files !== undefined) return { sessions, files }
}

const paused = {
  baselineMatches: true, existing: 8, accountsDisabled: 2, sessions: 0, idsConfirmed: true,
  trial: [
    { role: 'library', quota: 2048, used: 0, trial: ['ro', 'deny'] },
    { role: 'service', quota: 5120, used: 0, trial: ['deny', 'ro'] },
  ],
}
const signedOut = { clickedSignOut: true, verified: true, desktop: false, login: true, activeAdmin: false }

// Start a fresh review after signing back in. Record the start of each
// reread locally and each result at completion. A pass describes only the
// observed disabled state; it cannot prove a password change or revocation.
export function observedPausedTrial(review, now = Date.now()) {
  const { signedInAt, first, second, signOut } = review ?? {}
  function time(record, expected) {
    if (!record || typeof record.at !== 'string') return NaN
    const { at, ...data } = record
    const ms = Date.parse(at)
    return Number.isFinite(ms) && new Date(ms).toISOString() === at && isDeepStrictEqual(data, expected) ? ms : NaN
  }
  const idle = { sessions: 0, files: 0 }
  if (!Number.isSafeInteger(signedInAt) || !Number.isSafeInteger(now) || now - signedInAt > 5 * 60_000) return false
  let completed = signedInAt
  for (const [sample, gap] of [[first, 0], [second, 30_000]]) {
    const baseline = time(sample?.baseline, paused)
    const activity = time(sample?.activity, idle)
    if (!Number.isSafeInteger(sample?.startedAt) || !(completed + gap <= sample.startedAt &&
        sample.startedAt <= baseline && baseline <= activity)) return false
    completed = activity
  }
  const end = time(signOut, signedOut)
  return completed <= end && end <= now
}
