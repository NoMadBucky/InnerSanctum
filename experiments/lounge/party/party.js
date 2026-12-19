import { phone } from '../src/phone'
import './radar.js'

const el = id => document.getElementById(id)
// The production site and the connected local preview use server sessions.
const connected = document.documentElement.hasAttribute('data-connected') || location.pathname.startsWith('/party/')
if (connected) {
  void import('./mix.js')
} else {
  void import('./login.js')
}

// Only the first visible page load is a visit. Refreshing the display
// doesn't extend the visit, and a network failure never invents a count.
let visited = false
let pending = false
async function refreshCounts() {
  if (document.hidden || pending) return
  pending = true
  try {
    const response = await fetch('/counts', {
      method: visited ? 'GET' : 'POST', cache: 'no-store',
      headers: { 'X-Subkey': 'counter' }, signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error()
    const { members, visitors } = await response.json()
    if (![members, visitors].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error()
    visited = true
    el('members').textContent = members.toLocaleString()
    el('member-label').textContent = members === 1 ? 'member' : 'members'
    el('visitors').textContent = visitors.toLocaleString()
    el('visitor-label').textContent = visitors === 1 ? 'visitor' : 'visitors'
    document.querySelector('.totals').hidden = false
  } catch {
    document.querySelector('.totals').hidden = true
  } finally { pending = false }
}
void refreshCounts()
document.addEventListener('visibilitychange', refreshCounts)
const stations = {
  disco: ['24-7 Disco', '24-7-disco--2816ef39-ba7d-42fc-9f81-443c386ac3dc'],
  synth: ['Nightride FM', 'nightride-fm--e50b0b40-c0a2-4953-bf77-689890f60ce1'],
  house: ['Sunshine Live · Classic & Vocal House', 'sunshine-live-classic-and-vocal-house--57ccc89c-5665-411b-941b-46f41ca2bb93'],
  y2k: ['Cool FM Dance 2000’s', 'cool-fm-dance-2000-s--22e1d7ff-7815-4d91-ae4f-94efeac95135'],
  today: ['Capital · Today’s pop hits', 'capital-the-uk-s-no-1-hit-music-station--4ad5bdc7-01e5-47c9-a1f9-751671b4707e'],
}

// The station's player owns playback. Never fetch a widget before opt-in.
function tune() {
  const [name, slug] = stations[document.documentElement.dataset.era]
  const origin = 'https://www.streamworldradio.com'
  el('radio').title = `Radio · ${name} via Stream World Radio`
  el('radio').ariaExpanded = String(!el('deck').hidden)
  el('player').replaceChildren()
  if (el('deck').hidden) return
  el('station').textContent = name
  el('station').href = `${origin}/station/${slug}`
  const frame = document.createElement('iframe')
  frame.title = name + ' live radio'
  frame.referrerPolicy = 'no-referrer'
  frame.allow = 'encrypted-media'
  frame.src = `${origin}/embed/${slug}`
  el('player').append(frame)
}

const choices = [...document.querySelectorAll('[data-track]')]
const dial = el('dial')
const root = document.documentElement
const stage = document.querySelector('.stage')
const motion = stage.querySelector('.motion')
const instrument = el('instrument')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const instruments = { disco: 'mirrorball', synth: 'sunset', house: 'record', y2k: 'CD', today: 'sound wave' }
let timer
reduced.addEventListener('change', () => {
  if (!reduced.matches) return
  clearTimeout(timer)
  stage.classList.remove('playing')
  for (const copy of stage.querySelectorAll('.print + .print')) copy.remove()
})
function answer() {
  if (reduced.matches) return
  clearTimeout(timer)
  stage.classList.remove('playing')
  void motion.offsetWidth
  stage.classList.add('playing')
  timer = setTimeout(() => stage.classList.remove('playing'), 1800)
}
function era(name) {
  root.dataset.era = name
  for (const button of choices) button.ariaPressed = String(button.dataset.track === name)
  const index = choices.findIndex(button => button.dataset.track === name)
  dial.value = String(index)
  dial.setAttribute('aria-valuetext', [...choices[index].childNodes].map(n => n.textContent).join(' '))
  labelArt()
  tune()
}
try {
  const saved = sessionStorage.getItem('subkey-era')
  if (Object.hasOwn(instruments, saved)) era(saved)
} catch { /* Storage is optional. */ }
dial.oninput = () => choices[dial.valueAsNumber].click()
for (const choice of choices) {
  choice.onclick = () => {
    if (choice.ariaPressed === 'true') return
    const name = choice.dataset.track
    const previous = stage.querySelector('.print')
    const old = getComputedStyle(previous).backgroundImage
    era(name)
    try { sessionStorage.setItem('subkey-era', name) } catch { /* Private browsing */ }
    if (!reduced.matches) {
      const copy = previous.cloneNode()
      copy.style.backgroundImage = old
      previous.after(copy)
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, easing: 'ease-out' }).onfinish = () => copy.remove()
      answer()
    }
  }
}
function toggleRadio() {
  el('deck').hidden = !el('deck').hidden
  tune()
}
el('radio').onclick = toggleRadio
for (const button of document.querySelectorAll('[data-song]')) {
  button.onclick = () => {
    if (!el('deck').hidden) toggleRadio()
    el('song').showModal()
  }
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !el('deck').hidden) {
    toggleRadio()
    el('radio').focus()
  }
})
tune()

el('join').onclick = () => el('door').showModal()
const scanner = el('scanner')
const controls = el('scan-controls')
let unmount, version = 0
function labelArt() {
  const action = phone.matches ? 'Open Signal & listen' : 'Toggle Radio'
  instrument.title = action
  instrument.ariaLabel = `${action} · ${instruments[root.dataset.era]}`
}
function layout() {
  labelArt()
  for (const button of document.querySelectorAll('[data-scan], [data-phone]')) button.hidden = !phone.matches
  el('phone-note').hidden = phone.matches
  el('accept-knock').hidden = !connected || !phone.matches
  if (!phone.matches) scanner.close()
}
function release() {
  ++version
  unmount?.()
  unmount = undefined
}
async function discover() {
  if (!phone.matches) return
  el('door').close()
  if (!el('deck').hidden) toggleRadio()
  const current = ++version
  scanner.showModal()
  controls.textContent = 'Opening…'
  try {
    const { scan } = await import('./scan.tsx')
    if (current !== version || !scanner.open) return
    unmount = scan(controls, !el('mix').hidden, () => {
      scanner.close()
      if (!connected) el('door').showModal()
      else location.hash = 'meet'
    })
  } catch {
    controls.textContent = 'Couldn’t open the scanner. Reload to try again.'
  }
}
scanner.onclose = release
for (const button of document.querySelectorAll('[data-scan]')) button.onclick = discover
instrument.onclick = () => {
  answer()
  if (phone.matches) void discover()
  else toggleRadio()
}
phone.addEventListener('change', layout)
layout()
if (location.hash === '#join') {
  history.replaceState(null, '', location.pathname)
  el('door').showModal()
} else if (location.hash === '#scan') {
  history.replaceState(null, '', location.pathname)
  if (phone.matches) void discover()
  else el('door').showModal()
}
