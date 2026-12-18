import { file, openDirectory } from './directory.mjs'
import { identityService } from './service.mjs'

process.umask(0o077)
const directory = openDirectory(file)
const server = identityService(directory, process.env.FAMILY_GOOGLE_CLIENT_ID)
server.listen(4782, '127.0.0.1', () => console.log('Family Nest identity listening on Mac loopback.'))
server.on('close', () => directory.close())
process.once('SIGTERM', () => server.close())
process.once('SIGINT', () => server.close())
