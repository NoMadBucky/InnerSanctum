import { bindChat } from './chat.js'
import { bindCloudflare } from './cloudflare.js'
import { bindConnections } from './connections.js'
import { bindDesk } from './desk.js'
import { bindFiles } from './files.js'
import { bindPlanning } from './planning.js'
import { bindTasks } from './tasks.js'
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
  }).catch(() => {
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
film.onplaying = () => { film.hidden = false }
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
const connectionHash = /^#(?:connections|connection=[\w-]+)$/
const libraryHash = /^#(projects|areas|files|assets)(?:=([a-z0-9-]+))?$/
const plannerHash = /^#(overview|reading|ahead|review|account)$/
if (location.hash && !connectionHash.test(location.hash) && !libraryHash.test(location.hash) && !plannerHash.test(location.hash)
    && !/^#(?:project=[a-z0-9-]+|chat|tasks)$/.test(location.hash)) {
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
  const input = $('#collection input[type=search]')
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
    const response = await fetch(route, {
      method: 'POST', credentials: 'omit', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, grant }), keepalive: closing,
      signal: closing ? undefined : AbortSignal.any([events.signal, signal]),
    })
    if (!closing && response.status === 403) lock('expired')
    return response
  }

  // Home feeds work on a remembered sign-in. Private files, tasks, plans,
  // saved reading and Cloudflare credential changes need a verified tab.
  async function verifyTab() {
    const start = await request('/library/begin')
    if (!start.ok) throw new Error()
    const optionsJSON = await start.json()
    events.signal.throwIfAborted()
    const credential = await window.SimpleWebAuthnBrowser.startAuthentication({ optionsJSON })
    const response = await request('/library/verify', { challenge: optionsJSON.challenge, credential })
    if (!response.ok) throw new Error()
    events.signal.throwIfAborted()
    data.verified = true
    planner.ensure()
    if (!$('#collection').hidden) render()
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

  function artwork(asset, onFallback) {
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
        box.replaceWith(artwork(asset.fallback))
      }
      box.append(img)
      image(asset).then(url => { img.src = url }, img.onerror)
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
  dialog.onclose = clearPreview

  async function show(item) {
    clearPreview()
    current = new AbortController()
    const { signal } = current
    $('#detail-title').textContent = item.name
    detail.append(element('code', item.path))
    dialog.showModal()
    detail.scrollTop = 0
    if (item.local) return files.preview(item, detail, signal)
    if (item.text !== undefined) return detail.append(element('pre', item.text))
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
    tile.append(artwork(project.poster), title)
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
    projects: 'Open a poster for project details, or select the count beside its title to browse assets or files.',
    areas: 'Interests and research you’ve added. Pause an area to put it aside.',
    assets: 'Selected artwork and videos from the original project folders.',
    files: 'Pinned workspace and project guides. Personal folders haven’t been indexed.',
  }
  const chat = bindChat({ request, element, signal: events.signal, projects, macFiles: data.macFiles })
  const connections = bindConnections({ data, projects, element, icon, show, projectLink, request })
  const files = data.macFiles && bindFiles({ data, projects, request, element, icon, show, input,
    row, signal: events.signal, discuss: chat.discuss, verifyTab })
  if (!files) scope.projects = 'Open a poster for project details, guides and the last recorded update.'
  const cloud = data.cloudflare && bindCloudflare({ data, request, element, verifyTab, signal: events.signal })
  const tasks = data.tasks && bindTasks({ data, projects, request, element, icon, verifyTab, signal: events.signal })
  const desk = bindDesk({
    initial: data.settings, suggestions: data.suggestions, projects, currentAlias, request, element, icon, signal: events.signal,
    render() {
      if ($('#planner').hidden) render()
      else planner.draw()
    },
    read(id) { planner.read(id) },
    showAreas() {
      input.value = ''
      view = 'areas'
      if (!$('#planner').hidden) {
        location.hash = '#areas'
        return
      }
      if (files && location.hash !== '#areas') history.pushState(null, '', '#areas')
      render()
    },
  })
  const planner = bindPlanning({ data, projects, desk, tasks, request, element, verifyTab, signal: events.signal })
  function render() {
    const filter = input.value.trim().toLowerCase()
    const list = $('#results')
    const cards = $('#cards')
    list.replaceChildren()
    cards.replaceChildren()
    $('#scope').textContent = scope[view]
    if (files) files.render(view)
    const projectsOnly = files && location.hash === '#projects'
    const areas = desk.render(view, filter, projectsOnly)
    planner.home(!$('#collection').hidden && !$('#desk').hidden)
    if (tasks) tasks.home(!$('#collection').hidden && !$('#desk').hidden)
    if (cloud) cloud.show(!$('#collection').hidden && !$('#desk').hidden)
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
      const selected = key === view && (key !== 'projects' || !files || projectsOnly)
      tab.setAttribute('aria-pressed', String(selected))
      if (key !== view || view === 'areas') continue
      for (const item of matches) {
        if (item.poster) cards.append(projectCard(item))
        else if (view === 'assets') cards.append(card(item))
        else list.append(row(item))
      }
      if (!matches.length) list.append(element('li', `No ${view} match your search.`))
    }
  }

  function openProject(project) {
    connections.forProject(project)
    $('#project-chat').onclick = () => chat.discuss(project.alias)
    if (files) files.forProject(project)
    $('#related-areas').textContent = desk.related(project.alias)
    $('#project-kind').textContent = project.kind
    $('#project-title').textContent = project.name
    $('#summary').textContent = project.summary
    $('#source').textContent = project.source
    $('#guidance').textContent = project.guidance
    $('#locations').hidden = !project.locations.length
    $('#locations').open = false
    $('#locations div').replaceChildren(...project.locations.map(path => element('code', path)))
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
        cover.setAttribute('aria-label', `View ${asset.name}`)
        cover.onclick = () => show(asset)
      }
      const art = artwork(project.poster, select)
      cover.replaceChildren(art)
      select(project.poster)
    }
    $('#gallery').hidden = !project.assets.length
    $('#asset-list').replaceChildren(...project.assets.map(card))
  }

  function navigate(event) {
    if (dialog.open) dialog.close()
    if ($('#editor').open) $('#editor').close()
    chat.closePicker()
    const bookmark = location.hash.match(/^#(project|files|assets)=([a-z0-9-]+)$/)
    if (bookmark && moves.has(bookmark[2])) {
      history.replaceState(history.state, '', `#${bookmark[1]}=${currentAlias(bookmark[2])}`)
    }
    const chatting = location.hash === '#chat'
    const taskBoard = !!tasks && location.hash === '#tasks'
    const planning = location.hash.match(plannerHash)?.[1]
    const params = new URLSearchParams(location.hash.slice(1))
    const section = location.hash.match(libraryHash)
    const exploring = connectionHash.test(location.hash)
    const project = !exploring && projects.get(params.get('project'))
    $('#collection').hidden = !!project || chatting || exploring || taskBoard || !!planning
    if (tasks) tasks.show(taskBoard)
    if ($('#collection').hidden) planner.home(false)
    planner.show(planning, project)
    $('#project').hidden = !project
    $('#connections').hidden = !exploring
    $('#chat').hidden = !chatting
    $('#open-chat').hidden = chatting
    if (!chatting) chat.leave()
    if (files && $('#collection').hidden) files.leave()
    if (cloud && $('#collection').hidden) cloud.show(false)
    if (planning) {
      $('#planner-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (taskBoard) {
      $('#tasks-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (exploring) {
      connections.open(params.get('connection'))
      $('#connections-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (chatting) {
      chat.open()
      $('#chat-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (project) {
      // Keep the original return link when Back revisits this history entry.
      const previous = history.state?.from ?? (event ? new URL(event.oldURL).hash : '')
      const from = connectionHash.test(previous) || libraryHash.test(previous) || plannerHash.test(previous) ? previous : '#library'
      if (!history.state) history.replaceState({ from }, '')
      $('#back').href = from
      $('#back').replaceChildren(icon('arrow-left'), connectionHash.test(from) ? 'Connections' : plannerHash.test(from) ? 'Overview' : 'Library')
      openProject(project)
      $('#project-title').focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else {
      if (files && section) {
        view = section[1]
        files.enter(view, projects.has(section[2]) ? section[2] : '')
      } else if (!location.hash && files) {
        view = 'projects'
      }
      render()
      if (files && section) window.scrollTo(0, 0)
      else input.focus({ preventScroll: true })
    }
  }
  $('#go-home').onclick = event => {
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
    $('.library-title h1').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  for (const tab of views) {
    tab.onclick = () => {
      const next = tab.dataset.view
      if (files && location.hash !== `#${next}`) location.hash = `#${next}`
      else {
        view = next
        render()
      }
    }
  }
  input.oninput = render
  window.addEventListener('hashchange', navigate, { signal: events.signal })
  navigate()
}
