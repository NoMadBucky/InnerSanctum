// Polo repeats a six-note reply on a fixed beat. Marco only needs the
// relative timing: neither the wall clock nor network latency enters the lock.
export type Tune = { notes: number[]; mask: number[] }
export type Reading = { db: number; trend: string; reply?: number }
export const interval = 3.2
export const repeats = 40
export const songSeconds = interval * repeats
const step = .18
const high = [18500, 18875, 19250, 19625]

// Six bits of bar number in three 4-FSK symbols, plus three pairwise
// parity symbols. A tag is a diagnostic, never authentication.
function symbol(id: number, note: number, mask: number[]) {
  const a = id & 3, b = (id >> 2) & 3, c = (id >> 4) & 3
  return [a, b, c, a ^ b, b ^ c, c ^ a][note] ^ mask[note]
}

export function replyWave({ notes, mask }: Tune, id: number, rate: number, dual: boolean) {
  const length = Math.round(rate * step)
  const pcm = new Float32Array(notes.length * length)
  notes.forEach((hz, i) => {
    const tag = high[symbol(id, i, mask)]
    for (let j = 0; j < length; j++) {
      const t = j / rate
      const phase = 2 * Math.PI * t
      const envelope = Math.min(1, t / .012, (step - t) / .025)
      const bell = (.16 * Math.sin(hz * phase) + .04 * Math.sin(.5 * hz * phase)) * Math.exp(-6 * t)
      const data = dual && rate >= 44100 ? .016 * Math.sin(tag * phase) : 0
      pcm[i * length + j] = envelope * (bell + data)
    }
  })
  return pcm
}

// Goertzel power at one frequency, normalized to mean square of a sine.
function power(frame: Float32Array, coefficient: number) {
  let a = 0, b = 0
  for (const value of frame) {
    const next = value + coefficient * a - b
    b = a
    a = next
  }
  return 2 * (a * a + b * b - coefficient * a * b) / frame.length ** 2
}

function decodeTag(symbols: number[], mask: number[]) {
  for (let id = 1; id <= repeats; id++) {
    const hits = symbols.filter((value, i) => value === symbol(id, i, mask))
    if (hits.length >= 5) return id
  }
}

type Frame = { bands: number[]; tags: number[]; total: number }

export function finder({ notes, mask }: Tune, rate: number, report: (reading?: Reading) => void) {
  const coefficient = (hz: number) => 2 * Math.cos(2 * Math.PI * hz / rate)
  const audible = notes.map(coefficient)
  // Walking produces a much larger Doppler shift at 19 kHz than at 1 kHz.
  const carriers = rate < 44100 ? [] : high.map(hz => [hz - 60, hz, hz + 60].map(coefficient))
  const history: Frame[] = []
  const fps = rate / 1024
  const duration = Math.round(notes.length * step * fps)
  let index = 0
  let next: number | undefined
  let reference: number | undefined
  let best: { at: number; score: number; db: number; reply?: number } | undefined

  function match() {
    const levels: number[] = []
    const symbols: number[] = []
    for (let i = 0; i < notes.length; i++) {
      const start = Math.round((i * step + .025) * fps)
      const end = Math.round((i * step + .145) * fps)
      const bands = audible.map(() => 0)
      const tags = carriers.map(() => 0)
      let total = 0
      for (let j = start; j < end; j++) {
        const frame = history[j]
        total += frame.total
        for (let k = 0; k < bands.length; k++) bands[k] += frame.bands[k]
        for (let k = 0; k < tags.length; k++) tags[k] += frame.tags[k]
      }
      const wanted = bands[i]
      const other = bands.reduce((a, b) => a + b) - wanted
      if (wanted > 1e-9 && wanted > total * .012 && wanted > other * .65) {
        levels.push(wanted / (end - start))
      } else if (i - levels.length >= 1) return // Allow one deep fade.
      const peak = Math.max(...tags)
      symbols.push(peak > 1e-10 && peak > .7 * tags.reduce((a, b) => a + b, 0) ? tags.indexOf(peak) : -1)
    }
    // Use the middle notes by strength so one reflection can't dominate.
    levels.sort((a, b) => a - b)
    const db = 10 * Math.log10((levels[2] + levels[levels.length - 3]) / 2)
    const score = db + levels.length * 3
    if (!best || best.score < score) best = { at: index, score, db, reply: decodeTag(symbols, mask) }
  }

  return (frame: Float32Array) => {
    index++
    if (next !== undefined && index > next + fps * .25) {
      next = reference = undefined
      report() // Loss of lock is not evidence of getting colder.
    }
    if (next !== undefined && index < next - duration - fps * .16) return
    let total = 0
    for (const x of frame) total += x * x
    history.push({
      total: total / frame.length,
      bands: audible.map(c => power(frame, c)),
      tags: carriers.map(group => Math.max(...group.map(c => power(frame, c)))),
    })
    if (history.length > duration) history.shift()
    if (history.length < duration) return
    if (next === undefined || Math.abs(index - next) <= fps * .16) match()
    if (!best || index - best.at < .1 * fps) return
    const { db, reply, at } = best
    const trend = reference === undefined ? 'Locked on' : Math.abs(db - reference) < 2.5 ? 'Steady' :
      db > reference ? 'Warmer' : 'Colder'
    if (trend !== 'Steady') reference = db
    next = at + fps * interval
    best = undefined
    history.length = 0
    report({ db, reply, trend })
  }
}
