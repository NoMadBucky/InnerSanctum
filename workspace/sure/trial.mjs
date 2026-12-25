// Exercise the pinned release without a published port, host mount, real
// credentials or dashboard state. Only a fictional, offline view survives.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { financeSource } from '../finance.mjs'
import { savePrivateJSON } from '../preferences.mjs'

process.umask(0o077)
process.env.TZ = 'UTC' // Match the disposable Rails instance's calendar.
const secret = (length = 32) => randomBytes(length).toString('hex')
const project = `is-finance-${secret(6)}`
const root = import.meta.dirname
const env = {
  PATH: process.env.PATH, HOME: homedir(), TRIAL_DATABASE: secret(), TRIAL_SECRET: secret(64),
  TRIAL_PRIMARY: secret(), TRIAL_DETERMINISTIC: secret(), TRIAL_SALT: secret(),
}
function compose(args, input) {
  return execFileSync('docker', ['--host', `unix://${homedir()}/.docker/run/docker.sock`,
    'compose', '--env-file', '/dev/null', '-p', project, '-f', join(root, 'compose.yaml'), ...args],
  { env, input, encoding: 'utf8', maxBuffer: 3 * 1024 * 1024, stdio: ['pipe', 'pipe', 'inherit'] })
}

// Execute the GET on the web container's own loopback. The API key goes
// through stdin, never in the process list, Compose file or preview.
function transport(url, { method, headers }) {
  assert.equal(method, 'GET')
  assert.equal(new URL(url).origin, 'http://127.0.0.1:3077')
  const raw = compose(['exec', '-T', 'web', 'curl', '-fsS', '--max-time', '5',
    '-H', '@-', '-w', '\n%{content_type}', url], `X-Api-Key: ${headers['X-Api-Key']}\nAccept: application/json\n`)
  const split = raw.lastIndexOf('\n')
  return new Response(raw.slice(0, split), { headers: { 'Content-Type': raw.slice(split + 1) } })
}

function preview(samples) {
  const read = name => readFileSync(join(root, '..', name), 'utf8')
  const font = path => 'data:font/woff2;base64,' + readFileSync(join(root, '../node_modules/@fontsource-variable', path)).toString('base64')
  const style = read('public/app.css').replace('/sans.woff2', font('dm-sans/files/dm-sans-latin-wght-normal.woff2'))
    .replace('/serif.woff2', font('newsreader/files/newsreader-latin-standard-normal.woff2'))
  const panel = read('public/index.html').match(/<section id="finance"[^]*?<\/section>/)[0]
  const path = join(mkdtempSync(join(tmpdir(), 'sure-preview-')), 'Finance.html')
  writeFileSync(path, `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:">
    <title>Inner Sanctum · Finance trial</title>
    <style>${style}\n${read('public/finance.css')}
    #workspace { padding-top: 2rem } #finance-refresh { display:none }
    .trial { border-bottom: 1px solid var(--line); padding-bottom: .7rem; color: var(--brass) }</style>
    <main id="workspace"><p class="trial">Inner Sanctum · Offline preview · Fictional household</p>${panel}</main>
    <script type="module">${read('public/finance.js')}
    const samples = ${JSON.stringify(samples).replaceAll('<', '\\u003c')}
    bindFinance({ months: samples.length, signal: new AbortController().signal,
      element: (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text }),
      request: (_, { month }) => Response.json(samples[month]) }).show(true)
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
  const source = financeSource({ directory, transport })
  const { signal } = new AbortController()
  const current = await source(0, signal), previous = await source(1, signal)
  assert.deepEqual(current.accounts.map(a => a.balance), [512500, 1360000, 30000000, 1780000, 20000, 2500, 10000000])
  assert.deepEqual([current.assets, current.liabilities, current.netWorth], [33672500, 10002500, 23670000])
  assert.deepEqual([current.income, current.spending, current.transactions.length], [325000, 25000, 14])
  assert.deepEqual([previous.income, previous.spending, previous.transactions.length], [280000, 60000, 6])
  assert.equal(previous.netWorth, current.netWorth)
  assert.equal(current.transactions.filter(row => row.group === 'contribution').length, 1)
  const rows = JSON.stringify([current, previous])
  assert(!rows.includes(settings.key) && !settings.accounts.some(a => rows.includes(a.id)))
  assert.doesNotMatch(rows, /Unselected portfolio|Outside income|Market basket/)
  console.log('Verified 7 selected balances and two months of activity, including splits and transfers.')
  if (process.argv.includes('--preview')) preview([current, previous])
} finally {
  rmSync(directory, { recursive: true, force: true })
  compose(['down', '--volumes', '--timeout', '5'])
}
