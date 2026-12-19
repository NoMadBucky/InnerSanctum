// Coordinates are in the clay model's units, with the origin at the floor of
// the nest. One stop per season; seconds run independently of those years.
const {cos, sin, PI, min, max} = Math
const tau = PI * 2
export const clamp = x => min(1, max(0, x))
export function ease(start, end, x) {
  const t = clamp((x - start) / (end - start))
  return t * t * (3 - 2 * t)
}
const cycle = n => n - Math.floor(n)
const mix = (a, b, f) => a + (b-a)*f
const during = (p, a, b, c, d) => ease(a, b, p) * (1-ease(c, d, p))
const sides = [-1, 1]

function layer(width, height) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c.getContext('2d')
}

function autumn(image) {
  const ctx = layer(image.width, image.height)
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, image.width, image.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i+1] > d[i]) {
      d[i] = d[i+1] * 1.28 + 35
      d[i+1] *= .84
      d[i+2] *= .72
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return ctx.canvas
}

// Painted once on resize. Seeded hills and tree lines stay put when seasons change.
function landscape(w, h, index) {
  const ctx = layer(w, h)
  const swatches = [
    ['#abdbe6', '#fff2d8', '#ffe4af', '#c5d9bc', '#95b69e', '#789b63', '#477660', '#193f39'],
    ['#6fc8de', '#def5eb', '#fff3b6', '#96cfc1', '#73b4a1', '#5a9965', '#286d57', '#123e3c'],
    ['#ebb4a0', '#ffe4ba', '#ffdfa0', '#edc18b', '#c8946a', '#b86537', '#813f31', '#402d32'],
    ['#9bbbdc', '#f7e5e5', '#ffebd4', '#edf4ff', '#c7d9ec', '#96afcc', '#6884a1', '#354963']
  ][index]
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, swatches[0])
  sky.addColorStop(.52, swatches[1])
  sky.addColorStop(.68, swatches[2])
  sky.addColorStop(1, swatches[4])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const glow = ctx.createRadialGradient(w*.71, h*.45, 0, w*.71, h*.45, h*.58)
  glow.addColorStop(0, '#fff8dfef')
  glow.addColorStop(1, '#fff5cf00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  let seed = 14077
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const size = min(w, h)
  for (let i = 0; i < 5; i++) {
    const color = swatches[i+3]
    const height = x => h * (.58 + i*.102 + .042*sin(5*x+i*3) + .029*cos(10*x-i*1.7)
      + .013*sin(19*x+i) - (.055 + i*.028)*Math.pow(2*x - 1, 2))
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= 160; x++) ctx.lineTo(w*x/160, height(x/160))
    ctx.lineTo(w, h)
    ctx.fill()
    for (let j = 0; j < 115; j++) {
      const x = random()
      const r = size * (random() * .009 + .003) * (i + .75)
      const y = height(x)
      ctx.beginPath()
      ctx.ellipse(x*w, y, r, r * (.55 + random()*1.9), 0, 0, tau)
      ctx.fill()
    }
    const mist = ctx.createLinearGradient(0, height(.5)-h*.075, 0, height(.5)+h*.18)
    mist.addColorStop(0, '#fff4da00')
    mist.addColorStop(1, i < 3 ? '#fff4dacc' : '#fff1cd42')
    ctx.fillStyle = mist
    ctx.fillRect(0, 0, w, h)
  }
  // Low-resolution scenery gives the background a shallow depth of field,
  // including on browsers that don't support canvas filters.
  const soft = layer(Math.ceil(w/5), Math.ceil(h/5))
  soft.drawImage(ctx.canvas, 0, 0, soft.canvas.width, soft.canvas.height)
  return soft.canvas
}

export async function theatre(canvas) {
  const ctx = canvas.getContext('2d', {alpha: false})
  const revision = new URL(import.meta.url).search
  const stage = await (await fetch(`assets/stage.json${revision}`)).json()
  const images = {}
  async function load(name) {
    const image = new Image()
    image.src = `assets/${name}.webp${revision}`
    await image.decode()
    images[name] = image
  }
  const pieces = Object.keys(stage)
  await Promise.allSettled(pieces.map(load))
  // Retry dropped pieces after the opening burst of requests has cleared.
  for (const name of pieces) if (!images[name]) await load(name)
  for (const name of ['leaves', 'sprig']) {
    images[name + '-fall'] = autumn(images[name])
    stage[name + '-fall'] = stage[name]
  }
  let w, h, ratio, vertical, views, reunion, openingUnit, valleyFloor
  function resize({openingBottom, verseBottom, titleBottom, linksTop}) {
    w = max(1, canvas.clientWidth)
    h = max(1, canvas.clientHeight)
    vertical = w/h <= .9
    // Allow for both the byline over the eggs and the tallest crests in
    // the valley when the browser's toolbars leave a short reading area.
    openingUnit = max(h*.063, (h*(vertical ? .579 : .662) - openingBottom - 10)/3.16)
    valleyFloor = vertical ? verseBottom + 10 + 3.46*min(w*.052,h*.031) : 0
    // Frame the heart, birds and supporting branch in the actual space
    // between the announcement and links, including phone safe areas.
    const room = max(1, linksTop - titleBottom - 8)
    const above = vertical ? 4.28 : 3.46, below = vertical ? 3.55 : 2.36
    const unit = min(room/(above+below), vertical ? w*.115 : w*.069, h*(vertical ? .068 : .092))
    const origin = titleBottom + (room + (above-below)*unit)/2
    reunion = {unit, origin}
    ratio = min(devicePixelRatio || 1, 2.5, Math.sqrt(3600000/(w*h)))
    canvas.width = Math.round(w*ratio)
    canvas.height = Math.round(h*ratio)
    views = [0, 1, 2, 3].map(i => landscape(w, h, i))
  }

  function sprite(name, x, y, scale=1, rotation=0, mirror=false, alpha=1, stretch=1) {
    if (alpha <= 0 || scale <= 0) return
    ctx.save()
    ctx.globalAlpha *= clamp(alpha)
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.scale(mirror ? -scale : scale, scale * stretch)
    ctx.drawImage(images[name], ...stage[name])
    ctx.restore()
  }

  function glow(x, y, rx, ry, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx, ry)
    const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    paint.addColorStop(0, color)
    paint.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = paint
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }

  function skies(p, t, {summer, amber, frost}) {
    const from = Math.floor(p)
    ctx.drawImage(views[from % 4], 0, 0, w, h)
    ctx.globalAlpha = p-from
    ctx.drawImage(views[(from+1) % 4], 0, 0, w, h)
    ctx.globalAlpha = 1
    const sun = w * (.79 - .09 * amber + .024 * sin(p*.65))
    const horizon = h * (.42 + .067 * amber - .104 * summer + .058*frost - .148*ease(3.5,5,p))
    glow(sun, horizon, h*.31, h*.31, '#ffebafc7')
    ctx.fillStyle = '#fffdefb3'
    ctx.beginPath()
    ctx.arc(sun, horizon, min(w*.054,h*.058), 0, tau)
    ctx.fill()
    for (const [x, y, s, drift] of [[.025,.32,.081,.45], [.23,.478,.041,.57], [.98,.305,.074,.72],
                                    [.84,.484,.042,.31],[-.03,.56,.07,.6]]) {
      const size = min(w*.055, h*s)
      const altitude = y - .12*ease(3.34, 4.9, p)
      sprite('cloud', w*(x + .058*sin(t*.07 + drift*11) - .05*sin(p*drift)), h*altitude, size, 0, x > .5, .57, .74)
    }
    // A small flock beyond the tree.
    for (let i = 0; i < 5; i++) {
      const scale = min(w, h) * (.009 + i*.0016)
      const x = w * (cycle(.18 + t*.017 + p*.027)*1.38 - .27) + scale*2.1*i
      const y = h * (.344 + .021 * cos(i*1.85) + .018*sin(t*.33 + i) + .044*ease(7,7.5,p))
      const flap = (.25 + .44*sin(t*2.1 + i*1.3)) * scale
      ctx.strokeStyle = '#5b594977'
      ctx.lineWidth = max(1, scale*.14)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x-scale, y-flap)
      ctx.quadraticCurveTo(x-scale*.4, y-flap, x, y)
      ctx.quadraticCurveTo(x+scale*.4, y-flap*1.35, x+scale*.93, y-flap*1.33)
      ctx.stroke()
    }
  }

  function berry(x, y, size) {
    if (size <= 0) return
    glow(x, y+.25*size, 1.44*size, 1.4*size, '#55181588')
    ctx.fillStyle = '#d94b38'
    ctx.beginPath()
    ctx.arc(x, y, size, 0, tau)
    ctx.fill()
    glow(x-.34*size, y-.31*size, .52*size, .46*size, '#fff7d7ed')
  }

  function flowers(x, y, scale, r, flip, {summer, amber, frost}, t, lush=false, harvest=false) {
    if (scale <= 0) return
    const a = r + .032*sin(t*1.2 + x*5)
    const name = lush ? 'leaves' : 'sprig'
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(flip ? -scale : scale, scale)
    sprite(name, 0, 0, 1, 0, false, 1-frost)
    sprite(name + '-fall', 0, 0, 1, 0, false, amber)
    sprite('winter', 0, 0, 1, 0, false, frost)
    const bloom = clamp(1-amber-frost-.86*summer)
    sprite(lush ? 'bloom' : 'daisy', .71, -.46, .59*bloom, -a + .2*sin(t*.48))
    sprite(lush ? 'daisy' : 'bloom', 1.27, -.69, .315*bloom, a)
    const fruit = summer + .7*amber
    berry(.73, -.54, .125*fruit)
    if (!harvest) berry(.9, -.41, .152*fruit)
    berry(.66, -.31, .106*fruit)
    ctx.restore()
    if (harvest) {
      // The outer berry hangs from this moving spray until a bill reaches it.
      const dx = (flip ? -1 : 1)*.99*scale, dy = -.39*scale
      return {x:x+dx*cos(a)-dy*sin(a), y:y+dx*sin(a)+dy*cos(a), radius:.224*fruit}
    }
  }

  function foliage(p, t, season, foreground) {
    const size = min(w, h)
    for (const sign of [-1, 1]) {
      const flip = sign > 0
      const x = flip ? w : 0
      const depth = .019 * sin(p * .77 + sign)
      if (!foreground) {
        flowers(x+sign*.101*size, h*(.784 + depth), size*.105, sign*.46, flip, season, t, true)
        flowers(x+sign*.07*size, h*(.75 + depth), size*.088, sign*.06, flip, season, t)
        continue
      }
      const branch = min(h*.128, w*.12) * (1 - .22 * ease(4, 5, p))
      flowers(x+sign*.012*size, h*(.993 + depth), branch, sign*.26, flip, season, t, true)
      flowers(x-sign*.15*size, h*1.055, branch*.72, sign*.51, flip, season, t+1)
      flowers(x+sign*.04*size, h*.916, branch*.85, -sign*.19, flip, season, t-.84)
    }
  }

  // All carried objects follow the rotated beak rather than the bird's feet.
  function beak({x, y, size, tilt, mirror, stretch=1}) {
    const reach = mirror ? -1.1 : 1.1
    return [x + size*(reach*cos(tilt) + 1.6*stretch*sin(tilt)),
      y + size*(reach*sin(tilt) - 1.6*stretch*cos(tilt))]
  }

  function reachFor(bird, x, y, bend) {
    const [bx, by] = beak(bird)
    bird.x += (x-bx)*bend
    bird.y += (y-by)*bend
  }

  const carrying = new Set()
  const feeding = p => during(p, 1.12, 1.36, 2.52, 2.83)
  let breakfast

  function parent({side, young, beat, beg}, p, t, extent, fruit) {
    const right = side > 0
    const color = right ? 'rose' : 'blue'
    // Stay over the eggs, lean in to listen, then make room for the caps.
    // Only a hungry chick sets a parent off on a trip to the berry spray.
    const feed = feeding(p)
    const open = during(p, .025, .42, 2.36, 2.88)
    const listen = during(young.hatch, .02, .17, .36, .55)
    const family = ease(6.32, 6.92, p)
    const travel = feed*during(beat, .125, .246, .315, .432)
    const arc = feed*sin(PI*travel)
    const peck = feed*during(beat, .233, .265, .295, .33)
    const lean = feed*during(beat, .409, .46, .49, .545)
    // Pick up only on contact, even when the reader turns back mid-flight.
    if (peck === 1) carrying.add(side)
    if (beat < .23 || beat > .86 || !feed) carrying.delete(side)
    const picked = carrying.has(side)
    const old = ease(3.81, 5.34, p)
    const shift = right ? 2.56 : 0
    const kiss = during(cycle(t/8), .51, .546, .585, .61) * (1-open)
    const flinch = during(young.hatch, .34, .58, .84, 1)
    const base = 1.2 + .035*sin(t*1.22+shift) + .14*family + .46*open + .82*feed + .32*flinch
    const x = side*(mix(base, min(extent-1.18, 4.36), travel) - .065*kiss)
    const crouch = feed*during(beat, .067, .111, .125, .155)
    const y = -.035 + .026*cos(t*2.2+shift) + .14*listen + .18*crouch
      - .21*travel - 1.35*arc + .24*lean
    const size = 1 - travel*.21
    const outward = travel > .13 && beat < .235
    const mirror = outward ? !right : right
    const tilt = side*(.032*cos(t*1.36+shift) - .14*listen - .105*open + .08*(feed+flinch) - .06*beg
      - .21*lean - .02*kiss - .13*peck + (outward ? -.19 : .18)*arc)
    const blink = cycle(t/(right ? 5.23 : 4.61) + (right ? .22 : .65))
    const eyes = blink < .041 || kiss > .8
    const teach = during(p, 2.78, 2.99, 3.19, 3.43)*during(cycle(t/4+side*.25), .1,.18,.35,.43)
    const wing = (arc > .14 || teach > .5) && sin(t*17+shift) > -.18
    const bird = {x,y,size,tilt,mirror,stretch:1 + .012*sin(t*2.1 + shift)}
    if (peck) reachFor(bird, fruit.x, fruit.y, peck)
    const [cx,cy] = beak(young)
    if (picked && lean) reachFor(bird, cx+side*.14, cy-.05, lean)
    const refill = picked ? ease(.56, .86, beat) : 1
    berry(fruit.x, fruit.y, fruit.radius*refill)
    sprite(`${color}-${wing?'fly':eyes?'asleep':'awake'}`, bird.x, bird.y, size, tilt, mirror, old === 1 ? 0 : 1, bird.stretch)
    sprite(`${color}-${wing?'soar':eyes?'rest':'elder'}`, bird.x, bird.y, size, tilt, mirror, old, bird.stretch)
    if (picked && beat < .49) {
      const [bx,by] = beak(bird)
      const bite = ease(.46, .49, beat)
      berry(mix(bx,cx-side*.13,bite), mix(by,cy,bite), fruit.radius*(1-bite))
    }
    return travel
  }

  const families = [
    {side:-1, child:'mint', partner:'peach'},
    {side:1, child:'pink', partner:'lilac'}
  ]
  const lift = 3.69, tuck = 4.91

  function youngster({side:sign, child}, grip, p, t, beg) {
    const right = sign > 0
    const shell = right ? 'gold' : 'green'
    const hatch = clamp((p-.17-sign*.102)/.716)
    const emerge = ease(.435, .74, hatch)
    const hungry = ease(1.12, 2, p)
    const scramble = ease(2.4, 2.96, p - sign*.04)
    const phase = t*3.34+sign*2.62
    const practice = during(cycle(t/(right ? 4.1 : 5.75)+sign*.24), .2,.44,.49,.74)
      * scramble * (1-ease(3.14, 3.6, p))
    const q = p-sign*.042
    const pick = ease(3.32, 3.94, q)
    const x = sign * (.56 + scramble*1.71 + practice*(vertical ? .47 : 1.45) - .45*pick)
    const y = .015 - scramble*.72 - sin(PI*scramble)*.79 - practice*(right ? .59 : 1.03) + .38*pick
    const wiggle = during(cycle(t/6.14 + sign*.25), .25,.38,.46,.59)
    const knock = during(hatch, 0, .11, .4, .49)
    const shake = (.022*sin(phase*.57) + .069*wiggle*sin(14*t))*(1-emerge)
      + .122*knock*sin(hatch*tau*6)
    const size = .45 + .09*hungry + .14*scramble + .052*pick
    const bob = .047*sin(phase) - .093*hungry*Math.abs(sin(phase)) - .17*wiggle
    const tilt = sign*(-.025 + .046*sin(phase*.57) - .12*hungry + .39*pick - .12*practice)
    const pose = scramble < .48 ? 'chick' : (practice > .06 && sin(t*16)>0 ? 'fly' : 'awake')
    const bend = during(q, 3.32, lift-.025, lift+.025, 3.98)
    const rise = .68*(1-emerge) - .055*sin(PI*emerge) - .19*beg
    const bird = {x, y:y+bob*emerge+rise-(1-hungry)*.34, size, mirror:!right,
      tilt:mix(tilt-sign*.25*beg,sign*.87,bend), stretch:1+.029*cos(phase), pose:`${child}-${pose}`,
      hatch, shell, hungry, shake, shellY:y, sign, beg}
    if (bend) reachFor(bird, ...grip, bend)
    return bird
  }

  // Cut the painted egg on the very line the chick cracks. Both halves
  // retain their texture, including when the reader reverses the action.
  const fault = 'M-.449 -.955 L-.335 -.846 -.216 -1.042 -.057 -.88 .065 -1.06 .193 -.873 .322 -1.008 .455 -.935'
  const crack = new Path2D(fault)
  const cap = new Path2D(fault + ' H.6 V-1.5 H-.6 V-.955 Z')
  const cup = new Path2D(fault + ' H.6 V.1 H-.6 V-.955 Z')

  function piece(egg, mask) {
    ctx.save()
    ctx.clip(mask)
    sprite(egg, 0, 0)
    ctx.strokeStyle = '#fff5d4'
    ctx.lineWidth = .048
    ctx.stroke(crack)
    ctx.restore()
  }

  function hatchling(bird) {
    const {x, shellY:y, hatch, shell, shake, hungry, sign, beg} = bird
    const egg = `${shell}-egg`
    const lift = ease(.435, .74, hatch)
    const fall = ease(.68, 1, hatch)
    if (hungry < 1) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(shake + .065*sign*(1-lift))
      if (!lift) {
        sprite(egg, 0, 0)
        const split = ease(.09, .425, hatch)
        if (split) {
          ctx.lineJoin = 'round'
          ctx.setLineDash([1.45*split, 2])
          ctx.strokeStyle = '#68432b'
          ctx.lineWidth = .016 + .032*split
          ctx.stroke(crack)
        }
        ctx.restore()
        return
      }
      sprite(`${shell}-shell`, 0, .16*lift + .88*hungry)
      glow(0, -.83 + .88*hungry, .47, .18, '#623c23ba')
      ctx.restore()
    }
    show(bird)
    if (hungry < 1) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(shake + .065*sign*(1-lift))
      ctx.save()
      ctx.translate(0, .18*lift + .88*hungry)
      piece(egg, cup)
      ctx.restore()
      if (fall < 1) {
        // A cap rides up on the crest, tips, and rolls down behind the rim.
        ctx.translate(sign*(.055*lift + .98*fall), -.96 - .64*lift - .34*sin(PI*fall) + 2.12*fall)
        ctx.rotate(sign*(.17*lift + 2.43*fall))
        ctx.translate(0, .96)
        piece(egg, cap)
      }
      ctx.restore()
    }
    if (beg) {
      const [bx, by] = beak(bird)
      ctx.strokeStyle = '#a54b24'
      ctx.lineWidth = .043
      ctx.lineCap = 'round'
      for (const angle of [.35, .87, 1.39]) {
        const dx = sign*cos(angle), dy = -sin(angle)
        ctx.beginPath()
        ctx.moveTo(bx+dx*.12, by+dy*.12)
        ctx.lineTo(bx+dx*(.12+.18*beg), by+dy*(.12+.18*beg))
        ctx.stroke()
      }
    }
  }

  // While the beak bends to the grip point the twig stays in the weave.
  // Change its anchor only at contact, in either direction of scroll.
  function keepsake(home, p) {
    const {side, scale, young, adults, oldGrip, newGrip} = home
    const q = p-side*.042
    const bird = adults[0] || young
    const [tx,ty] = q < lift ? oldGrip : q >= tuck ? newGrip : beak(bird)
    const size = q < lift ? .85 : q >= tuck ? scale*1.2 : bird.size*1.2
    ctx.save()
    ctx.translate(tx, ty)
    ctx.rotate(side*(.36 - .61*ease(lift,3.97,q) + .46*ease(4.65,tuck,q)))
    ctx.scale(side*size, size)
    glow(.44, -.05, .94, .27, '#4a210d77')
    sprite('keepsake', 0, 0)
    sprite(side < 0 ? 'bloom' : 'daisy', .69, -.36, .486)
    sprite('heart', .69, -.36, .14)
    ctx.restore()
  }

  // Each journey starts and ends in a different depth plane. Lift off in
  // front of one rim and land behind the other, without duplicating a bird.
  function grown(home, partner, p, t) {
    const {side, x, y, scale} = home
    const right = side > 0
    const color = partner ? home.partner : home.child
    const q = p-side*.042
    const out = partner ? ease(4.34, 4.94, q) : ease(4.065, 4.78, q)
    const back = partner ? ease(6.29, 6.95, q) : ease(6.12, 6.8, q)
    const start = partner ? {x:side*(home.extent+1), y:y-.71, size:.16, tilt:side*.24} : home.young
    const phase = t*2.38 + (partner ? 2.81 : 0) + side*.76
    const endX = side*(vertical ? (partner ? 2.55 : 1.27) : (partner ? 5.14 : 3.61))
    const endY = vertical ? (right ? 2.875 : 2.79) - (partner ? .155 : 0)
      : right ? .37 : partner ? .55 : .48
    const arc = sin(PI*out) + sin(PI*back)
    const hop = during(cycle(t/6.5 + side*.16 + (partner ? .46 : 0)), .09,.17,.19,.27)
    const size = mix(mix(start.size, scale, out), vertical ? .555 : .68, back)
    const perch = x + (partner ? side : -side)*1.18*scale
    const travelX = mix(mix(start.x, perch, out), endX, back)
    const travelY = mix(mix(start.y, y, out), endY, back) - arc*(partner ? .76 : vertical ? 1.19 : 1.54)
    const tilt = mix(start.tilt, .047*sin(phase) - side*.18*arc, out)
    const mirror = partner || (back > .05 && back < .95) ? right : !right
    const wing = (arc > .05 || hop > .4) && sin(t*16+side+phase) > -.22
    const bend = partner ? 0 : during(q,4.67,tuck-.02,tuck+.02,5.12)
    const bird = {
      x:travelX, y:travelY + size*out*(.038*sin(phase) - .32*hop), size,
      tilt:mix(tilt,side*.9,bend), mirror, stretch:mix(start.stretch || 1,1,out),
      pose:`${color}-${wing?'fly':'awake'}`, alpha:1,
      inside: out > .85 && back < .16, landed:back > .96
    }
    if (bend) reachFor(bird, ...home.newGrip, bend)
    return bird
  }

  function grandchild(home, place, p, t) {
    const {side,x,y,scale} = home
    const born = ease(5.19, 5.88, p-place*.1)
    const back = ease(6.24, 6.91, p-place*.066)
    const phase = t*3.5 + place*4.5
    const arc = sin(PI*back)
    const size = mix(scale*.55, place === 0 ? .425 : .5, back)
    const color = place === 0 ? 'honey' : place > 0 ? 'lilac' : 'peach'
    const flying = arc > .23
    const jump = during(cycle(t/4.83+place*.28), .48,.57,.59,.67)
    return {
      x:mix(x + (side > 0 ? (place-.5)*1.18*scale : 0), place*.926, back),
      y:mix(y+(.59-born*.83)*scale, -.176+.082*place*place, back)
        - arc*(1.13+place*.32) + size*(.098*cos(phase)-.51*jump),
      size, tilt:.113*sin(phase*.7)+side*.27*arc, mirror:flying ? side > 0 : place < 0,
      pose:`${color}-${flying ? (sin(t*17+place)>0?'fly':'awake') : 'chick'}`,
      alpha:born, inside:back < .115
    }
  }

  function show(bird) {
    const {pose, x, y, size, tilt, mirror, alpha, landed} = bird
    if (landed) glow(x, y, size*1.36, .146, '#371c0c7a')
    sprite(pose, x, y, size, tilt, mirror, alpha, bird.stretch)
  }

  function tree(home, p, t, season, ground) {
    const {side,x,y,scale} = home
    if (p <= 3.26) return
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.save()
    if (side < 0) ctx.scale(-1,1)
    const [left,top,width,height] = stage.sapling
    const trunk = images.sapling
    // Stretch only the unbranched lower trunk to reach the bottom of the
    // viewport, including on tall phones when the camera pulls back.
    const cut = Math.round(trunk.height*.72)
    const split = top+height*cut/trunk.height
    ctx.drawImage(trunk, 0,0,trunk.width,cut, left,top,width,split-top)
    ctx.drawImage(trunk, 0,cut,trunk.width,trunk.height-cut, left,split-.03,width,
      max(top+height,(ground-y)/scale+1)-split+.03)
    ctx.restore()
    for (const direction of sides) {
      const branch = direction === side
      flowers(direction*(branch?3.35:3.04), .68, 1.1, -direction*.36, direction<0, season, t, true)
      flowers(direction*(branch?3.75:2.22), branch?4.86:3.79, 1.42, direction*.13, direction<0, season, t-1, true)
      flowers(direction*(branch?4.04:3.34), .47, .96, direction*.44, direction<0, season, t+.71)
    }
    sprite('nest-back', 0, 0)
    ctx.restore()
    for (const bird of [...home.adults, ...home.chicks]) if (bird.inside) show(bird)
    sprite('nest-rim', x, y, scale)
    const love = during(p, 4.75, 5, 5.8, 6.29)
    sprite('heart', x, y-scale*(2.88+.12*sin(t*2+side)), scale*.29*love, side*.18)
    if (p-side*.042 >= tuck) keepsake(home, p)
  }

  function butterfly(p, t, extent, season) {
    const light = clamp(1-season.frost-season.amber) * (1-during(p, 3.48, 4, 6, 6.5))
    if (!light) return
    const phase = tau*cycle(t/19 + .13)
    const land = during(cycle(t/19), .35, .43, .51, .58) * (1-ease(.6,1,p))
    const x = mix(sin(phase)*min(5.88, extent-.66), -.55, land)
    const y = mix(-1.75 - .77*cos(phase*3) + .23*sin(t*2.87), -1.455, land)
    const size = .253*light*mix(1,ease(.68,2.83,Math.abs(x)),ease(.6,1,p))
    if (!size) return
    const flap = .2+.8*Math.abs(sin(t*10))
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(.29*sin(phase*4))
    ctx.scale(size,size)
    for (const side of sides) sprite('butterfly',0,0,flap,0,side<0,1,1/flap)
    ctx.fillStyle = '#70322a'
    ctx.beginPath()
    ctx.ellipse(0,0,.112,.462,0,0,tau)
    ctx.fill()
    ctx.restore()
  }

  // Call and response is visible with the sound off, too.
  function calls({side,x,y,scale}, p, t) {
    const chorus = ease(6.85,7.2,p)
    const singing = during(p, 4.79, 5.14, 6.01, 6.34) + chorus
    if (!singing) return
    const beat = cycle(t/8 + (side > 0 ? .5 : 0))
    for (let i=0; i<3; i++) {
      const u = cycle(beat-i*.045)
      const f = .5-.5*cos(tau*u)
      const a = sin(PI*cycle(u*2))*singing
      const px = mix(mix(side*1.29, x-side*2*scale, f),side*(1.5+1.34*f),chorus)
      const py = mix(mix(-2.75, y-scale*1.92, f) - sin(PI*f)*.93, -2.31-.96*f,chorus)
      ctx.save()
      ctx.translate(px,py+.14*sin(t*3+i))
      ctx.rotate(.14*sin(t*4+i))
      const size = a*mix(vertical ? .202 : .17, .125, chorus)
      ctx.scale(size,size)
      ctx.fillStyle = u < .5 ? (side>0?'#c84835':'#316998') : (side>0?'#cf4784':'#32876a')
      ctx.beginPath()
      ctx.ellipse(0,0,.57,.39,-.45,0,tau)
      ctx.fill()
      ctx.fillRect(.31,-1.63,.218,1.54)
      ctx.beginPath()
      ctx.moveTo(.31,-1.6)
      ctx.bezierCurveTo(.74,-1.94,1.36,-1.29,1.54,-.76)
      ctx.lineTo(.48,-1.14)
      ctx.fill()
      ctx.restore()
    }
  }

  function theatreFrame(p, t) {
    const weight = offset => max(0,1-Math.abs(cycle((p-offset)/4+.5)*4-2))
    const season = {summer:weight(1), amber:weight(2), frost:weight(3)}
    const wide = ease(1.23, 2.94, p)
    const valley = during(p, 3.3, 4.85, 6, 6.96)
    const family = ease(6.06, 6.98, p)
    const finale = ease(7, 7.5, p)
    const normal = vertical
      ? min(h*(.094-.01*wide-.016*family), w*(.139-.033*wide+.009*family))
      : min(h*(.116-.013*wide-.012*valley-.011*family), w*(.113-.024*wide-.004*valley-.019*family))
    const close = mix(min(normal, openingUnit), normal, ease(.52, 1, p))
    const unit = mix(mix(close, min(close,w/11.1), feeding(p)), reunion.unit, finale)
    const origin = mix(h*(vertical ? .579+.082*valley-.057*family : .662+.049*valley-.008*family),
      reunion.origin, finale)
    const extent = w/(2*unit)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    skies(p, t, season)
    foliage(p, t, season, false)
    ctx.save()
    ctx.translate(w/2, origin)
    ctx.scale(unit, unit)
    // Begin with a call, never partway through a flight. The two chicks
    // ask three seconds apart, leaving one parent at home at all times.
    if (!feeding(p)) {
      breakfast = undefined
      carrying.clear()
    } else breakfast ??= t
    const homes = families.map(pair => {
      const {side} = pair
      const beat = cycle((t-(breakfast ?? t))/6 + (side > 0 ? .5 : 0))
      const beg = feeding(p)*during(beat, 0, .052, .095, .14)
      const width = vertical ? w*(.269+.028*family) : min(w*.328,h*.71)
      const height = vertical ? max(.352*h, valleyFloor + .014*h) + .014*side*h : (.408+.022*side+.032*family)*h
      const size = vertical ? min(w*.052,h*.031) : min(w*.036,h*.044)
      // Reveal the existing valley and its empty nests from the edges of
      // the frame rather than growing twigs and straw in midair.
      const scale = mix(size*(.67+.33*valley)/unit, min(.36, size*.67/unit), finale)
      const x = side*mix(extent+7*scale, width/unit, ease(3.26,4.18,p))
      const y = mix((height-origin)/unit, -2.96+side*.2, finale)
      const oldGrip = [side*2.04,.06]
      const newGrip = [x+side*.58*scale, y-.1*scale]
      const home = {...pair,x,y,scale,extent,oldGrip,newGrip,beat,beg,
        young:youngster(pair,oldGrip,p,t,beg), adults:[], chicks:[]}
      if (p > 4) home.adults = [grown(home,false,p,t), grown(home,true,p,t)]
      if (p > 5) home.chicks = (side < 0 ? [-1] : [0,1]).map(place => grandchild(home,place,p,t))
      tree(home,p,t,season,(h-origin)/unit)
      return home
    })
    // A second set of twigs frames the nest, behind the cast.
    for (const side of sides) {
      flowers(side*4.88, .55, .974, -side*.25, side<0, season, t+.7, true)
      flowers(side*3.63, .59, .674, -side*.68, side<0, season, t)
    }
    const length = max(1, w/(23*unit))
    sprite('bough', 0, 0, length, 0, false, 1, 1/length)
    const lower = mix((h-origin)/unit+1.35, 2.33, ease(5.94,6.62,p))
    if (vertical && p > 5.94) sprite('bough', 0, lower, .73, 0, false, 1, .77)
    glow(0, 1.17, 2.9, .67, '#39190eff')
    sprite('nest-back', 0, 0)
    glow(0, -.32, 2.94, .68, '#431c0abd')
    let away = 0
    for (const home of homes) {
      const side = home.side
      const fruit = flowers(side*2.56, -.62, .79, -side*.47, side<0, season, t+.96, false, true)
      away += parent(home, p, t, extent, fruit)
    }
    const tilt = .10*sin(t*1.52)
    sprite('heart', 0, -2.81 - .071*cos(t*2), (.213+.012*sin(t*2.2))*(1-away), tilt)
    if (p < 2.7) {
      glow(0, -.36, 1.55, .94, '#5a280d70')
      for (const home of homes) hatchling(home.young)
    }
    for (const home of homes) {
      for (const bird of home.chicks) if (!bird.inside) show(bird)
    }
    glow(0, -.22, 2.36, .42, '#482109aa')
    sprite('nest-rim', 0, 0)
    for (const home of homes) {
      const {side,adults} = home
      flowers(side*2.79, .38, .49, side*.24, side<0, season, t+.7)
      if (p >= 2.7 && p <= 4) hatchling(home.young)
      for (const bird of adults) if (!bird.inside) show(bird)
      if (p-side*.042 < tuck) keepsake(home, p)
      if (vertical && p > 5.94) flowers(side*3, lower+.5, .73, side*.41, side<0, season, t)
      calls(home,p,t)
    }
    butterfly(p, t, extent, season)
    ctx.restore()
    foliage(p, t, season, true)
    // Petals give way to fireflies, copper leaves and snow.
    for (let i = 1; i <= 55+72*season.frost; i++) {
      const a = cycle(i*.627 + t*.009 + p*.021)
      const y = h*cycle(i*.367 + t*(.014 + i*.00031) + p*.054)
      const x = w*a + sin(i*7 + t*.85)*w*.028
      if (x > w*.06 && x < w*.94 && y < h*.3 || x > w*.28 && x < w*.72 && i%5) continue
      const r = (i % 7 === 0 ? 8-4*season.frost : 1.3 + i%4*.59) * min(1.4, w/850+.42)
      if (season.summer && i%3 === 0) glow(x,y,r*4,r*4,`#fffba3${Math.round(162*season.summer).toString(16).padStart(2,'0')}`)
      ctx.beginPath()
      ctx.fillStyle = season.frost>.5 ? '#ffffffe6' : i%7 ? `rgba(255,253,217,${.51+.29*sin(t*2+i)})`
        : season.amber>.5 ? '#e07a27d6' : season.summer>.5 ? '#fff6a5c2' : '#ffc7afc2'
      ctx.ellipse(x,y,r,max(.8, r*(.64+.35*sin(t+i)+.28*season.frost)),t+i,0,tau)
      ctx.fill()
    }
  }
  return {resize, draw: theatreFrame}
}
