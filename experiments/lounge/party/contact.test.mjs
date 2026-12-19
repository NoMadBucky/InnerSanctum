import assert from 'node:assert/strict'
import test from 'node:test'
import { Store } from '../store.mjs'
import { Contact } from './contact.mjs'

test('administrator mail has one private destination, generic failures and bounded attempts', async t => {
  const store = new Store(':memory:')
  t.after(() => store.db.close())
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const to = 'private@example.test'
  const sent = []
  const contact = new Contact(store, { SUBKEY_CONTACT_TO: to, EMAIL: { async send(data) {
    if (data.text.includes('fail')) throw new Error(`Could not send to ${to}`)
    sent.push(data)
  } } })
  const body = { message: 'Plain text <tag>', email: 'guest@example.test' }
  for (const extra of [{ to }, { email: 'x@y.test\nBCC: z@y.test' }, { website: 'robot' }, { message: ' ' }]) {
    await assert.rejects(contact.send({ ...body, ...extra }, 'source'), { status: 400 })
  }
  await contact.send(body, 'source')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, to)
  assert.equal(sent[0].replyTo, body.email)
  assert.equal(sent[0].html, undefined)
  await assert.rejects(contact.send({ message: 'fail' }, 'source'), err => err.status === 503 && !err.message.includes(to))
  await contact.send(body, 'source')
  await assert.rejects(contact.send(body, 'source'), { status: 429 })
  t.mock.timers.tick(3_600_000)
  await contact.send(body, 'source')
  for (let i = 0; i < 26; i++) await contact.send(body, String(i))
  await assert.rejects(contact.send(body, 'different'), { status: 429 })
  t.mock.timers.tick(86_400_000)
  await contact.send(body, 'different')
})
