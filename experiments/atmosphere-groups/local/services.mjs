import { createECDH, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { TestPlc } from '@atproto/dev-env'
import { PDS } from '@atproto/pds'
import { Database } from '@did-plc/server'

// The dev-env wrapper renders modern Multikey DID documents. Replace its
// in-memory operation log with the reference directory's PostgreSQL backend.
export async function startDirectory() {
  const db = Database.postgres({ url: 'postgres://plc@/plc?host=/var/run/postgresql' })
  await db.migrateToLatestOrThrow()
  return TestPlc.create({ port: 2582, db })
}

export async function runPersonalServer(port, handleDomains, didPlcUrl) {
  // The data volume, including these secrets, belongs to just one PDS.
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
  await PDS.run({
    env: {
      ...JSON.parse(readFileSync(path, 'utf8')),
      hostname: 'localhost', port, devMode: true, serviceName: 'Local PDS',
      serviceHandleDomains: [handleDomains].flat(), didPlcUrl, inviteRequired: false,
      dataDirectory: '/data', blobstoreDiskLocation: '/data/blobs',
    },
  })
}
