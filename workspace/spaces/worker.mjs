import { authorize } from './provider.mjs'

// One process per connection. OAuth state, signing keys and access tokens
// never cross IPC. Only the broker's read operations are exposed.
let account
const lifetime = new AbortController()
const jobs = new Map()
process.once('disconnect', () => process.exit())
process.on('message', async ({ id, cancel, input }) => {
  if (cancel) return jobs.get(cancel)?.abort()
  const controller = new AbortController()
  jobs.set(id, controller)
  let result
  try {
    if (input.action === 'begin') {
      result = await authorize(input.handle, lifetime.signal, next => {
        account = next
        process.send({ authorized: next?.did ?? '' })
      })
    } else if (input.action === 'disconnect') {
      lifetime.abort()
      await account?.signOut()
      result = {}
    } else {
      const signal = AbortSignal.any([controller.signal, lifetime.signal, AbortSignal.timeout(45_000)])
      result = await account.read(input, signal)
    }
  } catch {
    result = { error: input.action === 'disconnect' ? 'logout' : 'unavailable' }
  } finally {
    jobs.delete(id)
  }
  if (!controller.signal.aborted && process.connected) process.send({ id, result })
})
