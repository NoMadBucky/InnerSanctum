import { runPersonalServer } from '../services.mjs'
import { members, directoryURL } from './roster.mjs'

const { port } = members.find(member => member.port === Number(process.env.PORT))
// Only the isolated family directory sees these names. Keep the old suffix
// available for rollback without replacing a DID or its data volume.
await runPersonalServer(port, ['.lounge.fyi', '.test'], directoryURL)
