// Exercise the actual Home Hub views offline. Generate all readings here;
// never open the owner's database, bindings, house study or a network port.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compareHours } from './airthings.mjs'

const slot = 300_000
function example(scenario) {
  const rows = []
  for (let i = -287; i <= 0; i++) {
    if (scenario === 'previous' && i > -4) continue
    if (scenario === 'gaps' && [-16, -15, -6].includes(i)) continue
    const phase = Math.sin(i / 29)
    const co2 = i < -24 ? 620 + Math.round(105 * phase) : (i < -12 ? 555 : 639) + (i % 12) * 4
    rows.push({
      time: i * slot, co2, humidity: i < -12 ? 42 : 41.5,
      temperature: 21 + Math.sin(i / 20), pressure: 1014 + Math.round(phase * 2),
      voc: i === -9 ? 364 : 84 + i % 8, radon: 55 + Math.floor(i / 12), radonLong: 46,
    })
  }
  const stale = scenario === 'previous'
  return { rows, stale, comparison: compareHours(rows, 0, stale) }
}

function demo(examples) {
  const byId = id => document.getElementById(id)
  const element = (tag, text = '') => Object.assign(document.createElement(tag), {
    textContent: text.replace(/^HOME\s*\//, 'SIMULATION /'),
  })
  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(svg.namespaceURI, 'use')
    svg.setAttribute('aria-hidden', 'true')
    use.setAttribute('href', '#' + id)
    svg.append(use)
    return svg
  }
  const descriptions = {
    complete: ['Two complete hours', 'Compare the CO₂ medians, then select Total VOCs. One brief peak moves the high while the median stays close to its previous value.'],
    gaps: ['Three missed checks', 'Two adjacent readings are missing. Choose Compare hours to see why the change is withheld. Open Room presence to see one sensor lose its signal.'],
    previous: ['A late reading', 'The monitor last reported 20 minutes ago. Indoor air keeps the earlier values visible and pauses comparisons. The room sensors have their own connections.'],
  }
  // An invented plan and guide use the same normalized projection as the private study.
  const guide = {
    stills: { plan: { origin: [0, 0], x: [.01, 0], z: [0, .01] } },
    rooms: [
      { name: 'Library', center: [26, 38], outline: [[4, 5], [48, 5], [48, 70], [4, 70]] },
      { name: 'Studio', center: [74, 38], outline: [[52, 5], [96, 5], [96, 70], [52, 70]] },
    ],
  }
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 340">
    <rect x="16" y="17" width="368" height="306" fill="#fff3db" stroke="#938775" stroke-width="5"/>
    <path d="M200 17V238 M16 238H72 M121 238H269 M318 238H384" stroke="#746954" stroke-width="8"/>
    <path d="M72 238v-49a49 49 0 0 1 49 49 M318 238v-49a49 49 0 0 0-49 49" fill="none" stroke="#a59473" stroke-width="2"/>
    <g fill="#cfb78b" stroke="#8d7657" stroke-width="2">
      <rect x="30" y="31" width="145" height="24"/><rect x="30" y="62" width="24" height="103"/>
      <rect x="227" y="49" width="57" height="26" rx="6"/><rect x="304" y="49" width="57" height="26" rx="6"/>
      <rect x="240" y="34" width="108" height="22" rx="5"/><circle cx="200" cy="281" r="20"/></g>
    <path d="M104 17h54 M245 17h90 M384 83v83 M90 323h87 M240 323h61" fill="none" stroke="#a8d8e5" stroke-width="9"/>
  </svg>`
  let selected, checked, gatewayChecked
  function request(path, input, signal) {
    if (path === '/indoor-air') {
      const { rows, stale, comparison } = examples[selected]
      return Response.json({ checked, stale, comparison: { ...comparison, end: checked },
        rows: (input.view === 'latest' ? rows.slice(-1) : rows).map(r => ({ ...r, time: checked + r.time })) })
    }
    if (path === '/preview' && input.id === 'guide') return Response.json(guide)
    if (path === '/preview' && input.id === 'plan') return new Response(drawing, { headers: { 'Content-Type': 'image/svg+xml' } })
    if (path !== '/room-presence' || input.action !== 'watch') throw new Error('Unsupported sample')
    const encoder = new TextEncoder()
    let tick = 0
    const stream = new ReadableStream({
      start(controller) {
        const push = () => {
          const rooms = [
            { label: 'Studio', state: 'moving', movement: 34 + Math.round(15 * Math.sin(tick)), direction: 'toward', age: tick % 8 },
            selected === 'gaps' ? { label: 'Library', state: 'unavailable' } :
              { label: 'Library', state: 'clear', movement: 0, age: (tick + 2) % 8 },
          ]
          controller.enqueue(encoder.encode(JSON.stringify({ checked: Date.now(), rooms }) + '\n'))
          tick++
        }
        push()
        const timer = setInterval(push, 1000)
        signal.addEventListener('abort', () => { clearInterval(timer); controller.close() }, { once: true })
      },
    })
    return new Response(stream, { headers: { Date: new Date().toUTCString() } })
  }
  const tools = { element, icon, request, signal: new AbortController().signal }
  const air = bindIndoorAir(tools)
  const presence = bindRoomPresence({ ...tools, model: { guide: { id: 'guide' }, plan: { id: 'plan' } } })
  const dashboard = {
    house: () => ({
      gatewayFailed: selected === 'previous', checking: false,
      weather: { station: 'Sample station', checked, observed: { time: checked - 900_000, temperature: 49 } },
      network: { checked: gatewayChecked, devices: Array(12).fill({ status: 'on' }),
        aura: selected === 'gaps' ? { match: 'name', status: 'off' } : { match: 'bound', status: 'on', band: '5 GHz' } },
    }),
    refreshDevices() {
      gatewayChecked = Date.now()
      dashboard.onHouseUpdate()
    },
  }
  const aura = bindAura({ ...tools, dashboard, demo: true })
  const hub = bindHouse({ ...tools, air, presence, aura, dashboard, data: { weather: true, networkDevices: true } })
  const details = byId('about')
  for (const control of document.querySelectorAll('.house-context > *')) {
    control.onclick = event => {
      event.preventDefault()
      const station = control.tagName === 'BUTTON'
      byId('about-title').textContent = station ? 'Regional temperature' : 'Gateway inventory'
      byId('about-text').textContent = station
        ? 'The sample station reported 49°F fifteen minutes before the check. The temperature difference appears only with a fresh indoor reading within 30 minutes of the observation.'
        : 'The sample gateway lists 12 devices online. This count says nothing about the number of people in a house. Traffic measurements require a separate request.'
      details.showModal()
    }
  }
  byId('dismiss').onclick = () => details.close()
  function show(scenario) {
    hub.select('cabin')
    selected = scenario
    gatewayChecked = checked = Math.floor(Date.now() / 300_000) * 300_000
    for (const btn of document.querySelectorAll('[data-example]')) btn.setAttribute('aria-pressed', String(btn.dataset.example === scenario))
    const [title, description] = descriptions[scenario]
    byId('scenario').textContent = title
    byId('explanation').textContent = description
    hub.select('house')
  }
  for (const btn of document.querySelectorAll('[data-example]')) btn.onclick = () => show(btn.dataset.example)
  show('complete')
}

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding)
const moduleBody = name => read(`public/${name}.js`).replace(/^import .*$/gm, '').replace(/^export /gm, '')
const symbols = read('public/index.html').match(/<symbol id="(?:right|radar|close|photos|reload)" .*?<\/symbol>/g)
const font = name => `node_modules/@fontsource-variable/${name}`
const type = read('public/app.css').split('/* The entry */')[0]
  .replace('/serif.woff2', `data:font/woff2;base64,${read(font('newsreader') + '/files/newsreader-latin-standard-normal.woff2', 'base64')}`)
  .replace('/sans.woff2', `data:font/woff2;base64,${read(font('dm-sans') + '/files/dm-sans-latin-wght-normal.woff2', 'base64')}`)
const examples = Object.fromEntries(['complete', 'gaps', 'previous'].map(scenario => [scenario, example(scenario)]))
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; img-src blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Home Hub · Offline example</title>
<style>
${type}
${read('public/house.css')}
${read('public/airthings.css')}
body { min-height: 100svh; background: radial-gradient(ellipse at 40% 12%, #e9f0e5, transparent 65%) }
#workspace { max-width: 72rem; margin: auto; padding: clamp(1rem, 5vw, 4rem) }
#collection { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); gap: clamp(1.4rem, 5vw, 4.5rem); align-items: center }
#daybook { min-width: 0 }
#hub { display: block; padding: clamp(1rem, 3vw, 2rem); background: linear-gradient(135deg, #29535b, #132a37); color: #fffdf2; border-radius: 1.35rem; box-shadow: 0 1rem 3rem #193d3224 }
#hub h2 { font-size: 2.3rem; margin-block: .2rem .65rem }
.kicker { display: block; font-size: .76rem; font-weight: 700; color: var(--brass); letter-spacing: .13em }
#hub .kicker { color: #c1d6d4 }
h1 { font-size: clamp(2.6rem, 5vw, 4.5rem); margin: 1rem 0; text-wrap: balance }
.scenarios { display: flex; flex-wrap: wrap; gap: .5rem; margin: 1.3rem 0; font-size: .88rem }
.scenarios button, #dismiss { padding: .55rem .9rem; border: 1px solid #66817a; border-radius: 2rem; min-height: 2.75rem }
.scenarios button[aria-pressed=true], #dismiss { background: var(--ink); color: white }
#scenario { font: 500 1.75rem/1.15 var(--serif); margin-block: 1.5rem .45rem }
#explanation { color: #435d54; max-width: 43ch }
dialog { background: var(--paper); color: var(--ink); border: 1px solid var(--line); border-radius: 1rem; padding: 0; max-height: 90svh }
dialog::backdrop { background: #102d2bb0 }
.dialog-top { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line) }
.dialog-top button { width: 2.75rem; height: 2.75rem; flex: none }
#about { padding: 1.5rem; width: min(94vw, 28rem) }
#about p { margin: 1rem 0 }
footer { margin-top: 2rem; border-top: 1px solid var(--line); padding: 1rem 0; color: var(--muted); font-size: .85rem }
@media(max-width: 850px) {
  #collection { grid-template-columns: minmax(0, 1fr) }
  #workspace { max-width: 40rem }
  #scenario { margin-top: 0 }
  .scenarios { margin-block: .85rem }
  .scenarios button { font-size: .8rem; padding-inline: .7rem }
}
</style>
<body><svg class="symbols" aria-hidden="true">${symbols.join('')}</svg>
<main id="workspace">
  <div id="collection">
    <section>
      <span class="kicker">HOME HUB / OFFLINE EXAMPLE</span>
      <h1>What changed at home?</h1>
      <div class="scenarios" role="group" aria-label="Choose fictional readings">
        <button data-example="complete">Complete</button><button data-example="gaps">Gaps</button><button data-example="previous">Stale</button>
      </div>
      <div aria-live="polite"><h2 id="scenario"></h2><p id="explanation"></p></div>
    </section>
    <section id="daybook"><div id="hub">
      <span class="kicker">FICTIONAL HOUSE / CENTRAL TIME</span><h2>Willow House</h2>
      <button id="expand-place" hidden></button>
    </div></section>
  </div>
  <footer>All readings and rooms are fictional. Select a measurement for its history, open Room presence for the floor plan or check Aura Ink’s Wi-Fi. This example works offline.</footer>
  <button id="house-air" hidden></button>
  <dialog id="place"><div class="place-detail"></div></dialog>
  <dialog id="about" aria-labelledby="about-title"><h2 id="about-title"></h2><p id="about-text"></p><button id="dismiss">Close</button></dialog>
</main>
<script>
'use strict'
const { bindIndoorAir, airChange, airValue } = (() => { ${moduleBody('airthings')}
  return { bindIndoorAir, airChange, airValue } })()
const bindRoomPresence = (() => { ${moduleBody('room-presence')}
  return bindRoomPresence })()
const bindAura = (() => { ${moduleBody('aura')}
  return bindAura })()
const bindHouse = (() => { ${moduleBody('house')}
  return bindHouse })()
;(${demo})(${JSON.stringify(examples)})
</script>
<!-- ${read(font('dm-sans') + '/LICENSE')}\n${read(font('newsreader') + '/LICENSE')} -->
</body></html>`
const file = join(mkdtempSync(join(tmpdir(), 'home-hub-')), 'house.html')
writeFileSync(file, html, { mode: 0o600, flag: 'wx' })
console.log(file)
