// Component keys are local to a registry alias. Locations are never project
// identities, and adding a component here grants no file or network access.
const components = new Map([
  ['landing', [['site', 'Public website', 'The entry point for the MatterKeep workspaces.']]],
  ['barry', [
    ['desk', 'Personal desk', 'Personal notes and the Notes Save workflow.'],
    ['archive', 'Cove archive', 'Artwork, design notes and reference code from the retired reader in Personal/Cove/.'],
  ]],
  ['bho', [['desk', 'Work desk', 'Work notes and the BHO Notes Save workflow.']]],
  ['litigation', [
    ['demo', 'Litigation demo', 'The demo application in Demo/.'],
    ['site', 'Website', 'The companion site in website/.'],
  ]],
  ['design', [['site', 'Design site', 'Design workspace and signing tools.']]],
  ['gallery', [['site', 'Standalone gallery', 'The Blonien Cove gallery on its own domain.']]],
  ['milestones', [['game', 'Game server', 'The multiplayer WebSocket endpoint for invitations and play.']]],
  ['family-nest', [
    ['web', 'Hosted site and planner', 'The public story, waitlist and private trip planner.'],
    ['api', 'Trip API', 'Trip details, location sharing, check-ins and the photo album.'],
    ['ios', 'iPhone app', 'Native trip screens and the calendar pilot.'],
  ]],
  ['musky-theory', [
    ['site', 'Website', 'The website publishes a separate snapshot. Its guide covers Cloudflare Tunnel.'],
    ['ios', 'iPhone pilot', 'A field log for recording outings offline.'],
  ]],
  ['bijou', [
    ['ios', 'iPhone app', 'The mobile movie journal.'],
    ['mac', 'Mac app', 'The desktop movie journal.'],
  ]],
  ['subkey', [['web', 'Browser app', 'The invite-only beta uses the party folder and shared lounge code.']]],
])

export function componentsFor(alias) {
  return (components.get(alias) ?? []).map(([key, name, detail]) => ({ key, name, detail }))
}

// A recorded use (e.g. a playtest) is weaker evidence than a hosting requirement.
// Each interpretation is pinned to a date and complete sentences in the registry.
const resources = new Map([
  ['docker', 'Docker'],
  ['mac-session', 'Mac session'],
  ['notes-save', 'InnerSanctum Notes Save'],
  ['family-tunnel', 'Cloudflare Tunnel · familynest-lounge'],
  ['game-tunnel', 'Cloudflare Tunnel · milestones-lounge'],
  ['public-service', 'MatterKeep public service'],
])
const operations = [
  {
    alias: 'family-nest', component: 'web', date: '2026-12-21', relation: 'requires',
    evidence: ['Hosting requires the logged-in development Mac, Docker and familynest-lounge.'],
    uses: {
      docker: 'The registry lists Docker as a requirement for hosting the site.',
      'mac-session': 'Hosting requires a logged-in development Mac.',
      'family-tunnel': 'The site’s hosting requirements include the familynest-lounge tunnel.',
    },
  },
  {
    alias: 'milestones', component: 'game', date: '2026-12-17', relation: 'used',
    evidence: [
      'Build 12 playtest deployment (4a3588a) used the dedicated milestones-lounge tunnel to 127.0.0.1:8787 on the development Mac.',
      'Both jobs are session-only.',
    ],
    uses: {
      'mac-session': 'The game and tunnel ran on the development Mac for the playtest session only.',
      'game-tunnel': 'The milestones-lounge tunnel carried the WebSocket playtest.',
    },
  },
  {
    alias: 'barry', component: 'desk', date: '2026-11-24', relation: 'used',
    evidence: ['The Notes Save rollout records the Personal Notes-only successor and a verified signed-in Save.'],
    uses: { 'notes-save': 'A signed-in save was verified for Personal notes.' },
  },
  {
    alias: 'bho', component: 'desk', date: '2026-11-24', relation: 'used',
    evidence: ['The Notes Save rollout records a verified BHO Notes Source Save through InnerSanctum.'],
    uses: { 'notes-save': 'BHO Notes Source Save was verified through InnerSanctum.' },
  },
  {
    alias: 'landing', component: 'site', date: '2026-12-22', relation: 'used',
    evidence: ['Guide/public-site/DEPLOYMENT.md records the chooser update on system/com.matterkeep.public; HTTPS apex and chooser returned 200.'],
    uses: { 'public-service': 'The publication record names system/com.matterkeep.public.' },
  },
]

// A single relation supplies both the project view and the reverse lookup.
// Group exact routing locations independently from operating requirements.
export function buildConnections(projects) {
  const records = new Map(projects.map(project => [project.alias, project]))
  const operating = new Map()
  for (const { alias, component, relation, date, uses, evidence } of operations) {
    const project = records.get(alias)
    if (project?.date !== date || !project.components.some(part => part.key === component)) continue
    const sentences = project.note?.split(/(?<=\.)\s+/)
    if (!evidence.every(sentence => sentences?.includes(sentence))) continue
    for (const [id, detail] of Object.entries(uses)) {
      if (!operating.has(id)) operating.set(id, [])
      operating.get(id).push({ alias, component, relation, date, detail })
    }
  }
  const connections = []
  for (const [id, name] of resources) {
    if (operating.has(id)) connections.push({ id, kind: 'operation', name, entries: operating.get(id) })
  }

  const locations = new Map()
  function addLocation(kind, name, alias, detail) {
    const key = `${kind}:${name}`
    if (!locations.has(key)) locations.set(key, { kind, name, entries: [] })
    locations.get(key).entries.push({ alias, detail })
  }
  for (const { alias, source, links, socket } of projects) {
    const [checkout, folder, branch] = source.split(' · ')
    if (checkout && folder && branch) addLocation('checkout', checkout, alias, folder)
    const routes = new Map()
    for (const address of socket ? [socket] : links) {
      const url = URL.parse(address)
      if (!url || url.username || url.password || !['https:', 'wss:'].includes(url.protocol)) continue
      const { host, pathname } = url
      if (!routes.has(host)) routes.set(host, [])
      routes.get(host).push(pathname)
    }
    for (const [host, paths] of routes) addLocation('host', host, alias, paths.join(' · '))
  }

  for (const { kind, name, entries } of locations.values()) {
    if (entries.length < 2) continue
    // Encode the exact identity without conflating punctuation or case.
    const id = `${kind}-${Buffer.from(name).toString('base64url')}`
    connections.push({ id, kind, name, entries })
  }
  return connections
}
