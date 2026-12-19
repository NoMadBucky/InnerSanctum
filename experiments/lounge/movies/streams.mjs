import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const base = '/video/:/transcode/universal/'
const mime = 'application/vnd.apple.mpegurl'
const unavailable = () => new Error('Stream unavailable')

// Serve only the simple, unencrypted MPEG-TS playlists we request from Plex.
// Rebuild the tags rather than forwarding arbitrary text, keys or URIs. The
// browser sees local paths; it cannot specify a Plex path or session.
function playlist(text, path, stream) {
  const lines = text.trim().split(/\r?\n/)
  if (lines[0] !== '#EXTM3U' || lines.length > 20_000) throw unavailable()
  return lines.map(line => {
    if (/^#EXT-X-STREAM-INF:/.test(line)) {
      const rate = line.match(/\bBANDWIDTH=(\d+)/)?.[1]
      if (!rate) throw unavailable()
      return `#EXT-X-STREAM-INF:BANDWIDTH=${rate}`
    }
    if (line.startsWith('#EXTINF:')) {
      const duration = line.match(/^#EXTINF:(\d+(?:\.\d+)?),/)?.[1]
      if (!duration) throw unavailable()
      return `#EXTINF:${duration},`
    }
    if (!line || line === '#EXTM3U' || /^#EXT-X-(?:VERSION|TARGETDURATION|MEDIA-SEQUENCE):\d+$/.test(line) ||
        /^#EXT-X-(?:PLAYLIST-TYPE:(?:VOD|EVENT)|ENDLIST|DISCONTINUITY|INDEPENDENT-SEGMENTS)$/.test(line)) return line
    if (line.startsWith('#')) {
      if (line.includes('URI=')) throw unavailable()
      return ''
    }
    const url = new URL(line, `http://localhost${path}`)
    const prefix = `${base}session/${stream.id}/`
    if (url.origin !== 'http://localhost' || !url.pathname.startsWith(prefix) ||
        !/^[\w-]+\/(?:index\.m3u8|\d+\.ts)$/.test(url.pathname.slice(prefix.length))) throw unavailable()
    const resource = url.pathname.slice(prefix.length)
    stream.paths.set(resource, url.pathname)
    return `/stream/${stream.movie}/${stream.part}/${resource}`
  }).join('\n') + '\n'
}

// At most one short-lived conversion per playback pass. All routes run after
// the hub's live Crew check, including requests from native HLS players.
export function mountStreams(app, read, metadata, findPart) {
  const active = new Map()

  function stop(viewer) {
    const stream = active.get(viewer)
    if (!stream) return
    active.delete(viewer)
    clearTimeout(stream.timer)
    read(`${base}stop?session=${stream.id}`, stream.headers)
      .then(response => response.body?.cancel()).catch(() => {})
  }

  app.get('/stream/:id/:part/start.m3u8', async (req, res) => {
    const { mediaIndex, partIndex } = await findPart(req.params)
    if (req.method === 'HEAD') return res.type(mime).end()
    const { id, part } = req.params
    const session = randomUUID()
    const query = new URLSearchParams({
      path: `/library/metadata/${id}`, mediaIndex, partIndex, session, transcodeSessionId: session,
      protocol: 'hls', context: 'streaming', location: 'wan', directPlay: 0, directStream: 1,
      audioChannelCount: 2, videoResolution: '1920x1080', videoBitrate: 4000, secondsPerSegment: 6,
    })
    const headers = {
      'X-Plex-Session-Identifier': session, 'X-Plex-Client-Profile-Name': 'Generic',
      'X-Plex-Client-Profile-Extra': 'add-transcode-target(type=videoProfile&context=streaming&protocol=hls&container=mpegts&videoCodec=h264&audioCodec=aac&replace=true)',
    }
    const decision = await metadata(`${base}decision?${query}`, headers)
    if (!/^1\d{3}$/.test(decision.generalDecisionCode)) throw unavailable()
    const { viewer } = req
    stop(viewer)
    const stream = { id: session, movie: id, part, paths: new Map(), headers }
    stream.timer = setTimeout(() => stop(viewer), 120_000).unref()
    active.set(viewer, stream)
    const response = await read(`${base}start.m3u8?${query}`, headers)
    if (!response.ok) throw unavailable()
    res.type(mime).send(playlist(await response.text(), `${base}start.m3u8`, stream))
  })

  app.get('/stream/:id/:part/:track/:file', async (req, res) => {
    const { id, part, track, file } = req.params
    const stream = active.get(req.viewer)
    if (!stream || stream.movie !== id || stream.part !== part) throw unavailable()
    const path = stream.paths.get(`${track}/${file}`)
    if (!path) throw unavailable()
    stream.timer.refresh()
    const response = await read(path, stream.headers, AbortSignal.timeout(30_000))
    if (!response.ok) throw unavailable()
    if (path.endsWith('.m3u8')) return res.type(mime).send(playlist(await response.text(), path, stream))
    res.type('video/mp2t')
    await pipeline(Readable.fromWeb(response.body), res)
  })
}
