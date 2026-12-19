import { drawRadar, palette } from '../src/radar'

const el = id => document.getElementById(id)
const dialog = el('radar')
const pen = dialog.querySelector('canvas').getContext('2d')
const pageSize = palette.length
let rings = []
let first = 1
let selected = 0
let shownDay = ''

const localTime = {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}

function countTime({ day, asOf }) {
  if (!asOf || !Number.isFinite(Date.parse(asOf))) return day ? `· ${day} UTC snapshot` : '· daily snapshot'
  const time = document.createElement('time')
  time.dateTime = asOf
  time.textContent = `as of ${new Date(asOf).toLocaleString(undefined, { ...localTime, year: 'numeric' })}`
  return time
}

export function showMemberTotal(total, snapshot) {
  // A slower /counts request can arrive after radar has crossed midnight UTC.
  const day = snapshot.day ?? ''
  if (day < shownDay) return
  shownDay = day
  el('members').textContent = total.toLocaleString()
  el('member-label').textContent = total === 1 ? 'member' : 'members'
  el('member-as-of').replaceChildren(countTime(snapshot))
}

function draw() {
  drawRadar(pen, rings, first, selected ? depth => depth === selected : undefined)
}

function page(start) {
  first = start
  selected = 0
  el('rings').replaceChildren()
  const visible = rings.slice(first, first + pageSize)
  for (const [i, count] of visible.entries()) {
    const depth = first + i
    const ring = document.createElement('button')
    const value = document.createElement('strong')
    ring.style.setProperty('--ring', palette[i])
    ring.ariaPressed = 'false'
    value.textContent = count.toLocaleString()
    ring.append(`${depth} ${depth === 1 ? 'invitation' : 'invitations'} away`, value)
    ring.onclick = () => {
      selected = selected === depth ? 0 : depth
      for (const row of el('rings').children) row.ariaPressed = String(!!selected && row === ring)
      draw()
    }
    el('rings').append(ring)
  }
  el('pages').hidden = rings.length <= pageSize + 1
  el('page-label').textContent = `Rings ${first}–${first + visible.length - 1}`
  el('inward').disabled = first === 1
  el('outward').disabled = first + pageSize >= rings.length
  draw()
}

el('inward').onclick = () => page(first - pageSize)
el('outward').onclick = () => page(first + pageSize)
let current
dialog.onclose = () => current?.abort()
async function open() {
  dialog.showModal()
  rings = []
  page(1)
  el('radar-total').textContent = 'Checking the rings…'
  el('radar-date').textContent = ''
  const request = current = new AbortController()
  const timeout = setTimeout(() => request.abort(), 8000)
  try {
    const response = await fetch('/radar', { signal: request.signal, credentials: 'omit', cache: 'no-store' })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (current !== request || !dialog.open) return
    if (!data.rings.length) {
      el('radar-total').textContent = 'No invitation counts published yet.'
      return
    }
    rings = data.rings
    const total = rings.reduce((sum, count) => sum + count, 0)
    // The home page may have stayed open across the day boundary.
    showMemberTotal(total, data)
    const label = `${total.toLocaleString()} ${total === 1 ? 'member' : 'members'} · 1 at center`
    el('radar-total').replaceChildren(`${label} `, countTime(data))
    // The server freezes the first count each UTC day. Show the next
    // boundary in the viewer's time zone, even across daylight saving.
    const next = new Date(`${data.day}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    const when = next.toLocaleString(undefined, localTime)
    el('radar-date').textContent = (data.preview ? 'Fictional preview · ' : '') +
      `For privacy, radar and the member total update once a day. Reopen after ${when} for the next count.` +
      (rings.some(n => n > 100) ? ' Up to 100 blips per ring.' : '')
    page(1)
  } catch {
    if (current === request) el('radar-total').textContent = 'Radar unavailable. Try again later.'
  } finally { clearTimeout(timeout) }
}
for (const button of document.querySelectorAll('[data-radar]')) button.onclick = open
