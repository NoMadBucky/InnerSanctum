import { mapFrame } from './terrain.js?v=swell1'
import { waveChart } from './wave-chart.js?v=swell1'

// Water is drawn at sea level, under the same coast, relief and pin layers.
// Distances here are for illustration. HMRG hillshade supplies the seabed
// colors; the SWAN snapshot supplies no individual waves or break locations.
export function swellTrain({ target, wave }) {
  const [x, y] = target.xy
  if (!wave?.height || !(wave.seconds > 0)) return { x, y, dx: 0, dy: 0, seconds: 1, strength: 0, spacing: 1 }
  const from = wave.fromDegrees * Math.PI / 180
  return { x, y, dx: -Math.sin(from), dy: Math.cos(from), seconds: wave.seconds,
    strength: Math.sqrt(Math.min(12, wave.height) / 6),
    // Long-period swell is more widely spaced. Compress the range so that
    // even short wind waves can be distinguished on a phone.
    spacing: Math.max(.55, Math.min(1.65, wave.seconds / 12)) }
}

// Approximate distance to land in two sweeps. Axial / diagonal steps cost
// 3 / 4. Encode the square root to retain precision along the waterline.
export function distanceField(land, w, h, scale) {
  const d = new Uint16Array(w * h)
  for (let i = 0; i < d.length; i++) {
    if (land[i]) continue
    const left = i % w !== 0, right = (i + 1) % w !== 0
    d[i] = Math.min(65535, left ? d[i - 1] + 3 : Infinity,
      i >= w ? d[i - w] + 3 : Infinity, left && i >= w ? d[i - w - 1] + 4 : Infinity,
      right && i >= w ? d[i - w + 1] + 4 : Infinity)
  }
  for (let i = d.length - 1; i >= 0; i--) {
    if (!d[i]) {
      land[i] = 0
      continue
    }
    const left = i % w !== 0, right = (i + 1) % w !== 0, below = i < d.length - w
    d[i] = Math.min(d[i], right ? d[i + 1] + 3 : Infinity,
      below ? d[i + w] + 3 : Infinity, left && below ? d[i + w - 1] + 4 : Infinity,
      right && below ? d[i + w + 1] + 4 : Infinity)
    land[i] = Math.min(255, Math.round(255 * Math.sqrt(d[i] / (3 * scale * 128))))
  }
  return land
}

function shoreline(outline, surface) {
  const scale = 3, width = 672 * scale, height = 576 * scale
  const mask = new Uint8Array(width * height)
  // One padded texture around the whole map, reusable through every turn
  // and zoom. Prefer the more detailed coast that was used to cut the DEM.
  if (surface) {
    for (let y = 0; y < height; y++) {
      const v = (y + .5) / scale - 48
      for (let x = 0; x < width; x++) mask[y * width + x] = surface.elevation((x + .5) / scale - 88, v)
    }
  } else {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)
    ctx.translate(88, 48)
    ctx.fill(new Path2D(outline))
    const { data } = ctx.getImageData(0, 0, width, height)
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3]
  }
  return { width, height, data: distanceField(mask, width, height, scale) }
}

const oceanFragment = `#version 300 es
precision highp float;
uniform sampler2D coast, grain, bottom, heights;
uniform vec4 bounds, region;
uniform bool gridded;
uniform vec4 camera; // centre, zoom, pitch
uniform vec4 frame; // SVG viewBox, including the landscape margins
uniform vec2 turn, size;
uniform vec4 source[12]; // pin + travel vector
uniform vec4 swell[12];  // phase, relative strength, spacing, group phase
uniform int count;
uniform float clock;
out vec4 color;
const float tau = 6.2831853;

float noise(vec2 p) { return texture(grain, p / 256.).r - .5; }
float water(vec2 p) {
  float d = texture(coast, (p + vec2(88.,48.)) / vec2(672.,576.)).r;
  return 128. * d * d;
}

// Sum broad faces, thin lips and the wind-blown remains of breaking crests.
// Phase increases along the travel vector and advances once per peak period.
// A distance term curves and compresses the fronts as they approach shore.
vec3 train(int i, vec2 p, float d, float unit, float ripple, float fleck) {
  vec4 s = swell[i];
  vec2 heading = source[i].zw;
  vec2 delta = (p - source[i].xy) / (unit * s.z);
  float along = dot(delta, heading);
  float across = dot(delta, vec2(-heading.y,heading.x));
  float bend = 1.3 * (1. - exp(-d * .58));
  float arc = .115 * sin(across * 1.1 + along * .55) + .045 * sin(across * 2.4 - along * .8);
  float phase = along - bend + arc + .08 * ripple - s.x;
  float group = .58 + .32 * cos(.98 * along + across * .37 - s.w)
    + .16 * cos(.66 * along - 1.05 * across - 2. * s.w);
  float strength = s.y * group;
  float curl = .5 + .5 * sin(across * 1.54 + along * .8 + 1.8 * ripple + s.w);
  float crest = fract(phase + .5) - .5;
  float peak = exp(-abs(crest) * 23.);
  float face = .55 * cos(phase * tau) - .76 * sin(phase * tau) + .29 * cos(phase * 2. * tau);
  float breaker = (1. - smoothstep(.24, 1.6 + s.y, d)) * smoothstep(.16, .99, strength + .48 * curl);
  float trail = fract(-phase + .04 + .13 * fleck);
  float lace = smoothstep(.18, .85, .44 + .93 * fleck + .53 * ripple);
  float foam = breaker * (peak * (.75 + curl) + lace * exp(-trail * (6. - 3. * curl)) * 2.2);
  return vec3(face * strength, peak * strength * (.36 + curl), foam) * min(1., 3. * s.y);
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  vec2 uv = (frame.xy + screen * frame.zw - vec2(280.,233.)) / (camera.z * vec2(1., camera.w));
  vec2 p = camera.xy + mat2(turn.x, -turn.y, turn.y, turn.x) * uv;
  float dist = water(p);
  // The same water layer stays beneath the relief as the camera banks.
  if (dist == 0.) { color = vec4(.93,.91,.71,1.); return; }
  float unit = 23. / pow(camera.z, .77);
  vec2 q = (p - source[0].xy) / unit;
  float d = dist / unit;
  vec2 st = (p - bounds.xy) / bounds.zw;
  vec4 bed = texture(bottom, st);
  // Fade at the survey boundary instead of smearing the last column across
  // open water in a wide or rotated view.
  vec2 edgeDistance = min(st, 1. - st);
  bed.a *= smoothstep(0., .018, min(edgeDistance.x, edgeDistance.y));
  if (count == 0) {
    color = vec4(mix(vec3(.02,.18,.34), bed.rgb, bed.a), 1.);
    return;
  }
  vec2 drift = vec2(-.025,.04) * clock;
  float ripple = noise(q * 2.6 + drift) + .5 * noise(q * 7.2 - drift * 2.);
  float fine = noise(q * 23. + drift * 3.);
  float fleck = fine + .73 * noise(q * 51. - drift * 5.) + .35 * noise(q * 12. - drift);

  // Keep the two nearest trains in the overview. Cross-fade the visual
  // profiles (never their reported numbers). A missing cell still owns its
  // patch of water. In close-up only the selected model cell drives motion.
  int a = 0, b = 0;
  vec3 nearest = vec3(1.e8);
  for (int i = 0; i < 12; i++) {
    if (i >= count) break;
    vec2 offset = p - source[i].xy;
    float r = dot(offset,offset);
    if (r < nearest.x) { nearest = vec3(r, nearest.xy); b = a; a = i; }
    else if (r < nearest.y) { nearest.yz = vec2(r, nearest.y); b = i; }
    else nearest.z = min(nearest.z, r);
  }
  vec3 wave = train(a, p, d, unit, ripple, fleck);
  if (count > 1) {
    float weight = .5 * (1. - smoothstep(0., min(nearest.z - nearest.x, 2000. + nearest.x) + .01, nearest.y - nearest.x));
    wave = mix(wave, train(b, p, d, unit, ripple, fleck), weight);
  }

  // At island scale, use local SWAN heights to distinguish the shelter
  // of a bay from the exposed water beyond. Avoid fading towards zero
  // where a sample borders land or the edge of model coverage.
  float washStrength = 1.;
  if (gridded) {
    vec2 uvSea = (p - region.xy) / region.zw;
    vec2 border = min(uvSea, 1. - uvSea);
    vec2 field = texture(heights, uvSea).rg;
    float weight = smoothstep(.0, .035, min(border.x, border.y)) * field.g;
    float strength = sqrt(2. * field.r / max(.001, field.g));
    wave *= mix(1., strength / max(.5, swell[a].y), weight);
    washStrength = mix(1., min(1., strength), weight);
  }
  // Luminous shallows, darker blue offshore, broken reflections on the
  // back of a wave and a narrow line of whitewater that dissolves behind it.
  float shelf = d * (1. + .24 * noise(q * 1.3) + .12 * ripple);
  vec3 sea = mix(vec3(.008,.107,.245),vec3(.016,.33,.485), exp(-shelf * .31));
  sea = mix(sea, vec3(.00,.66,.68), exp(-shelf * .79));
  sea = mix(sea, vec3(.55,.94,.78), exp(-shelf * 2.9));
  sea = mix(sea, bed.rgb, .78 * bed.a);
  sea += vec3(.02,.061,.068) * (ripple + .46 * fleck);
  sea += vec3(.034,.165,.19) * wave.x;
  sea += vec3(.22,.51,.49) * wave.y * (.79 + fleck * .66);
  float glint = smoothstep(.68,1.02, fleck + wave.x * .36 + ripple * .26);
  sea += vec3(1.,.98,.8) * glint * (.12 + .47 * max(0.,wave.x));
  float wash = washStrength * (1. - smoothstep(.02, .29, d)) * (.78 + fleck * .65);
  sea = mix(sea, vec3(.94,1.,.99), clamp(wave.z + wash,0.,.98));
  vec2 edge = 2. * screen - 1.;
  color = vec4(sea * (1. - .13 * dot(edge,edge)), 1.);
}`

function oceanGL(canvas, outline) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, `#version 300 es
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(p,0.,1.);
    }`], [gl.FRAGMENT_SHADER, oceanFragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  const u = Object.fromEntries(['coast', 'grain', 'bottom', 'bounds', 'size', 'turn', 'camera', 'frame', 'source', 'swell', 'clock', 'count',
    'heights', 'region', 'gridded']
    .map(k => [k, gl.getUniformLocation(program, k)]))
  function texture(unit, name, wrap) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.uniform1i(u[name], unit)
  }
  const upload = (w, h, data) =>
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data)
  texture(1, 'grain', gl.REPEAT)
  let seed = 17
  upload(256, 256, Uint8Array.from({ length: 65536 }, () => (seed = Math.imul(seed, 1664525) + 1013904223) >>> 24))
  texture(2, 'bottom', gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.uniform4f(u.bounds, 0, 0, 1, 1)
  texture(3, 'heights', gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, null)
  texture(0, 'coast', gl.CLAMP_TO_EDGE)
  let terrainKey = null, fieldKey
  const sources = new Float32Array(48), waves = new Float32Array(48)
  return (view, trains, time, surface, field) => {
    gl.uniform1i(u.gridded, field ? 1 : 0)
    if (field && fieldKey !== field) {
      gl.activeTexture(gl.TEXTURE3)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, field.width, field.height, 0, gl.RG, gl.UNSIGNED_BYTE, field.heights)
      gl.uniform4f(u.region, ...field.bounds)
      gl.activeTexture(gl.TEXTURE0)
      fieldKey = field
    }
    if (terrainKey !== surface) {
      const { width, height, data } = shoreline(outline, surface)
      upload(width, height, data)
      if (surface?.seafloor) {
        const bed = surface.seafloor
        gl.activeTexture(gl.TEXTURE2)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bed.image)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.uniform4f(u.bounds, bed.x, bed.y, bed.width, bed.height)
        gl.activeTexture(gl.TEXTURE0)
      }
      terrainKey = surface
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(u.size, canvas.width, canvas.height)
    gl.uniform2f(u.turn, view.cos, view.sin)
    gl.uniform4f(u.camera, view.cx, view.cy, view.zoom, view.pitch)
    const frame = view.frame || mapFrame
    gl.uniform4f(u.frame, frame.x, frame.y, frame.width, frame.height)
    gl.uniform1f(u.clock, time)
    gl.uniform1i(u.count, trains.length)
    trains.forEach(({ x, y, dx, dy, seconds, strength, spacing }, i) => {
      sources.set([x, y, dx, dy], i * 4)
      const cycles = time / seconds
      waves.set([cycles % 1, strength, spacing, cycles * .49 % (Math.PI * 2)], i * 4)
    })
    gl.uniform4fv(u.source, sources)
    gl.uniform4fv(u.swell, waves)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

// A lighter chart for browsers without WebGL. Draw each incoming train
// through a softly feathered window centred on its own pin.
function ocean2D(canvas, outline) {
  const ctx = canvas.getContext('2d'), coast = new Path2D(outline)
  return (view, trains, time, surface) => {
    const { zoom, pitch, cx, cy, yaw } = view
    const unit = 23 / zoom ** .77
    const frame = view.frame || mapFrame
    ctx.setTransform(canvas.width / frame.width, 0, 0, canvas.height / frame.height, 0, 0)
    ctx.translate(-frame.x, -frame.y)
    ctx.fillStyle = '#08385a'
    ctx.fillRect(frame.x, frame.y, frame.width, frame.height)
    ctx.translate(280, 233)
    ctx.scale(zoom, zoom * pitch)
    ctx.rotate(yaw * Math.PI / 180)
    ctx.translate(-cx, -cy)
    ctx.lineJoin = 'round'
    for (const [width, color] of [[9, '#095475'], [5, '#076e88'], [2.5, '#159ba7'], [1, '#51cabe'], [.24, '#ceffeb']]) {
      ctx.lineWidth = unit * width
      ctx.strokeStyle = color
      ctx.stroke(coast)
    }
    if (surface?.seafloor) {
      const { x, y, width, height, image } = surface.seafloor
      ctx.drawImage(image, x, y, width, height)
    }
    for (const { x, y, dx, dy, seconds, spacing, strength } of trains) {
      if (!strength) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.atan2(-dx, dy))
      ctx.scale(unit, unit)
      const r = trains.length === 1 ? 24 : 5
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      fade.addColorStop(0, '#ecffff')
      fade.addColorStop(1, '#7de6fa00')
      ctx.strokeStyle = fade
      const cycles = time / seconds
      for (let n = -Math.ceil(r / spacing); n < r / spacing; n++) {
        const pos = (n + cycles % 1) * spacing
        ctx.beginPath()
        for (let i = -r; i <= r; i += .24) ctx.lineTo(i, pos + .13 * Math.sin(i + pos * .7))
        const set = strength * (.6 + .35 * Math.sin(pos - cycles * .5))
        ctx.lineWidth = .31
        ctx.globalAlpha = Math.min(1, .18 * set)
        ctx.stroke()
        ctx.lineWidth = .055
        ctx.globalAlpha = Math.min(1, .85 * set)
        ctx.stroke()
      }
      ctx.restore()
    }
  }
}

export function oceanLayer(stage, outline) {
  let canvas, draw, visible = false, disposed = false, frame = 0, last, time = 0, speed = 0
  let view, surface, trains = [], active = false, moving, dirty = true, bedOnly = false
  let field, layer, picked, chart, chartDraw
  function fallback() {
    if (disposed) return
    const next = canvas.cloneNode()
    canvas.replaceWith(next)
    canvas = next
    draw = ocean2D(canvas, outline)
    canvas.dataset.renderer = '2d'
    schedule()
  }
  function create() {
    canvas = document.createElement('canvas')
    canvas.className = 'ocean'
    canvas.setAttribute('aria-hidden', 'true')
    stage.prepend(canvas)
    try { draw = oceanGL(canvas, outline) } catch { /* use the chart below */ }
    if (!draw) return fallback()
    canvas.dataset.renderer = 'webgl'
    canvas.addEventListener('webglcontextlost', fallback, { once: true })
  }
  function paint() {
    const box = view.frame || mapFrame
    const wide = box !== mapFrame
    const w = moving ? (wide ? 900 : 560) :
      Math.min(wide ? 1728 : 1440, Math.round(stage.clientWidth * Math.min(devicePixelRatio, 2)))
    if (!w) return
    if (!draw) create()
    const h = Math.round(w * box.height / box.width)
    if (layer && !chart) {
      chart = document.createElement('canvas')
      chart.className = 'wave-chart'
      chart.setAttribute('aria-hidden', 'true')
      canvas.after(chart)
      chartDraw = waveChart(chart)
    }
    const output = layer ? chart : canvas
    if (output.width !== w || output.height !== h) {
      output.width = w
      output.height = h
    }
    if (layer) chartDraw(view, field, layer, time, picked)
    else draw(view, bedOnly ? [] : trains, time, surface, field)
    dirty = false
  }
  function tick(now) {
    frame = 0
    if (!stage.isConnected || !visible || document.hidden || !active) return
    if (dirty || last === undefined || now - last >= 32) {
      if (last !== undefined) time += Math.min(200, now - last) * speed / 1000
      last = now
      if (!moving || dirty) paint()
    }
    if (speed && (layer ? field.motion : trains.length)) frame = requestAnimationFrame(tick)
  }
  function schedule() {
    dirty = true
    if (disposed || !visible || document.hidden || !active || !view) {
      cancelAnimationFrame(frame)
      frame = 0
      last = undefined
    } else if (!frame) frame = requestAnimationFrame(tick)
  }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule() })
  observer.observe(stage)
  const resize = new ResizeObserver(schedule)
  resize.observe(stage)
  document.addEventListener('visibilitychange', schedule)
  return {
    update(entries, terrain, grid) {
      field = grid
      surface = terrain
      trains = entries.slice(0, 12).map(swellTrain)
      if (!trains.some(t => t.strength)) trains = []
      active = Boolean(trains.length || surface?.seafloor || field)
      if (canvas) canvas.hidden = !active
      stage.classList.toggle('open-water', active && Boolean(surface))
      schedule()
    },
    chart(mode, point) {
      layer = field && mode
      picked = point
      if (chart) chart.hidden = !layer
      if (canvas) canvas.hidden = !active || Boolean(layer)
      schedule()
    },
    show(camera, gesture) {
      view = camera
      moving = gesture
      // Keep the ocean and the land in the same frame during a flight.
      if (visible && !document.hidden && active && !disposed) paint()
      else schedule()
    },
    play(value, only) {
      if (speed === value && only === bedOnly) return
      speed = value
      bedOnly = only
      last = undefined
      schedule()
    },
    destroy() {
      disposed = true
      observer.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', schedule)
      cancelAnimationFrame(frame)
      if (canvas) canvas.width = canvas.height = 0
      if (chart) chart.width = chart.height = 0
    },
  }
}
