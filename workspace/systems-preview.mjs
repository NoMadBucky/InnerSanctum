// Offline layout study. Only public components and fictional readings enter the file.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

function demo(initial) {
  const element = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text })
  const data = { places: { house: { name: 'House' } }, networkDevices: true, routeHealth: true, cloudflare: true,
    connections: [{ id: 'engine', inventory: true }], gramps: true, verifiedTree: 'The Reed family',
    demo: true, weather: true, sampleTree: {
      checked: Date.now(), home: 2, sources: 9, citations: 21,
      people: [
        ['Hazel Reed', 1861], ['Edwin Reed', 1854], ['June Reed', 1888], ['Clara Reed', 1891],
        ['Lane Hill', 1885], ['Eleanor Hill', 1911], ['Isaac Ross', 1831], ['Iris Lane', 1834],
        ['Hugh Reed', 1823], ['Mae Green', 1825], ['Elliot Hill', 1914], ['Owen Ross', 1801],
        ['Grace Morgan', 1805], ['Kit Green', 1791], ['Nora Bell', 1800], ['Alma Finch', 1771],
        ['Flora West', 1762], ['Thomas West', 1729], ['Pearl Day', 1735], ['James Day', 'about 1705'],
      ].map(([name, date], i) => ({ name, id: `I${String(i + 1).padStart(4, '0')}`, birth: { date: String(date) } })),
      families: [{ parents: [0, 1], children: [2, 3] }, { parents: [2, 4], children: [5, 10] },
        { parents: [6, 7], children: [0] }, { parents: [8, 9], children: [1] },
        { parents: [11, 12], children: [6] }, { parents: [13, 14], children: [9] },
        { parents: [15], children: [11] }, { parents: [16], children: [13] },
        { parents: [17, 18], children: [16] }, { parents: [19], children: [18] }],
    } }
  function sampleWeather(area, offset) {
    const time = Date.UTC(2026, 0, 14, 15)
    return { area, forecastAt: time,
      observed: { time, temperature: 22 - offset, humidity: 67, wind: 15, direction: 284, dewpoint: 12 - offset },
      hours: Array.from({ length: 24 }, (_, i) => ({
        time: time + i * 3600000, temperature: Math.round(23 + 10 * Math.sin(i / 4)) - offset,
        chance: Math.max(0, 75 - 12 * Math.abs(10 - i)), pressure: Math.round(1017 - 7 * Math.sin(i / 6)) - offset / 2,
      })),
    }
  }
  const devices = ['Office laptop', 'TV room', 'Front camera', 'Thermostat', 'Music player', 'Smart plug',
    'Printer', 'Doorbell', 'Tablet', 'Bedroom light', 'Phone', 'Studio', 'Storage', 'Media server', 'Spare tablet']
    .map((name, i) => ({ name, address: `192.0.2.${i + 1}`, connection: i < 11 ? 'Wi-Fi' : 'Ethernet', status: i > 13 ? 'off' : 'on' }))
  let tick = 0
  function request(path, { action } = {}) {
    const checked = Date.now()
    if (path === '/weather') return Response.json({ checked, house: sampleWeather('City', 0), cabin: sampleWeather('Lake', 16) })
    if (path === '/containers') return Response.json({ checked, containers: [
      { name: 'Media library', state: 'running' }, { name: 'Search index', state: 'running' },
      { name: 'Monitoring', state: 'running' }, { name: 'Import worker', state: 'exited' },
    ] })
    if (path === '/route-health') return Response.json({ readAt: checked, checks: [
      { name: 'Gallery', state: 'up', lastCheck: checked }, { name: 'Planner', state: 'down', lastCheck: checked },
      { name: 'Archive', state: 'up', lastCheck: checked }, { name: 'Weather', state: 'stale', lastCheck: checked - 1800000 },
    ] })
    const scale = 1 + .25 * Math.sin(tick++)
    const rows = action === 'internet' ? [{ sending: 5600000 * scale, receiving: 37500000 * scale }] :
      [['192.0.2.1', 300, 18400], ['192.0.2.2', 185, 14200], ['192.0.2.3', 4100, 75],
        ['Ethernet Port 1', 14000, 5200], ['192.0.2.4', 7, 90], ['192.0.2.5', 400, 1080]]
        .map(([label, up, down]) => ({ label, sending: up * 1000 * scale, receiving: down * 1000 * scale }))
    return Response.json({ checked, seconds: 5, rows })
  }
  const note = text => { document.getElementById('note').textContent = text }
  const research = () => ({
    desk: { areas: () => [{ name: 'Family history · County archives' }],
      showAreas: () => note('Sample area · Compare parish registers and county records.') },
    tasks: { current: () => ({ unavailable: [], items: [{ id: 'personal:sample', title: 'Check the family tree against the 1910 census' }] }),
      open: () => note('Sample task · Check the household members and record the source citation.') },
  })
  const dashboard = bindSystems({ element, request, data, research, signal: new AbortController().signal })
  dashboard.refreshDevices = () => dashboard.devices({ checked: Date.now(), devices })
  dashboard.refreshDevices()
  const group = items => ({ checked: Date.now(), items })
  dashboard.cloud({ connected: true, groups: {
    workers: group([{ name: 'Image proxy' }]), tunnels: group([{ name: 'Studio', state: 'healthy' }]),
    pages: group([{ name: 'Site', state: 'success' }]),
  } })
  dashboard.show(true)
  const root = document.getElementById('home-systems')
  for (const a of root.querySelectorAll('a')) {
    a.onclick = event => {
      event.preventDefault()
      const text = a.hash === '#connection=gramps' ? 'On the Mac, this shortcut checks the separate Gramps Web app. The family here is fictional.' :
        'This link opens the detailed inventory in the signed-in dashboard. Expand a row here to inspect the sample records.'
      note(text)
    }
  }
  if (location.hash === '#genealogy' || initial === 'genealogy') dashboard.open('genealogy')
  else root.querySelector('.system-modes button').click()
  for (const button of root.querySelectorAll('.system-modes button')) button.addEventListener('click', () => note(''))
  const start = root.querySelector('.system-network section button')
  root.querySelector('.system-modes button:nth-child(2)').addEventListener('click', () => {
    if (!root.querySelector('.system-network').hidden && start.textContent.startsWith('Start')) start.click()
  })
}

const read = (path, encoding = 'utf8') => readFileSync(new URL(path, import.meta.url), encoding)
const js = ['connection-data', 'network-devices', 'conditions', 'genealogy', 'systems']
  .map(name => read(`public/${name}.js`).replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')
const css = read('public/app.css').split('/* The entry */')[0].replace(/@font-face\s*\{[^}]*\}/g, '') +
  read('public/systems.css') + read('public/genealogy.css')
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Inner Sanctum · Home study</title>
<style>${css}
body { max-width: 78rem; margin: auto; padding: clamp(1rem,4vw,4rem) }
h1 { font-size: 2.6rem; margin-bottom:.6rem }
p { color:var(--muted) }
#note { margin-top:1rem }
</style>
<h1>Inner Sanctum</h1>
<p>Offline design study · Fictional family, sample readings and simulated services.</p>
<div id="home-libraries" hidden></div>
<section id="home-systems"></section>
<p id="note" role="status"></p>
<script type="module">${js}
(${demo.toString()})(${process.argv.includes('--genealogy') ? "'genealogy'" : "'conditions'"})
</script></html>`
const file = join(mkdtempSync(join(tmpdir(), 'systems-')), 'home.html')
writeFileSync(file, html, { mode: 0o600 })
console.log(file)
