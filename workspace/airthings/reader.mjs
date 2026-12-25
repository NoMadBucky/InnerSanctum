import { execFile } from 'node:child_process'
import { lstatSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { privateJSON } from '../preferences.mjs'

export const directory = join(homedir(), 'Library/Application Support/Inner Sanctum Airthings')
export const bundle = join(directory, 'Inner Sanctum Air.app')
const run = promisify(execFile)

export function binding(folder = directory) {
  const config = privateJSON(folder, 'device.json', null, 1024)
  if (typeof config?.binding === 'string' && /^[a-f0-9]{64}$/.test(config.binding)) return config.binding
}

// Wave Plus Current Sensor Values, version 1. Some firmware omits the two
// reserved trailing words. Never turn an unavailable reading into a zero.
// https://github.com/Airthings/waveplus-reader
export function decode(frame) {
  if (typeof frame !== 'string' || frame.length > 28) return
  const bytes = Buffer.from(frame, 'base64')
  if (bytes.toString('base64') !== frame || ![16, 20].includes(bytes.length) || bytes[0] !== 1) return
  function word(offset, min = 0, max = 16383, divisor = 1) {
    const n = bytes.readUInt16LE(offset)
    return n >= min && n <= max ? n / divisor : null
  }
  const values = {
    radon: word(4), radonLong: word(6), co2: word(12, 1), voc: word(14),
    temperature: word(8, 0, 6000, 100), humidity: bytes[1] <= 200 ? bytes[1] / 2 : null,
    pressure: word(10, 15000, 60000, 50),
  }
  if (Object.values(values).some(Number.isFinite)) return values
}

// Run the exact installed application via Launch Services, so permission
// belongs to it. The session ID and the monitor ID never enter argv.
export async function readWave(setup = false) {
  for (const path of [directory, bundle]) {
    const info = lstatSync(path)
    if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077)) throw new Error('Check reader permissions')
  }
  if (!setup && !binding()) throw new Error('Check the monitor binding')
  const temp = mkdtempSync(join(directory, '.read-'))
  try {
    const file = join(temp, 'result')
    writeFileSync(file, '', { mode: 0o600, flag: 'wx' })
    const options = setup ? [] : ['-g', '--stdin', join(directory, 'device.json')]
    await run('/usr/bin/open', ['-W', '-n', ...options, '--stdout', file, bundle, '--args', setup ? 'setup' : 'read'],
      { timeout: setup ? 190_000 : 32_000, maxBuffer: 4096 })
    const result = privateJSON(temp, 'result', null, 1024)
    if (['permission', 'bluetooth', 'missing', 'timeout', 'ambiguous', 'cancelled', 'connection',
      'service', 'format', 'binding'].includes(result?.error)) return { error: result.error }
    const values = decode(result?.frame)
    if (!values || typeof result?.binding !== 'string' || !/^[0-9a-f]{64}$/.test(result.binding)) return { error: 'format' }
    return { binding: result.binding, values }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
