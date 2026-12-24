const $ = selector => document.querySelector(selector)
const hnAction = groups => groups?.at(-1)?.order === 'new' ? 'hn-new' : 'hn'
const comments = count => count == null ? 'Discussion' : `${count} comment${count === 1 ? '' : 's'}`

function sources(groups, mode) {
  return groups.filter(group => mode === 'all' || group.source === mode
    || (mode === 'hn' && group.source === 'Hacker News') || (mode === 'feeds' && group.source !== 'Hacker News'))
}

// Home and Reading use the same order and choose the same story for a URL.
function stories(groups, mode) {
  const headlines = groups.flatMap(group => group.items)
  if (mode !== 'hn') headlines.sort((a, b) => b.published - a.published)
  const records = new Map()
  for (const story of headlines) if (!records.has(story.url)) records.set(story.url, story)
  return records
}

// Keep both views local and literal. A short acronym should not match
// the middle of a word. Only plain letters can enter the expression.
const phrasesFor = area => [area.name, ...(area.terms ?? '').split(',')]
  .map(term => term.trim()).filter(Boolean).map(term => ({
    term, lower: term.toLowerCase(), acronym: /^[A-Z]{2,4}$/.test(term) ? new RegExp(`\\b${term}\\b`, 'i') : null,
  }))
const searchText = story => `${story.source} ${story.title}`.toLowerCase()
const matches = (text, phrases) => phrases.find(({ lower, acronym }) =>
  acronym ? acronym.test(text) : text.includes(lower))?.term

function bindHeadlines({ element, external, load, open, desk }) {
  const status = $('#headline-status')
  const publisher = $('#headline-publisher')
  const refresh = $('#headline-refresh')
  const feeds = $('#headline-feeds')
  const hacker = $('#headline-hn')
  const order = $('#headline-order')
  const interests = $('#headline-interests')
  const list = $('#headline-list')
  const back = $('#headline-prev')
  const next = $('#headline-next')
  const size = 12
  let groups, hn = false, offset = 0, started = false, error = ''
  let areas = [], filtered = false
  const selection = () => hn ? 'hn' : publisher.value
  function draw() {
    feeds.setAttribute('aria-pressed', String(!hn))
    hacker.setAttribute('aria-pressed', String(hn))
    publisher.hidden = hn
    order.hidden = !hn
    const mode = selection()
    const selected = sources(groups ?? [], mode)
    const ranked = [...stories(selected, mode).values()].map(story => {
      const text = searchText(story)
      const topics = areas.filter(area => matches(text, area.phrases)).map(area => area.name)
      return { story, topics }
    })
    const related = ranked.filter(item => item.topics.length)
    if (!related.length && !refresh.disabled) filtered = false
    interests.hidden = !related.length
    interests.textContent = `My interests · ${related.length}`
    interests.setAttribute('aria-pressed', String(filtered))
    const items = filtered ? related : ranked
    if (offset >= items.length) offset = 0
    list.replaceChildren(...items.slice(offset, offset + size).map(({ story, topics }) => {
      const row = element('li')
      const date = new Date(story.published).toLocaleString(undefined, {
        month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
      })
      const label = hn && story.rank ? `#${story.rank}` : story.source
      const meta = element('small', `${label} · ${date}`)
      if (story.discussion) meta.append(' · ', external(comments(story.comments), story.discussion))
      const title = external(story.title, story.url)
      title.dir = 'auto'
      row.append(meta, title)
      if (topics.length) {
        const topic = element('span', topics.join(' · '))
        topic.className = 'matched'
        row.append(topic)
      }
      return row
    }))
    $('#headline-pages').hidden = items.length <= size
    $('#headline-count').textContent = items.length ? `${offset + 1}–${offset + list.childElementCount} of ${items.length}` : ''
    back.disabled = !offset
    next.disabled = offset + size >= items.length
    if (refresh.disabled) return
    const failed = selected.filter(group => group.failed)
    const last = Math.max(0, ...selected.map(group => group.checked || 0))
    const summary = hn ? `${items.length} stories · ${hnAction(groups) === 'hn' ? 'Front-page order' : 'Newest first'}`
      : `${selected.length} ${selected.length === 1 ? 'feed' : 'feeds'} · Newest first`
    status.textContent = error || (failed.length
      ? `Couldn’t refresh: ${failed.map(group => group.source).join(', ')}. `
        + (failed.some(group => group.checked) ? 'Showing earlier headlines where available.' : 'Try Refresh.')
      : last ? `${summary} · Checked ${new Date(last).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
      : 'No headlines yet. Try Refresh.')
  }
  function turn(step) {
    offset += step
    draw()
    if (list.getBoundingClientRect().top < 0) {
      list.scrollIntoView()
      list.querySelector('li > a')?.focus({ preventScroll: true })
    }
  }
  back.onclick = () => turn(-size)
  next.onclick = () => turn(size)
  publisher.onchange = () => { offset = 0; draw() }
  interests.onclick = () => { filtered = !filtered; offset = 0; draw() }
  feeds.onclick = () => { hn = false; offset = 0; draw() }
  hacker.onclick = () => {
    if (hn) return
    hn = true
    offset = 0
    load(hnAction(groups))
    draw()
  }
  refresh.onclick = () => { offset = 0; load(hn ? hnAction(groups) : 'feeds') }
  $('#headline-open').onclick = () => open(selection())
  $('#headline-saved').onclick = () => open('saved')
  return {
    start() {
      const active = desk.areas().filter(area => !area.paused).map(area => ({ name: area.name, phrases: phrasesFor(area) }))
      const changed = JSON.stringify(active) !== JSON.stringify(areas)
      areas = active
      if (started) {
        if (changed) { offset = 0; draw() }
        return
      }
      started = true
      $('#headlines-panel').hidden = false
      load('home')
    },
    busy(message) {
      refresh.disabled = feeds.disabled = hacker.disabled = true
      status.textContent = message
    },
    update(result, failure) {
      if (result && !groups) {
        for (const group of sources(result, 'feeds')) publisher.add(new Option(group.source, group.source))
      }
      if (hn && hnAction(result) !== hnAction(groups)) offset = 0
      groups = result
      refresh.disabled = feeds.disabled = hacker.disabled = false
      error = failure
      draw()
    },
  }
}

export function bindReading({ element, request, desk, signal, saved, editReference, draft, action, blueskyLinks }) {
  const source = $('#reading-source')
  const filter = $('#reading-area')
  const refresh = $('#refresh-reading')
  const status = $('#reading-status')
  const cards = $('#reading-cards')
  const more = $('#reading-more')
  const orders = document.querySelectorAll('#headline-order button, #reading-order button')
  let groups, topic = '', limit = 30, pending

  function external(label, url) {
    const node = element('a', label)
    node.href = url
    node.target = '_blank'
    node.rel = 'noopener noreferrer'
    return node
  }

  function account([name, url, note]) {
    const link = external('', url)
    link.append(element('strong', `${name} ↗`), element('small', note))
    return link
  }
  $('#account-links').replaceChildren(...blueskyLinks.map(account))
  const home = bindHeadlines({ element, external, load, desk, open(mode) {
    topic = ''
    limit = 30
    source.value = mode
  } })
  for (const button of orders) {
    button.onclick = () => {
      if (button.value !== hnAction(groups)) load(button.value)
    }
  }

  async function load(mode = 'list') {
    // A user may open Reading while the initial Home request is in flight.
    // Keep its story list and the server's saveable URLs on the same snapshot.
    while (pending) await pending
    if (signal.aborted || (groups && mode === 'list')) return
    pending = fetchSources(mode)
    try { await pending } finally { pending = undefined }
  }
  async function fetchSources(mode) {
    let failure = ''
    refresh.disabled = true
    for (const button of orders) button.disabled = true
    const checking = mode === 'hn' ? 'Checking Hacker News · Top…'
      : mode === 'hn-new' ? 'Checking Hacker News · New…' : 'Checking public headlines…'
    home.busy(checking)
    status.textContent = mode === 'list' ? 'Opening sources…' : checking
    try {
      const response = await request('/reading', { action: mode })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted) return
      if (!groups) {
        const download = URL.createObjectURL(new Blob([result.opml], { type: 'text/x-opml' }))
        $('#feed-export').href = download
        signal.addEventListener('abort', () => URL.revokeObjectURL(download), { once: true })
        for (const group of sources(result.groups, 'feeds')) source.add(new Option(group.source, group.source))
        $('#account-links').append(...result.accounts.map(account))
      }
      groups = result.groups
      $('#source-times div').replaceChildren(...groups.map(group => {
        const checked = group.checked ? new Date(group.checked).toLocaleString() : 'Not checked yet'
        const label = group.order ? `Hacker News · ${group.order === 'new' ? 'New' : 'Top'}` : group.source
        return element('p', `${label} · ${checked}${group.failed ? ' · Refresh failed' : ''}`)
      }))
      const failed = groups.filter(group => group.failed).map(group => group.source)
      const hn = groups.at(-1)
      status.textContent = failed.length ? `Couldn’t refresh: ${failed.join(', ')}. Earlier headlines retained when available.`
        : hn.checked && hn.items.length < 30 ? `Only ${hn.items.length} of 30 Hacker News stories were available.`
        : 'Home checks public feeds when opened. Interest matching runs in this tab.'
    } catch {
      if (!signal.aborted) {
        failure = 'Couldn’t reach the reader. ' + (groups ? 'Previous headlines remain available.' : 'Try Refresh.')
        status.textContent = failure
      }
    } finally {
      refresh.disabled = false
      if (!signal.aborted) {
        for (const button of orders) {
          button.disabled = false
          button.setAttribute('aria-pressed', String(button.value === hnAction(groups)))
        }
        home.update(groups, failure)
        draw()
      }
    }
  }

  function storyCard(story, bookmark, area, phrase) {
    const box = element('article')
    const date = story.published ? new Date(story.published).toLocaleDateString() : ''
    const rank = source.value === 'hn' && story.rank ? `#${story.rank}` : ''
    box.append(element('small', [story.source, rank, date].filter(Boolean).join(' · ')))
    const title = element('h3')
    title.append(external(story.title, story.url))
    box.append(title)
    if (story.discussion) box.append(external(`${comments(story.comments)} ↗`, story.discussion))
    if (phrase) box.append(element('small', `Matched “${phrase}”`))
    if (bookmark) {
      const topics = desk.areas().filter(item => bookmark.areas.includes(item.id)).map(item => item.name)
      box.append(element('p', [topics.join(' · ') || 'Saved', bookmark.note].filter(Boolean).join('\n')))
    }
    const buttons = element('div')
    buttons.className = 'actions'
    const save = action(bookmark ? 'Edit saved item' : 'Save to research', () => editReference(story, bookmark, area))
    save.disabled = !saved()
    buttons.append(save, action('Draft task', () => draft(story.title, story.url, area)))
    box.append(buttons)
    return box
  }

  function draw() {
    if ($('#plan-reading').hidden) return
    const areas = desk.areas()
    const area = areas.find(item => item.id === topic)
    filter.replaceChildren(new Option('All interests', ''), ...areas.map(item => new Option(item.name, item.id)))
    filter.value = topic = area?.id ?? ''
    $('#edit-reading-area').hidden = !area
    $('#edit-reading-area').onclick = () => desk.edit(area)
    const mode = source.value
    $('#reading-order').hidden = mode !== 'hn'
    refresh.hidden = mode === 'saved'
    refresh.textContent = mode === 'hn' ? (hnAction(groups) === 'hn' ? 'Refresh top 30' : 'Refresh newest 30')
      : mode === 'all' ? 'Refresh all' : 'Refresh feeds'
    const bookmarks = new Map((saved() ?? []).map(item => [item.url, item]))
    const records = stories(sources(groups ?? [], mode), mode)
    if (mode === 'all' || mode === 'saved') {
      for (const [url, item] of bookmarks) if (!records.has(url)) records.set(url, item)
    }
    const phrases = area ? phrasesFor(area) : []
    const rows = []
    let count = 0
    for (const story of records.values()) {
      const bookmark = bookmarks.get(story.url)
      const phrase = matches(searchText(story), phrases)
      if (area && !phrase && !bookmark?.areas.includes(area.id)) continue
      if (++count <= limit) rows.push(storyCard(story, bookmark, area, phrase))
    }
    cards.replaceChildren(...rows)
    $('#reading-count').textContent = count ? `${rows.length} of ${count} · ${bookmarks.size} saved`
      : area ? 'No matches for this interest. Try all interests or refresh the sources.'
      : mode === 'saved' ? 'Choose Save to research on a headline to keep it here.' : 'Refresh to load headlines.'
    more.hidden = count <= limit
  }
  source.onchange = () => {
    limit = 30
    draw()
    if (source.value === 'hn') load(hnAction(groups))
  }
  filter.onchange = () => { topic = filter.value; limit = 30; draw() }
  more.onclick = () => { limit += 30; draw() }
  refresh.onclick = () => load(source.value === 'hn' ? hnAction(groups) : source.value === 'all' ? 'all' : 'feeds')
  return {
    load, draw, headlines: home.start,
    open(id) {
      topic = id
      source.value = 'all'
      limit = 30
      location.hash = '#reading'
      draw()
    },
    reset() { topic = ''; source.value = 'all'; limit = 30 },
  }
}
