// A fictional wave, independent of forecasts, trip dates and real breaks.
// All riders in a heat get the same ten stars. In the untimed game the
// entire line is visible, and the board can move at most one lane per turn.
const rideLanes = [151, 219, 287]
const rideBeat = 1.6

export function surfCourse(random = Math.random) {
  // Guarantee a choice between keeping a streak and chasing a bigger star.
  const high = random() < .5 ? 0 : 2
  const lanes = [1, high, 2 - high, 1]
  while (lanes.length < 10) {
    const last = lanes.at(-1)
    lanes.push((last + 1 + Math.floor(random() * 2)) % 3)
  }
  return lanes.map((lane, i) => ({ lane, points: [2, 5, 8].includes(i) ? 3 : 1 }))
}

// Best possible untimed line. Ties and deliberate skips are both valid.
export function bestLine(course) {
  let scores = [-Infinity, 0, -Infinity]
  for (const { lane, points } of course) {
    scores = rideLanes.map((_, i) => Math.max(...scores.slice(Math.max(0, i - 1), i + 2)) + (i === lane ? points : 0))
  }
  return Math.max(...scores)
}

export function surfRide(course, untimed) {
  const ride = { course, untimed, lane: 1, y: rideLanes[1], speed: 0, time: 0, hits: [], total: 0, streak: 0, best: 0 }
  function cross() {
    const star = course[ride.hits.length]
    const hit = Math.abs(ride.y - rideLanes[star.lane]) <= 30
    ride.hits.push(hit)
    ride.streak = hit ? ride.streak + 1 : 0
    ride.best = Math.max(ride.best, ride.streak)
    if (hit) ride.total += star.points
  }
  function step(move) {
    if (!untimed || ride.hits.length === course.length || ![-1, 0, 1].includes(move)) return
    const lane = ride.lane + move
    if (rideLanes[lane] == null) return
    ride.lane = lane
    ride.y = rideLanes[lane]
    cross()
  }
  function advance(dt, climb) {
    if (untimed || ride.hits.length === course.length) return
    const seconds = Math.max(0, Math.min(dt, .05))
    ride.speed += ((climb ? -175 : 129) - ride.speed) * (1 - Math.exp(-seconds * 11))
    ride.y = Math.max(140, Math.min(298, ride.y + seconds * ride.speed))
    ride.time += seconds
    if (ride.time >= rideBeat * (ride.hits.length + 1)) cross()
  }
  return { ride, step, advance }
}

// Original side-on illustration. Keep the sky and distant ridges in a
// single backing canvas; animate only the curl, spray, rider and targets.
function surfScene(el) {
  const canvas = el('canvas', 'ride-scene')
  canvas.width = 1360
  canvas.height = 700
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  const sky = el('canvas', '')
  sky.width = canvas.width
  sky.height = canvas.height
  const back = sky.getContext('2d')
  back.scale(2, 2)
  function gradient(c, top, bottom, ...stops) {
    const brush = c.createLinearGradient(0, top, 0, bottom)
    stops.forEach((color, i) => brush.addColorStop(i / (stops.length - 1), color))
    return brush
  }
  function path(c, d, ink, stroke, width = 2) {
    const p = new Path2D(d)
    if (ink) { c.fillStyle = ink; c.fill(p) }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p) }
  }
  function dot(c, x, y, radius, ink) {
    c.fillStyle = ink
    c.beginPath()
    c.arc(x, y, radius, 0, 2 * Math.PI)
    c.fill()
  }
  back.fillStyle = gradient(back, 0, 130, '#8293bd', '#f49b85', '#ffdc92')
  back.fillRect(0, 0, 680, 350)
  dot(back, 495, 70, 64, '#ffe2a53b')
  dot(back, 495, 70, 47, '#fff7bd')
  for (const [x, y] of [[276, 48], [539, 74], [194, 28]]) {
    back.save()
    back.translate(x, y)
    path(back, 'M-60 1Q-34-4-19-4Q-1-19 15-5Q31-11 42-2L84 1Z', '#ffefd09e')
    back.restore()
  }
  path(back, 'M0 125L250 79 278 85 317 58 322 67 348 54 369 72 377 65 396 83 412 76 467 116 575 113 625 86 655 89 680 65V150H0Z', '#79698b')
  path(back, 'M321 67L335 88 349 54 368 98 362 78 396 115H280L317 58 302 95Z', '#ae7981')
  path(back, 'M0 144L309 101 332 103 358 91 370 96 383 90 451 119 525 121 604 94 622 98 680 71V170H0Z', '#235064')
  path(back, 'M0 131L680 121V350H0Z', '#ffdc8d')
  path(back, 'M406 31q9-3 13 2q4-7 13-7M382 42q6-1 9 2q3-5 8-6', null, '#473953', 2.4)
  const sea = gradient(ctx, 67, 350, '#cff8dc', '#10b1af', '#006e88', '#093951')
  const curl = gradient(ctx, 46, 270, '#ffffeb', '#8cdecf', '#147695', '#06436d')
  const star = 'M0-17L5-5 18-5 8 4 11 17 0 10-11 17-8 4-18-5-5-5Z'
  ctx.lineCap = ctx.lineJoin = 'round'
  function target(x, y, triple, size = 1) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    if (triple) dot(ctx, 0, 0, 24, '#993e27')
    path(ctx, star, triple ? '#ffae44' : '#ffe570', '#56321d', 2.8)
    path(ctx, star, null, '#fff8d7', 1.5)
    if (triple) {
      ctx.font = '900 20px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#38231c'
      ctx.fillText('3', 0, 7)
    }
    ctx.restore()
  }
  function draw({ time: t, y, speed, hits, course, untimed, lane }) {
    ctx.drawImage(sky, 0, 0, 680, 350)
    const lift = Math.sin(t * 3) * 6
    path(ctx, `M-5 42C135 ${12 + lift} 238 65 373 103S529 88 685 115V355H-5Z`, sea, '#f4ffef', 5)
    for (let i = 0; i < 42; i++) {
      const x = 690 - (i * 173 + t * (86 + i % 8 * 14)) % 850
      const v = 125 + (i * 53) % 225
      path(ctx, `M${x} ${v}q50 13 96 3`, null, '#b8ffec40', 1 + i % 3)
    }
    ctx.save()
    ctx.translate(0, lift)
    path(ctx, 'M-20 43C45-4 238 18 261 96C173 48 70 138 134 244Q165 287 63 323L-20 329Z', curl)
    path(ctx, 'M-18 79Q137-25 258 92C167 32 17 102 68 210C117 287 51 286-16 270Z', '#014c67a1')
    path(ctx, 'M-10 42C59-3 236 17 263 100C211 41 65 20-10 91Z', '#edfff4')
    for (let i = 0; i < 44; i++) {
      const q = (i / 44 + t * .37) % 1
      dot(ctx, 256 * q, 35 + 70 * q ** 5 + 8 * Math.sin(i * 17), 2 + i % 6, '#f2fff4cf')
      dot(ctx, 45 + 104 * q, 250 - 95 * Math.sin(q * Math.PI) + (i * 83 % 43), 2 + i % 9, '#d7ffef96')
    }
    ctx.restore()
    const x = 208
    if (untimed) {
      for (const v of rideLanes) path(ctx, `M154 ${v}H671`, null, '#edffff70', 2)
      const next = x + 49 + hits.length * 43
      if (hits.length < course.length) {
        ctx.fillStyle = '#fffde742'
        ctx.fillRect(next - 20, 126, 40, 187)
        path(ctx, `M${next - 9} 108h18l-9 12Z`, '#fff')
        for (const [i, v] of rideLanes.entries()) {
          if (Math.abs(lane - i) <= 1) path(ctx, `M${x} ${y}L${next} ${v}`, null, '#fff7b0ad')
        }
      }
    }
    for (let i = 0; i < course.length; i++) {
      const a = course[i]
      const sx = untimed ? x + 49 + 43 * i : x + (rideBeat * (i + 1) - t) * 202
      if (sx > 710) continue
      if (i < hits.length) {
        if (untimed) dot(ctx, sx, rideLanes[a.lane], 7, hits[i] ? '#ffe570' : '#163d55')
        continue
      }
      target(sx, rideLanes[a.lane], a.points === 3, untimed ? .82 : 1.15)
    }
    // Turn the board around its center; the rider bends into the slope.
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(speed * .002)
    for (let i = 0; i < 20; i++) {
      const q = (i / 20 + t * 1.6) % 1
      dot(ctx, -28 - 133 * q, -q * (1 - q) * (i % 5 * 30) + q * (i % 11), 1 + q * 5, '#e9fff9cc')
    }
    const ink = '#112f3c'
    path(ctx, 'M-46 0Q-21 15 29 4L52-9Q19-1-46 0', '#ffc064', '#fffcea', 3)
    path(ctx, 'M-10-29L-5-16-22-3H-13M-5-25L17-18 13-4H22', null, ink, 8)
    path(ctx, 'M-18-38L-8-48 4-31-5-20-15-23Z', '#ff7249', ink, 3)
    path(ctx, 'M-4-49L-26-38-41-43M-1-49L15-37 37-39', null, ink, 6)
    path(ctx, 'M-17-28Q-18-44-6-56L8-48-5-24Z', '#fb6c48', ink, 3)
    dot(ctx, 6, -58, 10, ink)
    path(ctx, 'M-2-58Q-3-72 14-64L20-60Z', '#ffdd75')
    ctx.restore()
    if (!untimed && hits.length) {
      const age = t - hits.length * rideBeat
      if (age < .72) {
        const i = hits.length - 1
        ctx.font = 'bold 26px sans-serif'
        ctx.fillStyle = '#11334a'
        ctx.textAlign = 'center'
        ctx.fillText(hits[i] ? `+${course[i].points}` : 'Miss', 125, 91 - age * 26)
      }
    }
  }
  return { canvas, draw }
}

export function surfGame(el, button, show) {
  const { canvas, draw } = surfScene(el)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let course = surfCourse(), count = 1, untimed = reduced.matches, scores = [], running = false
  let frame, last, held, control, pause, current
  const line = el('p', 'ride-line')
  line.setAttribute('role', 'status')
  const controls = el('div', 'ride-controls')
  const meter = el('div', 'ride-meter')
  function stop() {
    cancelAnimationFrame(frame)
    running = held = false
    last = undefined
  }
  function setup() {
    stop()
    scores = []
    const players = el('select', '')
    for (let i = 1; i <= 4; i++) players.append(new Option(i === 1 ? 'Solo' : `${i} riders · pass & play`, i))
    players.value = String(count)
    players.onchange = () => { count = +players.value }
    const style = el('select', '', new Option('Arcade · 16 seconds', 'arcade'), new Option('Plan a line · No timer', 'line'))
    style.value = untimed ? 'line' : 'arcade'
    function explain() {
      untimed = style.value === 'line'
      draw(surfRide(course, untimed).ride)
      line.textContent = untimed ? 'Move one lane at a time. Can you find the highest scoring path through ten stars?' :
        'Hold to climb the wave. Release to drop. Steer the board through ten stars.'
    }
    style.onchange = explain
    explain()
    show('Ride the Set', canvas, line, el('div', 'ride-setup', el('label', '', 'Riders', players),
      el('label', '', 'Game', style)), button('Start heat', start, 'primary'),
    el('small', '', 'Everyone rides the same wave. Gold stars score 1, orange stars score 3. Fictional surf.'))
  }
  function update() {
    const { ride } = current
    const index = ride.hits.length
    meter.replaceChildren(el('strong', '', `Rider ${scores.length + 1} / ${count}`),
      el('span', '', `Star ${Math.min(10, index + 1)} / 10`), el('strong', '', `${ride.total} pts`))
    if (untimed && index < course.length) {
      const next = course[index]
      const name = n => ['high', 'middle', 'low'][n]
      line.textContent = `Board: ${name(ride.lane)}. Next: ${name(next.lane)} (${next.points} pt${next.points === 1 ? '' : 's'}). ` +
        (course[index + 1] ? `Then ${name(course[index + 1].lane)} (${course[index + 1].points}).` : 'Last turn.')
      controls.firstChild.disabled = ride.lane === 0
      controls.lastChild.disabled = ride.lane === 2
    }
    if (index < course.length) return
    stop()
    scores.push(ride.total)
    const finished = scores.length === count
    const best = Math.max(...scores)
    const leaders = scores.flatMap((score, i) => score === best ? [i + 1] : [])
    const result = finished ? (count === 1 ? 'Ride complete' : leaders.length === 1 ?
      `Rider ${leaders[0]} wins!` : `Tie · Riders ${leaders.join(' & ')}`) : `Pass to rider ${scores.length + 1}`
    const scorecard = scores.map((score, i) => el('li', '', `Rider ${i + 1}`, el('strong', '', `${score} points`)))
    const max = untimed ? bestLine(course) : course.reduce((sum, star) => sum + star.points, 0)
    show(result, canvas, el('p', 'ride-line', `Rider ${scores.length} · ${ride.total} of ${max} possible points · Best streak ${ride.best}`),
      el('ol', 'heat-scores', ...scorecard), finished ? button('New heat', () => { course = surfCourse(); setup() }, 'primary') :
        button(`Start rider ${scores.length + 1}`, start, 'primary'))
  }
  function tick(now) {
    if (!running) return
    const before = current.ride.hits.length
    current.advance(last == null ? 0 : (now - last) / 1000, held)
    last = now
    draw(current.ride)
    if (current.ride.hits.length !== before) update()
    if (running) frame = requestAnimationFrame(tick)
  }
  function toggle() {
    if (running) stop()
    else {
      running = true
      control.focus({ preventScroll: true })
      frame = requestAnimationFrame(tick)
    }
    pause.textContent = running ? 'Pause' : 'Resume'
    control.disabled = !running
    line.textContent = running ? 'Hold the button or Space to climb. Release to drop.' : 'Paused. Resume when you’re ready.'
  }
  function start() {
    current = surfRide(course, untimed)
    if (untimed) {
      const move = n => () => { current.step(n); draw(current.ride); update() }
      controls.replaceChildren(button('↑ Climb', move(-1)), button('Level', move(0)), button('↓ Drop', move(1)))
    } else {
      control = button('Hold to climb ↑', () => {}, 'primary ride-hold')
      control.onpointerdown = e => {
        if (!running || !e.isPrimary || e.button) return
        control.setPointerCapture(e.pointerId)
        held = true
      }
      control.onlostpointercapture = control.onpointercancel = control.onpointerup = control.onblur = () => { held = false }
      control.oncontextmenu = e => e.preventDefault()
      control.onkeydown = control.onkeyup = e => {
        if (e.code !== 'Space' && e.key !== 'ArrowUp') return
        e.preventDefault()
        held = e.type === 'keydown'
      }
      pause = button('Pause', toggle)
      controls.replaceChildren(control, pause)
    }
    draw(current.ride)
    update()
    show('Ride the Set', meter, canvas, controls, line)
    if (!untimed) toggle()
  }
  function interrupt() { if (running) toggle() }
  window.addEventListener('blur', interrupt)
  document.addEventListener('visibilitychange', interrupt)
  reduced.addEventListener('change', interrupt)
  setup()
  return () => {
    stop()
    window.removeEventListener('blur', interrupt)
    document.removeEventListener('visibilitychange', interrupt)
    reduced.removeEventListener('change', interrupt)
    canvas.width = canvas.height = 0
  }
}
