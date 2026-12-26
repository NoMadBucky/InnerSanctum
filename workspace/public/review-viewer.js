// Navigate the current result list or a fixed selection. The controller owns
// the reader and supplies each decoded image. Zoom never requests more bytes.
export function bindReviewViewer({ element, icon, button, dialog, number, chosen, selectionLimit, selectRange }) {
  return function viewer(item, list, inBatch, job, navigate) {
    const index = list.indexOf(item)
    const tools = element('div'), position = element('strong', `${number(index + 1)} of ${number(list.length)}`)
    tools.className = 'pr-viewer-tools'
    if (inBatch) position.prepend(element('small', 'Batch'))
    position.role = 'status'
    function step(delta) {
      const next = list[index + delta]
      if (next && !job.aborted) navigate(next)
    }
    function arrow(delta, name) {
      const move = button('', () => step(delta))
      move.title = name
      move.setAttribute('aria-label', name)
      move.append(icon('right'))
      move.disabled = !list[index + delta]
      return move
    }
    const check = element('input'), label = element('label'), total = element('span')
    check.type = 'checkbox'
    check.setAttribute('aria-label', 'Select this image')
    total.role = 'status'
    label.append(check, element('span', 'Select'), total)
    function focus() {
      const target = check.disabled ? dialog.querySelector('button') : check
      target.focus({ preventScroll: true })
    }
    function update() {
      check.checked = chosen.has(item)
      check.disabled = !check.checked && chosen.size >= selectionLimit
      total.textContent = check.disabled ? `Limit: ${number(selectionLimit)}` : `${number(chosen.size)} selected`
    }
    check.onchange = () => {
      selectRange(item, check.checked, false)
      update()
    }
    update()
    tools.append(arrow(-1, 'Previous image'), position, arrow(1, 'Next image'), label)

    const media = element('div'), frame = element('div'), waiting = element('div', 'Loading thumbnail…')
    media.className = 'pr-viewer-media'
    frame.className = 'pr-viewer-frame'
    waiting.className = 'pr-waiting'
    frame.append(waiting)
    let enlarged = false, touch
    const zoom = button('', () => magnify())
    zoom.setAttribute('aria-label', 'Zoom preview')
    zoom.setAttribute('aria-keyshortcuts', 'Z')
    zoom.hidden = true
    media.append(frame, zoom)
    function control() {
      zoom.setAttribute('aria-pressed', String(enlarged))
      zoom.title = enlarged ? 'Fit image (Z)' : 'Zoom in (Z)'
      zoom.replaceChildren(icon(enlarged ? 'expand' : 'zoom'))
    }
    function magnify(point) {
      if (job.aborted || zoom.hidden) return
      enlarged = !enlarged
      control()
      frame.classList.toggle('enlarged', enlarged)
      frame.tabIndex = enlarged ? 0 : -1
      if (!enlarged) {
        frame.scrollTo({ left: 0, top: 0, behavior: 'instant' })
        return focus()
      }
      // In the fitted view the picture and its letterboxing share a center.
      // Double the offset from that center to keep the tapped detail in view.
      const rect = frame.getBoundingClientRect()
      const x = point ? point.clientX - rect.left - rect.width / 2 : 0
      const y = point ? point.clientY - rect.top - rect.height / 2 : 0
      frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2 + x * 2
      frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2 + y * 2
      frame.focus({ preventScroll: true })
    }
    function show(image, ready = false) {
      frame.replaceChildren(image)
      if (!ready || !image.naturalWidth || !image.naturalHeight) return
      frame.style.setProperty('--ratio', image.naturalWidth / image.naturalHeight)
      image.draggable = false
      image.onclick = magnify
      control()
      zoom.hidden = false
    }
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
      if (event.key.toLowerCase() === 'z' && !zoom.hidden) {
        event.preventDefault()
        if (!event.repeat) magnify()
        return
      }
      if (enlarged && event.target === frame) {
        // A native arrow scroll can keep moving after the user fits and
        // zooms again, shifting the next detail away from the tap.
        const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
        const y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
        if (x || y) {
          event.preventDefault()
          frame.scrollBy({ left: x * Math.round(frame.clientWidth / 5), top: y * Math.round(frame.clientHeight / 5), behavior: 'instant' })
        }
        return
      }
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      if (!event.repeat) step(event.key === 'ArrowLeft' ? -1 : 1)
    }, { signal: job })
    frame.addEventListener('touchstart', event => {
      touch = !enlarged && event.touches.length === 1 ? event.touches[0] : null
    }, { passive: true, signal: job })
    frame.addEventListener('touchcancel', () => { touch = null }, { signal: job })
    frame.addEventListener('touchend', event => {
      if (!touch || enlarged) return
      const dx = event.changedTouches[0].clientX - touch.clientX
      const dy = event.changedTouches[0].clientY - touch.clientY
      touch = null
      if (Math.abs(dx) > Math.max(45, 2 * Math.abs(dy))) step(dx > 0 ? -1 : 1)
    }, { signal: job })
    return { tools, media, waiting, show, focus }
  }
}
