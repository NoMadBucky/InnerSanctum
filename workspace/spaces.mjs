import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'

// Pinned group identity from the Reading Room pilot. These are bookmarks,
// independent of what the account's directory lists or the host permits.
const readingRoom = 'at:space/did:plc:7z33phy7nfpbky7stzwmh3sh'
const bookmarks = [
  { name: 'Reading Room · Group profile', uri: `${readingRoom}/org.atgrp.meta/self` },
  { name: 'Reading Room · Membership', uri: `${readingRoom}/org.atgrp.members/self` },
]

// The dashboard also runs on Node 22.13. Isolate the Spaces SDK, which
// requires newer Node APIs, and never pass along process.env or the grant.
function launch() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  const compatible = major >= 24 || (major === 22 && minor >= 19)
  return fork(new URL('./spaces/worker.mjs', import.meta.url), [], {
    execPath: compatible ? process.execPath : '/opt/homebrew/bin/node',
    env: { PATH: '/usr/bin:/bin' }, execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    serialization: 'advanced',
  })
}

export function spacesSource(start = launch) {
  let active
  function stop(worker) {
    if (worker !== active) return
    active = undefined
    clearTimeout(worker.timer)
    worker.lifetime.abort()
    for (const finish of worker.jobs.values()) finish({ error: worker.did ? 'changed' : 'setup' })
    worker.child.kill()
  }
  function call(worker, input, signal) {
    return new Promise(resolve => {
      const id = randomUUID()
      const finish = result => {
        clearTimeout(timeout)
        worker.jobs.delete(id)
        signal.removeEventListener('abort', cancel)
        resolve(result)
      }
      const cancel = () => {
        finish({ error: 'unavailable' })
        if (worker.child.connected) worker.child.send({ cancel: id })
      }
      const timeout = setTimeout(cancel, 50_000).unref()
      worker.jobs.set(id, finish)
      signal.addEventListener('abort', cancel, { once: true })
      worker.child.send({ id, input })
    })
  }
  function status() {
    return { connection: active?.key ?? '', did: active?.did ?? '', pending: !!active && !active.did,
      bookmarks: active?.did ? bookmarks : undefined }
  }
  return async function request({ grant, ...input }, tab, signal) {
    const { action, connection } = input
    if (action === 'status') return status()
    if (action === 'begin') {
      if (active) return { error: 'busy' }
      if (typeof input.handle !== 'string' || !input.handle || input.handle.length > 2048) return { error: 'invalid' }
      const child = start()
      const worker = { child, key: randomUUID(), jobs: new Map(), lifetime: new AbortController() }
      active = worker
      const discard = () => stop(worker)
      worker.timer = setTimeout(discard, 300_000).unref()
      // An incomplete authorization belongs to its initiating tab.
      tab.controller.signal.addEventListener('abort', discard, { once: true, signal: worker.lifetime.signal })
      child.on('error', discard)
      child.once('exit', discard)
      child.on('message', message => {
        if (active !== worker) return
        if ('authorized' in message) {
          if (!message.authorized) return discard()
          worker.did = message.authorized
          worker.lifetime.abort()
          clearTimeout(worker.timer)
        } else worker.jobs.get(message.id)?.(message.result)
      })
      const result = await call(worker, { action, handle: input.handle }, signal)
      if (!result.url || signal.aborted) discard()
      return { ...result, ...status() }
    }
    if (!active || active.key !== connection || active.closing) return { error: 'changed' }
    const worker = active
    if (action === 'disconnect') {
      worker.closing = true
      const result = worker.did ? await call(worker, { action }, signal) : {}
      stop(worker)
      return result.error ? { error: 'logout' } : status()
    }
    if (!['list', 'writers', 'records', 'record', 'attachment'].includes(action)) return { error: 'invalid' }
    if (!worker.did) return { error: 'changed' }
    const result = await call(worker, input, signal)
    return worker === active && !worker.closing ? result : { error: 'changed' }
  }
}
