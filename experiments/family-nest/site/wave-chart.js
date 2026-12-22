// The optional SWAN field is one hour, the same as the beach pins. Sample
// centers are 0.005° apart, starting at 159.95° W, 22.345° N. Never use
// the color raster, or a neighboring cell, to answer a point query.
const seaCols = 150, seaRows = 122
const seaWest = -51.1, seaNorth = 11.82, seaDX = 3.65, seaDY = 3.94
const seaBounds = [seaWest - seaDX / 2, seaNorth - seaDY / 2, seaDX * seaCols, seaDY * seaRows]

export function waveField(encoded) {
  if (typeof encoded !== 'string' || encoded.length !== seaCols * seaRows * 8) return
  let binary
  try { binary = atob(encoded) } catch { return }
  if (binary.length !== seaCols * seaRows * 6) return
  const data = new DataView(Uint8Array.from(binary, c => c.charCodeAt(0)).buffer)
  const samples = new Array(seaCols * seaRows)
  // A second, lightweight texture modulates the illustrated wave faces.
  // Store the validity mask separately so a missing value is never calm.
  const heights = new Uint8Array(samples.length * 2)
  let motion = false, populated = false
  for (let i = 0; i < samples.length; i++) {
    const offset = i * 6
    const seconds = data.getUint16(offset + 2) / 10
    if (!seconds) continue
    const metres = data.getUint16(offset) / 100
    const from = data.getUint16(offset + 4)
    if (metres > 30 || seconds > 40 || from > 360) return
    const a = from * Math.PI / 180
    const feet = metres / .3048
    samples[i] = { feet, seconds, from, dx: -Math.sin(a), dy: Math.cos(a),
      x: seaWest + i % seaCols * seaDX, y: seaNorth + Math.floor(i / seaCols) * seaDY }
    heights[i * 2] = Math.round(Math.min(1, feet / 12) * 255)
    heights[i * 2 + 1] = 255
    populated = true
    motion ||= feet > 0
  }
  function sample(x, y) {
    const col = Math.round((x - seaWest) / seaDX), row = Math.round((y - seaNorth) / seaDY)
    if (col >= 0 && col < seaCols && row >= 0 && row < seaRows) return samples[col + row * seaCols]
  }
  if (populated) return { sample, samples, motion, heights, width: seaCols, height: seaRows, bounds: seaBounds }
}

// A common scale across all shores and hours. The two palettes use
// different hues; no color is a recommendation about water safety.
export const chartKeys = {
  height: { label: 'Significant height · ft', ticks: [0, 3, 6, 9, 12],
    colors: ['#193268', '#126b9b', '#16adae', '#f4c363', '#e45b47'] },
  period: { label: 'Peak period · s', ticks: [4, 8, 12, 16, 20],
    colors: ['#173754', '#29779b', '#736ac1', '#cf77b0', '#ffe4a5'] },
}

function fieldRaster(field, layer) {
  const { ticks, colors } = chartKeys[layer]
  const rgb = colors.map(hex => hex.slice(1).match(/../g).map(s => parseInt(s, 16)))
  const raster = document.createElement('canvas')
  raster.width = seaCols
  raster.height = seaRows
  const ctx = raster.getContext('2d')
  const image = ctx.createImageData(seaCols, seaRows)
  field.samples.forEach(({ feet, seconds }, i) => {
    const value = layer === 'height' ? feet : seconds
    const t = Math.max(0, Math.min(4, (value - ticks[0]) / (ticks[1] - ticks[0])))
    const j = Math.min(3, Math.floor(t))
    for (let k = 0; k < 3; k++) image.data[4 * i + k] = rgb[j][k] + (rgb[j + 1][k] - rgb[j][k]) * (t - j)
    image.data[4 * i + 3] = 255
  })
  ctx.putImageData(image, 0, 0)
  return raster
}

// Draw the same chart on devices with and without WebGL. Sample a sparse
// lattice in world space. Rotate and foreshorten the displacement before
// normalizing the arrow, so its heading stays correct on tilted views.
export function waveChart(canvas) {
  const ctx = canvas.getContext('2d')
  let map, mode, raster
  function draw(view, field, layer, time, picked) {
    if (map !== field || mode !== layer) {
      map = field
      mode = layer
      raster = fieldRaster(field, layer)
    }
    const { frame, zoom, pitch, project, cos, sin } = view
    const ratio = canvas.width / frame.width
    ctx.setTransform(ratio, 0, 0, canvas.height / frame.height, -frame.x * ratio, -frame.y * canvas.height / frame.height)
    ctx.fillStyle = '#1a3443'
    ctx.fillRect(frame.x, frame.y, frame.width, frame.height)
    ctx.save()
    ctx.translate(280, 233)
    ctx.scale(zoom, zoom * pitch)
    ctx.rotate(view.yaw * Math.PI / 180)
    ctx.translate(-view.cx, -view.cy)
    ctx.imageSmoothingEnabled = zoom < 3
    ctx.drawImage(raster, ...field.bounds)
    ctx.restore()
    const pixel = frame.width / Math.max(1, canvas.clientWidth)
    const stride = Math.max(1, Math.round(41 * pixel / (zoom * seaDX * Math.sqrt(pitch))))
    const radius = Math.min(1.1 * pixel, .075 * stride * zoom * seaDX)
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let row = Math.floor(stride / 2); row < seaRows; row += stride) {
      for (let col = row % (stride * 2) < stride ? 0 : Math.floor(stride / 2); col < seaCols; col += stride) {
        const s = field.samples[row * seaCols + col]
        if (!s?.feet) continue
        const [u, v] = project([s.x, s.y])
        if (u < frame.x || u > frame.x + frame.width || v < frame.y || v > frame.y + frame.height) continue
        const a = cos * s.dx - sin * s.dy, b = pitch * (sin * s.dx + cos * s.dy)
        const scale = radius / Math.hypot(a, b)
        const dx = a * scale, dy = b * scale
        const phase = 2 * Math.PI * (time / s.seconds - (s.x * s.dx + s.y * s.dy) / 64)
        const drift = 4 * Math.sin(phase)
        const x = u + dx * (6 + drift), y = v + dy * (6 + drift)
        ctx.moveTo(u - 9 * dx, v - 9 * dy)
        ctx.lineTo(x, y)
        ctx.moveTo(x - 4 * dx - 4 * dy, y - 4 * dy + 4 * dx)
        ctx.lineTo(x, y)
        ctx.lineTo(x - 4 * dx + 4 * dy, y - 4 * dy - 4 * dx)
      }
    }
    ctx.lineWidth = 3.4 * radius
    ctx.strokeStyle = '#08253870'
    ctx.stroke()
    ctx.lineWidth = 1.7 * radius
    ctx.strokeStyle = '#ffffffed'
    ctx.stroke()
    if (picked) {
      ctx.beginPath()
      ctx.arc(...project([picked.x, picked.y]), 8 * pixel, 0, 2 * Math.PI)
      ctx.lineWidth = 5 * pixel
      ctx.strokeStyle = '#062535'
      ctx.stroke()
      ctx.lineWidth = 2 * pixel
      ctx.strokeStyle = '#fff'
      ctx.stroke()
    }
  }
  return draw
}
