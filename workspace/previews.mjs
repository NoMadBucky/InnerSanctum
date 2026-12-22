import { constants } from 'node:fs'
import { open, realpath } from 'node:fs/promises'
import { extname, resolve } from 'node:path'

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

const assets = selected.flatMap(([alias, directory, entries]) =>
  entries.map(([key, name, file]) => ({
    alias, id: `${alias}:${key}`, name, path: `${directory}/${file}`,
    type: types[extname(file)],
  })))

export function assetsFor(alias) {
  return assets.filter(asset => asset.alias === alias)
}

export async function readPreview(id, base = root) {
  const asset = assets.find(item => item.id === id)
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
