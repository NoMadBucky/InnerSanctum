import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Paw positions in the 480 × 288 cabin. The two jumps meet on the armrest.
const hops = [
  [280,154], [284,151], [288,152], [293,156], [298,164], [302,171], [306,182],
  [309,194], [309,194], [309,194], [309,194], [309,194],
  [313,190], [317,187], [322,188], [327,192], [331,200], [336,208], [340,221], [344,234],
]
function paws(step: number) {
  if (step <= 57) return [156 + 3 * Math.max(0, Math.min(40, step - 14)), 158]
  if (step < 78) return hops[step - 58]
  const floor = Math.max(0, Math.min(8, step - 80))
  return [347 + 3 * floor, 249 + Math.round(floor / 4)]
}

export function Flex({ byFire, onMove }: { byFire: boolean; onMove: (byFire: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [sheet, setSheet] = useState<HTMLImageElement>()
  // The visit remembers the destination. On remount, settle there immediately.
  const [step, setStep] = useState(100)
  const walking = step < 100
  const [x, y] = paws(byFire ? step : 100 - step)
  // Frames 0–99 head to the fire; 100–199 face the other way and climb back up.
  const frame = byFire ? step : (100 + step) % 200
  const destination = frame < 100 ? 'the fireplace' : 'the sofa'
  const label = walking ? `Flex is heading to ${destination}` : `Send Flex the fox to ${destination}`

  useEffect(() => {
    if (!walking) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now()
    let id: number
    function advance(now: number) {
      const elapsed = Math.max(0, now - start)
      const next = reduced.matches ? 100 : Math.min(100, 1 + Math.floor(elapsed / 50))
      setStep(next)
      if (next < 100) id = requestAnimationFrame(advance)
    }
    id = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(id)
  }, [walking])

  useLayoutEffect(() => {
    if (!sheet) return
    const ctx = canvas.current!.getContext('2d')!
    ctx.clearRect(0, 0, 96, 72)
    ctx.drawImage(sheet, frame % 10 * 96, Math.floor(frame / 10) * 72, 96, 72, 0, 0, 96, 72)
  }, [sheet, frame])

  return <button className="cabin-fox" hidden={!sheet} aria-disabled={walking} aria-label={label} title={label}
    style={{ left: `${(x - 28) / 480 * 100}%`, top: `${(y - 34) / 288 * 100}%` }}
    onClick={() => {
      if (walking) return
      onMove(!byFire)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setStep(1)
    }}>
    <img hidden src="/api/den/flex.webp" alt="" onLoad={e => setSheet(e.currentTarget)} />
    <canvas ref={canvas} width="96" height="72" aria-hidden="true" />
  </button>
}
