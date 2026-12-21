// Forecast wave height, wave-face observations and the surf bulletin have
// different meanings. Keep their sources separate even when all three exist.
export const zone = 'Pacific/Honolulu'
export const stamp = at => new Date(at).toLocaleString('en-US',
  { month: 'short', day: 'numeric', timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
export const dateAt = at => new Date(at).toLocaleDateString('sv-SE', { timeZone: zone })
export const feet = range => `${range.replace('-', '–')} ft`
export const recent = (reading, now, hours) => reading && now >= Date.parse(reading.at) &&
  now - Date.parse(reading.at) < hours * 3600_000

const bearings = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export function modelWave(model, spot) {
  const cell = model?.cells?.[spot.cell]
  if (!cell) return
  const { fromDegrees, metres, seconds } = cell
  const height = metres / .3048
  // Round to half feet for comparison; don't suggest inch-level accuracy.
  const value = height > 0 && height < .5 ? '<½ ft' : `${Math.round(height * 2) / 2} ft`
  return { value, height, seconds, fromDegrees, direction: bearings[Math.round(fromDegrees / 22.5) % 16] }
}

export function beachWave(report, observer, now) {
  const item = report?.observations?.[observer]
  if (!recent(item, now, 24)) return
  const { at, direction, seconds } = item
  const fromDegrees = bearings.indexOf(direction) * 22.5
  if (fromDegrees < 0) return
  const height = Number(item.feet.replace('+', '').split('-').at(-1))
  const when = (dateAt(now) !== dateAt(at) ? 'Yesterday · ' : '') + stamp(at)
  return { at, direction, seconds, fromDegrees, height, value: feet(item.feet), when }
}

// A north-up, orthographic illustration of one representative wave train.
// The phase advances one cycle per model peak period, in the direction of
// travel. The horizontal spacing is deliberately schematic: SWAN's grid
// does not supply the reef depth or individual crest positions here.
export function waveMotion(wave, el) {
  const canvas = el('canvas', 'wave-motion')
  canvas.width = 960
  canvas.height = 310
  const context = canvas.getContext('2d')
  const toggle = el('button', 'motion-toggle', 'Play at 1×')
  const details = el('details', 'motion',
    el('summary', '', 'Illustrate the modeled swell'), canvas, toggle,
    el('p', '', `Looking north · From ${wave.direction} (${Math.round(wave.fromDegrees)}°). ` +
      `One cycle takes ${wave.seconds.toFixed(1)} s at the modeled peak period. ` +
      'Height is exaggerated and spacing is schematic. Actual waves vary; this does not predict sets, breaking points or currents.'))
  const angle = wave.fromDegrees * Math.PI / 180
  const dx = -Math.sin(angle), dy = Math.cos(angle)
  const rise = Math.min(wave.height, 24) * 3.3
  let phase = 0, last = 0, frame = 0
  function draw() {
    context.fillStyle = '#0f5670'
    context.fillRect(0, 0, 960, 310)
    for (let y = -90; y <= 400; y += 3) {
      context.beginPath()
      for (let x = 0; x <= 964; x += 4) {
        const p = ((x * dx + y * 2 * dy) / 265 - phase) * Math.PI * 2
        const surface = y - rise * (Math.cos(p) + .17 * Math.cos(2 * p))
        context.lineTo(x, surface)
      }
      context.lineTo(964, 500)
      context.lineTo(0, 500)
      context.fillStyle = `hsl(187 65% ${24 + (y + 90) * .036}%)`
      context.fill()
      context.strokeStyle = y % 24 === 0 ? '#b3f4ed' : '#a7f1e452'
      context.lineWidth = y % 24 === 0 ? 2 : 1
      context.stroke()
    }
    context.save()
    context.translate(82, 81)
    context.fillStyle = '#103540eb'
    context.beginPath()
    context.arc(0, 0, 62, 0, 2 * Math.PI)
    context.fill()
    context.textAlign = 'center'
    context.font = 'bold 25px sans-serif'
    context.fillStyle = '#fff'
    context.fillText('N', 0, -31)
    context.translate(0, 10)
    context.rotate(angle)
    context.fillStyle = '#ffd885'
    context.fill(new Path2D('M-5 -30H5V5H19L0 34L-19 5H-5Z'))
    context.restore()
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = last = 0
    toggle.textContent = 'Play at 1×'
  }
  function run(now) {
    if (!details.isConnected || !details.open || document.hidden) return stop()
    if (!last || now - last >= 40) {
      if (last) phase = (phase + (now - last) / (wave.seconds * 1000)) % 1
      last = now
      draw()
    }
    frame = requestAnimationFrame(run)
  }
  toggle.onclick = () => {
    if (frame) return stop()
    toggle.textContent = 'Pause'
    frame = requestAnimationFrame(run)
  }
  details.ontoggle = () => details.open ? draw() : stop()
  return details
}
