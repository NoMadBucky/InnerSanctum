import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { airthingsSource } from './airthings.mjs'
import { auraFrame } from './aura.mjs'
import { blueskyLinks, blueskySource } from './bluesky.mjs'
import { calendarSource } from './calendar.mjs'
import { mailboxSource } from './mailbox.mjs'
import { catalog } from './catalog.mjs'
import { createChat, projectPage } from './chat.mjs'
import { cloudflareSource } from './cloudflare.mjs'
import { containerSource } from './containers.mjs'
import { FinanceRateLimit, dashboardFinance } from './finance.mjs'
import { googleHomeSource } from './google-home.mjs'
import { checkChannel, hdHomeRunSource } from './hdhomerun.mjs'
import { homeAssistantSource } from './home-assistant.mjs'
import { houseStudy } from './house-study.mjs'
import { knowledgeSource } from './knowledge.mjs'
import { createLibrary } from './library.mjs'
import { nestSource } from './nest.mjs'
import { networkDeviceSource } from './network-devices.mjs'
import { networkInventorySource } from './network-inventory.mjs'
import { oasisSource } from './oasis.mjs'
import { homaticsSource, projectorSource } from './projector.mjs'
import { Denied, Passkeys } from './passkeys.mjs'
import { planning } from './planning.mjs'
import { plexSource } from './plex.mjs'
import { preferences, privateFile, privateJSON, updatePreferences } from './preferences.mjs'
import { reviewProgress, reviewRequestLimit } from './review-store.mjs'
import { roomPresenceSource } from './room-presence.mjs'
import { readPreview } from './previews.mjs'
import { photoSample } from './photo-samples/catalog.mjs'
import { readingSource, suggestions } from './reading.mjs'
import { routeHealthSource } from './route-health.mjs'
import { genealogyRequest, genealogySource, grampsStatus, verifiedTree } from './gramps.mjs'
import { weatherSource } from './weather.mjs'
import { trendingSource } from './trending.mjs'
import { spacesSource } from './spaces.mjs'
import { synologySource } from './synology.mjs'
import { locationLinks, mapRevision, reviewLinks, universe } from './universe.mjs'
import { taskSource } from './tasks.mjs'
import { TrustedBrowsers } from './trusted.mjs'

const read = path => readFileSync(join(import.meta.dirname, path))
const page = read('public/index.html').toString()
// Serve only the modules the optional viewer imports. Resolve the addons'
// bare import locally without an inline import map or a broader script policy.
const three = path => read(`node_modules/three/${path}`).toString().replaceAll("from 'three'", "from '/three/three.module.js'")
const assets = new Map([
  ['/app.css', ['text/css', read('public/app.css')]],
  ['/app.js', ['text/javascript', read('public/app.js')]],
  ['/home.js', ['text/javascript', read('public/home.js')]],
  ['/home-devices.js', ['text/javascript', read('public/home-devices.js')]],
  ['/aura.js', ['text/javascript', read('public/aura.js')]],
  ['/aura-share.js', ['text/javascript', read('public/aura-share.js')]],
  ['/hdhomerun.js', ['text/javascript', read('public/hdhomerun.js')]],
  ['/plex.js', ['text/javascript', read('public/plex.js')]],
  ['/room-presence.js', ['text/javascript', read('public/room-presence.js')]],
  ['/house.js', ['text/javascript', read('public/house.js')]],
  ['/house.css', ['text/css', read('public/house.css')]],
  ['/house-model.css', ['text/css', read('public/house-model.css')]],
  ['/house-model.js', ['text/javascript', read('public/house-model.js')]],
  ['/house-scene.js', ['text/javascript', read('public/house-scene.js')]],
  ['/three/three.module.js', ['text/javascript', three('build/three.module.js')]],
  ['/three/three.core.js', ['text/javascript', three('build/three.core.js')]],
  ['/three/controls/OrbitControls.js', ['text/javascript', three('examples/jsm/controls/OrbitControls.js')]],
  ['/three/loaders/GLTFLoader.js', ['text/javascript', three('examples/jsm/loaders/GLTFLoader.js')]],
  ['/three/utils/BufferGeometryUtils.js', ['text/javascript', three('examples/jsm/utils/BufferGeometryUtils.js')]],
  ['/three/utils/SkeletonUtils.js', ['text/javascript', three('examples/jsm/utils/SkeletonUtils.js')]],
  ['/three/LICENSE', ['text/plain', read('node_modules/three/LICENSE')]],
  ['/airthings.js', ['text/javascript', read('public/airthings.js')]],
  ['/airthings.css', ['text/css', read('public/airthings.css')]],
  ['/oasis.js', ['text/javascript', read('public/oasis.js')]],
  ['/oasis.css', ['text/css', read('public/oasis.css')]],
  ['/projector.js', ['text/javascript', read('public/projector.js')]],
  ['/projector-commands.js', ['text/javascript', read('public/projector-commands.js')]],
  ['/projector.css', ['text/css', read('public/projector.css')]],
  ['/lake.js', ['text/javascript', read('public/lake.js')]],
  ['/home.css', ['text/css', read('public/home.css')]],
  ['/photo-sample.js', ['text/javascript', read('public/photo-sample.js')]],
  ['/photo-sample.css', ['text/css', read('public/photo-sample.css')]],
  ['/photo-gather.css', ['text/css', read('public/photo-gather.css')]],
  ['/photo-gather.js', ['text/javascript', read('public/photo-gather.js')]],
  ['/photo-review.js', ['text/javascript', read('public/photo-review.js')]],
  ['/photo-review.css', ['text/css', read('public/photo-review.css')]],
  ['/photo-progress.js', ['text/javascript', read('public/photo-progress.js')]],
  ['/review-sources.js', ['text/javascript', read('public/review-sources.js')]],
  ['/review-projects.js', ['text/javascript', read('public/review-projects.js')]],
  ['/review-picker.js', ['text/javascript', read('public/review-picker.js')]],
  ['/review-viewer.js', ['text/javascript', read('public/review-viewer.js')]],
  ['/review-tags.js', ['text/javascript', read('public/review-tags.js')]],
  ['/photo-files.js', ['text/javascript', read('public/photo-files.js')]],
  ['/photo-formats.js', ['text/javascript', read('public/photo-formats.js')]],
  ['/photo-inventory.js', ['text/javascript', read('public/photo-inventory.js')]],
  ['/photo-metadata.js', ['text/javascript', read('public/photo-metadata.js')]],
  ['/connections.js', ['text/javascript', read('public/connections.js')]],
  ['/connection-data.js', ['text/javascript', read('public/connection-data.js')]],
  ['/files.js', ['text/javascript', read('public/files.js')]],
  ['/explore.js', ['text/javascript', read('public/explore.js')]],
  ['/knowledge.js', ['text/javascript', read('public/knowledge.js')]],
  ['/knowledge-scene.js', ['text/javascript', read('public/knowledge-scene.js')]],
  ['/knowledge-example.js', ['text/javascript', read('public/knowledge-example.js')]],
  ['/knowledge.css', ['text/css', read('public/knowledge.css')]],
  ['/3d-force-graph.js', ['text/javascript', read('node_modules/3d-force-graph/dist/3d-force-graph.min.js')]],
  ['/locations.js', ['text/javascript', read('public/locations.js')]],
  ['/locations.css', ['text/css', read('public/locations.css')]],
  ['/camera.js', ['text/javascript', read('public/camera.js')]],
  ['/roots.js', ['text/javascript', read('public/roots.js')]],
  ['/bridges.js', ['text/javascript', read('public/bridges.js')]],
  ['/universe.js', ['text/javascript', read('public/universe.js')]],
  ['/universe.css', ['text/css', read('public/universe.css')]],
  ['/explore.css', ['text/css', read('public/explore.css')]],
  ['/xray.js', ['text/javascript', read('public/xray.js')]],
  ['/xray.css', ['text/css', read('public/xray.css')]],
  ['/tasks.js', ['text/javascript', read('public/tasks.js')]],
  ['/finance.js', ['text/javascript', read('public/finance.js')]],
  ['/finance-review.js', ['text/javascript', read('public/finance-review.js')]],
  ['/finance-plan.js', ['text/javascript', read('public/finance-plan.js')]],
  ['/finance.css', ['text/css', read('public/finance.css')]],
  ['/containers.js', ['text/javascript', read('public/containers.js')]],
  ['/network-devices.js', ['text/javascript', read('public/network-devices.js')]],
  ['/network-inventory.js', ['text/javascript', read('public/network-inventory.js')]],
  ['/systems.js', ['text/javascript', read('public/systems.js')]],
  ['/conditions.js', ['text/javascript', read('public/conditions.js')]],
  ['/genealogy.js', ['text/javascript', read('public/genealogy.js')]],
  ['/genealogy.css', ['text/css', read('public/genealogy.css')]],
  ['/systems.css', ['text/css', read('public/systems.css')]],
  ['/route-health.js', ['text/javascript', read('public/route-health.js')]],
  ['/packet-diagnostics.js', ['text/javascript', read('public/packet-diagnostics.js')]],
  ['/cloudflare.js', ['text/javascript', read('public/cloudflare.js')]],
  ['/desk.js', ['text/javascript', read('public/desk.js')]],
  ['/planning.js', ['text/javascript', read('public/planning.js')]],
  ['/quick-notes.js', ['text/javascript', read('public/quick-notes.js')]],
  ['/daybook.js', ['text/javascript', read('public/daybook.js')]],
  ['/feeds.js', ['text/javascript', read('public/feeds.js')]],
  ['/reading.js', ['text/javascript', read('public/reading.js')]],
  ['/trending.js', ['text/javascript', read('public/trending.js')]],
  ['/trending.css', ['text/css', read('public/trending.css')]],
  ['/planning.css', ['text/css', read('public/planning.css')]],
  ['/photos.js', ['text/javascript', read('public/photos.js')]],
  ['/nas.js', ['text/javascript', read('public/nas.js')]],
  ['/photos.css', ['text/css', read('public/photos.css')]],
  ['/spaces.js', ['text/javascript', read('public/spaces.js')]],
  ['/chat.js', ['text/javascript', read('public/chat.js')]],
  ['/sources.js', ['text/javascript', read('public/sources.js')]],
  ['/trusted.js', ['text/javascript', read('public/trusted.js')]],
  ['/favicon.ico', ['image/x-icon', read('public/favicon.ico')]],
  ['/sunset.svg', ['image/svg+xml', read('public/sunset.svg')]],
  ['/sanctum.webp', ['image/webp', read('public/sanctum.webp')]],
  ['/boreal.webp', ['image/webp', read('public/boreal.webp')]],
  ['/boreal-small.webp', ['image/webp', read('public/boreal-small.webp')]],
  ['/waterline.webp', ['image/webp', read('public/waterline.webp')]],
  ['/sanctum.mp4', ['video/mp4', read('public/sanctum.mp4')]],
  ['/touch.png', ['image/png', read('public/touch.png')]],
  ['/passkeys.js', ['text/javascript', read('node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js')]],
  ['/serif.woff2', ['font/woff2', read('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-standard-normal.woff2')]],
  ['/sans.woff2', ['font/woff2', read('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2')]],
])

async function body(request, limit = 65_536) {
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > limit) throw new Denied()
    chunks.push(chunk)
  }
  let input
  try { input = JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new Denied() }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Denied()
  return input
}

const idle = 15 * 60_000
const privateRoutes = new Set([
  '/network-inventory',
  '/projector', '/homatics', '/indoor-air', '/oasis', '/nest', '/google-home', '/home-assistant', '/hdhomerun', '/plex',
  '/room-presence', '/weather', '/genealogy', '/finance', '/knowledge',
  '/containers', '/network-devices', '/route-health', '/gramps', '/cloudflare', '/photos', '/nas', '/spaces', '/library', '/library/preview',
  '/preview', '/active', '/check', '/close', '/lock', '/lock-all', '/preferences', '/photo-progress', '/tasks', '/universe',
  '/planning', '/reading', '/trending', '/bluesky', '/calendar', '/inbox', '/chat/status', '/chat/connect', '/chat/stop', '/chat',
])
const localChat = createChat()
const listeners = new Set()

// A text extractor can produce different output even for the same file.
// Bind each selection to the bytes the tab saw, without retaining the text.
const previewDigest = content => createHash('sha256').update(content).digest('hex')

function revoke(grants, token) {
  const session = grants.get(token)
  if (!session) return
  grants.delete(token)
  clearTimeout(session.timer)
  session.controller.abort()
}

function renew(grants, token) {
  const session = grants.get(token)
  session.expires = Date.now() + idle
  clearTimeout(session.timer)
  session.timer = setTimeout(() => revoke(grants, token), idle).unref()
}

// Only a complete, aligned set of reviewed renders can be blended. The
// building, private labels and source files stay outside public assets.
const studyPins = {
  angle: {
    outer: '96d48c01aca99f48cef914f504864bee70f3a1964f15c950d512e1403815ca57',
    upper: '8e0e9b9e1d3c27cbaa7f6a93a9a42ae50859a29b90604e27c9751e30d3dd63d3',
    lower: '3659b70a0056276c841c024898480932773f182886ec2c42b9b3689e8a7253e7',
  },
  plan: {
    outer: '0deaa3d86149bf2505ee5eddd196814c22ae4356b9481ffeb5f2dd9df7fbf703',
    upper: 'd57b9c4049c4628439a3410281463ce08c90a2a36bb91fdf56c9dc42049b6e83',
    lower: 'b518c28e552a70165518644dd0e168136daa20733fe039ec4fe2bf780999f32f',
  },
}
function placeArtwork(directory) {
  const images = new Map()
  const house = {}
  if (!directory) return { images, house }
  const label = privateJSON(directory, 'house.json')
  if (typeof label?.name === 'string' && label.name.trim() && label.name.length <= 80
      && typeof label.city === 'string' && label.city.length <= 60) {
    house.name = label.name.trim()
    house.city = label.city.trim()
  }
  const views = {}
  for (const [projection, levels] of Object.entries(studyPins)) {
    views[projection] = {}
    for (const [level, digest] of Object.entries(levels)) {
      const name = `${projection}-${level}`
      const content = privateFile(directory, `${name}.webp`)
      if (!content || previewDigest(content) !== digest) return { images: new Map(), house }
      const id = `place:${name}`, type = 'image/webp'
      images.set(id, { type, content })
      views[projection][level] = { id, type }
    }
  }
  return { images, house, views }
}

async function serve(request, response, { keys, browsers, host, shortcut, grants, directory, artwork, study, chat, containers, networkInventory, projector, homatics, airthings, oasis, nest, googleHome, homeAssistant,
  hdHomeRun, plex, roomPresence, networkDevices, routeHealth, gramps, genealogy, finance, knowledge, weather, cloudflare, photos, spaces, library, tasks, reading, trending, bluesky, calendar, mailbox }) {
  const { method, url, headers } = request
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-DNS-Prefetch-Control', 'off')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  // The pinned 3d-force-graph build appends empty style elements, then fills
  // them with three fixed styles. Allow just those four exact contents.
  response.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob: data:; media-src blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; " +
    "style-src-elem 'self' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=' " +
    "'sha256-0/4q5IwejFb2zgHlQwwtwmGHS8ZbXE1kmz/TkRFlZ7M=' 'sha256-9xjtvxMT1ApHlgn9ohbh2FNfvK5Tqtzy94BjfXBeMSY=' 'sha256-yfc2FhpkFR0EAy3T+zDsaAFGXSP9B3ELNvaJKDzNhkk='")
  if (shortcut && headers.host === shortcut.host && url === '/' && ['GET', 'HEAD'].includes(method)) {
    // The short name is only a convenience. No credentials or fragments travel through it.
    return response.writeHead(302, { Location: `${shortcut.origin}/#` }).end()
  }
  if (headers.host !== host) throw new Denied()
  if (method === 'GET' && url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return response.end(page.replace('@@ENROLLED@@', String(keys.enrolled))
      .replaceAll('@@CONNECTION@@', keys.rpID === 'localhost' ? 'This Mac only' : 'Private tailnet'))
  }
  if (method === 'GET' && assets.has(url)) {
    const [type, content] = assets.get(url)
    response.writeHead(200, { 'Content-Type': type })
    return response.end(content)
  }
  if (method !== 'POST' || !(privateRoutes.has(url) || url === '/auth/begin' || url === '/auth/finish')) {
    return response.writeHead(404).end()
  }
  if (headers.origin !== keys.origin || headers['content-type'] !== 'application/json') throw new Denied()
  if (url === '/photo-progress') {
    const session = grants.get(headers['x-workspace-grant'])
    if (!session || session.expires <= Date.now()) throw new Denied()
  }
  const input = await body(request, url === '/photo-progress' ? reviewRequestLimit : ['/oasis', '/nest', '/google-home', '/home-assistant', '/hdhomerun', '/plex', '/room-presence'].includes(url) ? 2048 : undefined)
  response.setHeader('Content-Type', 'application/json')
  if (privateRoutes.has(url)) {
    const { grant, id } = input
    if (url === '/photo-progress' && grant !== headers['x-workspace-grant']) throw new Denied()
    const session = grants.get(grant)
    if (!session || session.expires <= Date.now()) {
      revoke(grants, grant)
      throw new Denied()
    }
    if (url === '/network-inventory') {
      if (Object.keys(input).length !== 1) return response.writeHead(400).end()
      const report = networkInventory?.(keys.rpID !== 'localhost')
      if (!report) return response.writeHead(404).end()
      return response.end(JSON.stringify(report))
    }
    if (url.startsWith('/chat')) return chat(url, input, response, session.controller.signal, {
      pages: session.pages, previews: session.previews,
      async read(source, signal) {
        if (!library) return null
        const result = await library.preview(source, signal)
        return result?.type === 'text/plain' && previewDigest(result.content) === source.digest ? result : null
      },
    })
    if (['/containers', '/network-devices', '/route-health', '/gramps', '/genealogy', '/weather', '/cloudflare', '/photos', '/nas', '/spaces', '/tasks', '/planning', '/reading', '/trending',
       '/bluesky', '/calendar', '/inbox', '/library', '/library/preview', '/universe', '/projector', '/homatics', '/indoor-air',
       '/oasis', '/nest', '/google-home', '/home-assistant', '/hdhomerun', '/plex', '/room-presence', '/finance', '/knowledge'].includes(url)) {
      const { signal } = session.controller
      const check = () => {
        if (signal.aborted || session.expires <= Date.now()) throw new Denied()
      }
      const controller = new AbortController()
      response.once('close', () => controller.abort())
      const job = AbortSignal.any([signal, controller.signal])
      let result
      try {
        if (url === '/room-presence') {
          if (input.action !== 'watch' || Object.keys(input).length !== 2) return response.writeHead(400).end()
          const remote = keys.rpID !== 'localhost'
          if (!roomPresence?.available(remote)) return response.writeHead(404).end()
          // One live view per tab grant. Reopening cannot leave an old feed
          // behind. Streaming never renews an idle session.
          session.presence?.abort()
          session.presence = controller
          response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
          response.flushHeaders()
          try {
            await roomPresence(job, remote, frame => !job.aborted && session.expires > Date.now()
              && response.write(JSON.stringify(frame) + '\n'))
          } finally {
            if (session.presence === controller) delete session.presence
            response.end()
          }
          return
        }
        if (url === '/indoor-air') {
          if (!airthings) return response.writeHead(404).end()
          if (Object.keys(input).length !== (input.view === 'latest' ? 2 : 1)) return response.writeHead(400).end()
          const history = await airthings(input.view)
          check()
          return response.writeHead(200).end(JSON.stringify(history))
        }
        if (url === '/oasis' || url === '/nest' || url === '/google-home') {
          const source = url === '/oasis' ? oasis : url === '/nest' ? nest : googleHome
          if (!source) return response.writeHead(404).end()
          const reply = await source(input, job)
          check()
          return response.writeHead(reply.status).end(JSON.stringify(reply.result))
        }
        if (url === '/projector' || url === '/homatics') {
          const remote = url === '/projector' ? projector : homatics
          if (!remote) return response.writeHead(404).end()
          if (url === '/homatics' && input.action === 'traffic') {
            if (Object.keys(input).length !== 2) return response.writeHead(400).end()
            if (!networkDevices?.lan?.wifi || !remote.traffic) return response.writeHead(404).end()
            const sample = await remote.traffic(networkDevices.lan, job)
            check()
            return response.writeHead(200).end(JSON.stringify(sample))
          }
          const reply = await remote(input, job, (number, station) =>
            checkChannel(hdHomeRun, job, keys.rpID !== 'localhost', number, station))
          check()
          return response.writeHead(reply.status).end(JSON.stringify(reply.result))
        }
        if (url === '/universe') {
          const ids = []
          if (input.action === 'file' || input.action === 'reset-file') ids.push(input.id)
          if (input.action === 'file' && Array.isArray(input.display?.relations)) {
            for (const edge of input.display.relations) ids.push(edge?.to)
          }
          const cover = input.action === 'project' && input.display?.cover
          if (cover) {
            const item = library?.resolve?.(cover)?.item
            if (!session.pages.has(input.alias) || item?.alias !== input.alias || item.kind !== 'image'
                || item.type === 'image/svg+xml' || item.tooLarge) return response.writeHead(400).end()
            if (!await library.preview({ id: cover, thumbnail: true }, job)) {
              check()
              return response.writeHead(400).end()
            }
            ids.push(cover)
          }
          if (ids.length && !await library?.verify?.(ids, job)) {
            check()
            return response.writeHead(409).end()
          }
          check()
          if (job.aborted) return
          const reply = universe(directory, input, new Set(session.pages.keys()), library)
          // Label the exact in-memory inventory used to resolve the response.
          // Reading this stamp neither starts a scan nor extends its lifetime.
          if (reply.status === 200) response.setHeader('X-Library-Checked', library?.checked?.() ?? 0)
          return response.writeHead(reply.status).end(JSON.stringify(reply.result))
        }
        if (url === '/tasks' || url === '/planning') {
          if (url === '/tasks' && !tasks) return response.writeHead(404).end()
          const reply = url === '/planning' ? planning(directory, input, session) : await tasks(input, session, job)
          check()
          return response.writeHead(reply.status).end(JSON.stringify(reply.result))
        } else if (url === '/reading') result = await reading?.(input.action, session)
        else if (url === '/trending') {
          if (input.action !== 'load' || Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await trending?.(input.action)
        } else if (url === '/bluesky') {
          if (!['list', 'refresh'].includes(input.action)) return response.writeHead(400).end()
          if (![undefined, 'following', 'discover'].includes(input.feed)) return response.writeHead(400).end()
          result = await bluesky?.(input.action, input.feed)
        } else if (url === '/calendar') {
          if (input.action !== 'load') return response.writeHead(400).end()
          result = await calendar?.(job)
        } else if (url === '/inbox') {
          if (input.action !== 'load' || Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await mailbox?.(job)
        } else if (url === '/home-assistant') {
          const remote = keys.rpID !== 'localhost'
          const homeWifi = remote && input.homeWifi === true
          if (input.action !== 'status' || Object.keys(input).length !== (homeWifi ? 3 : 2)) return response.writeHead(400).end()
          // The loopback Serve backend receives one client address from
          // Tailscale. Never take a peer IP from the browser request body.
          const client = remote && request.socket.remoteAddress === '127.0.0.1'
            && headers['x-forwarded-proto'] === 'https' ? headers['x-forwarded-for'] : undefined
          result = await homeAssistant?.(job, remote, homeWifi, client)
        } else if (url === '/hdhomerun') {
          if (!['status', 'lineup'].includes(input.action) || Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await hdHomeRun?.(job, keys.rpID !== 'localhost', input.action)
        } else if (url === '/plex') {
          if (input.action !== 'schedule' || Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await plex?.(job, keys.rpID !== 'localhost')
        } else if (url === '/knowledge') {
          if (input.action !== 'load' || Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await knowledge?.(job, keys.rpID !== 'localhost')
        } else if (url === '/finance') {
          const { month, span = 1 } = input
          if (Object.keys(input).some(key => !['grant', 'month', 'span'].includes(key))
            || !Number.isInteger(month) || month < 0 || ![1, 2].includes(span) || month + span > 12) {
            return response.writeHead(400).end()
          }
          result = await finance?.(month, job, span, keys.rpID !== 'localhost')
        } else if (url === '/genealogy') {
          const query = genealogyRequest(input)
          if (!query) return response.writeHead(400).end()
          result = await genealogy?.(query, job)
        } else if (url === '/weather') {
          if (Object.keys(input).length !== 1) return response.writeHead(400).end()
          result = await weather?.()
        } else if (url === '/gramps') {
          if (Object.keys(input).length !== 1) return response.writeHead(400).end()
          result = await gramps?.(job)
          // Loopback in a remote browser points at that device. Share the
          // service check, but keep the standalone app link on the host Mac.
          if (result && keys.rpID !== 'localhost') result = { available: true }
        } else if (url === '/containers') result = await containers()
        else if (url === '/network-devices' && ['internet', 'lan'].includes(input.action)) {
          if (Object.keys(input).length !== 2) return response.writeHead(400).end()
          result = await networkDevices?.[input.action]?.()
        } else if (url === '/network-devices' || url === '/route-health') {
          if (Object.keys(input).length !== 1) return response.writeHead(400).end()
          result = url === '/network-devices' ? await networkDevices?.(keys.rpID !== 'localhost') : await routeHealth?.()
        } else if (url === '/cloudflare') result = await cloudflare?.(input, job)
        else if (url === '/photos' || url === '/nas') result = await photos?.request(input, session, job, url === '/nas')
        else if (url === '/spaces') result = await spaces?.(input, session, job)
        else if (url === '/library' && input.view === 'images') {
          const aliases = new Set(session.pages.keys())
          result = library?.images?.(input, aliases, reviewLinks(directory, aliases, library))
        } else if (url === '/library' && input.view === 'locations') {
          // A lookup can use only the current inventory. Never fall through
          // to list(), which can start a walk on a cold or expired index.
          const aliases = new Set(session.pages.keys())
          const state = locationLinks(directory, aliases, library)
          result = library?.locations?.(input, state, aliases)
          if (result?.checked) result.revision = state?.revision ?? null
        } else if (url === '/library') result = await library?.list(input)
        else result = await library?.preview(input, job, signal)
      } catch (error) {
        if (response.headersSent) return response.destroy()
        check()
        if (url === '/finance' && error instanceof FinanceRateLimit) return response.writeHead(429).end()
        return response.writeHead(503).end()
      }
      check()
      if (!result) return response.writeHead(404).end()
      if (url === '/library' && Number.isSafeInteger(result.checked)) response.setHeader('X-Library-Checked', result.checked)
      if (url === '/nas' && result.type === 'application/octet-stream') {
        return response.writeHead(200, { 'Content-Type': result.type, 'Content-Disposition': 'attachment' }).end(result.content)
      }
      if (url === '/photos' || url === '/nas') {
        if (result.type === 'image/jpeg') return response.writeHead(200, { 'Content-Type': result.type }).end(result.content)
        if (result.error === 'invalid') return response.writeHead(400).end()
      }
      if (url === '/spaces' && input.action === 'attachment' && Buffer.isBuffer(result.content)) {
        return response.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(result.content)
      }
      if (url === '/library/preview') {
        if (result.sha256 && input.thumbnail && input.review === true) response.setHeader('X-Image-SHA256', result.sha256)
        if (result.type === 'text/plain') {
          const token = randomBytes(18).toString('base64url')
          if (session.previews.size >= 64) session.previews.delete(session.previews.keys().next().value)
          session.previews.set(token, {
            id, page: input.page ?? 1, pdfText: input.pdfText === true, digest: previewDigest(result.content),
          })
          response.setHeader('X-Text-Preview', token)
        }
        return response.writeHead(200, { 'Content-Type': result.type, 'X-Page-Count': result.pages }).end(result.content)
      }
      return response.end(JSON.stringify(result))
    }
    if (url === '/photo-progress') {
      const { status, result } = reviewProgress(directory, input, session.pages)
      return response.writeHead(status).end(JSON.stringify(result))
    }
    if (url === '/preferences') {
      const { status, settings } = updatePreferences(directory, input, session.pages)
      if (status === 200 && input.action === 'nas') photos?.changed()
      return response.writeHead(status).end(JSON.stringify(settings))
    }
    if (url === '/close') revoke(grants, grant)
    if (url === '/lock') {
      if (session.browser) {
        browsers.forget(session.browser)
        for (const [token, tab] of grants) if (tab.browser === session.browser) revoke(grants, token)
      } else revoke(grants, grant)
    }
    if (url === '/lock-all') {
      for (const listener of listeners) {
        if (listener.directory !== directory) continue
        listener.browsers.forget()
        for (const token of listener.grants.keys()) revoke(listener.grants, token)
      }
    }
    if (url === '/active') renew(grants, grant)
    // Let scheduled session checks retire stale results across tabs.
    // Neither check starts a scan, retains an inventory or contacts DSM.
    if (url === '/active' || url === '/check') {
      if (input.aura === true && networkDevices?.aura?.(keys.rpID !== 'localhost')) response.setHeader('X-Aura-Available', '1')
      if (library?.checked) response.setHeader('X-Library-Checked', library.checked() ?? 0)
      if (library?.checked && input.review === true) response.setHeader('X-Review-Links', mapRevision(directory) ?? 'unavailable')
      if (photos?.connection) response.setHeader('X-Photos-Connection', photos.connection(session) ?? '')
    }
    if (url !== '/preview') return response.writeHead(204).end()
    const asset = study?.assets.get(id) ?? artwork.images.get(id) ?? await readPreview(id)
    if (session.controller.signal.aborted || session.expires <= Date.now()) throw new Denied()
    if (!asset) return response.writeHead(404).end()
    if (asset.compressed) response.setHeader('Content-Encoding', 'gzip')
    return response.writeHead(200, { 'Content-Type': asset.type }).end(asset.content)
  }
  if (url === '/auth/begin') {
    if (input.action === 'resume') return response.end(JSON.stringify(browsers.begin(input.id)))
    return response.end(JSON.stringify(await keys.begin(input.action, input.setup)))
  }
  let browser
  if (input.action === 'resume') {
    browser = browsers.finish(input)
  } else {
    const state = await keys.finish(input.challenge, input.credential)
    if (state !== 'unlocked') return response.end(JSON.stringify({ registered: true }))
    if (input.remember) browser = browsers.remember(input.remember)
  }
  // The snapshot is returned once. Each origin has its own bounded grant map.
  const snapshot = catalog()
  snapshot.photoSample = photoSample
  Object.assign(snapshot.places.house, artwork.house)
  if (study) snapshot.places.house.model = study.model
  snapshot.places.cabin.views = artwork.views
  if (containers) {
    // The engine inventory remains accessible even when there are no
    // currently supported registry claims about individual projects.
    let item = snapshot.connections.find(item => item.id === 'docker')
    if (!item) {
      item = { id: 'docker', kind: 'operation', name: 'Docker', entries: [] }
      snapshot.connections.unshift(item)
    }
    item.inventory = true
  }
  const grant = randomBytes(32).toString('base64url')
  if (grants.size >= 32) revoke(grants, grants.keys().next().value)
  const pages = new Map()
  for (const project of snapshot.projects) {
    project.chatText = projectPage(project)
    pages.set(project.alias, project.chatText)
  }
  // Project settings are available before any Mac index exists. Resolve
  // private file associations only once the tab has a current file listing.
  snapshot.universe = universe(directory, { action: 'list' }, new Set(pages.keys())).result ?? null
  // A signed browser challenge and a passkey assertion grant the same access.
  // Each tab still gets its own revocable token, preview history and task list.
  grants.set(grant, { controller: new AbortController(), pages, previews: new Map(), browser })
  renew(grants, grant)
  response.end(JSON.stringify({ ...snapshot, settings: preferences(directory), grant, idle, remembered: !!browser,
    networkInventory: networkInventory?.(keys.rpID !== 'localhost')?.summary,
    macFiles: !!library, networkDevices: !!networkDevices, routeHealth: !!routeHealth, cloudflare: !!cloudflare, photos: !!photos, spaces: !!spaces,
    tasks: !!tasks, calendar: !!calendar, gramps: !!gramps,
    finance: finance?.available?.(keys.rpID !== 'localhost') ?? !!finance,
    knowledge: knowledge?.available?.(keys.rpID !== 'localhost') ?? !!knowledge,
    projector: projector ? { wake: projector.wake, tour: projector.tour, winter: projector.winter } : undefined,
    homatics: homatics ? { traffic: !!networkDevices?.lan?.wifi } : undefined,
    airthings: airthings ? true : undefined,
    aura: networkDevices?.aura?.(keys.rpID !== 'localhost') || undefined,
    oasis: oasis?.available() ? true : undefined,
    nest: nest?.available() ? true : undefined,
    googleHome: googleHome?.devices(),
    homeAssistant: homeAssistant?.available(keys.rpID !== 'localhost') || undefined,
    roomPresence: roomPresence?.available(keys.rpID !== 'localhost') || undefined,
    hdHomeRun: hdHomeRun?.available(keys.rpID !== 'localhost') || undefined,
    plex: plex?.available(keys.rpID !== 'localhost') || undefined,
    genealogy: !!genealogy, genealogyKeychain: !!genealogy?.supportsKeychain,
    verifiedTree: genealogy || gramps ? verifiedTree : undefined, weather: !!weather,
    bluesky: !!bluesky, reading: !!reading, trending: !!trending, mailbox: !!mailbox, blueskyLinks, suggestions,
    verified: true })) // Compatibility for tabs running the previous dashboard during a restart.
}

function tailnetOrigin(name) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(name)) {
    throw new Error('Supply the full MagicDNS name of this Mac, without a scheme, port or trailing dot.')
  }
  return `https://${name}:8765`
}

export async function start(directory, port = 8765, { tailnet, redirectTo, artworkDirectory,
  chat = localChat, reading = readingSource(), ...sources } = {}) {
  if (tailnet && redirectTo) throw new Error('Only the local listener can redirect a shortcut.')
  const external = tailnet && tailnetOrigin(tailnet)
  const redirect = redirectTo && tailnetOrigin(redirectTo)
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const origin = external || `http://localhost:${server.address().port}`
  const host = new URL(origin).host
  const shortcut = redirect && { host: `matterkeep:${server.address().port}`, origin: redirect }
  try {
    // Keep localhost and the HTTPS relying party independent. Never derive
    // the trusted origin or credential directory from a request header.
    const keys = new Passkeys(tailnet ? join(directory, tailnet) : directory, origin)
    const grants = new Map()
    // Both signed-in dashboards use the same configured sources. Each
    // listener owns its authentication state, even when a device is shared.
    const workspace = { ...sources, chat, reading, artwork: placeArtwork(artworkDirectory),
      keys, browsers: new TrustedBrowsers(keys), host, shortcut, grants, directory }
    listeners.add(workspace)
    server.once('close', () => {
      listeners.delete(workspace)
      for (const token of grants.keys()) revoke(grants, token)
      keys.db.close()
    })
    server.on('request', (request, response) => {
      serve(request, response, workspace).catch(error => {
        const denied = error instanceof Denied
        if (!denied) console.error('Workspace request failed:', error.code ?? error.name)
        if (response.headersSent) return response.destroy()
        response.writeHead(denied ? 403 : 500).end()
      })
    })
    return { server, origin }
  } catch (error) {
    server.close()
    throw error
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.umask(0o077)
  const directory = join(homedir(), 'Library/Application Support/Inner Sanctum')
  const [, , flag, name] = process.argv
  if (flag && (flag !== '--tailscale' || !name || process.argv.length !== 4)) {
    throw new Error('Usage: node workspace/server.mjs [--tailscale <full-magicdns-name>]')
  }
  const sources = { artworkDirectory: join(homedir(), 'Library/Application Support/Inner Sanctum Artwork'),
    study: houseStudy(join(directory, 'House Studies', 'Home 1.6', 'Artwork')),
    projector: projectorSource(), homatics: homaticsSource(), airthings: airthingsSource(), oasis: oasisSource(directory),
    nest: nestSource(directory), googleHome: googleHomeSource(directory), homeAssistant: homeAssistantSource(directory),
    hdHomeRun: hdHomeRunSource(directory), plex: plexSource(directory), roomPresence: roomPresenceSource(directory),
    finance: dashboardFinance(directory, name), knowledge: knowledgeSource(directory),
    gramps: grampsStatus, genealogy: genealogySource({ directory }), weather: weatherSource(),
    library: createLibrary(), containers: containerSource(), cloudflare: cloudflareSource(),
    networkDevices: process.env.INNER_SANCTUM_NETWORK_DEVICES === '1' ? networkDeviceSource(undefined, auraFrame(directory)) : undefined,
    networkInventory: networkInventorySource(join(homedir(), 'Library/Application Support/Studio Readiness.noindex')),
    routeHealth: process.env.INNER_SANCTUM_GATUS === '1' ? routeHealthSource() : undefined,
    photos: synologySource(directory, { file: join(import.meta.dirname, '.env') }), spaces: spacesSource(),
    tasks: taskSource(directory), reading: readingSource(), bluesky: blueskySource(), calendar: calendarSource(),
    mailbox: mailboxSource(), trending: trendingSource() }
  if (name) {
    const proxy = await start(directory, 18765, { tailnet: name, ...sources })
    console.log(`Loopback backend for ${proxy.origin}/ ready on 127.0.0.1:18765.`)
  }
  const { origin, server } = await start(directory, 8765, { redirectTo: name, ...sources })
  sources.airthings?.start()
  server.once('close', () => sources.airthings?.stop())
  console.log(`Inner Sanctum is listening at ${origin}/ on this Mac only.`)
}
