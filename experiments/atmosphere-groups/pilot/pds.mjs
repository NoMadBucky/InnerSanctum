import { createECDH, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { PDS } from '@atproto/pds'

// The personal volume is private. Only the published handle proof is
// shared with the gateway, through a second volume.
const path = '/data/secrets.json'
if (!existsSync(path)) {
  if (readdirSync('/data').length || existsSync('/identity/reader')) {
    throw new Error('Restore the existing PDS data and secrets before starting')
  }
  const rotation = createECDH('secp256k1')
  rotation.generateKeys()
  writeFileSync(path, JSON.stringify({
    plcRotationKeyK256PrivateKeyHex: rotation.getPrivateKey('hex').padStart(64, '0'),
    adminPassword: randomBytes(32).toString('hex'),
    jwtSecret: randomBytes(32).toString('hex'),
    dpopSecret: randomBytes(32).toString('hex'),
  }), { flag: 'wx', mode: 0o600 })
}
const secrets = JSON.parse(readFileSync(path, 'utf8'))

// Enable the shared suffix only for local provisioning. A PDS considers
// every other name under an advertised suffix to be its own to resolve.
const bootstrap = process.env.CREATE_READER === '1' && !existsSync('/identity/reader')
await PDS.run({
  onCreated({ ctx }) {
    if (!bootstrap) return
    // "reader" is on the reference PDS's reserved signup list. Use the
    // admin validation option only for this exact locally provisioned name.
    const manager = ctx.accountManager
    const validate = manager.normalizeAndValidateHandle.bind(manager)
    manager.normalizeAndValidateHandle = (handle, options) => {
      if (handle !== 'reader.lounge.fyi' || options?.did) return validate(handle, options)
      return validate(handle, { ...options, allowAnyValid: true })
    }
  },
  env: {
    ...secrets,
    hostname: 'pds.lounge.fyi',
    port: 3000,
    serviceName: 'Lounge Personal Data Server',
    serviceHandleDomains: [bootstrap ? '.lounge.fyi' : '.pds.lounge.fyi'],
    dataDirectory: '/data',
    blobstoreDiskLocation: '/data/blobs',
    didPlcUrl: 'https://plc.directory',
    bskyAppViewUrl: 'https://api.bsky.app',
    bskyAppViewDid: 'did:web:api.bsky.app',
    reportServiceUrl: 'https://mod.bsky.app',
    reportServiceDid: 'did:plc:ar7c4by46qjdydhdevvrndac',
    inviteRequired: true,
    rateLimitsEnabled: true,
    spacesMigration: 'enabled',
    crawlers: [],
  },
})
