// Exercise the pinned release without a published port, host mount, real
// credentials or dashboard state. Only a fictional, offline view survives.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { financeSource } from '../finance.mjs'
import { savePrivateJSON } from '../preferences.mjs'
import { activityWindow, balanceChanges, compareMonthlyLimit, compareSpending, compareStatement } from '../public/finance-review.js'
import { crossMonth, statements } from './statements.mjs'

process.umask(0o077)
process.env.TZ = 'UTC' // Match the disposable Rails instance's calendar.
const secret = (length = 32) => randomBytes(length).toString('hex')
const project = `is-finance-${secret(6)}`
const root = import.meta.dirname
const keys = {
  TRIAL_DATABASE: secret(), TRIAL_SECRET: secret(64),
  TRIAL_PRIMARY: secret(), TRIAL_DETERMINISTIC: secret(), TRIAL_SALT: secret(),
}
function compose(args, input, credentials = keys, encoding = 'utf8') {
  const env = { PATH: process.env.PATH, HOME: homedir(), ...credentials }
  return execFileSync('docker', ['--host', `unix://${homedir()}/.docker/run/docker.sock`,
    'compose', '--env-file', '/dev/null', '-p', project, '-f', join(root, 'compose.yaml'), ...args],
  { env, input, encoding, maxBuffer: 3 * 1024 * 1024, stdio: ['pipe', 'pipe', 'inherit'] })
}

// Execute the GET on the web container's own loopback. The API key goes
// through stdin, never in the process list, Compose file or preview.
function transport(url, { method, headers }) {
  assert.equal(method, 'GET')
  assert.equal(new URL(url).origin, 'http://127.0.0.1:3077')
  const raw = compose(['exec', '-T', 'web', 'curl', '-fsS', '--max-time', '5',
    '-H', '@-', '-w', '\n%{content_type}\n%header{x-ratelimit-limit}\n%header{x-ratelimit-remaining}', url],
    `X-Api-Key: ${headers['X-Api-Key']}\nAccept: application/json\n`)
  const lines = raw.split('\n')
  // This release's self-hosted mode uses NoopApiRateLimiter.
  const remaining = lines.pop()
  assert.equal(remaining, 'Infinity')
  assert.equal(lines.pop(), 'Infinity')
  const type = lines.pop()
  return new Response(lines.join('\n'), { headers: { 'Content-Type': type, 'X-RateLimit-Remaining': remaining } })
}

// Rehearse recovery in this project's empty second database. The one-use
// backup key lives only for this test; no keychain or live backup is opened.
function recovery(directory) {
  const script = readFileSync(join(root, 'recovery.rb'), 'utf8')
  const source = compose(['exec', '-T', 'web', 'bin/rails', 'runner', '-'], script)
  const { receipt, fingerprint } = JSON.parse(source.match(/^COPY=(.+)$/m)[1])
  const dump = compose(['exec', '-T', 'db', 'pg_dump', '-U', 'trial', '-Fc', 'sure_trial'], undefined, keys, 'buffer')
  const file = join(directory, 'trial.backup')
  const key = randomBytes(32), nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  const data = JSON.stringify({ keys, receipt, settings: readFileSync(join(directory, 'sure.json'), 'utf8'),
    database: dump.toString('base64') })
  writeFileSync(file, Buffer.concat([nonce, cipher.update(data), cipher.final(), cipher.getAuthTag()]), { flag: 'wx' })
  const saved = readFileSync(file)
  const decipher = createDecipheriv('aes-256-gcm', key, saved.subarray(0, 12))
  decipher.setAuthTag(saved.subarray(-16))
  const copy = JSON.parse(Buffer.concat([decipher.update(saved.subarray(12, -16)), decipher.final()]))
  assert(copy.settings === readFileSync(join(directory, 'sure.json'), 'utf8'))
  compose(['exec', '-T', 'db', 'createdb', '-U', 'trial', 'sure_restored'])
  compose(['exec', '-T', 'db', 'pg_restore', '--exit-on-error', '-U', 'trial', '-d', 'sure_restored'],
    Buffer.from(copy.database, 'base64'))
  const result = compose(['run', '--rm', '--no-deps', '-T', '-e', 'POSTGRES_DB=sure_restored',
    '--entrypoint', 'bin/rails', 'web', 'runner', '-'], `receipt = ${JSON.stringify(copy.receipt)}\n${script}`, copy.keys)
  assert.equal(result.match(/^RESTORED=(.+)$/m)?.[1], fingerprint)
  console.log('Encrypted database, application keys and receipt restored. Export alone lost pending state, ownership and upload bytes.')
}

function preview(samples, together) {
  const read = name => readFileSync(join(root, '..', name), 'utf8')
  const inline = name => read(`public/${name}.js`).replace(/^import .+ from '\.\/finance-(?:review|plan)\.js'$/gm, '')
  const font = path => 'data:font/woff2;base64,' + readFileSync(join(root, '../node_modules/@fontsource-variable', path)).toString('base64')
  const style = read('public/app.css').replace('/sans.woff2', font('dm-sans/files/dm-sans-latin-wght-normal.woff2'))
    .replace('/serif.woff2', font('newsreader/files/newsreader-latin-standard-normal.woff2'))
  const panel = read('public/index.html').match(/<section id="finance"[^]*?<\/section>/)[0]
  const path = join(mkdtempSync(join(tmpdir(), 'sure-preview-')), 'Finance.html')
  writeFileSync(path, `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:">
    <title>Inner Sanctum · Finance trial</title>
    <style>${style}\n${read('public/finance.css')}
    #workspace { padding-top: 2rem } #finance-refresh { display:none }
    .trial { border-bottom: 1px solid var(--line); padding-bottom: .7rem; color: var(--brass) }</style>
    <main id="workspace"><p class="trial">Inner Sanctum · Offline preview · Fictional household</p>${panel}</main>
    <script type="module">${inline('finance-review')}
    ${inline('finance-plan')}
    ${inline('finance')}
    const { samples, together, examples } = ${JSON.stringify({ samples, together, examples: [...statements,
      { ...statements[0], 0: crossMonth }] }).replaceAll('<', '\\u003c')}
    const view = bindFinance({ months: samples.length, examples, signal: new AbortController().signal,
      samplePlan: { savings: '10000', saved: '1200', spending: '3200', income: '2000', benefitsAfter: '18',
        first: '14', second: '18', horizon: '40', annualReturn: '5', inflation: '2.5', firstReturn: '-20' },
      element: (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text }),
      request: (_, { month, span }) => Response.json(span === 2 ? together : samples[month]) })
    view.show(true)
    addEventListener('pagehide', () => view.show(false))
    addEventListener('pageshow', event => { if (event.persisted) view.show(true) })
    </script></html>`, { flag: 'wx' })
  console.log(`Offline sample: ${path}`)
}

const directory = mkdtempSync(join(tmpdir(), 'sure-trial-'))
console.log(`Starting disposable project ${project}`)
try {
  compose(['up', '-d', '--wait', '--wait-timeout', '120'])
  for (const service of ['web', 'worker']) {
    const routes = compose(['exec', '-T', service, 'cat', '/proc/net/route'])
    assert.doesNotMatch(routes, /^\S+\s+00000000\s/m)
  }
  compose(['exec', '-T', 'web', 'bin/rails', 'security:backfill_encryption[100,false]'])
  const output = compose(['exec', '-T', 'web', 'bin/rails', 'runner', '-'], readFileSync(join(root, 'household.rb')))
  const settings = JSON.parse(output.match(/^TRIAL=(.+)$/m)[1])
  savePrivateJSON(directory, 'sure.json', settings)
  recovery(directory)
  const source = financeSource({ directory, transport, now: () => Date.UTC(2026, 11, 25, 12) })
  const { signal } = new AbortController()
  const current = await source(0, signal), previous = await source(1, signal), together = await source(0, signal, 2)
  assert.deepEqual(current.accounts.map(a => a.balance), [485325, 1360235, 30000000, 1780000, 20000, 6385, 10000000])
  assert.deepEqual([current.assets, current.liabilities, current.netWorth], [33645560, 10006385, 23639175])
  assert.deepEqual([current.income, current.spending, current.transactions.length], [325235, 56060, 23])
  assert.deepEqual([previous.income, previous.spending, previous.transactions.length], [280000, 60000, 6])
  assert.equal(previous.netWorth, current.netWorth)
  assert.deepEqual([together.income, together.spending, together.transactions.length], [605235, 116060, 29])
  for (const [sample, opening, closing] of [[previous, 23170000, 23390000], [current, 23390000, 23639175],
    [together, 23170000, 23639175]]) {
    const summary = sample.worthHistory
    assert.deepEqual([summary.opening, summary.closing, summary.change], [opening, closing, closing - opening])
    assert.equal(summary.values.reduce((sum, item) => sum + item.effect, 0), closing - opening)
  }
  assert.deepEqual(current.worthHistory.values.map(item => item.effect), [110325, 70235, 0, -20000, 20000, -6385, 75000])
  assert.deepEqual(current.worthHistory.values[3], { initial: 1800000, last: 1780000, effect: -20000, asOf: '2026-12-05' })
  assert.deepEqual(current.upcoming, { start: '2026-12-26', end: '2027-01-24', entries: [
    { date: '2026-12-26', name: 'Phone service', amount: -7240, account: 0 },
    { date: '2027-01-01', name: 'Expected paycheck', amount: 325000, account: 0 },
    { date: '2027-01-24', name: 'Next insurance premium', amount: -60000, account: 5 },
  ] })
  assert.deepEqual(together.upcoming, current.upcoming)
  assert.equal(previous.upcoming, undefined)
  assert.deepEqual(balanceChanges(current), [
    { name: 'Bank accounts', initial: 1665000, change: 180560, last: 1845560, movements: [
      { group: 'income', change: 325235 }, { group: 'spending', change: -44675 },
      { group: 'card', change: -5000 }, { group: 'loan', change: -75000 },
      { group: 'contribution', change: -20000 }, { group: 'transfer', change: 0 },
    ] },
    { name: 'Card debt', initial: 0, change: 6385, last: 6385 },
    { name: 'Loan debt', initial: 10075000, change: -75000, last: 10000000 },
  ])
  assert.deepEqual(balanceChanges(together).map(group => group.change), [325560, 6385, -150000])
  const week = activityWindow(current, '2026-12-19', current.end)
  assert.deepEqual([week.income, week.spending, week.rows.length], [235, 9360, 8])
  const comparison = compareSpending(together)
  assert.deepEqual([comparison.days, comparison.previous.spending, comparison.current.spending, comparison.change],
    [25, 60000, 56060, -3940])
  assert.deepEqual(compareMonthlyLimit(together, '600').map(row => row.difference), [3940, 0])
  assert.deepEqual(compareMonthlyLimit(current, '40', 'Groceries').map(row => row.difference), [-525])
  assert.equal(current.transactions.filter(row => row.group === 'contribution').length, 1)
  assert.equal(current.refunds, 800)
  assert.deepEqual(current.transactions.filter(row => row.outside).map(row => row.name), ['Cafe authorization'])
  assert.deepEqual(current.transactions.filter(row => row.repeat).map(row => row.name), ['Transit fare', 'Transit fare'])
  for (const [offset, sample] of [current, previous].entries()) {
    for (const [index, statement] of Object.entries(statements[offset])) {
      const result = compareStatement(sample, Number(index), statement)
      assert(result.agrees, `Statement mismatch: ${sample.accounts[index].name} in ${sample.start}`)
      if (statement.lines) assert.equal(result.comparison.matched, statement.lines.split('\n').length)
    }
  }
  assert(compareStatement(together, 0, crossMonth).agrees)
  const changed = { ...crossMonth, lines: crossMonth.lines.replace('-1000.00', '-1000.01') }
  assert.equal(compareStatement(together, 0, changed).agrees, false)
  const rows = JSON.stringify([current, previous, together])
  assert(!rows.includes(settings.key) && !settings.accounts.some(a => rows.includes(a.id)))
  assert.doesNotMatch(rows, /Unselected portfolio|Outside income|Outside schedule|Beyond the window|Market basket|IS:refund|trial\.png|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/)
  console.log('Verified 7 balances, net worth changes, 3 future entries, 8 monthly statements, a cross-month statement and a one-cent discrepancy.')
  if (process.argv.includes('--preview')) preview([current, previous], together)
} finally {
  rmSync(directory, { recursive: true, force: true })
  compose(['down', '--volumes', '--timeout', '5'])
}
