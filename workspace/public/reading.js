const $ = selector => document.querySelector(selector)

export function bindReading({ element, request, desk, signal, saved, editReference, draft, action, blueskyLinks }) {
  const source = $('#reading-source')
  const filter = $('#reading-area')
  const refresh = $('#refresh-reading')
  const status = $('#reading-status')
  const cards = $('#reading-cards')
  const more = $('#reading-more')
  let groups, topic = '', limit = 30, pending = false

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

  async function load(mode = 'list') {
    if (pending || (groups && mode === 'list')) return
    pending = refresh.disabled = true
    status.textContent = mode === 'list' ? 'Opening sources…' : 'Checking public headlines…'
    try {
      const response = await request('/reading', { action: mode })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted) return
      if (!groups) {
        const download = URL.createObjectURL(new Blob([result.opml], { type: 'text/x-opml' }))
        $('#feed-export').href = download
        signal.addEventListener('abort', () => URL.revokeObjectURL(download), { once: true })
        for (const group of result.groups.slice(0, -1)) source.add(new Option(group.source, group.source))
        $('#account-links').append(...result.accounts.map(account))
      }
      groups = result.groups
      $('#source-times div').replaceChildren(...groups.map(group => {
        const checked = group.checked ? new Date(group.checked).toLocaleString() : 'Not checked yet'
        return element('p', `${group.source} · ${checked}${group.failed ? ' · Refresh failed' : ''}`)
      }))
      const failed = groups.filter(group => group.failed).map(group => group.source)
      const hn = groups.at(-1)
      status.textContent = failed.length ? `Couldn’t refresh: ${failed.join(', ')}. Earlier headlines retained when available.`
        : hn.checked && hn.items.length < 30 ? `Only ${hn.items.length} of 30 Hacker News stories were available.`
        : 'Refresh checks public headlines on request. Interest matching runs in this tab.'
    } catch {
      if (!signal.aborted) status.textContent = 'Couldn’t reach the reader. Previous headlines remain available.'
    } finally {
      pending = refresh.disabled = false
      if (!signal.aborted) draw()
    }
  }

  function storyCard(story, bookmark, area, phrase) {
    const box = element('article')
    const date = story.published ? new Date(story.published).toLocaleDateString() : ''
    box.append(element('small', [story.source, date].filter(Boolean).join(' · ')))
    const title = element('h3')
    title.append(external(story.title, story.url))
    box.append(title)
    if (story.discussion) {
      box.append(external(story.comments == null ? 'Discussion ↗' : `${story.comments} comments ↗`, story.discussion))
    }
    if (phrase) box.append(element('small', `Matched “${phrase}”`))
    if (bookmark) {
      const topics = desk.areas().filter(item => bookmark.areas.includes(item.id)).map(item => item.name)
      box.append(element('p', [topics.join(' · ') || 'Saved', bookmark.note].filter(Boolean).join('\n')))
    }
    const buttons = element('div')
    buttons.className = 'actions'
    buttons.append(action(bookmark ? 'Edit saved item' : 'Save to research', () => editReference(story, bookmark, area)),
      action('Draft task', () => draft(story.title, story.url, area)))
    box.append(buttons)
    return box
  }

  function draw() {
    if ($('#plan-reading').hidden || !groups) return
    const areas = desk.areas()
    const area = areas.find(item => item.id === topic)
    filter.replaceChildren(new Option('All interests', ''), ...areas.map(item => new Option(item.name, item.id)))
    filter.value = topic = area?.id ?? ''
    $('#edit-reading-area').hidden = !area
    $('#edit-reading-area').onclick = () => desk.edit(area)
    const mode = source.value
    refresh.hidden = mode === 'saved'
    refresh.textContent = mode === 'hn' ? 'Refresh top 30' : mode === 'all' ? 'Refresh all' : 'Refresh feeds'
    const bookmarks = new Map(saved().map(item => [item.url, item]))
    const headlines = groups.filter(group => mode === 'all' || group.source === mode
      || (mode === 'hn' && group.source === 'Hacker News') || (mode === 'feeds' && group.source !== 'Hacker News'))
      .flatMap(group => group.items)
    if (mode !== 'hn') headlines.sort((a, b) => b.published - a.published)
    const records = new Map()
    for (const story of headlines) if (!records.has(story.url)) records.set(story.url, story)
    if (mode === 'all' || mode === 'saved') {
      for (const [url, item] of bookmarks) if (!records.has(url)) records.set(url, item)
    }
    const phrases = area ? [area.name, ...(area.terms ?? '').split(',')].map(term => term.trim()).filter(Boolean) : []
    const rows = []
    let count = 0
    for (const story of records.values()) {
      const bookmark = bookmarks.get(story.url)
      const search = `${story.source} ${story.title}`.toLowerCase()
      const phrase = phrases.find(term => search.includes(term.toLowerCase()))
      if (area && !phrase && !bookmark?.areas.includes(area.id)) continue
      if (++count <= limit) rows.push(storyCard(story, bookmark, area, phrase))
    }
    cards.replaceChildren(...rows)
    $('#reading-count').textContent = count ? `${rows.length} of ${count} · ${bookmarks.size} saved`
      : area ? 'No matches for this interest. Try all interests or refresh the sources.'
      : mode === 'saved' ? 'Choose Save to research on a headline to keep it here.' : 'Refresh to load headlines.'
    more.hidden = count <= limit
  }
  source.onchange = () => { limit = 30; draw() }
  filter.onchange = () => { topic = filter.value; limit = 30; draw() }
  more.onclick = () => { limit += 30; draw() }
  refresh.onclick = () => load(['all', 'hn'].includes(source.value) ? source.value : 'feeds')
  return {
    load, draw,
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
