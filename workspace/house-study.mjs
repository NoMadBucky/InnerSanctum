import { createHash } from 'node:crypto'
import { privateFile } from './preferences.mjs'

// Review the building, its sections and the guide as a single revision.
// Only the digests belong in the checkout. The GLBs have no external URIs.
const reviewed = {
  'cover.webp': '764d0041c0829cd75fcf74d50f0583e336626255d58211442a453d6718f63762',
  'exterior.webp': 'd6df369bde7c4f21221ddb633d065a591d9e18c368fd52a2d442935177215aa5',
  'floor.webp': '821e3d6c2da9ff454875efdcc180b623b660f77da6ca2554d09d5db25d3eea28',
  'guide.json': '6748151efad6e32038b9700435bce1a7ad3694636cbf9567d183dd8ef111eef8',
  'inner.glb.gz': '06f2a5ce75b7d047943860ad42d1efb48039e3fccae2c9e1f001d4aa3c7be01b',
  'outer.glb.gz': '392abf4fa09f20a1212f959bdcba390b8e4156b653c814680cfb312693f07b67',
  'plan.webp': '8c974aee2e19526be6f04bdb529256b21ac194f22963cf0e2427b376757cf6d5',
}

// Like the cabin, serve the exact bytes checked at startup. Request fields
// can only select an entry in this map, never a file on the host.
export function houseStudy(directory, pins = reviewed) {
  const assets = new Map()
  const model = {}
  for (const filename of Object.keys(reviewed)) {
    const key = filename.split('.')[0]
    const compressed = filename.endsWith('.glb.gz')
    const type = compressed ? 'model/gltf-binary' : key === 'guide' ? 'application/json' : 'image/webp'
    const content = privateFile(directory, filename, compressed ? 4_000_000 : key === 'guide' ? 64_000 : 1_000_000)
    if (!content?.length || createHash('sha256').update(content).digest('hex') !== pins[filename]) return
    const id = `place:home-${key}`
    assets.set(id, { type, content, compressed })
    model[key] = { id, type }
  }
  return { model, assets }
}
