import { createECDH, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { TestPlc } from '@atproto/dev-env'
import { PDS } from '@atproto/pds'
import { Database } from '@did-plc/server'

// Generate once, outside the image. Never rotate the identity key just because
// the container was replaced or the secrets file went missing.
const path = '/data/pds-secrets.json'
if (!existsSync(path)) {
  if (existsSync('/data/account.sqlite')) throw new Error('Restore the missing PDS secrets first')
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

// The dev-env wrapper renders modern Multikey DID documents. Replace its
// in-memory operation log with the reference directory's PostgreSQL backend.
const db = Database.postgres({ url: 'postgres://plc@/plc?host=/var/run/postgresql' })
await db.migrateToLatestOrThrow()
const plc = await TestPlc.create({ port: 2582, db })
try {
  await PDS.run({
    env: {
      ...secrets,
      hostname: 'localhost',
      port: 2583,
      devMode: true,
      serviceName: 'Local PDS',
      serviceHandleDomains: ['.test'],
      didPlcUrl: plc.url,
      inviteRequired: false,
      dataDirectory: '/data',
      blobstoreDiskLocation: '/data/blobs',
    },
  })
} finally {
  await plc.close()
}
