import assert from 'node:assert/strict'
import { openFamily } from './family.mjs'
import { groupHandle, members } from './roster.mjs'

const mode = process.argv[2]
assert.ok(['setup', 'check'].includes(mode), 'Usage: node family/setup.mjs setup|check')
const { group, seats, calendar, checkins } = await openFamily({ setup: mode === 'setup', check: true })
const expected = await calendar.snapshot(seats.get('natalie'))
for (const { id, port, admin } of members) {
  const member = seats.get(id)
  assert.deepEqual(await calendar.snapshot(member), expected)
  await checkins.snapshot(member)
  console.log(`${id}.test (:${port}, ${admin ? 'admin' : 'member'}): ${member.did}`)
}
console.log(`${groupHandle} (:2600): ${group}`)
console.log('Verified three PDSes, pinned identities, fixed roles, private Spaces and the shared agenda.')
