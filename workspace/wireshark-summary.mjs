import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { isIP } from 'node:net'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const tshark = '/Applications/Wireshark.app/Contents/MacOS/tshark'
const maxFrames = 50_000
const fields = ['frame.time_epoch', 'frame.len', 'ip.src', 'ip.dst', 'ipv6.src', 'ipv6.dst',
  'tcp.flags.reset', 'tcp.analysis.retransmission', 'tcp.analysis.fast_retransmission', 'tcp.analysis.spurious_retransmission']

export function summarizeFrames(text, device) {
  if (device !== undefined && !isIP(device)) throw new Error('Expected a device IP address.')
  const usage = device ? { device, sent: 0, received: 0, packets: 0 } : null
  let frames = 0
  let bytes = 0
  let resets = 0
  let retransmissions = 0
  let first = Infinity
  let last = -Infinity
  const pairs = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    const columns = line.split('\t')
    const [epoch, length, ipv4Source, ipv4Destination, ipv6Source, ipv6Destination, reset, ...retransmission] = columns
    const timestamp = Number(epoch) * 1000
    const size = Number(length)
    if (columns.length !== fields.length || !epoch || !length || !Number.isFinite(timestamp)
        || Math.abs(timestamp) > 8.64e15 || !Number.isSafeInteger(size) || size < 0) {
      throw new Error('Unexpected packet metadata.')
    }
    if (++frames > maxFrames) throw new Error('This capture exceeds 50,000 packets. Use a shorter capture.')
    bytes += size
    first = Math.min(first, timestamp)
    last = Math.max(last, timestamp)
    if (reset === '1') resets++
    if (retransmission.includes('1')) retransmissions++

    const [source, destination] = ipv4Source && ipv4Destination
      ? [ipv4Source, ipv4Destination] : [ipv6Source, ipv6Destination]
    if (!isIP(source) || !isIP(destination)) continue
    if (usage) {
      if (source === device) usage.sent += size
      if (destination === device) usage.received += size
      if (source === device || destination === device) usage.packets++
      continue
    }
    const [a, b] = [source, destination].sort()
    const key = `${a} ${b}`
    const pair = pairs.get(key) ?? { a, b, frames: 0, bytes: 0 }
    pair.frames++
    pair.bytes += size
    pairs.set(key, pair)
  }
  const durationMs = frames ? Math.round(last - first) : 0
  if (usage) return { version: 1, durationMs, ...usage }
  return { version: 1, frames, bytes, durationMs, resets, retransmissions,
    pairs: [...pairs.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 20) }
}

async function summarizeCapture(path, device) {
  if (!path || !['.pcap', '.pcapng'].includes(extname(path).toLowerCase())) {
    throw new Error('Usage: node workspace/wireshark-summary.mjs capture.pcapng')
  }
  const absolute = resolve(path)
  const file = await stat(absolute).catch(() => null)
  if (!file?.isFile() || !file.size || file.size > 32 * 1024 * 1024) {
    throw new Error('Choose a nonempty capture file up to 32 MiB.')
  }
  let output
  try {
    // Only offline input and the listed metadata fields. Do not resolve addresses.
    output = await promisify(execFile)(tshark, ['-n', '-r', absolute, '-c', String(maxFrames + 1),
      '-T', 'fields', '-E', 'occurrence=f', ...fields.flatMap(field => ['-e', field])],
    { timeout: 15_000, maxBuffer: 16 * 1024 * 1024 })
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Install Wireshark.app in /Applications first.')
    throw new Error('TShark could not read the capture within the analysis limits.')
  }
  return summarizeFrames(output.stdout, device)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const [, , path, flag, device] = process.argv
    if (process.argv.length > 3 && (flag !== '--device' || !isIP(device) || process.argv.length !== 5)) {
      throw new Error('Usage: node workspace/wireshark-summary.mjs capture.pcapng [--device IP]')
    }
    const summary = await summarizeCapture(path, device)
    console.log(JSON.stringify(summary, null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
