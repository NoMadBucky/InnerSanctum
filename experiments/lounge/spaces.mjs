import { l } from '@atproto/lex-schema'
import { memberspace } from '@atproto/lex-space'

// Draft fyi.lounge Lexicons. Local records use the same validators as a Space
// client, but keep JPEG bytes in SQLite until an author uploads a Space blob.
const date = l.string({ format: 'datetime' })
const subject = l.string({ format: 'uri' })
const text = maxLength => l.string({ maxLength })
const record = (name, fields) =>
  l.record('any', `fyi.lounge.${name}`, l.object({ ...fields, createdAt: date }))

export const note = record('note', {
  text: text(8000),
  drawing: l.boolean(),
  place: l.optional(text(320)),
  image: l.optional(l.blob({ accept: ['image/jpeg'], maxSize: 1_000_000 })),
})
export const reply = record('reply', { subject, text: text(4000) })
export const heart = record('heart', { subject })
export const pin = record('pin', { subject })
export const plan = record('plan', { name: text(240), details: text(2000), startsAt: date })
export const rsvp = record('rsvp', { subject })

export const lounge = l.space('any', 'fyi.lounge.room', [note, reply, heart, pin, plan, rsvp])

// Input to SpaceClient.createSpace, never a declaration that a local lounge
// has been created on a PDS. Only a verified authority can make that call.
export function spaceOptions(skey) {
  if (!lounge.isKey(skey)) throw new Error('Invalid lounge key')
  return { skey, policy: memberspace.policy.$build({}) }
}
