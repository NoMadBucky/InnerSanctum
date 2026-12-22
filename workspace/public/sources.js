const $ = selector => document.querySelector(selector)

// The review dialog owns a draft. Only Apply changes what will be included
// with the next message, and no text is sent to Studio while picking sources.
export function bindSources({ projects, element, macFiles, change, hasMessages, signal }) {
  const dialog = $('#sources')
  const choose = $('#choose-sources')
  const summary = $('#shared-sources')
  const list = $('#source-projects')
  const excerpts = $('#source-excerpts')
  const review = $('#source-review')
  const notice = $('#source-notice')
  const apply = $('#apply-sources')
  const clear = $('#remove-sources')
  const browse = $('#source-browse')
  const boxes = new Map()
  let pages = []
  let files = []
  let candidates = []

  function checkbox(label, checked) {
    const row = element('label')
    const input = element('input')
    input.type = 'checkbox'
    input.checked = checked
    input.onchange = refresh
    row.append(input, label)
    return { input, row }
  }
  function payload(selected = pages, included = files) {
    if (!selected.length && !included.length) return undefined
    return { projects: selected, files: included.map(({ token, start, end }) => ({ token, start, end })) }
  }
  function draft() {
    const selected = [...boxes].filter(([, box]) => box.checked).map(([alias]) => alias)
    const included = candidates.filter(({ input }) => input.checked).map(({ file }) => file)
    const changed = JSON.stringify(payload(selected, included)) !== JSON.stringify(payload())
    return { selected, included, changed }
  }
  function refresh() {
    const { selected, included, changed } = draft()
    const texts = selected.map(alias => projects.get(alias).chatText)
    const length = [...texts, ...included.map(file => file.text)].reduce((sum, text) => sum + text.length, 0)
    review.replaceChildren(...included.map(file => element('pre', `${file.label}\n${file.text}`)),
      ...texts.map(text => element('pre', text)))
    const tooMany = included.length > 4 || length > 12_000
    apply.disabled = tooMany
    apply.textContent = !changed ? 'Done' : hasMessages() ? 'Start new chat' : length ? 'Use sources' : 'Use chat only'
    clear.disabled = !length
    // Don't silently discard unsaved changes when switching to Files.
    browse.hidden = !macFiles || changed
    notice.textContent = tooMany ? 'Choose up to 4 excerpts and 12,000 characters in total.'
      : changed && hasMessages() ? 'Changing access clears the current conversation, including any draft.'
        : length ? `${length.toLocaleString()} characters · Shared only when you send a message.`
          : 'Only your chat messages will be shared.'
  }
  function display() {
    summary.replaceChildren()
    if (!pages.length && !files.length) summary.textContent = 'Conversation only'
    for (const alias of pages) summary.append(element('span', projects.get(alias).name))
    for (const file of files) summary.append(element('span', file.label))
    $('#chat-context').textContent = pages.length + files.length
      ? `Using ${pages.length + files.length} selected source${pages.length + files.length === 1 ? '' : 's'}` : 'Conversation only'
  }
  function open(project, excerpt) {
    discard()
    for (const { name, alias } of projects.values()) {
      const { input, row } = checkbox(name, pages.includes(alias) || alias === project)
      boxes.set(alias, input)
      list.append(row)
    }
    const choices = excerpt ? [excerpt, ...files.filter(file => file.token !== excerpt.token)] : files
    candidates = choices.map(file => ({ file, ...checkbox(file.label, true) }))
    excerpts.replaceChildren(...candidates.map(candidate => candidate.row))
    if (choices.length) excerpts.prepend(element('strong', 'File excerpts'))
    refresh()
    dialog.showModal()
    dialog.querySelector('.fields').scrollTop = 0
    if (excerpt) review.scrollIntoView({ block: 'nearest' })
  }
  function discard() {
    candidates = []
    review.replaceChildren()
    excerpts.replaceChildren()
    list.replaceChildren()
    boxes.clear()
  }
  function reset() {
    dialog.close()
    discard()
    pages = []
    files = []
    if (!signal.aborted) display()
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclose = () => { if (!dialog.open) discard() }
  browse.querySelector('a').onclick = () => {
    dialog.close()
    $('#preview').close()
  }
  choose.onclick = () => open()
  clear.onclick = () => {
    for (const box of boxes.values()) box.checked = false
    for (const { input } of candidates) input.checked = false
    refresh()
  }
  apply.onclick = () => {
    const { selected, included, changed } = draft()
    if (changed) {
      change()
      pages = selected
      files = included
    }
    display()
    dialog.close()
    if (location.hash !== '#chat') location.hash = '#chat'
    else if (!$('#compose').hidden) $('#prompt').focus()
  }
  display()
  return { open, reset, payload, close: () => dialog.close() }
}
