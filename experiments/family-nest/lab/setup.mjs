import assert from 'node:assert/strict'
import { changeHandles, openFamily } from './family.mjs'
import { groupHandle, members } from './roster.mjs'

const mode = process.argv[2]
assert.ok(['setup', 'check', 'handles', 'restore-test-handles'].includes(mode),
  'Usage: node family/setup.mjs setup|check|handles|restore-test-handles')
const legacy = mode === 'restore-test-handles'
if (mode === 'handles' || legacy) await changeHandles(legacy)
const { group, seats, calendar, checkins } = await openFamily({ setup: mode === 'setup', check: true, legacy })
const expected = await calendar.snapshot(seats.get('natalie'))
for (const { id, handle, port, admin } of members) {
  const member = seats.get(id)
  assert.deepEqual(await calendar.snapshot(member), expected)
  await checkins.snapshot(member)
  console.log(`${legacy ? `${id}.test` : handle} (:${port}, ${admin ? 'admin' : 'member'}): ${member.did}`)
}
console.log(`${groupHandle} (:2600): ${group}`)
console.log('Verified three PDSes, pinned identities, fixed roles, private Spaces and the shared agenda.')
