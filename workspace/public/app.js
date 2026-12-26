import { bindChat } from './chat.js'
import { bindCloudflare } from './cloudflare.js'
import { bindSystems } from './systems.js'
import { bindConnections } from './connections.js'
import { bindDesk } from './desk.js'
import { bindExplorer, exploreHash } from './explore.js'
import { bindFiles } from './files.js'
import { bindFinance } from './finance.js'
import { bindHome } from './home.js'
import { bindKnowledge } from './knowledge.js'
import { bindLake } from './lake.js'
import { bindPhotoSample, bindPhotoViewer } from './photo-sample.js'
import { bindPhotoGather } from './photo-gather.js'
import { bindPhotoReview } from './photo-review.js'
import { prepareAura } from './aura-share.js'
import { bindPhotos } from './photos.js'
import { bindPlanning } from './planning.js'
import { bindTasks } from './tasks.js'
import { bindTrending } from './trending.js'
import { bindUniverse } from './universe.js'
import { forgetBrowser, prepareBrowser, resumeBrowser } from './trusted.js'

const $ = selector => document.querySelector(selector)
const gate = $('#gate')
const button = $('#authenticate')
const message = $('#message')
const remember = $('#remember')
// Keep the same silent loop running as the globe moves from the entry to the header.
// The still image also covers reduced motion, blocked playback and offline use.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const film = document.createElement('video')
film.muted = film.loop = film.playsInline = film.disablePictureInPicture = film.disableRemotePlayback = true
film.setAttribute('aria-hidden', 'true')
film.hidden = true
let moving = !reduced.matches && !navigator.connection?.saveData
let loading
function playEmblem() {
  if (!moving || document.hidden || !film.parentNode) return film.pause()
  loading ??= fetch('/sanctum.mp4', { credentials: 'omit', redirect: 'error' }).then(async response => {
    if (!response.ok) throw new Error()
    film.src = URL.createObjectURL(await response.blob())
  })
  loading.then(() => {
    if (moving && !document.hidden) return film.play()
  }).catch(error => {
    // A pause, tab switch or moving the film between the gate and Home
    // can interrupt a pending play() without changing the user's choice.
    if (error.name === 'AbortError') return
    if (!film.src) loading = undefined
    moving = false
    motionControls()
  })
}
function motionControls() {
  const text = moving ? 'Pause emblem animation' : 'Play emblem animation'
  for (const button of document.querySelectorAll('[data-motion]')) {
    button.title = text
    if (button.classList.contains('emblem')) button.setAttribute('aria-label', text)
    else button.textContent = text
    button.onclick = () => { moving = !moving; motionControls() }
  }
  playEmblem()
}
function placeEmblem() {
  const holder = $(gate.hidden ? 'header .emblem' : '#gate .emblem')
  holder.append(film)
  motionControls()
}
film.onplaying = () => { film.hidden = false; film.classList.add('playing') }
film.onpause = () => film.classList.remove('playing')
reduced.onchange = () => { moving = !reduced.matches; motionControls() }
document.addEventListener('visibilitychange', playEmblem)
placeEmblem()
const tailnet = location.protocol === 'https:'
if (tailnet) {
  $('#setup code').textContent += `${location.hostname}/`
  $('#setup p').textContent = 'On the host Mac, press ⇧⌘G in Finder, paste the path, then open Setup.html.'
}

let enrolled = document.body.dataset.enrolled === 'true'
let setup = new URLSearchParams(location.hash.slice(1)).get('setup')
const connectionHash = /^#(?:connections|connection=[\w-]+|connection=network-inventory&view=(?:equipment|interfaces|storage|backups|versions))$/
const libraryHash = /^#(projects|areas|files|assets)(?:=([a-z0-9-]+))?$/
const plannerHash = /^#(overview|notes|reading|ahead|review|account)$/
const systemsHash = /^#(conditions|genealogy|house)$/
const financeHash = /^#finance(?:=(transactions|accounts|spending|statement|limit|retirement))?$/
if (location.hash && !connectionHash.test(location.hash) && !libraryHash.test(location.hash) && !plannerHash.test(location.hash) && !exploreHash.test(location.hash) && !systemsHash.test(location.hash)
    && !financeHash.test(location.hash) && !/^#(?:project=[a-z0-9-]+|knowledge|chat|tasks|photos(?:=(?:shared|sample|gather|review))?|nas)$/.test(location.hash)) {
  history.replaceState(null, '', '/')
}

function showGate() {
  const needsFile = !enrolled && !setup
  $('#setup').hidden = !needsFile
  $('#remember-choice').hidden = !enrolled
  button.hidden = needsFile
  $('#authenticate span').textContent = enrolled ? 'Unlock with passkey' : 'Create passkey'
  const intro = $('#intro')
  if (enrolled) {
    intro.textContent = 'Use your passkey to access your projects and files.'
  } else if (tailnet) {
    intro.textContent = needsFile
      ? 'Finish passkey setup on the host Mac, then reload this page.'
      : 'Create a passkey for this Tailscale address. Save it where your other devices can use it.'
  } else {
    intro.textContent = needsFile
      ? 'Open the private setup file on this Mac to create your first passkey.'
      : 'Create a passkey to protect your projects and files on this Mac.'
  }
  if (!window.PublicKeyCredential || !window.SimpleWebAuthnBrowser) {
    button.disabled = true
    message.textContent = 'Open this page in a browser with passkey support, such as Safari or Chrome.'
  }
}
showGate()

$('#copy-path').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#setup code').textContent)
    message.textContent = 'Folder path copied.'
  } catch {
    $('#setup details').open = true
  }
}

async function post(route, body) {
  const response = await fetch(`/auth/${route}`, {
    method: 'POST', credentials: 'omit', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (!response.ok) {
    if (response.status === 403 && body.action === 'resume' && route === 'begin') {
      await forgetBrowser()
    }
    if (response.status === 403 && route === 'begin' && !enrolled) {
      setup = null
      showGate()
      throw new Error('That setup link is no longer valid. Reload this page to start again.')
    }
    throw new Error(response.status === 403
      ? 'Couldn’t verify your passkey. Please try again.'
      : 'The workspace could not be opened. Reload to try again.')
  }
  return response.json()
}

async function resume() {
  if (!enrolled || button.disabled || gate.hidden) return
  button.disabled = true
  try {
    const data = await resumeBrowser(post)
    if (data) {
      message.textContent = ''
      openLibrary(data)
    }
  } catch {
    message.textContent = 'Use your passkey to sign in again.'
  } finally {
    button.disabled = false
  }
}
resume()
window.addEventListener('pageshow', event => { if (event.persisted) resume() })

button.onclick = async () => {
  button.disabled = true
  remember.disabled = true
  message.textContent = 'Follow the passkey prompt on your device.'
  try {
    const action = enrolled ? 'unlock' : 'register'
    const optionsJSON = await post('begin', { action, setup })
    const { startAuthentication, startRegistration } = window.SimpleWebAuthnBrowser
    const credential = await (enrolled ? startAuthentication : startRegistration)({ optionsJSON })
    let browser
    if (enrolled && remember.checked) {
      try { browser = await prepareBrowser() } catch {
        throw new Error('This browser couldn’t save a sign-in key. Uncheck the box to unlock for this visit.')
      }
    }
    const result = await post('finish', { challenge: optionsJSON.challenge, credential, remember: browser })
    if (result.registered) {
      setup = null
      enrolled = true
      showGate()
      message.textContent = 'Passkey saved. Unlock to open your library.'
    } else {
      message.textContent = ''
      openLibrary(result)
    }
  } catch (error) {
    message.textContent = error.name === 'NotAllowedError'
      ? 'The passkey prompt was cancelled or timed out. You can try again.'
      : error instanceof TypeError ? 'Couldn’t reach Inner Sanctum on this Mac.' : error.message
  } finally {
    remember.disabled = false
    button.disabled = false
  }
}

function element(tag, text = '') {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS(svg.namespaceURI, 'use')
  use.setAttribute('href', `#${name}`)
  svg.append(use)
  return svg
}

function openLibrary(data) {
  gate.hidden = true
  remember.checked = false
  document.body.append($('#library').content.cloneNode(true))
  placeEmblem()
  $('#cloud-dashboard').href = 'https://dash.cloudflare.com/'
  const input = $('.library-tools input[type=search]')
  const libraryLabel = input.getAttribute('aria-label')
  const dialog = $('#preview')
  const views = document.querySelectorAll('[data-view]')
  const projects = new Map(data.projects.map(project => [project.alias, project]))
  const moves = new Map(data.moves)
  const currentAlias = alias => moves.get(alias) ?? alias
  data.assets = data.projects.flatMap(project => project.assets)
  let view = 'projects'
  const images = new Map()
  const urls = new Set()
  const { grant, idle, remembered } = data
  let lastActivity = Date.now()
  let reported = lastActivity
  const events = new AbortController()
  const channel = window.BroadcastChannel && new BroadcastChannel('inner-sanctum-lock')
  if (channel) channel.onmessage = event => {
    if (remembered || event.data === 'all') lock('elsewhere')
  }
  $('#sign-in-policy').textContent = remembered
    ? 'Signed in on this browser until you lock it.'
    : 'This tab locks after 15 minutes of inactivity.'

  async function request(route, fields = {}, signal = events.signal) {
    const closing = ['/lock', '/lock-all', '/close'].includes(route)
    const checking = route === '/active' || route === '/check'
    const watching = checking && (review.connection() || gather.connection())
    // A rescan replaces IDs across the entire session. Keep watching for its
    // result when the initiating panel goes away. Lock still cancels it.
    const rescan = route === '/library' && fields.refresh === true
    if (rescan) universe.scanning()
    let response
    try {
      response = await fetch(route, {
        method: 'POST', credentials: 'omit', redirect: 'error', headers: {
          'Content-Type': 'application/json',
          ...(route === '/photo-progress' && { 'X-Workspace-Grant': grant }),
        },
        body: JSON.stringify({ ...fields, ...(checking && review.watchingMac() && { review: true }), grant }), keepalive: closing,
        signal: closing ? undefined : rescan ? events.signal : AbortSignal.any([events.signal, signal]),
      })
      if (!closing && response.status === 403) lock('expired')
      if (checking && response.ok && !events.signal.aborted) {
        if (response.headers.has('X-Library-Checked')) {
          const stamp = Number(response.headers.get('X-Library-Checked'))
          explorer.inventoryChecked(stamp)
          review.inventoryChecked(stamp, response.headers.get('X-Review-Links'))
        }
        if (watching && response.headers.has('X-Photos-Connection') && response.headers.get('X-Photos-Connection') !== watching) {
          review.disconnected(watching)
          gather.disconnected(watching)
        }
      }
      return response
    } finally {
      // Passive views never ask the map to fetch covers.
      if (route === '/library' && !['locations', 'images'].includes(fields.view) && !events.signal.aborted && (rescan || response?.ok && !signal.aborted)) {
        universe.index(response?.ok ? response.headers.get('X-Library-Checked') : null, rescan)
        if (rescan) explorer.rescanned()
      }
    }
  }

  // Check for remote revocation even in a quiet tab. Only remembered
  // browsers can renew without activity or resume after a server restart.
  const timer = setInterval(() => {
    const now = Date.now()
    if (!remembered && now - lastActivity >= idle) return lock()
    if (now - reported >= 30_000) {
      const route = remembered || lastActivity > reported ? '/active' : '/check'
      reported = now
      request(route).catch(() => {}) // A disconnected Mac still locks ordinary sessions locally.
    }
  }, 1000)
  function lock(mode = 'manual') {
    if (events.signal.aborted) return
    const forget = mode === 'all' || (mode === 'manual' && remembered)
    if (forget) channel?.postMessage(mode)
    channel?.close()
    clearInterval(timer)
    events.abort()
    const route = { all: '/lock-all', manual: '/lock', leave: '/close' }[mode]
    if (route) request(route).then(response => {
      if (!response.ok) throw new Error()
    }).catch(() => {
      if (forget) message.textContent = 'Couldn’t confirm the lock on the Mac. Sign back in and use Lock all browsers.'
    })
    if (forget && remembered) forgetBrowser().catch(() => {
      message.textContent = 'Couldn’t clear this browser’s key. Clear site data before leaving this profile.'
    })
    clearPreview()
    dialog.close()
    $('#editor').close()
    for (const url of urls) URL.revokeObjectURL(url)
    images.clear()
    $('#workspace').remove()
    gate.hidden = false
    placeEmblem()
    if (mode === 'leave') return
    if (mode === 'expired' && remembered) return resume()
    history.replaceState(null, '', '/')
    button.focus()
  }
  for (const name of ['pointerdown', 'keydown', 'scroll', 'visibilitychange']) {
    document.addEventListener(name, () => {
      if (!remembered && Date.now() - lastActivity >= idle) lock()
      else if (name === 'visibilitychange' && !document.hidden) request('/check').catch(() => {})
      else if (name !== 'visibilitychange') lastActivity = Date.now()
    }, { signal: events.signal, capture: true })
  }
  window.addEventListener('pagehide', () => lock('leave'), { signal: events.signal })
  $('#relock').onclick = () => lock()
  $('#lock-all').onclick = () => {
    if (confirm('Forget saved sign-ins and lock all Inner Sanctum browsers? Your passkeys will stay registered.')) lock('all')
  }
  $('#preview button').onclick = () => dialog.close()

  async function preview(asset, signal) {
    const response = await request('/preview', { id: asset.id }, signal)
    if (!response.ok) throw new Error('Preview unavailable')
    const blob = await response.blob()
    if (signal.aborted || events.signal.aborted) throw new Error('Closed')
    if (asset.type.startsWith('text/')) return blob.text()
    const url = URL.createObjectURL(blob)
    urls.add(url)
    return url
  }

  function image(asset) {
    if (!images.has(asset.id)) {
      images.set(asset.id, preview(asset, events.signal).catch(error => {
        images.delete(asset.id)
        throw error
      }))
    }
    return images.get(asset.id)
  }

  function artwork(asset, onFallback, alias) {
    const box = element('span')
    box.className = 'art'
    if (asset.type.startsWith('image/')) {
      if (asset.type === 'image/png') box.classList.add('icon')
      const img = element('img')
      img.alt = ''
      img.onload = () => img.classList.toggle('wide', img.naturalWidth > 1.5 * img.naturalHeight)
      img.onerror = () => {
        if (!asset.fallback || events.signal.aborted) return box.replaceChildren('Image unavailable')
        onFallback?.(asset.fallback)
        box.replaceWith(artwork(asset.fallback, undefined, alias))
      }
      box.append(img)
      image(asset).then(url => universe.paint(img, alias, url), img.onerror)
    } else {
      box.classList.add('symbol')
      box.append(icon(asset.type.startsWith('video/') ? 'play' : 'book'))
    }
    return box
  }

  const detail = $('#detail')
  let current
  function clearPreview() {
    current?.abort()
    const video = detail.querySelector('video')
    if (video) {
      video.pause()
      URL.revokeObjectURL(video.src)
      urls.delete(video.src)
      video.removeAttribute('src')
      video.load()
    }
    detail.replaceChildren()
  }
  dialog.onclose = () => { if (!dialog.open) clearPreview() }

  function showGuide(text) {
    // Keep the plain-text source available without making readers scroll
    // past a long list of references before they reach the first paragraph.
    const header = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(text)
    if (header) {
      const metadata = element('details')
      metadata.append(element('summary', 'Sources and metadata'), element('div', header[0]))
      detail.append(metadata)
    }
    const body = element('pre', header ? text.slice(header[0].length).trimStart() : text)
    if (header) body.className = 'guide-body'
    detail.append(body)
  }

  async function show(item) {
    landing.guide(item)
    clearPreview()
    current = new AbortController()
    const { signal } = current
    $('#detail-title').textContent = item.name
    detail.append(element('code', item.path))
    dialog.showModal()
    detail.scrollTop = 0
    if (item.local) {
      const preview = files.preview(item, detail, signal)
      universe.inspect(item, signal)
      return preview
    }
    if (item.text !== undefined) return showGuide(item.text)
    const status = element('p', 'Loading preview…')
    status.role = 'status'
    detail.append(status)
    try {
      const picture = item.type.startsWith('image/')
      const result = await (picture ? image(item) : preview(item, signal))
      if (signal.aborted) return
      if (item.type.startsWith('text/')) return status.replaceWith(element('pre', result))
      const media = element(picture ? 'img' : 'video')
      media.setAttribute('aria-label', item.name)
      media.onerror = () => media.replaceWith(element('p', 'This browser could not display the file.'))
      if (picture) media.alt = item.name
      else {
        media.playsInline = true
        media.controls = true
        media.disablePictureInPicture = true
        media.disableRemotePlayback = true
      }
      media.src = result
      status.replaceWith(media)
    } catch {
      status.textContent = 'Preview unavailable. Check that the original file is on this Mac.'
    }
  }

  function projectLink(project) {
    const link = element('a')
    link.href = `#project=${project.alias}`
    return link
  }

  function projectCard(project) {
    const wrapper = element('div')
    wrapper.className = 'project-card'
    const tile = projectLink(project)
    tile.className = 'tile'
    const title = element('strong', project.name)
    title.id = `card-${project.alias}`
    tile.append(artwork(project.poster, undefined, project.alias), title)
    wrapper.append(tile)
    if (files) {
      const link = files.assetLink(project)
      link.setAttribute('aria-describedby', title.id)
      wrapper.append(link)
    }
    return wrapper
  }

  function card(asset) {
    const tile = element('button')
    tile.className = 'tile'
    const format = asset.path.split('.').at(-1).toUpperCase()
    const caption = element('span')
    caption.className = 'caption'
    caption.append(element('strong', asset.name), element('small', format))
    tile.append(artwork(asset), caption)
    tile.onclick = () => show(asset)
    if (view === 'assets') tile.append(element('small', projects.get(asset.alias).name))
    return tile
  }

  function row(item) {
    const link = item.path ? element('button') : projectLink(item)
    if (item.path) link.onclick = () => show(item)
    link.append(element('strong', item.name), element('span', item.path ?? item.address),
      element('small', item.path ? 'Markdown' : item.date), icon('right'))
    const li = element('li')
    li.append(link)
    return li
  }

  const scope = {
    projects: 'Open a poster for project details, or select the count beside its title to browse media assets or files.',
    areas: 'Interests and research you’ve added. Pause an area to put it aside.',
    assets: 'Selected artwork and videos from the original project folders.',
    files: 'Pinned workspace and project guides. Personal folders haven’t been indexed.',
  }
  const chat = bindChat({ request, element, signal: events.signal, projects, macFiles: data.macFiles })
  const dashboard = bindSystems({ data, request, element, signal: events.signal, research: () => ({ desk, tasks }) })
  const connections = bindConnections({ data, projects, element, icon, show, projectLink, request, dashboard, signal: events.signal })
  const files = data.macFiles && bindFiles({ data, projects, request, element, icon, show, input,
    row, signal: events.signal, discuss: chat.discuss, locate: item => explorer.locate(item),
    reviewImage: item => review.forImage(item) })
  if (!files) scope.projects = 'Open a poster for project details, guides and the last recorded update.'
  const cloud = data.cloudflare && bindCloudflare({ request, element, signal: events.signal, dashboard })
  const photos = data.photos && bindPhotos({ request, element, icon, signal: events.signal })
  const controls = { element, icon, signal: events.signal }
  const knowledge = bindKnowledge({ ...controls, request, available: data.knowledge })
  const universe = bindUniverse({ ...controls, projects, data, request, show })
  const sharedPhotos = { ...controls, sample: data.photoSample, request, image, viewer: bindPhotoViewer(controls) }
  const sample = bindPhotoSample(sharedPhotos)
  const review = bindPhotoReview({ ...controls, request, projects, mac: !!files, synology: photos?.gather,
    locate: (item, selection) => explorer.locate(item, selection), prepareAura: data.aura ? prepareAura : undefined })
  const gather = bindPhotoGather({ ...sharedPhotos, synology: photos?.gather, reviewImage: review.forImage })
  const tasks = data.tasks && bindTasks({ projects, request, element, icon, signal: events.signal, onRefresh: dashboard.refreshResearch })
  const finance = data.finance && bindFinance({ ...controls, request,
    visit(destination, from) {
      // Browser Back and Forward can revisit a named section. Keep all
      // financial inputs, dates, filters and account choices out of history.
      if (from && from !== destination) {
        const source = from === 'summary' ? '#finance' : `#finance=${from}`
        if (location.hash !== source) history.replaceState(null, '', source)
      }
      const hash = destination ? `#finance=${destination}` : '#finance'
      if (location.hash !== hash) history.pushState(null, '', hash)
    },
    editorURL: location.hostname === 'localhost' ? 'http://127.0.0.1:3077/'
      : tailnet && location.hostname.endsWith('.ts.net') ? `https://${location.hostname}:8767/` : undefined })
  $('#open-finance').hidden = !finance
  const briefs = data.briefs.map(brief => ({
    ...brief, guide: data.files.find(file => file.path === brief.path),
  })).filter(item => item.guide)
  function openLibrary(key) {
    const hash = `#${key}`
    if (location.hash !== hash) history.pushState(null, '', hash)
    navigate()
  }
  const desk = bindDesk({
    guides: new Map(briefs.filter(b => b.interest).map(b => [b.interest.toLowerCase(), b.guide])), show,
    initial: data.settings, suggestions: data.suggestions, projects, currentAlias, request, element, icon, signal: events.signal,
    render() {
      if ($('#planner').hidden) render()
      else planner.draw()
    },
    read(id) { planner.read(id) },
    showAreas(id) {
      input.value = ''
      openLibrary('areas')
      if (id) document.getElementById(`area-${id}`)?.focus()
    },
  })
  const planner = bindPlanning({ data, projects, desk, tasks, request, element, signal: events.signal })
  if (data.trending) bindTrending({ ...controls, request })
  const explorer = bindExplorer({ ...controls, data, projects, planner, files, tasks, request, artwork, show, universe, gather,
    homeSection: target => landing.jumpTo(target), reviewImage: review.forImage })
  const landing = bindHome({ ...controls, request, data, briefs, desk, planner, review, image, show, enterMap: explorer.enter, universe, dashboard, finance })
  bindLake(film, events.signal)
  const phoneSearch = matchMedia('(max-width: 440px)')
  function searchHint() {
    const hint = {
      projects: location.hash === '#projects' ? 'Search projects and briefs' : '',
      areas: 'Search areas',
      assets: 'Search media assets',
      files: files ? 'Search file names and paths' : 'Search guides',
    }[view]
    input.placeholder = hint || (phoneSearch.matches ? 'Search' : 'Search dashboard')
    input.setAttribute('aria-label', hint || libraryLabel)
  }
  phoneSearch.addEventListener('change', searchHint, { signal: events.signal })
  function render() {
    const filter = input.value.trim().toLowerCase()
    const list = $('#results')
    const cards = $('#cards')
    list.replaceChildren()
    cards.replaceChildren()
    $('#scope').textContent = scope[view]
    if (files) files.render(view)
    const projectsOnly = location.hash === '#projects'
    $('#collection').classList.toggle('at-home', view === 'projects' && !projectsOnly)
    if (view === 'projects' && !projectsOnly) $('#home-link').setAttribute('aria-current', 'page')
    else $('#home-link').removeAttribute('aria-current')
    searchHint()
    $('.library-title h1').textContent = projectsOnly ? 'Projects' : ({ files: 'Files', assets: 'Media assets', areas: 'Areas' })[view] ?? 'Library'
    const homeMatches = landing.searchHome(view === 'projects' && !projectsOnly ? filter : '')
    const areas = desk.render(view, filter, projectsOnly)
    const home = !$('#collection').hidden && !$('#desk').hidden
    landing.render(home, projectsOnly, filter)
    dashboard.show(home)
    if (!$('#collection').hidden) landing.location(home ? '' : filter && view === 'projects' && !projectsOnly
      ? 'Search results' : $('.library-title h1').textContent)
    planner.home(home)
    if (tasks) tasks.home(home)
    if (cloud) cloud.show(home)
    if (photos) photos.home(home && !$('#photos-row').hidden)
    for (const tab of views) {
      const key = tab.dataset.view
      if (files && (key === 'files' || key === 'assets')) {
        tab.setAttribute('aria-pressed', String(key === view))
        continue
      }
      const matches = key === 'areas' ? areas : data[key].filter(item => {
        const terms = [item.name, item.path, item.text, item.alias, item.address, item.summary,
          item.source, item.guidance, item.note, item.kind, item.date, item.type]
        if (item.id) terms.push(projects.get(item.alias).name)
        if (item.links) terms.push(...item.links, item.socket, ...item.locations)
        if (item.components) {
          terms.push(...connections.terms(item))
          for (const file of data.files) if (file.alias === item.alias) terms.push(file.name, file.path)
        }
        if (item.poster) terms.push(item.poster.name, item.poster.path)
        for (const asset of item.assets ?? []) terms.push(asset.name, asset.path)
        return terms.join(' ').toLowerCase().includes(filter)
      })
      tab.querySelector('span').textContent = matches.length
      const selected = key === view && (key !== 'projects' || projectsOnly)
      tab.setAttribute('aria-pressed', String(selected))
      if (key !== view || view === 'areas') continue
      for (const item of matches) {
        if (item.poster) cards.append(projectCard(item))
        else if (view === 'assets') cards.append(card(item))
        else list.append(row(item))
      }
      if (view === 'projects' && !matches.length) $('#scope').textContent = ''
      if (!matches.length && !homeMatches && $('#project-briefs').hidden) {
        if (view === 'projects' && !projectsOnly && filter) {
          $('#scope').textContent = filter.length < 2 ? 'Type at least two characters to find destinations and guides.'
            : 'No matching destinations, projects or guides. Try a shorter name.'
        } else {
          const label = view === 'assets' ? 'media assets' : view
          list.append(element('li', `No ${label} match your search.`))
        }
      }
    }
  }

  function openProject(project) {
    connections.forProject(project)
    $('#project-review').onclick = () => review.forProject(project.alias)
    $('#project-map').href = `#explore=${project.alias}`
    universe.describe(project)
    $('#project-chat').onclick = () => chat.discuss(project.alias)
    if (files) files.forProject(project)
    else {
      $('#project-library').hidden = false
      $('#project-files').hidden = $('#project-assets').hidden = $('#project-chat').hidden = true
    }
    $('#related-areas').textContent = desk.related(project.alias)
    $('#project-kind').textContent = project.kind
    $('#project-title').textContent = project.name
    $('#summary').textContent = project.summary
    $('#source').textContent = project.source
    $('#guidance').textContent = project.guidance
    $('#guide-paths').hidden = !project.locations.length
    $('#guide-paths').open = false
    $('#guide-paths div').replaceChildren(...project.locations.map(path => element('code', path)))
    $('#date').textContent = project.date ?? 'Undated'
    $('#note').textContent = project.note ?? 'No status recorded.'
    const links = $('#links')
    links.replaceChildren()
    for (const url of project.links) {
      const link = element('a', url.slice(8).replace(/\/$/, ''))
      link.href = url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.append(icon('out'))
      links.append(link)
    }
    if (project.socket) links.append(element('code', project.socket))
    if (!project.links.length && !project.socket) {
      const film = project.assets.find(asset => asset.type.startsWith('video/'))
      if (film) {
        const watch = element('button', `Watch ${film.name.toLowerCase()}`)
        watch.prepend(icon('play'))
        watch.onclick = () => show(film)
        links.append(watch)
      }
    }
    for (const guide of data.files) {
      if (guide.alias !== project.alias) continue
      const open = element('button', guide.name)
      open.prepend(icon('book'))
      open.onclick = () => show(guide)
      links.append(open)
    }
    const cover = $('#cover')
    cover.hidden = !project.poster
    if (project.poster) {
      const select = asset => {
        if (cover.firstChild !== art) return
        cover.dataset.original = asset.name
        cover.setAttribute('aria-label', `View ${universe.cover(project.alias)?.name ?? asset.name}`)
        cover.onclick = () => show(universe.cover(project.alias) ?? asset)
      }
      const art = artwork(project.poster, select, project.alias)
      cover.replaceChildren(art)
      select(project.poster)
    }
    $('#gallery').hidden = !project.assets.length
    $('#asset-list').replaceChildren(...project.assets.map(card))
  }

  function navigate(event) {
    landing.close()
    universe.close()
    if (dialog.open) dialog.close()
    if ($('#editor').open) $('#editor').close()
    chat.closePicker()
    const bookmark = location.hash.match(/^#(project|files|assets|explore)=([a-z0-9-]+)(\/(?:progress|sources|locations))?$/)
    if (bookmark && moves.has(bookmark[2])) {
      history.replaceState(history.state, '', `#${bookmark[1]}=${currentAlias(bookmark[2])}${bookmark[3] ?? ''}`)
    }
    const chatting = location.hash === '#chat'
    const taskBoard = !!tasks && location.hash === '#tasks'
    const finances = finance && location.hash.match(financeHash)
    const synology = !!photos && ['#photos', '#photos=shared', '#nas'].includes(location.hash)
    const sampling = location.hash === '#photos=sample'
    const gathering = location.hash === '#photos=gather'
    const reviewing = location.hash === '#photos=review'
    const planning = location.hash.match(plannerHash)?.[1]
    const system = location.hash.match(systemsHash)?.[1]
    const params = new URLSearchParams(location.hash.slice(1))
    const section = location.hash.match(libraryHash)
    const exploring = connectionHash.test(location.hash)
    const graph = location.hash === '#knowledge'
    const map = location.hash.match(exploreHash)
    const project = !exploring && projects.get(params.get('project'))
    $('#collection').hidden = !!project || chatting || exploring || graph || !!map || taskBoard || !!finances || !!planning || synology || sampling || gathering || reviewing
    explorer.leave(map?.[2])
    knowledge.show(graph)
    sample.show(sampling)
    const fromReview = reviewing && event && new URL(event.oldURL).hash.startsWith('#project=') && $('#back').hash === '#photos=review'
    review.show(reviewing, desk.hasPhotos(), reviewing && gather.review(explorer.groupsFor), fromReview)
    gather.show(gathering, desk.hasPhotos())
    if (tasks) tasks.show(taskBoard)
    if (finance && !finances) finance.show(false)
    if (photos) {
      if ($('#collection').hidden) photos.home(false)
      photos.show(synology ? location.hash : '')
    }
    if ($('#collection').hidden) planner.home(false)
    if ($('#collection').hidden) dashboard.show(false)
    planner.show(planning, project)
    $('#project').hidden = !project
    $('#connections').hidden = !exploring
    if (exploring) connections.open(params.get('connection'), params.get('view'))
    else connections.leave()
    $('#chat').hidden = !chatting
    $('#open-chat').hidden = chatting
    if (!chatting) chat.leave()
    if (files && $('#collection').hidden) files.leave()
    if (cloud && $('#collection').hidden) cloud.show(false)
    if (map) explorer.open(map[1], map[2])
    if ($('#collection').hidden) {
      const title = document.querySelector('#workspace main > section:not([hidden]) h1')
      landing.location(finances ? 'Finance' : reviewing ? 'Photo review' : gathering ? 'Gather photos' : sampling ? 'Sample library' : project?.name || title?.textContent)
    }
    if (map) {
      explorer.focus()
    } else if (graph) {
      $('#knowledge-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (reviewing) {
      $('#review-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (gathering) {
      gather.focus()
      window.scrollTo(0, 0)
    } else if (sampling) {
      $('#sample-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (synology) {
      $('#photos-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (planning) {
      $('#planner-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (taskBoard) {
      $('#tasks-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (finances) {
      finance.show(true, finances[1])
    } else if (exploring) {
      $('#connections-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (chatting) {
      chat.open()
      $('#chat-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (project) {
      // Keep the original return link when Back revisits this history entry.
      const previous = history.state?.from ?? (event ? new URL(event.oldURL).hash : '')
      const from = connectionHash.test(previous) || libraryHash.test(previous) || plannerHash.test(previous) || exploreHash.test(previous) || previous === '#photos=review' ? previous : '#library'
      if (!history.state) history.replaceState({ from }, '')
      $('#back').href = from
      $('#back').replaceChildren(icon('arrow-left'), connectionHash.test(from) ? 'Connections' : from === '#notes' ? 'Quick notes' : plannerHash.test(from) ? 'Overview'
        : exploreHash.test(from) ? 'Project map' : from === '#photos=review' ? 'Photo review' : 'Library')
      openProject(project)
      $('#project-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else {
      if (section) {
        view = section[1]
        if (files) files.enter(view, projects.has(section[2]) ? section[2] : '')
      } else if (!location.hash || system) {
        view = 'projects'
        if (system) input.value = ''
      }
      render()
      if (!section) $('.library-title h1').focus({ preventScroll: true })
      // Don't carry the passkey screen's scroll offset into Home. Leave
      // browser history navigation free to restore its own position.
      if (section || !event) window.scrollTo(0, 0)
      if (system === 'house') landing.house()
      else if (system) dashboard.open(system)
    }
    landing.visit(location.hash)
  }
  $('#go-home').onclick = $('#home-link').onclick = $('#trail a').onclick = event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    if (location.hash) history.pushState(null, '', '/')
    input.value = ''
    view = 'projects'
    if (files) files.home()
    if (tasks) tasks.reset()
    planner.reset()
    if (cloud) cloud.reset()
    connections.reset()
    navigate()
  }
  for (const tab of views) tab.onclick = () => openLibrary(tab.dataset.view)
  input.oninput = render
  window.addEventListener('hashchange', navigate, { signal: events.signal })
  navigate()
}
