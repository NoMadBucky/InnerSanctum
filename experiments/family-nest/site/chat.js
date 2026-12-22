import { el } from './guide.js?v=swell1a'

const $ = id => document.getElementById(id)
const symbols = new Map([['👍', 'Thumbs up'], ['❤️', 'Heart'], ['😂', 'Laugh'], ['✅', 'Done']])
const name = person => person[0].toUpperCase() + person.slice(1)

function action(label, text, click) {
  const button = el('button', '', text)
  button.type = 'button'
  button.setAttribute('aria-label', label)
  button.title = label
  button.onclick = click
  return button
}

// One instance per sign-in. The draft, reply target and message list exist
// only in this tab. A delayed fetch cannot repopulate them after sign-out.
export function chatView({ me, trip, members, unread }, post, expire) {
  const feed = $('history'), log = $('messages'), draft = $('draft')
  const day = new Intl.DateTimeFormat('en-US', { timeZone: trip.zone, weekday: 'short', month: 'short', day: 'numeric' })
  const time = new Intl.DateTimeFormat('en-US', { timeZone: trip.zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
  let live = true, open = false, writing = false, loading = false, revision = 0
  let parent = 0, attempted, lastSeen = 0, before = 0, latest = 0, rows = []
  const newer = []
  const visible = () => open && !document.hidden
  const atBottom = () => feed.scrollHeight - feed.clientHeight - feed.scrollTop < 30

  function badge(count) {
    $('unread').hidden = !count
    $('unread').textContent = count ? (count > 99 ? '99+' : count) : ''
    $('chat-link').setAttribute('aria-label', count ? `Chat, ${count} unread` : 'Chat')
  }
  badge(unread)

  async function request(input) {
    const res = await post('chat', input)
    if (!live) return
    if (res.status === 401) return expire()
    if (!res.ok) throw new Error(res.status)
    const result = await res.json()
    if (live) return result
  }

  // Acknowledge only the messages displayed at the bottom of a visible room.
  async function seen() {
    const id = rows.at(-1)?.id
    if (!visible() || !id || id !== latest || id <= lastSeen || !atBottom()) return
    lastSeen = id
    try {
      const result = await request({ seen: id })
      if (result && lastSeen === id && latest === id) badge(result.unread)
    } catch {
      if (lastSeen === id) lastSeen = 0
    }
  }

  function replyTo(row) {
    parent = row?.id || 0
    $('replying').hidden = !parent
    $('replying').firstElementChild.textContent = row ? `Replying to ${name(row.person)}: ${row.text}` : ''
    if (visible()) draft.focus()
  }

  function message(row) {
    const { id, sent, person, text, reactions } = row
    const author = name(person)
    const avatar = el('span', 'initial', author[0])
    avatar.dataset.seat = members.findIndex(m => m.person === person)
    avatar.setAttribute('aria-hidden', 'true')
    const stamp = el('time', '', time.format(sent * 1000))
    stamp.dateTime = new Date(sent * 1000).toISOString()
    const body = el('div', 'message-body', el('strong', '', person === me ? `${author} (you)` : author), stamp)
    const item = el('article', 'message', avatar, body)
    if (!text) {
      body.append(el('p', 'caption', 'Message removed'))
      return item
    }
    if (row.parent) body.append(el('blockquote', '', row.originalText
      ? `${name(row.originalAuthor)}: ${row.originalText}` : 'Original message removed'))
    body.append(el('p', '', text))
    const actions = el('div', 'message-actions')
    const picker = el('div', 'reactions')
    picker.hidden = true
    const face = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(face.namespaceURI, 'use')
    use.setAttribute('href', '#react')
    face.setAttribute('aria-hidden', 'true')
    face.append(use)
    const toggle = action('Add reaction', face, () => {
      picker.hidden = !picker.hidden
      toggle.setAttribute('aria-expanded', !picker.hidden)
    })
    toggle.setAttribute('aria-expanded', 'false')
    for (const [reaction, label] of symbols) {
      const voters = reactions.filter(r => r.symbol === reaction).map(r => r.person)
      const active = voters.includes(me)
      const click = () => write({ id, reaction, active: !active })
      const option = action(label, reaction, click)
      option.setAttribute('aria-pressed', active)
      picker.append(option)
      if (voters.length) {
        const pill = action(`${label}: ${voters.map(name).join(', ')}`, `${reaction} ${voters.length}`, click)
        pill.setAttribute('aria-pressed', active)
        actions.append(pill)
      }
    }
    actions.append(toggle, action(`Reply to ${author}`, 'Reply', () => replyTo(row)))
    if (person === me) actions.append(action('Remove my message', 'Remove', () => {
      if (confirm('Remove your message for everyone?')) write({ remove: id })
    }))
    body.append(actions, picker)
    return item
  }

  function display(result, jump) {
    const follow = jump || atBottom()
    latest = result.latest
    if (jump || JSON.stringify(rows) !== JSON.stringify(result.messages)) {
      // Keep unchanged nodes in place so a refresh leaves focus, reaction
      // controls and the reader's scroll position alone.
      if (jump || rows[0]?.id !== result.messages[0]?.id) {
        log.replaceChildren()
        rows = []
      }
      let previous
      for (const [i, row] of result.messages.entries()) {
        const date = day.format(row.sent * 1000)
        if (!rows[i]) {
          if (previous !== date) log.append(el('div', 'chat-day', date))
          log.append(message(row))
        } else if (JSON.stringify(rows[i]) !== JSON.stringify(row)) {
          log.querySelectorAll('article')[i].replaceWith(message(row))
        }
        previous = date
      }
      rows = result.messages
      if (parent && rows.some(row => row.id === parent && !row.text)) replyTo()
    }
    $('earlier').hidden = !result.older
    $('chat-empty').hidden = !!rows.length
    $('chat-empty').textContent = 'Start the conversation. Where should we meet?'
    $('chat-jump').hidden = !before && follow
    $('newer').hidden = !newer.length
    $('latest').textContent = result.unread && !follow ? `${result.unread} new ↓` : 'Latest ↓'
    badge(result.unread)
    if (follow) feed.scrollTop = feed.scrollHeight
    seen()
  }

  async function load(cursor = before, jump = false, step = '') {
    if (!visible() || writing || (loading && !jump)) return
    const version = ++revision
    loading = true
    try {
      const result = await request({ before: cursor })
      if (!result || !visible() || version !== revision) return
      if (step === 'earlier') newer.push(before || rows.at(-1).id + 1)
      if (step === 'newer') newer.pop()
      if (!cursor) newer.length = 0
      before = cursor
      $('chat-empty').classList.remove('error')
      display(result, jump)
    } catch {
      if (live && version === revision) {
        $('chat-empty').hidden = false
        $('chat-empty').classList.add('error')
        $('chat-empty').textContent = 'Chat unavailable. Reconnecting…'
      }
    } finally {
      if (version === revision) loading = false
    }
  }

  async function write(input) {
    if (!live || writing) return
    writing = true
    revision++
    loading = false
    $('send').disabled = true
    $('chat-error').textContent = ''
    try {
      const result = await request(input)
      if (!result) return
      if (input.text) {
        if (draft.value.trim() === input.text && parent === input.parent) {
          draft.value = ''
          replyTo()
        }
        attempted = null
      }
    } catch (error) {
      if (live) $('chat-error').textContent = error.message === '409'
        ? 'That message changed. Check the conversation and try again.'
        : 'Couldn’t confirm that update. Check your connection and try again.'
      return
    } finally {
      if (live) {
        writing = false
        $('send').disabled = false
      }
    }
    if (input.text) {
      before = 0
      load(0, true)
    } else load()
  }

  $('composer').onsubmit = event => {
    event.preventDefault()
    const text = draft.value.trim()
    if (!text || writing) return
    // Reuse a nonce across retries if the server saved the message but the
    // response was lost. A deliberate second send gets a fresh nonce.
    if (attempted?.text !== text || attempted.parent !== parent) attempted = { text, parent, nonce: crypto.randomUUID() }
    write(attempted)
  }
  draft.onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing &&
        (event.ctrlKey || event.metaKey || matchMedia('(pointer:fine)').matches)) {
      event.preventDefault()
      $('composer').requestSubmit()
    }
  }
  $('cancel-reply').onclick = () => replyTo()
  $('chat-refresh').onclick = () => load()
  $('earlier').onclick = () => load(rows[0].id, true, 'earlier')
  $('newer').onclick = () => load(newer.at(-1) > latest ? 0 : newer.at(-1), true, 'newer')
  $('latest').onclick = () => load(0, true)
  feed.onscroll = () => {
    if (!visible() || !rows.length) return
    // Freeze the upper bound when reading back, even as new messages arrive.
    if (!atBottom() && !before) before = rows.at(-1).id + 1
    if (atBottom() && !newer.length && rows.at(-1).id === latest) before = 0
    $('chat-jump').hidden = !before
    seen()
  }

  const timer = setInterval(() => load(), 5000)
  function show(active) {
    open = active
    if (open) load(before, !before)
  }
  function destroy() {
    live = open = false
    clearInterval(timer)
    for (const id of ['chat-refresh', 'cancel-reply', 'earlier', 'newer', 'latest']) $(id).onclick = null
    feed.onscroll = draft.onkeydown = $('composer').onsubmit = null
    log.replaceChildren()
    draft.value = $('chat-error').textContent = $('replying').firstElementChild.textContent = ''
    $('earlier').hidden = $('replying').hidden = $('chat-jump').hidden = true
    $('chat-empty').hidden = $('send').disabled = false
    $('chat-empty').textContent = 'Loading messages…'
    badge(0)
  }
  return { show, destroy, update: count => { if (!open) badge(count) } }
}
