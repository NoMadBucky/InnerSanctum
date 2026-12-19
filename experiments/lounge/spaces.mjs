import { l } from '@atproto/lex-schema'
import { memberspace } from '@atproto/lex-space'

// Draft fyi.lounge Lexicons, shared by the local and Space stores.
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

// The type is unpublished. List each collection instead of relying on
// discovery, and request neither public repo writes nor Space deletion.
const collections = lounge.collections.map(c => `collection=${c.$type}`).join('&')
export const spaceScope = `atproto blob:image/jpeg space:${lounge.spaceType}?authority=*&manage=create&manage=update&${collections}`

// Personal address book, never part of the lounge or a public repository.
export const contact = l.record('any', 'party.subkey.contact', l.object({
  subject: l.string({ format: 'uri' }), createdAt: date, // Approved DID or private per-contact UUID URN.
  image: l.blob({ accept: ['image/jpeg'], maxSize: 1_000_000 }),
}))
export const addressBook = l.space('literal:self', 'party.subkey.contacts', [contact])
export const photoScope = `atproto blob:image/jpeg space:${addressBook.spaceType}?authority=self&manage=create&collection=${contact.$type}`

export function spaceOptions(skey) {
  if (!lounge.isKey(skey)) throw new Error('Invalid lounge key')
  return { skey, policy: memberspace.policy.$build({}) }
}
