import { createHash, randomBytes } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createServer as createLocalServer, isIPv4 } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

// Only these two renders. No paths, titles, addresses, port numbers or
// URLs for this action come from the browser.
export const movies = {
  summer: {
    title: 'SimLake · Drone lake tour', duration: 168,
    path: join(homedir(), 'Movies/Private/SimLake - Drone Lake Tour.mp4'),
    hash: '24af78a93f5fdb6550a38cc88d6ae423cc58380a859d4b34ec17d5f4f8109ae0',
  },
  winter: {
    title: 'SimLake · Winter holiday', duration: 120,
    path: join(homedir(), 'Movies/Private/SimLake - Winter Holiday.mp4'),
    hash: 'f8258923238abbffb7fddd0c7b59aa64b56aab187a12c703bba7870cadcf330f',
  },
}
const lan = ip => isIPv4(ip) && /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)

async function localAddress(host) {
  if (!lan(host)) throw new Error('Expected a paired LAN receiver')
  const socket = createSocket('udp4')
  try {
    // Route selection only; no datagram is sent.
    socket.connect(8009, host)
    await once(socket, 'connect')
    const { address } = socket.address()
    if (!lan(address) || host === address) throw new Error('No local projector interface')
    return address
  } finally { socket.close() }
}

function rangeOf(header, size) {
  if (header === undefined) return [0, size - 1]
  const match = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(header)
  if (!match || (!match[1] && !match[2])) return
  const first = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const last = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (last >= first) return [first, last]
}

async function * blocks(file, first, last) {
  while (first <= last) {
    const buffer = Buffer.allocUnsafe(Math.min(256 * 1024, last - first + 1))
    const { bytesRead } = await file.read(buffer, 0, buffer.length, first)
    if (!bytesRead) throw new Error('Short movie read')
    first += bytesRead
    yield buffer.subarray(0, bytesRead)
  }
}

// The status worker can read the active transfer count across processes
// without a disk log or a second TCP port. See local_movie in controller.py.
function publishUsage(directory, stream) {
  const id = createHash('sha256').update(stream.url).digest('hex').slice(0, 20)
  const path = join(directory, `loop-${id}`)
  if (Buffer.byteLength(path) >= 104) return // macOS sockaddr_un
  const server = createLocalServer(socket => {
    socket.on('error', () => {})
    socket.setTimeout(500, () => socket.destroy())
    socket.end(JSON.stringify(stream.usage))
  })
  server.on('error', () => server.close())
  server.maxConnections = 4
  server.listen(path)
  stream.signal.addEventListener('abort', () => server.close(), { once: true })
}

export async function shareTour(host, signal, { path, hash, address, directory, idle = 240_000 } = movies.summer) {
  address ??= await localAddress(host)
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  const secret = `/${randomBytes(32).toString('base64url')}.mp4`
  let timer, closed = false, sent = 0, authority
  const controller = new AbortController()
  const server = createServer({ headersTimeout: 5000, requestTimeout: 10_000 })
  function close() {
    if (closed) return
    closed = true
    controller.abort()
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
    file.close().catch(() => {})
  }
  function expire(ms) {
    clearTimeout(timer)
    timer = setTimeout(close, ms)
  }
  try {
    const { size, uid, mode, nlink, mtimeMs } = await file.stat()
    if ((mode & constants.S_IFMT) !== constants.S_IFREG || uid !== process.getuid() || mode & 0o077
        || nlink !== 1 || !size || size > 512 * 1024 * 1024) throw new Error('Check the private movie')
    const contents = createHash('sha256')
    for await (const chunk of blocks(file, 0, size - 1)) {
      signal.throwIfAborted()
      contents.update(chunk)
    }
    if (contents.digest('hex') !== hash) throw new Error('Movie changed')
    server.on('connection', socket => {
      if (socket.remoteAddress !== host) socket.destroy()
    })
    server.maxConnections = 8
    server.setTimeout(30_000)
    server.on('request', async (req, res) => {
      try {
        if (req.socket.remoteAddress !== host || req.headers.host !== authority || req.url !== secret ||
            !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return res.writeHead(404).end()
        const current = await file.stat()
        if (current.size !== size || current.mtimeMs !== mtimeMs) return close()
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type')
        res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')
        res.setHeader('Cache-Control', 'private, no-store')
        if (req.method === 'OPTIONS') return res.writeHead(204).end()
        const range = rangeOf(req.headers.range, size)
        if (!range) return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
        const [first, last] = range
        res.setHeader('Content-Type', 'video/mp4')
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Length', last - first + 1)
        if (req.headers.range) res.setHeader('Content-Range', `bytes ${first}-${last}/${size}`)
        res.writeHead(req.headers.range ? 206 : 200)
        if (req.method === 'HEAD') return res.end()
        expire(idle)
        await pipeline(blocks(file, first, last), async function * (chunks) {
          for await (const chunk of chunks) {
            yield chunk
            sent += chunk.length
            if (!closed) timer.refresh()
          }
        }, res)
      } catch { res.destroy() }
    })
    server.listen(0, address)
    await once(server, 'listening')
    signal.throwIfAborted()
    authority = `${address}:${server.address().port}`
    expire(45_000)
    const stream = { close, signal: controller.signal, url: `http://${authority}${secret}`, get usage() { return closed ? null : { sent, size } } }
    if (directory) publishUsage(directory, stream)
    return stream
  } catch (error) {
    close()
    throw error
  }
}
