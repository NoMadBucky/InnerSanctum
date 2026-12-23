import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createSafeFetch } from '@atproto-labs/fetch-node'
import { Client } from '@atproto/lex-client'
import { enumBlobRefs, getBlobCidString, getBlobMime, getBlobSize } from '@atproto/lex-data'
import { lexToJson } from '@atproto/lex-json'
import { l } from '@atproto/lex-schema'
import { delegationTokenProviderFor, listSpaces, SpaceReader, SpaceRef } from '@atproto/lex-space'
import { NodeOAuthClient, requestLocalLock } from '@atproto/oauth-client-node'
import { isValidAtIdentifier, isValidNsid, isValidRecordKey } from '@atproto/syntax'

export const scope = 'atproto space:*?authority=*&action=read'
const maxBytes = 32 * 1024 * 1024
const invalid = { error: 'invalid' }

// All identity resolution, OAuth requests and credentialed reads use the
// same public-network transport. A DID document may name an arbitrary host.
function network(transport) {
  const safe = createSafeFetch({ fetch: transport, responseMaxSize: maxBytes, timeout: 20_000 })
  return (input, init) => safe(input, { ...init, redirect: 'error' })
}

function store(singleUse = false) {
  const values = new Map()
  return {
    async set(key, value) { values.set(key, value) },
    async get(key) {
      const value = values.get(key)
      if (singleUse) values.delete(key)
      return value
    },
    async del(key) { values.delete(key) },
    has(key) { return values.has(key) },
  }
}

// OAuth servers can reorder or percent-encode query parameters. Check the
// actual permission and reject any extra privilege or missing read action.
function readGrant(value) {
  if (typeof value !== 'string') return false
  const tokens = value.trim().split(/\s+/).sort()
  if (tokens.length !== 2 || tokens[0] !== 'atproto' || !tokens[1].startsWith('space:*?')) return false
  const params = new URLSearchParams(tokens[1].slice(8))
  return params.size === 2 && params.get('authority') === '*' && params.get('action') === 'read'
}

// A native loopback client needs no public client metadata endpoint, app
// password or client secret. The callback exists only during authorization.
export async function authorize(handle, signal, done, options = {}) {
  if (typeof handle !== 'string' || !isValidAtIdentifier(handle)) return invalid
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5000 })
  const fetch = network(options.fetch)
  const pending = store(true)
  const binding = randomUUID()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const host = `127.0.0.1:${server.address().port}`
  const redirect = `http://${host}/callback`
  const close = () => server.close()
  signal.addEventListener('abort', close, { once: true })
  try {
    signal.throwIfAborted()
    const client = new NodeOAuthClient({
      fetch, handleResolver: options.handleResolver, requestLock: requestLocalLock,
      stateStore: pending, sessionStore: store(),
      clientMetadata: {
        client_id: `http://localhost?${new URLSearchParams({ redirect_uri: redirect, scope })}`,
        redirect_uris: [redirect], application_type: 'native', scope,
        grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
        token_endpoint_auth_method: 'none', dpop_bound_access_tokens: true,
      },
    })
    const { identityInfo } = await client.oauthResolver.resolve(handle, { signal })
    if (!identityInfo?.did) throw new Error()
    const url = await client.authorize(identityInfo.did, { signal, scope, state: binding })
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
    server.on('request', async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
      if (req.method !== 'GET' || req.headers.host !== host || !req.url.startsWith('/callback?')) {
        return res.writeHead(404).end()
      }
      const params = new URLSearchParams(req.url.slice('/callback?'.length))
      if (!pending.has(params.get('state'))) return res.writeHead(400).end()
      close()
      let session
      try {
        const result = await client.callback(params)
        session = result.session
        const grant = await session.getTokenInfo(false)
        if (result.state !== binding || session.did !== identityInfo.did || !readGrant(grant.scope) || signal.aborted) {
          throw new Error()
        }
        done({ did: session.did, read: reader(session, fetch), signOut: () => session.signOut() })
        res.end('Connected to Inner Sanctum. Return to Account & Spaces and choose Check connection.')
      } catch {
        await session?.signOut().catch(() => {})
        res.writeHead(400).end('Could not connect. Return to Inner Sanctum and start again.')
        done(null)
      }
    })
    return { url: url.href }
  } catch {
    close()
    return { error: 'login' }
  }
}

function attachments(value) {
  const result = new Map()
  for (const blob of enumBlobRefs(value, { allowLegacy: true, strict: false })) {
    const cid = getBlobCidString(blob)
    result.set(cid, { cid, mime: getBlobMime(blob), size: getBlobSize(blob) })
  }
  return result
}

function open(agent, ref, fetch) {
  // Use the untyped read methods so unpublished collections remain visible.
  return SpaceReader.openSpace(l.space('any', ref.spaceType, []), ref, {
    fetch, delegationTokenProvider: delegationTokenProviderFor(agent),
  })
}

export function reader(session, fetch, openReader = open) {
  const client = new Client(session)
  return async (input, signal) => {
    const { action, space, cursor, repo, collection, rkey, cid } = input
    if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 8192)) return invalid
    if (action === 'list') {
      const data = await client.call(listSpaces, { cursor, limit: 50 }, { signal })
      return { spaces: data.spaces.map(s => s.space), cursor: data.cursor }
    }
    if (!['writers', 'records', 'record', 'attachment'].includes(action)) return invalid
    let ref
    try {
      ref = SpaceRef.parse(space)
      if (ref.toString() !== space) return invalid
    } catch { return invalid }
    // Re-open for each operation, including previews. An old entry from the
    // directory or a local author record alone cannot establish membership.
    const source = openReader(client.agent, ref, fetch)
    const writers = new Set()
    for await (const entry of source.writers({ signal })) {
      if (entry.$type === 'com.atproto.space.defs#repoWrite') writers.add(entry.repo)
      else if (entry.$type === 'com.atproto.space.defs#repoRemoved') writers.delete(entry.repo)
    }
    if (action === 'writers') return { writers: [...writers] }
    if (!writers.has(repo)) return { error: 'changed' }
    if (action === 'records') {
      const { body } = await source.listRecords({ repo, limit: 30, cursor, signal })
      const records = body.records.map(({ collection, rkey, cid, value }) => ({
        collection, rkey, cid, text: value ? JSON.stringify(lexToJson(value)) : '',
      }))
      return { records, cursor: body.cursor }
    }
    if (!isValidNsid(collection) || !isValidRecordKey(rkey) || typeof cid !== 'string') return invalid
    const { body } = await source.getRecord(collection, rkey, { repo, signal })
    if (body.cid !== cid) return { error: 'changed' }
    const blobs = attachments(body.value)
    if (action === 'record') return { record: lexToJson(body.value), attachments: [...blobs.values()] }
    const blob = blobs.get(input.blob)
    if (!blob) return { error: 'changed' }
    if (blob.size > maxBytes) return { error: 'large' }
    // The SDK verifies the bytes against the CID in the current record.
    const result = await source.getBlob({ repo, cid: blob.cid, signal })
    if (result.body.length > maxBytes || (blob.size != null && result.body.length !== blob.size)) return { error: 'changed' }
    return { content: Buffer.from(result.body) }
  }
}
