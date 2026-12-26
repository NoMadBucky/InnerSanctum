// Only this view searches note contents. Keep both the query and the
// project filter out of URLs, dashboard search and source requests.
export function bindQuickNotes({ projects, element, action, editor, field, records, tasks, draft }) {
  const $ = id => document.getElementById(id)
  const list = $('note-list'), search = $('note-search'), project = $('note-project'), status = $('note-status')
  const normalize = value => value.normalize().toLowerCase()
  for (const [alias, item] of projects) project.add(new Option(item.name, alias))

  function edit(note, alias = '') {
    editor(note ? 'Edit quick note' : 'Quick capture', () => {
      const text = field('Note', note?.text, 'textarea', [], 2000)
      text.rows = 5
      text.placeholder = 'A thought, question or next step…'
      const target = note?.alias ?? alias
      const options = [...projects].map(([alias, item]) => [alias, item.name])
      const related = field('Related project', target, 'select', [['', 'No project'], ...options])
      if (target && !projects.has(target)) {
        related.value = ''
        related.after(element('small', 'The previous project is unavailable. Choose a new one or save without a project.'))
      }
      const url = field('Web link (optional)', note?.url, 'url')
      url.maxLength = 2048
      url.placeholder = 'https://'
      text.oninput = url.oninput = () => {
        text.setCustomValidity(text.value.trim() || url.value ? '' : 'Enter a note or a web link.')
        let valid = !url.value
        if (url.value) {
          try {
            const link = new URL(url.value)
            valid = /^https?:\/\//i.test(url.value) && !/[\s\\]/.test(url.value) && !link.username && !link.password && link.href.length <= 2048
          } catch {}
        }
        url.setCustomValidity(valid ? '' : 'Use a full HTTP or HTTPS URL without credentials.')
      }
      text.oninput()
      const archive = note && field('Show in', note.archived ? 'archived' : 'open', 'select',
        [['open', 'Current notes'], ['archived', 'Archive']])
      return () => ({ action: 'note', id: note?.id ?? '', text: text.value.trim() || new URL(url.value).hostname, alias: related.value,
        url: url.value.trim(), archived: archive?.value === 'archived' })
    }, note && { action: 'remove-note', id: note.id })
  }

  function draw() {
    const all = records()
    $('new-note').disabled = !all
    list.replaceChildren()
    if (!all) {
      $('note-count').textContent = ''
      return
    }
    const terms = normalize(search.value.trim()).split(/\s+/)
    const matches = all.filter(note => {
      if (status.value && note.archived !== (status.value === 'archived')) return false
      if (project.value && (note.alias || ':none') !== project.value) return false
      const text = normalize([note.text, note.url, projects.get(note.alias)?.name].join(' '))
      return terms.every(term => text.includes(term))
    })
    $('note-count').textContent = `${matches.length} of ${all.length}`
    if (!matches.length) list.append(element('p', all.length ? 'No matching notes. Try another project or status.' : 'Use New note to save your first thought or link.'))
    for (const note of matches) {
      const row = element('article')
      const top = element('div')
      const date = new Date(note.updated)
      const stamp = element('time', date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))
      stamp.dateTime = date.toISOString()
      top.append(stamp)
      if (note.archived) top.append(element('small', 'Archived'))
      if (projects.has(note.alias)) {
        const link = element('a', projects.get(note.alias).name)
        link.href = `#project=${note.alias}`
        top.append(link)
      }
      const actions = element('div')
      actions.append(action('Edit note', () => edit(note)))
      if (tasks?.current?.()?.writable.includes('personal')) {
        actions.append(action('Draft task', () => {
          const [title, ...body] = note.text.split('\n')
          const detail = [title.length > 500 ? note.text : body.join('\n'), note.url].filter(Boolean).join('\n\n')
          draft(title, detail, { projects: [note.alias] })
        }))
      }
      row.append(top, element('p', note.text))
      if (note.url) {
        const link = element('a', note.url)
        link.href = note.url
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        row.append(link)
      }
      row.append(actions)
      list.append(row)
    }
  }
  function reset(alias = '') {
    search.value = ''
    status.value = 'open'
    project.value = projects.has(alias) ? alias : ''
  }
  $('new-note').onclick = () => edit(null, projects.has(project.value) ? project.value : '')
  search.oninput = status.onchange = project.onchange = draw
  return {
    draw, reset,
    capture: alias => edit(null, alias),
    open(alias) {
      reset(alias)
      if (location.hash === '#notes') {
        draw()
        search.focus()
      } else location.hash = '#notes'
    },
  }
}
