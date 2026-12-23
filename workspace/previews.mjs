import { constants } from 'node:fs'
import { open, realpath } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { renderPoster } from './library.mjs'
import { samplePreviews } from './photo-samples/catalog.mjs'

const root = resolve(import.meta.dirname, '..')
const types = {
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
  '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8',
}

// Only these files can be read. The first image in each group is its cover.
// Neither the registry nor a browser request can supply a filesystem path.
const selected = [
  ['musky-theory', '../MuskyTheory', [
    ['outing', 'First outing poster', 'assets/home/first-outing.webp'],
    ['tour', 'First outing tour', 'assets/home/first-outing.mp4'],
    ['field-log', 'Private field log', 'assets/home/field-log.jpg'],
    ['atlas', 'Lure Atlas', 'assets/home/lure-atlas.jpg'],
    ['pilot', 'iPhone home screen', 'assets/home/pilot-screen.webp'],
    ['brief', 'Pilot brief', 'docs/pilot.md'],
  ]],
  ['bijou', 'experiments/barrys-bijou', [
    ['icon', 'iPhone icon', 'Design/BijouMetal-preview.png'],
    ['reel', 'Opening reel', 'Bijou/BijouOpening.mp4'],
    ['mac', 'Mac icon', 'Bijou/Assets.xcassets/AppIcon.appiconset/Mac1024.png'],
    ['marquee', 'Brass marquee', 'Bijou/BijouMetal.icon/Assets/Marquee.png'],
    ['monogram', 'Monogram', 'Bijou/BijouMetal.icon/Assets/Monogram.png'],
    ['guide', 'Movie journal guide', 'README.md'],
  ]],
  ['subkey', 'experiments/lounge', [
    ['synth', 'Synth sunset', 'party/art/synth.webp'],
    ['disco', 'Disco mirrorball', 'party/art/disco.webp'],
    ['house', 'House record', 'party/art/house.webp'],
    ['y2k', 'Y2K compact disc', 'party/art/y2k.webp'],
    ['today', 'Today’s sound wave', 'party/art/today.webp'],
    ['guide', 'First meeting guide', 'README.md'],
  ]],
]

const previews = selected.flatMap(([alias, directory, entries]) =>
  entries.map(([key, name, file]) => ({
    alias, id: `${alias}:${key}`, name, path: `${directory}/${file}`,
    type: types[extname(file)],
  })))

export const guides = previews.filter(item => item.type.startsWith('text/'))
const assets = previews.filter(item => !guides.includes(item))

export function assetsFor(alias) {
  return assets.filter(asset => asset.alias === alias)
}

// Ordinary sign-in can see these specific artworks, never a replacement at
// the same path. Poster responses omit the source's camera and location data.
const covers = [
  ['landing', 'Shepherds by the castle', '../MatterKeep/Guide/public-site/src/matterkeep_public/matterkeep-michallon-shepherds.jpeg',
    '04ae21e4460e3474538778b3d5096946bdd34a0969d7f0b5e34404e828063d83'],
  ['litigation', 'The Architect’s Dream', '../MatterKeep-Litigation/website/matterkeep-architects-dream.jpeg',
    '53b2d0dbc9d948db3a57d6ec61d6ba410a06f04f85168a0136f47f68a8cfd4e9'],
  ['bho', 'Meadows', '../BHO/website/matterkeep-meadows.jpeg',
    '70af5c39d0bc6351172baad19c3ec06d356018c6c11a3627c248536a7c6a26a2'],
  ['design', 'Long valley', '../MatterKeep/Guide/design-site/src/matterkeep_design/etched_valley_stills/01-long-valley.png',
    'bffc3fa4bcd5c2392f8d7f805cbfe3fa44cfbd62c1c5b69f1cb880ea0a897066'],
  ['gallery', 'Sunset rainbow', '../BlonienCove-passkeys/assets/sunset_rainbow.jpg',
    '2493ca402b5e57d4f935270ad993204f8476b1d124ad37a9be1afa83bdf7fc33'],
  ['milestones', 'Hourglass', 'experiments/milestones/Milestones/Assets.xcassets/hourglass-still.imageset/hourglass-still.jpg',
    '7eb16da3e12acd83298c25a84a44a982ee7baa6a0d8bbf5fbfcf31d412515c52'],
  ['family-nest', 'Parent birds', 'experiments/family-nest/FamilyNest/Assets.xcassets/ParentBirds.imageset/ParentBirds.png',
    '7af6f0f05cead711d1b6328cf00e5f8771106818a274f408107c30634c9c9746'],
]
const posters = new Map()
const sources = new Map()
for (const [alias, name, path, digest] of covers) {
  const id = `${alias}:poster`
  posters.set(alias, { alias, id, name, path, type: 'image/jpeg' })
  sources.set(id, { path, digest })
}
for (const asset of assets) {
  if (!posters.has(asset.alias)) posters.set(asset.alias, asset)
}
const illustrations = ['barry', ...posters.keys()].map(alias => ({
  alias, id: `${alias}:illustration`, name: alias === 'barry' ? 'Lakeside journal' : 'Project illustration',
  path: `workspace/posters/${alias}.webp`, type: 'image/webp',
}))
export function posterFor(alias) {
  const fallback = illustrations.find(item => item.alias === alias)
  return posters.has(alias) ? { ...posters.get(alias), fallback } : fallback
}

const pending = new Map()
export async function readPreview(id, base = root) {
  const source = sources.get(id)
  if (source) {
    const key = resolve(base, source.path)
    if (!pending.has(key)) {
      // Use the same GitHub-relative boundary as the verified library walk.
      const github = dirname(base)
      const path = join(basename(github), basename(base), source.path)
      pending.set(key, renderPoster(dirname(github), path, source.digest).finally(() => pending.delete(key)))
    }
    return pending.get(key)
  }
  const asset = previews.find(item => item.id === id) ?? illustrations.find(item => item.id === id) ?? samplePreviews.get(id)
  if (!asset) return null
  const path = resolve(base, asset.path)
  let handle
  try {
    if (await realpath(path) !== path) return null
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = await handle.stat()
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 24 * 1024 * 1024) return null
    let content = await handle.readFile()
    if (id === 'subkey:guide') {
      // The rest of this README covers other lounges and experiments.
      const section = content.toString().match(/^## Subkey\n[\s\S]*?(?=^### Barry’s Lounge$)/m)
      if (!section) return null
      content = Buffer.from(section[0].trim())
    }
    return { type: asset.type, content }
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP', 'EPERM'].includes(error.code)) return null
    throw error
  } finally {
    await handle?.close()
  }
}
