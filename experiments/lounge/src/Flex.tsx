import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// The first hop drops onto the armrest. After a crouch, spring up to
// the blanket and take three short strides along the mantel.
const drop = [
  [280,154], [284,151], [288,152], [293,156], [298,164], [302,171], [306,182],
]
function paws(step: number) {
  if (step <= 57) return [156 + 3 * Math.max(0, Math.min(40, step - 14)), 158]
  if (step < 65) return drop[step - 58]
  if (step <= 83) {
    const t = Math.max(0, step - 69) / 14
    return [Math.round(309 + 51 * t), Math.round(194 - 73 * t - 162 * t * (1 - t))]
  }
  return [360 + 3 * Math.max(0, Math.min(3, step - 85)), 121]
}

export function Flex({ onMantel, onMove }: { onMantel: boolean; onMove: (onMantel: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [sheet, setSheet] = useState<HTMLImageElement>()
  // The visit remembers the destination. On remount, settle there immediately.
  const [step, setStep] = useState(100)
  const walking = step < 100
  const [x, y] = paws(onMantel ? step : 100 - step)
  // The second hundred frames face the other way and leap back down.
  const frame = onMantel ? step : (100 + step) % 200
  const destination = frame < 100 ? 'the mantel' : 'the sofa'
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
      onMove(!onMantel)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setStep(1)
    }}>
    <img hidden src="/api/den/flex.webp" alt="" onLoad={e => setSheet(e.currentTarget)} />
    <canvas ref={canvas} width="96" height="72" aria-hidden="true" />
  </button>
}
