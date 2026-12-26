import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildConnections, componentsFor } from './connections.mjs'
import { assetsFor, guides, posterFor } from './previews.mjs'

const root = resolve(import.meta.dirname, '..')
const registryPath = 'project-registry.md'
// Resolve old local references only. These aliases grant no access to a
// project page, directory, chat source or public destination.
export const projectMoves = new Map([['cove', 'barry']])
const names = new Map([['bho', 'BHO'], ['gallery', 'Blonien Cove']])
const documents = [
  [registryPath, 'Project registry'],
  ['README.md', 'InnerSanctum overview'],
  ['docs/roadmap.md', 'Roadmap'],
  ['docs/operator-guide.md', 'Operator guide'],
  ['docs/knowledge.md', 'Keeping and finding knowledge'],
  ['workspace/synology-photos.md', 'Synology Photos API'],
  ['workspace/file-station.md', 'Synology File Station API'],
  ['workspace/atproto-spaces.md', 'AT Protocol Spaces'],
  ['workspace/global-photos.md', 'Global photos plan'],
  ['workspace/immich/README.md', 'Immich on the Mac Studio · paused trial'],
  ['workspace/photo-inventory.md', 'Photo inventory and Synology copies'],
  ['workspace/lightroom.md', 'Lightroom bulk export and recovery'],
  ['workspace/media-archive.md', 'Photo archive recovery, storage and access'],
  ['workspace/archive-catalog.md', 'Cataloging drives and other archives'],
  ['workspace/library-design.md', 'Exploring projects and files'],
  ['workspace/data-sources.md', 'Data sources and access'],
  ['workspace/graph-research.md', 'Graph research for the Studio project map'],
  ['workspace/finance.md', 'Household finance with Sure'],
  ['workspace/knowledge-sources.md', 'Notion, Logseq and Obsidian'],
  ['workspace/mailbox.md', 'mailbox.org access'],
  ['workspace/logic-pro.md', 'Logic Pro projects and recordings'],
  ['workspace/local-llm.md', 'Local LLM integration for Inner Sanctum'],
  ['workspace/home-assistant.md', 'Home Assistant'],
  ['workspace/oasis/README.md', 'Oasis Side Table setup'],
  ['workspace/nest/README.md', 'Nest thermostat and Google Home setup'],
  ['docs/3d-home.md', '3D home model'],
  ['docs/home-design.md', 'Designing Home'],
  ['docs/subkey-storage.md', 'Subkey storage review'],
]

const descriptions = new Map([
  ['musky-theory', ['iPhone · Field log', 'Log a musky outing offline, compare follows and catches, and explore how barometric pressure affects fishing.']],
  ['bijou', ['iPhone & Mac · Movie journal', 'Rank the films you’ve seen, record a reaction, or play a round of Name That Film.']],
  ['subkey', ['Web · Invite-only beta', 'Meet in person with a musical knock, share a private lounge with friends, and tune in to five eras of radio.']],
  ['landing', ['Website', 'The public home of MatterKeep and the starting point for its workspaces.']],
  ['barry', ['Personal workspace', 'Read and save notes, or browse the eagle artwork and design archive from the retired Cove reader.']],
  ['litigation', ['Workspace demo', 'The MatterKeep litigation demo and its accompanying website.']],
  ['bho', ['Work', 'The BHO desk and its work notes.']],
  ['design', ['Design workspace', 'The MatterKeep design site and signing tools.']],
  ['gallery', ['Photo gallery', 'Browse the standalone site’s photographs, lake guide illustrations, branding, fonts and research data.']],
  ['milestones', ['Game server', 'The multiplayer service for invitations, Guess Along and handoff between players.']],
  ['family-nest', ['Web & iPhone', 'The Family Nest story, waitlist and private trip planner.']],
])

const plain = text => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('`', '').trim()

// The registry describes locations. Only the fixed documents and reviewed
// project guides supply file previews at ordinary sign-in.
export function catalog() {
  const files = documents.map(([path, name]) => {
    const absolute = resolve(root, path)
    if (realpathSync(absolute) !== absolute) throw new Error('Unexpected document link')
    return { path, name, text: readFileSync(absolute, 'utf8') }
  })
  const projects = new Map()
  const registry = files.find(file => file.path === registryPath)
  for (const line of registry.text.split(/\r?\n/)) {
    const match = line.match(/^\| `([a-z0-9-]+)` \| ([^|]+) \| ([^|]+) \|(?: ([^|]+) \|)?$/)
    if (!match) continue
    const [, alias, value, source, guidance] = match
    const urls = [...value.matchAll(/<(https:\/\/[^>\s]+)>/g)].map(match => match[1])
    if (guidance && (urls.length || value === 'Native app')) {
      const [kind, summary] = descriptions.get(alias) ?? ['Project', '']
      const name = names.get(alias) ?? alias.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase())
      const socket = value.match(/`(wss:\/\/[^`]+)`/)?.[1]
      const locations = [...guidance.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1])
      projects.set(alias, {
        alias, name, kind, summary, address: urls[0]?.slice(8) ?? value,
        links: socket ? [] : urls, socket, source: plain(source).replace(/^\. · /, 'InnerSanctum · '),
        guidance: plain(guidance), locations, assets: assetsFor(alias), poster: posterFor(alias), components: componentsFor(alias),
      })
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(value) && projects.has(alias)) {
      const project = projects.get(alias)
      project.date = value
      project.note = plain(source)
    }
  }
  const items = [...projects.values()]
  files.push(...guides.filter(guide => projects.has(guide.alias)))
  // These are reading and planning destinations only. They never become
  // registry aliases, file roots, task destinations or Chat sources.
  const gallery = projects.get('gallery')
  const places = {
    cabin: { name: gallery?.name ?? 'Cabin', source: 'SimLake · Exterior study',
      notes: {
        outer: 'Select a level to see the footprint beneath the roof. SimLake opens separately with its own sign-in.',
        upper: 'Upper footprint and deck. The section is illustrative; room divisions are unknown.',
        lower: 'Lower footprint at the walkout. The section is illustrative; room divisions are unknown.',
      },
      visit: gallery?.links.includes('https://bloniencove.com/') ? 'https://bloniencove.com/simlake/#yard' : null },
    house: { name: 'Home' },
  }
  const briefs = [
    { path: 'workspace/global-photos.md', status: 'Active',
      goal: 'Keep RAW, HEIC and video originals on Synology NAS. In Gather photos, choose NAS files · Mac Studio to preview Canon CR2s via File Station over Tailscale. Verify reader access and iPhone viewing. DSM recovery for SMB is on hold. Leave SFTP off. Test temporary LightCraft sessions. The Immich trial is paused.' },
    { path: 'docs/home-design.md', status: 'Approved',
      goal: 'Home starts in Daily. Choose Gallery for photos and posters or Agenda for tasks and appointments.' },
    { path: 'workspace/archive-catalog.md', status: 'Planned',
      goal: 'Catalog old USB drives, backups and physical collections. Track gaps and verified copies.' },
    { path: 'workspace/library-design.md', status: 'Guide',
      goal: 'Zoom into the project graph. Check progress, follow connections, inspect files in File X-Ray and choose a cover.' },
    { path: 'workspace/data-sources.md', status: 'Guide',
      goal: 'Check source boundaries, credentials, connection options and coverage gaps. Keep originals in place.' },
    { path: 'workspace/graph-research.md', status: 'Research',
      goal: 'Compare Groma, PyGraphistry, Graphiti and Gephi for private graph queries, visual exploration and dated evidence.' },
    { path: 'workspace/finance.md', status: 'Manual setup',
      goal: 'Prepare a manual CSV import for Sure. Review household net worth, daily transactions, spending and refunds. Check statements and compare retirement dates. Read about backups, recovery, Wealthfolio and Actual Budget.' },
    { path: 'workspace/atproto-spaces.md', status: 'Research',
      goal: 'Check ATProto Spaces membership and private channels. Review Airspace and Colibri with the read-only provider.' },
    { path: 'workspace/knowledge-sources.md', status: 'Future',
      goal: 'Find notes, databases, graphs and vaults. Follow links back to the source.' },
    { path: 'workspace/mailbox.md', status: 'Optional',
      goal: 'Read recent inbox headers on Home. Keep mailbox.org credentials in Mac Keychain. Review setup and how to disconnect.' },
    { path: 'workspace/logic-pro.md', status: 'Future',
      goal: 'Find music sessions, preview audio mixes and check for missing media assets.' },
    { path: 'workspace/local-llm.md', status: 'Future', interest: 'Local LLM',
      goal: 'Verify local Chat with synthetic text, then check sources, speed and proposed actions.' },
    { path: 'workspace/home-assistant.md', status: 'Optional', place: true,
      goal: 'Check the Green, Automations and ESPHome. Find HDHomeRun tuners and saved channels. Review TV controls, network sources, Google Cast speakers, the Aura frame and Oasis side table.' },
    { path: 'docs/3d-home.md', status: 'Guide', place: true,
      goal: 'Explore the house exterior, main floor and plan. Read the room guide or switch to the separate cabin study.' },
  ]
  return { projects: items, moves: [...projectMoves], files, registryPath, connections: buildConnections(items), places, briefs }
}
