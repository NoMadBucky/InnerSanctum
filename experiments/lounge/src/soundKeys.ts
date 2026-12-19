const encoder = new TextEncoder()
const suite = { name: 'ECDH', namedCurve: 'P-256' }
const prefix = 'sk1:'
export const limit = 64

// Only the ephemeral *public* point travels by QR. Use distinct directional
// keys so neither device can accept a reflection of its own recording.
export async function newKey() {
  const keys = await crypto.subtle.generateKey(suite, false, ['deriveBits'])
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const share = prefix + btoa(String.fromCharCode(...point))
  return {
    share,
    async pair(peer: string) {
      if (!peer.startsWith(prefix) || peer.length !== share.length) throw new Error('Scan a Subkey code.')
      const bytes = Uint8Array.from(atob(peer.slice(prefix.length)), c => c.charCodeAt(0))
      if (bytes[0] !== 4 || peer === share || prefix + btoa(String.fromCharCode(...bytes)) !== peer) {
        throw new Error('Use the other phone’s code.')
      }
      const other = await crypto.subtle.importKey('raw', bytes, suite, false, [])
      const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, keys.privateKey, 256)
      const secret = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey', 'deriveBits'])
      const salt = new Uint8Array(share < peer ? [...point, ...bytes] : [...bytes, ...point])
      const expand = (purpose: string) => ({
        name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode(`subkey-sound-v1:${purpose}`),
      })
      const key = (from: string, usage: KeyUsage) => crypto.subtle.deriveKey(
        expand(from), secret, { name: 'AES-GCM', length: 256 }, false, [usage])
      async function channel(purpose: string, maxBytes: number) {
        const tx = await key(`${purpose}:${share}`, 'encrypt')
        const rx = await key(`${purpose}:${peer}`, 'decrypt')
        const additionalData = encoder.encode(`subkey-sound-v1:${purpose}`)
        const heard = new Set<string>()
        return {
          async seal(text: string) {
            const body = encoder.encode(text)
            if (!text.trim() || body.length > maxBytes) throw new Error(`Use 1–${maxBytes} bytes.`)
            const iv = crypto.getRandomValues(new Uint8Array(12))
            const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, tx, body)
            const packet = new Uint8Array(iv.length + cipher.byteLength)
            packet.set(iv)
            packet.set(new Uint8Array(cipher), iv.length)
            return packet
          },
          async open(packet: Uint8Array) {
            if (packet.length < 29 || packet.length > maxBytes + 28) throw new Error('Invalid packet.')
            const iv = packet.slice(0, 12)
            const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, rx, packet.slice(12))
            const nonce = iv.join('.')
            if (heard.has(nonce)) throw new Error('Already received.')
            heard.add(nonce)
            return new TextDecoder('utf-8', { fatal: true }).decode(plain)
          },
        }
      }
      const derive = async (purpose: string, bits: number) =>
        new Uint8Array(await crypto.subtle.deriveBits(expand(purpose), secret, bits))
      const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
      const scale = [1175, 1319, 1568, 1760, 2093, 2349, 2637]
      const notes = Array.from(await derive('riff', 40), n => scale.splice(n % scale.length, 1)[0])
      notes.push(1047) // Resolve the unique pentatonic phrase to C.
      return {
        check: hex(await derive('check', 64)).match(/.{4}/g)!.join(' '),
        mail: await channel('mail', limit),
        // Saving a recording pair must never preserve the short-lived text
        // or game keys. These non-exportable keys have distinct directions.
        async recordings() {
          return {
            channel: hex(await derive('recording-channel', 128)),
            tx: await key(`recording:${share}`, 'encrypt'),
            rx: await key(`recording:${peer}`, 'decrypt'),
          }
        },
        game: {
          ...await channel('game', 450_000),
          id: hex(await derive('rendezvous', 128)),
          tune: { notes, mask: Array.from(await derive('tags', 48), n => n & 3) },
        },
      }
    },
  }
}

export type Pair = Awaited<ReturnType<Awaited<ReturnType<typeof newKey>>['pair']>>
