// Run only by recovery.py rehearse in the disconnected trial image.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { TestNetworkNoAppView } from '@atproto/dev-env'
import { account, createRoom, directory, host, message } from './reading-room.mjs'

assert.ok(Object.values(networkInterfaces()).flat().every(a => a.internal))
for (const folder of ['personal/blobs', 'groups', 'identity']) {
  mkdirSync(`/fixture/${folder}`, { recursive: true })
}
const save = (path, data) => writeFileSync(`/fixture/${path}`, data, { mode: 0o600, flag: 'wx' })
const rotation = createECDH('secp256k1')
rotation.generateKeys()
const secrets = { plcRotationKeyK256PrivateKeyHex: rotation.getPrivateKey('hex').padStart(64, '0') }
save('personal/secrets.json', JSON.stringify(secrets))
save('tunnel.json', JSON.stringify({ TunnelID: randomUUID(), TunnelSecret: randomBytes(32).toString('base64') }))
const network = await TestNetworkNoAppView.create({
  pds: {
    ...secrets, hostname: 'localhost', dataDirectory: '/fixture/personal',
    blobstoreDiskLocation: '/fixture/personal/blobs', bskyAppViewUrl: undefined,
  },
})
const server = spawn('/usr/local/bin/group-host', [], {
  env: {
    PUBLIC_URL: host, PORT: '2600', DATA_DIR: '/fixture/groups',
    PLC_URL: network.plc.url, HANDLE_DOMAIN: '.groups.test', HANDLE_RESOLVERS: network.pds.url,
    DID_WEB_SCHEME: 'http', INVITE_REQUIRED: 'false', PDS_CRAWLERS: '', DNS_SERVERS: '127.0.0.1:1',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const stopped = once(server, 'exit')
try {
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(15_000) })
  server.stdout.resume()
  const plc = directory(network.plc.url)
  const alice = await account(network.pds.url, 'alice.test', plc)
  const password = randomUUID()
  const reader = await account(network.pds.url, 'bob.test', plc, { password })
  save('personal/reader.password', password)
  save('identity/reader', reader.did)
  const room = await createRoom(alice, reader, plc, () => network.processAll())
  // A real private attachment spans multiple encryption segments. Keep its
  // CID so a missing record, blob index or file will fail the restore.
  const { accessJwt } = await reader.personal('com.atproto.server.createSession', {
    identifier: reader.did, password,
  })
  const upload = await fetch(`${network.pds.url}/xrpc/com.atproto.repo.uploadBlob`, {
    method: 'POST', body: randomBytes(2 * 1024 * 1024),
    headers: { authorization: `Bearer ${accessJwt}`, 'content-type': 'application/octet-stream' },
  })
  assert.ok(upload.ok)
  const { blob } = await upload.json()
  const { cid } = await reader.personal('com.atproto.space.createRecord', {
    space: room.space, repo: reader.did, collection: message.$type, rkey: 'one',
    record: { $type: message.$type, text: 'A disposable private note.', createdAt: new Date().toISOString(), blob },
  })
  const data = async url => {
    const response = await fetch(url)
    assert.ok(response.ok)
    return response.json()
  }
  save('plc.json', JSON.stringify({
    reader: await data(`${network.plc.url}/${reader.did}/data`),
    reading: await data(`${network.plc.url}/${room.group}/data`),
    service: await data(`${host}/.well-known/did.json`),
    sample: { cid, blob: blob.ref.$link },
  }))
} finally {
  server.kill('SIGTERM')
  await stopped
  await network.close()
}
