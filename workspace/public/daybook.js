// Keep a short list of catalog destinations in this signed-in tab. No
// searches, task titles, file handles, service links or provider history.
export function bindDaybook({ data, element, icon, planner, review, signal, go, show }) {
  const $ = id => document.getElementById(id)
  const dialog = $('start-dialog'), list = $('start-items')
  const today = $('start-today'), resume = $('start-continue'), capture = $('quick-capture')
  const recent = new Map()
  const routes = new Map([
    ['#photos=review', 'Photo review'], ['#photos=gather', 'Gather photos'], ['#photos=sample', 'Sample library'],
    ['#overview', 'Overview'], ['#notes', 'Quick notes'], ['#reading', 'Reading'], ['#ahead', 'Looking ahead'],
    ['#review', 'Weekly review'], ['#projects', 'Projects'], ['#areas', 'Areas'], ['#files', 'Files'],
    ['#assets', 'Media assets'], ['#explore', 'Project map'], ['#explore/progress', 'Project progress'],
    ['#explore/locations', 'Locations and copies'], ['#explore/sources', 'Data sources'], ['#knowledge', 'Knowledge graph'],
  ])
  if (data.tasks) routes.set('#tasks', 'Tasks')
  for (const { alias, name } of data.projects) {
    routes.set(`#project=${alias}`, name)
    routes.set(`#explore=${alias}`, `${name} · Map`)
    if (data.macFiles) {
      routes.set(`#files=${alias}`, `${name} · Files`)
      routes.set(`#assets=${alias}`, `${name} · Media assets`)
    }
  }
  const close = () => dialog.close()
  dialog.querySelector('button').onclick = close
  dialog.onclose = () => { if (!dialog.open) list.replaceChildren() }
  function remember(key, name, run) {
    recent.delete(key)
    recent.set(key, { name, run })
    if (recent.size > 6) {
      const oldest = recent.keys().next().value
      if (oldest === '#photos=review') review.forgetPosition()
      recent.delete(oldest)
    }
    resume.querySelector('small').textContent = name
  }
  function entry(title, detail, run) {
    const row = element(run ? 'button' : 'div'), text = element('span')
    text.append(element('strong', title))
    if (detail) text.append(element('small', detail))
    row.append(text)
    if (run) {
      row.append(icon('right'))
      row.onclick = () => { close(); run() }
    }
    list.append(row)
  }
  function open(title) {
    $('start-heading').textContent = title
    dialog.showModal()
    dialog.scrollTop = 0
  }
  function continueWork() {
    list.replaceChildren()
    if (recent.size) {
      list.append(element('h3', 'Recent in this tab'))
      for (const { name, run } of [...recent.values()].reverse()) entry(name, '', run)
      const clear = element('button', 'Clear recent destinations')
      clear.className = 'text-button'
      clear.onclick = () => {
        recent.clear()
        review.forgetPosition()
        resume.querySelector('small').textContent = 'Photo review'
        close()
      }
      list.append(clear)
    }
    const more = [
      ['#photos=review', 'Reopen the queue and saved decisions'],
      ['#notes', 'Find a private note or link'],
      ['#review', 'Review priorities and unfinished plans'],
    ].filter(([hash]) => !recent.has(hash))
    if (more.length) list.append(element('h3', 'Shortcuts'))
    for (const [hash, detail] of more) entry(routes.get(hash), detail, () => go(hash))
    open('Continue')
  }
  function drawToday({ due, priorities, events, warnings }) {
    const focused = [...list.children].indexOf(document.activeElement)
    list.replaceChildren()
    if (warnings.length) list.append(element('p', warnings.join(' ')))
    for (const [label, rows] of [['Highlighted tasks', priorities], ['Due or overdue', due], ['Calendar', events]]) {
      if (!rows.length) continue
      list.append(element('h3', `${label} · ${rows.length}`))
      for (const row of rows.slice(0, 5)) {
        const when = row.instant && row.instant <= Date.now() ? 'Now' : row.time
        entry(row.title, `${when ?? ''}${row.detail}`, planner.available() ? row.edit : undefined)
      }
      if (rows.length > 5) list.append(element('small', `Showing 5 of ${rows.length}`))
    }
    if (!due.length && !priorities.length && !events.length) list.append(element('p', 'No highlights or dates for today in the loaded lists.'))
    entry('Looking ahead', 'All dates, including tasks assigned to others', () => go('#ahead'))
    if (data.tasks) entry('All tasks', 'Manage highlights and deadlines', () => go('#tasks'))
    if (focused >= 0) {
      const target = list.children[focused]
      ;(target?.matches('button') ? target : dialog.querySelector('button')).focus({ preventScroll: true })
    }
  }
  function openToday() {
    drawToday(planner.today())
    open('Today')
  }
  function refresh() {
    const snapshot = planner.today()
    const { due, priorities, events, active } = snapshot
    today.querySelector('small').textContent = [due.length && `${due.length} due`, priorities.length && `${priorities.length} highlighted`,
      events.length && `${events.length} scheduled`].filter(Boolean).join(' · ') || 'Priorities & dates'
    $('start-projects').querySelector('small').textContent = active ? `${active} active · ${data.projects.length} projects` : 'Project plans & updates'
    capture.disabled = $('jump-capture').disabled = !planner.available()
    if (dialog.open && $('start-heading').textContent === 'Today') drawToday(snapshot)
  }
  const captureNote = () => planner.capture()
  today.onclick = openToday
  capture.onclick = captureNote
  resume.onclick = continueWork
  $('jump-capture').onclick = () => { $('compass').close(); captureNote() }
  $('jump-continue').onclick = () => { $('compass').close(); continueWork() }
  planner.observe(refresh)
  signal.addEventListener('abort', () => {
    recent.clear()
    list.replaceChildren()
    close()
  }, { once: true })
  return {
    close, refresh,
    visit(hash) {
      if (routes.has(hash)) remember(hash, routes.get(hash), hash === '#photos=review' ? review.resume : () => go(hash))
    },
    guide(file) {
      if (data.files.includes(file)) remember(file, file.name, () => show(file))
    },
    actions() {
      return [
        ...(planner.available() ? [{ name: 'Quick capture', also: ['new note', 'add note', 'save link'], run: captureNote }] : []),
        { name: 'Find quick notes', also: ['find notes', 'search notes'], run: planner.findNotes },
        { name: 'Continue', also: ['recent destinations', 'resume'], run: continueWork },
        { name: 'Today', goal: 'priorities due dates highlighted tasks', run: openToday },
      ]
    },
  }
}
