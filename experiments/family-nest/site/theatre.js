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
  const stage = await (await fetch('assets/stage.json')).json()
  const images = {}
  async function load(name) {
    const image = new Image()
    image.src = `assets/${name}.webp`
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
  let w, h, ratio, vertical, views
  function resize() {
    w = max(1, canvas.clientWidth)
    h = max(1, canvas.clientHeight)
    vertical = w/h <= .9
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

  function flowers(x, y, scale, r, flip, {summer, amber, frost}, t, lush=false) {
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
    berry(.9, -.41, .152*fruit)
    berry(.66, -.31, .106*fruit)
    ctx.restore()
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
  function beak({x, y, size, tilt, mirror}) {
    const reach = mirror ? -1.08 : 1.08
    return [x + size*(reach*cos(tilt) + 1.6*sin(tilt)),
      y + size*(reach*sin(tilt) - 1.6*cos(tilt))]
  }

  function parent({side, x:treeX, y:treeY}, p, t, extent) {
    const right = side > 0
    const color = right ? 'rose' : 'blue'
    // Alternating trips: launch, land on the branch, pick a berry, return,
    // lean down to share it. Later, follow the children's flight paths.
    const beat = cycle(t/13 + (right ? .48 : -.02))
    const feed = during(p, 1.06, 1.78, 2.18, 2.65)
    const visit = during(p, 4.78, 5.1, 6, 6.34)
    const family = ease(6.32, 6.92, p)
    const room = 1-during(p, 2.4, 2.94, 4.45, 4.93)-ease(6.05, 6.42, p)
    const trip = during(beat, .12, .226, .284, .394)
    const arc = sin(PI*trip)
    const lean = during(beat, .369, .426, .461, .506)
    const old = ease(3.81, 5.34, p)
    const shift = right ? 2.56 : 0
    const kiss = during(cycle(t/13), .51, .546, .585, .61) * (1-feed)
    const base = 1.192 + .038*sin(t*1.22 + shift) + .14*family + 1.275*feed
    const perch = min(extent-1.25, mix(4.18, Math.abs(treeX)*.82, visit))
    const travel = trip * room
    const hop = (1-room) * trip
    const x = side*(mix(base, perch, travel) + .45*hop - .065*kiss)
    const landing = mix(vertical ? -.45 : .28, treeY*.53+.093*cos(t*6), visit)
    const y = -.035 + .026*cos(t*2.2+shift) + travel*landing
      - arc*room*(.54+.39*ease(.56,1,p)+.6*feed-.33*visit) - hop*(.52-.29*family) + lean*(.12+.18*feed)
    const size = 1 - travel*(.21+.15*visit)
    const outward = travel > .26 && beat < .22
    const mirror = outward ? !right : right
    const tilt = side*(.032*cos(t*1.36+shift) - lean*(.068+.173*feed) - .02*kiss
      + (outward ? -.24 : .13)*arc*room)
    const blink = cycle(t/(right ? 5.23 : 4.61) + (right ? .22 : .65))
    const eyes = blink < .041 || kiss > .8
    const wing = (arc*room > .2 || hop > .36 || travel*visit > .65) && sin(t*17+shift) > -.18
    const breath = 1 + .012*sin(t*2.1 + shift)
    sprite(`${color}-${wing?'fly':eyes?'asleep':'awake'}`, x, y, size, tilt, mirror, old === 1 ? 0 : 1, breath)
    sprite(`${color}-${wing?'soar':eyes?'rest':'elder'}`, x, y, size, tilt, mirror, old, breath)
    const fruit = feed * during(beat, .251, .282, .427, .457)
    if (fruit) {
      const [bx, by] = beak({x,y,size,tilt,mirror})
      sprite('sprig', bx, by, .14*fruit, side*.72, right)
      berry(bx, by+.08, .143*fruit)
    }
    return travel
  }

  function hatchling(sign, p, t) {
    const right = sign > 0
    const color = right ? 'honey' : 'mint'
    const shell = right ? 'gold' : 'green'
    const hatch = ease(.364, .954, p - sign*.072)
    const hungry = ease(1.12, 2, p)
    const scramble = ease(2.21, 2.96, p - sign*.04)
    const phase = t*3.34+sign*2.62
    const practice = during(cycle(t/(right ? 4.1 : 5.75)+sign*.24), .2,.44,.49,.74)
      * scramble * (1-ease(3.14, 3.6, p))
    const pick = ease(3.32, 3.89, p-sign*.044)
    const x = sign * (.56 + scramble*1.71 + practice*(vertical ? .47 : 1.45) - .45*pick)
    const y = .015 - scramble*.72 - sin(PI*scramble)*.79 - practice*(right ? .59 : 1.03) + .38*pick
    const wiggle = during(cycle(t/6.14 + sign*.25), .25,.38,.46,.59)
    const shake = .022*sin(phase*.57) + sin(14*t)*(.105*wiggle + hatch*(1-hatch)*.45)
    if (hatch < 1) {
      sprite(`${shell}-egg`, x, y, 1, shake + .09*sign, false, 1-ease(.19,.74,hatch))
      if (hatch > .02 && hatch < .55) {
        ctx.strokeStyle = `rgba(102,66,26,${.82*(1-ease(.27,.55,hatch))})`
        ctx.lineWidth = .029
        ctx.beginPath()
        ctx.moveTo(x, y-1.414)
        for (let i = 0; i < hatch*20 && i < 7; i++)
          ctx.lineTo(x + (i%2 - .5)*.18, y-1.33+.10*i)
        ctx.stroke()
      }
    }
    const size = .45 + .09*hungry + .14*scramble + .052*pick
    const bob = .047*sin(phase) - .093*hungry*Math.abs(sin(phase)) - .17*wiggle
    const tilt = sign*(-.025 + .046*sin(phase*.57) - .12*hungry + .39*pick - .12*practice)
    const pose = scramble < .48 ? 'chick' : (practice > .06 && sin(t*16)>0 ? 'fly' : 'awake')
    const bird = {x, y:y+bob+(1-hatch)*.93-(1-hungry)*.34, size, tilt, mirror:!right}
    if (p > 4) return bird
    sprite(`${color}-${pose}`, x, bird.y, size, tilt, bird.mirror, ease(.18,.6,hatch), 1 + .029*cos(phase))
    if (hungry < 1) {
      sprite(`${shell}-shell`, x, y + .219 + .4*hungry, 1, shake*.53, false, ease(.16,.43,hatch)*(1-hungry))
    }
    return bird
  }

  // The same two distinctive sprigs travel all the way from rim to beak to
  // new rim. Their positions are functions of the season, even in reverse.
  function keepsake(home, bird, p) {
    const {side, x, y, scale} = home
    const pick = ease(3.45, 3.92, p-side*.044)
    const weave = ease(4.65, 4.95, p-side*.04)
    const [bx, by] = pick && weave < 1 ? beak(bird) : [0,0]
    const tx = mix(mix(side*1.31, bx, pick), x+side*.24*scale, weave)
    const ty = mix(mix(.33, by, pick), y+.28*scale, weave)
    const size = mix(mix(.91, pick ? bird.size*1.16 : 0, pick), scale*1.48, weave)
    ctx.save()
    ctx.translate(tx, ty)
    ctx.rotate(side*(.025 - .25*pick + .28*weave))
    ctx.scale(side*size, size)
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
    const color = partner ? (right ? 'peach' : 'lilac') : (right ? 'honey' : 'mint')
    const q = p-side*.042
    const out = partner ? ease(4.34, 4.94, q) : ease(4.065, 4.78, q)
    const back = partner ? ease(6.29, 6.95, q) : ease(6.12, 6.8, q)
    const start = partner ? {x:x+side*4, y:y-.71, size:.16, tilt:side*.24} : hatchling(side, p, t)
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
    return {
      x:travelX, y:travelY + size*out*(.038*sin(phase) - .32*hop), size, tilt, mirror,
      pose:`${color}-${wing?'fly':'awake'}`, alpha:partner ? ease(0,.62,out) : 1,
      inside: out > .85 && back < .16, landed:back > .96
    }
  }

  function grandchild(home, place, p, t) {
    const {side,x,y,scale} = home
    const born = ease(5.19, 5.88, p-place*.1)
    const back = ease(6.24, 6.91, p-place*.066)
    const phase = t*3.5 + place*4.5
    const arc = sin(PI*back)
    const size = mix(scale*.55, place === 0 ? .425 : .5, back)
    const color = place === 0 ? 'honey' : place > 0 ? 'peach' : 'lilac'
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
    sprite(pose, x, y, size, tilt, mirror, alpha)
  }

  function tree(home, p, t, season, ground) {
    const {side,x,y,scale} = home
    const appear = ease(3.26, 4.28, p)
    if (!appear) return
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.globalAlpha = appear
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
    const build = ease(4.42, 4.93, p-side*.04)
    sprite('nest-back', 0, 1-build, build)
    ctx.restore()
    for (const bird of [...home.adults, ...home.chicks]) if (bird.inside) show(bird)
    sprite('nest-rim', x, y+scale*(1-build), scale*build)
    const love = during(p, 4.75, 5, 5.8, 6.29)
    sprite('heart', x, y-scale*(2.88+.12*sin(t*2+side)), scale*.29*love, side*.18)
    if (p >= 4.99) keepsake(home, home.adults[0], p)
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
      ctx.fillStyle = u < .5 ? (side>0?'#c84835':'#316998') : (side>0?'#d88019':'#32876a')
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
    const finale = ease(7.07, 8, p)
    const unit = vertical
      ? min(h*(.094-.01*wide-.016*family), w*(.139-.033*wide+.009*family))
      : min(h*(.116-.013*wide-.012*valley-.011*family), w*(.113-.024*wide-.004*valley-.019*family))
    const origin = h * (vertical ? .579+.082*valley-.057*family+.041*finale
      : .662+.049*valley-.008*family+.057*finale)
    const extent = w/(2*unit)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    skies(p, t, season)
    foliage(p, t, season, false)
    ctx.save()
    ctx.translate(w/2, origin)
    ctx.scale(unit, unit)
    const homes = sides.map(side => {
      const width = vertical ? w*(.269+.028*family) : min(w*.328,h*.71)
      const height = vertical ? .352+.014*side+.05*finale : .408+.022*side+.032*family
      const size = vertical ? min(w*.052,h*.031) : min(w*.036,h*.044)
      const home = {side, x:side*width/unit, y:(height*h-origin)/unit,
        scale:size*(.67+.33*valley)/unit, adults:[], chicks:[]}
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
    if (vertical && family > 0) sprite('bough', 0, 2.33, .73, 0, false, family, .77)
    glow(0, 1.17, 2.9, .67, '#39190eff')
    sprite('nest-back', 0, 0)
    glow(0, -.32, 2.94, .68, '#431c0abd')
    for (const side of sides) {
      flowers(side*2.56, -.62, .79, -side*.47, side<0, season, t+.96)
    }
    let away = 0
    for (const home of homes) away += parent(home, p, t, extent)
    const tilt = .10*sin(t*1.52)
    sprite('heart', 0, -2.81 - .071*cos(t*2), (.213+.012*sin(t*2.2))*(1-away), tilt)
    if (p < 2.7) {
      glow(0, -.36, 1.55, .94, '#5a280d70')
      for (const side of sides) hatchling(side, p, t)
    }
    for (const home of homes) {
      for (const bird of home.chicks) if (!bird.inside) show(bird)
    }
    glow(0, -.22, 2.36, .42, '#482109aa')
    sprite('nest-rim', 0, 0)
    for (const home of homes) {
      const {side,adults} = home
      flowers(side*2.76, -.14, .494, side*.12, side<0, season, t)
      flowers(side*2.37, .37, .434, side*.13, side<0, season, t+.7)
      const young = p >= 2.7 && p <= 4 ? hatchling(side, p, t) : adults[0]
      for (const bird of adults) if (!bird.inside) show(bird)
      if (p < 4.99) keepsake(home, young, p)
      if (vertical && family) flowers(side*3, 2.83, .73*family, side*.41, side<0, season, t)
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
      if (x > w*.28 && x < w*.72 && (y < h*.3 || i%5)) continue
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
