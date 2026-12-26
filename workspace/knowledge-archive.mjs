// Offline export only. Receive the guarded graph on stdin; no dashboard or
// service access. Keep relative links to the dated reader outside the copy.
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { knowledgePage } from './knowledge-page.mjs'
import { privateFile, privateJSON, validDay } from './preferences.mjs'

function privateDirectory(path) {
  const info = lstatSync(path)
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077) || realpathSync(path) !== path) {
    throw new Error('Expected an owner-only physical directory.')
  }
}

// Direct links are only offered in this copy. Check the fixed local reader
// against the seal before publishing any links to it. Never follow paths
// from the manifest, an archive field or the graph input.
function verifyReader(root, day) {
  privateDirectory(root)
  const digest = bytes => createHash('sha256').update(bytes).digest('hex')
  const seal = privateJSON(root, 'SEALED.json', null, 4096)
  const manifest = privateFile(root, 'SHA256SUMS.txt', 4 * 1024 * 1024)
  if (!manifest || seal?.snapshot !== day || digest(manifest) !== seal.sha256) throw new Error('Invalid seal.')
  const lines = manifest.toString('utf8').split(/\r?\n/).filter(line => line.endsWith('  Start here.html'))
  const reader = privateFile(root, 'Start here.html', 64 * 1024 * 1024)
  if (!reader?.length || lines.length !== 1 || lines[0] !== `${digest(reader)}  Start here.html`) {
    throw new Error('Invalid local reader.')
  }
}

async function build() {
  if (process.stdin.isTTY) throw new Error('Missing input.')
  const parts = []
  let size = 0
  for await (const bytes of process.stdin) {
    size += bytes.length
    if (size > 8 * 1024 * 1024) throw new Error('Graph exceeds size limit.')
    parts.push(bytes)
  }
  const data = JSON.parse(Buffer.concat(parts).toString('utf8'))
  const day = data?.archive?.date
  if (!day || !validDay(day) || typeof data.archive.root !== 'string'
      || !Array.isArray(data.nodes) || !data.nodes.some(node => node.id === data.archive.root) || !Array.isArray(data.links)) {
    throw new Error('Invalid input.')
  }
  const parent = join(homedir(), 'Family History')
  privateDirectory(parent)
  verifyReader(join(parent, `Knowledge archive - ${day}`), day)
  const output = join(parent, `Personal knowledge graph - ${day}.noindex`)
  const file = join(output, 'Start here.html')
  const html = knowledgePage(data)
  mkdirSync(output, { mode: 0o700 })
  writeFileSync(file, html, { mode: 0o600, flag: 'wx', flush: true })
  console.log(file)
}

build().catch(error => {
  console.error(error.code === 'EEXIST' ? 'A graph copy already exists. Keep it separate before rebuilding.'
    : 'Could not create the private archive graph. Check the input, private directories and sealed local reader.')
  process.exitCode = 1
})
