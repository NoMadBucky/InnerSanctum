# How Atmosphere Groups and Cirrus fit together

**Design map · 2026-12-17.** [Atmosphere Groups](https://www.atmospheregroups.org/spec/)
defines how apps interact with a group account. [Cirrus](https://github.com/ascorbic/cirrus)
hosts one AT Protocol account on Cloudflare Workers. They meet at
[AT Protocol Spaces](https://atproto.com/guides/spaces). The [constitution
and ledger](Governance.md) determine who can act for the institution, even
if its host disappears.

## Where they overlap

![Cirrus and Atmosphere Groups share AT Protocol identity, OAuth, per-author records, Space credentials and sync.](Spaces.svg)

Both Cirrus and the [Groups reference server](https://github.com/bluesky-social/group-host/blob/8de8b58f5ae78416daa6682f910f1e92126ae4b1/docs/design/spaces.md)
can host Spaces, issue credentials, track writers and notify readers of
updates. The difference is who controls the account. Cirrus serves its
owner. A Groups host lets several people act for one group through roles.

**Single-account does not mean single-member.** One Cirrus deployment
can be the authority for several shared Spaces. Participants can keep
their accounts on independent personal data servers (PDSes). One Worker
per participant is unnecessary unless we also host each personal account
with Cirrus.

### One lounge, three accounts

```text
Alice's DID                     Group DID                     Bob's DID
Cirrus on Workers          Atmosphere Groups host          Another PDS
Alice's note and photo  →  Writer update notices  ←  Bob's reply and RSVP
                           Roles, policy, labels
```

The arrows carry notices. A reader gets a credential from the group host
and fetches the note from Alice's PDS and the reply from Bob's. When Bob
becomes ruler, the group DID, room URI and authors stay the same. Bob
acts for the group using his own account. He never signs in as Alice.

## What works off the shelf

* **One host runs a lounge.** [Cirrus Spaces](https://github.com/ascorbic/cirrus/blob/758b7bd8b8df0791cbfca164e264b5eed9822e53/docs/src/content/docs/concepts/spaces.md)
  with `memberspace` fits the [pilot](../README.md#at-protocol-spaces-pilot).
  Its one account can create rooms and grant or revoke read and write
  access by DID. This gives one person operational control. A room under
  Alice's personal DID still depends on her account.
* **One administrator runs a group.** The [reference group-host](https://github.com/bluesky-social/group-host/tree/8de8b58f5ae78416daa6682f910f1e92126ae4b1)
  gives the group its own account. Give Alice alone `admin`. For a
  cooperative handoff, test granting Bob that role and removing it from
  Alice in [one batch](https://github.com/bluesky-social/group-host/blob/8de8b58f5ae78416daa6682f910f1e92126ae4b1/docs/design/membership.md).
  It does not know that exactly one sovereign must reign or how to
  replace an incapacitated one. Its implementation is a Rust server
  with SQLite, separate from Cirrus.
* **Both together.** Prefer a Groups host for the organization and test
  Cirrus as a member's PDS alongside another provider. Only the group
  host needs to implement the group's role policy. The member's PDS
  needs compatible OAuth, service authentication and Spaces support.
  If everyone already has such an account, Cirrus is optional.
  This pairing is a proposed interoperability test, not a live result.

There is one authority per Space. The reviewed Cirrus release
(`@getcirrus/pds` 0.20.2, `@getcirrus/spaces` 0.3.0) recognizes [three
baseline policies](https://github.com/ascorbic/cirrus/blob/758b7bd8b8df0791cbfca164e264b5eed9822e53/packages/spaces/src/policy.ts).
It rejects unknown policies, including `org.atgrp.policy`. A `managedspace`
can ask an external service for read/write decisions via `checkAccess`.
That is a useful way to reflect ledger state, but does not implement group
accounts, group OAuth or the Groups API. The authority retains its own
access under every baseline policy.

For a future Workers-native group host, evaluate the [Cirrus engine](https://github.com/ascorbic/cirrus/blob/758b7bd8b8df0791cbfca164e264b5eed9822e53/packages/spaces/src/index.ts)
for Space routes, per-Space storage, the writer index, credentials and
staged blobs. Adding Groups policy, account management and authorization
would be engineering work. Cirrus's [standalone host](https://github.com/ascorbic/cirrus/blob/758b7bd8b8df0791cbfca164e264b5eed9822e53/plans/todo/standalone-space-host.md)
is a draft. A per-Space Durable Object cannot order an organization's
acts across all its rooms.

## What to reuse from Groups

The [beta specification](https://www.atmospheregroups.org/spec/#group-governance)
deliberately leaves governance to each group. Map one independent
organization to one group account. Bind its network DID to the founding
identity through a verified ledger entry. A change of hosting provider
or network keys does not create an organization or appoint anyone.

For example, `at:space/{groupDID}/fyi.lounge.room/{skey}` identifies
one room. A record appends `/{authorDID}/{collection}/{rkey}`. Keep the
room's institutional identifier distinct from its network address and
use the record CID when referring to an exact version.

Borrow an idea from [Quilt's community Spaces draft](https://github.com/fcjr/quilt/blob/66bd52d99fc349801ef4997a8ebe8a71bfbb5abe/docs/community-spaces.md#L42-L45):
bind a grant to the particular room created, not just its address. Use
the room DID and founding or creation entry. Identify roles by their own
DIDs, not display names. Moving the same room preserves its identity.
Recreating a room or role with the same name conveys no old grants.

| Need | Existing interface | Proposed Lounge use |
| --- | --- | --- |
| Presence | `org.atgrp.meta/self`, `about`, `config`, optional public `declaration` | Start with private metadata and invitation-only entry. Keep each lounge's own name. |
| Directory | `org.atgrp.members/self`, `space`, `rule`, `labeler` | Discover rooms, display rules and explain moderation. Keep confidential evidence out of these records. |
| Shared activity | A Space per activity type, under the group DID | Keep `fyi.lounge.room` and its six [collections](../spaces.mjs) for notes, Marginalia, replies, hearts, pins, plans and RSVPs. Other apps can build their own views. |
| Invitations | Invitee's `org.atgrp.inbox/self`, `invite`, `requestJoin`, cancellation and denial | Deliver an invitation outside the room. Check admission authority and consent before granting access, including automatic invite redemption. |
| Membership | Group writes `membership`; member writes `confirmation` | Show both sides. The member's confirmation concerns roster display; it cannot grant access, witness admission or finalize a ledger entry. |
| Delegation | `role`, `canAssign`, `org.atgrp.policy` and permission sets | Give a moderator label rights for the relevant room. Check the union of grants: a second role can add back a permission. |
| Group actions | Group OAuth after personal authentication | Keep personal posts under the author's DID. Use group sessions for group pins, labels and directory changes. Recheck the acting person's current powers on every write. |
| Personal actions | Service-authenticated `leaveGroup`, reports and appeals | Let a person act without a group admin session. Carry the separate constitutional exit proof when leaving the institution. |

The [pilot service](../space-service.mjs) currently expects a local room
owner matching the authority DID, supports only `memberspace` management
and rejects `leave`. Its [feed](../store.mjs) accepts pins from that owner.
For Groups, separate the group DID, the acting member and the author.
Keep basic Atmosphere sign-in separate from [Space OAuth permissions](https://atproto.com/guides/permission-requests#space-permissions).
Request management rights only for management work.

## From a confirmed act to a group change

Consider [Muni Town's Arbiter](https://zicklag.leaflet.pub/3msqp6t4djk2j).
Its [Roomy policy](https://github.com/muni-town/arbiter/blob/aeb95fefbbe242fa32f1fd1636ac7930784f968d/policies/roomy/roomy-default.rego#L1-L22)
can inspect the caller, account, method and request body. Its [recovery
administrator](https://github.com/muni-town/arbiter/blob/aeb95fefbbe242fa32f1fd1636ac7930784f968d/crates/arbiter-server/src/policy.rs#L14-L26)
can install policy. For Lounge, test the request checks but require a
valid amendment for a change to constitutional rules.

1. **Replay without making network calls.** From the verified history,
   derive who holds each power and which changes follow. Given the same
   evidence, two readers must agree even if the host reports different
   roles. Replaying a past admission must never reissue an old invitation.
2. **Check the exact request.** Match the caller, capacity, target room,
   operation and proposed values to the current authority. Check every
   write in a batch, including direct API requests and old sessions.
   A moderator allowed to label a note cannot add an admin grant to that
   request. An implementation must enforce this beyond the Lounge UI.
3. **Apply and verify.** Identify each change by organization, entry,
   operation and target. Check it is still due before each attempt.
   Read back the resulting grants. If the host disagrees, report the
   discrepancy and withhold affected access. Track confirmation, host
   enforcement and [key delivery](Succession.md) independently.

At [V3](Ledger.md#an-impasse-without-a-ruler), for example, the ledger
can prove Bob took office while the host is offline. On reconnect,
reconcile the current grants. If Bob has already handed over to Carol,
never briefly enable Bob's old permissions while catching up.

The [stock host blocks the last administrator from leaving](https://github.com/bluesky-social/group-host/blob/8de8b58f5ae78416daa6682f910f1e92126ae4b1/crates/group-host/src/group_members.rs#L133-L154)
(`LastConfigurer`). A constitution-aware host needs to represent a
vacancy, accept [self-witnessed exits](Witnesses.md#voluntary-withdrawal)
and install the [unanimous choice](Ledger.md#an-impasse-without-a-ruler)
without a session belonging to the former ruler. It must also handle the
last exit. These are concrete extensions to test before relying on the
host. The ledger and evidence must remain accessible independently.

## Moderation inside a room

Follow [Space moderation](https://atproto.com/guides/moderating-spaces)
and [Groups reporting and appeals](https://www.atmospheregroups.org/spec/#moderation).
For example, a member reports a Marginalia drawing. An authorized
moderator can publish a `com.atproto.label.record` as the group in the
drawing's own Space. Target its URI and, for one revision, its CID.

* Sync labels like records. Verify their source repository, scope and
  expiry. Ignore cross-Space labels. Respect the authority's `!takedown`
  in feeds, search, pins, previews and direct image reads. The pilot's
  six-schema reader currently skips undeclared label records.
* Keep reports private. Use the group queue, history and appeals, including
  appeals by former members. Never announce private subjects through a
  public labeler. Give moderators only the information they may read.
* Distinguish a host takedown, a group label, revocation of Space access
  and an institutional expulsion. Hiding a drawing does not erase its
  author's copy or remove the author's vote in a pending election.

## Sync and recovery

The pilot polls verified snapshots. Follow the [Space sync guide](https://atproto.com/guides/space-sync)
and [beta protocol](https://github.com/bluesky-social/proposals/blob/9624615ac48b9c77ee1a37967e3dc8c13865dfc9/0016-permissioned-data/README.md#sync)
when adding incremental sync:

1. Exchange a member's delegation token for a short-lived, key-bound
   Space credential. Discover writers with `listWriters`. It lists repos
   to pull, not all readers, members or witnesses. A silent member counts.
2. Pull each writer's initial snapshot from their PDS. Save its revision
   and verified state together. Treat notifications as prompts to fetch.
   There is no public firehose of Space records.
3. Fetch incremental changes with `listRepoOps`. Verify the resulting
   set against the authenticated commit. If history is missing or the
   state diverges, replace that repo from a verified `getRepo` snapshot.
   Recover gaps in Space notifications by listing changed writers. After
   72 hours, refresh the whole writer set because removals can disappear.
4. Follow public account and identity events separately. Stop serving
   inactive accounts. A suspended authority suspends its Spaces. A failed
   read proves neither deletion nor departure.
5. Check each viewer's current access, including when fetching blobs
   separately by CID. A shared sync credential is insufficient. Consider
   [jetstream-spaces](https://github.com/bluesky-social/jetstream-spaces)
   for private replay and live updates across many rooms.

### What a verified read proves

A [Space commit](https://github.com/bluesky-social/proposals/blob/9624615ac48b9c77ee1a37967e3dc8c13865dfc9/0016-permissioned-data/README.md#commit-authenticity)
authenticates the current set of records to the reader. Its message
authentication code uses a secret shared with that reader. The reader
could produce the same code, so it cannot convince an independent third
party that someone elected Bob. Nor does the set hash establish a history
of decisions. Keep the [post-quantum proofs](Cryptography.md) separate.

Each record belongs to one Space. Readers can fetch the whole Space.
Use separate Spaces for distinct audiences and encrypt confidential
records and attachments **before** upload. Restrict decryption keys
independently. Neither ordinary Spaces nor storage encryption at the host
keeps plaintext from the provider. Minimize identifying metadata too.

## Leaving and deletion

* **One member leaves.** Apply the confirmed exit, revoke sessions and
  grants, remove the writer and stop issuing new record keys to that
  person. Already issued Space credentials can remain usable until
  expiry. Recheck access locally. The author's own repo stays on their PDS.
  Track which permissions came from membership, office or an independent
  grant. Ending a witness seat alone need not change any room access.
  As [Quilt proposes](https://github.com/fcjr/quilt/blob/66bd52d99fc349801ef4997a8ebe8a71bfbb5abe/docs/community-spaces.md#L81-L94),
  record outstanding credentials and check each surviving access path.
* **The host changes.** Move group-controlled repos, blobs, policies and
  writer state. Reauthorize sync and compare records. [Groups migration](https://www.atmospheregroups.org/spec/#migration)
  does not standardize transfer of private moderation history, open
  requests or OAuth sessions. Plan explicitly for any required records.
  [Moving against an unwilling host](https://discourse.atmosphere.community/t/permissioned-data-adversarial-migration/976/8)
  requires independent control of network recovery, arranged in advance.
  Proving succession cannot by itself move a `did:plc` account.
* **The last member leaves.** Execute the [constitutional disposition](Ledger.md#the-last-exit).
  Under default deletion, close the group account and its Spaces, confirm
  deletion with the authority and purge synced copies and derived views.
  Check the [host's deletion result](https://github.com/bluesky-social/group-host/blob/8de8b58f5ae78416daa6682f910f1e92126ae4b1/docs/design/recovery.md#moving-and-deleting):
  with steward recovery keys it can leave the network DID intact. That
  cannot revive the organization. [Space deletion](https://github.com/bluesky-social/proposals/blob/9624615ac48b9c77ee1a37967e3dc8c13865dfc9/0016-permissioned-data/README.md#space-deletion)
  does not erase members' own records. Never reuse the old Space URI:
  surviving records could become readable again.

## Interoperability exercises

1. Compare a Cirrus `memberspace` with a group-host room using the same
   two fictional users. Check a note, reply, image and label from two apps.
   Verify a moderator cannot grant themselves administrative powers.
2. Miss a writer removal and a takedown while offline. Rebuild from a
   fresh inventory and check search results and direct blob reads.
3. Replay the vacancy with the original host unavailable. Restore the
   group view from verified acts, deny the old ruler's session and verify
   the same group and room identifiers after succession.
4. Compare one member leaving, the authority being suspended and the
   last member leaving. Only the last invokes constitutional disposition.
   Check default deletion and a constitution that names an archive.
