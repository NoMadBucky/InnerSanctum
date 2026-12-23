---
type: Reference
title: Subkey storage review
description: Data ownership, device recovery and options for scaling the pilot.
tags: [subkey, cloudflare, sqlite, storage, recovery, atproto]
sources:
  - resource: /experiments/lounge/party/README.md
  - resource: /experiments/lounge/party/worker.mjs
  - resource: /experiments/lounge/party/membership.mjs
  - resource: /experiments/lounge/personal.mjs
  - resource: /experiments/lounge/store.mjs
  - resource: /experiments/lounge/src/noteKeys.ts
generated: { by: openai/gpt-6.3-astra, at: "2026-12-22" }
---

# Subkey storage review

**Recommendation:** keep one authority for admissions and lounge access
during the invite-only pilot. Prioritize a recovery rehearsal and explicit
device-loss behavior. Measure the cost of loading full lounges before
moving data out of SQLite.

Scope: `subkey.party` source reviewed 2026-12-22, with 39 local tests
passing. The [registry](../project-registry.md) records a 2026-12-20
release. No live database, member data, cost, backup or performance was
examined. These are design recommendations for review.

## What lives where

| Authority | Contents and lifetime | Implication |
| --- | --- | --- |
| [Worker and Durable Object](../experiments/lounge/party/worker.mjs) | `subkey-party` routes to `COUNTS` → `DoorCounts` → named instance `subkey`. The [SQLite adapter](../experiments/lounge/party/sqlite.mjs) provides synchronous transactions. | Preserve binding, class and instance identity. Revocation and room changes can commit together. A single busy object affects the whole pilot. |
| [Identity and membership](../experiments/lounge/party/membership.mjs) | Accounts, linked DIDs, passkey public credentials, session hashes, immutable admission lineage, encounters and reciprocal connections are separate. Pending OAuth state expires after ten minutes. Alarms prune temporary rows. | Signing in identifies a person. Admission and current room access still require the ledger. A browser's session cookie is sensitive. |
| [Lounges](../experiments/lounge/store.mjs) and [personal data](../experiments/lounge/personal.mjs) | Membership, guestbook JSON, replies, image BLOBs, saves, shared profiles, cards and preferences live server-side. Chat, presence, one-time pins and active calls are transient. | Room content is readable by the service. Disconnecting removes access; authored contributions can remain in a former lounge. Reclaiming posts can cascade to replies, images and saves. |
| [Sonic mail](../experiments/lounge/sonic.mjs) | The server records pairs, sender, recipient, channel, expiry and waiting ciphertext for up to seven days. The [browser](../experiments/lounge/src/noteKeys.ts) stores pair keys and delivered encrypted packets in IndexedDB. Pickup acknowledges after local commit. | Restoring a login does not recover device keys or delivered mail. Clearing site data may lose the only copy. A downloaded copy is plaintext. |
| [Usage](../experiments/lounge/budgets.mjs) and [visits](../experiments/lounge/party/counts.mjs) | Member payload quota is 10 MB; image limits are 25 MB per lounge and 500 MB overall. Waiting mail has its own 100 MB ceiling. Visit hashes expire; the invitation histogram is a daily snapshot. | Payload, allocated SQLite bytes and provider usage measure different things. A quota decrease need not shrink the database. |

The [Worker guide](../experiments/lounge/party/README.md#authority-and-persistence)
describes identity-only AT Protocol OAuth. Private contact-photo saves to a
PDS remain gated. The Reading Room [Spaces](../workspace/atproto-spaces.md),
the local Lounge Space experiment and the public `lounge.fyi` redirect
are separate. None provides a replica of Subkey's private database.

## Priorities and acceptance checks

1. **Recovery first.** A Worker rollback retains the database. Confirm
   available point-in-time recovery, retention and recovery objectives
   with the owner. Rehearse a restore in isolation using fictional accounts,
   room access changes and sample attachments. Document schema versions
   and reversible migrations. Verify founder binding, foreign keys, image
   references, membership and quota totals. Invalidate sessions, pending
   authorizations, meeting codes and movie passes. Reconcile revocations,
   deletions, acknowledged mail and expiry after the restore point before
   reopening. Record data loss and elapsed recovery time.
2. **Make retention visible.** Show where each kind of data lives and
   what removing a connection, reclaiming posts or losing a device does.
   Preview the number of affected replies before cascading deletion.
   Rehearse interrupted pickup, private browsing, full device storage and
   sign-in on a new device. Default to re-pairing. A future encrypted
   device transfer needs explicit consent and a loss-of-key policy.
3. **Measure repeat work.** `Store.home()` reads members and every record
   per joined room, ordered by row ID. `PersonalStore.home()` also
   computes quota. [WebSocket invalidations](../experiments/lounge/party/sockets.mjs)
   can trigger repeat reads. Profile row reads, response size and p95
   latency by room size on synthetic data. Check query plans for membership
   by person, recipient mail and expiry. Prefer summaries, lazy room reads
   and cursor paging with stable ordering before maintaining more indexes
   or counters. Test replies, saves, unread markers and revocation between
   pages. Record counts and timings only.
4. **Separate large media only on evidence.** If byte limits or read costs
   justify object storage, keep ownership, access checks, digests, quotas
   and deletion state in SQLite. Stage private objects, verify, commit a
   reference, then reconcile abandoned uploads and failed deletions.
   Recheck current membership on every read. Exercise a coordinated
   restore before migrating. Splitting rooms across objects also needs a
   revocation protocol and a way to reconcile member-wide quotas.
5. **Offer portability selectively.** A consented export of one's own
   posts or a published profile could use an owner-controlled Space.
   Keep admission, enforcement, session credentials, private contact
   graphs and mailbox keys in their current trust domains. Publish nothing
   automatically. Agree on who can retract copies before a pilot.

Keep service records in the application. The [knowledge bundle](knowledge.md)
should describe decisions, evidence, restore procedures and open questions
without ingesting conversations or personal media.
