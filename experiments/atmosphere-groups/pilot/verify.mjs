// This helper has no network or live mounts. The only writable restore
// location is a disposable tmpfs. Never start a second signing service.
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Secp256k1Keypair, P256Keypair } from '@atproto/crypto'
import { cborDecode } from '@atproto/lex-cbor'
import { cidForCbor, cidForRawBytes } from '@atproto/lex-data'
import { verifyCommitSig } from '@atproto/repo'
import { verify as verifyPassword } from './node_modules/@atproto/pds/dist/account-manager/helpers/scrypt.js'

function requireCheck(ok) {
  if (!ok) throw new Error('Recovery check failed')
}

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const text = path => readFileSync(path, 'utf8').trim()
const database = path => new DatabaseSync(path, { readOnly: true })

async function restore(digest, args) {
  requireCheck(Object.values(networkInterfaces()).flat().every(a => a.internal))
  process.chdir('/restore')
  execFileSync('tar', ['--numeric-owner', '-xpf', '-'], { stdio: ['inherit', 'ignore', 'ignore'] })
  // Check every restored byte, path, owner and mode before opening any
  // SQLite database (which may touch its shared-memory sidecar).
  const archive = spawn('tar', args, { stdio: ['ignore', 'pipe', 'ignore'] })
  const done = once(archive, 'exit')
  const hash = createHash('sha384')
  for await (const chunk of archive.stdout) hash.update(chunk)
  requireCheck((await done)[0] === 0 && hash.digest('hex') === digest)
}

async function checkKeys(doc, signing, kem, rotation) {
  const signingKey = await Secp256k1Keypair.import(signing)
  const kemKey = await P256Keypair.import(kem)
  const rotationKey = await Secp256k1Keypair.import(rotation)
  requireCheck(signingKey.did() === doc.verificationMethods.atproto)
  requireCheck(kemKey.did() === doc.verificationMethods.atproto_kem)
  requireCheck(doc.rotationKeys.includes(rotationKey.did()))
}

async function checkCommit(doc, { cid, rev, content }) {
  requireCheck(String(await cidForCbor(content)) === cid)
  const commit = cborDecode(content)
  requireCheck(commit.did === doc.did && commit.rev === rev)
  requireCheck(await verifyCommitSig(commit, doc.verificationMethods.atproto))
}

async function checkReader(doc, files, sample) {
  const did = text('identity/reader')
  requireCheck(did === doc.did)
  const db = database('personal/account.sqlite')
  const account = db.prepare('SELECT handle, passwordScrypt FROM actor JOIN account USING (did) WHERE did = ?').get(did)
  requireCheck(doc.alsoKnownAs.includes(`at://${account.handle}`))
  requireCheck(await verifyPassword(text('personal/reader.password'), account.passwordScrypt))
  const root = db.prepare('SELECT cid, rev FROM repo_root WHERE did = ?').get(did)
  db.close()
  const path = files.find(f => f.endsWith(`/${did}/store.sqlite`))
  const dir = dirname(path)
  const secrets = json('personal/secrets.json')
  await checkKeys(doc, readFileSync(`${dir}/key`), readFileSync(`${dir}/kem_key`), secrets.plcRotationKeyK256PrivateKeyHex)
  const store = database(path)
  const commit = store.prepare('SELECT cid, rev, content FROM repo_root JOIN repo_block USING (cid) WHERE did = ?').get(did)
  requireCheck(commit.cid === root.cid && commit.rev === root.rev)
  await checkCommit(doc, commit)
  const inbox = store.prepare('SELECT policyJson FROM space_policy JOIN space_repo ON uri = space WHERE uri = ?')
    .get(`at:space/${did}/org.atgrp.inbox/self`)
  requireCheck(JSON.parse(inbox.policyJson).publicRead === false)
  if (sample) {
    const record = store.prepare(`SELECT value FROM space_record JOIN space_record_blob ON uri = recordUri
      WHERE cid = ? AND blobCid = ?`).get(sample.cid, sample.blob)
    requireCheck(String(await cidForCbor(record.value)) === sample.cid)
    requireCheck(String(cborDecode(record.value).blob.ref) === sample.blob)
    const bytes = readFileSync(`personal/blobs/${did}/${sample.blob}`)
    requireCheck(String(await cidForRawBytes(bytes)) === sample.blob)
  }
  store.close()
}

async function checkRoom(doc, reader, service) {
  const db = database('groups/host.sqlite')
  const account = db.prepare('SELECT handle, signing_key, kem_key FROM account WHERE did = ?').get(doc.did)
  requireCheck(doc.alsoKnownAs.includes(`at://${account.handle}`))
  const secrets = json('groups/host-secrets.json')
  const key = await Secp256k1Keypair.import(secrets.signingKey)
  const method = service.verificationMethod.find(m => m.id.endsWith('#atproto'))
  requireCheck(key.did() === `did:key:${method.publicKeyMultibase}`)
  await checkKeys(doc, account.signing_key, account.kem_key, secrets.rotationKey)
  await checkCommit(doc, db.prepare('SELECT cid, rev, commit_block AS content FROM repo WHERE did = ?').get(doc.did))
  const meta = `at:space/${doc.did}/org.atgrp.meta/self`
  const members = `at:space/${doc.did}/org.atgrp.members/self`
  const spaces = db.prepare(`SELECT public_read FROM space JOIN space_repo ON uri = space_repo.space
    WHERE did = ? AND uri IN (?, ?) AND length(state) > 0 AND rev IS NOT NULL`).all(doc.did, meta, members)
  requireCheck(spaces.length === 2 && spaces.every(s => s.public_read === 0))
  for (const row of db.prepare('SELECT cid, value FROM space_record WHERE did = ?').iterate(doc.did)) {
    requireCheck(String(await cidForCbor(row.value)) === row.cid)
  }
  const get = db.prepare('SELECT value FROM space_record WHERE did = ? AND space = ? AND path = ?')
  requireCheck(cborDecode(get.get(doc.did, meta, 'org.atgrp.config/self').value).joinPolicy === 'invite')
  const roles = db.prepare("SELECT path, value FROM space_record WHERE did = ? AND space = ? AND path LIKE 'org.atgrp.membership/%'")
    .all(doc.did, members).map(row => ({ path: row.path, roles: cborDecode(row.value).roles }))
  requireCheck(roles.filter(r => r.roles.includes('admin')).length === 1)
  requireCheck(roles.some(r => r.path === `org.atgrp.membership/${reader}` && r.roles.join() === 'member'))
  db.close()
}

let stage = 'archive round trip'
try {
  await restore(process.argv[2], process.argv.slice(3))
  stage = 'SQLite integrity'
  const files = readdirSync('.', { recursive: true })
  const databases = files.filter(f => f.endsWith('.sqlite'))
  for (const path of databases) {
    const db = database(path)
    const rows = db.prepare('PRAGMA integrity_check').all()
    requireCheck(rows.length === 1 && rows[0].integrity_check === 'ok')
    db.close()
  }
  stage = 'tunnel credential'
  const tunnel = json('tunnel.json')
  requireCheck(/^[0-9a-f-]{36}$/.test(tunnel.TunnelID) && Buffer.from(tunnel.TunnelSecret, 'base64').length === 32)
  const { reader, reading, service, sample } = json('plc.json')
  stage = 'Reader account, keys, public repo and Spaces'
  await checkReader(reader, files, sample)
  stage = 'group keys, public repo, private Spaces and roles'
  await checkRoom(reading, reader.did, service)
  console.log(`Offline restore verified: exact tar, ${databases.length} SQLite databases, tunnel, keys, signed public commits, Reader login, private Spaces and roles.`)
  if (sample) console.log('Verified the disposable private record and attachment by CID.')
} catch {
  // Exceptions from parsers can contain credentials or private records.
  console.error(`Offline restore failed at ${stage}.`)
  process.exitCode = 1
}
