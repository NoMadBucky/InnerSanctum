// Reuse the browser's Locations view with a closed set of fictional records.
// No catalog, authentication, picker, real reader, server or filesystem walk.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding)
const asset = file => read(`public/${file}`)
const fonts = 'node_modules/@fontsource-variable'
const sha = (data, encoding = 'hex') => createHash('sha256').update(data).digest(encoding)
const projectNames = { cove: 'Blonien Cove 2027', trip: 'Kauaʻi 2027', shore: 'Shore studies' }
const both = ['cove', 'trip']
let id = 0
function source(key, label, date, list, offline = false) {
  const items = list.map(([path, projects, content, note]) => ({
    id: String(++id), source: key, name: path.split('/').at(-1), path, projects, note,
    attached: !offline, checkedAt: offline || !content ? null : date,
    sha256: content ? sha(`Sample ${content}`) : null, size: content === 'draft' ? 792036 : 865085,
  }))
  return { key, label, offline, observedAt: offline ? date : null, added: date, items }
}
const sources = [
  source('studio', 'Mac Studio', '2026-12-23T18:05:00Z', [
    ['Shirts/Front prints/Eagle flight 001.png', both, 'proof', 'Proof 2 · Front print for the 2027 family shirts'],
    ['Kauaʻi/Album/First light 001.pdf', ['trip'], 'album', 'Album proof · Derived from the shirt artwork'],
    ['Downloads/Untitled.png', [], null],
    ...Array.from({ length: 12 }, (_, i) => [`Shore/Frame ${String(i + 1).padStart(2, '0')}.jpg`, ['shore'], `frame${i}`]),
  ]),
  source('nas', 'Synology', '2026-12-23T18:09:00Z', [
    ['Prints/2027/Eagle for printer.png', both, 'proof', 'Print delivery · Renamed copy'],
    ['Studies/Birds/Eagle flight 001.png', ['shore'], 'other', 'A separate illustration with the same name and size'],
    ['Proofs/Album/First light 001.pdf', ['trip'], null],
  ]),
  source('usb', 'Cove USB', '2026-11-09T15:05:00Z', [
    ['Prints/Proof 2/Eagle flight 001.png', both, 'proof', 'Last recorded in the print folder'],
    ['Prints/Proof 1/Eagle flight 001.png', ['cove'], 'draft', 'Proof 1 · Earlier revision on the unplugged drive'],
    ['Travel/Album/First light 001.pdf', ['trip'], 'album'],
    ['Unsorted/Shoreline.dng', [], null],
  ], true),
]

function run(names, examples) {
  const signal = new AbortController()
  const projects = new Map(Object.entries(names).map(([alias, name]) => [alias, { alias, name }]))
  const view = bindLocations({
    panel: document.getElementById('explore-alternative'), element, icon, examples, projects, signal: signal.signal,
    navigate(key) { location.hash = key || 'all' },
  })
  function open() {
    const key = location.hash.slice(1)
    view.leave()
    view.open(projects.has(key) ? key : '')
    window.scrollTo(0, 0)
  }
  document.getElementById('reset').onclick = () => { history.replaceState(null, '', location.pathname); location.reload() }
  window.addEventListener('hashchange', open)
  window.addEventListener('pagehide', () => signal.abort())
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
  open()
}

const css = ['app', 'home', 'explore', 'locations'].map(name => asset(`${name}.css`)).join('\n')
  .replace('/sans.woff2', 'data:font/woff2;base64,' + read(`${fonts}/dm-sans/files/dm-sans-latin-wght-normal.woff2`, 'base64'))
  .replace('/serif.woff2', 'data:font/woff2;base64,' + read(`${fonts}/newsreader/files/newsreader-latin-standard-normal.woff2`, 'base64'))
const page = asset('index.html')
const symbols = page.match(/<svg class="symbols"[\s\S]*?<\/svg>/)[0]
const lake = page.match(/<div class="lake"[\s\S]*?<\/div>/)[0].replace('<canvas></canvas>', '')
const orb = page.match(/<img src="\/sanctum.webp" alt="" width="1120" height="1120">\s*<img class="wake".*?>/)[0]
const art = html => html.replace(/\/(boreal(?:-small)?|waterline|sanctum)\.webp/g, (_, name) =>
  `data:image/webp;base64,${read(`public/${name}.webp`, 'base64')}`)
const helpers = asset('app.js').match(/function element\(tag[\s\S]*?(?=function openLibrary\(data\))/)[0]
const moduleSource = asset('locations.js').replace(/^import .*$/gm, '')
const script = `${helpers}\n${moduleSource}\n${run}\nrun(${JSON.stringify(projectNames)},${JSON.stringify(sources)})\n`.replaceAll('\r\n', '\n')
const licenses = ['dm-sans', 'newsreader'].map(name => read(`${fonts}/${name}/LICENSE`)).join('\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'sha256-${sha(script, 'base64')}'">
<title>Locations and copies · Inner Sanctum</title>
<link rel="icon" href="data:image/x-icon;base64,${read('public/favicon.ico', 'base64')}">
<style>${css}
#workspace header { grid-template-rows: auto }
#workspace :is(.brand,.session-actions) { grid-row: 1; align-self: center; margin: 0 }
#workspace .emblem { grid-row: 1; cursor: default }
#reset { border: 1px solid #ffe3a975; border-radius: 2rem; padding: .65rem 1rem; min-height: 2.75rem }
.review { color: var(--brass); font-size: .93rem; font-weight: 570 }
footer pre { white-space: pre-wrap }
</style></head><body>${symbols}
<div id="workspace">
<header>${art(lake)}
<div class="brand"><span id="today">Private study</span><span id="go-home">Inner Sanctum</span></div>
<div class="emblem" id="palantir">${art(orb)}</div>
<div class="session-actions"><button id="reset">Reset view</button></div></header>
<main><section id="explorer">
<div class="explore-bar"><h1 id="explore-title">Locations and copies</h1>
<p class="review">Fictional files · Simulated checks · Offline</p></div>
<div id="explore-alternative"></div>
</section></main>
<footer><details><summary>Font licenses</summary><pre>${licenses}</pre></details>
<span>No devices connected · Nothing saved</span></footer></div>
<script type="module">${script}</script></body></html>`
const dir = mkdtempSync(join(tmpdir(), 'inner-sanctum-locations-'))
const file = join(dir, 'Locations.html')
writeFileSync(file, html, { mode: 0o600, flag: 'wx' })
console.log(file)
