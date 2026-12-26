// A self-contained, network-disabled copy of the dashboard component.
// Read only named application assets and installed dependency notices.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding)
const asset = file => read(`public/${file}`)
const fonts = 'node_modules/@fontsource-variable'
const css = ['app', 'home', 'knowledge'].map(name => asset(`${name}.css`)).join('\n')
  .replace('/sans.woff2', 'data:font/woff2;base64,' + read(`${fonts}/dm-sans/files/dm-sans-latin-wght-normal.woff2`, 'base64'))
  .replace('/serif.woff2', 'data:font/woff2;base64,' + read(`${fonts}/newsreader/files/newsreader-latin-standard-normal.woff2`, 'base64'))
const page = asset('index.html')
const symbols = page.match(/<svg class="symbols"[\s\S]*?<\/svg>/)[0]
const panel = page.match(/<section id="knowledge"[\s\S]*?<\/section>/)[0]
const lake = page.match(/<div class="lake"[\s\S]*?<\/div>/)[0].replace('<canvas></canvas>', '')
const orb = page.match(/<img src="\/sanctum.webp" alt="" width="1120" height="1120">\s*<img class="wake".*?>/)[0]
const art = html => html.replace(/\/(boreal(?:-small)?|waterline|sanctum)\.webp/g, (_, name) =>
  `data:image/webp;base64,${read(`public/${name}.webp`, 'base64')}`)
const packages = JSON.parse(read('package-lock.json')).packages
const names = new Set(['3d-force-graph', '@fontsource-variable/dm-sans', '@fontsource-variable/newsreader'])
for (const name of names) {
  for (const dep of Object.keys(packages[`node_modules/${name}`].dependencies ?? {})) names.add(dep)
}
const notices = [...names].map(name => `${name}\n${read(`node_modules/${name}/LICENSE${name === 'polished' ? '.md' : ''}`)}`)
  .join('\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const vendor = read('node_modules/3d-force-graph/dist/3d-force-graph.min.js')
const helpers = asset('app.js').match(/function element\(tag[\s\S]*?(?=function openLibrary\(data\))/)[0]
const components = ['knowledge-example', 'knowledge-scene', 'knowledge'].map(name =>
  asset(`${name}.js`).replace(/^import .*$/gm, '')).join('\n')
const script = `${helpers}\n${components}
const lifetime = new AbortController()
const saved = document.getElementById('saved-graph')
const graph = bindKnowledge({ element, icon, signal: lifetime.signal, offlineGraph: saved && JSON.parse(saved.textContent) })
document.getElementById('reset').onclick = () => { graph.show(false); graph.show(true) }
window.addEventListener('pagehide', () => lifetime.abort())
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
graph.show(true)
`
const hash = text => `'sha256-${createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('base64')}'`
export function knowledgePage(data) {
  // JSON is inert, outside executable script. Escape raw-text end tags even
  // when an imported title contains markup.
  const saved = data ? `<script type="application/json" id="saved-graph">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>` : ''
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src ${hash(vendor)} ${hash(script)}">
<title>Knowledge graph · Inner Sanctum</title>
<link rel="icon" href="data:image/x-icon;base64,${read('public/favicon.ico', 'base64')}">
<style>${css}
#workspace header { grid-template-rows: auto }
#workspace :is(.brand,.session-actions) { grid-row: 1; align-self: center; margin: 0 }
#workspace .emblem { grid-row: 1; cursor: default }
#reset { border: 1px solid #ffe3a975; border-radius: 2rem; padding: .6rem .9rem; min-height: 2.75rem }
footer pre { white-space: pre-wrap }
@media (max-width: 425px) { #reset { font-size: .8rem; padding-inline: .55rem } }
</style></head><body>${symbols}
<div id="workspace">
<header>${art(lake)}
<div class="brand"><span id="today">${data ? 'Private offline copy' : 'Offline preview'}</span><span id="go-home">Inner Sanctum</span></div>
<div class="emblem" id="palantir">${art(orb)}</div>
<div class="session-actions"><button id="reset">Reset view</button></div></header>
<main>${panel}</main>
<footer><details><summary>Credits and licenses</summary><pre>${notices}</pre></details>
<span>${data ? 'Private snapshot' : 'Fictional survey'} · No network access</span></footer></div>
${saved}<script>${vendor}</script><script type="module">${script}</script></body></html>`
}
