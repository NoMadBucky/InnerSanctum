// A choice is one project on one occurrence. The project and evidence
// controls operate on the same checkboxes, including across page boundaries.
export function bindReviewPicker({ element, button, count, number, editDialog, close, imageChoice,
  projects, decision, changeLinks, selectionLimit }) {
  function manual(items, job) {
    const list = element('div')
    list.className = 'pr-choices pr-scroll'
    const checked = new Set()
    const apply = button('Link to selection', () => {
      if (!job.aborted && checked.size) changeLinks(new Map(items.map(item => [item, checked])), 'projects')
    })
    apply.className = 'primary compact'
    apply.disabled = true
    for (const [alias, item] of projects) {
      const label = element('label', item.name)
      const box = element('input')
      box.type = 'checkbox'
      if (items.every(item => decision(item)?.projects?.includes(alias))) {
        box.disabled = true
        label.append(element('small', 'Already confirmed'))
      }
      box.onchange = () => {
        if (box.checked) checked.add(alias)
        else checked.delete(alias)
        apply.disabled = !checked.size
      }
      label.prepend(box)
      list.append(label)
    }
    const actions = element('div')
    actions.className = 'pr-link-actions'
    actions.append(apply, button('Cancel', close))
    editDialog(`Link ${count(items.length, 'image')}`, element('small', 'Add the checked projects to every selected image in Review. Other links stay in place.'),
      list, actions)
  }

  function groups(items, label) {
    const group = element('select')
    group.className = 'pr-group'
    group.setAttribute('aria-label', label)
    for (let start = 0; start < items.length; start += selectionLimit) {
      const end = Math.min(start + selectionLimit, items.length)
      const range = start + 1 === end ? `Image ${number(end)}` : `Images ${number(start + 1)}–${number(end)}`
      group.add(new Option(`${range} of ${number(items.length)}`, start))
    }
    return group
  }
  function selectGroup(items, current, select) {
    const group = groups(items, 'Image group')
    group.selectedIndex = Math.floor(current / selectionLimit)
    const limits = element('div')
    limits.className = 'pr-scroll pr-choices'
    const apply = button('', () => {
      const start = Number(group.value)
      close()
      select(items.slice(start, start + selectionLimit), start)
    })
    apply.className = 'primary compact'
    group.onchange = () => {
      const start = Number(group.value), end = Math.min(start + selectionLimit, items.length)
      limits.replaceChildren(imageChoice(items[start], null, end === start + 1 ? 'Only image' : 'First image'))
      if (end > start + 1) limits.append(imageChoice(items[end - 1], null, 'Last image'))
      apply.textContent = `Select ${count(end - start, 'image')}`
    }
    group.onchange()
    const actions = element('div')
    actions.className = 'pr-link-actions'
    actions.append(apply, button('Cancel', close))
    editDialog('Select a group', element('small', `Up to ${number(selectionLimit)} images in the current filter and sort order. You can uncheck individual images before making changes.`),
      group, limits, actions)
    group.focus({ preventScroll: true })
  }
  function suggest(items, job, evidence, projectFilter = '') {
    if (items.length <= selectionLimit) return showGroup(items, job, evidence, projectFilter)
    // Browse later matches without deciding earlier ones. Only the visible
    // group is submitted. Retain the checked aliases, never whole DOM trees,
    // while moving between groups in the same dialog.
    const saved = new Map(), group = groups(items, 'Suggestion group')
    function show() {
      const start = Number(group.value)
      const batch = items.slice(start, start + selectionLimit)
      const selected = showGroup(batch, job, evidence, projectFilter, group, saved.get(start))
      group.onchange = () => {
        if (job.aborted) return
        saved.set(start, selected)
        show()
        group.focus({ preventScroll: true })
      }
    }
    show()
  }

  function showGroup(batch, job, evidence, projectFilter, group, prior) {
    const rows = []
    // Keep the displayed reasons and targets fixed for this edit, even if
    // a new thumbnail supplies another checksum while the dialog is open.
    for (const item of batch) {
      for (const { alias, reason } of evidence.get(item).suggestions) {
        if (projectFilter && projectFilter !== alias) continue
        rows.push({ item, alias, reason })
      }
    }
    if (!rows.length) return manual(batch, job)
    return chooseLinks(rows, job, { batch, group, prior })
  }

  // Only explicit, still-visible choices can be reset. A folder, catalog
  // or File X-Ray link survives even if its Review confirmation is removed.
  function revise(items, job) {
    const rows = []
    for (const item of items) {
      const saved = decision(item)
      for (const [field, reason] of [['projects', 'Confirmed in Review'], ['dismissed', 'Dismissed in Review']]) {
        for (const alias of saved?.[field] ?? []) if (projects.has(alias)) rows.push({ item, alias, reason })
      }
    }
    if (rows.length) chooseLinks(rows, job, { reset: true })
  }

  function chooseLinks(rows, job, { batch, group, prior, reset = false }) {
    for (const row of rows) {
      const box = row.box = element('input')
      box.type = 'checkbox'
      box.checked = !reset && (!prior || !!prior.get(row.item)?.has(row.alias))
      box.onchange = update
    }
    const selections = new Map(), controls = new Map()
    const noun = reset ? 'choice' : 'link'
    function apply(action) {
      if (!job.aborted && selections.size) changeLinks(selections, action)
    }
    const accept = reset ? button('Reset checked choices', () => apply('reset')) : button('Confirm links', () => apply('projects'))
    const dismiss = reset ? null : button('Dismiss suggestions', () => apply('dismissed'))
    accept.className = 'primary compact'
    const total = element('strong')
    total.role = 'status'
    function update() {
      selections.clear()
      let n = 0
      for (const { item, alias, box } of rows) {
        if (!box.checked) continue
        if (!selections.has(item)) selections.set(item, new Set())
        selections.get(item).add(alias)
        n++
      }
      for (const [control, group] of controls) {
        control.checked = group.every(row => row.box.checked)
        control.indeterminate = !control.checked && group.some(row => row.box.checked)
      }
      accept.disabled = !n
      if (dismiss) dismiss.disabled = !n
      toggle.textContent = n ? 'Uncheck all' : 'Check all'
      total.textContent = `${count(n, noun)} across ${count(selections.size, 'image')}`
    }
    function check(group, value) {
      for (const row of group) row.box.checked = value
      update()
    }
    function groupChoice(title, group) {
      const label = element('label', title), box = element('input')
      box.type = 'checkbox'
      box.onchange = () => check(group, box.checked)
      controls.set(box, group)
      label.prepend(box)
      return label
    }
    const toggle = button('Uncheck all', () => check(rows, !selections.size))
    const tools = element('div'), reasons = element('div'), list = element('div')
    tools.className = 'pr-line'
    tools.append(toggle)
    reasons.hidden = true
    const byReason = Map.groupBy(rows, row => row.reason)
    if (byReason.size > 1) {
      reasons.id = 'review-reasons'
      reasons.setAttribute('role', 'group')
      reasons.setAttribute('aria-label', reset ? 'Saved choices by decision' : 'Links by evidence')
      const show = button(reset ? 'Check by decision' : 'Check by evidence', () => {
        reasons.hidden = !reasons.hidden
        show.setAttribute('aria-expanded', String(!reasons.hidden))
      })
      show.setAttribute('aria-expanded', 'false')
      show.setAttribute('aria-controls', reasons.id)
      tools.append(show)
      for (const [reason, group] of byReason) reasons.append(groupChoice(`${reason} · ${count(group.length, noun)}`, group))
    }
    list.className = 'pr-choices'
    const byProject = Map.groupBy(rows, row => row.alias)
    for (const [alias, group] of byProject) {
      const block = element('details')
      block.open = byProject.size === 1 || group.length < 6 && byProject.size < 4
      const name = projects.get(alias).name
      const summary = element('summary', `${name} · ${count(group.length, 'image')}`)
      summary.append(element('small', [...new Set(group.map(row => row.reason))].join(' · ')))
      block.append(summary, groupChoice(`All for ${name}`, group))
      for (const { item, box, reason } of group) block.append(imageChoice(item, box, reason))
      list.append(block)
    }
    // Keep the total and both decisions in reach while inspecting a long
    // list. The evidence groups scroll with the projects on small screens.
    const proposals = element('div'), actions = element('div')
    proposals.className = 'pr-proposals pr-scroll'
    if (group) proposals.append(group)
    proposals.append(tools, reasons, list)
    actions.className = 'pr-link-actions'
    actions.append(accept, dismiss ?? button('Cancel', close))
    update()
    if (reset) {
      editDialog('Saved project choices',
        element('small', 'Reset only the checked confirmations or dismissals. Suggestions may return. Folder, catalog and File X-Ray links stay in place.'),
        proposals, total, actions)
      return
    }
    const other = element('div')
    other.className = 'pr-line'
    other.append(button('Choose projects manually', () => manual(batch, job)), button('Cancel', close))
    const note = group ? 'Only checked links in the current group change. Other groups stay undecided.' :
      'Only checked links change. Decisions stay private to Photo review.'
    editDialog('Review project suggestions', element('small', note), proposals, total, actions, other)
    return selections
  }
  return { manual, suggest, revise, selectGroup }
}
