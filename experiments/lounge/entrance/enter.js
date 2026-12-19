import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { phone } from '../src/phone'

const el = id => document.getElementById(id)
const params = new URLSearchParams(location.search)
const party = !params.has('den')
const meet = params.has('meet')
const card = party && !meet && params.has('card')
const destination = card ? '/party/#barry-card' : meet ? '/party/#meet' : party ? '/party/' : '/'
if (params.has('den')) document.title = document.querySelector('h1').textContent = 'Barry’s Lounge'
else {
  if (card) el('choices').querySelector('p').textContent =
    'Sign in to see a member’s Subkey card. You’ll need a confirmed invitation to view it.'
  el('discover').hidden = !phone.matches
  phone.addEventListener('change', () => { el('discover').hidden = !phone.matches })
}
if (location.hash === '#sign-in-failed') {
  el('status').textContent = 'Sign-in was cancelled or expired. Try again.'
  history.replaceState(null, '', location.pathname + location.search)
}

function show(id) {
  for (const section of ['choices', 'first', 'auth', 'enroll']) el(section).hidden = id !== section
  el('back').hidden = id === 'choices'
  el('status').textContent = ''
  el(id).querySelector('input,button').focus()
}
let create = false
function provider(signup) {
  create = signup
  el('handle').labels[0].textContent = create ? 'Provider domain' : 'Atmosphere handle'
  el('handle').value = ''
  el('handle').placeholder = create ? 'pds.example.com' : 'you.bsky.social'
  el('bluesky').textContent = create ? 'Sign up with Bluesky' : 'Continue with Bluesky'
  show('auth')
}
async function post(endpoint, data = {}) {
  const res = await fetch('/api/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const result = await res.json()
  if (!res.ok) throw new Error(result.error)
  return result
}
async function signIn(action) {
  const controls = document.querySelectorAll('button,input')
  controls.forEach(c => { c.disabled = true })
  el('status').textContent = 'Opening sign-in…'
  try {
    const home = await post(party ? 'start?party=1' : 'start')
    if (home.me.did || home.me.username) return location.replace(destination)
    await action()
  } catch (error) {
    el('status').textContent = error.name === 'NotAllowedError' ? 'Passkey sign-in cancelled.' : error.message
    controls.forEach(c => { c.disabled = false })
  }
}
function oauth(handle, provider = false) {
  void signIn(async () => {
    const { url } = await post('oauth', { mode: 'signin', handle, provider, create, party, meet, card })
    location.assign(url)
  })
}
function passkey(enroll) {
  void signIn(async () => {
    const path = `passkeys/${enroll ? 'enroll' : 'signin'}`
    const optionsJSON = await post(path + '/options', { username: el('username').value })
    const credential = await (enroll ? startRegistration : startAuthentication)({ optionsJSON })
    await post(path + '/verify', { credential })
    location.replace(enroll ? '/party/#meet' : destination)
  })
}
el('atmosphere').onclick = el('existing').onclick = () => provider(false)
el('create').onclick = () => provider(true)
el('new').onclick = () => show('first')
el('back').onclick = () => show('choices')
el('skip').onclick = () => show('enroll')
el('passkey').onclick = () => passkey(false)
el('enroll').onsubmit = e => { e.preventDefault(); passkey(true) }
el('bluesky').onclick = () => oauth('bsky.social', true)
el('auth').onsubmit = e => {
  e.preventDefault()
  oauth(el('handle').value.trim().toLowerCase().replace(/^@/, ''))
}
