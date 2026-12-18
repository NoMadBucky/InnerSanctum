import { startDirectory, runPersonalServer } from './services.mjs'

const plc = await startDirectory()
try {
  await runPersonalServer(2583, '.test', plc.url)
} finally {
  await plc.close()
}
