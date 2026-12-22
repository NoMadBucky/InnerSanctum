// Small, deterministic volumes in local east/south/up coordinates. Their
// shape, altitude, shadows and rain are illustrations, not measured fields.
const cloudSize = 104

export function cloudVolume(seed, sun, broken) {
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const w = 96, h = 64, plane = w * h
  const density = new Float32Array(plane * 48)
  // Build a low deck with a few tall towers. Smaller lobes break up the
  // silhouette and cast shadows onto the larger ones underneath.
  function puff(cx, cy, cz, r, flat) {
    for (let z = Math.max(0, Math.floor(cz - r)); z < 48 && z <= cz + r; z++) {
      for (let y = Math.max(0, Math.floor(cy - r)); y < h && y <= cy + r; y++) {
        const cross = r * r - ((z - cz) / flat) ** 2 - (y - cy) ** 2
        if (cross <= 0) continue
        for (let x = Math.max(0, Math.floor(cx - r)); x < w && x <= cx + r; x++) {
          const d = (cross - (x - cx) ** 2) / (r * r)
          if (d <= 0) continue
          const i = z * plane + y * w + x
          density[i] = Math.max(density[i], d * (.7 + random() * .6))
        }
      }
    }
  }
  const tower = 1 + Math.floor(random() * 3)
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 14, y = 22 + random() * 20
    const r = (i === tower ? 18 : i === 0 || i === 4 ? 7 : 12) + random() * 3
    const z = 10 + r * (broken ? .55 : .72)
    puff(x, y, 13, r + 2, .35)
    puff(x, y, z, r, .84)
    for (let j = 0; j < 28; j++) {
      const a = random() * Math.PI * 2, b = random() * 1.9 - .4
      const radial = Math.cos(b) * r * .89
      puff(x + Math.cos(a) * radial, y + Math.sin(a) * radial, z + Math.sin(b) * r * .74,
        r * (.15 + random() * .28), .89)
    }
  }
  // Precompute transmittance toward the light once, independent of the
  // viewer. Retain just the occupied voxels, bottom to top.
  const data = []
  for (let i = 0; i < density.length; i++) {
    if (!density[i]) continue
    const x = i % w, y = Math.floor(i / w) % h, z = Math.floor(i / plane)
    let shade = 0
    for (let k = 2; k + z < 48 && shade < 7; k += 2) {
      const u = Math.round(x + sun.east * k), v = Math.round(y + sun.south * k)
      if (u < 0 || u >= w || v < 0 || v >= h) break
      shade += density[(z + k) * plane + v * w + u]
    }
    const light = Math.min(1, .43 * z / 36 + .79 * Math.exp(-.72 * shade))
    data.push(x - 48, y - 32, z - 18, density[i] * (broken ? .13 : .24), light)
  }
  return new Float32Array(data)
}

// Project into a fixed-size transparent image, compositing each sample
// over the four surrounding pixels. Only a turn or tilt changes the image.
function cloudBuffers() {
  return { alpha: new Float32Array(cloudSize ** 2), tone: new Float32Array(cloudSize ** 2) }
}

export function cloudImage(volume, view, light, pixels, { alpha, tone } = cloudBuffers()) {
  const { sin, cos, pitch } = view
  const rise = Math.sqrt(1 - pitch * pitch)
  const n = cloudSize
  alpha.fill(0)
  tone.fill(0)
  pixels.fill(0)
  const dark = light === 'Night' ? [30, 49, 90] : light === 'Day' ? [69, 97, 134] : [84, 73, 125]
  const lit = light === 'Night' ? [184, 214, 246] : light === 'Day' ? [255, 254, 246] : [255, 214, 165]
  for (let i = 0; i < volume.length; i += 5) {
    const x = volume[i], y = volume[i + 1], z = volume[i + 2]
    const u = n / 2 + cos * x - sin * y
    const v = n / 2 + (sin * x + cos * y) * pitch - z * rise
    const col = Math.floor(u), row = Math.floor(v)
    if (col < 0 || col + 1 >= n || row < 0 || row + 1 >= n) continue
    const dx = u - col, dy = v - row
    for (let j = 0; j < 4; j++) {
      const p = (row + (j >> 1)) * n + col + (j & 1)
      const a = volume[i + 3] * (j & 1 ? dx : 1 - dx) * (j & 2 ? dy : 1 - dy)
      alpha[p] += (1 - alpha[p]) * a
      tone[p] += (volume[i + 4] - tone[p]) * a
    }
  }
  for (let p = 0; p < alpha.length; p++) {
    pixels[4 * p + 3] = 255 * alpha[p]
    if (!alpha[p]) continue
    const t = tone[p] / alpha[p]
    for (let c = 0; c < 3; c++) pixels[4 * p + c] = dark[c] + (lit[c] - dark[c]) * t
  }
}

export function weatherBank(el, svg, id, point, forecast, sun) {
  const seed = Number(id.slice(3))
  const canvas = el('canvas', 'sky-cloud')
  canvas.width = canvas.height = cloudSize
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(cloudSize, cloudSize)
  const buffers = cloudBuffers()
  const volume = cloudVolume(seed, sun, forecast.breaks)
  const shadow = svg('radialGradient', { id: `shadow-${id}` },
    svg('stop', { 'stop-color': '#04132d', 'stop-opacity': .47 }),
    svg('stop', { offset: 1, 'stop-color': '#04132d', 'stop-opacity': 0 }))
  const air = svg('svg', { class: 'sky-air', viewBox: '-52 -52 104 104' }, svg('defs', {}, shadow))
  const shadows = [-17, 0, 17].map(() => svg('ellipse', { rx: 1, ry: 1, fill: `url(#shadow-${id})` }))
  air.append(...shadows)
  const rain = []
  if (forecast.wet) {
    // Each sheet has its own depth, fall speed and set of highlights.
    for (let i = 0; i < 3; i++) {
      const mist = svg('path', { fill: 'none', stroke: '#a8daef', 'stroke-width': 5, opacity: .08 })
      const drops = svg('path', { class: `sky-rain rain-${i}`, fill: 'none', stroke: '#d2faff',
        'stroke-width': .55 + i * .19, 'stroke-linecap': 'round', opacity: .35 + i * .17 })
      air.append(mist, drops)
      rain.push({ mist, drops })
    }
  }
  const node = el('div', 'sky-bank', air, canvas)
  let lastYaw, lastPitch, lastSurface, lastLift, lastScale
  function place(view, surface, scale) {
    const { sin, cos, pitch, lift, zoom } = view
    const rise = Math.sqrt(1 - pitch * pitch)
    const altitude = 46 * rise
    const turned = lastYaw !== view.yaw || lastPitch !== pitch
    if (turned) {
      lastYaw = view.yaw
      lastPitch = pitch
      canvas.style.transform = `translateY(${-altitude}px)`
      cloudImage(volume, view, sun.light, image.data, buffers)
      ctx.putImageData(image, 0, 0)
    }
    // Panning translates the entire bank. Its paths change only with
    // perspective, terrain or the height/width of the map under the rain.
    if (!turned && lastSurface === surface && lastLift === lift / scale && lastScale === scale / zoom) return
    lastSurface = surface
    lastLift = lift / scale
    lastScale = scale / zoom
    const ground = surface?.elevation(...point) || 0
    // Follow the relief beneath the bank, including the exaggerated
    // ridges. Bound the displacement to keep the cloud above its shadow.
    function landing(x, y) {
      const z = surface?.elevation(point[0] + x * scale / zoom, point[1] + y * scale / zoom) || 0
      const delta = Math.min(19, Math.max(-19, (z - ground) * lift / scale))
      return [cos * x - sin * y, (sin * x + cos * y) * pitch - delta]
    }
    shadows.forEach((s, i) => {
      const [x, y] = landing((i - 1) * 17 - sun.east * 11, -sun.south * 11)
      s.setAttribute('transform', `translate(${x} ${y}) scale(32 ${29 * pitch})`)
    })
    rain.forEach(({ mist, drops }, i) => {
      let path = ''
      for (let j = 0; j < 12; j++) {
        const x = (j - 5.5) * 3.6 + Math.sin(seed + i + 11 * j) * 1.7
        const y = (i - 1) * 7 + Math.cos(seed + 4 * j) * 4
        const [u, v] = landing(x - 9, y + 5)
        const top = (sin * x + cos * y) * pitch - altitude + (3 + 5 * Math.sin(j * 5 + i)) * rise
        path += `M${cos * x - sin * y} ${top}L${u} ${v}`
      }
      mist.setAttribute('d', path)
      drops.setAttribute('d', path)
    })
  }
  return { node, place }
}
