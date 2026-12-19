import { isValidHandle } from '@atproto/syntax'

const el = id => document.getElementById(id)
const dialog = el('identity')
const form = el('auth')
const field = el('identifier')
const status = el('auth-status')
const returning = 'subkey-restore'
let creating = false
let loading, session, pending

function mode(create) {
  creating = create
  el('identity-title').textContent = create ? 'Create an account' : 'Log in to Subkey'
  el('bluesky').textContent = create ? 'Sign up with Bluesky' : 'Log in with Bluesky'
  el('change-mode').textContent = create ? 'Back to log in' : 'Create an Atmosphere account'
  field.labels[0].textContent = create ? 'Or enter your provider’s domain' : 'Or use any Atmosphere handle'
  field.placeholder = create ? 'pds.example.com' : 'you.example.com'
  field.autocomplete = create ? 'off' : 'username'
  field.value = status.textContent = ''
}

function busy(message = '') {
  status.textContent = message
  for (const control of form.elements) control.disabled = !!message
}

function signedOut() {
  session = undefined
  form.hidden = false
  el('account').hidden = true
  el('account-name').textContent = el('account-did').textContent = ''
  el('login-label').textContent = 'Log in'
  mode(false)
  localStorage.removeItem(returning)
}

// Browser-only, identity-only. The SDK verifies the issuing provider against
// the DID document. This session grants no membership or room access.
async function initialize() {
  const { BrowserOAuthClient } = await import('@atproto/oauth-client-browser')
  const options = {
    handleResolver: 'https://public.api.bsky.app',
    responseMode: 'fragment',
    onSessionDeleted: sub => { if (sub === session?.did) signedOut() },
  }
  const client = location.protocol === 'http:' ? new BrowserOAuthClient(options) :
    await BrowserOAuthClient.load({ ...options, clientId: `${location.origin}/client-metadata.json` })
  const result = await client.init()
  if (result) {
    session = result.session
    localStorage.setItem(returning, '1')
    // The submitted handle is just a login hint. Show the verified account.
    const profile = await client.identityResolver.resolve(session.did).catch(() => null)
    if (session) {
      el('login-label').textContent = 'Account'
      el('identity-title').textContent = 'Logged in'
      el('account-name').textContent = profile && profile.handle !== 'handle.invalid' ? `@${profile.handle}` : ''
      el('account-did').textContent = session.did
      el('account').hidden = false
      form.hidden = true
      for (const era of document.querySelectorAll('[data-track]')) {
        if (era.dataset.track === result.state) era.click()
      }
    }
  } else localStorage.removeItem(returning)
  return client
}

function clientReady() {
  return loading ??= initialize().catch(error => {
    loading = undefined
    throw error
  })
}

async function start(input) {
  const controller = pending = new AbortController()
  const { signal } = controller
  busy('Finding your provider…')
  let message = ''
  try {
    const client = await clientReady()
    if (session || signal.aborted) return
    if (creating) {
      const { metadata } = await client.oauthResolver.resolve(input, { signal })
      if (!metadata.prompt_values_supported?.includes('create')) {
        message = 'This provider doesn’t offer sign-up here. Create an account with them first, then log in.'
        return
      }
    }
    const url = await client.authorize(input, {
      scope: 'atproto', signal, state: document.documentElement.dataset.era,
      prompt: creating ? 'create' : undefined,
    })
    if (signal.aborted || !dialog.open) return
    if (url.protocol !== 'https:') throw new Error()
    location.assign(url.href)
  } catch {
    message = 'Couldn’t start login. Check the details, allow site storage and try again.'
  } finally {
    if (pending === controller) {
      pending = undefined
      busy()
      if (!signal.aborted) status.textContent = message
    }
  }
}

el('login').onclick = () => {
  if (!session) mode(false)
  dialog.showModal()
}
el('bluesky').onclick = () => start('https://bsky.social')
el('change-mode').onclick = () => mode(!creating)
form.onsubmit = event => {
  event.preventDefault()
  const name = field.value.trim().toLowerCase().replace(creating ? /^https:\/\/|\/$/g : /^@/, '')
  if (!isValidHandle(name)) {
    status.textContent = creating ? 'Enter a provider domain, like bsky.social.' : 'Enter a full handle, like you.bsky.social.'
    return
  }
  void start(creating ? `https://${name}` : name)
}
dialog.onclose = () => {
  pending?.abort()
  pending = undefined
  busy()
}
el('guide').onclick = () => { dialog.close(); el('door').showModal() }
el('logout').onclick = async () => {
  el('logout').disabled = true
  try {
    await session.signOut()
    signedOut()
    dialog.close()
  } catch {
    status.textContent = 'Couldn’t finish logging out. Check site storage and try again.'
  } finally { el('logout').disabled = false }
}

// Keep the OAuth SDK off the first page load for visitors. The hint alone
// never identifies a user; only an SDK callback or restore can do that.
const params = new URLSearchParams(location.hash.slice(1))
const callback = params.has('state') && (params.has('code') || params.has('error'))
async function restore() {
  el('login').disabled = true
  try {
    await clientReady()
    if (callback && session) dialog.showModal()
  } catch {
    if (callback) {
      history.replaceState(null, '', location.pathname)
      status.textContent = params.has('error') ? 'Login canceled.' : 'Login expired or could not be verified. Please try again.'
      dialog.showModal()
    }
  } finally { el('login').disabled = false }
}
try {
  if (callback || localStorage.getItem(returning)) void restore()
} catch { /* The landing page can still work with site storage disabled. */ }
