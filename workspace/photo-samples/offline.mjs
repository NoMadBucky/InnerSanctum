// Build an independent design review from bundled assets. No server,
// signed-in snapshot, project catalog or owner settings are needed.
import { createHash } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readPreview } from '../previews.mjs'
import { photoSample, samplePreviews } from './catalog.mjs'

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding)
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fonts = '../node_modules/@fontsource-variable'
const gather = process.argv.includes('--gather')
const canon = process.argv.includes('--canon')
const review = process.argv.includes('--review')
if ([canon, gather, review].filter(Boolean).length > 1) throw new Error('Choose --canon, --gather or --review')
const css = ['app', 'home', 'photo-sample', ...(gather || canon ? ['photo-gather'] : []), ...(review ? ['photo-review'] : [])].map(name => read(`../public/${name}.css`)).join('\n')
  .replace('/sans.woff2', 'data:font/woff2;base64,' + read(`${fonts}/dm-sans/files/dm-sans-latin-wght-normal.woff2`, 'base64'))
  .replace('/serif.woff2', 'data:font/woff2;base64,' + read(`${fonts}/newsreader/files/newsreader-latin-standard-normal.woff2`, 'base64'))

// Reuse the same controls, markup and viewer as the authenticated app.
function section(text, start, end) {
  const first = text.indexOf(start)
  const last = text.indexOf(end, first)
  if (first < 0 || last <= first) throw new Error(`Missing sample template: ${start}`)
  return text.slice(first, last)
}
const page = read('../public/index.html')
const symbols = section(page, '<svg class="symbols"', '<main id="gate">')
const art = markup => markup.replace(/\/(?:boreal(-small)?|waterline|sanctum)\.webp/g,
  path => 'data:image/webp;base64,' + read(`../public${path}`, 'base64'))
const lake = art(section(page, '<div class="lake"', '<div class="brand">')).replace('<canvas></canvas>', '')
const orb = art(section(page, '<img src="/sanctum.webp" alt=""', '<span role="tooltip">'))
const dialog = '<dialog id="sample-viewer"'
const content = review ? section(page, '<section id="photo-review"', '<section id="photo-gather"') :
  (canon ? read('canon.html') : gather ? section(page, '<section id="photo-gather"', '<section id="photo-sample"')
  : section(page, '<section id="photo-sample"', dialog)) + section(page, dialog, '<section id="photo-library"')
const markup = content
  .replace('href="#arrow-left"/></svg>Home', 'href="#reload"/></svg>Reset')
  .replaceAll('you lock or reload', 'you reload')
  .replace('Local selections last until you reload.', 'Selections last until you reload or close this file.')
const helpers = section(read('../public/app.js'), 'function element(tag', 'function openLibrary(data)')
const viewer = read('../public/photo-sample.js').replaceAll('you lock or reload', 'you reload')
// The standalone viewer has no server, module loader or network permissions.
// Inline only these browser modules, each with its own private scope.
let picker = ''
if (gather || canon || review) {
  const modules = ['../public/photo-metadata.js', '../public/photo-inventory.js', '../public/photo-files.js']
  if (review) modules.push('../public/photo-progress.js', '../public/review-sources.js', '../public/review-projects.js',
    '../public/review-tags.js', '../public/review-picker.js', '../public/review-viewer.js', '../public/photo-review.js')
  else if (canon) modules.push('../canon-reader.js', './canon.js')
  else modules.push('../public/photo-formats.js', '../public/photo-gather.js')
  for (const path of modules) {
    const exports = Object.keys(await import(path)).join(', ')
    const body = read(path).replace(/^import \{.+\} from '\.{1,2}\/(?:public\/)?[a-z-]+\.js'$/gm, '').replace(/^export /gm, '')
    picker += `const { ${exports} } = (() => {\n${body}\nreturn { ${exports} }\n})()\n`
  }
}
const files = []
const practice = new Set(photoSample.examples.sources.flatMap(([, ids]) => ids))
for (const [id, asset] of canon ? [] : samplePreviews) {
  if (review && (!practice.has(id.split(':')[1]) || !asset.path.endsWith('.webp'))) continue
  if (!id.startsWith('sample:') || !/^workspace\/photo-samples\/[a-z-]+\.(webp|mp4|webm)$/.test(asset.path)) {
    throw new Error('Unexpected sample asset')
  }
  const preview = await readPreview(id)
  if (!preview || preview.type !== asset.type) throw new Error(`Missing sample: ${id}`)
  files.push([id, [preview.type, preview.content.toString('base64')]])
}

// This function runs inside the file. Keep the tab-local viewer API, using
// in-memory responses instead of a connection to the dashboard.
function offline(sample, embedded, gather, canon, review) {
  const controller = new AbortController()
  const urls = new Map()
  function blob(id) {
    const [type, data] = embedded.get(id)
    const chars = atob(data)
    const bytes = new Uint8Array(chars.length)
    for (let i = 0; i < chars.length; i++) bytes[i] = chars.charCodeAt(i)
    return new Blob([bytes], { type })
  }
  async function request(route, { id }, signal) {
    signal.throwIfAborted()
    if (route !== '/preview' || !embedded.has(id)) throw new Error('Unavailable')
    return new Response(blob(id))
  }
  async function image({ id }) {
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob(id)))
    return urls.get(id)
  }
  const controls = { sample, request, image, element, icon, signal: controller.signal, offline: true }
  if (review) {
    $('#review-gather').hidden = true
    controls.projects = new Map([['grand-teton', { name: 'Grand Teton' }], ['glacier', { name: 'Glacier' }],
      ['wildlife', { name: 'Wildlife', assets: [{ path: 'Mountain bluebird.webp', type: 'image/webp' }] }]])
    const local = sample.examples.sources.map(([label, ids], index) => ({
      kind: 'example', id: `example-${index}`, label, added: new Date().toISOString(),
      items: ids.map(id => sample.items.find(item => item.id === id)).filter(item => !item.video).map(item => {
        const name = `${item.title}.webp`
        return {
          name, id: item.id, path: `${label}/${name}`, attached: true, size: blob(`sample:${item.id}`).size,
          thumb: blob(`sample:${item.id}:thumb`), open: () => blob(`sample:${item.id}`),
          meta: { date: item.date, camera: item.camera }, location: item.place,
        }
      }),
    }))
    bindPhotoReview(controls).show(true, false, { local, nas: [] })
  } else {
    controls.viewer = bindPhotoViewer(controls)
    if (canon) bindCanonStudy(controls)
    else (gather ? bindPhotoGather(controls) : bindPhotoSample(controls)).show(true)
  }
  $('#go-home').onclick = () => location.reload()
  $('#help').onclick = () => $('#tips').showModal()
  $('#done').onclick = () => $('#tips').close()
  window.addEventListener('pagehide', () => {
    controller.abort()
    for (const url of urls.values()) URL.revokeObjectURL(url)
  })
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
}

const catalog = JSON.stringify(canon ? null : photoSample).replaceAll('<', '\\u003c')
const script = `${helpers}\n${review ? 'const $ = selector => document.querySelector(selector)' : viewer}\n${picker}\n${offline}\noffline(${catalog}, new Map(${JSON.stringify(files)}), ${gather}, ${canon}, ${review})\n`.replaceAll('\r\n', '\n')
const hash = createHash('sha256').update(script).digest('base64')
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data: blob:; media-src blob:; font-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'">
<title>Inner Sanctum · ${review ? 'Photo review · Practice' : canon ? 'Canon RAW' : gather ? 'Gather photos' : 'Photos · Offline sample'}</title>
<link rel="icon" href="data:image/x-icon;base64,${read('../public/favicon.ico', 'base64')}">
<style>${css}
#help { border: 1px solid #ede1bc78; border-radius: 2rem; padding: .6rem 1rem; min-height: 2.75rem }
#help:hover { background: #ffffff21 }
.session-actions, .brand { align-self: center; grid-row: 1; margin: 0 }
#palantir { cursor: default }
header .emblem { align-self: center }
header { padding-block: 1rem; grid-template-rows: auto }
header .emblem { grid-row: 1 }
#tips { width: min(34rem, 94vw); overscroll-behavior: contain }
#tips .dialog-top { position: sticky; top: 0; background: var(--paper) }
.notes { padding: 1.4rem }
.notes p, .notes li, .notes details { margin-bottom: .8rem }
.notes ol { padding-left: 1.15rem }
.notes pre { white-space: pre-wrap }
.notes p:nth-of-type(3) { color: var(--muted); font-size: .91rem }
@media (max-width: 760px) { #help { font-size: .85rem } }
${canon ? read('canon.css') : ''}
</style></head><body>
${symbols}
<div id="workspace">
<header>${lake}
<div class="brand"><button id="go-home" title="Reload and reset this view">Inner Sanctum</button><span id="today">${review ? 'Photo review · Practice' : gather ? 'Photos · Offline' : 'Offline preview'}</span></div>
<div class="emblem" id="palantir">${orb}</div>
<div class="session-actions"><button id="help"><svg aria-hidden="true"><use href="#info"/></svg>Guide</button></div>
</header><main>${markup}</main>
<footer>${review ? 'Offline practice · Example dates and cameras only.<span>National Park Service · U.S. Geological Survey</span>' :
  canon ? 'Offline · No uploads or saved previews.<span>Selections last until you clear or reload.</span>' :
  (gather ? 'Offline · No uploads. Save an inventory to keep a list.' : 'Offline sample · No changes are saved.') + '<span>National Park Service · U.S. Geological Survey</span>'}</footer>
<dialog id="tips" aria-labelledby="tips-title">
<div class="dialog-top"><h2 id="tips-title">${review ? 'Try Photo review' : canon ? 'Canon RAW guide' : 'Try Photos'}</h2>
<button id="done" aria-label="Close guide"><svg aria-hidden="true"><use href="#close"/></svg></button></div>
<div class="notes">
${review ? `<p>Try these 14 public photos with example dates and cameras. Each copy has its own decisions.</p>
<ol>
<li>Choose <b>Review suggestions</b>, then <b>Check by evidence</b>. Uncheck <b>Project name in path</b>. Confirm the two Wildlife links. Use <b>Images by project</b> under Locations to see both copies of the bluebird.</li>
<li>Choose <b>Clear filters</b>. Open a thumbnail’s larger preview. Check <b>Select</b> on a few images as you move through them. Close the preview and choose <b>View … selected</b> to inspect just that batch. Uncheck any you want to leave out.</li>
<li>Close the preview and choose <b>Tag selected</b>. Try <b>Reselect last batch</b> to mark the same images Reviewed or Integrated. Integrated images become album picks. To correct a batch, reselect it and choose <b>Reset status</b>. Use <b>Review tags</b> to find it again.</li>
<li>Reselect the batch and try <b>Flag selected</b>. Expand <b>Check files and project use</b>. Uncheck individual photos, project matches, album picks or images marked Keep. Flag the rest for archive or deletion, then try <b>Undo</b>. Originals stay in place.</li>
<li>Filter by <b>Confirmed in Review</b> and select both bluebird images. Open <b>Saved project choices</b>. Check one Wildlife confirmation and choose <b>Reset checked choices</b>. Clear the filters to see that suggestion again.</li>
</ol>
<p>On phones, expand <b>Filters</b> or <b>Locations, lists &amp; progress</b> for more controls. Save a practice progress file and reopen it here to resume. This example stays offline and separate from your dashboard.</p>` :
  canon ? `<p>Choose up to 500 local test files. Each selection replaces the last one, including any favorites.</p>
<p>Only visible tiles request the small JPEG. A missing thumbnail can still have a larger preview. Open a tile and use <b>Photo info</b> to see the preview dimensions and bytes requested from that file.</p>
<p>Compare two camera JPEGs on the same page. The first stays pinned while you move through the filmstrip. Zoom shows only the selected image. Changes stay in this tab.</p>
<p>This offline study reads selected files in your browser. It has no connection to the Studio service or NAS. A cloud provider may download the whole file. Use disposable local examples. The browser usually supplies only filenames, so the viewer cannot check parent folders.</p>` :
  gather ? `<p>Choose a small batch of files or an exported folder. Name each source so you can tell copies apart. This offline page can’t connect to your dashboard or NAS.</p>
<ol>
<li>Choose <b>Try a collection</b> for 14 WebP stills and one clip from three sources. Open a photo, choose <b>Compare</b> and use the filmstrip to change the second photo.</li>
<li>Choose <b>Check for matches → Check files</b>, then filter by <b>Matching checksums</b>. Both copies of the mountain bluebird remain visible. <b>Possible pairs</b> uses names alone.</li>
<li>Open <b>Immich formats</b> to compare extensions in the current view with the published list. The report works offline and includes files needing separate checks.</li>
<li><b>Save inventory</b> downloads an unencrypted list with favorites and available checksums. It contains no media. Reload, choose <b>Open saved inventory</b>, then <b>Reconnect files → Reconnect examples</b>.</li>
</ol>
<p><b>Try a Canon .CR2.</b> Use <b>Add source → Choose files</b> to add a disposable test file. Open a <b>CR2 · Preview</b> tile and look for <b>Embedded camera JPEG</b> in Photo info. The separate Sample album simulates RAW sources.</p>
<p>Gather can display a compatible JPEG up to 12 MiB and 40 megapixels, resized to at most 2,048 pixels on the long edge. The <b>Dimensions</b> field uses only CR2 metadata and may differ from the JPEG. Gather doesn’t decode or validate RAW data. Check the original and edits in a RAW editor.</p>
<p>Other RAW files and CR2s without a usable JPEG stay listed without previews. For non-RAW stills, Gather skips files over 64 MiB or known to exceed 100 megapixels when making previews.</p>
<p><b>Check files before saving.</b> Checksums and reconnection use the whole file up to 32 MiB. A larger CR2 may have a preview but can’t reconnect. Reselect the same source so each unique relative path, size and SHA-256 can match.</p>
<p>Keep the download private. Reloading or closing the tab clears your selection. Your device may download remote files you choose. Use only files you’re authorized to view.</p>` : `<p>Explore 22 photographs, six albums and a short film. Reset or reload to undo all changes.</p>
<ol>
<li>Search <b>Canon bird</b> and open the bluebird. In the info panel, add it to <b>By the water</b> and set it as the cover. On a phone, tap the circled <b>i</b> first. Close the viewer and open <b>Albums</b>.</li>
<li>In <b>All photos</b>, open a landscape. Use <b>Compare</b> to see a sample edit. Arrow keys or a swipe move between stills. Press <b>Z</b> to zoom and use the arrows to pan.</li>
<li>Open <b>Videos</b> to play the Gibbon River clip. Try <b>Needs review</b> to spot a missing companion or a pending backup.</li>
</ol>`}
<p><b>Keys</b> &nbsp; ${review ? 'Swipe or use left and right arrows to move between images · Tap or press Z to zoom, then scroll or use arrows to pan · Space toggles the focused selection box · Esc closes the dialog' : 'C compare · I info · F favorite · Z zoom · Esc close'}</p>
${gather || canon || review ? '' : '<p>WebP stills and MP4 or WebM video are embedded. Source formats, dates, cameras, edits, storage and backup status are simulated. This file has no connection to your dashboard, NAS or personal library.</p>'}
${canon ? '' : `<details><summary>Credits and sources</summary><pre>${escape(read('README.md'))}</pre></details>`}
<details><summary>Font licenses</summary><pre>${escape(['dm-sans', 'newsreader'].map(name => read(`${fonts}/${name}/LICENSE`)).join('\n'))}</pre></details>
</div></dialog></div>
<script type="module">${script}</script></body></html>`

const directory = await mkdtemp(join(tmpdir(), 'inner-sanctum-photos-'))
const output = join(directory, review ? 'Photo-review.html' : canon ? 'Canon.html' : gather ? 'Gather-photos.html' : 'Photos-offline.html')
await writeFile(output, html, { flag: 'wx', mode: 0o600 })
console.log(output)
