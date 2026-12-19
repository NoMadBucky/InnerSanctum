import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Pick = { title: string; poster: string | null; until: number }

// Five rows of three bits per letter. Use chunky lettering on short titles
// and a smaller second size for longer ones. The link always has the full name.
const letters: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553',
  H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '57555',
  O: '25552', P: '65644', Q: '25573', R: '65655', S: '34216', T: '72222', U: '55557',
  V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '71247', 3: '71217', 4: '55711', 5: '74617', 6: '34757',
  7: '71122', 8: '75757', 9: '75711', ' ': '00000', '.': '00002', ',': '00024',
  '!': '22202', '?': '71202', ':': '02020', "'": '22000', '-': '00700', '&': '25253',
}

function wrap(title: string, limit: number) {
  const lines: string[] = []
  while (title.length > limit) {
    const space = title.lastIndexOf(' ', limit)
    const end = space > 0 ? space : limit
    lines.push(title.slice(0, end))
    title = title.slice(end).trimStart()
  }
  return [...lines, title]
}

function paint(canvas: HTMLCanvasElement, title: string, art?: HTMLImageElement) {
  const screen = canvas.getContext('2d')
  if (!screen) return
  // The glass is 31 × 24 native pixels. Keep the poster at that resolution,
  // with a finer grid just for type, reflections and CRT scan lines.
  const tile = document.createElement('canvas')
  tile.width = 31
  tile.height = 24
  const ctx = tile.getContext('2d')!
  if (art) {
    const w = Math.min(art.width, art.height * 31 / 24)
    const h = w * 24 / 31
    ctx.drawImage(art, (art.width - w) / 2, (art.height - h) * .3, w, h, 0, 0, 31, 24)
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, 24)
    sky.addColorStop(0, '#282569')
    sky.addColorStop(.58, '#d86681')
    sky.addColorStop(1, '#281b47')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 31, 24)
    ctx.fillStyle = '#ffda81'
    ctx.beginPath()
    ctx.arc(15.5, 10, 5, 0, 2 * Math.PI)
    ctx.fill()
    ctx.fillStyle = '#fff8de'
    for (const [x, y] of [[6, 5], [24, 9], [20, 3], [4, 10]]) ctx.fillRect(x, y, 1, 1)
  }
  screen.imageSmoothingEnabled = false
  screen.drawImage(tile, 0, 0, 93, 72)
  const shade = screen.createLinearGradient(0, 8, 0, 70)
  shade.addColorStop(0, '#4e297314')
  shade.addColorStop(1, '#110e29f5')
  screen.fillStyle = shade
  screen.fillRect(0, 0, 93, 72)
  screen.fillStyle = '#190d3828'
  for (let y = 2; y < 72; y += 3) screen.fillRect(0, y, 93, 1)
  screen.fillStyle = '#fff7e64d'
  screen.fillRect(9, 9, 12, 3)
  screen.fillRect(6, 12, 3, 6)

  const text = title.toUpperCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  const big = wrap(text, 7)
  const size = big.length <= 2 && !text.split(' ').some(word => word.length > 7) ? 3 : 2
  const lines = size === 3 ? big : wrap(text, 11)
  if (lines.length > 3) lines.splice(2, lines.length - 2, lines[2].slice(0, 8).trimEnd() + '...')
  for (const [i, line] of lines.entries()) {
    const x = Math.round((93 - (line.length * 4 - 1) * size) / 2)
    const y = 63 - ((lines.length - i) * 6 - 1) * size
    for (const shadow of [2, 0]) {
      screen.fillStyle = shadow ? '#150d29' : i === lines.length - 1 ? '#ffe1a0' : '#fff8ed'
      if ([...line].some(ch => !letters[ch])) {
        screen.font = `bold ${size * 6}px sans-serif`
        screen.textAlign = 'center'
        screen.fillText(line, 46, y + 5 * size + shadow, 84)
        continue
      }
      for (let j = 0; j < line.length; j++) {
        const glyph = letters[line[j]]
        for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
          if (Number(glyph[row]) & (4 >> col)) screen.fillRect(x + (j * 4 + col) * size, y + row * size + shadow, size, size)
        }
      }
    }
  }
}

export function Television({ href, movies }: { href: string; movies?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [pick, setPick] = useState<Pick>()
  useEffect(() => {
    if (!movies) return
    const controller = new AbortController()
    let timer: number
    let due = true
    async function refresh() {
      if (!due || document.hidden) return
      due = false
      let next: Pick | undefined
      try {
        const res = await fetch('/api/den/marquee', { signal: controller.signal, cache: 'no-store' })
        if (res.ok) next = await res.json()
      } catch { /* The TV link works independently of its preview. */ }
      if (controller.signal.aborted) return
      setPick(next)
      const delay = next ? next.until - Date.now() + 1000 : 0
      timer = window.setTimeout(() => { due = true; void refresh() }, delay > 0 ? delay : 300_000)
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [movies])
  useLayoutEffect(() => {
    const screen = canvas.current
    if (!screen) return
    paint(screen, pick?.title ?? 'Movies')
    if (!pick?.poster) return
    const poster = new Image()
    poster.onload = () => paint(screen, pick.title, poster)
    poster.src = pick.poster
    return () => { poster.onload = null }
  }, [pick, movies])
  const action = movies ? 'Open Movies in a new tab' + (pick ? ` · Movie of the day: ${pick.title}` : '') :
    'Open Plex in a new tab · Requires Tailscale and Plex access'
  return <a className="television" href={href} target="_blank" rel="noreferrer" title={`${action} ↗`} aria-label={action}>
    <span>
      <img src="/api/den/tv.webp" alt="" />
      {movies && <canvas ref={canvas} width="93" height="72" aria-hidden="true" />}
    </span>
  </a>
}
