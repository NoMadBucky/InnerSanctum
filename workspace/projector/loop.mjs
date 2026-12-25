// Local Mac CLI. Only a start command detaches; never retry or take back
// the screen if the owner changes inputs, selects another app, or stops.
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { projectorSource } from '../projector.mjs'
import { movies } from '../projector-tour.mjs'

const receiver = 'com.google.android.apps.mediashell'
const launchers = ['com.google.android.tvlauncher', 'com.google.android.apps.tv.launcherx']
const failure = { error: 'Check the pairing, projector and movie on this Mac.' }

export async function control(action, source) {
  if (!['status', 'winter', 'summer', 'stop'].includes(action)) {
    return { error: 'Usage: node workspace/projector/loop.mjs status|winter|summer|stop' }
  }
  if (!source) return failure
  const signal = new AbortController().signal
  const { status, result } = await source({ action: 'status' }, signal)
  if (status !== 200 || !result.cast?.session || !result.remote?.power) return failure
  const { cast, remote, localMovie, tourUsage } = result
  const media = cast.media
  const loop = localMovie && cast.app === 'Default Media Receiver' && remote.app === receiver
    && Object.keys(movies).find(id => media?.title === movies[id].title && media.duration === movies[id].duration)
  if (action === 'status' || action === loop) {
    if (!loop) return { loop: null }
    return { loop, state: media.state, position: media.position, duration: media.duration, repeat: media.repeat, tourUsage }
  }
  const idle = !media && [null, 'Backdrop', 'Default Media Receiver'].includes(cast.app)
    && (launchers.includes(remote.app) || remote.app === receiver)
  if (!loop && (action === 'stop' || !idle)) return { error: 'No change. Check the active input on the projector.' }
  const target = { session: cast.session, confirm: true }
  if (action === 'stop') {
    const reply = await source({ ...target, action: 'stop' }, signal)
    return reply.status === 200 ? { stopSent: loop } : { error: 'Stop unconfirmed. Check status.' }
  }
  const reply = await source({ ...target, action: 'tour', value: action }, signal)
  const now = reply.result?.cast?.media
  if (reply.status !== 200 || now?.title !== movies[action].title || now.state !== 'PLAYING') {
    return { error: 'Start unconfirmed. Check status before retrying.' }
  }
  return { started: action, state: now.state, duration: now.duration, repeat: now.repeat }
}

function detach(action) {
  return new Promise(resolve => {
    const child = spawn('/usr/bin/nohup', [process.execPath, import.meta.filename, action], {
      detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    const failed = () => resolve({ error: 'Sender lost contact. Check status before retrying.' })
    child.once('error', failed)
    child.once('exit', failed)
    child.once('message', reply => {
      child.unref()
      resolve(reply)
    })
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.umask(0o077)
  const action = process.argv.length === 3 ? process.argv[2] : ''
  const reply = !process.send && ['winter', 'summer'].includes(action)
    ? await detach(action)
    : await control(action, projectorSource()).catch(() => failure)
  if (process.send) {
    if (reply.started) {
      // Hold only idle system sleep, only for the lifetime of this sender.
      const awake = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' })
      awake.on('error', () => {})
      awake.unref()
      reply.pid = process.pid
    }
    process.send(reply, () => process.disconnect())
  } else {
    console.log(JSON.stringify(reply))
    if (reply.error) process.exitCode = 1
  }
}
