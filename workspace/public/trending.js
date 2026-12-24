const source = 'https://github.com/trending/python?since=monthly'

export function bindTrending({ request, element, signal, icon }) {
  if (signal.aborted) return
  const panel = document.querySelector('#trending-panel')
  const size = 6
  let items = [], offset = 0, checked

  function external(label, url) {
    const link = element('a', label)
    link.href = url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    return link
  }

  const top = element('div')
  top.className = 'split'
  const title = element('div')
  const heading = element('h2', 'GitHub Trending')
  heading.id = 'trending-heading'
  title.append(heading, element('span', 'Python · This month'))
  const tools = element('div')
  tools.className = 'actions'
  const github = external('View on GitHub', source)
  github.className = 'text-button'
  github.append(icon('out'))
  const refresh = element('button', 'Load rankings')
  refresh.id = 'trending-load'
  refresh.className = 'primary compact'
  tools.append(github, refresh)
  top.append(title, tools)

  const status = element('p', 'Checks GitHub on request, at most once every 15 minutes.')
  status.id = 'trending-status'
  status.className = 'hint'
  status.setAttribute('role', 'status')
  const list = element('ol')
  list.id = 'trending-list'
  list.setAttribute('aria-label', 'Trending Python repositories this month')
  const pages = element('div')
  pages.id = 'trending-pages'
  pages.className = 'actions'
  const previous = element('button', 'Previous')
  const next = element('button', 'Next')
  previous.className = next.className = 'text-button'
  previous.prepend(icon('arrow-left'))
  next.append(icon('right'))
  const range = element('small')
  range.setAttribute('aria-live', 'polite')
  pages.append(previous, range, next)
  list.hidden = pages.hidden = true
  panel.replaceChildren(top, status, list, pages)
  panel.hidden = false

  function row({ name, url, description, language, starsThisMonth, stars }) {
    const entry = element('li')
    entry.append(external(name, url))
    if (description) {
      const summary = element('p', description)
      summary.dir = 'auto'
      entry.append(summary)
    }
    const details = element('small')
    if (Number.isSafeInteger(starsThisMonth)) {
      const monthly = element('strong', `${starsThisMonth.toLocaleString()} star${starsThisMonth === 1 ? '' : 's'} this month`)
      monthly.prepend(icon('star'))
      details.append(monthly)
    }
    if (Number.isSafeInteger(stars)) details.append(element('span', `${stars.toLocaleString()} total star${stars === 1 ? '' : 's'}`))
    if (language) details.append(element('span', language))
    entry.append(details)
    return entry
  }

  function draw() {
    list.start = offset + 1
    list.replaceChildren(...items.slice(offset, offset + size).map(row))
    list.hidden = false
    pages.hidden = items.length <= size
    range.textContent = `${list.start}–${offset + list.childElementCount} of ${items.length}`
    previous.disabled = offset === 0
    next.disabled = offset + size >= items.length
  }

  function turn(step) {
    offset += step
    draw()
    if (list.getBoundingClientRect().top < 0) {
      list.scrollIntoView()
      list.querySelector('a').focus({ preventScroll: true })
    } else if (previous.disabled || next.disabled) {
      (previous.disabled ? next : previous).focus({ preventScroll: true })
    }
  }
  previous.addEventListener('click', () => turn(-size), { signal })
  next.addEventListener('click', () => turn(size), { signal })

  async function load() {
    if (refresh.disabled) return
    refresh.disabled = true
    status.textContent = 'Loading rankings…'
    let failed = false
    try {
      const response = await request('/trending', { action: 'load' }, signal)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted) return
      if (!Number.isFinite(result.checked) || !Array.isArray(result.items) || result.items.length > 25
          || !result.items.every(({ name, url }) => /^[a-z\d-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(name)
            && url === `https://github.com/${name}`)) throw new Error()
      failed = result.failed || !result.items.length
      if (result.items.length) {
        if (result.checked !== checked || offset >= result.items.length) offset = 0
        items = result.items
        checked = result.checked
        draw()
      } else if (!items.length) checked = result.checked
    } catch {
      failed = true
    }
    if (signal.aborted) return
    refresh.disabled = false
    refresh.className = 'text-button'
    refresh.replaceChildren(icon('reload'), 'Refresh')
    const when = checked == null ? '' : `Checked ${new Date(checked).toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    })} · `
    status.classList.toggle('failed', failed)
    status.textContent = (failed ? items.length ? 'Refresh failed. Showing stale rankings. ' : 'Rankings unavailable. ' : '')
      + when + 'Checks are limited to once every 15 minutes.'
  }
  refresh.addEventListener('click', load, { signal })
}
