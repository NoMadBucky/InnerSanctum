import assert from 'node:assert/strict'
import { test } from 'node:test'
import { observedPausedTrial, trialActivity } from './trial-state.mjs'

const admin = 'reviewer'
const list = (...users) => ({ users, total: users.length })
const check = (connections, files = list()) => trialActivity(admin, connections, files)

test('trial activity keeps only aggregate counts and checks both Resource Monitor lists', () => {
  assert.deepEqual(check(list(admin, 'another'), list('another')), { sessions: 0, files: 0 })
  for (const name of ['studiopilotread', ' STUDIOpilotDATA ', 'local\\StudioPilotRead',
    'studiopilotdata@example.invalid', 'ｓtudiopilotread']) {
    assert.deepEqual(check(list(admin, name, name)), { sessions: 2, files: 0 })
    assert.deepEqual(check(list(admin), list(name)), { sessions: 0, files: 1 })
  }
})

test('missing control, incomplete, ambiguous or capped lists cannot establish zero activity', () => {
  for (const connected of [list(), list('someone'), list('OTHER\\reviewer')]) {
    assert.equal(check(connected), undefined)
  }
  for (const invalid of [null, {}, { users: [admin] }, { users: [admin], total: 2 },
    { users: [admin], total: '1' }, list(admin, null), list(admin, ''), list(admin, 'foo\\'),
    list(admin, 'foo\\user\\name'), list(admin, 'invalid/name'), list(admin, 'studiopilot\u200bread'),
    list(admin, '—'), list(admin, '-'), list(admin, 'NAS\\Unknown'), list(admin, '***'),
    list(admin, 'studiopilotrea…'), list(admin, '...pilotread'), { ...list(admin), filtered: true },
    list(...Array(500).fill(admin))]) {
    assert.equal(check(invalid), undefined)
    assert.equal(check(list(admin), invalid), undefined)
  }
  assert.equal(trialActivity('NAS\\StudioPilotRead', list('NAS\\StudioPilotRead'), list()), undefined)
})

const start = Date.UTC(2026, 11, 23)
const at = ms => new Date(start + ms).toISOString()
function review() {
  const sample = ms => ({
    startedAt: start + ms,
    baseline: {
      at: at(ms + 1000), existing: 8, idsConfirmed: true, baselineMatches: true, accountsDisabled: 2, sessions: 0,
      trial: [
        { role: 'library', quota: 2048, used: 0, trial: ['ro', 'deny'] },
        { role: 'service', quota: 5120, used: 0, trial: ['deny', 'ro'] },
      ],
    },
    activity: { at: at(ms + 2000), ...check(list(admin)) },
  })
  return {
    signedInAt: start, first: sample(0), second: sample(32_000),
    signOut: { at: at(35_000), clickedSignOut: true, verified: true, desktop: false, login: true, activeAdmin: false },
  }
}

test('paused trial review requires two separate fresh observations followed by administrator sign-out', () => {
  const observed = result => observedPausedTrial(result, start + 36_000)
  assert.equal(observed(review()), true)
  for (const edit of [
    r => { r.signedInAt++ }, r => { delete r.first }, r => { r.second = r.first },
    r => { r.second.startedAt-- }, r => { r.second.activity.at = r.first.activity.at },
    r => { r.first.baseline.at = 'unknown' }, r => { r.first.activity.at = at(-1) },
    r => { r.signOut.at = at(33_000) }, r => { r.signOut.at = at(37_000) },
    r => { r.signOut.activeAdmin = true }, r => { r.signOut.verified = false }, r => { delete r.signOut },
  ]) {
    const result = review()
    edit(result)
    assert.equal(observed(result), false)
  }
  assert.equal(observedPausedTrial(review(), start + 300_000), true)
  assert.equal(observedPausedTrial(review(), start + 300_001), false)
})

test('either observation vetoes a paused result on drift, a reconnect or missing file evidence', () => {
  for (const key of ['first', 'second']) {
    for (const edit of [
      s => { s.baseline.idsConfirmed = false }, s => { s.baseline.baselineMatches = false },
      s => { s.baseline.accountsDisabled = 1 }, s => { s.baseline.existing++ },
      s => { s.baseline.trial[0].used++ }, s => { s.baseline.trial[1].quota++ },
      s => { s.baseline.trial[1].trial[0] = 'ro' }, s => { s.baseline.trial.reverse() },
      s => { s.baseline.sessions++ }, s => { delete s.activity },
      s => { s.activity.sessions = '0' }, s => { s.activity.files++ },
      s => Object.assign(s.activity, check(list(admin, 'studiopilotread'))),
      s => { s.activity.users = [admin] },
    ]) {
      const result = review()
      edit(result[key])
      assert.equal(observedPausedTrial(result, start + 36_000), false)
    }
  }
})

test('complete DSM lists with a dash for an open file user leave recovery unverified', () => {
  const result = review()
  for (const sample of [result.first, result.second]) {
    const activity = check(list(admin, 'another'), list('another', '-', '-'))
    assert.equal(activity, undefined)
    sample.activity = { at: sample.activity.at, ...activity }
  }
  assert.equal(observedPausedTrial(result, start + 36_000), false)
})
