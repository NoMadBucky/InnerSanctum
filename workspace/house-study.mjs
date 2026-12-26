import { createHash } from 'node:crypto'
import { privateFile } from './preferences.mjs'

// Review the building, its sections and the guide as a single revision.
// Only the digests belong in the checkout. The GLBs have no external URIs.
const reviewed = {
  'cover.webp': '87c64dcf82174457cd3628351aaa89ee3c599a56bec42ccedd16ae41b0b4abd1',
  'exterior.webp': '0d5f5321b3314c41cdd7197cd2593d2f85d4ed27e3f24f2eeaf341421d43d3c1',
  'floor.webp': '33a1fd75ceaaecd5578c7c40b1220b1fce3a47542774661616a6885a6a3ed073',
  'guide.json': '9017ad4682ad529510d5a147b16280a3b9f14ba33b99c5308d39f29aea976df4',
  'inner.glb.gz': 'c720f30d15db32b209adb029a9b56e13cab5055b534dd420d4c5806a61270005',
  'outer.glb.gz': '392abf4fa09f20a1212f959bdcba390b8e4156b653c814680cfb312693f07b67',
  'plan.webp': '1a999ef1bde6e0ed20df09f80987295225755387413804921c67701192031af4',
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
