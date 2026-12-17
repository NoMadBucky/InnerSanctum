import { mkdirSync } from 'node:fs'
import { appFor } from './app.mjs'
import { atprotoFetch, loopbackClient } from './oauth.mjs'
import { spaceNetwork, SpaceService } from './space-service.mjs'
import { Store } from './store.mjs'

const port = Number(process.env.PORT ?? 4757)
const directory = process.env.LOUNGE_DATA ?? `${import.meta.dirname}/data`
mkdirSync(directory, { recursive: true, mode: 0o700 })
const store = new Store(`${directory}/lounge.sqlite`)
const oauth = process.env.LOUNGE_OAUTH === '1' ? await loopbackClient(port) : null
let spaces
if (oauth && process.env.LOUNGE_SPACES === '1') {
  spaces = new SpaceService(store, spaceNetwork(await atprotoFetch()))
}
appFor(store, oauth, spaces).listen(port, '127.0.0.1', () => {
  console.log(`lounge.fyi → http://127.0.0.1:${port}`)
})
