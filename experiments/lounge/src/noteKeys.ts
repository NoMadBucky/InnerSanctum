import type { Pair } from './soundKeys'

export type NoteKeys = Awaited<ReturnType<Pair['recordings']>>
// The format byte is inside the ciphertext. Keep existing media codes stable.
export const formats = ['audio/mp4', 'audio/webm', 'video/mp4', 'video/webm', 'text/plain']
export const maxBytes = 1_000_000
export const textLimit = 2000
const invalid = () => new Error('Couldn’t verify this message.')

// A request succeeding is not a durable save. In particular, a quota error
// can still abort the transaction before its completion event.
async function local<T>(stores: string[], write: boolean, work: (tx: IDBTransaction) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('subkey-sonic', 2)
    req.onupgradeneeded = event => {
      if (event.oldVersion < 1) req.result.createObjectStore('pairs')
      req.result.createObjectStore('inbox')
      req.result.createObjectStore('packets')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = write ? db.transaction(stores, 'readwrite', { durability: 'strict' }) : db.transaction(stores)
      tx.onabort = () => reject(tx.error)
      try {
        const result = work(tx)
        tx.oncomplete = () => resolve(result.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally { db.close() }
}

export function deviceKeys(me: string, peer: string, channel: string, update?: NoteKeys | null) {
  return local<NoteKeys | undefined>(['pairs'], update !== undefined, tx => {
    const table = tx.objectStore('pairs')
    const id = [me, peer, channel]
    if (update === null) table.delete(id)
    else if (update) table.put(update, id)
    return table.get(id)
  })
}

export type Letter = {
  peer: string; channel: string; id: string; expires: number
  from: string; pickedUp: number; kind: 'Text' | 'Voice' | 'Video'
}
const address = (me: string, note: Letter) => [me, note.peer, note.channel, note.id, note.expires]

// Listing the inbox never loads the media. Each delivered envelope retains
// only its non-exportable receive key, independent of the live sending pair.
export function inbox(me: string) {
  return local<Letter[]>(['inbox'], false, tx =>
    tx.objectStore('inbox').getAll(IDBKeyRange.bound([me], [me, []])))
}

export async function pickUp(me: string, peer: string, from: string, keys: NoteKeys,
  note: { id: string; expires: number }, packet: ArrayBuffer) {
  const clip = await openNote(keys, note.id, peer, me, packet)
  const letter: Letter = {
    peer, from, channel: keys.channel, id: note.id, expires: note.expires, pickedUp: Date.now(),
    kind: clip.type === 'text/plain' ? 'Text' : clip.type.startsWith('audio/') ? 'Voice' : 'Video',
  }
  const key = address(me, letter)
  await local(['inbox', 'packets'], true, tx => {
    tx.objectStore('packets').put({ packet, rx: keys.rx }, key)
    return tx.objectStore('inbox').put(letter, key)
  })
  return { letter, clip }
}

export async function openLocal(me: string, letter: Letter) {
  const { packet, rx } = await local<{ packet: ArrayBuffer; rx: CryptoKey }>(['packets'], false,
    tx => tx.objectStore('packets').get(address(me, letter)))
  return openNote({ channel: letter.channel, rx }, letter.id, letter.peer, me, packet)
}

export function deleteLocal(me: string, letter: Letter) {
  return local(['inbox', 'packets'], true, tx => {
    const key = address(me, letter)
    tx.objectStore('packets').delete(key)
    return tx.objectStore('inbox').delete(key)
  })
}

function params(channel: string, id: string, sender: string, recipient: string, iv: Uint8Array<ArrayBuffer>) {
  const context = ['subkey-recording-v1', channel, id, sender, recipient]
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(JSON.stringify(context)) }
}

export async function sealNote(keys: NoteKeys, id: string, sender: string, recipient: string, clip: Blob) {
  const format = formats.indexOf(clip.type.split(';')[0])
  if (format < 0 || !clip.size || clip.size + 29 > maxBytes) throw invalid()
  if (formats[format] === 'text/plain' && (await clip.text()).length > textLimit) throw invalid()
  const body = new Uint8Array(clip.size + 1)
  body[0] = format
  body.set(new Uint8Array(await clip.arrayBuffer()), 1)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(params(keys.channel, id, sender, recipient, iv), keys.tx, body)
  const packet = new Uint8Array(12 + ciphertext.byteLength)
  packet.set(iv)
  packet.set(new Uint8Array(ciphertext), 12)
  let binary = ''
  for (let at = 0; at < packet.length; at += 8192) binary += String.fromCharCode(...packet.subarray(at, at + 8192))
  return btoa(binary)
}

export async function openNote(keys: Pick<NoteKeys, 'rx' | 'channel'>, id: string, sender: string, recipient: string, packet: ArrayBuffer) {
  if (packet.byteLength < 30 || packet.byteLength > maxBytes) throw invalid()
  const iv = new Uint8Array(packet, 0, 12)
  const bytes = await crypto.subtle.decrypt(params(keys.channel, id, sender, recipient, iv), keys.rx, packet.slice(12))
  const type = formats[new Uint8Array(bytes)[0]]
  if (!type) throw invalid()
  if (type === 'text/plain') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(1))
    if (!text.trim() || text.length > textLimit) throw invalid()
  }
  return new Blob([bytes.slice(1)], { type })
}
