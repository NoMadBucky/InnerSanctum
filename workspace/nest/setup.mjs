import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { lstat, mkdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'
import { nestClient, nestCredential, nestDevices, nestLogin, nestProject, nestScope, nestToken, thermostatId } from '../nest.mjs'

const exec = promisify(execFile)
const directory = join(homedir(), 'Library/Application Support/Inner Sanctum')
const file = join(directory, 'nest.json')
const origin = 'http://127.0.0.1:18769'
const redirect = `${origin}/nest/callback`

async function authorize(project, client) {
  const state = randomBytes(32).toString('base64url')
  const auth = new URL(`https://nestservices.google.com/partnerconnections/${project}/auth`)
  auth.search = new URLSearchParams({
    client_id: client, redirect_uri: redirect, access_type: 'offline', prompt: 'consent',
    response_type: 'code', scope: nestScope, state,
  })
  const { promise, resolve, reject } = Promise.withResolvers()
  let authorization
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Type', 'text/plain; charset=utf-8')
    if (request.method !== 'GET' || request.headers.host !== '127.0.0.1:18769' ||
        (request.url !== '/done' && !request.url.startsWith('/nest/callback?'))) {
      return response.writeHead(404).end()
    }
    const url = new URL(request.url, origin)
    if (url.origin !== origin) return response.writeHead(404).end()
    if (url.pathname === '/done' && authorization) {
      response.end('Return to the Mac terminal to verify the thermostat.')
      resolve(authorization)
      return
    }
    if (url.pathname !== '/nest/callback' || url.searchParams.getAll('state').length !== 1 ||
        url.searchParams.get('state') !== state) return response.writeHead(404).end()
    const code = url.searchParams.get('code')
    if (url.searchParams.has('error') || url.searchParams.getAll('code').length !== 1 || !/^[\w./~-]{8,512}$/.test(code ?? '')) {
      response.writeHead(400).end('Nest authorization did not complete. Return to the Mac terminal.')
      reject(new Error('Nest authorization did not complete'))
      return
    }
    authorization ??= code
    response.writeHead(303, { Location: '/done' }).end()
  })
  const waiting = AbortSignal.timeout(180_000)
  const expired = () => reject(new Error('Nest authorization timed out'))
  waiting.addEventListener('abort', expired)
  try {
    server.listen(18769, '127.0.0.1')
    await once(server, 'listening')
    const opening = exec('/usr/bin/open', [auth.href], { timeout: 10_000 })
    opening.catch(reject)
    return await promise
  } finally {
    waiting.removeEventListener('abort', expired)
    server.close()
  }
}

async function main() {
  if (process.argv.length !== 3 || !['connect', 'forget'].includes(process.argv[2]) || !process.stdin.isTTY) {
    process.exitCode = 2
    console.error('On the Mac, run node workspace/nest/setup.mjs connect or forget from a terminal.')
    return
  }
  process.umask(0o077)
  const key = nestLogin()
  if (process.argv[2] === 'forget') {
    await rm(file, { force: true })
    if (await key.has()) await key.remove()
    console.log('Local Nest binding removed. Unlink this project in Google Partner Connections to revoke access.')
    return
  }
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const info = await lstat(directory)
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077)) throw new Error()
  const previous = await lstat(file).catch(error => { if (error.code !== 'ENOENT') throw error })
  if (previous || await key.has()) {
    console.log('A Nest binding or key already exists. No changes.')
    return
  }

  const input = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const project = (await input.question('Device Access project ID: ')).trim()
    const client = (await input.question('Google OAuth client ID: ')).trim()
    if (!nestProject.test(project) || !nestClient.test(client)) throw new Error()
    const dialog = 'text returned of (display dialog "Enter the Google OAuth client secret." with title "Inner Sanctum · Nest" default answer "" with hidden answer buttons {"Cancel", "Continue"} default button "Continue" cancel button "Cancel")'
    const { stdout } = await exec('/usr/bin/osascript', ['-e', dialog], { timeout: 120_000 })
    const secret = stdout.trim()
    if (!/^[\w.~-]{8,1200}$/.test(secret)) throw new Error()
    console.log('In Google Partner Connections, authorize only the intended thermostat.')
    const code = await authorize(project, client)
    const signal = AbortSignal.timeout(20_000)
    const tokens = await nestToken({ client_id: client, client_secret: secret, grant_type: 'authorization_code',
      code, redirect_uri: redirect }, signal)
    const credential = nestCredential({ project, client, secret, refresh: tokens.refresh })
    if (!credential) throw new Error()
    const { devices } = await nestDevices(project, tokens.access, signal)
    const device = Array.isArray(devices) && devices.length === 1 && thermostatId(devices[0], project)
    if (!device) {
      console.log('Google must return exactly one authorized thermostat. Review the permissions in Partner Connections.')
      return
    }
    const name = devices[0].traits?.['sdm.devices.traits.Info']?.customName || devices[0].parentRelations?.[0]?.displayName
    const label = typeof name === 'string' ? name.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 100) : 'Nest thermostat'
    if (await input.question(`Confirm ${label} in Google Home and type connect to save a read-only binding: `) !== 'connect') return
    await key.add(credential)
    try {
      await writeFile(file, JSON.stringify({ project, device, control: false }) + '\n', { flag: 'wx', mode: 0o600 })
    } catch (error) {
      if (await key.read() === credential) await key.remove()
      throw error
    }
    console.log('Nest is bound in read-only mode. Start the updated workspace to check it.')
  } finally {
    input.close()
  }
}

main().catch(() => {
  console.error('Could not save the Nest binding. Check the OAuth client, authorized redirect and Mac Keychain.')
  process.exitCode = 1
})
