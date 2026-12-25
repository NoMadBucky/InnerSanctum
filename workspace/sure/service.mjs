// Operator code only. The dashboard never runs Docker or loads these keys.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pinnedReader } from '../finance.mjs'
import { privateFile, privateJSON, savePrivateJSON } from '../preferences.mjs'

const root = import.meta.dirname
const uid = process.getuid()
const projectName = 'innersanctum-finance'
const marker = 'local.innersanctum.finance'
const scratch = /^is-finance-(?:test|restore)-[a-f0-9]{16}$/
const docker = '/usr/local/bin/docker'
const socket = ['--host', `unix://${homedir()}/.docker/run/docker.sock`]
const environment = { HOME: homedir(), PATH: '/usr/bin:/bin:/usr/local/bin' }
const storage = ['database', 'uploads', 'queue']
const components = ['db', 'redis', 'web', 'worker', 'gateway']
const sizes = { FINANCE_DB: 32, FINANCE_SECRET: 64, FINANCE_PRIMARY: 32, FINANCE_DETERMINISTIC: 32, FINANCE_SALT: 32 }
const random = size => randomBytes(size).toString('hex')
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export class OperatorError extends Error {}
export function ensure(condition, message) {
  if (!condition) throw new OperatorError(message)
}

export function privateDirectory(path) {
  const entry = lstatSync(path)
  ensure(entry.isDirectory() && entry.uid === uid && !(entry.mode & 0o077) && realpathSync(path) === path,
    'Expected a private, owner-controlled directory (0700) without symlinks.')
  return path
}

export function protectedBytes(directory, name, limit = 24_576) {
  const data = privateFile(privateDirectory(directory), name, limit)
  ensure(data?.length, `Check the protected ${name} file.`)
  return data
}

export function localTarget() {
  const base = join(homedir(), 'Library/Application Support')
  return { project: projectName, directory: join(base, 'Inner Sanctum Finance'), workspace: join(base, 'Inner Sanctum') }
}

export function testTarget(base, kind = 'test') {
  ensure(['test', 'restore'].includes(kind), 'Unknown rehearsal.')
  return { project: `is-finance-${kind}-${random(8)}`, directory: join(base, 'service'), workspace: join(base, 'dashboard') }
}

export function validState(state) {
  return state?.version === 1 && typeof state.id === 'string' && /^[a-f0-9]{32}$/.test(state.id) &&
    typeof state.zone === 'string' && /^[A-Za-z_+-]+(?:\/[A-Za-z_0-9+-]+)*$/.test(state.zone) &&
    ['initializing', 'restoring', 'ready'].includes(state.phase) &&
    Object.keys(state.keys ?? {}).length === Object.keys(sizes).length &&
    Object.entries(sizes).every(([key, bytes]) => typeof state.keys[key] === 'string' &&
      state.keys[key].length === bytes * 2 && /^[a-f0-9]+$/.test(state.keys[key]))
}

// Never surface Docker stderr, Rails exceptions, credential material or a
// serialized child_process error. The failure names only the attempted step.
function run(command, args, step, { env = environment, input, timeout = 180_000 } = {}) {
  const result = spawnSync(command, args, { env, input, timeout, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })
  ensure(result.status === 0 && !result.error, `Unable to ${step}.`)
  return result.stdout.trim()
}

const engine = (...args) => run(docker, [...socket, ...args], 'check the local Docker Desktop engine')
const rows = text => text ? text.split('\n') : []
const inventory = project => rows(engine('ps', '-a', '--filter', `label=com.docker.compose.project=${project}`,
  '--format', `{{.ID}} {{.Label "${marker}"}} {{.Label "com.docker.compose.service"}}`))
const volumes = project => storage.map(name => `${project}_${name}`)

export function checkVacant({ project, directory }) {
  ensure(project === projectName || scratch.test(project), 'Unrecognized Finance project.')
  ensure(!existsSync(directory), 'Finance state already exists. Check the existing installation before continuing.')
  const names = rows(engine('volume', 'ls', '--format', '{{.Name}}'))
  const networks = rows(engine('network', 'ls', '--format', '{{.Name}}'))
  ensure(!inventory(project).length && !volumes(project).some(name => names.includes(name)) &&
    !networks.some(name => [project + '_default', project + '_loopback'].includes(name)),
  'Existing Docker resources found. Nothing will be adopted or replaced.')
  for (const image of readFileSync(join(root, 'persistent.yaml'), 'utf8').matchAll(/^\s+image: (\S+)$/gm)) {
    run(docker, [...socket, 'image', 'inspect', '--format', '{{.Id}}', image[1]], 'find all four pinned images locally')
  }
}

export async function checkPorts(ports = [3077, 3078]) {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const probe = createServer(socket => socket.destroy())
      probe.once('error', () => reject(new OperatorError(`Loopback port ${port} is unavailable. Nothing was replaced.`)))
      probe.listen(port, '127.0.0.1', () => probe.close(resolve))
    })
  }
}

export function createGateway(directory) {
  mkdirSync(directory, { mode: 0o700 })
  writeFileSync(join(directory, 'nginx.conf'), readFileSync(join(root, 'gateway.conf')), { mode: 0o600, flag: 'wx' })
  run('/usr/bin/openssl', ['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-sha256', '-days', '1825',
    '-config', join(root, 'reader.cnf'), '-keyout', join(directory, 'reader.key'), '-out', join(directory, 'reader.crt')],
  'create the local reader certificate')
  chmodSync(join(directory, 'reader.crt'), 0o600)
  chmodSync(join(directory, 'reader.key'), 0o600)
  protectedBytes(directory, 'reader.key')
  pinnedReader(protectedBytes(directory, 'reader.crt').toString())
}

export function provision(target, archived) {
  checkVacant(target)
  ensure(!archived || validState(archived), 'Invalid recovery settings.')
  const { directory, project } = target
  const state = { version: 1, id: random(16), phase: archived ? 'restoring' : 'initializing',
    zone: archived?.zone ?? zone(), keys: archived?.keys ??
      Object.fromEntries(Object.entries(sizes).map(([key, size]) => [key, random(size)])) }
  ensure(validState(state), 'Check the Mac time zone.')
  mkdirSync(directory, { mode: 0o700 })
  savePrivateJSON(privateDirectory(directory), 'instance.json', state)
  createGateway(join(directory, 'gateway'))
  for (const name of volumes(project)) engine('volume', 'create', '--label', `${marker}=${state.id}`, name)
  return service(target, state)
}

export function identity(target, incomplete = false) {
  const state = privateJSON(privateDirectory(target.directory), 'instance.json')
  ensure(validState(state) && (incomplete || state.phase === 'ready'), 'Check Finance installation state before starting.')
  const certificate = () => protectedBytes(join(target.directory, 'gateway'), 'reader.crt').toString()
  return { target, state, certificate }
}

export function loadService(target, { incomplete = false } = {}) {
  return service(target, identity(target, incomplete).state)
}

function service(target, state) {
  const { directory, project } = target
  const temporary = scratch.test(project)
  ensure(project === projectName || temporary, 'Unrecognized Finance project.')
  const gateway = join(directory, 'gateway')
  const env = { ...environment, ...state.keys, FINANCE_PROJECT: project, FINANCE_INSTANCE: state.id,
    FINANCE_GATEWAY: gateway, FINANCE_EDITOR_PORT: temporary ? '0' : '3077', FINANCE_READER_PORT: temporary ? '0' : '3078' }
  const command = [...socket, 'compose', '--env-file', '/dev/null', '-p', project, '-f', join(root, 'persistent.yaml')]
  const compose = (args, step, input) => run(docker, [...command, ...args], step, { env, input })
  const stream = args => spawn(docker, [...command, ...args], { env, stdio: ['pipe', 'pipe', 'ignore'], timeout: 900_000 })
  function checkOwnership() {
    const labels = rows(engine('volume', 'inspect', '--format', `{{index .Labels "${marker}"}}`, ...volumes(project)))
    ensure(labels.length === storage.length && labels.every(id => id === state.id), 'Missing or mismatched Finance volumes.')
    const found = inventory(project)
    ensure(found.every(row => row.split(' ')[1] === state.id), 'Another installation owns this project.')
    const networks = rows(engine('network', 'ls', '--format', '{{.Name}}'))
    for (const name of [project + '_default', project + '_loopback']) {
      if (networks.includes(name)) {
        ensure(engine('network', 'inspect', '--format', `{{index .Labels "${marker}"}}`, name) === state.id,
          'Another installation owns a Finance network.')
      }
    }
  }
  checkOwnership()

  function certificate() {
    return protectedBytes(gateway, 'reader.crt').toString()
  }
  function ports() {
    return [3077, 3078].map(port => {
      const address = compose(['port', 'gateway', String(port)], 'check Finance loopback ports')
      ensure(/^127\.0\.0\.1:\d+$/.test(address) && (temporary || address === `127.0.0.1:${port}`),
        'Unexpected Finance binding.')
      return Number(address.split(':')[1])
    })
  }
  function rails(action, values = {}, offline = false) {
    const prefix = offline ? ['run', '--rm', '-T', '--no-deps', '--entrypoint', 'bin/rails', 'web'] :
      ['exec', '-T', 'web', 'bin/rails']
    const payload = Buffer.from(JSON.stringify({ id: state.id, zone: state.zone, action, ...values })).toString('base64')
    const input = `request = JSON.parse(Base64.strict_decode64("${payload}"))\n` + readFileSync(join(root, 'ledger.rb'), 'utf8')
    const text = compose([...prefix, 'runner', '-'], `complete the household ${action} check`, input)
    const answer = text.match(/^FINANCE=(.+)$/m)?.[1]
    ensure(answer, 'No response from the Finance operator.')
    return JSON.parse(answer)
  }
  function start(...services) {
    checkOwnership()
    compose(['up', '--pull', 'never', '-d', '--wait', '--wait-timeout', '140', ...services], 'start Finance services')
  }
  function stop(...services) {
    ensure(inventory(project).every(row => row.split(' ')[1] === state.id), 'Another installation owns this project.')
    compose(['stop', '--timeout', '50', ...services], 'stop Finance services')
  }
  function running() {
    return rows(compose(['ps', '--services', '--status', 'running'], 'check Finance status'))
  }
  function prepare(password) {
    ensure(state.phase === 'initializing' && /^[a-zA-Z0-9_-]{43}$/.test(password), 'Expected a fresh installation.')
    start('db', 'redis')
    const runner = ['run', '--no-deps', '--rm', '-T', '--entrypoint', 'bin/rails', 'web']
    compose([...runner, 'db:prepare'], 'prepare a new household database')
    compose([...runner, 'security:backfill_encryption[100,false]'], 'enable strict field encryption')
    ensure(rails('create', { password }, true).empty, 'Expected an empty household.')
    ready()
  }
  function ready() {
    ensure(rails('check', {}, true).ready, 'Check the household owner.')
    state.phase = 'ready'
    savePrivateJSON(directory, 'instance.json', state)
  }
  function checkStartup() {
    ensure(state.phase === 'ready' && state.zone === zone(), 'Check installation state and household time zone.')
    ensure(protectedBytes(gateway, 'nginx.conf').equals(readFileSync(join(root, 'gateway.conf'))),
      'Gateway configuration has changed. Review it before restarting.')
    protectedBytes(gateway, 'reader.key')
    pinnedReader(certificate())
  }
  async function verify() {
    // A backup stops the writers and then calls up(). Detect configuration
    // drift that would block that restart before interrupting service.
    checkStartup()
    checkOwnership()
    const names = running()
    ensure(names.length === components.length && components.every(name => names.includes(name)),
      'Expected five running Finance services.')
    for (const name of components) {
      const id = compose(['ps', '-q', name], 'identify a Finance service')
      const [networks, published] = JSON.parse(engine('inspect', '--format',
        '[{{json .NetworkSettings.Networks}},{{json .HostConfig.PortBindings}}]', id))
      const proxy = name === 'gateway'
      ensure(networks[project + '_default'] && Object.keys(networks).length === (proxy ? 2 : 1)
        && (!proxy || networks[project + '_loopback']) && Object.keys(published ?? {}).length === (proxy ? 2 : 0)
        && Object.values(published ?? {}).every(bindings => bindings.length === 1 && bindings[0].HostIp === '127.0.0.1'),
      'Unexpected Finance network or binding.')
      if (!proxy) {
        const routes = compose(['exec', '-T', name, 'cat', '/proc/net/route'], 'verify the private network')
        ensure(!/^\S+\s+00000000\s/m.test(routes), 'Unexpected default route for a Finance data service.')
      }
    }
    ensure(engine('network', 'inspect', '--format', '{{.Internal}}', project + '_default') === 'true',
      'Finance data services require an internal network.')
    const [editor, reader] = ports()
    const get = pinnedReader(certificate(), reader)
    const origin = `http://127.0.0.1:${editor}`
    for (const [path, expected] of [['/up', 200], ['/api/v1/transactions', 401], ['/api/v1/budget_categories', 404]]) {
      const response = await get(path, { signal: AbortSignal.timeout(8000) })
      await response.body?.cancel()
      ensure(response.status === expected, 'Check the private Finance reader and anonymous access.')
    }
    for (const path of ['/', '/registration/new']) {
      const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
      await response.body?.cancel()
      ensure([302, 303].includes(response.status) && new URL(response.headers.get('location'), origin).href === origin + '/sessions/new',
        'Expected a private sign-in page with registration closed.')
    }
    return rails('check')
  }
  async function up() {
    checkStartup()
    start('db', 'redis')
    ensure(rails('check', {}, true).ready, 'Check the household before publishing the editor.')
    try {
      start()
      return await verify()
    } catch (error) {
      stop('gateway')
      throw error
    }
  }
  return { target, state, certificate, ports, compose, stream, rails, prepare, ready, verify, up, start, stop, running }
}

// No deletion path exists for a persistent installation. Even disposable
// volume cleanup requires the fresh project's name AND unique ownership label.
export function removeRehearsal(target) {
  ensure(scratch.test(target.project), 'Only a temporary Finance project can be removed.')
  const app = loadService(target, { incomplete: true })
  app.compose(['down', '--timeout', '15'], 'remove the rehearsal services')
  for (const name of volumes(target.project)) {
    ensure(engine('volume', 'inspect', '--format', `{{index .Labels "${marker}"}}`, name) === app.state.id,
      'Unexpected rehearsal volume.')
    engine('volume', 'rm', name)
  }
}

export async function exclusive(directory, run) {
  const path = join(privateDirectory(directory), '.operation')
  ensure(!existsSync(path), 'A Finance operation is in progress or was interrupted. Check the .operation lock in the operator guide.')
  mkdirSync(path, { mode: 0o700 })
  try { return await run() } finally { rmdirSync(path) }
}
