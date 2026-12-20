import assert from 'node:assert/strict'
import test from 'node:test'
import { lakeTime } from './src/lakeTime.ts'

const at = utc => lakeTime(new Date(utc + 'Z'))

test('the reported Lake Laura freeze takes precedence at Central midnight; thaw is estimated', () => {
  assert.equal(at('2026-12-16T05:59').view, 'Moonlight')
  assert.equal(at('2026-12-16T06:00').view, 'Winter')
  assert.equal(at('2027-04-21T04:59').view, 'Winter')
  assert.equal(at('2027-04-21T05:00').view, 'Moonlight')
  assert.equal(at('2027-12-05T06:00').view, 'Winter')
})

test('twilight follows the sun rather than fixed hours or the visitor’s time zone', () => {
  assert.deepEqual(['01:50', '06:00', '10:10', '18:00'].map(h => at(`2027-06-21T${h}`).view),
    ['Sunset', 'Moonlight', 'Sunrise', 'Daylight'])
  assert.deepEqual(['22:15', '06:00', '13:35', '18:00'].map(h => at(`2026-12-20T${h}`)),
    [4, 5, 6, 7].map(winterPanel => ({ view: 'Winter', winterPanel })))
})
