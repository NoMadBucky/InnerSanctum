// Render the real dashboard panels with in-memory responses. No listeners,
// saved bindings, accounts or private media are needed to build this example.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { displayCopy, imageURL, mediaURL, stopMovie } from './public/photo-files.js'

const read = (name, encoding = 'utf8') => readFileSync(new URL(name, import.meta.url), encoding)
const js = name => read(`public/${name}.js`).replace(/^import .*$/gm, '').replace(/^export /gm, '')
const face = name => `node_modules/@fontsource-variable/${name}`
const base = read('public/app.css')
const styles = base.split('/* The entry */')[0]
  .replace('/serif.woff2', `data:font/woff2;base64,${read(face('newsreader') + '/files/newsreader-latin-standard-normal.woff2', 'base64')}`)
  .replace('/sans.woff2', `data:font/woff2;base64,${read(face('dm-sans') + '/files/dm-sans-latin-wght-normal.woff2', 'base64')}`)
const symbols = read('public/index.html').match(/<symbol id="(?:right|mac|play|levels|antenna|close|photos|reload|star|list|calendar|out)" .*?<\/symbol>/g)
const sample = read('photo-samples/sunbeams.webp', 'base64')
// Keep the three pattern sets, two initial queue entries and a few effects.
const catalog = JSON.parse(read('oasis/catalog.json'))
catalog.patterns = catalog.patterns.filter(([id]) => [24, 33, 37, 63, 64, 156, 157, 162, 245, 265, 517, 1469, 1695].includes(id))
catalog.effects = catalog.effects.filter(([id]) => [0, 1, 5, 13, 23].includes(id))
catalog.autoplay = [[0, 'Immediately'], [1, 'Off'], [2, '5 minutes'], [3, '10 minutes'], [4, '30 minutes']]
catalog.drawSpeeds = [200, 1000]
catalog.queueLimit = 40

function demo(catalog) {
  const $ = id => document.getElementById(id)
  function element(tag, text = '') {
    // A span cannot follow a link or trigger a download, even if a panel
    // assigns href and calls click() on the element.
    const node = document.createElement(tag === 'a' ? 'span' : tag)
    if (tag === 'a') node.hidden = true
    node.textContent = String(text).replace(/^HOME\s*\//, 'SIMULATION /')
    return node
  }
  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(svg.namespaceURI, 'use')
    svg.setAttribute('aria-hidden', 'true')
    use.setAttribute('href', '#' + id)
    svg.append(use)
    return svg
  }
  // Embedded file viewers can suppress window.confirm(). Use a second
  // native <dialog> here so the example also works in those viewers.
  const prompt = $('sim-confirm')
  $('sim-cancel').onclick = () => prompt.close()
  $('sim-accept').onclick = () => prompt.close('yes')
  function confirmAction(message, signal) {
    if (signal.aborted || document.hidden || prompt.open) return false
    return new Promise(resolve => {
      const cancel = () => prompt.close()
      signal.addEventListener('abort', cancel, { once: true })
      prompt.addEventListener('close', () => {
        signal.removeEventListener('abort', cancel)
        resolve(prompt.returnValue === 'yes' && !signal.aborted)
      }, { once: true })
      $('sim-command').textContent = message
      prompt.returnValue = ''
      prompt.showModal()
    })
  }
  const stations = [
    { number: '5.1', name: 'Station One', favorite: true }, { number: '7', name: 'Public TV' },
    { number: '9.1', name: 'Community', favorite: true }, { number: '10.1', name: 'Nature' },
    { number: '12.3', name: 'Sports Network' }, { number: '14.2', name: 'News' },
  ]
  const state = { speed: 725, queue: [24, 63], version: 1, code: 4, playback: 'Drawing', lines: 6500,
    index: 0, ready: true, autoplay: 1, autoClean: true, repeat: false, maxBrightness: 200,
    lights: [{ effect: 0, brightness: 120, speed: 15, color: '#d6cc81' }, { effect: 1, brightness: 36, speed: 3, color: '#9dccbb' }] }
  const screens = Object.fromEntries(['/projector', '/homatics'].map(path =>
    [path, { power: true, app: 'Home screen', volume: { level: 8, max: 30, muted: false }, features: ['KEY', 'APP_LINK'] }]))
  const busy = $('busy')
  const reply = (data, status = 200) => Response.json({ checked: Date.now(), ...data }, { status })
  function request(path, input, signal) {
    signal.throwIfAborted()
    const { action, value, zone, changes, patterns, index, to } = input
    if (path === '/plex') {
      const next = Math.floor(Date.now() / 3_600_000) + 1
      return reply({ recording: busy.checked ? 2 : 1, upcoming: 6,
        starts: [0, 2, 4, 5, 8].map(i => (next + i) * 3_600_000), issues: 0, uncertain: 0 })
    }
    if (path === '/hdhomerun') return action === 'lineup' ? reply({ channels: stations }) :
      reply({ model: 'FLEX DUO', tuners: [{ state: 'active', quality: 82, strength: 86, symbol: 99 },
        busy.checked ? { state: 'active', quality: 94, strength: 91, symbol: 100 } : { state: 'idle' }] })
    if (Object.hasOwn(screens, path)) {
      const remote = screens[path]
      const label = path === '/projector' ? 'Projector' : 'Homatics'
      let note = keys[action] || ''
      if (action === 'movieNight') { remote.app = tvApps.Plex; remote.power = true; note = 'Plex open' }
      if (action === 'launch') {
        if (!remote.power) return reply({ error: 'unsupported' }, 409)
        remote.app = value
        note = (Object.keys(tvApps).find(k => tvApps[k] === value) || 'App') + ' open'
      }
      if (action === 'channel') {
        if (busy.checked || !stations.some(s => s.number === value && s.name === input.station)) return reply({ error: 'tuner' }, 409)
        if (remote.app !== tvApps.HDHomeRun || !remote.power) return reply({ error: 'unsupported' }, 409)
        note = `${value} · ${input.station}`
      }
      if (action === 'HOME') remote.app = 'Home screen'
      if (action === 'WAKEUP' || action === 'SLEEP') remote.power = action === 'WAKEUP'
      if (action === 'POWER') remote.power = !remote.power
      if (action === 'VOLUME_MUTE') remote.volume.muted = !remote.volume.muted
      if (action === 'VOLUME_UP') remote.volume.level = Math.min(30, remote.volume.level + 1)
      if (action === 'VOLUME_DOWN') remote.volume.level = Math.max(0, remote.volume.level - 1)
      if (note) $('tv').textContent = `${label} · ${note}`
      return reply({ remote, usage: {} })
    }
    if (path === '/oasis') {
      const q = state.queue
      if (action === 'append' && patterns.length + q.length > catalog.queueLimit)
        return reply({ state, control: true, error: 'unsupported' }, 409)
      if (action === 'lights') Object.assign(state.lights[zone - 1], changes)
      if (action === 'select') state.index = index
      if (action === 'next' || action === 'previous') state.index = (state.index + q.length + (action === 'next' ? 1 : -1)) % q.length
      if (['speed', 'autoplay', 'repeat', 'autoClean'].includes(action)) state[action] = value
      if (action === 'append') q.push(...patterns)
      if (action === 'move') q.splice(to, 0, q.splice(index, 1)[0])
      if (action === 'remove') q.splice(index, 1)
      if (action === 'replace') state.queue = patterns.slice()
      if (['replace', 'remove', 'append', 'move'].includes(action)) state.version++
      if (['replace', 'remove'].includes(action)) state.index = 0
      const mode = { play: [4, 'Drawing'], pause: [5, 'Paused'], stop: [2, 'Stopped'], sleep: [6, 'Asleep'],
        replace: [2, 'Stopped'], remove: [2, 'Stopped'] }[action]
      if (mode) [state.code, state.playback] = mode
      if (!['open', 'status'].includes(action)) $('table').textContent = action === 'lights' ?
        `${zone === 1 ? 'Top' : 'Bottom'} light · ${Math.round(state.lights[zone - 1].brightness * 100 / state.maxBrightness)}%` :
        `${state.playback} · ${state.queue.length} queued`
      return reply({ state, control: true, ...(action === 'open' && { catalog }) })
    }
    throw new Error('Unavailable in this example.')
  }
  const dashboard = {
    house: () => ({ weather: {}, network: { checked: Date.now(), devices: [], aura: { match: 'bound', status: 'on', band: '5 GHz' } } }),
    refreshDevices: () => dashboard.onHouseUpdate(),
  }
  const tools = { element, icon, signal: new AbortController().signal, request, dashboard, confirmAction }
  const homatics = bindRemote({ ...tools, homatics: true }), projector = bindRemote(tools)
  const hdHomeRun = bindHDHomeRun({ ...tools, homatics, projector })
  const plex = bindPlex({ ...tools, schedule: true, homatics, projector, hdHomeRun })
  const oasis = bindOasis(tools)
  const dialog = $('review-dialog'), body = $('review-body')
  let session
  function button(text, run) {
    const b = element('button', text)
    b.onclick = run
    return b
  }
  function dismiss() {
    session?.abort()
    session = undefined
    dialog.close()
    body.replaceChildren()
  }
  $('done').onclick = dismiss
  dialog.oncancel = event => { event.preventDefault(); dismiss() }
  document.addEventListener('visibilitychange', () => { if (document.hidden) dismiss() })
  function openAlbum() {
    session = new AbortController()
    const signal = session.signal
    const img = $('landscape').cloneNode()
    img.removeAttribute('id')
    const actions = element('div')
    actions.className = 'pr-actions'
    $('heading').textContent = 'Review album picks'
    const prepare = button('Prepare for Aura', async () => {
      prepare.disabled = true
      const blob = new Blob([Uint8Array.from(atob(img.src.split(',')[1]), c => c.charCodeAt(0))], { type: 'image/webp' })
      try {
        // Exercise the real conversion. Deny authorization and replace the
        // transfer actions before attaching any controls to the document.
        const [picture, note, row, message] = await prepareAura({ element, button, blob, signal, current: async () => false })
        signal.throwIfAborted()
        $('heading').textContent = 'Prepare for Aura'
        message.textContent = 'Offline sample. No sharing or downloads leave this preview.'
        row.replaceChildren(...['Share JPEG…', 'Download JPEG'].map(label => button(label, () => {
          message.textContent = label.startsWith('Share') ? 'In the dashboard, choose Aura in the share sheet. Nothing was shared here.' :
            'In the dashboard, this saves Aura-photo.jpg. Nothing was downloaded here.'
        })))
        body.replaceChildren(picture, note, row, message)
      } catch { if (!signal.aborted) body.textContent = 'Unavailable in this browser.' }
    })
    actions.append(prepare)
    body.replaceChildren(img, element('strong', 'Integrated · Unflagged · 1 sample photo'),
      element('small', 'Fall Teton Sunset Pano · NPS / Adams. Only this public-domain sample is available.'), actions)
    dialog.showModal()
  }
  const aura = bindAura({ ...tools, openAlbum })
  const hub = bindHouse({ ...tools, data: { homatics: {}, plex: true }, homatics, projector, plex, hdHomeRun, oasis, aura })
  homatics.select('house')
  projector.select('house')
  hub.select('house')
  // A separate playback simulation illustrates the blueprint defaults.
  // Launching Plex alone never starts the movie or enables the helper.
  const lamp = $('lamp'), helper = $('armed'), credits = $('credits')
  let playing = false, owned = false, original
  function light(value, context) {
    lamp.value = value
    $('level').textContent = `${Math.round(value * 100 / 255)}%`
    $('lamp-state').textContent = context
    $('glow').style.opacity = String(value / 255)
  }
  lamp.oninput = () => {
    owned = false
    light(lamp.valueAsNumber, playing ? 'Manual change · automation released' : 'Lamp set manually')
  }
  helper.onchange = () => {
    if (!helper.checked) owned = false
    $('lamp-state').textContent = helper.checked ? 'Ready for the next movie' : 'Helper off · manual control'
  }
  function playback(action) {
    const focused = document.activeElement
    if (action === 'start') {
      playing = true
      original = lamp.valueAsNumber
      owned = helper.checked && original > 0
    }
    const paused = action === 'pause', ended = action === 'stop', final = action === 'final'
    const release = ended || final
    const label = ended ? 'Stopped' : final ? 'Final credits' : paused ? 'Paused' : 'Playing'
    if (owned) light(release ? original : Math.min(original, paused ? 89 : 31),
      `${label} · ${release ? 'original brightness restored' : 'automatic brightness'}`)
    else light(lamp.valueAsNumber, `${label} · lamp unchanged`)
    if (release) owned = false
    if (ended) playing = false
    credits.disabled = playing
    if (action === 'start') $('final').hidden = !credits.checked
    if (release) $('final').hidden = true
    if (!final) {
      $('start').hidden = playing
      $('pause').hidden = $('stop').hidden = !playing
      $('pause').textContent = paused ? 'Resume' : 'Pause'
    }
    if (focused?.hidden) $(ended ? 'start' : 'pause').focus()
  }
  $('start').onclick = () => playback('start')
  $('stop').onclick = () => playback('stop')
  $('final').onclick = () => playback('final')
  $('pause').onclick = () => playback($('pause').textContent === 'Pause' ? 'pause' : 'resume')
  // On a phone the playback simulator sits below the device controls.
  $('to-lights').onclick = () => {
    helper.focus({ preventScroll: true })
    $('walk').scrollIntoView({ block: 'start' })
  }
  $('to-remotes').onclick = () => {
    $('to-lights').focus({ preventScroll: true })
    $('to-lights').scrollIntoView({ block: 'start' })
  }
  $('reset').onclick = () => location.reload()
  light(185, 'Helper off · manual control')
}

const panel = (name, names) => `const { ${names} } = (() => { ${js(name)}\nreturn { ${names} } })()\n`
const source = `
'use strict'
${panel('projector-commands', 'keys, confirmation, tvApps, mediaTypes')}
${panel('projector', 'bindRemote')}
${panel('plex', 'bindPlex, tvControls')}
${panel('hdhomerun', 'bindHDHomeRun')}
${panel('oasis', 'bindOasis')}
${panel('aura', 'bindAura')}
${panel('house', 'bindHouse')}
${[mediaURL, imageURL, stopMovie, displayCopy].join('\n')}
const prepareAura = (() => { const navigator = {}; ${js('aura-share')}\nreturn prepareAura })()
;(${demo})(${JSON.stringify(catalog).replaceAll('<', '\\u003c')})
`
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Willow House · Living room preview</title>
<style>
${styles}
${base.split('/* File and media previews */')[1].split('#detail {')[0]}
${['house', 'projector', 'oasis'].map(n => read(`public/${n}.css`)).join('\n')}
body { min-height:100svh; background:radial-gradient(ellipse at 85% 0,#f9ead2 3%,transparent 65%),#f6f5ed }
#workspace { max-width:72rem; margin:auto; padding:clamp(1rem,4.5vw,3rem) }
#collection { display:grid; grid-template-columns:minmax(0,1.08fr) minmax(0,1fr); align-items:start; gap:clamp(1rem,3vw,2.5rem) }
#daybook, #walk { min-width:0 }
.mast, .line, .dialog-top, .events { display:flex; align-items:center; justify-content:space-between; gap:.6rem }
.mast { margin-bottom:1.25rem; border-bottom:1px solid var(--line); padding-bottom:.8rem }
.eyebrow { color:var(--brass); font-size:.73rem; font-weight:700; letter-spacing:.15em; line-height:1.5 }
#reset { border-radius:1.5rem; min-height:2.75rem; padding-inline:1rem; font-weight:600; font-size:.86rem; background:#e4e9df; flex:none }
#reset:hover, .events button:hover { background:#d7e6df; color:var(--ink) }
#hub { --pad:clamp(1rem,3vw,1.6rem); background:linear-gradient(125deg,#285355,#122839 90%); color:#fff8eb; border-radius:1.4rem; box-shadow:0 .6rem 2rem #173d3820; padding:var(--pad); overflow:hidden }
#hub h1 { font-size:clamp(2.2rem,4vw,3.5rem); margin:.45rem 0 .15rem }
#hub .eyebrow { color:#f1dca4 }
#landscape { width:calc(100% + 2 * var(--pad)); margin:calc(-1 * var(--pad)) calc(-1 * var(--pad)) 1.2rem; display:block; height:clamp(10rem,20vw,14rem); object-fit:cover; object-position:center 43% }
.state { display:flex; gap:.45rem .9rem; flex-wrap:wrap; color:#c1d6d4; font-size:.83rem; padding-top:.9rem; margin-top:1.3rem; border-top:1px solid #ffffff38 }
#tv, #table { flex:1 1 8rem; overflow-wrap:anywhere }
#table { text-align:right }
.busy { margin:.7rem .25rem; font-size:.88rem }
label { display:inline-flex; gap:.65rem; align-items:center; min-height:2.75rem }
#collection input { accent-color:var(--ink); margin:0 }
#collection input[type=checkbox] { width:1.15rem; height:1.15rem; flex:none }
#walk h2 { font-size:clamp(2rem,3vw,2.7rem); line-height:1.05; margin:.6rem 0 }
#walk p { color:#394f4f; max-width:52ch; font-size:.96rem }
.desk { border-radius:1.2rem; background:#fffdf6; border:1px solid var(--line); padding:clamp(.9rem,2vw,1.3rem); margin:1.2rem 0; position:relative }
.desk strong { font-size:1.05rem }
.desk .line { flex-wrap:wrap; font-size:.92rem }
.desk .credits { font-size:.85rem; color:var(--muted) }
.desk .lamp { margin:.25rem 0 .7rem; gap:.75rem; flex-wrap:nowrap }
.bulb { display:grid; place-items:center; background:#15323c; border-radius:50%; width:2.7rem; height:2.7rem; flex:none }
#glow { background:#ffcf77; box-shadow:0 0 .6rem .18rem #ffcc67; border-radius:50%; width:1.05rem; height:1.05rem }
#lamp { flex:auto; width:0; min-width:5rem; height:2.5rem }
#level { font-variant-numeric:tabular-nums; font-weight:640; text-align:right; min-width:3rem }
.events { justify-content:start; flex-wrap:wrap; gap:.6rem }
.events button, #review-body .pr-actions button { background:#214941; color:#fffdf2; border-radius:.7rem; font-size:.92rem; min-height:2.75rem; padding:.5rem 1rem }
#lamp-state { font-size:.85rem; font-weight:600; color:#315955; display:block; margin:.75rem 0 0 }
#tips { font-size:.91rem; line-height:1.5 }
#tips div { margin:.65rem 0 }
#tips strong { color:#785425 }
#workspace > footer { margin-top:1.5rem; border-top:1px solid #ced5c9; padding-top:1rem; color:var(--muted); font-size:.82rem }
dialog .dialog-top { background:var(--paper); padding:1rem clamp(.85rem,2vw,1.4rem) }
.dialog-top h2 { font-size:1.8rem }
.dialog-top small { color:var(--brass); font-weight:650; font-size:.7rem; letter-spacing:.13em }
.pj-remote .pj-tabs, .pj-remote .pj-group:has(input), #homatics details:has(input) { display:none!important }
#review-dialog { width:min(94vw,48rem); line-height:1.45; overscroll-behavior:contain }
#review-dialog .dialog-top { position:sticky; top:0; z-index:1 }
#review-dialog .dialog-top h2 { font-size:1.65rem }
#review-body { display:grid; grid-template-columns:minmax(0,1fr); gap:.7rem; padding:1rem clamp(.9rem,4vw,1.35rem) }
#review-body img { width:100%; max-height:52svh; object-fit:contain; border-radius:.5rem; background:#0a2020 }
#review-body .pr-actions { display:flex; flex-wrap:wrap; gap:.5rem .75rem }
#review-body > small { color:var(--muted) }
#review-body p { font-size:.93rem }
#sim-confirm { width:min(94vw,26rem); padding:clamp(1rem,4vw,1.6rem); line-height:1.5 }
#sim-confirm h2 { font-size:1.75rem }
#sim-confirm p { white-space:pre-line; margin:.75rem 0 .5rem; overflow-wrap:anywhere }
#sim-confirm small { color:var(--muted) }
#sim-confirm .events { margin-top:1rem; justify-content:flex-end }
#sim-confirm #sim-cancel { background:#e4e9df; color:var(--ink) }
.jump { display:none; font-size:.9rem; min-height:2.75rem; font-weight:640; scroll-margin-top:1rem }
@media(max-width:785px) {
 #workspace { max-width:38rem }
 #collection { grid-template-columns:minmax(0,1fr) }
 #landscape { height:9.6rem }
 .mast { margin-bottom:.88rem }
 .mast .eyebrow { font-size:.68rem }
 #hub h1 { font-size:2.5rem }
 #hub .line { margin-top:-.7rem; margin-bottom:-.4rem }
 .jump { display:inline-flex; gap:.35rem }
 #to-lights { color:#ffdf9b }
 #to-lights:focus-visible { outline-color:#ffdf9b }
 #walk { scroll-margin-top:1rem }
 #walk .eyebrow { display:none }
 #walk h2 { margin-top:0 }
 .state { margin-top:1rem }
}
@media(max-width:414px) { #hub .eyebrow span { display:none } }
@media(max-width:355px) { #table { text-align:left } }
</style>
<body><svg class="symbols" aria-hidden="true">${symbols.join('')}</svg>
<main id="workspace">
 <div class="mast"><span class="eyebrow">INNER SANCTUM &nbsp; / &nbsp; OFFLINE PREVIEW</span><button id="reset">Start over</button></div>
 <div id="collection">
  <section id="daybook">
   <div id="hub">
    <img id="landscape" src="data:image/webp;base64,${sample}" alt="Sunset over the Tetons">
    <div class="line"><div class="eyebrow"><span>HOME HUB &nbsp; / &nbsp; </span>SIMULATION</div>
     <button class="jump" id="to-lights">Try lighting <span aria-hidden="true">↓</span></button></div>
    <h1>Willow House</h1>
    <button id="expand-place" hidden></button>
    <div class="state" role="status"><span id="tv">TV · Home screen</span><span id="table">Drawing · 2 queued</span></div>
   </div>
   <label class="busy"><input id="busy" type="checkbox" autocomplete="off">Simulate both tuners in use</label>
  </section>
  <section id="walk">
   <div class="eyebrow">TRY THE CONTROLS</div>
   <h2>Movie night at home</h2>
   <p>Choose <b>Plex &amp; DVR</b>, pick a screen and try <b>Movie Night</b>. It opens Plex. Check the sample recording schedule, then close the panel to try the lights.</p>
   <div class="desk">
    <div class="line"><strong>Home Assistant</strong><label><input type="checkbox" id="armed" autocomplete="off">Movie Night helper</label></div>
    <p>Turn on the helper before you start the movie. Pause and resume, or move the slider to take control.</p>
    <div class="line lamp"><div class="bulb"><div id="glow"></div></div><input id="lamp" type="range" min="0" max="255" value="185" aria-label="Lamp brightness"><output for="lamp" id="level"></output></div>
    <label class="credits"><input type="checkbox" id="credits" autocomplete="off">Restore at final credits · optional PlexEx</label>
    <div class="events"><button id="start">Start movie</button><button id="pause" hidden>Pause</button><button id="final" hidden>Final credits</button><button id="stop" hidden>Stop movie</button></div>
    <span role="status" id="lamp-state"></span>
   </div>
   <div id="tips">
    <div><strong>Live TV.</strong> Choose <b>Open HDHomeRun</b> before sending a favorite station. Try it again with both tuners busy.</div>
    <div><strong>Oasis.</strong> Stage Shoreline, then try Movie amber under Top lighting. Apply and restore the lighting separately from the queue.</div>
     <div><strong>Aura Ink.</strong> Open <b>Review album picks</b> and prepare the sample photo. Share and download are simulated.</div>
    </div>
    <button class="jump" id="to-remotes">Back to remotes <span aria-hidden="true">↑</span></button>
  </section>
 </div>
 <footer>Fictional devices, schedules and lighting events. All changes stay in this page until reload. External links, real transfers and unrelated remote tools are disabled. Photo: Fall Teton Sunset Pano, NPS / Adams.</footer>
  <dialog id="place"><div class="place-detail"></div></dialog>
  <dialog id="sim-confirm" aria-labelledby="sim-title" aria-describedby="sim-command">
   <h2 id="sim-title">Offline simulation</h2>
   <p id="sim-command"></p>
   <small>No device will be contacted.</small>
   <div class="events"><button id="sim-cancel" autofocus>Cancel</button><button id="sim-accept">Simulate</button></div>
  </dialog>
  <dialog id="review-dialog" aria-labelledby="heading"><div class="dialog-top"><div><small>SIMULATION / AURA INK</small><h2 id="heading"></h2></div><button id="done" aria-label="Close sample photo"><svg aria-hidden="true"><use href="#close"/></svg></button></div><div id="review-body"></div></dialog>
</main>
<script>${source}</script>
<!-- ${read(face('dm-sans') + '/LICENSE')}\n${read(face('newsreader') + '/LICENSE')}\n${read('oasis/LICENSE')} -->
</body></html>`
const file = join(mkdtempSync(join(tmpdir(), 'living-room-')), 'Inner-Sanctum-Living-Room.html')
writeFileSync(file, html, { mode: 0o600, flag: 'wx' })
console.log(file)
