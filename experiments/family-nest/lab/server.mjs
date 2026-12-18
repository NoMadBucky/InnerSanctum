import { runPersonalServer } from '../services.mjs'
import { members, directoryURL } from './roster.mjs'

const { port } = members.find(member => member.port === Number(process.env.PORT))
await runPersonalServer(port, '.test', directoryURL)
