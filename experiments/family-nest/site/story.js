import {clamp, ease, theatre} from './theatre.js?v=folio1'
import {letter} from './ink.js?v=folio1'

const $ = selector => document.querySelector(selector)
const pages = [...document.querySelectorAll('article section')]
const last = pages.length - 1
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const play = $('.play')
const sound = $('.sound')
const next = $('.advance')
const navigation = $('nav')
const controls = $('.tools')
const links = $('.end-links')
const announcement = $('.reveal strong')
const status = $('#status')
const root = document.documentElement
const seasonSeconds = 8*60/96
const revision = new URL(import.meta.url).search

// A fresh link from the poem or waitlist may enter at the reunion. A reload
// starts a new story, even if the browser saved the last scroll position.
const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload'
  || performance.navigation?.type === 1
if (reload) {
  history.scrollRestoration = 'manual'
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
  window.scrollTo(0, 0)
}

// Play the parents as native media directly in the tap. This gives iPhone
// a playback session even if Web Audio is suspended or unavailable. The
// other three parts join at the current beat, never delaying the first note.
function score() {
  const song = $('audio')
  let audio, parts, loading, offset, startup
  let season = 0
  function blend(p) {
    season = p
    if (offset === undefined) return
    const distance = ease(4,4.91,p)-ease(6.12,6.93,p)
    const levels = [
      ease(.51,1.42,p)*(1-.62*distance),
      ease(4.38,5.2,p)*(1-.26*distance),
      ease(5.43,6.09,p)*(1-.1*distance)
    ]
    parts.forEach(({volume}, i) => volume.gain.setTargetAtTime(levels[i], audio.currentTime, .094))
  }
  function silenceParts() {
    offset = undefined
    for (const part of parts || []) {
      part.source?.stop()
      part.source = null
    }
  }
  function sync() {
    if (!parts || audio.state !== 'running' || song.paused || song.seeking || song.readyState < 3) return
    const now = audio.currentTime
    const beat = song.currentTime
    // Correct a media stall or loop boundary, not small clock jitter.
    if (offset !== undefined && Math.abs(now - offset - beat) < .085) return
    silenceParts()
    offset = now - beat
    for (const part of parts) {
      const source = audio.createBufferSource()
      source.buffer = part.buffer
      source.loop = true
      source.loopEnd = seasonSeconds*last
      source.connect(part.volume)
      source.start(now, beat % source.loopEnd)
      part.source = source
    }
    blend(season)
  }
  async function accompany() {
    audio ??= new AudioContext()
    audio.onstatechange = sync
    await audio.resume()
    if (!parts) {
      loading ??= Promise.all(['fledglings','partners','grandchildren'].map(async name => {
        const response = await fetch(`assets/${name}.mp3${revision}`)
        if (!response.ok) throw new Error(name)
        const buffer = await audio.decodeAudioData(await response.arrayBuffer())
        const volume = audio.createGain()
        volume.gain.value = 0
        volume.connect(audio.destination)
        return {volume, buffer}
      }))
      parts = await loading
    }
    sync()
  }
  function state(on, label) {
    sound.removeAttribute('aria-busy')
    sound.setAttribute('aria-pressed', on)
    sound.setAttribute('aria-label', label || (on ? 'Pause music' : 'Play music'))
    sound.lastElementChild.textContent = label || (on ? 'Sound on' : 'Sound off')
  }
  function pause() {
    clearTimeout(startup)
    song.pause()
    silenceParts()
    audio?.suspend().catch(() => {})
    state(false)
  }
  function failed() {
    pause()
    // Give a restrictive web view a second, native play target. Its play
    // button works even when the page's own play() request was refused.
    song.controls = true
    state(false, 'Retry sound')
    status.textContent = 'Try the play button on the audio player, or tap Retry sound.'
  }
  song.addEventListener('timeupdate', () => {
    if (song.paused || song.seeking) return
    if (document.hidden) return pause()
    if (song.currentTime > 0 && sound.getAttribute('aria-pressed') !== 'true') {
      clearTimeout(startup)
      song.controls = false
      state(true)
    }
    sync()
  })
  song.addEventListener('pause', () => {
    if (song.paused && sound.getAttribute('aria-pressed') === 'true') pause()
  })
  song.addEventListener('error', failed)
  song.addEventListener('waiting', silenceParts)
  song.addEventListener('seeking', silenceParts)
  sound.addEventListener('click', () => {
    if (!song.paused && !song.error) return pause()
    if (song.error) song.load()
    // Some iOS web views otherwise use the ringer's silent-mode policy.
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'
    } catch { /* Older web views may expose a read-only session. */ }
    state(false, 'Tuning…')
    sound.setAttribute('aria-busy', 'true')
    // Some iOS browsers leave play() pending instead of rejecting it.
    startup = setTimeout(() => {
      song.controls = true
      status.textContent = 'Music is taking a while. You can use the audio player.'
    }, 4000)
    song.play().catch(() => {
      if (sound.hasAttribute('aria-busy')) failed()
    })
    accompany().catch(() => { loading = null })
  })
  return {blend, pause}
}

function start(scene) {
  const music = score()
  letter($('.reveal i > span'))
  root.style.setProperty('--steps', last)
  root.classList.add('ready')
  controls.hidden = navigation.hidden = false
  let active = -1
  let position = 0
  let clock = 0
  let previous = 0
  let playing = false
  let travel = null
  let end = 0
  let request = 0
  let lastSeason = -1
  const buttons = pages.map((page, index) => {
    const button = document.createElement('button')
    const title = page.firstElementChild.textContent
    const label = document.createElement('span')
    label.textContent = title
    button.append(label)
    button.setAttribute('aria-label', `${index + 1}. ${title}`)
    button.addEventListener('click', () => jump(index))
    navigation.append(button)
    return button
  })

  function updatePlay() {
    play.classList.toggle('playing', playing)
    play.querySelector('span').textContent = playing ? 'Pause' : active === last ? 'Replay' : 'Autoplay'
  }

  function display(p, index = Math.round(p)) {
    if (p !== lastSeason) {
      lastSeason = p
      music.blend(p)
    }
    if (active !== index) {
      active = index
      pages.forEach((page, i) => {
        page.setAttribute('aria-hidden', i !== active)
        if (i === active) buttons[i].setAttribute('aria-current', 'step')
        else buttons[i].removeAttribute('aria-current')
      })
      const again = index === last
      links.setAttribute('aria-hidden', !again)
      next.hidden = again
      next.classList.toggle('compact', index > 0)
      if (!again) next.setAttribute('aria-label', `Next: ${pages[index+1].firstElementChild.textContent}`)
      const page = pages[index]
      status.textContent = `${page.firstElementChild.textContent}. ${page.querySelector('p').textContent}`
      updatePlay()
    }
    scene.draw(p, reduced.matches ? 1 : clock)
  }

  function schedule() {
    if (!request && !document.hidden) request = requestAnimationFrame(tick)
  }

  function tick(now) {
    request = 0
    // Limit ambient motion to 30 fps. Keep native refresh while scrubbing.
    const target = clamp(window.scrollY/end)*last
    if (!travel && !playing && !reduced.matches && target === position && now-previous < 32) {
      schedule()
      return
    }
    const dt = previous ? Math.min(.09, (now-previous)/1000) : 0
    previous = now
    clock += dt
    let passage
    if (travel) {
      const elapsed = now-travel.start
      const amount = ease(0, travel.duration, elapsed)
      position = travel.origin + (travel.to-travel.origin)*amount
      // Bring in the next lines promptly. Direct jumps skip intervening
      // captions, and the final links wait for the camera to pull back.
      const threshold = travel.to === last ? .92 : .18
      passage = amount < threshold ? active : travel.to
      if (amount === 1) travel = null
      window.scrollTo(0, end*position/last)
    } else if (playing) {
      position = Math.min(last, position + dt/seasonSeconds)
      window.scrollTo(0, end*position/last)
      if (position === last) stop()
    } else {
      position = reduced.matches || Math.abs(target-position)<.0007 ? target :
        position + (target-position)*(1-Math.exp(-dt*16))
    }
    // Autoplay lingers on each scene. A page turn already has its own easing.
    const whole = Math.floor(position)
    const p = passage === undefined ? whole + ease(.105, .895, position-whole) : position
    display(reduced.matches ? Math.round(p) : p, passage)
    if (!reduced.matches || travel || playing) schedule()
  }

  function stop() {
    travel = null
    playing = false
    updatePlay()
  }

  function jump(index) {
    stop()
    const to = Math.min(last, Math.max(0, index))
    if (reduced.matches) {
      window.scrollTo(0, end*to/last)
      position = to
    } else {
      const hatch = to === 1 && position < .5
      const duration = hatch ? 1850 : 720 + Math.abs(to-position)*110
      travel = {origin: position, to, start: performance.now(), duration}
    }
    schedule()
  }

  function step(direction) {
    jump((travel?.to ?? active) + direction)
  }

  function resize() {
    const range = Math.max(1, root.scrollHeight - root.clientHeight)
    if (end && Math.abs(end-range) > 1) window.scrollTo(0, range*position/last)
    end = range
    const bottom = page => page.offsetTop + page.offsetHeight
    scene.resize({
      openingBottom: bottom(pages[0]),
      verseBottom: Math.max(...pages.slice(1, last).map(bottom)),
      titleBottom: pages[last].offsetTop + bottom(announcement),
      linksTop: links.offsetTop
    })
    schedule()
  }

  play.addEventListener('click', () => {
    if (playing) return stop()
    travel = null
    if (active === last) {
      position = 0
      window.scrollTo(0, 0)
    }
    playing = true
    updatePlay()
    schedule()
  })
  next.addEventListener('click', () => step(1))
  $('.brand').addEventListener('click', event => {
    event.preventDefault()
    jump(0)
  })
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.target.matches('audio')) return
    const direction = {ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1}[event.key]
    if (direction) {
      event.preventDefault()
      step(direction)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      jump(event.key === 'Home' ? 0 : last)
    } else if (event.key === 'Escape') stop()
    else if (event.key === ' ' && event.target === document.body) {
      event.preventDefault()
      play.click()
    }
  })
  // Count gestures rather than the number of pixels the browser would
  // scroll with momentum. A short swipe and a long flick turn the same page.
  let touch
  window.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1.01
      ? event.touches[0] : null
  }, {passive: true})
  function swipe({clientX, clientY}) {
    if (!touch) return
    const dy = touch.clientY - clientY
    if (Math.abs(dy) < 26 || Math.abs(dy) <= Math.abs(touch.clientX-clientX)) return
    touch = null
    step(Math.sign(dy))
  }
  window.addEventListener('touchmove', event => swipe(event.touches[0]), {passive: true})
  window.addEventListener('touchend', event => {
    swipe(event.changedTouches[0])
    touch = null
  })
  window.addEventListener('touchcancel', () => { touch = null })

  let wheelTime = -Infinity, distance = 0, turned = false
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    event.preventDefault()
    const delta = event.deltaY * [1, 16, innerHeight][event.deltaMode]
    // Ignore the tail of an inertial trackpad flick, but let a reader
    // deliberately turn straight back without waiting for the animation.
    if (event.timeStamp-wheelTime > 180 || delta*distance < 0) {
      distance = 0
      turned = false
    }
    wheelTime = event.timeStamp
    distance += delta
    if (turned || Math.abs(distance) < 22) return
    turned = true
    step(Math.sign(distance))
  }, {passive: false})
  window.addEventListener('scroll', schedule, {passive: true})
  window.addEventListener('resize', resize)
  reduced.addEventListener('change', schedule)
  document.addEventListener('visibilitychange', () => {
    previous = 0
    if (document.hidden) {
      music.pause()
      cancelAnimationFrame(request)
      request = 0
    } else schedule()
  })
  resize()
  document.fonts.ready.then(resize)
  if (reload) window.scrollTo(0, 0)
  else if (location.hash === '#family-nest') window.scrollTo(0, end)
  position = clamp(window.scrollY/end)*last
  display(reduced.matches ? Math.round(position) : position)
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('moving')))
}

// Leave the complete, readable story in the normal page flow if artwork or
// scripting is unavailable. No video download is required to start reading.
theatre($('canvas')).then(start).catch(() => {
  root.classList.remove('ready')
  links.removeAttribute('aria-hidden')
  controls.hidden = navigation.hidden = next.hidden = true
})
