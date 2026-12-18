// The pen paths for these lines, in writing order. Each M lifts the pen,
// so a crossbar, a dot or a loop can come after the main downstroke.
// The first number advances the pen along the baseline.
const hand = {
  ' ': [13, ''],
  ',': [10, 'M4 -2 Q6 1 2 6'],
  '.': [10, 'M4 -1 L4 -2'],
  ';': [10, 'M4 -15 L4 -14 M4 -2 Q6 1 2 6'],
  '’': [9, 'M4 -32 Q5 -29 2 -25'],
  A: [30, 'M-1 1 C6 -6 13 -26 18 -34 Q20 -36 20 -31 C20 -20 20 -3 26 0 M3 -11 Q12 -13 24 -13'],
  F: [25, 'M2 -27 Q1 -34 10 -33 T27 -34 M10 -32 C8 -26 11 -4 6 1 M3 -16 Q9 -18 20 -18'],
  I: [15, 'M0 -31 Q5 -33 15 -33 M9 -32 Q6 -20 6 -1 M-1 0 Q6 -2 13 -1'],
  L: [26, 'M9 -25 C15 -36 2 -39 5 -24 C7 -12 8 -5 2 0 C7 -4 18 5 25 -2'],
  M: [38, 'M-1 0 C4 -8 4 -29 7 -34 C9 -32 13 -6 16 -3 C20 -11 26 -27 30 -34 C29 -22 29 -1 35 0'],
  Q: [33, 'M16 -32 C5 -35 -2 -10 6 -3 C15 6 28 -4 27 -20 C26 -32 19 -37 11 -31 M13 -7 Q25 7 34 5'],
  T: [26, 'M-2 -30 C3 -36 18 -31 27 -34 M13 -32 C11 -22 10 -6 12 0'],
  W: [40, 'M0 -32 Q3 -38 4 -28 C5 -16 7 -4 10 0 Q16 -11 20 -26 Q22 -5 26 0 C31 -8 40 -30 35 -34'],
  a: [22, 'M16 -16 C15 -25 2 -20 2 -7 C2 5 13 0 16 -17 M16 -20 Q14 6 21 -2'],
  b: [21, 'M3 -12 C18 -43 2 -40 3 -21 L3 0 C3 -15 16 -29 17 -14 C18 -6 11 2 6 -1'],
  c: [18, 'M14 -15 C17 -23 5 -23 2 -10 C0 3 11 2 17 -5'],
  d: [23, 'M16 -15 C13 -25 1 -18 2 -7 C3 5 13 1 16 -16 L18 -35 C16 -24 13 7 22 -3'],
  e: [18, 'M2 -9 C11 -9 18 -17 12 -20 C5 -23 0 -9 3 -3 Q7 5 18 -5'],
  f: [15, 'M-2 8 Q3 17 5 3 C6 -13 3 -34 12 -35 Q16 -35 15 -30 M0 -19 L14 -20'],
  g: [22, 'M16 -16 C14 -25 1 -20 2 -7 C3 4 13 1 16 -16 M16 -20 C15 -8 20 14 8 14 C0 14 4 7 20 -1'],
  h: [22, 'M3 -34 Q2 -16 3 0 C4 -12 13 -25 16 -18 C18 -14 12 6 22 -3'],
  i: [10, 'M4 -19 C4 -14 1 6 10 -2 M5 -29 L5 -28'],
  k: [21, 'M5 -34 Q3 -20 4 0 M17 -20 Q12 -14 4 -9 M10 -13 Q16 4 21 -1'],
  l: [11, 'M3 -13 C15 -37 2 -43 3 -20 Q2 7 11 -3'],
  m: [32, 'M2 -19 L3 0 C5 -17 14 -29 14 -13 L14 0 C16 -13 24 -28 26 -16 C27 -12 23 6 32 -3'],
  n: [22, 'M2 -19 L3 0 C5 -15 14 -27 16 -17 C17 -12 12 6 22 -3'],
  o: [21, 'M12 -20 C4 -22 -2 -5 5 -1 C15 4 21 -16 13 -20 Q8 -17 18 -13'],
  p: [22, 'M3 -20 Q3 -3 4 13 M4 -9 C10 -25 19 -22 18 -13 Q17 -1 7 0'],
  r: [16, 'M3 -19 L3 0 Q4 -20 14 -20'],
  s: [17, 'M13 -17 C13 -24 0 -19 5 -13 C7 -10 16 -8 13 -3 Q8 3 1 -2'],
  t: [15, 'M6 -30 C5 -18 1 8 14 -3 M0 -19 Q5 -20 14 -20'],
  u: [23, 'M3 -19 C0 7 11 6 16 -16 M17 -20 Q14 7 22 -2'],
  v: [20, 'M2 -19 Q5 1 8 0 C13 -5 19 -17 16 -20'],
  w: [29, 'M2 -19 C2 5 9 5 14 -16 C13 8 25 1 25 -19'],
  y: [22, 'M2 -19 C1 3 11 6 16 -16 M17 -20 C16 -8 20 14 8 14 C-1 14 5 6 20 -1']
}

const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name)
const lengths = new Map()

export function letter(text) {
  const lines = [...text.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
    .map(node => [...node.textContent])
  // Keep the typeset text if the poem changes to use another character.
  if (!lines.length || lines.some(line => line.some(c => !hand[c]))) return
  const widths = lines.map(line => line.reduce((x,c) => x+hand[c][0], 0))
  const width = Math.max(...widths)+19
  const paper = svg('svg')
  paper.setAttribute('viewBox', `0 0 ${width} ${lines.length*56}`)
  paper.setAttribute('width', `${width/44}em`)
  paper.setAttribute('aria-hidden', 'true')
  paper.classList.add('ink')
  const strokes = []
  let distance = 0
  lines.forEach((line, row) => {
    let x = (width-widths[row])/2
    for (const [index,c] of line.entries()) {
      const [advance, path] = hand[c]
      const y = row*56 + 39 + .69*Math.sin(x*.042)
      const slant = -11 + 1.5*Math.sin(index*2.37)
      for (const d of path.match(/M[^M]+/g) || []) {
        const pen = svg('path')
        pen.setAttribute('d', d)
        pen.setAttribute('transform', `translate(${x} ${y}) skewX(${slant})`)
        if (!lengths.has(d)) lengths.set(d, pen.getTotalLength())
        const length = lengths.get(d)
        const time = Math.max(length, 17)
        pen.setAttribute('stroke-width', length < 24 ? 2.5 : 3.1)
        pen.setAttribute('stroke-dasharray', `${length+1} ${length+10}`)
        pen.style.setProperty('--lift', length+6)
        strokes.push({pen, at:distance, time})
        distance += time + 5
        paper.append(pen)
      }
      x += advance
      if (c === ' ') distance += 33
    }
    distance += 185
  })
  // A quicker opening leaves reading time even on immediate autoplay.
  const seconds = text.closest('#beginning') ? 2.44 : lines.length*1.75
  for (const {pen,at,time} of strokes) {
    pen.style.setProperty('--start', `${.16+seconds*at/distance}s`)
    pen.style.setProperty('--time', `${seconds*time/distance}s`)
  }
  text.classList.add('description')
  text.after(paper)
}
