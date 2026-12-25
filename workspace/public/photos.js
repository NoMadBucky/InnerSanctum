import { bindNas } from './nas.js'

const $ = selector => document.querySelector(selector)
const names = {
  timeline: 'Timeline', recent: 'Recently added', folders: 'Folders', albums: 'My albums',
  invited: 'Shared with me', people: 'People', places: 'Places', subjects: 'Subjects', tags: 'Tags',
}
const errors = {
  setup: 'Set the DSM root in Library and check the matching workspace/.env on the Mac.',
  tailnet: 'The Mac can’t confirm the NAS is online in Tailscale. Check both devices and try again.',
  otp: 'Synology requires a fresh verification code.',
  login: 'DSM did not accept the saved sign-in. Check the account and password on the Mac.',
  busy: 'Another tab is connecting. Try again in a moment.',
  expired: 'The DSM session expired. Reconnect to continue.',
  changed: 'The NAS connection changed. Reconnect to continue.',
  ended: 'DSM session ended for all Inner Sanctum tabs. The saved sign-in remains on the Mac.',
  logout: 'The Mac dropped the session but could not confirm sign-out with DSM.',
  stale: 'This selection changed or expired. Refresh or return to the top level.',
  permission: 'DSM denied this view. Check Folders for available items.',
  unsupported: 'DSM could not provide this view. Try another collection.',
  unavailable: 'Couldn’t read from Synology. Check the Mac’s connection to the NAS.',
}
const date = seconds => seconds ? new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' }) : ''
const itemCount = n => `${n.toLocaleString()} item${n === 1 ? '' : 's'}`

export function bindPhotos({ request, element, icon, signal }) {
  const panel = $('#photo-library')
  const login = $('#photo-login')
  const code = $('#photo-code')
  const logout = $('#photo-logout')
  const external = $('#open-dsm')
  const tools = $('#photo-tools')
  const spaces = $('#photo-spaces')
  const search = $('#photo-search input')
  const views = $('#photo-views')
  const path = $('#photo-trail')
  const status = $('#photo-status')
  const refresh = $('#photo-refresh')
  const groups = $('#photo-groups')
  const grid = $('#photo-grid')
  const pages = $('#photo-pages')
  const dialog = $('#photo-preview')
  const frame = $('#photo-frame')
  const info = $('#photo-info')
  const homeStatus = $('#home-photo-status')
  const libraries = $('#home-libraries')
  let connection, page, preview, space, view, query, offset, trail, pending, card
  let route = '', home = ''
  $('#browse-photos').hidden = $('#browse-nas').hidden = false
  const nas = bindNas({ send: (input, job) => send(input, job, '/nas'), element, icon,
    report(error) {
      if (['changed', 'expired', 'setup'].includes(error)) return disconnected(error)
      status.textContent = ({
        busy: 'A file is already loading. Try again in a moment.',
        large: 'Open this file in DSM. The limit here is 32 MiB.',
        permission: 'DSM denied this request. Try another folder.',
        unsupported: 'File Station could not read this selection. Check access in DSM.',
      })[error] ?? errors[error] ?? errors.unavailable
    },
  })

  async function send(input, job, endpoint = '/photos') {
    try {
      const response = await request(endpoint, { connection, ...input }, job)
      if (!response.ok) throw new Error()
      if (response.headers.get('Content-Type') === 'image/jpeg') return { image: await response.blob() }
      if (response.headers.get('Content-Type') === 'application/octet-stream') return { file: await response.blob() }
      return await response.json()
    } catch { return { error: 'unavailable' } }
  }

  function clearPreview() {
    preview?.abort()
    frame.replaceChildren()
    info.replaceChildren()
    $('#photo-title').textContent = ''
    $('#photo-back').onclick = $('#photo-forward').onclick = null
  }
  function clearPage() {
    page?.abort()
    dialog.close()
    clearPreview()
    path.replaceChildren()
    groups.replaceChildren()
    grid.replaceChildren()
    pages.hidden = true
    status.textContent = ''
  }
  function reset() {
    clearPage()
    nas.reset()
    connection = query = search.value = code.value = ''
    space = route === '#photos=shared' ? 'shared' : 'personal'
    view = 'timeline'
    offset = 0
    trail = []
    login.hidden = tools.hidden = refresh.hidden = logout.hidden = true
    external.hidden = true
    external.removeAttribute('href')
  }
  signal.addEventListener('abort', reset)
  function disconnected(error) {
    reset()
    status.textContent = errors[error]
    code.disabled = code.parentElement.hidden = error !== 'otp'
    login.hidden = error === 'setup'
    if (!code.disabled) code.focus()
  }

  // A quick jump from Home to either browser can reuse a pending login.
  // The tab grant still cancels it on lock. Only a form submission retries
  // after a rejected login or an explicit End DSM session.
  function session(automatic, otp) {
    pending ??= send({ action: 'status' }, signal).then(state => {
      if (!state.configured) return { error: state.error ?? 'setup' }
      if (state.connection) return state
      if (automatic && state.paused) return { error: state.paused }
      return send({ action: 'connect', address: state.address, otp, automatic }, signal)
    }).finally(() => { pending = undefined })
    return pending
  }
  async function connect(automatic, otp) {
    reset()
    page = new AbortController()
    const job = page.signal
    status.textContent = 'Connecting to the NAS…'
    const result = await session(automatic, otp)
    if (job.aborted) return
    if (result.error) return disconnected(result.error)
    connection = result.connection
    const files = route === '#nas'
    external.href = files ? result.address : new URL('?launchApp=SYNO.Foto.AppInstance', result.address).href
    external.hidden = refresh.hidden = logout.hidden = false
    tools.hidden = files
    refresh.onclick = files ? nas.load : load
    refresh.onclick()
  }
  login.onsubmit = event => {
    event.preventDefault()
    connect(false, code.disabled ? undefined : code.value.trim())
  }
  logout.onclick = async () => {
    clearPage()
    nas.reset()
    tools.hidden = refresh.hidden = logout.hidden = true
    page = new AbortController()
    const job = page.signal
    status.textContent = 'Ending the DSM session…'
    const result = await send({ action: 'disconnect' }, job)
    if (job.aborted) return
    disconnected(result.error ? 'logout' : 'ended')
  }

  async function picture(target, item, size, job, onDisconnect = disconnected) {
    target.textContent = 'Preview unavailable'
    if (!item.preview) return
    target.textContent = 'Loading…'
    const result = await send({ action: 'preview', size, id: item.id }, job)
    if (job.aborted) return
    if (['changed', 'expired', 'setup'].includes(result.error)) return onDisconnect(result.error)
    if (!result.image) {
      target.textContent = 'Preview unavailable'
      return
    }
    const img = element('img')
    img.alt = size === 'sm' ? '' : item.name
    const url = URL.createObjectURL(result.image)
    job.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
    img.onerror = () => { if (!job.aborted) target.textContent = 'Preview unavailable' }
    img.src = url
    target.replaceChildren(img)
  }
  function open(items, index) {
    clearPreview()
    preview = new AbortController()
    const job = preview.signal
    const item = items[index]
    $('#photo-title').textContent = item.name
    const back = $('#photo-back')
    const next = $('#photo-forward')
    back.disabled = index === 0
    next.disabled = index === items.length - 1
    back.onclick = () => open(items, index - 1)
    next.onclick = () => open(items, index + 1)
    const summary = [date(item.time), item.kind, item.dimensions, item.bytes && `${(item.bytes / 1_048_576).toFixed(1)} MB`]
    info.append(element('p', summary.filter(Boolean).join(' · ')))
    if (item.location) info.append(element('p', item.location))
    if (item.tags.length) info.append(element('p', item.tags.join(' · ')))
    if (item.kind === 'video') info.append(element('small', 'Still preview · Open in DSM for playback.'))
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    picture(frame, item, 'xl', job)
    send({ action: 'details', id: item.id }, job).then(({ fields }) => {
      if (job.aborted || !fields?.length) return
      const list = element('dl')
      for (const [key, value] of fields) list.append(element('dt', key), element('dd', value))
      info.append(list)
    })
  }
  dialog.querySelector('.dialog-top button').onclick = () => dialog.close()
  dialog.onclose = () => { if (!signal.aborted && !dialog.open) clearPreview() }
  dialog.onkeydown = event => {
    if (event.key === 'ArrowLeft') $('#photo-back').click()
    if (event.key === 'ArrowRight') $('#photo-forward').click()
  }

  function gallery(items, job) {
    const queue = []
    items.forEach((item, index) => {
      const tile = element('button')
      tile.setAttribute('aria-label', item.name)
      const art = element('span')
      tile.append(art, element('strong', item.name), element('small', [date(item.time), item.kind].filter(Boolean).join(' · ')))
      tile.onclick = () => open(items, index)
      grid.append(tile)
      queue.push(() => picture(art, item, 'sm', job))
    })
    // Limit concurrent thumbnail transfers on the Mac's connection to DSM.
    async function worker() {
      while (queue.length && !job.aborted) await queue.shift()()
    }
    for (let i = 0; i < 4; i++) worker()
  }

  function controls() {
    for (const button of spaces.children) button.setAttribute('aria-pressed', String(space === button.dataset.space))
    for (const button of views.children) {
      button.hidden = space === 'shared' && ['albums', 'invited'].includes(button.value)
      button.setAttribute('aria-pressed', String(view === button.value))
    }
    if (!trail.length) return
    const previous = [names[view], ...trail.map(group => group.name)]
    previous.forEach((name, depth) => {
      if (depth) path.append(icon('right'))
      if (depth === trail.length) return path.append(element('strong', name))
      const parent = element('button', name)
      parent.onclick = () => {
        offset = trail[depth].parentOffset
        trail = trail.slice(0, depth)
        load()
      }
      path.append(parent)
    })
  }

  async function load() {
    clearPage()
    controls()
    page = new AbortController()
    const job = page.signal
    status.textContent = 'Reading from the NAS…'
    const result = await send({ action: 'browse', space, view, query, offset, id: trail.at(-1)?.id }, job)
    if (job.aborted) return
    const { error, items, collections, more, total, pageSize } = result
    if (['changed', 'expired', 'setup'].includes(error)) return disconnected(error)
    if (error) {
      status.textContent = errors[error] ?? errors.unavailable
      return
    }
    for (const group of collections) {
      const button = element('button')
      const label = element('span', group.name)
      if (group.count != null) label.append(element('small', itemCount(group.count)))
      button.append(icon(view === 'folders' ? 'folder' : 'photos'), label, icon('right'))
      button.onclick = () => {
        trail.push({ ...group, parentOffset: offset })
        offset = 0
        load()
        status.focus()
      }
      groups.append(button)
    }
    const summary = []
    if (view === 'search') summary.push(`Results for “${query}”`)
    if (collections.length) summary.push(`${names[view]} · ${collections.length} on this page`)
    if (items.length) summary.push(total == null ? itemCount(items.length)
      : `${offset + 1}–${offset + items.length} of ${itemCount(total)}`)
    if (!collections.length && !items.length) summary.push(view === 'search' ? 'No matches.' : 'Nothing here yet.')
    status.textContent = summary.join(' · ')
    gallery(items, job)
    pages.hidden = !offset && !more
    pages.querySelector('span').textContent = `Page ${1 + offset / pageSize}`
    for (const [id, delta, enabled] of [['#photo-prev', -pageSize, offset], ['#photo-next', pageSize, more]]) {
      $(id).disabled = !enabled
      $(id).onclick = () => {
        offset += delta
        load()
        status.focus()
        tools.scrollIntoView()
      }
    }
  }

  function choose(next, keyword = '') {
    view = next
    query = search.value = keyword
    trail = []
    offset = 0
    load()
  }
  for (const button of spaces.children) {
    button.onclick = () => {
      space = button.dataset.space
      choose(['albums', 'invited'].includes(view) ? 'timeline' : view, query)
    }
  }
  for (const [key, name] of Object.entries(names)) {
    const button = element('button', name)
    button.value = key
    button.onclick = () => choose(key)
    views.append(button)
  }
  $('#photo-search').onsubmit = event => {
    event.preventDefault()
    const keyword = search.value.trim()
    choose(keyword ? 'search' : 'timeline', keyword)
  }
  function clearCard() {
    card?.abort()
    card = undefined
    homeStatus.textContent = ''
    libraries.hidden = true
    for (const node of libraries.querySelectorAll('small, .photo-strip')) node.replaceChildren()
  }
  function cardError(error) {
    clearCard()
    homeStatus.textContent = errors[error] ?? errors.unavailable
  }
  async function highlights(link, job) {
    const result = await send({ action: 'highlights', space: link.dataset.library, view: 'timeline' }, job)
    if (job.aborted) return
    const label = link.querySelector('small')
    const strip = link.querySelector('.photo-strip')
    if (['changed', 'expired', 'setup'].includes(result.error)) return cardError(result.error)
    if (result.error) {
      label.textContent = result.error === 'permission' ? 'Restricted' : 'Unavailable'
      return
    }
    label.textContent = result.total != null ? itemCount(result.total) : result.items.length ? 'Latest' : 'Empty'
    for (const item of result.items) {
      if (!item.preview) continue
      const tile = element('span')
      tile.setAttribute('aria-hidden', 'true')
      strip.append(tile)
      await picture(tile, item, 'sm', job, cardError)
      if (job.aborted) return
    }
  }
  async function showCard() {
    if (!home || document.hidden || signal.aborted) return clearCard()
    if (card) return
    card = new AbortController()
    const job = card.signal
    homeStatus.textContent = 'Loading recent photos…'
    const result = await session(true)
    if (job.aborted) return
    if (result.error || result.address !== home) return cardError(result.error ?? 'changed')
    connection = result.connection
    homeStatus.textContent = ''
    libraries.hidden = false
    for (const link of libraries.children) highlights(link, job)
  }
  signal.addEventListener('abort', clearCard)
  document.addEventListener('visibilitychange', showCard, { signal })
  return {
    // Both readers use the current tab's DSM connection. File Station
    // works independently of the Photos package and its index.
    async gather(job, previous) {
      const state = await session(true)
      job.throwIfAborted()
      if (state.error) return { error: state.error }
      const key = state.connection
      if (previous && key !== previous) return { error: 'changed' }
      return {
        key,
        timeline: (space, offset) => send({ action: 'browse', connection: key, space, view: 'timeline', offset, review: true }, job),
        picture: (id, size, job) => send({ action: 'preview', connection: key, size, id }, job),
        details: (id, job) => send({ action: 'details', connection: key, id }, job),
        list: (id, offset) => send({ action: 'list', connection: key, id, offset, review: true }, job, '/nas'),
        render: (id, job, review = false) => send({ action: 'render', connection: key, id, ...(review && { review: true }) }, job, '/nas'),
        camera: (id, kind, job) => send({ action: 'camera', connection: key, id, kind }, job, '/nas'),
      }
    },
    home(visible) {
      const address = visible ? new URL($('#nas-photos').href).origin + '/' : ''
      if (home === address) return
      home = address
      clearCard()
      showCard()
    },
    show(next) {
      if (route === next) return
      route = next
      panel.hidden = !route
      if (!route) return reset()
      const files = route === '#nas'
      $('#photos-title').textContent = files ? 'NAS files' : 'Synology Photos'
      const hint = $('#dsm-hint')
      hint.textContent = 'Read-only · Originals stay on the NAS.'
      if (files) {
        const gather = element('a', 'Gather photos')
        gather.href = '#photos=gather'
        hint.replaceChildren('Read-only · Preview or save files up to 32 MiB here. For Canon CR2 previews, open ',
          gather, ' → NAS files · Mac Studio. Use DSM for larger downloads.')
      }
      login.querySelector('button').textContent = files ? 'Connect to NAS' : 'Connect to Photos'
      connect(true)
    },
  }
}
