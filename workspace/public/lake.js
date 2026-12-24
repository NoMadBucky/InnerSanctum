// All motion uses the Orb's 30-second film as its clock. Keep the shore
// fixed; only the band below the treeline reflects the moving water.
const turn = 2 * Math.PI
const { sin, cos } = Math
const waterline = .715 // The edge of the ellipse in #palantir's mask.
const miniature = .4, miniatureTop = .4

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

function water(ctx, surface, reflection, line, diameter, phase) {
  const { width, height } = surface
  const horizon = ctx.canvas.height - height
  const size = reflection.width
  // Project the same wave slopes onto the far bank and the nearby glass.
  // The crests spread out towards the viewer, breaking up the reflection
  // more and more as it leaves the shelter of the sphere.
  for (let row = 0; row < height; row++) {
    const y = horizon + row
    const depth = row / height
    const wave = depth / (1 + .75 * depth)
    const wind = sin(wave * 94 - phase * 7) + .56 * sin(wave * 235 + phase * 11)
    const chop = sin(wave * 183 - phase * 9) + .55 * sin(wave * 397 - phase * 13)
    const drift = diameter * .012 * Math.sqrt(depth) * wind
    const rise = diameter * .006 * depth * chop
    const swell = width * .009 * depth * sin(wave * 47 - phase * 5)
    ctx.drawImage(surface, 0, row + rise, width, 1, drift - swell, y, width + 2 * swell, 1)
    const distance = (y - line) / diameter
    if (distance < 0 || distance >= .5) continue
    const ripple = sin(wave * 739 - phase * 16 + wind)
    const slope = .006 + distance * .105
    const sample = (waterline - 1.06 * distance - slope * (chop + .5 * ripple)) * size - 1
    const span = diameter * (1 + slope * (chop + ripple))
    const x = (width - span) / 2 + diameter * slope * (wind - .45 * ripple)
    ctx.globalAlpha = (.61 + .09 * chop - .11 * ripple) * (1 - 4 * distance * distance)
    ctx.drawImage(reflection, 0, sample, size, 1, x, y, span, 1)
    ctx.globalAlpha = 1
  }
}

// The two banner crops share a horizon. Keep the film's glowing sky, glass
// bevel and glints, fading in the real wooded shoreline below the sun.
function landscape(ctx, shore, wake, size) {
  ctx.canvas.width = ctx.canvas.height = size
  ctx.setTransform(size, 0, 0, size, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  const width = shore.naturalWidth / shore.naturalHeight > 2 ? 3 : 1.16
  ctx.drawImage(shore, (1 - width) / 2, -.058, width, 1.02)
  ctx.drawImage(wake, .5 - 1.2 * miniature, miniatureTop + (waterline - .1) * miniature, 2.4 * miniature, .46 * miniature)
  const light = ctx.createRadialGradient(.5, .36, 0, .5, .36, .45)
  light.addColorStop(0, '#ffb753f0')
  light.addColorStop(.58, '#ff762343')
  light.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'screen'
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 1, 1)
  const sky = ctx.createLinearGradient(0, 0, 0, 1)
  sky.addColorStop(.25, 'transparent')
  sky.addColorStop(.35, 'black')
  sky.addColorStop(.7, 'black')
  sky.addColorStop(.96, 'transparent')
  const edge = ctx.createRadialGradient(.5, .5, .39, .5, .5, .497)
  edge.addColorStop(0, 'black')
  edge.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1, 1)
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, 1, 1)
  const sun = ctx.createRadialGradient(.5, .26, .14, .5, .26, .225)
  sun.addColorStop(0, 'black')
  sun.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, 1, 1)
}

// Work in units of one Orb. These perspective coefficients track the
// inner rim in sanctum.mp4; the still is frame zero of the same orbit.
function inset(ctx, plate, frame, phase) {
  const c = cos(phase), s = sin(phase)
  const perspective = 1 / (1 - .108 * c)
  const x = .5 + (.026 * c + .1469 * s) * perspective
  const y = .5 + (.0688 * c - .0615 * s - .013) * perspective
  const radius = .2534 * perspective
  ctx.save()
  // Repeat the view inside its own miniature. A third repeat would be
  // smaller than two CSS pixels, even in the largest banner.
  for (let level = 0; level < 2; level++) {
    ctx.translate(x - radius, y - radius)
    ctx.scale(2 * radius, 2 * radius)
    ctx.drawImage(plate, 0, 0, 1, 1)
    ctx.translate((1 - miniature) / 2, miniatureTop)
    ctx.scale(miniature, miniature)
    if (level === 0) {
      // Let the wet rim show between the glass and the broken reflection.
      const height = frame.naturalHeight || frame.height
      const width = frame.naturalWidth || frame.width
      for (let i = 0; i < 10; i++) {
        const swell = sin(phase * 7 - i * 1.7)
        ctx.globalAlpha = (.64 + .16 * swell) * (1 - i * i / 100)
        ctx.drawImage(frame, 0, (.63 - i * .04 + .03 * swell) * height, width, height * .04,
          (.01 + i * .007) * swell, .796 + i * .04, 1, .043)
      }
      ctx.globalAlpha = 1
    }
    // Clip the miniature at the same curved line as the full-size glass.
    ctx.beginPath()
    const angle = Math.asin(2 * waterline - 1)
    ctx.arc(.5, .5, .497, Math.PI - angle, turn + angle)
    ctx.ellipse(.5, waterline, .45, .065, 0, 0, Math.PI)
    ctx.clip()
    ctx.drawImage(frame, 0, 0, 1, 1)
  }
  ctx.restore()
}

export function bindLake(film, signal) {
  const lake = document.querySelector('header .lake')
  const shore = lake.querySelector('img')
  const wake = document.querySelector('#palantir .wake')
  const poster = document.querySelector('#palantir img:first-child')
  const art = [shore, wake, poster]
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
  wake.before(lens)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const videoClock = film.requestVideoFrameCallback && film.cancelVideoFrameCallback
  let visible = false, frame, scale, line, diameter, decoded, lastFrame = -1
  let stillURL

  // The dialog crops the central sunset; the overview shows the whole Orb.
  // Share one phase-zero rendering per shoreline crop, independent of playback.
  function navigationArt(source) {
    const sunset = document.querySelector('#sunset img')
    if (!sunset) return
    const still = document.createElement('canvas').getContext('2d')
    if (!still) return
    still.canvas.width = still.canvas.height = 720
    still.scale(720, 720)
    still.drawImage(poster, 0, 0, 1, 1)
    landscape(plate, shore, wake, 432)
    inset(still, plate.canvas, poster, 0)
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
    // Sample the current frame once. Downsampling softens the reflection
    // and keeps the strip work off the video decoder.
    const image = !film.hidden && film.readyState >= 2 ? film : poster
    mirror.drawImage(image, 0, 0, reflection.width, reflection.height)
    glass.clearRect(0, 0, 1, 1)
    inset(glass, plate.canvas, reflection, image === film ? phase : 0)
    // An explicit Play can start the film under Reduce Motion. Follow the
    // marble in that case, leaving the surrounding lake and birds still.
    if (!drawLake) return
    mirror.drawImage(lens, 0, 0, reflection.width, reflection.height)
    const { width, height } = canvas
    ctx.clearRect(0, 0, width, height)
    flight(ctx, width, height, scale, phase, true)
    flight(ctx, width, height, scale, phase, false)
    water(ctx, surface, reflection, line, diameter, phase)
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
    const box = canvas.getBoundingClientRect()
    const patch = wake.getBoundingClientRect()
    const orb = poster.getBoundingClientRect()
    const width = canvas.width = surface.width = Math.round(box.width * scale)
    const height = canvas.height = Math.round(box.height * scale)
    // Cache only the part of the lake that moves.
    const horizon = Math.ceil(height * .605)
    surface.height = height - horizon
    const full = lake.clientWidth * scale
    still.drawImage(shore, (width - full) / 2, -horizon, full, height)
    still.drawImage(wake, (patch.x - box.x) * scale, (patch.y - box.y) * scale - horizon,
      patch.width * scale, patch.height * scale)
    diameter = orb.width * scale
    line = (orb.y - box.y) * scale + waterline * diameter
    const pixels = lens.width = lens.height = Math.max(256, Math.ceil(diameter * 1.5))
    glass.setTransform(pixels, 0, 0, pixels, 0, 0)
    landscape(plate, shore, wake, Math.ceil(.6 * pixels))
    const size = reflection.width = reflection.height = Math.ceil(diameter * .5)
    mirror.beginPath()
    mirror.arc(size / 2, size / 2, size * .495, 0, turn)
    mirror.clip()
    paint(film.currentTime)
    lake.classList.add('painted')
    play()
  }
  const resize = new ResizeObserver(prepare)
  resize.observe(lake)
  resize.observe(wake)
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
    lens.remove()
    if (stillURL) URL.revokeObjectURL(stillURL)
    play()
  }, { once: true })
}
