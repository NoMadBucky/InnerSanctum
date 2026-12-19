const el = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const player = document.querySelector('video')
const versions = dialog.querySelector('select')
const search = document.querySelector('input')
const pages = el('pages')
const featured = el('featured')
const sort = el('sort')
const order = el('order')
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
let listing, selection, hls, offset = 0, size = 0, query = ''
let direction = 'asc', seed, rollover

function unload() {
  hls?.destroy()
  hls = null
  player.removeAttribute('src')
  player.load()
}

function stop() {
  selection?.abort()
  player.hidden = true
  player.removeAttribute('poster')
  unload()
  versions.hidden = true
  versions.replaceChildren()
}

function leave() {
  clearInterval(heartbeat)
  document.removeEventListener('visibilitychange', resume)
  listing?.abort()
  clearFeature()
  stop()
  dialog.close()
  search.value = ''
  search.form.hidden = true
  el('sorting').hidden = true
  el('exit').hidden = true
  for (const id of ['title', 'info', 'summary', 'playback']) el(id).textContent = ''
  el('titles').replaceChildren()
  pages.hidden = true
  el('status').textContent = 'Reopen the TV in your lounge to watch movies.'
}

el('exit').onclick = async () => {
  el('exit').disabled = true
  try {
    const response = await fetch('/exit', { method: 'POST', headers: { 'X-Subkey': 'exit' }, signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error()
    leave()
    el('status').textContent = 'Movies closed. To sign out of Subkey too, return to the lounge.'
  } catch {
    el('exit').disabled = false
    el('status').textContent = 'Couldn’t sign out of Movies. Try again or sign out in the lounge.'
  }
}

async function read(path, signal) {
  const response = await fetch(path, { signal, cache: 'no-store' })
  if (response.status === 403) leave()
  if (!response.ok) throw new Error()
  return response.json()
}

async function show(movie) {
  stop()
  const { signal } = selection = new AbortController()
  el('title').textContent = movie.title
  el('summary').textContent = el('info').textContent = ''
  el('playback').textContent = 'Opening movie…'
  dialog.showModal()
  try {
    const info = await read(`/movie/${movie.id}`, signal)
    if (signal.aborted) return
    const minutes = info.duration && Math.max(1, Math.round(info.duration / 60_000))
    el('info').textContent = [released(movie) || info.year, minutes && `${minutes} min`,
      rating(movie, 'audience'), rating(movie, 'critic')].filter(Boolean).join(' · ')
    el('summary').textContent = info.summary ?? ''
    for (const version of info.versions) {
      version.parts.forEach((part, i) => {
        const label = [version.label, version.parts.length > 1 && `Part ${i + 1}`].filter(Boolean).join(' · ')
        const original = new Option(`Original · ${label}`, `/play/${movie.id}/${part}`)
        const web = new Option(`Web playback · ${label}`, `/stream/${movie.id}/${part}/start.m3u8`)
        versions.append(...(version.direct ? [original, web] : [web, original]))
      })
    }
    if (!versions.length) throw new Error()
    versions.hidden = false
    player.hidden = false
    if (movie.cover) player.poster = `/cover/${movie.id}`
    versions.onchange()
  } catch {
    if (!signal.aborted) el('playback').textContent = 'This movie is unavailable. Try another title.'
  }
}

player.onerror = () => {
  if (!player.hidden) el('playback').textContent = versions.value.startsWith('/play/') ?
    'This file didn’t play. Choose Web playback to convert it for your browser.' :
    'Web playback is unavailable. Try the original file or another version.'
}
versions.onchange = async () => {
  unload()
  const path = versions.value
  el('playback').textContent = ''
  if (path.startsWith('/play/') || player.canPlayType('application/vnd.apple.mpegurl')) {
    player.src = path
    return
  }
  // Only fetch the local HLS client when the browser needs it.
  try {
    const { default: Hls } = await import('/hls.mjs')
    if (path !== versions.value) return
    if (!Hls.isSupported()) throw new Error()
    hls = new Hls({ enableWorker: false })
    hls.on(Hls.Events.ERROR, (_event, error) => { if (error.fatal) player.onerror() })
    hls.loadSource(path)
    hls.attachMedia(player)
  } catch { if (path === versions.value) player.onerror() }
}
dialog.onclose = stop

function released(movie) {
  return movie.release?.length === 10 ? dates.format(new Date(movie.release)) : movie.year
}

function rating(movie, field) {
  const label = field === 'critic' ? 'Critics' : 'Audience'
  return movie[field] == null ? '' : `${label} ${movie[field].toFixed(1)}/10`
}

function caption(movie) {
  if (sort.value === 'release') return released(movie) ?? 'Release unknown'
  const score = ['audience', 'critic'].includes(sort.value) && (rating(movie, sort.value) || 'Not rated')
  return [movie.year, score].filter(Boolean).join(' · ')
}

function artwork(movie) {
  const cover = document.createElement('span')
  cover.className = 'cover'
  cover.setAttribute('aria-hidden', 'true')
  if (movie.cover) {
    const image = new Image()
    image.loading = 'lazy'
    image.alt = ''
    image.onerror = () => image.remove()
    image.src = `/cover/${movie.id}`
    cover.append(image)
  }
  return cover
}

function clearFeature() {
  clearTimeout(rollover)
  featured.hidden = true
  featured.onclick = null
  featured.replaceChildren()
}

function feature(pick, signal) {
  if (!pick) return clearFeature()
  const { movie, until } = pick
  const text = document.createElement('span')
  const label = document.createElement('small')
  label.textContent = 'Movie of the day'
  text.append(label, movie.title)
  featured.replaceChildren(artwork(movie), text)
  featured.onclick = () => show(movie)
  featured.hidden = false
  // Refresh just the feature, without interrupting playback or scrolling.
  clearTimeout(rollover)
  const delay = until - Date.now() + 1000
  rollover = setTimeout(async () => {
    try {
      const data = await read('/catalog', signal)
      if (!signal.aborted) feature(data.featured, signal)
    } catch { if (!signal.aborted) clearFeature() }
  }, delay > 0 ? delay : 60_000)
}

function setOrder() {
  const asc = direction === 'asc'
  if (sort.value === 'random') {
    seed = crypto.randomUUID()
    order.textContent = 'Shuffle again'
    order.removeAttribute('aria-label')
    return
  }
  const labels = sort.value === 'name' ? ['A–Z', 'Z–A'] :
    sort.value === 'release' ? ['Oldest', 'Newest'] : ['Lowest', 'Highest']
  order.textContent = labels[asc ? 0 : 1] + (asc ? ' ↑' : ' ↓')
  order.setAttribute('aria-label', `${order.textContent} · Switch to ${labels[asc ? 1 : 0]}`)
}

async function list(start) {
  listing?.abort()
  const { signal } = listing = new AbortController()
  if (start || query) clearFeature()
  pages.hidden = true
  el('titles').replaceChildren()
  el('status').textContent = 'Checking the shelves…'
  window.scrollTo(0, 0)
  try {
    const params = new URLSearchParams({ start, q: query, sort: sort.value, direction })
    if (sort.value === 'random') params.set('seed', seed)
    const data = await read(`/catalog?${params}`, signal)
    if (signal.aborted) return
    offset = start
    size = data.pageSize
    el('status').textContent = data.total ? `${start + 1}–${Math.min(start + size, data.total)} of ${data.total.toLocaleString()}` :
      query ? 'No matching movies. Try another title.' : 'No movies available.'
    feature(data.featured, signal)
    for (const movie of data.movies) {
      const button = document.createElement('button')
      const details = document.createElement('small')
      details.textContent = caption(movie)
      button.append(artwork(movie), movie.title, details)
      button.onclick = () => show(movie)
      el('titles').append(button)
    }
    el('back').disabled = !start
    el('next').disabled = start + size >= data.total
    pages.hidden = !start && el('next').disabled
  } catch {
    if (!signal.aborted) {
      clearFeature()
      el('status').textContent = 'The library is unavailable. Try again later.'
    }
  }
}

document.querySelector('[role=search]').onsubmit = event => {
  event.preventDefault()
  query = search.value.trim()
  list(0)
}
search.oninput = () => { if (query && !search.value) { query = ''; list(0) } }
sort.onchange = () => {
  direction = sort.value === 'name' ? 'asc' : 'desc'
  setOrder()
  list(0)
}
order.onclick = () => {
  if (sort.value !== 'random') direction = direction === 'asc' ? 'desc' : 'asc'
  setOrder()
  list(0)
}
el('next').onclick = () => list(offset + size)
el('back').onclick = () => list(Math.max(0, offset - size))
async function verify() {
  try {
    if (!(await fetch('/session', { cache: 'no-store', signal: AbortSignal.timeout(8000) })).ok) leave()
  } catch { leave() }
}
function resume() { if (!document.hidden) verify() }
const heartbeat = setInterval(() => { if (dialog.open || !document.hidden) verify() }, 30_000)
document.addEventListener('visibilitychange', resume)
window.addEventListener('pagehide', leave)
window.addEventListener('pageshow', e => { if (e.persisted) location.reload() })
sort.onchange()
