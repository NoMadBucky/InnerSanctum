import { surfGame } from './surf-game.js?v=swell1'

// Each answer has a short reading and a public source. The game never
// fetches the links, asks for a location, or directs visitors to a site.
const storySources = {
  surf: ['UH Mānoa · Kahoʻiwai', 'https://www.hawaii.edu/kawaihapai/hana-list/he%CA%BBe-nalu/'],
  princes: ['Santa Cruz Museum of Art & History', 'https://www.santacruzmah.org/exhibitions/hee-nalu-ma-2025'],
  boards: ['UH Mānoa · Surf crafts', 'https://sealearning.soest.hawaii.edu/compare-contrast-connect-the-origin-and-diversity-of-surf-crafts/'],
  bishop: ['Bishop Museum · Hawaiʻi Alive', 'https://www.hawaiialive.org/resource/duke-kahanamokus-surfboard'],
  royal: ['Hawaiʻi State Parks · Wailua (PDF)', 'https://dlnr.hawaii.gov/dsp/files/2014/09/Poliahu-Brochure-2-sided.pdf'],
  agreement: ['Hawaiʻi State Parks · Historical research (PDF)', 'https://dlnr.hawaii.gov/dsp/files/2018/05/Haena-Background-MP-BLNR.pdf'],
  fort: ['Hawaiʻi DLNR · Pāʻulaʻula (PDF)', 'https://dlnr.hawaii.gov/wp-content/uploads/2022/06/E-2.pdf'],
  kuhio: ['Department of Hawaiian Home Lands', 'https://dhhl.hawaii.gov/kuhio/'],
  valley: ['Waipā Foundation · Our history', 'https://www.waipafoundation.org/pages/strategy-development'],
  garden: ['National Tropical Botanical Garden · Limahuli', 'https://ntbg.org/stories/limahuli-ilipaa/'],
  canoe: ['National Tropical Botanical Garden · Canoe plants', 'https://ntbg.org/news/exploring-hawaiian-life-through-canoe-plants/'],
  stars: ['Polynesian Voyaging Society', 'https://hokulea.com/polynesian-wayfinding/'],
  swell: ['Nainoa Thompson · The star compass', 'https://hokulea.com/the-star-compass-by-nainoa-thompson/'],
}

// The first choice is the answer. Shuffle the presentation, keeping the
// four short chapters in narrative order so the pieces connect.
export const storyDecks = [
  {
    name: 'Surfing across the Pacific', tag: 'Heʻe nalu · From wood to waves',
    cards: [
      ['What does the Hawaiian expression heʻe nalu describe?',
        ['Sliding on a wave', 'Paddling a canoe', 'Diving below a wave'],
        'Picture the instant a board starts moving under its own momentum.',
        'Hawaiian accounts describe chiefs and commoners sharing a love of riding waves. Board makers carved different designs from woods including koa, kukui and wiliwili.', 'surf'],
      ['Which of these traditional Hawaiian boards would be easiest to tuck under one arm?',
        ['Paipo', 'Alaia', 'Olo'], 'Think of a small board ridden lying down.',
        'A paipo could be about a meter long. A rider could stand on a longer alaia. The enormous olo boards were associated with aliʻi, or chiefs.', 'boards'],
      ['In 1885 three Hawaiian princes surfed at a California river mouth. What local wood did they use?',
        ['Redwood', 'Cork oak', 'Sugar pine'], 'The coast near Santa Cruz has forests of some of the tallest trees on Earth.',
        'David Kawānanakoa, Edward Keliʻiahonui and Jonah Kūhiō Kalanianaʻole rode at the mouth of the San Lorenzo River. Their host in Santa Cruz, Antoinette Swan, was a surfer too.', 'princes'],
      ['Where did Hawaiian watermen including Duke Kahanamoku help introduce visitors to surfing in the early 1900s?',
        ['Waikīkī', 'Hanalei', 'Waimea on Kauaʻi'], 'Look to the island of Oʻahu.',
        'Surfing continued in Hawaiʻi through the upheavals of the 1800s. In the next century, surfers at Waikīkī shared the sport with visitors from around the world.', 'bishop'],
    ],
  },
  {
    name: 'The rulers of Kauaʻi', tag: 'Wailua · Waimea · Kōloa',
    cards: [
      ['Before Western contact, Waimea was one of Kauaʻi’s two royal centers. Where was the other?',
        ['Wailua', 'Kīlauea', 'Hanapēpē'], 'Follow an east-side river from the uplands toward the sea.',
        'The Wailua River linked farms, an inland fishpond and the bay. The people who tended those places supported a center of chiefly power, religion and social life.', 'royal'],
      ['How did Kaumualiʻi of Kauaʻi and Kamehameha I reach a turning point in 1810?',
        ['A negotiated agreement', 'A battle in Waimea', 'A marriage between their heirs'],
        'Kaumualiʻi remained in charge on Kauaʻi after the two rulers met.',
        'Kaumualiʻi recognized Kamehameha’s authority and continued to govern Kauaʻi. The arrangement changed after Kamehameha died. In 1821 Liholiho had Kaumualiʻi taken to Honolulu against his will.', 'agreement'],
      ['Which name did Hawaiian soldiers use for the fort beside Kaumualiʻi’s residence at Waimea?',
        ['Pāʻulaʻula', 'Kukuiʻula', 'Hanalei'], 'A name often replaced on older maps by “Russian Fort Elizabeth.”',
        'King Kaumualiʻi directed the building of the fort. Hawaiians built and garrisoned it. Restoring the name Pāʻulaʻula brings generations of Hawaiian history at the site back into view.', 'fort'],
      ['Prince Kūhiō, one of the surfing brothers, was born in Kōloa in 1871. What did he later help secure?',
        ['Land for Hawaiian homesteads', 'A new royal center at Wailua', 'A transpacific steamship route'],
        'His campaign addressed the loss of land by Native Hawaiians.',
        'Kūhiō and fellow advocates pressed for the Hawaiian Homes Commission Act. Signed in 1921, it set aside roughly 200,000 acres for a Hawaiian homesteading program.', 'kuhio'],
    ],
  },
  {
    name: 'Water through the valley', tag: 'Hāʻena · Limahuli · Waipā',
    cards: [
      ['In Limahuli Valley, what crop grew in more than a hundred interconnected loʻi at one family homestead?',
        ['Kalo (taro)', 'Coffee', 'Pineapple'], 'The terraces held flowing water. This crop is used to make poi.',
        'Hawaiian farmers built stone terraces along the valley’s natural contours. Their design let water move through a whole network of flooded plots.', 'garden'],
      ['What supplied the force to carry that water through the main ʻauwai, or irrigation channel?',
        ['Gravity', 'Tides', 'A water wheel'], 'The water started at a freshwater spring above the terraces.',
        'The channel ran along the foot of a cliff, crossed a small aqueduct and fed a check dam. People could then distribute water to the loʻi below.', 'garden'],
      ['In the 1980s, what did North Shore families organize to do at Waipā?',
        ['Steward the valley as a community', 'Build a resort on the coast', 'Move the farms to another island'],
        'Aunty LaFrance Kapaka-Arboleda brought families together in response to resort development plans.',
        'In 1986 the Hawaiian Farmers of Hanalei secured the lease for Waipā, a 1,600-acre ahupuaʻa, or traditional land division. Families began restoration work and weekly poi days with elders and volunteers.', 'valley'],
      ['A landslide cut the road at Hanalei Hill in 2021. What did Waipā volunteers take across the river by boat?',
        ['Poi', 'Surfboards', 'Building stone'], 'Think back to the first card in this chapter.',
        'Staff and volunteers processed 800 pounds of poi and kept deliveries going. The history of food and water in these valleys is still being written.', 'valley'],
    ],
  },
  {
    name: 'Reading the ocean', tag: 'Canoe plants · Stars · Swell',
    cards: [
      ['Why are kalo, ʻulu and ʻuala sometimes called canoe plants in Hawaiʻi?',
        ['Voyagers brought them by sea', 'Their leaves formed sails', 'Their wood formed the hulls'],
        'Imagine planning what to grow after a long voyage.',
        'Early Polynesian voyagers carried plants they could cultivate in their new home. Taro, breadfruit and sweet potato were among those staple crops.', 'canoe'],
      ['Who guided Hōkūleʻa to Tahiti on her first long voyage in 1976?',
        ['Mau Piailug', 'Nainoa Thompson', 'Duke Kahanamoku'], 'He was a master navigator from Satawal in Micronesia.',
        'Mau Piailug navigated without instruments and taught Nainoa Thompson. Thompson went on to guide Hōkūleʻa in 1980 and to teach another generation of Pacific navigators.', 'stars'],
      ['Where does a navigator carry the Hawaiian star compass developed by Nainoa Thompson?',
        ['In memory', 'On a magnetic dial', 'Inside a telescope'], 'A navigator learns the rising and setting points of celestial bodies by heart.',
        'The navigator pictures the horizon divided into 32 houses. The sun, moon, stars and planets help orient the canoe within that mental framework.', 'stars'],
      ['Clouds cover the sky. What can help a wayfinder hold a course even in darkness?',
        ['The direction of swells', 'The color of the water', 'The height of the tide'],
        'Sometimes the motion is easier to feel than to see.',
        'Thompson describes learning the patterns of the sea at sunrise and checking them again at sunset. A navigator can feel swells passing under the canoe even when the stars disappear.', 'swell'],
    ],
  },
]

export function games(el, svg, onOpen = () => {}) {
  const button = (label, action, cls = '') => {
    const b = el('button', cls, label)
    b.type = 'button'
    b.onclick = action
    return b
  }
  const title = el('h2', '')
  title.tabIndex = -1
  const content = el('div', 'game-page')
  const back = button('‹ Games', menu)
  const done = button('Done', close)
  const dialog = el('dialog', 'island-games', el('div', 'game-head', back, title, done), content)
  let cleanup, completed = new Map()
  function show(name, ...nodes) {
    title.textContent = name
    dialog.setAttribute('aria-label', name)
    back.hidden = name === 'Family games'
    content.replaceChildren(...nodes)
    dialog.scrollTop = 0
    title.focus({ preventScroll: true })
  }
  function tile(name, caption, action, cls) {
    const b = button(el('span', '', el('strong', '', name), el('small', '', caption)), action, 'game-tile ' + cls)
    b.append(el('span', '', '→'))
    return b
  }
  function stories(preferred) {
    const order = storyDecks.slice()
    if (preferred > 0) order.unshift(...order.splice(preferred, 1))
    show('Kauaʻi Stories', el('p', '', 'Read aloud and vote together. Four questions per chapter. Hints are free, and every answer opens a short reading.'),
      ...order.map(deck => tile(deck.name, deck.tag + (completed.has(deck) ? ` · Best ${completed.get(deck)}/4` : ''),
        () => chapter(deck), 'story-chapter')),
      el('small', '', 'Native Hawaiian history and living traditions. The readings work offline. Source links need internet.'))
  }
  function chapter(deck) {
    let score = 0, index = 0
    function card() {
      const [question, choices, clue, story, key] = deck.cards[index]
      const answer = choices[0]
      const count = el('div', 'eyebrow', `${index + 1} of 4 · Team ${score}`)
      const label = el('div', 'story-label', deck.name)
      const prompt = el('h3', '', question)
      const answers = el('div', 'story-answers')
      const hint = el('details', 'story-hint', el('summary', '', 'Give us a hint'), el('p', '', clue))
      function reveal(guess) {
        if (guess === answer) score++
        const [source, href] = storySources[key]
        const link = el('a', '', source + ' ↗')
        link.href = href
        link.target = '_blank'
        link.rel = 'noreferrer noopener'
        const final = index === deck.cards.length - 1
        if (final) completed.set(deck, Math.max(completed.get(deck) || 0, score))
        const next = final ? button('Pick another chapter', () => stories(), 'primary') :
          button('Next question →', () => { index++; card() }, 'primary')
        count.textContent = `${final ? 'Chapter complete' : `${index + 1} of 4`} · Team ${score}/${index + 1}`
        show('Kauaʻi Stories', label, count, el('h3', '', `${guess === answer ? 'You got it! ' : 'Answer: '}${answer}`),
          el('p', 'story-reading', story), link, next)
      }
      const order = choices.slice()
      for (let n = order.length - 1; n > 0; n--) {
        const j = Math.floor(Math.random() * (n + 1))
        ;[order[n], order[j]] = [order[j], order[n]]
      }
      for (const choice of order) answers.append(button(choice, () => reveal(choice)))
      show('Kauaʻi Stories', label, count, prompt, answers, hint)
    }
    card()
  }
  function menu() {
    cleanup?.()
    cleanup = undefined
    const ride = tile('Ride the Set', '1–4 riders · Arcade or no timer', () => { cleanup = surfGame(el, button, show) }, 'go-surf')
    const history = tile('Kauaʻi Stories', 'One team · Four chapters', () => stories(), 'go-stories')
    ride.prepend(svg('svg', { viewBox: '0 0 80 80', 'aria-hidden': true },
      svg('circle', { cx: 54, cy: 28, r: 21, fill: '#ffbf70' }),
      svg('path', { d: 'M1 63C15 65 19 4 48 15Q61 18 61 37Q52 23 42 37C31 56 60 60 78 51Q47 78 1 63', fill: '#8beddf', stroke: '#f9fffb', 'stroke-width': 3 })))
    history.prepend(svg('svg', { viewBox: '0 0 80 80', 'aria-hidden': true },
      svg('circle', { cx: 40, cy: 35, r: 30, fill: '#ffbf70' }),
      svg('path', { d: 'M1 60L24 20 32 37 43 13 56 45 62 35 79 60Z', fill: '#63967d', stroke: '#143f3d', 'stroke-width': 2 }),
      svg('path', { d: 'M4 66Q22 61 39 66T76 66', fill: 'none', stroke: '#143f3d', 'stroke-width': 3 })))
    show('Family games', ride, history, el('small', '', 'Pass one device around. Scores stay here until you reload. No GPS needed.'))
  }
  function open(coast) {
    if (dialog.open) return
    document.body.append(dialog)
    dialog.showModal()
    onOpen(true)
    if (!coast) return menu()
    const chapter = ['Hāʻena', 'Hanalei', 'ʻAnini'].includes(coast) ? 2 :
      ['Poʻipū', 'Pākalā', 'Kekaha', 'Salt Pond', 'Polihale'].includes(coast) ? 1 :
        ['Kīlauea', 'Anahola'].includes(coast) ? 3 : 0
    stories(chapter)
  }
  function close() {
    if (!dialog.isConnected) return
    cleanup?.()
    cleanup = undefined
    dialog.close()
    dialog.remove()
    content.replaceChildren()
    onOpen(false)
  }
  dialog.onclose = () => { if (!dialog.open) close() }
  const launch = button('Games', () => open(), 'play-games')
  launch.setAttribute('aria-haspopup', 'dialog')
  return { launch, open, close }
}
