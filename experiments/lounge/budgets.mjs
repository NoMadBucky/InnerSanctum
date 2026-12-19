import { Problem } from './store.mjs'

// Decimal bytes. The member budget follows the author across rooms, aliases
// and devices. Room and project photo limits remain independent backstops.
export const pilotLimits = { member: 10_000_000, room: 25_000_000, total: 500_000_000 }

// Count the actual stored payloads, not base64 or client-supplied sizes.
// Expiry releases space even before the next cleanup alarm. Cascading deletes
// (including other authors' replies) need no separate counter reconciliation.
export function storageUsage(store, person) {
  const { lounge, former, cards, mail } = store.db.prepare(`SELECT
    coalesce(sum(size),0) AS lounge,
    coalesce(sum(size) FILTER (WHERE room NOT IN (SELECT room FROM members WHERE person=?)),0) AS former,
    (SELECT coalesce(sum(length(CAST(content AS BLOB))),0) FROM subkey_cards WHERE sender=?) AS cards,
    (SELECT coalesce(sum(length(packet)),0) FROM sonic_notes WHERE sender=? AND expires>?) AS mail
    FROM (SELECT r.room, length(CAST(r.value AS BLOB)) + coalesce(length(i.bytes),0) AS size
      FROM records r LEFT JOIN images i ON i.id=r.id WHERE r.author=?)`)
    .get(person, person, person, Date.now(), person)
  return { used: lounge + cards + mail, limit: store.limits.member ?? pilotLimits.member, lounge, former, cards, mail }
}

export function checkStorage(store, person, added) {
  if (added <= 0) return
  const { used, limit } = storageUsage(store, person)
  if (used + added > limit) {
    throw new Problem('Not enough hosted space. Remove an old post or withdraw waiting mail, or check storage in Your profile.', 413)
  }
}

// Requested explicitly by the operator, never computed for every live view.
// SQLite's allocation also includes indexes, credentials and free pages.
export function hostedTotals(db) {
  return db.prepare(`SELECT
    (SELECT coalesce(sum(length(bytes)),0) FROM images) AS imageBytes,
    (SELECT coalesce(sum(length(CAST(value AS BLOB))),0) FROM records) AS recordBytes,
    (SELECT coalesce(sum(length(CAST(content AS BLOB))),0) FROM subkey_cards) AS cardBytes,
    (SELECT coalesce(sum(length(packet)),0) FROM sonic_notes WHERE expires>?) AS mailBytes`).get(Date.now())
}

// Run inside the same write transaction as the post. SQLite can measure
// BLOB lengths without loading the images. Deleting a post frees its quota.
export function checkUpload(db, room, bytes, limits) {
  const { used, total } = db.prepare(`SELECT
    coalesce(sum(length(i.bytes)) FILTER (WHERE r.room=?),0) AS used,
    coalesce(sum(length(i.bytes)),0) AS total
    FROM images i JOIN records r ON r.id=i.id`).get(room)
  if (used + bytes > limits.room || total + bytes > limits.total) {
    throw new Problem('Photo storage is full. You can still post text or remove older images.', 413)
  }
}
