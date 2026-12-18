import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { on, once } from 'node:events'
import { networkInterfaces } from 'node:os'
import { TestNetworkNoAppView } from '@atproto/dev-env'
import { cborDecodeAll } from '@atproto/lex-cbor'
import { directory, host } from './reading-room.mjs'

export function requireIsolatedNetwork() {
  if (Object.values(networkInterfaces()).flat().some(address => !address.internal)) {
    throw new Error('Run the trial container with --network none')
  }
}

export async function withTrialNetwork(run) {
  const network = await TestNetworkNoAppView.create({ pds: { hostname: 'localhost' }, extraPdses: 1 })
  const first = network.pds.url
  const second = network.extraPdses[0].url
  const server = spawn('/usr/local/bin/group-host', [], {
    env: {
      PUBLIC_URL: host, PORT: '2600', DATA_DIR: '/tmp/group-host', PLC_URL: network.plc.url,
      HANDLE_DOMAIN: '.groups.test', HANDLE_RESOLVERS: `${first},${second}`, DID_WEB_SCHEME: 'http',
      INVITE_REQUIRED: 'false', PDS_CRAWLERS: '', DNS_SERVERS: '127.0.0.1:1',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const stopped = once(server, 'exit')
  try {
    await Promise.race([
      once(server.stdout, 'data', { signal: AbortSignal.timeout(15_000) }),
      stopped.then(() => { throw new Error('Group host stopped before listening') }),
    ])
    server.stdout.resume()
    await run({ first, second, didResolver: directory(network.plc.url), flush: () => network.processAll() })
  } finally {
    server.kill('SIGTERM')
    try {
      await stopped
    } finally {
      await network.close()
    }
  }
}

// Replay what a public relay could read. A new account at the end of each
// stream bounds the check without relying on a quiet timeout.
export async function checkFirehose(url, dids, marker) {
  const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/xrpc/com.atproto.sync.subscribeRepos?cursor=0`)
  ws.binaryType = 'arraybuffer'
  const pending = new Set(dids)
  try {
    for await (const [event] of on(ws, 'message', { signal: AbortSignal.timeout(10_000) })) {
      const [header, body] = cborDecodeAll(new Uint8Array(event.data))
      assert.equal(header.op, 1)
      if (header.t === '#identity' && body.did === marker) break
      assert.ok(dids.includes(body.did ?? body.repo))
      if (header.t === '#commit') {
        // A write followed by a delete still fails this check.
        assert.equal(body.tooBig, false)
        assert.deepEqual(body.ops, [])
        assert.deepEqual(body.blobs, [])
        assert.ok(pending.delete(body.repo), `Extra public commit for ${body.repo}`)
      } else {
        assert.ok(['#identity', '#account', '#sync'].includes(header.t))
      }
    }
    assert.equal(pending.size, 0, 'Missing public repo creation events')
  } finally {
    ws.close()
  }
}
