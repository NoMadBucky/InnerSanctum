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
  return { projects: items, moves: [...projectMoves], files, registryPath, connections: buildConnections(items) }
}
