import { mkdirSync } from 'node:fs'
import { appFor } from './app.mjs'
import { loopbackClient } from './oauth.mjs'
import { Store } from './store.mjs'

const port = Number(process.env.PORT ?? 4757)
const directory = process.env.LOUNGE_DATA ?? `${import.meta.dirname}/data`
mkdirSync(directory, { recursive: true, mode: 0o700 })
const store = new Store(`${directory}/lounge.sqlite`)
const oauth = process.env.LOUNGE_OAUTH === '1' ? await loopbackClient(port) : null
appFor(store, oauth).listen(port, '127.0.0.1', () => {
  console.log(`lounge.fyi → http://127.0.0.1:${port}`)
})
