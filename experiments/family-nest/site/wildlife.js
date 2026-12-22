// Winter field notes for Kauaʻi. These are illustration anchors in the
// atlas projection, deliberately unrelated to any reported animal locations.
const wildlife = [
  {
    id: 'kohola', name: 'Koholā', species: 'Humpback whale', habitat: 'sea',
    sites: [[221, 96], [269, 104], [167, 123], [118, 158]],
    coast: 'Hāʻena', clue: 'Beyond the breakers, a brief puff of mist gives away a winter visitor.',
    story: 'Watch for a breath, then a tail. Humpbacks winter off Kauaʻi’s north shore. The markings under each tail are unique enough to recognize the same whale next winter.',
    care: 'Watch from shore. Keep at least 100 yards away on the water.',
  },
  {
    id: 'honu', name: 'Honu', species: 'Green sea turtle', habitat: 'sea',
    sites: [[310, 101], [298, 99], [286, 100]],
    coast: 'ʻAnini', clue: 'A patterned shell glides through the shallows east of Princeville.',
    story: 'Honu graze on limu, the algae growing on reefs. In Hawaiʻi they sometimes haul out to bask. A very still turtle on the sand may simply be having a nap.',
    care: 'Give turtles at least 10 feet of space on land and in the water.',
  },
  {
    id: 'moli', name: 'Mōlī', species: 'Laysan albatross', habitat: 'sky',
    sites: [[343, 98], [351, 100], [336, 102], [356, 104]],
    coast: 'Kīlauea', clue: 'Scan the air near the lighthouse for a pair of long dark wings.',
    story: 'Mōlī return to Kīlauea Point around November. A pair raises just one egg at a time, taking turns on the nest while the other parent searches far out at sea.',
    care: 'Use binoculars and stay on marked paths around nesting seabirds.',
  },
  {
    id: 'moa', name: 'Moa', species: 'Kauaʻi rooster', habitat: 'land',
    sites: [[411, 205], [401, 222], [379, 310], [393, 239]],
    coast: 'Keālia', clue: 'Follow the coastal path inland with your eyes. Look for a red comb and a sweeping green tail.',
    story: 'Kauaʻi’s unofficial alarm clock has a complicated family tree. Researchers traced the island’s free-roaming chickens to both red junglefowl and domestic chickens.',
    care: 'Enjoy the wake-up call. Keep picnic scraps packed away.',
  },
  {
    id: 'naupaka', name: 'Naupaka kahakai', species: 'Beach naupaka', habitat: 'land',
    sites: [[410, 164], [415, 161], [415, 173], [415, 214]],
    coast: 'Anahola', clue: 'Near a curve in the eastern shore, look for a white flower that seems to be missing half its petals.',
    story: 'The flower is complete. Its petals grow together in a little fan. There are mountain naupaka too, and stories link the two flowers to lovers separated between mountain and sea.',
    care: 'Leave the blossoms for the next walker.',
  },
  {
    id: 'humu', name: 'Humuhumunukunukuāpuaʻa', species: 'Reef triggerfish', habitat: 'sea',
    sites: [[394, 325], [390, 321], [405, 249], [427, 206]],
    coast: 'Kalapakī', clue: 'Outside the harbor, a yellow wedge and a streak of blue slip through the reef.',
    story: 'Hawaiʻi’s state fish can lock its first dorsal spine upright with a second, smaller spine. Wedged inside a reef crevice, it becomes very hard to pull out.',
    care: 'Look from a distance. Leave reef fish and coral undisturbed.',
  },
  {
    id: 'aeo', name: 'Aeʻo', species: 'Hawaiian stilt', habitat: 'land',
    sites: [[206, 358], [196, 355]],
    coast: 'Salt Pond', clue: 'Where shallow water meets the land, look for impossibly long pink legs.',
    story: 'Those long legs let an aeʻo wade after tiny crabs and insects. Some stilts fly between Kauaʻi and Niʻihau as the water level in seasonal lakes changes.',
    care: 'Watch quietly from public paths. Give wetland birds room to feed.',
  },
  {
    id: 'coffee', name: 'Coffee cherries', species: 'Kalāheo foothills', habitat: 'land',
    sites: [[249, 359], [242, 365], [230, 360]],
    coast: 'Salt Pond', clue: 'Follow the coast east toward Kalāheo. Red fruit hides the seeds of a morning ritual.',
    story: 'Coffee starts as fruit. The “beans” are seeds inside the cherry. On the south side, rows of coffee trees run down the slope toward the sea.',
    care: 'The estate has a self-guided walk. Check holiday hours first.',
  },
  {
    id: 'horn', name: 'Spouting Horn', species: 'Coastal blowhole', habitat: 'land',
    sites: [[282, 373], [290, 375]],
    coast: 'Poʻipū', clue: 'Just west of the southern surf breaks, the rock itself seems to breathe.',
    story: 'Surf pushes water into a natural lava tube. The water shoots up through an opening in the rock. Listen for a hiss and a deep roar between surges.',
    care: 'Watch from the designated lookout. Stay off the lava shelf.',
  },
  {
    id: 'naia', name: 'Naiʻa', species: 'Hawaiian spinner dolphin', habitat: 'sea',
    sites: [[109, 320], [155, 341], [87, 202], [60, 275]],
    coast: 'Kekaha', clue: 'Off the sunny southwest coast, two curved backs rise in turn.',
    story: 'Spinner dolphins hunt fish and squid at night. By day, groups rest together in coastal waters, including along Kauaʻi’s west side. They can keep swimming as they rest.',
    care: 'Stay at least 50 yards away. Never swim with or follow spinner dolphins.',
  },
  {
    id: 'canyon', name: 'Waimea Canyon', species: 'The red gorge', habitat: 'land',
    sites: [[153, 224], [166, 226], [146, 240]],
    coast: 'Pākalā', clue: 'Trace the river inland above Waimea. The green ridges turn to layered red walls.',
    story: 'Water carved a canyon more than 3,000 feet deep. Light slipping through the clouds picks out one layer after another on the far wall.',
    care: 'Use established overlooks. Allow time for a separate uphill drive.',
  },
  {
    id: 'pali', name: 'Nā Pali', species: 'Sea cliffs', habitat: 'land',
    sites: [[135, 175], [110, 200], [165, 150]],
    coast: 'Polihale', clue: 'Along the roadless northwest coast, sharp green folds plunge into blue water.',
    story: 'Pali means cliff. Between the knife-edged ridges are deep valleys cut by streams. Look for the way each valley opens out toward the ocean.',
    care: 'Explore here on the map. There’s no through road, and the rental cannot enter Polihale.',
  },
]

// Use the same drawing on the coast and in the field book. The moving
// parts stay inside a stationary touch target, even during a dive.
function sketch(svg, id) {
  const ink = '#102f40', cream = '#fff9df', foam = '#d8fffa'
  const path = (fill, d, stroke = 'none', width = 1.5) => svg('path', { fill, d, stroke, 'stroke-width': width })
  const line = (color, d, width) => path('none', d, color, width)
  const group = (cls, ...parts) => svg('g', { class: cls }, ...parts)
  const wake = () => group('wake', line(foam, 'M-31 15Q-10 21 18 18M-15 22Q8 25 30 18M-27 11L-19 10M25 12L33 13', 2))
  const art = svg('svg', { viewBox: '-40 -40 80 80', 'aria-hidden': true, class: 'sketch',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  if (id === 'kohola') {
    art.append(path('#073d5380', 'M-32 13Q-7 3 32 12Q18 24-32 13'),
      group('whale-back', path(ink, 'M-30 13Q-23 3-5 4L1-1 4 4Q25 4 31 13Q0 18-30 13', foam)),
      group('blow', path(foam, 'M13 5Q13-9 3-18Q11-16 14-9Q14-18 23-25Q17-15 18-10Q24-17 30-15Q18-9 13 5'),
        line(foam, 'M5-24l-2-3M13-22l-1-2M27-20l3-2M20-29l1-2', 2)),
      group('flukes', path(ink, 'M-5 15Q-5 1-20-2Q-32-6-34-21Q-15-21-3-13L0-8 3-13Q15-21 34-21Q32-6 21-3Q7 1 6 15Z', foam, 2),
        path('#81b4c2', 'M-30-18Q-15-15-5-8L-13-9-10-5Q-28-9-30-18M30-18Q26-9 15-7L18-11 7-8Q16-16 30-18'),
        line(cream, 'M-26-13l5 3M23-13l2-2M10-7l3-2M2 8Q2 1 9-3', 2)),
      wake())
  } else if (id === 'honu') {
    const fin = () => group('fin', path('#306453', 'M8-10Q20-22 13-32Q8-38 4-27L-10-15Z', '#ffe6a0', 2),
      line('#b7c377', 'M7-17l4-6M2-20l4-5'))
    art.append(group('bubbles', line(foam, 'M-28 4a3 3 0 1 0 .1 0M-33-6h.1M-25-12h.1', 2.5)),
      group('swim', svg('g', { transform: 'rotate(-32)' },
        fin(), svg('g', { transform: 'scale(1 -1)' }, fin()),
        path('#356b5c', 'M-13-5Q-33-17-20-2L-16 0Q-31 13-20 10L-10 5M10-4Q29-12 30 0Q29 12 10 4', '#ffedb7', 2),
        line(ink, 'M25-3h.1M25 3h.1', 3),
        path('#547345', 'M-21 0C-17-17 12-20 15-5Q17 0 15 5C12 20-17 17-21 0Z', '#ffe69d', 2.5),
        path('#b99443', 'M-15 0L-8-6 4-7 10 0 4 7-8 6Z', '#f3d579'),
        line('#ffe69d', 'M-8-6l-3-5M-8 6l-3 5M4-7l3-6M4 7l3 6M-5-6l3 6-3 6M10 0h5'))))
  } else if (id === 'moli') {
    art.append(group('soar', path(ink, 'M-4 0Q-13-10-23-7L-37-2-19-3-5 7 0 4 6 8 23 0 37 3Q27-8 16-6L2 0Z', cream, 2),
      path(cream, 'M-6 2L-8-13-4-10 1-14 2-2Q8 4 5 9Q1 14-2 8Z'),
      line('#ffa07b', 'M3 9l1 6 2-1', 3), line(ink, 'M4 6h.1', 2.5)))
  } else if (id === 'moa') {
    art.append(line('#ffc75e', 'M-6 8l-1 15-4 3 12-1M6 10l4 13-3 3 10-2', 3),
      group('plumes', path('#064250', 'M-10 4Q-25-27-34-6Q-31-31-16-19Q-26-31-32-20Q-24-42-7-18L0-5Z', cream),
        line('#44bb9c', 'M-8-3Q-16-22-29-14M-7-9Q-13-21-20-24', 2)),
      path('#a2441f', 'M-20-10Q-11-2-4-6L14-12Q25 11 4 16Q-14 14-20-10Z', cream, 2),
      path('#0c4749', 'M-17-7Q-3-11 5 1Q1 11-5 6Z'), line('#e99d37', 'M-10-4L-1 2M-10 0l5 4', 2),
      group('peck', path('#ea4827', 'M8-18Q0-27 9-28Q11-38 16-28Q24-34 22-22L19-13Q25-2 15-7Z', cream),
        path('#ffb437', 'M-6-6Q4-10 6-20Q18-28 21-16L30-12 20-10 15 1 9-4 9 3 2-6Z', cream),
        line(ink, 'M16-17h.1', 4)))
  } else if (id === 'aeo') {
    art.append(line('#f74d6a', 'M-6 0l-3 11 1 16M1 1l5 10-2 15', 3),
      line(foam, 'M-24 26q4 3 20 3M-3 32q19 0 23-5M11 24h6', 2),
      group('wade', path(cream, 'M-29-12Q-21-6-10-10Q7-5 8-18Q9-33 21-23L18-16Q12-16 10-3Q1 16-29-12Z', ink),
        path(ink, 'M-29-12Q-7-19 2-4Q-6 3-29-12M8-20Q12-32 21-23L19-19 14-22Z'),
        line(ink, 'M20-20l15 2', 2.5), line('#ed6551', 'M16-23h.1', 2.5)))
  } else if (id === 'coffee' || id === 'naupaka') {
    const leaf = path('#176343', 'M0 6Q-32 6-32-24Q-6-22 0 6Q10-28 32-22Q27 5 0 6Z', cream, 2)
    const veins = line('#96d183', 'M-24-17L0 6 24-16M-13-7l-6-1M12-4l3-8', 2)
    const cluster = group('sprig', leaf, veins)
    if (id === 'coffee') {
      for (const [cx, cy] of [[-11, 9], [5, 6], [17, 13], [-3, 22]]) {
        cluster.append(svg('circle', { cx, cy, r: 9, fill: '#cc3128', stroke: cream, 'stroke-width': 2 }),
          line('#ffb379', `M${cx - 4} ${cy - 1}l2-3`, 3))
      }
    } else {
      for (const a of [-74, -37, 0, 37, 74]) {
        cluster.append(svg('g', { transform: `rotate(${a} 0 3)` },
          path(cream, 'M0 3C16 35-15 35 0 3Z', '#ffe8ba'), line('#df9553', 'M0 5v11')))
      }
      cluster.append(svg('circle', { cx: 0, cy: 3, r: 5, fill: '#ffc458' }))
    }
    art.append(cluster)
  } else if (id === 'humu') {
    art.append(group('swim', path('#ecb43f', 'M-21 0L-34-12V12L-21 6Q5 32 33 0Q4-32-21 0Z', cream, 2),
      path(ink, 'M-24 3L-5-12 13-14 3 1 19 9 4 16-5 11-15 1Z'),
      path(cream, 'M-4 12L4 1 19 8 29 2Q17 20-4 12'), line('#42c0ff', 'M-12-8L10-10 26 0', 4),
      line(ink, 'M14-6h.1', 5), group('fin', path('#f6bd21', 'M3 1L-10-7-6 5Z', cream))))
  } else if (id === 'horn') {
    art.append(path(ink, 'M-33 20L-20 3 0 10 13 1 35 20Z', cream, 2),
      group('spout', path(foam, 'M-2 13Q-4-17-21-25Q-7-24 1-11Q5-26 19-30Q5-10 4 13Z', '#168ea2', 2),
        line(foam, 'M-24-17l-3-2M16-10l6-5M-2-25v-4M26-24l1-3', 4)), wake())
  } else if (id === 'pali' || id === 'canyon') {
    const cliffs = id === 'pali'
    art.append(path(cliffs ? '#29725a' : '#b45131', 'M-35 18L-19-23-9-12 0-30 20 0 25-14 36 19Z', cream, 2),
      path(cliffs ? '#92bd5a' : '#f2ad5c', 'M-30 15L-19-19-14 12-21 2ZM-9 12L0-26 12 6 4 0ZM21 11L25-10 31 12Z'),
      group('cloud', path(cream, 'M-33-8Q-32-16-25-15Q-18-29-11-15Q-2-16 0-8Z')),
      cliffs ? wake() : line(foam, 'M-10 18Q25 15 7 21T16 28', 3))
  } else if (id === 'naia') {
    const dolphin = () => group('leap',
      path('#467994', 'M-27 7Q-20-8-9-10L-12-18Q-5-18 0-12Q15-14 21-4L30 0Q29 3 18 1L6-1 10 6Q2 4-2 0Q-19 0-24 9L-17 13Q-25 15-28 11L-35 15Q-34 7-27 7Z', foam, 2),
      path(cream, 'M-19 0Q-4-10 18-2L24 0 4-1-4-2Z'), line(ink, 'M16-5h.1', 3))
    art.append(svg('g', { transform: 'translate(6 -9) scale(.82)' }, dolphin()),
      svg('g', { transform: 'translate(-6 6) scale(.72)' }, dolphin()), wake())
  }
  return art
}

// Place just one find, once the camera settles. A drawing must have space
// for the entire touch target, including on narrow screens and at high tilt.
export function wildlifePlacement(view, surface, width, height, blocked, wide) {
  if (!surface || !width || !height || view.zoom < 3) return
  const { frame } = view
  const size = Math.max(44, Math.min(78, width * .1, 40 + view.zoom * 2))
  const r = size / 2 + 4
  let best, distance = Infinity
  for (const animal of wildlife) {
    for (const site of animal.sites) {
      const z = surface.elevation(...site)
      if (animal.habitat === 'land' ? !z : z) continue
      const [u, v] = view.project(site, z)
      const x = (u - frame.x) * width / frame.width, y = (v - frame.y) * height / frame.height
      const d = Math.hypot(x - width / 2, y - height / 2)
      if (d >= distance || x < r || x > width - r ||
          y < r + (wide ? 88 : 0) || y > height - r - (wide ? 125 : 0)) continue
      if (blocked.some(b => x + r > b.left && x - r < b.right && y + r > b.top && y - r < b.bottom)) continue
      // A far shore can be behind the relief, even when its pin projects
      // inside the viewport. Never put a swimmer on a foreground mountain.
      if (animal.habitat === 'sea') {
        const pad = size * .32 * frame.width / width
        if ([[0, 0], [-pad, 0], [pad, 0], [0, -pad], [0, pad]].some(([dx, dy]) =>
          surface.elevation(...view.ground(u + dx, v + dy, surface)))) continue
      }
      best = { animal, x, y, size }
      distance = d
    }
  }
  return best
}

export function fieldNotes(stage, stopTour, scout, outline, el, svg) {
  const found = new Set()
  const shores = ['North', 'East', 'South', 'West']
  const toggle = el('input', '')
  toggle.type = 'checkbox'
  toggle.checked = true
  const book = el('button', 'field-book')
  const tools = el('div', 'wildlife-tools', el('label', '', toggle, 'Discoveries'), book)
  const badge = el('button', 'field-badge', svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': true },
    svg('path', { d: 'M12 6Q7 2 2 4V19Q7 17 12 21Q17 17 22 19V4Q17 2 12 6V21', fill: 'none',
      stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' })))
  const mark = el('button', 'wildlife')
  mark.hidden = true
  stage.append(mark, badge)

  const close = el('button', 'notes-close', '×')
  close.setAttribute('aria-label', 'Close field notes')
  const count = el('span', '')
  const page = el('div', 'field-page')
  page.setAttribute('aria-live', 'polite')
  const stamps = el('div', 'stamps')
  const regions = el('div', 'field-regions')
  const island = svg('svg', { viewBox: '30 60 435 360', 'aria-hidden': true },
    svg('path', { d: outline, fill: '#93c6ae' }))
  const enabled = el('input', '')
  enabled.type = 'checkbox'
  enabled.checked = true
  const dialog = el('dialog', 'field-notes',
    el('div', 'field-heading', island, el('div', '', 'Kauaʻi field notes', count), close),
    regions, stamps, page, el('label', '', enabled, 'Show discoveries on the map'),
    el('small', '', 'Illustrations only. No sightings or tracking. Finds reset on reload.'))
  dialog.setAttribute('aria-label', 'Kauaʻi field notes')
  close.onclick = () => dialog.close()
  dialog.onclick = event => {
    if (event.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close()
  }

  let current, last, guided
  function read(animal, reveal = false) {
    last = animal
    const seen = found.has(animal)
    const index = wildlife.indexOf(animal), region = Math.floor(index / 3)
    const picture = el('div', `field-picture ${seen ? animal.habitat : 'clue'}`, seen ? sketch(svg, animal.id) : '?')
    page.replaceChildren(picture, el('h3', '', seen ? animal.name : `${shores[region]} shore · Clue ${1 + index % 3}`),
      el('strong', '', seen ? animal.species : reveal ? `Start near ${animal.coast}` : 'Zoom in to explore'),
      el('p', '', seen ? animal.story : animal.clue),
      el('p', 'field-tip', seen ? animal.care : 'Tap the illustration on the map to collect your stamp.'))
    for (const [i, stamp] of [...stamps.children].entries()) {
      stamp.hidden = Math.floor(i / 3) !== region
      stamp.setAttribute('aria-pressed', wildlife[i] === animal)
    }
    for (const [i, item] of [...regions.children].entries()) item.setAttribute('aria-pressed', i === region)
    const action = el('button', '', seen ? 'Next clue →' : reveal ? 'Scout this area →' : 'Narrow it down')
    action.type = 'button'
    action.onclick = () => {
      if (seen) {
        const next = wildlife.slice(index + 1).concat(wildlife.slice(0, index)).find(a => !found.has(a))
        if (next) read(next)
      } else if (!reveal) read(animal, true)
      else {
        guided = true
        dialog.close()
        scout(animal)
      }
    }
    if (found.size < wildlife.length) page.append(action)
    if (dialog.open) page.querySelector('button')?.focus({ preventScroll: true })
  }
  function open(animal) {
    stopTour()
    guided = false
    read(animal)
    dialog.showModal()
  }
  function progress() {
    book.textContent = `Field notes · ${found.size}/${wildlife.length}`
    badge.setAttribute('aria-label', book.textContent)
    badge.title = book.textContent
    count.textContent = found.size === wildlife.length ? 'All four shores explored!' : `${found.size} of ${wildlife.length} discoveries`
    for (const [i, item] of [...regions.children].entries()) {
      const n = wildlife.slice(i * 3, i * 3 + 3).filter(a => found.has(a)).length
      item.textContent = `${shores[i]} ${n === 3 ? '✓' : n + '/3'}`
      island.children[i + 1].setAttribute('fill', n === 3 ? '#ffc763' : n ? '#077568' : '#fffdf6')
    }
  }
  for (const [i, [cx, cy]] of [[285, 138], [387, 230], [270, 334], [123, 254]].entries()) {
    island.append(svg('circle', { cx, cy, r: 21, stroke: '#13463f', 'stroke-width': 8 }))
    const item = el('button', '')
    item.onclick = () => read(wildlife.slice(i * 3, i * 3 + 3).find(a => !found.has(a)) || wildlife[i * 3])
    regions.append(item)
  }
  for (const [i, animal] of wildlife.entries()) {
    const stamp = el('button', '', '?')
    stamp.setAttribute('aria-label', `${shores[Math.floor(i / 3)]} shore clue ${i % 3 + 1}`)
    stamp.onclick = () => read(animal)
    stamps.append(stamp)
  }
  for (const b of [book, badge, mark, close, ...regions.children, ...stamps.children]) b.type = 'button'
  for (const b of [book, badge, mark]) b.setAttribute('aria-haspopup', 'dialog')
  progress()
  book.onclick = badge.onclick = () => open(last || wildlife[0])
  mark.onclick = () => {
    if (!current || mark.hidden) return
    if (!found.has(current)) {
      found.add(current)
      const stamp = stamps.children[wildlife.indexOf(current)]
      stamp.setAttribute('aria-label', current.name)
      stamp.replaceChildren(sketch(svg, current.id))
      progress()
    }
    open(current)
  }
  toggle.onchange = enabled.onchange = event => {
    toggle.checked = enabled.checked = event.target.checked
    stage.classList.toggle('discoveries-off', !toggle.checked)
    mark.hidden = !toggle.checked || !current
    book.hidden = !toggle.checked
    if (!enabled.checked) dialog.close()
  }
  function place(view, surface, wide) {
    if (!view || view.zoom < 3 || !surface) {
      mark.hidden = true
      current = undefined
      return
    }
    const box = stage.getBoundingClientRect()
    const blocked = []
    for (const node of stage.querySelectorAll('.compass,.field-badge,.home-marker rect,.home-marker circle,.pin,.map-label,.leader circle')) {
      const r = node.getBoundingClientRect()
      if (!r.width || getComputedStyle(node).visibility === 'hidden') continue
      blocked.push({ left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top })
    }
    const hit = wildlifePlacement(view, surface, box.width, box.height, blocked, wide)
    mark.hidden = !toggle.checked || !hit
    if (current !== hit?.animal) {
      current = hit?.animal
      if (current) {
        mark.replaceChildren(sketch(svg, current.id))
        mark.setAttribute('aria-label', `Illustrated ${current.species} · Open field notes`)
        mark.title = 'Open field notes'
      }
    }
    if (!hit) return
    mark.style.width = mark.style.height = `${hit.size}px`
    mark.style.left = `${hit.x}px`
    mark.style.top = `${hit.y}px`
    if (guided) {
      guided = false
      mark.focus({ preventScroll: true })
    }
  }
  function show(available) {
    tools.hidden = badge.hidden = !available
    if (!available) mark.hidden = true
  }
  return { place, tools, dialog, show }
}
