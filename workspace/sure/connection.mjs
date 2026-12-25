import { lstatSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { financeSource, validFinanceSettings } from '../finance.mjs'
import { privateFile, privateJSON, savePrivateJSON, validDay } from '../preferences.mjs'
import { ensure, privateDirectory } from './service.mjs'

const filename = 'sure.json'

export function requireUnlinked(target) {
  if (!lstatSync(target.workspace, { throwIfNoEntry: false })) return
  ensure(privateFile(privateDirectory(target.workspace), filename, 24_576) === undefined,
    'Existing dashboard settings found. Nothing will be adopted or replaced.')
}

export function connection(app) {
  if (!lstatSync(app.target.workspace, { throwIfNoEntry: false })) return null
  const bytes = privateFile(privateDirectory(app.target.workspace), filename, 24_576)
  if (bytes === undefined) return null
  const config = bytes && JSON.parse(bytes.toString())
  ensure(validFinanceSettings(config) && config.managed?.id === app.state.id &&
    config.managed.certificate === app.certificate(), 'The existing reader is unsafe or belongs to another installation.')
  return config
}

async function activate(app, previous, config) {
  ensure(validFinanceSettings(config), 'Invalid Finance settings.')
  const directory = mkdtempSync(join(app.target.directory, '.candidate-'))
  try {
    savePrivateJSON(directory, filename, config)
    const read = financeSource({ directory, readerPort: app.ports()[1] })
    ensure(read, 'Check account labels and selection size.')
    const data = await read(0, new AbortController().signal)
    ensure(config.accounts.length ? data.accounts.length === config.accounts.length : data.setup,
      'The candidate connection could not verify all selected accounts.')
    ensure(JSON.stringify(previous) === JSON.stringify(connection(app)), 'The previous selection changed. Try again.')
    savePrivateJSON(app.target.workspace, filename, config)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

// Installing Sure and enabling the dashboard are separate decisions. This
// first link allows a health check and the planning form, with no API key.
export async function connect(app, access) {
  ensure(lstatSync(app.target.workspace, { throwIfNoEntry: false }), 'Set up the private dashboard directory on this Mac first.')
  privateDirectory(app.target.workspace)
  ensure(!connection(app), 'Finance is already linked. Use select or disconnect first.')
  const managed = { id: app.state.id, certificate: app.certificate(), access }
  if (access === 'both' && app.editor) managed.editor = app.editor.host
  await activate(app, null, { managed, accounts: [] })
}

export async function selectAccounts(app, previous, { accounts, upcoming, netWorthHistory }, renew = false) {
  ensure(previous && JSON.stringify(previous) === JSON.stringify(connection(app)), 'Check the existing Finance link.')
  const config = { managed: { ...previous.managed }, accounts, upcoming, netWorthHistory }
  const today = new Date().toLocaleDateString('sv-SE')
  ensure(accounts?.length && validFinanceSettings({ ...config, managed: { ...config.managed, apiKey: '0'.repeat(64) } })
    && accounts.every(a => !a.through || a.through <= today), 'Check the selected accounts, labels and dates.')
  const issued = app.rails('select', { accounts: accounts.map(a => a.id), apiKey: previous.managed.apiKey, renew })
  ensure(typeof issued.apiKey === 'string' && /^[a-f0-9]{64}$/.test(issued.apiKey) &&
    (!renew || (issued.created && issued.apiKey !== previous.managed.apiKey)), 'Check the reader in Sure before continuing.')
  config.managed.apiKey = issued.apiKey
  try {
    await activate(app, previous, config)
  } catch (error) {
    if (issued.created) ensure(app.rails('revoke', { apiKey: issued.apiKey }).revoked, 'Check the new key in Sure before continuing.')
    throw error
  }
  if (issued.created && previous.managed.apiKey) {
    ensure(app.rails('retain', { apiKey: issued.apiKey }).retained, 'Check the previous key in Sure before continuing.')
  }
  return issued.expires
}

export async function renewReader(app) {
  const previous = connection(app)
  ensure(previous?.accounts.length, 'Select accounts before renewing the read key.')
  return selectAccounts(app, previous, previous, true)
}

// Disable future dashboard reads even if Sure is offline. The operator can
// repeat this command after restarting Sure to complete revocation.
export function unlink(app) {
  if (connection(app)) rmSync(join(app.target.workspace, filename))
}

export function disconnect(app) {
  unlink(app)
  ensure(app.rails('revoke').revoked, 'Check the read key in Sure.')
}

function safeText(text) {
  return text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').slice(0, 128)
}

export async function choose({ accounts: available }, previous, ask, print = console.log, recovered) {
  ensure(available.length, 'Create a manual USD account in Sure first. No dashboard settings changed.')
  const before = recovered ?? previous
  print('Select the accounts to include, in display order. A star marks the ' + (recovered ? 'recovered' : 'current') + ' selection.')
  for (const [i, [id, name, type]] of available.entries()) {
    const selected = before.accounts.some(row => row.id === id)
    print(`${selected ? '*' : ' '} ${i + 1}. ${safeText(name)} · ${safeText(type)}`)
  }
  const choice = (await ask('Account numbers from this list, separated by commas (blank cancels): ')).trim()
  if (!choice) return null
  const indexes = choice.split(',').map(s => s.trim())
  ensure(indexes.length <= 32 && new Set(indexes).size === indexes.length &&
    indexes.every(n => /^[1-9]\d*$/.test(n) && Number(n) <= available.length), 'Select 1–32 different numbers from the list.')
  const accounts = []
  print('Use short labels only. Return keeps the displayed value; a single dash clears it.')
  for (const n of indexes) {
    const [id, name] = available[Number(n) - 1]
    const existing = before.accounts.find(row => row.id === id)
    const account = { id }
    print(`${n}. ${safeText(name)}`)
    for (const [key, prompt] of [['owner', 'Owner'], ['source', 'Source'], ['through', 'Verified through (YYYY-MM-DD)']]) {
      const before = existing?.[key] ?? ''
      const answer = (await ask(`${prompt} [${safeText(before)}]: `)).trim() || before
      if (!answer || answer === '-') continue
      ensure(key === 'through' ? validDay(answer) && answer <= new Date().toLocaleDateString('sv-SE') :
        answer === safeText(answer) && answer.length <= 64, 'Enter a valid verification date or a label up to 64 characters.')
      account[key] = answer
    }
    accounts.push(account)
  }
  const confirm = async (label, enabled) => {
    const answer = (await ask(`${label} [${enabled ? 'Y/n' : 'y/N'}]: `)).trim().toLowerCase()
    ensure(['', 'y', 'n', 'yes', 'no'].includes(answer), 'Please answer yes or no.')
    return answer ? answer.startsWith('y') : !!enabled
  }
  const netWorthHistory = await confirm('Compare historical net worth?', before.netWorthHistory)
  const upcoming = await confirm('Include recorded entries for the next 30 days?', before.upcoming)
  const audience = previous.managed.access === 'both' ? 'localhost and private HTTPS' : 'localhost'
  print(`Replace the selection with ${indexes.join(', ')} on ${audience}, including remembered browsers.`)
  print('This authorizes a read-only Sure key. Sure gives that key access to the owner’s data; Finance limits the displayed accounts.')
  if ((await ask('Type SELECT to confirm: ')) !== 'SELECT') return null
  return { accounts, upcoming, netWorthHistory }
}

export async function selectInteractively(app) {
  ensure(process.stdin.isTTY && process.stdout.isTTY, 'Choose accounts in a private Terminal on the Mac.')
  const previous = connection(app)
  ensure(previous, 'Connect the dashboard before choosing accounts.')
  const recovered = !previous.accounts.length && privateJSON(app.target.directory, 'previous-selection.json', null, 24_576)
  if (recovered) ensure(validFinanceSettings({ ...recovered, key: '0'.repeat(64) }), 'Check the recovered account list.')
  const prompt = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 })
  try {
    const choices = await choose(app.rails('list'), previous, q => prompt.question(q), console.log, recovered || null)
    if (choices) {
      const expiry = await selectAccounts(app, previous, choices)
      console.log(`Selection verified. Refresh Finance. The read key expires ${expiry.slice(0, 10)} UTC.`)
    } else console.log('Cancelled. No changes made.')
  } finally {
    prompt.close()
  }
}
