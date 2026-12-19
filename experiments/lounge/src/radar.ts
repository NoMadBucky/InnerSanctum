export const palette = ['#ff88bd', '#ffc871', '#86f4da', '#9bbcfe', '#d69aff']

// Public radar uses the daily histogram. Audience previews use illustrative
// blips and a different center (the viewer), never the invitation ledger.
export function drawRadar(pen: CanvasRenderingContext2D, rings: number[], first: number,
  highlight?: (depth: number) => boolean, earshots?: boolean) {
  function circle(x: number, y: number, radius: number, ink: string, fill = false) {
    pen.beginPath()
    pen.arc(x, y, radius, 0, Math.PI * 2)
    if (fill) {
      pen.fillStyle = ink
      pen.fill()
    } else {
      pen.strokeStyle = ink
      pen.stroke()
    }
  }

  pen.setTransform(2, 0, 0, 2, 400, 400)
  pen.clearRect(-200, -200, 400, 400)
  const visible = rings.slice(first, first + palette.length)
  const step = 170 / Math.max(3, visible.length)
  for (let i = 0; i < 60; i++) {
    pen.rotate(Math.PI / 30)
    pen.fillStyle = i % 5 ? '#ffffff45' : '#ffffff96'
    pen.fillRect(-.6, -195, 1.2, i % 5 ? 4 : 9)
  }
  for (let i = 0; i < Math.max(3, visible.length); i++) {
    const color = palette[i]
    const radius = (i + 1) * step
    const active = highlight?.(first + i)
    const count = visible[i] ?? 0
    pen.globalAlpha = active === false ? .2 : 1
    pen.lineWidth = active ? 2 : 1
    circle(0, 0, radius, active ? color : count ? color + '7d' : '#ffffff2b')
    // Positions depend only on the bucket size. The public legend always
    // has exact counts, even when the number of dots is capped.
    const dots = Math.min(count, 100)
    for (let j = 0; j < dots; j++) {
      const theta = 2 * Math.PI * (j / dots + (first + i) * .382)
      const distance = radius - step * (.18 + .48 * ((j * .618 + i * .37) % 1))
      const x = distance * Math.cos(theta)
      const y = distance * Math.sin(theta)
      const size = dots > 36 ? 2.3 : 4
      circle(x, y, size * 2.6, color + '25', true)
      circle(x, y, size, color, true)
      circle(x, y, size * .5, '#fff', true)
    }
  }
  // A confirmed encounter can overlap any degree, or none. Mark it with
  // a diamond instead of treating it as another ring.
  if (earshots !== undefined) {
    pen.globalAlpha = earshots ? 1 : .2
    pen.fillStyle = palette[4]
    for (const [x, y] of [[-45, -64], [109, 24], [-106, 111]]) {
      pen.save()
      pen.translate(x, y)
      pen.rotate(Math.PI / 4)
      pen.fillRect(-8, -8, 16, 16)
      pen.restore()
    }
  }
  pen.globalAlpha = 1
  if (rings.length) {
    circle(0, 0, 13, '#ffffff29', true)
    circle(0, 0, 5, '#fff', true)
  }
}
