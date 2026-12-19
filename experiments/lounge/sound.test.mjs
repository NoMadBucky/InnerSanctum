import assert from 'node:assert/strict'
import test from 'node:test'
import { modem } from './src/sound.ts'
import { limit, newKey } from './src/soundKeys.ts'

// Simulate a 48 kHz speaker and a separate mic. The start of the message
// deliberately doesn't line up with the worklet's 1024-sample boundaries.
async function hear(packet, rate, high = false) {
  const tx = await modem()
  const rx = await modem(rate)
  const waveform = tx.encode(packet, high)
  const signal = new Float32Array(Math.ceil(waveform.length * rate / 48000) + 8192)
  for (let i = 0; i * 48000 / rate < waveform.length - 1; i++) {
    const at = i * 48000 / rate
    const j = Math.floor(at)
    signal[1243 + i] = waveform[j] + (at - j) * (waveform[j + 1] - waveform[j])
  }
  for (let i = 0; i < signal.length; i += 1024) {
    const message = rx.decode(signal.subarray(i, i + 1024))
    if (message) return message
  }
  assert.fail(`No message decoded at ${rate} Hz`)
}

test('the invitation, reply and high-band discovery signal survive different microphone rates', async () => {
  for (const prefix of ['ski:', 'ske:', 'skb:']) {
    const packet = new TextEncoder().encode(prefix + '0123456789ab_-CD')
    for (const rate of [44100, 48000]) assert.deepEqual(await hear(packet, rate, prefix === 'skb:'), packet)
  }
})

test('paired mail survives the modem, is directional and is accepted once only in its own channel', async () => {
  const a = await newKey()
  const b = await newKey()
  const sender = await a.pair(b.share)
  const receiver = await b.pair(a.share)
  assert.equal(sender.check, receiver.check)
  const text = '🎵'.repeat(limit / 4)
  await assert.rejects(sender.mail.seal(text + '!'))
  const packet = await hear(await sender.mail.seal(text), 44100)
  await assert.rejects(sender.mail.open(packet))
  await assert.rejects(receiver.game.open(packet))
  const changed = packet.slice()
  changed[changed.length - 1] ^= 1
  await assert.rejects(receiver.mail.open(changed))
  assert.equal(await receiver.mail.open(packet), text)
  await assert.rejects(receiver.mail.open(packet))
})
