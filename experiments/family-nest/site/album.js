import { el } from './atlas.js?v=swell1a'

// Keep photos, thumbnails and video local to the open dialog. No public
// URLs or browser storage. Only Share sends bytes, including for captures.
export function familyAlbumView(me, post, expired) {
  const chunk = 512 * 1024
  const button = (name, action, cls = '') => {
    const b = el('button', cls, name)
    b.type = 'button'
    b.onclick = action
    return b
  }
  const launch = [...document.querySelectorAll('.album-open')]
  const status = el('p', 'album-status')
  status.setAttribute('role', 'status')
  const done = button('Done', close)
  const body = el('div', 'album-body')
  const sheet = el('dialog', 'family-album',
    el('div', 'bar', el('h2', '', 'Family album'), done), status, body)
  sheet.setAttribute('aria-label', 'Family album')
  let version = 0, busy = false
  const urls = []
  function preview(blob) {
    const url = URL.createObjectURL(blob)
    urls.push(url)
    return url
  }
  function clear() {
    version++
    for (const video of body.querySelectorAll('video')) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    body.replaceChildren()
    status.textContent = ''
    urls.splice(0).forEach(url => URL.revokeObjectURL(url))
    sheet.scrollTop = 0
  }
  function close() {
    if (busy || !sheet.isConnected) return
    clear()
    sheet.close()
    sheet.remove()
  }
  sheet.oncancel = e => { if (busy) e.preventDefault() }
  sheet.onclose = () => { if (!sheet.open) close() }
  async function send(input, v, media = false) {
    const r = await post('album', { ...input, as: me })
    if (v !== version) throw Error()
    if (r.status === 401) expired()
    if (!r.ok) throw Error(({ 404: 'This item has been removed.', 409: 'Another upload may still be finishing. Try again in a moment.',
      413: 'Choose a smaller file or shorter video.', 415: 'Try a JPEG, PNG, MP4 or MOV file.',
      429: 'The album is busy. Give it a moment and retry.',
      507: 'The family album is full.' })[r.status] || 'Couldn’t reach the album. Try again.')
    if (media && !['image/jpeg', 'video/mp4'].includes(r.headers.get('content-type'))) throw Error()
    return media ? r.blob() : r.json()
  }
  function picture(url, kind, alt) {
    const node = el(kind === 'video' ? 'video' : 'img', 'album-view')
    if (kind === 'video') {
      node.playsInline = node.controls = true
      node.setAttribute('aria-label', alt)
    } else node.alt = alt
    node.src = url
    return node
  }
  function fail(error) {
    status.textContent = error.name === 'Error' && error.message ? error.message :
      busy ? 'Upload interrupted. Check your connection and retry this item.' : 'Couldn’t load the album. Check your connection and refresh.'
    sheet.scrollTop = 0
  }
  const back = () => button('‹ All photos & videos', () => gallery())
  const who = item => `${item.person === me ? 'You' : item.person[0].toUpperCase() + item.person.slice(1)} · ` +
    new Date(item.sent * 1000).toLocaleString('en-US', {
      timeZone: 'Pacific/Honolulu', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    })
  async function openItem(item) {
    clear()
    const v = version
    const { id, kind } = item
    body.append(back(), el('strong', '', who(item)))
    status.textContent = `Loading ${kind}…`
    try {
      const blob = await send({ action: 'get', id }, v, true)
      if (version !== v) return
      status.textContent = ''
      body.append(picture(preview(blob), kind, who(item)))
      if (item.removable) {
        const remove = button('Remove from album', async () => {
          if (!confirm(`Remove this ${kind} for everyone?`)) return
          remove.disabled = true
          try {
            await send({ action: 'remove', id }, v)
            if (v === version) gallery()
          } catch (error) { if (v === version) { remove.disabled = false; fail(error) } }
        }, 'album-remove')
        body.append(remove)
      }
    } catch (error) { if (version === v) fail(error) }
  }
  function compose(file) {
    if (!file || busy || !sheet.open) return
    const kind = file.type.startsWith('video/') || /\.(mov|mp4|webm|m4v)$/i.test(file.name) ? 'video' : 'photo'
    if (!file.size || file.size > 32 * 1024 * 1024) {
      status.textContent = 'Choose a nonempty photo or video up to 32 MB.'
      return
    }
    clear()
    const v = version, id = crypto.randomUUID()
    const cancel = back()
    // Only the final part can publish an item. Until then, leaving the
    // upload invalidates this batch before another part can be submitted.
    const stop = button('Stop upload', () => {
      if (v !== version || stop.hidden) return
      busy = done.disabled = false
      gallery()
    }, 'album-remove')
    stop.hidden = true
    const share = button('Share with family', async () => {
      if (busy || v !== version) return
      busy = done.disabled = cancel.disabled = share.disabled = true
      let complete = false
      try {
        let offset = 0
        while (offset < file.size && v === version) {
          stop.hidden = offset + chunk >= file.size
          status.textContent = stop.hidden ? 'Preparing the shared copy…' :
            `Sending ${kind} · ${Math.floor(offset * 100 / file.size)}%`
          const bytes = new Uint8Array(await file.slice(offset, offset + chunk).arrayBuffer())
          if (version !== v) return
          let binary = ''
          for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
          const { next } = await send({ action: 'part', kind, size: file.size, id, offset, data: btoa(binary) }, v)
          if (next !== file.size && next !== offset + chunk) throw Error()
          offset = next
        }
        complete = true
      } catch (err) { if (v === version) { fail(err); share.textContent = 'Retry sharing' } }
      finally {
        if (v === version) {
          stop.hidden = true
          busy = done.disabled = cancel.disabled = share.disabled = false
          if (complete) gallery()
        }
      }
    }, 'primary')
    const review = picture(preview(file), kind, `Selected ${kind}`)
    review.onerror = () => {
      if (v !== version) return
      review.replaceWith(el('p', '', `This browser can’t preview the selected ${kind}. Check the file before sharing.`))
    }
    body.append(cancel, stop, review,
      el('small', '', `${kind === 'video' ? 'Video with any recorded sound' : 'Photo'} · ${(file.size / 1048576).toFixed(1)} MB. ` +
        'Everyone on this trip will see the shared copy. The server removes embedded location metadata. Keep this tab open until sharing finishes.'), share)
  }
  async function gallery(before = 0) {
    if (busy) return
    if (!before) {
      clear()
      const actions = el('div', 'album-add')
      for (const [text, type] of [['Take photo', 'image/*'], ['Record video', 'video/*'], ['Choose file', 'image/*,video/*']]) {
        const file = el('input', '')
        file.type = 'file'
        file.hidden = true
        file.accept = type
        if (!type.includes(',')) file.setAttribute('capture', 'environment')
        file.onchange = () => { const choice = file.files[0]; file.value = ''; compose(choice) }
        actions.append(button(text, () => file.click()), file)
      }
      body.append(actions, el('small', '', 'Trip members only · Photos and short videos up to 32 MB each. Camera options depend on your device.'),
        el('div', 'album-grid'), button('Refresh album', () => gallery()))
    }
    const v = version
    const grid = body.querySelector('.album-grid')
    status.textContent = 'Opening album…'
    try {
      const { items, more } = await send({ action: 'list', before }, v)
      if (v !== version) return
      status.textContent = !before && !items.length ? 'Share the first moment from your trip.' : ''
      for (const item of items) {
        const img = el('img', '')
        img.alt = item.kind === 'video' ? 'Play video' : 'View photo'
        img.src = preview(new Blob([Uint8Array.from(atob(item.thumbnail), c => c.charCodeAt(0))], { type: 'image/jpeg' }))
        const tile = button(img, () => openItem(item))
        if (item.kind === 'video') tile.append(el('span', '', '▶ Video'))
        tile.append(el('small', '', who(item)))
        grid.append(tile)
      }
      if (more) {
        const older = button('Load older', () => { older.remove(); gallery(items.at(-1).seq) })
        grid.after(older)
      }
    } catch (error) {
      if (v !== version) return
      fail(error)
      if (before) {
        const retry = button('Retry older items', () => { retry.remove(); gallery(before) })
        grid.after(retry)
      }
    }
  }
  for (const node of launch) {
    node.hidden = false
    node.onclick = () => { document.body.append(sheet); sheet.showModal(); gallery() }
  }
  return { close, destroy() {
    busy = false
    close()
    for (const node of launch) { node.hidden = true; node.onclick = null }
  } }
}
