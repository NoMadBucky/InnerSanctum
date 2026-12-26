const $ = selector => document.querySelector(selector)
export const day = date => new Date(date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
export const clock = date => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
export function label(value) {
  const month = value.length === 7
  return new Date(`${value}${month ? '-01' : ''}T12:00`).toLocaleDateString(undefined,
    { month: month ? 'long' : 'short', year: 'numeric', day: month ? undefined : 'numeric' })
}

// Google uses an exclusive end date for all-day events. Only timed events
// move with the viewer's time zone. Use the same dates in both calendars.
function appointment(event) {
  const timed = event.start.includes('T')
  const start = timed ? day(new Date(event.start)) : event.start
  const end = timed ? day(new Date(event.end)) : day(new Date(Date.parse(`${event.end}T00:00:00`) - 1))
  const time = timed ? clock(new Date(event.start)) : 'All day'
  const range = end > start ? ` · Through ${label(end)}` : ''
  const finish = timed && event.end !== event.start ? clock(new Date(event.end)) : ''
  const detail = range + (finish ? ` · Ends ${finish}` : '')
  return { title: event.title, start, time, detail,
    instant: timed ? Date.parse(event.start) : 0, until: Date.parse(timed ? event.end : `${event.end}T00:00:00`) }
}

function bindInbox({ request, element, signal }) {
  const list = $('#inbox-list')
  const status = $('#inbox-status')
  const refresh = $('#inbox-refresh')
  const clear = $('#inbox-clear')
  const button = $('#open-inbox')
  const badge = button.querySelector('b')
  const guide = $('#inbox-guide')
  $('#inbox-panel').hidden = false
  $('#inbox-web').href = 'https://app.mailbox.org/'
  let started = false, job

  function discard() {
    list.replaceChildren()
    list.hidden = badge.hidden = true
    badge.textContent = ''
    button.removeAttribute('aria-label')
  }
  function cancel() {
    // A panel can be hidden before the tab's first visible Home visit.
    // Only a deliberate Refresh may read the inbox again after Clear.
    started = true
    job?.abort()
    discard()
    clear.hidden = guide.hidden = true
    refresh.disabled = false
    status.textContent = 'Inbox cleared for this visit. Refresh to load it again.'
  }
  function row(message) {
    const item = element('li')
    const sender = element('strong', message.sender || 'Unknown sender')
    const subject = element('span', message.subject || '(No subject)')
    subject.dir = sender.dir = 'auto'
    if (message.unread) {
      item.className = 'unread'
      const dot = element('span')
      dot.setAttribute('role', 'img')
      dot.setAttribute('aria-label', 'Unread')
      item.append(dot)
    }
    const date = message.date == null ? null : new Date(message.date)
    const time = element('time', date ? day(date) === day(new Date()) ? clock(date)
      : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric',
        year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : 'Undated')
    if (date) {
      time.dateTime = date.toISOString()
      time.title = date.toLocaleString()
    }
    item.append(sender, time, subject)
    return item
  }
  async function load() {
    job?.abort()
    job = new AbortController()
    const current = job.signal
    started = refresh.disabled = guide.hidden = true
    clear.hidden = false
    discard()
    status.textContent = 'Checking mailbox.org…'
    try {
      const response = await request('/inbox', { action: 'load' }, current)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted || current.aborted) return
      if (result.error === 'setup' || result.error === 'auth') {
        guide.hidden = !guide.onclick
        clear.hidden = true
        status.textContent = result.error === 'setup'
          ? 'Set up mailbox.org with an IMAP app password in Keychain on your Mac.'
          : 'Sign-in failed. Check the mailbox.org app password on your Mac.'
        return
      }
      if (!Array.isArray(result.messages)) throw new Error()
      const { messages, unread, total, partial } = result
      list.replaceChildren(...messages.map(row))
      list.hidden = !messages.length
      list.scrollTop = 0
      const count = unread == null ? '' : ` · ${unread.toLocaleString()} unread`
      const summary = total ? `${messages.length} of ${total.toLocaleString()}${count}` : 'Inbox empty'
      status.textContent = `mailbox.org · ${summary} · Checked ${clock(new Date())}`
        + (partial ? ' · Some headers are missing.' : '')
      if (unread > 0) {
        badge.textContent = unread > 99 ? '99+' : String(unread)
        badge.hidden = false
        button.setAttribute('aria-label', `Inbox, ${unread.toLocaleString()} unread`)
      }
    } catch {
      if (signal.aborted || current.aborted) return
      discard()
      clear.hidden = true
      status.textContent = 'Inbox unavailable. Check the connection and Keychain access on your Mac.'
    } finally {
      if (!current.aborted) refresh.disabled = false
    }
  }
  refresh.onclick = load
  clear.onclick = cancel
  signal.addEventListener('abort', cancel, { once: true })
  window.addEventListener('offline', cancel, { signal })
  return () => { if (!started) load() }
}

export function bindFeeds({ data, request, element, signal, datesChanged, headlines }) {
  const home = $('#home-feeds')
  const inbox = data.mailbox && bindInbox({ request, element, signal })
  const calendar = $('#calendar-panel')
  const calendarStatus = $('#calendar-status')
  const load = $('#load-calendar')
  const clear = $('#clear-calendar')
  const list = $('#calendar-list')
  const ahead = $('#calendar-ahead')
  const sky = $('#bluesky-panel')
  const skyStatus = $('#bluesky-status')
  const refresh = $('#bluesky-refresh')
  const posts = $('#bluesky-posts')
  const modes = $('#bluesky-modes').querySelectorAll('button')
  let feed = 'following', postRequest
  let calendarCurrent = false
  let events, nextUpdate, checked, calendarStarted = false, skyStarted = false, showingDates = false
  calendar.hidden = !data.calendar
  sky.hidden = !data.bluesky
  const dayLink = $('#day-link')
  function nextAppointment(remaining = [], now = new Date()) {
    const item = calendarCurrent && remaining.find(event => event.instant &&
      (event.instant <= now || event.start === day(now)))
    dayLink.querySelector('strong').textContent = item ? item.instant <= now ? 'Now' : `Next · ${item.time}` : 'View schedule'
    dayLink.querySelector('bdi').textContent = item?.title ?? ''
  }
  nextAppointment()

  function upcoming() {
    clearTimeout(nextUpdate)
    list.replaceChildren()
    nextAppointment()
    if (!events || home.hidden || document.hidden) return
    const now = new Date()
    const today = day(now)
    const remaining = events.filter(item => item.until > now)
    nextAppointment(remaining, now)
    if (!remaining.length) {
      list.append(element('li', 'No upcoming events in the loaded calendar.'))
      return
    }
    for (const item of remaining.slice(0, 5)) {
      const entry = element('li')
      const date = item.start === today ? 'Today' : label(item.start)
      // A reminder with no duration or an all-day entry does not block out
      // the day. Include timed events just beyond the five-row cutoff.
      const overlap = item.instant && item.instant < item.until && remaining.some(other =>
        other !== item && other.instant && other.instant < other.until &&
        item.instant < other.until && item.until > other.instant)
      const when = element('small', date + item.detail)
      if (overlap) {
        entry.className = 'overlap'
        when.append(element('span', ' · Overlapping times'))
      }
      const text = element('div')
      text.append(element('strong', item.title), when)
      const start = element('time', item.time)
      start.dateTime = item.instant ? new Date(item.instant).toISOString() : item.start
      entry.append(start, text)
      list.append(entry)
    }
    // A shorter event below the cutoff can end a visible overlap first.
    // Recheck the loaded calendar locally at the next end or midnight.
    const midnight = new Date(now).setHours(24, 0, 0, 0)
    const starts = remaining.map(item => item.instant).filter(value => value > now)
    nextUpdate = setTimeout(upcoming, Math.min(midnight, ...starts, ...remaining.map(item => item.until)) - now)
  }
  clear.onclick = () => {
    events = undefined
    calendarCurrent = false
    clear.hidden = true
    load.textContent = 'Load calendar'
    calendarStatus.textContent = 'Events cleared for this visit.'
    upcoming()
    datesChanged()
  }
  async function loadCalendar() {
    calendarStarted = load.disabled = clear.disabled = true
    calendarStatus.textContent = 'Reading your personal calendar… The Mac may ask for Keychain access.'
    try {
      const response = await request('/calendar', { action: 'load' })
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted) return
      if (!Array.isArray(result.events)) throw new Error()
      events = result.events.map(appointment).sort((a, b) => a.start.localeCompare(b.start) || a.instant - b.instant)
      calendarCurrent = !result.partial
      clear.hidden = false
      load.textContent = 'Refresh calendar'
      calendarStatus.textContent = `Personal · Next 90 days · Checked ${clock(new Date())}`
        + (result.partial ? ' · Some events may be missing. Check Google Calendar.' : '')
      upcoming()
      datesChanged()
    } catch {
      calendarCurrent = false
      nextAppointment()
      if (!signal.aborted) calendarStatus.textContent = 'Calendar unavailable. Check the connection and Keychain access on the Mac.'
        + (events ? ' Showing the previous results.' : '')
      if (!signal.aborted) datesChanged()
    } finally { load.disabled = clear.disabled = false }
  }
  load.onclick = loadCalendar

  function post(item) {
    const row = element('li')
    const link = element('a')
    link.href = item.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const author = element('div')
    author.append(element('strong', item.name || `@${item.handle}`))
    if (item.name) author.append(element('small', `@${item.handle}`))
    const when = new Date(item.published).toLocaleString(undefined,
      { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    const likes = `${item.likes.toLocaleString()} ${item.likes === 1 ? 'like' : 'likes'}`
    const replies = `${item.replies.toLocaleString()} ${item.replies === 1 ? 'reply' : 'replies'}`
    const text = element('p', item.text)
    text.dir = 'auto'
    link.append(author, text, element('small', `${when} · ${likes} · ${replies} ↗`))
    row.append(link)
    return row
  }
  async function loadPosts(action) {
    postRequest?.abort()
    postRequest = new AbortController()
    const current = postRequest.signal
    const name = feed === 'following' ? 'Following' : 'Discover'
    skyStarted = refresh.disabled = true
    skyStatus.textContent = `Checking Bluesky ${name}…`
    try {
      const response = await request('/bluesky', { action, feed }, current)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (signal.aborted || current.aborted) return
      if (!result.checked) throw new Error()
      if (result.checked !== checked) {
        posts.replaceChildren(...result.posts.map(post))
        posts.scrollTop = 0
        checked = result.checked
      }
      const order = feed === 'following' ? 'Public posts · Newest first' : 'Public Discover'
      skyStatus.textContent = result.failed ? `${name} unavailable · Last check ${new Date(checked).toLocaleString()}`
        : (result.posts.length ? `${order} · Checked ${clock(new Date(checked))}` : 'No public posts with text to show right now.')
          + (result.partial ? ' · Some accounts weren’t checked.' : '')
    } catch {
      if (!signal.aborted && !current.aborted) skyStatus.textContent = `Bluesky ${name} unavailable.`
        + (checked ? ` Last check ${new Date(checked).toLocaleString()}.` : ' Try Refresh.')
    } finally { if (!current.aborted) refresh.disabled = false }
  }
  for (const button of modes) button.onclick = () => {
    if (button.dataset.feed === feed) return
    feed = button.dataset.feed
    for (const mode of modes) mode.setAttribute('aria-pressed', String(mode === button))
    posts.setAttribute('aria-label', feed === 'following' ? 'Posts from accounts you follow' : 'Top posts from Bluesky Discover')
    posts.replaceChildren()
    checked = undefined
    loadPosts('list')
  }
  refresh.onclick = () => loadPosts('refresh')

  // One automatic read per signed-in tab. Returning from a search or another
  // view doesn't fetch again, undo Clear events, or jump the reader's scroll.
  function start() {
    clearTimeout(nextUpdate)
    if (signal.aborted || document.hidden) return
    if (data.calendar && (!home.hidden || showingDates)) {
      if (!calendarStarted) loadCalendar()
      else if (!home.hidden) upcoming()
    }
    if (data.bluesky && !home.hidden && !skyStarted) loadPosts('list')
    if (inbox && !home.hidden) inbox()
    if (data.reading && !home.hidden) headlines()
  }
  document.addEventListener('visibilitychange', start, { signal })
  signal.addEventListener('abort', () => {
    clearTimeout(nextUpdate)
    events = undefined
    postRequest?.abort()
    list.replaceChildren()
    posts.replaceChildren()
  }, { once: true })
  return {
    events: () => events,
    current: () => calendarCurrent,
    show(onHome, dates = false) {
      showingDates = dates
      home.hidden = !onHome || !(data.bluesky || data.calendar || data.reading || data.mailbox || data.trending)
      if (!onHome) nextAppointment()
      $('#home-calendar').hidden = !onHome || !data.calendar
      const parent = dates ? $('#calendar-controls') : $('#home-calendar')
      if (calendar.parentNode !== parent) parent.prepend(calendar)
      list.hidden = ahead.hidden = dates
      if (dates) list.replaceChildren()
      start()
    },
  }
}
