// The compressed grid contains row deltas for two planes: elevation in
// 6.4 m steps (zero = water), then hillshade from the same USGS elevations.
const reliefBytes = async () => (await fetch('/relief.wasm?v=2')).arrayBuffer()
export const mapFrame = { x: 0, y: 0, width: 560, height: 465 }

// The island is centred on (280, 233) in map coordinates. In landscape
// reserve ocean along the top and bottom for the controls, allowing for
// the longest axis of the island even when the user rotates it.
export function landscapeFrame(width, height, pitch) {
  if (!width || !height) return mapFrame
  // At high tilt the sixfold relief still rises above the foreshortened
  // coast. Reserve vertical room for the tallest ridges on wide displays.
  const h = Math.max(535 * height / width, Math.max(226, 484 * pitch) / Math.max(.55, 1 - 210 / height))
  const w = h * width / height
  return { x: 280 - w / 2, y: 233 - h / 2 + 18 * h / height, width: w, height: h }
}

// Keep the same pixel budget as the regular map. Both renderers write
// into preallocated memory; never round the output size past its end.
export function reliefSize(frame, d) {
  const density = d * Math.sqrt(560 * 465 / (frame.width * frame.height))
  return [Math.floor(frame.width * density), Math.floor(frame.height * density)]
}

const colours = [
  [1, 244, 224, 158], [4, 183, 205, 124], [20, 110, 177, 108],
  [60, 49, 133, 93], [118, 53, 115, 79], [165, 118, 149, 83],
  [217, 193, 167, 106], [255, 241, 215, 162],
]

function palette() {
  const lut = new Uint32Array(65536)
  for (let z = 1; z < 256; z++) {
    const i = colours.findIndex(c => c[0] >= z)
    const a = colours[Math.max(0, i - 1)], b = colours[i]
    const f = (z - a[0]) / (b[0] - a[0] || 1)
    for (let light = 0; light < 256; light++) {
      const channel = k => Math.min(255, Math.max(0, Math.round(
        (a[k] + (b[k] - a[k]) * f) * (light / 148) ** 1.35 + Math.max(0, light - 156) * .5)))
      lut[z * 256 + light] = z << 24 | channel(3) << 16 | channel(2) << 8 | channel(1)
    }
  }
  return lut
}

// Some embedded browsers block WebAssembly. Preserve the same geometry
// there, rendering at a smaller resolution during a drag.
function drawJS(land, cols, rows, out, w, h, ox, oy, xx, xy, yx, yy, lift, smooth) {
  const blend = (a, b, c, d, wa, wb, wc, wd, shift) =>
    (a >>> shift & 255) * wa + (b >>> shift & 255) * wb + (c >>> shift & 255) * wc + (d >>> shift & 255) * wd
  for (let x = 0; x < w; x++) {
    let edge = h
    const u = ox + x * xx, v = oy + x * xy
    for (let y = h + Math.floor(255 * lift); y >= 0 && edge; y--) {
      const px = u + y * yx, py = v + y * yy
      const i = Math.floor(px), j = Math.floor(py), index = j * cols + i
      let sample = 0, z = 0
      if (i >= 0 && i < cols && j >= 0 && j < rows) {
        sample = land[index]
        z = sample >>> 24
        if (smooth && i + 1 < cols && j + 1 < rows) {
          const a = sample, b = land[index + 1], c = land[index + cols], d = land[index + cols + 1]
          const fx = px - i, fy = py - j
          const wa = a && (1 - fx) * (1 - fy), wb = b && fx * (1 - fy)
          const wc = c && (1 - fx) * fy, wd = d && fx * fy
          const sum = wa + wb + wc + wd
          if (sum < .5) {
            sample = z = 0
          } else {
            z = blend(a, b, c, d, wa, wb, wc, wd, 24) / sum
            sample = 0xff000000 | blend(a, b, c, d, wa, wb, wc, wd, 0) / sum |
              (blend(a, b, c, d, wa, wb, wc, wd, 8) / sum << 8) | (blend(a, b, c, d, wa, wb, wc, wd, 16) / sum << 16)
          }
        }
      }
      const top = Math.max(0, y - Math.floor(z * lift))
      while (edge > top) out[--edge * w + x] = sample ? sample | 0xff000000 : 0
    }
  }
}

const unpack = data => Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), c => c.charCodeAt(0))

// Optional private, georeferenced HMRG hillshade. Never make land or roads
// depend on the browser's support for this extra layer.
async function seabed(tile) {
  if (!tile || ![tile.x, tile.y, tile.width, tile.height].every(Number.isFinite) ||
      tile.width <= 0 || tile.height <= 0 || typeof tile.data !== 'string' || tile.data.length > 2_000_000) return
  const image = await createImageBitmap(new Blob([unpack(tile.data)], { type: 'image/webp' }))
  if (image.width === 2001 && image.height === 1801) return { ...tile, image }
  image.close()
}

export async function terrain(canvas, { x, y, scale, w, h, data, streets, seafloor }) {
  const cells = w * h
  if (![w, h, scale].every(n => Number.isInteger(n) && n > 0) || cells > 4 * 1024 * 1024) throw Error('Grid size')
  const packed = unpack(data)
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  const grid = new Uint8Array(await new Response(stream).arrayBuffer())
  if (grid.length !== cells * 2) throw Error('Incomplete elevation data')
  // Supersample settled views; keep interactive frames small during a
  // gesture or camera transition. The JS fallback uses a smaller buffer.
  const output = d => 560 * 465 * d * d
  let wasm
  try {
    wasm = (await WebAssembly.instantiate(await reliefBytes())).instance.exports
    const bytes = Number(wasm.__heap_base) + (cells + output(3)) * 4
    wasm.memory.grow(Math.ceil((bytes - wasm.memory.buffer.byteLength) / 65536))
  } catch { wasm = null }
  const base = wasm ? Number(wasm.__heap_base) : 0
  const buffer = wasm?.memory.buffer || new ArrayBuffer((cells + output(2)) * 4)
  const land = new Uint32Array(buffer, base, cells)
  const lut = palette()
  for (let i = 0; i < cells; i++) {
    if (i % w) {
      grid[i] += grid[i - 1]
      grid[cells + i] += grid[cells + i - 1]
    }
    land[i] = lut[grid[i] * 256 + grid[cells + i]]
  }
  canvas.dataset.renderer = wasm ? 'wasm' : 'js'
  const start = base + cells * 4
  const ctx = canvas.getContext('2d')
  function elevation(px, py) {
    const i = Math.floor((px - x) * scale), j = Math.floor((py - y) * scale)
    return i < 0 || i >= w || j < 0 || j >= h ? 0 : land[j * w + i] >>> 24
  }
  function paint(camera, moving) {
    const { cx, cy, zoom, cos, sin, pitch, lift } = camera
    const frame = camera.frame || mapFrame
    const d = moving ? (frame !== mapFrame && wasm ? 1.5 : 1) : wasm ? 3 : 2
    const [width, height] = reliefSize(frame, d)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const dx = width / frame.width, dy = height / frame.height
    const factor = scale / zoom
    const xx = cos * factor / dx, xy = -sin * factor / dx
    const yx = sin * factor / (pitch * dy), yy = cos * factor / (pitch * dy)
    const smooth = !moving && factor < dx
    const offset = smooth ? .5 : 0
    const u = (280 - frame.x) * dx, v = (233 - frame.y) * dy
    const ox = (cx - x) * scale - xx * u - yx * v - offset
    const oy = (cy - y) * scale - xy * u - yy * v - offset
    const args = [width, height, ox, oy, xx, xy, yx, yy, lift * dy, smooth]
    if (wasm) wasm.draw(base, w, h, start, ...args)
    else drawJS(land, w, h, new Uint32Array(buffer, start), ...args)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buffer, start, width * height * 4), width, height), 0, 0)
  }
  return { paint, elevation, streets, seafloor: await seabed(seafloor).catch(() => undefined) }
}
