// Build paths only from the authorized snapshot. Never join names, dates,
// filenames or folders. A common resource retains a separate fact per end.
export function projectBridges(projects, connections, state) {
  const bridges = []
  function add(bridge) {
    const ends = bridge.ends.filter(end => projects.has(end.alias))
    if (new Set(ends.map(end => end.alias)).size < 2) return
    bridges.push({ ...bridge, ends: ends.map(end => ({ ...end, project: projects.get(end.alias) })) })
  }
  const files = new Map([...(state?.targets ?? []), ...(state?.files ?? [])].map(row => [row.item.id, row.item]))
  for (const { item, display, reviewed } of state?.files ?? []) {
    const ends = display.projects.map(link => ({
      alias: link.to, kind: link.kind, reason: `Owner · ${reviewed} · ${link.reason}`,
    }))
    if (item.alias && !ends.some(end => end.alias === item.alias)) {
      ends.unshift({ alias: item.alias, kind: 'contains', reason: `Mac inventory · ${item.path}` })
    }
    add({ key: `file:${item.id}`, name: item.name, item, ends })
    for (const link of display.relations) {
      const other = files.get(link.to)
      if (!other || !item.alias || !other.alias) continue
      add({ key: `lineage:${item.id}:${other.id}`, name: `${item.name} · ${other.name}`,
        kind: link.kind, reason: `Owner · ${reviewed} · ${link.reason}`,
        ends: [item, other].map(file => ({ alias: file.alias, item: file, reason: `Mac inventory · ${file.path}` })) })
    }
  }
  for (const { alias, display, reviewed } of state?.projects ?? []) {
    for (const { to, kind, reason } of display.relations) {
      add({ key: `project:${alias}:${to}`, kind, reason: `Owner · ${reviewed} · ${reason}`,
        ends: [{ alias }, { alias: to }] })
    }
  }
  for (const resource of connections) {
    const location = ['host', 'checkout'].includes(resource.kind)
    const ends = resource.entries.map(({ alias, component, relation, date, detail }) => {
      const part = projects.get(alias)?.components?.find(part => part.key === component)
      return { alias, kind: relation || resource.kind, part: part?.name,
        reason: ['Registry', date, part?.name, detail].filter(Boolean).join(' · ') }
    })
    add({ key: `resource:${resource.id}`, name: resource.name, resource, location, ends })
  }
  return bridges
}

export function directed(kind) {
  return ['requires', 'uses', 'used', 'references', 'derived', 'revision'].includes(kind)
}
