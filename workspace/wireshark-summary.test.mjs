import assert from 'node:assert/strict'
import { test } from 'node:test'
import { summarizeFrames } from './wireshark-summary.mjs'

test('Wireshark summary groups both directions, includes IPv6, and counts analysis flags once', () => {
  const metadata = [
    ['1700000001.25', '90', '192.0.2.1', '192.0.2.2', '', '', '0', '', '1', '1'],
    ['1700000000', '50', '192.0.2.2', '192.0.2.1', '', '', '1', '', '', ''],
    ['1700000001', '72', '', '', '2001:db8::1', '2001:db8::2', '', '', '', ''],
    ['1700000000.5', '64', '', '', '', '', '', '', '', ''],
  ].map(row => row.join('\t')).join('\n')
  assert.deepEqual(summarizeFrames(metadata), {
    version: 1, frames: 4, bytes: 276, durationMs: 1250, resets: 1, retransmissions: 1,
    pairs: [
      { a: '192.0.2.1', b: '192.0.2.2', frames: 2, bytes: 140 },
      { a: '2001:db8::1', b: '2001:db8::2', frames: 1, bytes: 72 },
    ],
  })
  assert.throws(() => summarizeFrames('not metadata'), /metadata/)
  assert.equal(summarizeFrames('').frames, 0)
})
