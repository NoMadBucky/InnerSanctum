import {clamp, ease, theatre} from './theatre.js'
import {letter} from './ink.js'

const $ = selector => document.querySelector(selector)
const pages = [...document.querySelectorAll('article section')]
const last = pages.length - 1
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const play = $('.play')
const sound = $('.sound')
const next = $('.advance')
const navigation = $('nav')
const controls = $('.tools')
const status = $('#status')
const root = document.documentElement
const seasonSeconds = 8*60/72

// Launch every part on the same sample clock. Scrolling changes the balance
// without seeking or restarting the phrase, even when the reader goes back.
function score() {
  let audio, parts, busy = false
  let season = 0
  function blend(p) {
    season = p
    if (!parts) return
    const distance = ease(4,4.91,p)-ease(6.12,6.93,p)
    const levels = [
      1,
      ease(.51,1.42,p)*(1-.62*distance),
      ease(4.38,5.2,p)*(1-.26*distance),
      ease(5.43,6.09,p)*(1-.1*distance)
    ]
    parts.forEach(({gain}, i) => gain.setTargetAtTime(.57*levels[i], audio.currentTime, .094))
  }
  function state(on) {
    sound.setAttribute('aria-pressed', on)
    sound.setAttribute('aria-label', on ? 'Pause music' : 'Play music')
    sound.lastElementChild.textContent = on ? 'Sound on' : 'Sound off'
  }
  function pause() {
    if (audio) audio.suspend()
    state(false)
  }
  sound.addEventListener('click', async () => {
    if (busy) return
    if (parts && audio.state === 'running') return pause()
    busy = true
    sound.setAttribute('aria-busy', 'true')
    try {
      audio ??= new AudioContext()
      await audio.resume()
      if (!parts) {
        sound.lastElementChild.textContent = 'Tuning…'
        const names = ['morning-song','fledglings','partners','grandchildren']
        const buffers = await Promise.all(names.map(async name => {
          const response = await fetch(`assets/${name}.mp3`)
          if (!response.ok) throw new Error(name)
          return audio.decodeAudioData(await response.arrayBuffer())
        }))
        const start = audio.currentTime+.08
        parts = buffers.map(buffer => {
          const volume = audio.createGain()
          volume.gain.value = 0
          const source = audio.createBufferSource()
          source.buffer = buffer
          source.loop = true
          source.loopEnd = seasonSeconds*last
          source.connect(volume).connect(audio.destination)
          source.start(start)
          return volume
        })
        blend(season)
      }
      if (document.hidden) pause()
      else state(true)
    } catch {
      sound.lastElementChild.textContent = 'Retry sound'
      status.textContent = 'Music could not start. Tap sound to try again.'
    } finally {
      busy = false
      sound.removeAttribute('aria-busy')
    }
  })
  return {blend, pause}
}

function start(scene) {
  const music = score()
  document.querySelectorAll('blockquote > span, .reveal i > span').forEach(letter)
  root.style.setProperty('--steps', last)
  root.classList.add('ready')
  controls.hidden = navigation.hidden = next.hidden = false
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

  function display(p) {
    if (p !== lastSeason) {
      lastSeason = p
      music.blend(p)
    }
    const index = Math.round(p)
    if (active !== index) {
      active = index
      pages.forEach((page, i) => {
        page.setAttribute('aria-hidden', i !== active)
        if (i === active) buttons[i].setAttribute('aria-current', 'step')
        else buttons[i].removeAttribute('aria-current')
      })
      const again = index === last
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
    if (travel) {
      const amount = ease(0, travel.duration, now-travel.start)
      position = travel.origin + (travel.to-travel.origin)*amount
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
    // Hold each beat before the next action. Keep both directions scrubbable.
    const whole = Math.floor(position)
    const p = whole + ease(.105, .895, position-whole)
    display(reduced.matches ? Math.round(p) : p)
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
      travel = {origin: position, to, start: performance.now(), duration: 760 + Math.abs(to-position)*115}
    }
    schedule()
  }

  function resize() {
    const range = Math.max(1, root.scrollHeight - root.clientHeight)
    if (end && Math.abs(end-range) > 1) window.scrollTo(0, range*position/last)
    end = range
    scene.resize()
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
  next.addEventListener('click', () => jump(active === last ? 0 : active + 1))
  $('.brand').addEventListener('click', event => {
    event.preventDefault()
    jump(0)
  })
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const target = {Home: 0, End: last, ArrowRight: active+1, ArrowDown: active+1,
      PageDown: active+1, ArrowUp: active-1, ArrowLeft: active-1, PageUp: active-1}[event.key]
    if (target !== undefined) {
      event.preventDefault()
      jump(target)
    } else if (event.key === 'Escape') stop()
    else if (event.key === ' ' && event.target === document.body) {
      event.preventDefault()
      play.click()
    }
  })
  const interrupt = () => { if (travel || playing) stop() }
  window.addEventListener('wheel', interrupt, {passive: true})
  window.addEventListener('touchmove', interrupt, {passive: true})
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
  if (location.hash === '#family-nest') window.scrollTo(0, end)
  position = clamp(window.scrollY/end)*last
  display(reduced.matches ? Math.round(position) : position)
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('moving')))
}

// Leave the complete, readable story in the normal page flow if artwork or
// scripting is unavailable. No video download is required to start reading.
theatre($('canvas')).then(start).catch(() => {
  root.classList.remove('ready')
  controls.hidden = navigation.hidden = next.hidden = true
})
