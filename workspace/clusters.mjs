const exampleGroups = 12
const exampleLimit = 3

function visual(item) {
  // Library PDFs are documents with a pages flag. Minimal records may only have a path.
  return item.kind === 'image' || (item.pages ?? /\.pdf$/i.test(item.path))
}

function compareExamples(a, b) {
  return Number(visual(b)) - Number(visual(a)) || b.modified - a.modified
}

// Keep just the best three as matches arrive. Ties retain the search order.
function addExample(examples, item) {
  let index = examples.length
  while (index && compareExamples(item, examples[index - 1]) < 0) index--
  if (index === exampleLimit || examples.some(example => example.id === item.id)) return
  examples.splice(index, 0, item)
  if (examples.length > exampleLimit) examples.pop()
}

// Search has already restricted every path to prefix. Each occurrence belongs
// to one immediate child folder or, for a direct file, one kind.
export function clusters(matches, prefix, page = 0) {
  const folders = new Map()
  const kinds = new Map()
  for (const { item, asset } of matches) {
    const end = item.path.indexOf('/', prefix.length)
    const direct = end === -1
    const groups = direct ? kinds : folders
    const name = direct ? item.kind : item.path.slice(prefix.length, end)
    let group = groups.get(name)
    if (!group) {
      group = { type: direct ? 'kind' : 'folder', name, count: 0, bytes: 0, assets: 0, latest: item.modified, examples: [] }
      groups.set(name, group)
    }
    group.count++
    group.bytes += item.size
    if (asset) group.assets++
    group.latest = Math.max(group.latest, item.modified)
    addExample(group.examples, item)
  }

  // Stable sort keeps folders first for equal counts and identical names.
  const result = [...folders.values(), ...kinds.values()]
  result.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const start = Math.min(page, Math.max(0, Math.ceil(result.length / exampleGroups) - 1)) * exampleGroups
  for (let i = 0; i < result.length; i++) {
    if (i < start || i >= start + exampleGroups) result[i].examples.length = 0
  }
  return result
}

// A flat folder of 50,000 photographs has no subfolders to expand.
// Subdivide the requested ordering into disjoint page-aligned ranges.
// The page anchors the selected range even when jumping via the list.
export function branches(matches, prefix, page, groupPage = 0, level = 0) {
  const n = exampleGroups
  const empty = { groups: [], groupPages: 1, groupPage: 0 }
  if (matches.length <= n) {
    // Small projects can show every file and its actual folder on the
    // same map. Avoid a second click through a one-folder photo shoot.
    const folders = clusters(matches, prefix).filter(group => group.type === 'folder')
    if (!folders.length || folders.length > 3) return empty
    return { ...empty, containers: folders.map(group => ({
      ...group, ids: matches.filter(({ item }) => item.path.startsWith(`${prefix}${group.name}/`)).map(({ item }) => item.id),
    })) }
  }
  const groups = clusters(matches, prefix, groupPage)
  if (groups.length > 1 || groups[0].type === 'folder') {
    const groupPages = Math.ceil(groups.length / n)
    groupPage = Math.min(groupPage, groupPages - 1)
    return { groups: groups.slice(groupPage * n, (groupPage + 1) * n), groupPage, groupPages, groupCount: groups.length }
  }
  let span = n
  while (span * n < matches.length) span *= n
  span = Math.max(1, span / n ** level)
  const start = Math.floor(page / span) * span * n
  const end = Math.min(matches.length, start + span * n)
  const result = { ...empty, range: [start + 1, end] }
  if (span === 1) return result
  for (let i = start; i < end; i += span) {
    const last = Math.min(end, i + span)
    const [summary] = clusters(matches.slice(i, last), prefix)
    result.groups.push({ ...summary, type: 'range', name: `${i + 1}–${last}`, page: i / n })
  }
  return result
}
