import { subscribe } from '../src/updates'
import { phone } from '../src/phone'
import { signOut } from '../src/signOut'

// A browser OAuth result or display name is never evidence of lounge access.
// Render only the current server session's own room and live direct grants.
const el = id => document.getElementById(id)
const login = el('login')
const dialog = el('member')
const list = el('friends')
login.setAttribute('aria-controls', dialog.id)
el('preview-note').hidden = true
const originalJoin = [...el('join').childNodes]
const views = ['meet', 'profile', 'echoes', 'sound', 'polo', 'devices', 'barry-card']
let signedIn = false
let active = '', dispose

function closeTool() {
  if (views.includes(location.hash.slice(1))) history.replaceState(null, '', location.pathname)
  active = ''
  dispose?.()
  dispose = undefined
}

async function openTool() {
  if (!previous) return
  const view = location.hash.slice(1)
  if (active === view) return
  dispose?.()
  dispose = undefined
  active = view
  if (!views.includes(view)) return
  dialog.close()
  el('door').close()
  if (!signedIn) {
    if (el('login-label').textContent === 'Preview') return dialog.showModal()
    if (view === 'barry-card') return location.replace('/enter/?card')
    return location.assign(view === 'meet' ? '/enter/?meet' : '/enter/')
  }
  if (!el('deck').hidden) el('radio').click()
  try {
    const { tools } = await import('./tools.tsx')
    if (active === view && signedIn) dispose = tools(el('tools'), view, closeTool)
  } catch {
    closeTool()
    el('notice').textContent = 'Couldn’t open this activity. Reload to try again.'
  }
}
window.addEventListener('hashchange', openTool)

async function call(path, data) {
  const res = await fetch('/api/' + path, {
    cache: 'no-store', signal: AbortSignal.timeout(7000),
    ...data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) },
  })
  if (!res.ok) throw new Error('Session unavailable')
  return res.json()
}

function accountAction(button, target) {
  button.onclick = async () => {
    button.disabled = true
    try {
      await target()
    } catch {
      button.disabled = false
      dialog.close()
      el('notice').textContent = 'Couldn’t update your session. Reload to try again.'
    }
  }
}
accountAction(el('sign-out'), signOut)

function action(text, target) {
  const button = document.createElement(typeof target === 'string' ? 'a' : 'button')
  button.textContent = text
  if (typeof target === 'string') button.href = target
  else accountAction(button, target)
  el('member-actions').append(button)
}

function roomLink(room) {
  return '/lounge#room=' + encodeURIComponent(room.id)
}

function draw({ username, rooms, seats, pending, sonic }) {
  el('sonic-mail').textContent = sonic ? `Sonic mail · ${sonic} waiting` : 'Sonic mail'
  signedIn = !!(rooms || pending)
  el('welcome').hidden = !!rooms
  el('mix').hidden = !rooms
  el('login-label').textContent = seats ? 'Preview' : signedIn ? 'Account' : 'Log in'
  el('member-title').textContent = seats ? 'Fictional preview' : username ? `@${username}` : 'Your account'
  el('member-actions').replaceChildren()
  login.onclick = () => {
    if (seats || signedIn) dialog.showModal()
    else location.assign('/enter/')
  }
  if (signedIn) {
    action('Your profile', '#profile')
    action('Lounge Crew & Earshots', '#meet')
    if (phone.matches) action('Device check', '#devices')
    action('Sign out', signOut)
  }
  if (seats) for (const seat of seats) {
    action(seat, async () => {
      await call('start', {})
      await call('seat', { seat })
      sessionStorage.removeItem('den')
      location.reload()
    })
  }
  if (pending) {
    el('join').textContent = username ? 'Your invitation' : 'Choose username'
    el('join').onclick = () => { location.hash = 'meet' }
  } else {
    el('join').replaceChildren(...originalJoin)
    el('join').onclick = () => el('door').showModal()
  }
  list.replaceChildren()
  el('greeting').textContent = ''
  el('mine').href = '/lounge'
  if (!rooms) return
  el('greeting').textContent = `@${username} · ${seats ? 'Preview' : 'Subkey'}`
  const mine = rooms.find(r => r.mine)
  el('mine').hidden = !mine
  if (mine) el('mine').href = roomLink(mine)
  for (const room of rooms) {
    if (room.mine) continue
    const link = document.createElement('a')
    const label = document.createElement('small')
    link.href = roomLink(room)
    link.classList.toggle('audio', room.audio)
    label.textContent = room.audio ? 'Audio live' : `@${room.username}`
    link.append(room.name, label)
    list.append(link)
  }
  if (!list.childElementCount) list.textContent = 'No lounges to visit yet. Meet a friend to get in tune.'
}

let previous, unsubscribe, version = 0
async function refresh() {
  if (document.hidden) return
  const ticket = ++version
  try {
    const directory = await call('mix')
    const snapshot = JSON.stringify(directory)
    if (ticket !== version) return
    if (!unsubscribe && (directory.pending || directory.rooms)) {
      unsubscribe = subscribe('mix', refresh, clear)
    }
    if (snapshot === previous) return
    if (previous) dialog.close()
    draw(directory)
    previous = snapshot
    el('notice').textContent = ''
    if (!signedIn && active) closeTool()
    if (directory.onboarding && !location.hash) location.hash = 'meet'
    else void openTool()
  } catch {
    if (ticket !== version) return
    clear()
    el('notice').textContent = 'Couldn’t check your lounges. Reconnecting…'
  }
}
function clear() {
  ++version
  previous = undefined
  if (active) closeTool()
  dialog.close()
  draw({})
}
window.addEventListener('pagehide', () => { unsubscribe?.(); unsubscribe = undefined; clear() })
window.addEventListener('pageshow', e => { if (e.persisted) void refresh() })
document.addEventListener('visibilitychange', () => { if (!document.hidden && !unsubscribe) void refresh() })
void refresh()
