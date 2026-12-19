import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { dailyTurnBytes, turnUsage } from './turn.mjs'
import { hostedTotals } from './budgets.mjs'

// Read-only, operator-local capacity check. No per-lounge or member report.
export function capacity(db) {
  const network = db.prepare(`SELECT
    (SELECT page_count FROM pragma_page_count) * (SELECT page_size FROM pragma_page_size) AS databaseBytes,
    (SELECT count(*) FROM admissions) AS members,
    (SELECT max(depth) FROM admissions) AS invitationDepth,
    (SELECT count(*) FROM encounters) AS earshotPairs,
    (SELECT count(*) FROM connections) AS crewPairs,
    (SELECT count(*) FROM rooms) AS lounges`).get()
  return { ...network, ...hostedTotals(db) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Specify the path to a Subkey SQLite database.')
  const db = new DatabaseSync(process.argv[2], { readOnly: true })
  const report = { at: new Date().toISOString() }
  try { report.network = capacity(db) } finally { db.close() }
  // Supply the account's billing-cycle start explicitly, not necessarily
  // the first of the month. Only for a TURN-only Realtime account.
  if (process.argv[3]) {
    const [day, cycle] = await Promise.all([turnUsage(process.env), turnUsage(process.env, process.argv[3])])
    const overageGB = Math.max(0, cycle.egressBytes / 1e9 - 1000)
    report.turn = { day, dailyTurnBytes, cycle, estimatedOverageUSD: +(overageGB * .05).toFixed(2) }
  }
  console.log(JSON.stringify(report))
}
