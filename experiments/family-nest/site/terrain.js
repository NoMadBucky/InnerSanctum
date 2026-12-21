// The compressed grid contains row deltas for two planes: elevation in
// 6.4 m steps (zero = water), then hillshade from the same USGS elevations.
const reliefBytes = async () => (await fetch('/relief.wasm?v=1')).arrayBuffer()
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
function drawJS(land, cols, rows, out, w, h, ox, oy, xx, xy, yx, yy, lift) {
  for (let x = 0; x < w; x++) {
    let edge = h
    const u = ox + x * xx, v = oy + x * xy
    for (let y = h + Math.floor(255 * lift); y >= 0 && edge; y--) {
      const i = Math.floor(u + y * yx), j = Math.floor(v + y * yy)
      const sample = i >= 0 && i < cols && j >= 0 && j < rows ? land[j * cols + i] : 0
      const top = Math.max(0, y - Math.floor((sample >>> 24) * lift))
      while (edge > top) out[--edge * w + x] = sample ? sample | 0xff000000 : 0
    }
  }
}

export async function terrain(canvas, { x, y, scale, w, h, data, streets }) {
  const cells = w * h
  if (![w, h, scale].every(n => Number.isInteger(n) && n > 0) || cells > 4000000) throw Error('Grid size')
  const packed = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  const grid = new Uint8Array(await new Response(stream).arrayBuffer())
  if (grid.length !== cells * 2) throw Error('Incomplete elevation data')
  let wasm
  try {
    wasm = (await WebAssembly.instantiate(await reliefBytes())).instance.exports
    const bytes = Number(wasm.__heap_base) + (cells + 1120 * 930) * 4
    wasm.memory.grow(Math.ceil(bytes / 65536))
  } catch { wasm = null }
  const base = wasm ? Number(wasm.__heap_base) : 0
  const buffer = wasm?.memory.buffer || new ArrayBuffer((cells + 1120 * 930) * 4)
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
    const d = moving ? 1 : 2
    const width = 560 * d, height = 465 * d
    if (canvas.width !== width) {
      canvas.width = width
      canvas.height = height
    }
    const factor = scale / (d * zoom)
    const xx = cos * factor, xy = -sin * factor, yx = sin * factor / pitch, yy = cos * factor / pitch
    const ox = (cx - x) * scale - (xx * 280 + yx * 233) * d
    const oy = (cy - y) * scale - (xy * 280 + yy * 233) * d
    const args = [width, height, ox, oy, xx, xy, yx, yy, lift * d]
    if (wasm) wasm.draw(base, w, h, start, ...args)
    else drawJS(land, w, h, new Uint32Array(buffer, start), ...args)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buffer, start, width * height * 4), width, height), 0, 0)
  }
  return { paint, elevation, streets }
}
