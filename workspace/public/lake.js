// All motion uses the Orb's 30-second film as its clock. Keep the shore
// fixed; only the band below the treeline reflects the moving water.
const turn = 2 * Math.PI
const { sin, cos } = Math
const waterline = .715 // The edge of the ellipse in #palantir's mask.
const miniature = .44, miniatureTop = .29
const miniatureLine = miniatureTop + waterline * miniature

function flight(ctx, width, height, scale, phase, distant) {
  // Fade through the trees at either edge. The two groups take different
  // paths, and each bird alternates a few wing beats with a long glide.
  const progress = (phase / turn + (distant ? .86 : .34)) % 1
  const span = Math.min(height * .053, width * .025, 12 * scale) * (distant ? .65 : 1)
  const x = width * (1.12 - 1.24 * progress)
  const y = height * ((distant ? .44 : .37) - .22 * Math.exp(-(((progress - .5) * 8) ** 2)))
  ctx.fillStyle = distant ? '#192e36ac' : '#10252dee'
  for (let i = 0; i < (distant ? 3 : 5); i++) {
    const size = span * (1 - i * .071)
    const beat = phase * (43 + i) + i * 2.4
    const flap = Math.max(0, sin(phase * 7 + i)) * .49
    const tip = -.19 - flap * sin(beat)
    const bend = -.27 - flap * .48 * sin(beat + .8)
    ctx.save()
    ctx.translate(x + i * span * 1.94, y + span * ((i % 2 ? 1 : -1) * i * .52 + .26 * sin(phase * 4 + i)))
    ctx.scale(size, size)
    ctx.beginPath()
    ctx.moveTo(-1, tip)
    ctx.quadraticCurveTo(-.45, bend - .14, 0, -.07)
    ctx.quadraticCurveTo(.52, bend - .15, 1, tip + .06)
    ctx.quadraticCurveTo(.45, bend + .06, .04, .105)
    ctx.quadraticCurveTo(-.4, bend + .08, -1, tip)
    ctx.fill()
    ctx.restore()
  }
}

// Integer cycles close the film loop. For deep-water gravity waves the
// wave number scales with frequency squared, so longer waves travel faster.
function wave(cycles, z, phase, offset = 0) {
  return sin(cycles * cycles * z - cycles * phase + offset)
}

// Long waves lift the whole Orb at nearly constant draft. Short waves
// mostly cancel across its footprint, but still tilt the reflecting surface.
function swell(z, phase) {
  return .007 * wave(4, z, phase) + .0025 * wave(7, z, phase)
}

// The miniature already has a shore. Only the banner needs to move the
// distant reflections as well as the one immediately under the glass.
function water(ctx, reflection, center, line, diameter, phase, surface) {
  const { width, height } = ctx.canvas
  const lift = swell(0, phase)
  const horizon = surface ? height - surface.height : Math.ceil(line - lift * diameter)
  const bottom = surface ? height : line + (.5 - lift) * diameter
  const size = reflection.width
  // Keep the same frequencies as the marble turns. Fade each short wave
  // between three and two rows per crest, including the foreshortening
  // in the distance (dz / dy = (1 - z)² / diameter).
  function chop(cycles, z, offset) {
    const rows = turn * diameter / (cycles * (1 - z)) ** 2
    return rows <= 2 ? 0 : Math.min(1, rows - 2) * wave(cycles, z, phase, offset)
  }
  // Crests travel from the far bank towards us, across the entire strip.
  // Perspective compresses them in the distance. The resting line is z = 0.
  for (let y = horizon; y < bottom; y++) {
    const offset = (y - line) / diameter
    const z = offset / (1 + offset)
    const rise = swell(z, phase)
    const cross = chop(12, z) + .56 * chop(18, z, .9)
    const tilt = chop(13, z, 1.5) + .5 * chop(19, z, 3.2)
    if (surface) {
      const row = y - horizon
      const depth = row / surface.height
      const drift = diameter * .009 * Math.sqrt(depth) * cross
      const fade = Math.min(1, row / (.04 * diameter))
      const source = row + diameter * (rise * fade + .005 * depth * tilt)
      ctx.drawImage(surface, 0, source, width, 1, drift, y, width, 1)
    }
    const distance = offset + lift
    if (distance < 0 || distance >= .5) continue
    // A change in mirror height moves the virtual image twice as far.
    // Tilt breaks up the reflection more as the path to the glass lengthens.
    const ripple = chop(25, z, .8)
    const spread = .004 + .095 * distance
    const sample = (waterline - distance + 2 * (lift - rise) - spread * (tilt + .66 * ripple)) * size - 1
    const x = center - diameter / 2 + diameter * spread * (cross - .65 * ripple)
    ctx.globalAlpha = (.61 + .12 * tilt - .04 * cross - .135 * ripple) * (1 - 4 * distance * distance)
    ctx.drawImage(reflection, 0, sample, size, 1, x, y, diameter, 1)
    ctx.globalAlpha = 1
  }
}

// One low sun, screened by the glass at every scale. Its glow stays with
// the distant shore as the Orb rides the water in the foreground.
function afterglow(ctx, center, line, diameter) {
  const y = line - .24 * diameter
  const light = ctx.createRadialGradient(center, y, .32 * diameter, center, y, .92 * diameter)
  light.addColorStop(0, '#ffc042b9')
  light.addColorStop(.43, '#ff8c2240')
  light.addColorStop(1, 'transparent')
  return light
}

// The glass screens out some reflected sky directly underneath it.
function shadow(ctx, center, line, diameter) {
  const shade = ctx.createRadialGradient(center, line, 0, center, line, diameter / 2)
  shade.addColorStop(0, '#031c25d9')
  shade.addColorStop(1, 'transparent')
  ctx.fillStyle = shade
  ctx.fillRect(center - diameter / 2, line - diameter / 2, diameter, diameter)
}

// Cover the film's separate solar disc and its reflection with the same
// wooded shore as the banner. Feather into the glass bevel and glints.
function landscape(ctx, shore, size) {
  ctx.canvas.width = ctx.canvas.height = size
  ctx.setTransform(size, 0, 0, size, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  const width = shore.naturalWidth / shore.naturalHeight > 2 ? 3.26 : 1.25
  ctx.drawImage(shore, (1 - width) / 2, -.124, width, 1.124)
  ctx.fillStyle = afterglow(ctx, .5, miniatureLine, miniature)
  ctx.fillRect(0, 0, 1, 1)
  shadow(ctx, .5, miniatureLine, miniature)
  const sky = ctx.createLinearGradient(0, 0, 0, 1)
  sky.addColorStop(.075, 'transparent')
  sky.addColorStop(.19, 'black')
  const edge = ctx.createRadialGradient(.5, .5, .435, .5, .5, .497)
  edge.addColorStop(0, 'black')
  edge.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1, 1)
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, 1, 1)
}

// Work in units of one Orb. These perspective coefficients track the
// inner rim in sanctum.mp4; the still is frame zero of the same orbit.
function inset(ctx, plate, mirror, phase, lakePhase = phase) {
  const c = cos(phase), s = sin(phase)
  const perspective = 1 / (1 - .108 * c)
  const x = .5 + (.026 * c + .1469 * s) * perspective
  const y = .5 + (.0688 * c - .0615 * s - .013) * perspective
  const radius = .2534 * perspective
  const lift = swell(0, lakePhase)
  const top = miniatureTop - miniature * lift
  const ratio = 2 * radius * miniature
  const angle = Math.asin(2 * waterline - 1)

  function repeat(levels) {
    ctx.drawImage(plate, x - radius, y - radius, 2 * radius, 2 * radius)
    if (!levels) {
      // Sample the completed view once. Each reflection now contains the
      // smaller Orbs and the same sunset, including in the navigation still.
      mirror.drawImage(ctx.canvas, 0, 0, 1, 1)
      return
    }
    ctx.save()
    ctx.translate(x - ratio / 2, y - radius + 2 * radius * top)
    ctx.scale(ratio, ratio)
    const { a: diameter, e: left, f: upper } = ctx.getTransform()
    ctx.beginPath()
    ctx.ellipse(.5, waterline, .46, .077, 0, 0, turn)
    ctx.fillStyle = '#0b282bd9'
    ctx.fill()
    // Clip the miniature at the same curved line as the full-size glass.
    ctx.save()
    ctx.beginPath()
    ctx.arc(.5, .5, .497, Math.PI - angle, turn + angle)
    ctx.ellipse(.5, waterline, .45, .065, 0, 0, Math.PI)
    ctx.clip()
    ctx.drawImage(mirror.canvas, 0, 0, 1, 1)
    repeat(levels - 1)
    ctx.restore()
    // Only reflect outside the wet rim. Draw in whole pixel rows, and
    // skip the reflection entirely once it's too small to resolve.
    if (diameter >= 16) {
      ctx.beginPath()
      ctx.rect(-.1, 0, 1.2, 1.25)
      ctx.ellipse(.5, waterline, .46, .077, 0, 0, turn)
      ctx.clip('evenodd')
      ctx.resetTransform()
      water(ctx, mirror.canvas, left + diameter / 2, upper + (waterline + lift) * diameter, diameter, lakePhase)
    }
    ctx.restore()
  }
  repeat(3)
}

export function bindLake(film, signal) {
  const lake = document.querySelector('header .lake')
  const shore = lake.querySelector('img')
  const orb = document.querySelector('#palantir')
  const poster = orb.querySelector('img:first-child')
  const art = [shore, poster]
  const canvas = lake.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const surface = document.createElement('canvas')
  const still = surface.getContext('2d')
  const reflection = document.createElement('canvas')
  const mirror = reflection.getContext('2d')
  const plate = document.createElement('canvas').getContext('2d')
  const lens = document.createElement('canvas')
  const glass = lens.getContext('2d')
  if (!ctx || !still || !mirror || !plate || !glass) return
  lens.className = 'inset'
  lens.setAttribute('aria-hidden', 'true')
  poster.after(lens)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const videoClock = film.requestVideoFrameCallback && film.cancelVideoFrameCallback
  let visible = false, frame, scale, line, diameter, decoded, lastFrame = -1
  let stillURL, glow

  function sizeMirror(size) {
    reflection.width = reflection.height = size
    mirror.scale(size, size)
    mirror.beginPath()
    mirror.arc(.5, .5, .495, 0, turn)
    mirror.clip()
  }

  // The dialog crops the central sunset; the overview shows the whole Orb.
  // Share one phase-zero rendering per shoreline crop, independent of playback.
  function navigationArt(source) {
    const sunset = document.querySelector('#sunset img')
    if (!sunset) return
    const still = document.createElement('canvas').getContext('2d')
    if (!still) return
    still.canvas.width = still.canvas.height = 720
    still.scale(720, 720)
    sizeMirror(360)
    mirror.drawImage(poster, 0, 0, 1, 1)
    landscape(plate, shore, 432)
    inset(still, plate.canvas, mirror, 0)
    still.globalCompositeOperation = 'destination-over'
    still.drawImage(poster, 0, 0, 1, 1)
    still.canvas.toBlob(blob => {
      if (!blob || signal.aborted || source !== shore.currentSrc) return
      const previous = stillURL
      sunset.src = stillURL = URL.createObjectURL(blob)
      const center = document.querySelector('#map-plane.wide-orbit .map-core > img')
      if (center) center.src = stillURL
      if (previous) URL.revokeObjectURL(previous)
    }, 'image/webp', .95)
  }

  function paint(time, drawLake = true) {
    const phase = time / 30 * turn
    const lakePhase = reduced.matches ? 0 : phase
    // Sample the current frame once. Downsampling softens the reflection
    // and keeps the strip work off the video decoder.
    const image = !film.hidden && film.readyState >= 2 ? film : poster
    mirror.drawImage(image, 0, 0, 1, 1)
    glass.clearRect(0, 0, 1, 1)
    inset(glass, plate.canvas, mirror, image === film ? phase : 0, lakePhase)
    // An explicit Play can start the film under Reduce Motion. Follow the
    // marble in that case, leaving the surrounding lake and birds still.
    if (!drawLake) return
    const { width, height } = canvas
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = glow
    ctx.fillRect(width / 2 - diameter, 0, 2 * diameter, height)
    flight(ctx, width, height, scale, lakePhase, true)
    flight(ctx, width, height, scale, lakePhase, false)
    const lift = swell(0, lakePhase)
    orb.style.setProperty('--heave', `${-lift * diameter / scale}px`)
    water(ctx, reflection, width / 2, line, diameter, lakePhase, surface)
  }
  function showing() {
    return visible && !document.hidden && !signal.aborted && diameter
  }
  function advance(_, metadata) {
    frame = null
    if (!showing() || film.paused) return
    const time = metadata?.mediaTime ?? film.currentTime
    // A display refresh can be much faster than the 24 fps film on browsers
    // that only offer requestAnimationFrame.
    const index = Math.floor(time * 24)
    if (metadata || index !== lastFrame) {
      paint(time, !reduced.matches)
      lastFrame = index
    }
    play()
  }
  function play() {
    if (frame != null) {
      if (videoClock) film.cancelVideoFrameCallback(frame)
      else cancelAnimationFrame(frame)
      frame = null
    }
    if (!showing() || film.paused) return
    frame = videoClock ? film.requestVideoFrameCallback(advance) : requestAnimationFrame(advance)
  }
  function refresh() {
    // The user may have paused the film while the banner was offscreen.
    if (showing()) paint(film.currentTime, !reduced.matches)
    play()
  }
  async function prepare() {
    const source = shore.currentSrc
    if (signal.aborted || !source || !art.every(image => image.complete && image.naturalWidth)) return
    // On a warm WebKit load even decode() can resolve before drawImage
    // sees the shoreline. Allow a full paint before caching each new crop.
    if (decoded !== source) {
      try { await Promise.all(art.map(image => image.decode())) } catch { return }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      if (signal.aborted || source !== shore.currentSrc || decoded === source) return
      decoded = source
      navigationArt(source)
    }
    if (!canvas.clientWidth) return
    // Rebuild only for layout or art changes. Cap work on large displays.
    scale = Math.min(devicePixelRatio, 2)
    // Measure the resting position even if resized on a crest while paused.
    orb.style.removeProperty('--heave')
    const box = canvas.getBoundingClientRect()
    const glassBox = poster.getBoundingClientRect()
    const width = canvas.width = surface.width = Math.round(box.width * scale)
    const height = canvas.height = Math.round(box.height * scale)
    // Cache only the part of the lake that moves.
    const horizon = Math.ceil(height * .605)
    surface.height = height - horizon
    const full = lake.clientWidth * scale
    still.drawImage(shore, (width - full) / 2, -horizon, full, height)
    diameter = glassBox.width * scale
    line = (glassBox.y - box.y) * scale + waterline * diameter
    glow = afterglow(ctx, width / 2, line, diameter)
    still.fillStyle = afterglow(still, width / 2, line - horizon, diameter)
    still.fillRect(0, 0, width, surface.height)
    shadow(still, width / 2, line - horizon, diameter)
    const pixels = lens.width = lens.height = Math.max(256, Math.ceil(diameter * 1.5))
    glass.setTransform(pixels, 0, 0, pixels, 0, 0)
    landscape(plate, shore, Math.ceil(.6 * pixels))
    sizeMirror(Math.ceil(diameter * .5))
    paint(film.currentTime)
    lake.classList.add('painted')
    play()
  }
  const resize = new ResizeObserver(prepare)
  resize.observe(lake)
  resize.observe(orb)
  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  view.observe(lake)
  for (const image of art) image.addEventListener('load', prepare, { signal })
  for (const event of ['playing', 'pause', 'seeked']) film.addEventListener(event, refresh, { signal })
  reduced.addEventListener('change', prepare, { signal })
  document.addEventListener('visibilitychange', refresh, { signal })
  signal.addEventListener('abort', () => {
    view.disconnect()
    resize.disconnect()
    orb.style.removeProperty('--heave')
    lens.remove()
    if (stillURL) URL.revokeObjectURL(stillURL)
    play()
  }, { once: true })
}
