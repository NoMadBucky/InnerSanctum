import { execFileSync } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { binding, bundle, directory, readWave } from './reader.mjs'

process.umask(0o077)
const contents = join(bundle, 'Contents')
const source = name => join(import.meta.dirname, name)
const config = join(directory, 'device.json')
const action = process.argv[2]
const run = (tool, args) => execFileSync(tool, args, { stdio: ['ignore', 'ignore', 'inherit'], timeout: 120_000 })

function install() {
  mkdirSync(directory, { mode: 0o700 })
  try {
    mkdirSync(join(contents, 'MacOS'), { recursive: true, mode: 0o700 })
    copyFileSync(source('Info.plist'), join(contents, 'Info.plist'))
    run('/usr/bin/swiftc', ['-parse-as-library', '-O', source('Reader.swift'), source('WavePlus.swift'),
      '-o', join(contents, 'MacOS/Air')])
    run('/usr/bin/codesign', ['--sign', '-', '--options', 'runtime', bundle])
    run('/usr/bin/codesign', ['--verify', '--strict', bundle])
  } catch (error) {
    rmSync(directory, { recursive: true })
    throw error
  }
  console.log('Installed the private Inner Sanctum Air reader. Run connect to select the monitor.')
}

async function connect(setup) {
  const key = binding()
  if (setup && readdirSync(directory).some(n => n !== 'Inner Sanctum Air.app')) {
    throw new Error('Existing reader data. Use verify to check the binding.')
  }
  if (!setup && !key) throw new Error('No private Wave Plus binding. Run connect first.')
  run('/usr/bin/codesign', ['--verify', '--strict', bundle])
  const result = await readWave(setup)
  if (result.error) throw new Error(`Wave Plus: ${result.error}. No settings changed.`)
  if (setup) writeFileSync(config, JSON.stringify({ binding: result.binding }), { mode: 0o600, flag: 'wx', flush: true })
  if (binding() !== result.binding || (!setup && result.binding !== key)) throw new Error('Check the monitor binding.')
  console.log('Wave Plus read verified. Available:', Object.keys(result.values).filter(k => result.values[k] !== null).join(', '))
}

function remove() {
  const info = lstatSync(directory)
  const names = ['Inner Sanctum Air.app', 'device.json', 'history.sqlite', 'history.sqlite-journal']
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077)
      || readdirSync(directory).some(n => !names.includes(n))) throw new Error('Check the reader directory before removal.')
  rmSync(directory, { recursive: true })
  console.log('Removed the local reader, binding and history. Bluetooth permission can be revoked in System Settings.')
}

try {
  if (process.argv.length !== 3) throw new Error('Expected one action.')
  if (action === 'install') install()
  else if (action === 'connect' || action === 'verify') await connect(action === 'connect')
  else if (action === 'remove') remove()
  else throw new Error('Usage: node workspace/airthings/setup.mjs install|connect|verify|remove')
} catch (error) {
  console.error(error.code ? `Air reader ${action} failed (${error.code}). Check the local installation.` : error.message)
  process.exitCode = 1
}
