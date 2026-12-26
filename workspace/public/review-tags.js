import { validReviewTags } from './photo-progress.js'

// Count private tags on the open occurrences only. A saved location with
// no current listing and tags supplied by a provider stay out of this list.
export function bindReviewTags({ element, button, editDialog, close, tagsFor, normalize, byName, count, number }) {
  const index = new Map()
  function refresh(sources) {
    index.clear()
    for (const source of sources.values()) for (const item of source.items) {
      for (const tag of tagsFor(item)) {
        const key = normalize(tag)
        if (!index.has(key)) index.set(key, { key, tag, uses: 0 })
        index.get(key).uses++
      }
    }
  }

  // One picker for both a tag filter and a multi-tag edit. Mount choices
  // one page at a time, and let a search reach the whole vocabulary.
  function picker(options, caption, pressed, choose) {
    const list = element('div'), search = element('input')
    list.className = 'pr-tags pr-scroll'
    list.hidden = !options.length
    Object.assign(search, { type: 'search', placeholder: 'Find a review tag', autocomplete: 'off', spellcheck: false, maxLength: 64 })
    search.setAttribute('aria-label', search.placeholder)
    search.hidden = options.length <= 24
    let matches = options
    const controls = new Map()
    const more = button('Show more tags', () => show(true))
    function update() {
      for (const [key, control] of controls) control.setAttribute('aria-pressed', String(!!pressed(key)))
    }
    function show(focus) {
      more.remove()
      const start = controls.size
      for (const option of matches.slice(start, start + 24)) {
        const control = button(caption(option), () => choose(option))
        controls.set(option.key, control)
        list.append(control)
      }
      if (!matches.length) list.append(element('small', 'No matching review tags.'))
      if (controls.size < matches.length) list.append(more)
      update()
      if (focus) list.children[start].focus()
    }
    search.oninput = () => {
      const term = normalize(search.value.trim())
      matches = options.filter(({ key }) => key.includes(term))
      controls.clear()
      list.replaceChildren()
      show(false)
      list.scrollTop = 0
    }
    show(false)
    return { search, list, update }
  }
  function actions(first, second) {
    const row = element('div')
    row.className = 'pr-tag-actions'
    row.append(first, second, button('Cancel', close))
    return row
  }
  function filter(current, select) {
    const choose = value => { close(); select(value) }
    const options = [...index.values()].sort((a, b) => b.uses - a.uses || byName.compare(a.tag, b.tag))
    const { search, list } = picker(options, row => `${row.tag} · ${number(row.uses)}`,
      key => current && normalize(current) === key, row => choose(row.tag))
    const all = button('Clear tag filter', () => choose(undefined))
    all.disabled = current === undefined
    const untagged = button('No review tags', () => choose(''))
    editDialog('Filter by review tag', element('small', 'Counts cover all open listings. Your other filters still apply.'),
      search, list, actions(untagged, all))
    if (!search.hidden) search.focus()
  }

  function edit(items, save) {
    const label = element('label', 'Review tags, separated by commas')
    const input = element('input')
    input.id = 'review-tag-input'
    input.autocomplete = 'off'
    input.spellcheck = false
    input.maxLength = 32 * 64 + 31 * 2
    label.append(input)
    const error = element('small'), totals = element('small')
    error.role = 'alert'
    totals.role = 'status'
    const readTags = () => input.value.split(',').map(tag => tag.trim()).filter(Boolean)
    const counts = new Map()
    const before = items.map(item => {
      const tags = tagsFor(item), keys = new Set(tags.map(normalize))
      for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
      return { tags, keys }
    })
    const hint = element('small', 'Reuse a tag · Counts show how many selected images have it.')
    hint.hidden = !index.size
    const uses = row => counts.get(row.key) ?? 0
    const options = [...index.values()].sort((a, b) => uses(b) - uses(a) || b.uses - a.uses || byName.compare(a.tag, b.tag))
    let selected = new Set()
    const choices = picker(options, row => `${row.tag} · ${number(uses(row))} of ${number(items.length)}`,
      key => selected.has(key), ({ key, tag }) => {
        const tags = readTags()
        const next = selected.has(key) ? tags.filter(value => normalize(value) !== key) : [...tags, tag]
        if (next.length > 32) {
          error.textContent = 'Choose up to 32 tags at a time.'
          return
        }
        input.value = next.join(', ')
        update()
      })
    function update() {
      error.textContent = totals.textContent = ''
      const tags = readTags(), keys = tags.map(normalize)
      selected = new Set(keys)
      choices.update()
      if (!tags.length || !validReviewTags(tags)) return
      const add = before.filter(row => keys.some(key => !row.keys.has(key))).length
      const remove = before.filter(row => keys.some(key => row.keys.has(key))).length
      totals.textContent = `Add to ${count(add, 'image')} · Remove from ${count(remove, 'image')}`
    }
    input.oninput = update
    function apply(remove) {
      const tags = readTags(), keys = new Set(tags.map(normalize))
      const changes = new Map()
      before.forEach(({ tags: prior, keys: old }, i) => {
        const next = remove ? prior.filter(tag => !keys.has(normalize(tag))) : [...prior, ...tags.filter(tag => !old.has(normalize(tag)))]
        if (next.length !== prior.length) changes.set(items[i], next)
      })
      if (!tags.length || !validReviewTags(tags) || ![...changes.values()].every(validReviewTags)) {
        error.textContent = 'Use up to 32 distinct tags per image, each 1–64 characters.'
      } else if (!changes.size) {
        error.textContent = remove ? 'None of the selected images have these tags.' : 'All selected images already have these tags.'
      } else return save(changes)
      input.focus()
    }
    const add = button('Add tags', () => apply(false))
    add.className = 'primary compact'
    editDialog(`Tag ${count(items.length, 'image')}`, label, error, hint, choices.search, choices.list, totals,
      element('small', 'Review tags appear in private exports. Source tags stay unchanged.'),
      actions(add, button('Remove tags', () => apply(true))))
    input.focus()
  }
  return { refresh, filter, edit, available: () => !!index.size }
}
