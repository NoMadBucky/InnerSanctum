const $ = selector => document.querySelector(selector)
const messages = {
  invalid: 'Check the handle, DID or Space URI and try again.',
  busy: 'Another tab is connecting. Choose Check connection to see its progress.',
  setup: 'The Spaces helper did not start. Check the SDK installation and Node version on the Mac.',
  login: 'Couldn’t start authorization. Check the account and provider.',
  logout: 'The Mac closed the connection. Confirm revocation with the provider.',
  changed: 'The connection or record changed. Check the connection to reload.',
  unavailable: 'Couldn’t read this selection. Check the connection and your access to the Space.',
}

export function bindSpaces({ request, element, signal }) {
  const panel = $('#spaces-panel')
  const status = $('#spaces-status')
  const login = $('#spaces-login')
  const authorize = $('#spaces-authorize')
  const disconnect = $('#end-spaces')
  const browser = $('#spaces-browser')
  const directory = $('#spaces-directory')
  const bookmarks = $('#space-bookmarks')
  const more = $('#spaces-more')
  const address = $('#space-address')
  const content = $('#space-content')
  const writer = $('#space-writer')
  const search = $('#space-search')
  const count = $('#space-count')
  const rows = $('#space-records')
  const next = $('#records-more')
  let connection, space, job, records, cursor, recordCursor, media

  function clearMedia() {
    if (media) URL.revokeObjectURL(media)
    media = undefined
  }
  function clearRecords() {
    clearMedia()
    rows.replaceChildren()
    search.value = count.textContent = ''
    next.hidden = true
    recordCursor = undefined
    records = []
  }
  function clearSpace() {
    clearRecords()
    space = $('#space-name').textContent = ''
    writer.replaceChildren()
    content.hidden = true
    directory.hidden = false
    bookmarks.hidden = !bookmarks.childElementCount
    more.hidden = !cursor
  }
  function clear() {
    job?.abort()
    cursor = undefined
    clearSpace()
    connection = status.textContent = $('#spaces-account').textContent = ''
    login.reset()
    address.reset()
    login.hidden = authorize.hidden = browser.hidden = disconnect.hidden = true
    authorize.removeAttribute('href')
    directory.replaceChildren()
    bookmarks.replaceChildren()
    bookmarks.hidden = true
  }
  signal.addEventListener('abort', clear)

  async function run(action, params, draw) {
    job?.abort()
    job = new AbortController()
    const current = job.signal
    status.textContent = 'Working…'
    let result
    try {
      const response = await request('/spaces', { action, connection, ...params }, current)
      if (!response.ok) throw new Error()
      result = response.headers.get('Content-Type') === 'application/octet-stream'
        ? { bytes: await response.arrayBuffer() } : await response.json()
    } catch { result = { error: 'unavailable' } }
    if (current.aborted) return
    status.textContent = ''
    if (result.error === 'large') {
      status.textContent = 'That attachment exceeds the 32 MiB preview limit.'
    } else if (result.error) {
      clear()
      status.textContent = messages[result.error] ?? messages.unavailable
      if (action === 'begin') login.hidden = false
    } else draw(result)
  }

  function connected(result) {
    connection = result.connection
    login.hidden = !!connection
    disconnect.hidden = !connection
    disconnect.textContent = result.pending ? 'Cancel connection' : 'Disconnect'
    if (result.pending) {
      status.textContent = 'Finish authorization in a browser on the host Mac, then choose Check connection.'
      if (result.url) {
        authorize.href = result.url
        authorize.hidden = false
      }
    } else if (result.did) {
      authorize.hidden = true
      authorize.removeAttribute('href')
      browser.hidden = false
      $('#spaces-account').textContent = `Read-only · ${result.did}`
      for (const { name, uri } of result.bookmarks ?? []) {
        const button = element('button', name)
        button.className = 'map-link'
        button.onclick = () => open(uri)
        bookmarks.append(button)
      }
      bookmarks.hidden = !bookmarks.childElementCount
      list()
    } else {
      status.textContent = 'Connect on the host Mac to read personal and shared Spaces, including other members’ records. Sign in with the provider.'
    }
  }
  function check() {
    const link = authorize.getAttribute('href')
    const previous = connection
    clear()
    run('status', {}, result => {
      if (result.pending && previous === result.connection) result.url = link
      connected(result)
    })
  }
  $('#check-spaces').onclick = check
  login.onsubmit = event => {
    event.preventDefault()
    const handle = login.querySelector('input').value.trim().replace(/^@/, '')
    clear()
    run('begin', { handle }, connected)
  }
  disconnect.onclick = () => {
    if (!confirm('End this Spaces connection for all Inner Sanctum tabs?')) return
    const previous = connection
    clear()
    run('disconnect', { connection: previous }, connected)
  }

  function list() {
    run('list', { cursor }, result => {
      for (const uri of result.spaces) {
        const [, owner, type, key] = uri.split('/')
        const button = element('button')
        button.append(element('strong', `${type} · ${key}`), element('small', owner))
        button.onclick = () => open(uri)
        directory.append(button)
      }
      cursor = cursor === result.cursor ? undefined : result.cursor
      more.hidden = !cursor
      if (!directory.childElementCount) status.textContent = 'No Spaces listed by the provider. Try a shortcut or a shared Space URI.'
    })
  }
  more.onclick = list
  address.onsubmit = event => {
    event.preventDefault()
    open(address.querySelector('input').value.trim())
  }
  function open(uri) {
    clearSpace()
    address.reset()
    directory.hidden = bookmarks.hidden = more.hidden = true
    space = uri
    run('writers', { space }, result => {
      content.hidden = false
      $('#space-name').textContent = space
      for (const repo of result.writers) writer.add(new Option(repo, repo))
      if (writer.value) load()
      else count.textContent = 'This Space has no current writers.'
    })
  }
  $('#close-space').onclick = () => {
    job?.abort()
    status.textContent = ''
    clearSpace()
  }
  function load() {
    run('records', { space, repo: writer.value, cursor: recordCursor }, result => {
      records.push(...result.records)
      recordCursor = recordCursor === result.cursor ? undefined : result.cursor
      next.hidden = !recordCursor
      draw()
    })
  }
  writer.onchange = () => { clearRecords(); load() }
  next.onclick = load
  search.oninput = draw
  function draw() {
    clearMedia()
    const keyword = search.value.trim().toLowerCase()
    const matches = records.filter(row => `${row.collection} ${row.rkey} ${row.text}`.toLowerCase().includes(keyword))
    count.textContent = `${matches.length} of ${records.length} records loaded for this author`
    rows.replaceChildren(...matches.map(({ collection, rkey, cid }) => {
      const wrapper = element('div')
      const key = { space, repo: writer.value, collection, rkey, cid }
      const select = element('button')
      select.append(element('strong', collection), element('small', rkey))
      const detail = element('div')
      detail.hidden = true
      select.setAttribute('aria-expanded', 'false')
      select.onclick = () => {
        const expand = detail.hidden
        job?.abort()
        clearMedia()
        for (const old of rows.querySelectorAll('button[aria-expanded=true]')) {
          old.setAttribute('aria-expanded', 'false')
          old.nextElementSibling.hidden = true
          old.nextElementSibling.replaceChildren()
        }
        if (!expand) {
          status.textContent = ''
          return
        }
        select.setAttribute('aria-expanded', 'true')
        detail.hidden = false
        run('record', key, ({ record, attachments }) => {
          const frame = element('div')
          for (const attachment of attachments) {
            const button = element('button', `Preview ${attachment.mime}`)
            button.className = 'text-button'
            button.onclick = () => {
              clearMedia()
              frame.replaceChildren()
              run('attachment', { ...key, blob: attachment.cid }, ({ bytes }) => preview(frame, attachment, bytes))
            }
            detail.append(button)
          }
          detail.append(frame, element('pre', JSON.stringify(record, null, 2)))
        })
      }
      wrapper.append(select, detail)
      return wrapper
    }))
  }
  function preview(frame, { mime }, bytes) {
    if (/^text\/|^application\/json$/i.test(mime)) {
      frame.append(element('pre', new TextDecoder().decode(bytes)))
      return
    }
    const kind = /^(image\/(?:jpeg|png|gif|webp|avif)|video\/(?:mp4|webm)|audio\/(?:mpeg|mp4|ogg|wav))$/i.test(mime)
      ? mime.split('/')[0].toLowerCase() : ''
    media = URL.createObjectURL(new Blob([bytes], { type: kind ? mime : 'application/octet-stream' }))
    if (kind) {
      const node = element(kind === 'image' ? 'img' : kind)
      if (kind === 'image') node.alt = 'Space attachment'
      else node.controls = true
      node.src = media
      frame.append(node)
    }
    const file = element('a', 'Save attachment')
    file.href = media
    file.download = 'attachment'
    frame.append(file)
  }
  return {
    show(visible) {
      panel.hidden = !visible
      if (visible) check()
      else clear()
    },
  }
}
