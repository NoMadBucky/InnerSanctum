---
type: Reference
title: AT Protocol Spaces
description: Private group discovery, verified records, permissions and CRUD across providers.
tags: [integration, atproto, spaces, oauth, airspace, colibri, hawaii]
sources:
  - resource: /workspace/reading.mjs
  - resource: /workspace/spaces.mjs
  - resource: /workspace/spaces/provider.mjs
  - resource: /workspace/spaces/provider.spec.mjs
  - resource: /experiments/atmosphere-groups/README.md
  - resource: https://atproto.com/guides/spaces-data
  - resource: https://atproto.com/specs/permission
  - resource: https://atproto.com/guides/space-sync
  - resource: https://www.atmospheregroups.org/spec/
  - resource: https://github.com/danielroe/airspace/tree/260a3adfb1e743d74fc665d76ac13fe665484585
  - resource: https://colibri.social/docs/developers/architecture/spaces/
  - resource: https://github.com/colibri-social/colibri.social/tree/9013d46879d2dc45823b80ba96f0d7fbc11ecd58
  - resource: https://github.com/colibri-social/api/tree/9d7166045c05aafcac9ee21ad6dc38e073ddabe1
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# AT Protocol Spaces: read access and CRUD reference

This describes the public beta as reviewed on 2026-12-22. Inner Sanctum's
[reader](spaces/provider.mjs) uses the AT Protocol SDK. The [Photos reader](synology-photos.md)
is separate. A Synology Shared Space has no connection to an AT Protocol
Space.

## What the dashboard can read

The [OAuth request](https://atproto.com/guides/permission-requests#space-permissions)
is `atproto space:*?authority=*&action=read`. The first wildcard covers
Space types. `authority=*` includes other people's Spaces. `read` covers
the readable repositories of other members as well as your own.
`read_self` alone would miss them. Omitting `action` would request write
privileges. An app password cannot authorize Spaces.

1. **Discover.** Page through `com.atproto.space.listSpaces` with `cursor`.
   An account's personal data server (PDS) lists Spaces the account
   controls or has written to. A read-only member may need an invitation
   or a URI from another app. The reader accepts a Space URI directly.
2. **Resolve.** A Space URI is `at:space/{authority}/{spaceType}/{skey}`.
   The authority is a DID. Its PDS hosts the Space and applies the access
   policy. The SDK obtains a delegation token from the signed-in account's
   PDS and exchanges it at the host for a short-lived Space credential.
   A host can require a specific app or deny access.
3. **Choose an author.** `listWriters` lists repositories. A writer set
   and a membership list answer different questions. Apply `repoRemoved`
   events and use the most recent entry for each DID. A reader who has
   never contributed may have no repository.
4. **Browse.** Call `listRecords` with `space`, `repo`, `cursor` and
   optionally `collection`. The dashboard searches the pages already
   loaded for the selected writer. A metadata-only client can request
   `excludeValues=true`. `listBlobs` separately enumerates attachment CIDs.
   A record URI extends the Space URI by `/{author}/{collection}/{rkey}`.
5. **Inspect.** Listing is for discovery. The SDK checks an individual
   `getRecord` response against the writer's host. The dashboard also
   checks the listed CID before displaying JSON. It displays unknown
   Lexicons as data without assuming their fields implement a known schema.
   The writer's DID establishes authorship; a field named `author` cannot.
6. **Preview.** Reread the record, confirm the blob is still referenced and
   fetch it via `getBlob` from that author's PDS. The SDK verifies the CID.
   The dashboard checks the declared length when available. It previews
   common browser media and plain text. Other formats use an attachment
   download. The helper has a 32 MiB response limit.

The [native sign-in](README.md#at-protocol-spaces) uses the SDK's OAuth
client, PKCE, DPoP and one-use state. The Mac checks the returned DID and
scope. A pending login expires after five minutes or when the initiating
dashboard grant ends. The connected provider process keeps its session
in memory until disconnection or exit. No AT Protocol password, signing
key or token goes in the project's `.env`. The browser receives a local
connection ID. Read requests carry the normal dashboard grant.

Opening each selection checks current access again. An inaccessible
Space has no public-record fallback. Leaving Account & Spaces or locking
clears the displayed data. Spaces use access control; they do not promise
end-to-end encryption. Anyone already able to view a file can keep a copy.

## Airspace and Colibri

**Public source review · 2026-12-23.** In [Areas](reading.mjs), use
**ATProto Spaces** for permissioned records and groups. Keep identities,
public feeds and the wider network under **Atmosphere & ATProto**.
Neither area grants access. This review used no account or live group data.

**[danielroe/airspace](https://github.com/danielroe/airspace)** is an
[MIT-licensed](https://github.com/danielroe/airspace/blob/260a3adfb1e743d74fc665d76ac13fe665484585/LICENCE)
TypeScript client for public PDS collections and private drafts. Its
[Space backend](https://github.com/danielroe/airspace/blob/260a3adfb1e743d74fc665d76ac13fe665484585/src/space.ts)
calls `com.atproto.space.listRecords` for one repo and collection at a time.
Borrow its [`defineSpace` model](https://getair.space/docs/model) to label
known record types after Inner Sanctum's SDK verifies them. Airspace's
[Spaces guide](https://getair.space/docs/spaces) still describes the alpha;
check compatibility against the [public beta](https://atproto.com/blog/the-spaces-public-beta-is-now-live).
`publish()` copies a draft to the public repo by default.
[`scopesFor`](https://github.com/danielroe/airspace/blob/260a3adfb1e743d74fc665d76ac13fe665484585/src/scopes.ts)
defaults to `manage=create` for the user's own Spaces and omits `action`,
so even disabling management leaves record writes in the request.

**[Colibri](https://colibri.social/)** licenses its [chat client](https://github.com/colibri-social/colibri.social/blob/9013d46879d2dc45823b80ba96f0d7fbc11ecd58/LICENSE)
and [AppView](https://github.com/colibri-social/api/blob/9d7166045c05aafcac9ee21ad6dc38e073ddabe1/LICENSE) under MIT.
One community DID controls several [Space types](https://github.com/colibri-social/api/tree/9d7166045c05aafcac9ee21ad6dc38e073ddabe1/packages/lexicons/lexicons/social/colibri/beta):

- The public `social.colibri.beta.community.host` record names the
  managing AppView. An [invitation preview](https://colibri.social/docs/developers/architecture/spaces/#policies)
  can show the community name. The [provisioning code](https://github.com/colibri-social/api/blob/9d7166045c05aafcac9ee21ad6dc38e073ddabe1/packages/community/src/provisioning.ts#L135-L142)
  enables public reads of `community.profile` only for discoverable communities.
- `community.members` holds members and roles. The AppView answers
  `com.atproto.managedspace.checkAccess` [separately for each channel and thread](https://github.com/colibri-social/api/blob/9d7166045c05aafcac9ee21ad6dc38e073ddabe1/packages/community/src/access.ts).
  Members write `social.colibri.beta.message` in their own channel repos.
  The AppView can [host those repos](https://colibri.social/docs/developers/architecture/hosting/)
  when a PDS lacks Spaces. A raw record browser cannot reproduce Colibri's
  [moderated history](https://colibri.social/docs/developers/architecture/moderation/).

[Atmosphere Groups](https://www.atmospheregroups.org/spec/) uses separate
Lexicons. An optional public `org.atgrp.declaration` identifies a group.
[Reading Room](../experiments/atmosphere-groups/README.md#private-from-the-first-write)
restricts both `org.atgrp.meta/self` and `org.atgrp.members/self` to members.
Its [bookmarks](spaces.mjs) confer no rights in either system.

**Evaluate offline first.** Mock one read-only channel at
`at:space/{communityDID}/social.colibri.beta.channel.text/{tid}` with two
writers sharing a record key. Match the full record URI and CID. A changed
CID, removed writer, denied read or uncertain moderation must leave the
message hidden. Keep private data out of Reading, Chat and persistent
storage. Leave conversation history in Colibri.

Before any live trial, the [provider](spaces/provider.mjs) would need
separate support for `action=read` restricted to one authority DID, Space
type and `skey`. It currently accepts only the wildcard read grant above.
`collection` limits writes; a read covers the whole permitted Space.
Get owner approval for the exact target, read, verification and revocation.
Skip Colibri's [messaging permission set](https://github.com/colibri-social/api/blob/9d7166045c05aafcac9ee21ad6dc38e073ddabe1/packages/lexicons/lexicons/social/colibri/beta/permissionMessaging.json):
it includes writes. A [Colibri bridge](https://colibri.social/docs/developers/bridges/building-a-bridge/)
requires its own identity and admin registration, can relay private messages
and writes incoming messages as the community. No bridge is configured here.

## Create, read, update and delete in another application

The following are protocol and SDK capabilities. Inner Sanctum implements
the reads above. It has no record, membership or management write routes.
Method names below use `com.atproto.space.` unless otherwise specified.

| Resource | Create | Read | Update | Delete |
| --- | --- | --- | --- | --- |
| Space | `createSpace` with `spaceType`, optional `skey` and `policy` | `listSpaces`; authority `getSpace` | `updateSpace` replaces the policy | `deleteSpace` deletes the Space and authority's repo |
| Membership | `com.atproto.memberspace.putMembers` | `com.atproto.memberspace.listMembers` | `putMembers` changes read/write rights for DIDs | `com.atproto.memberspace.removeMembers` |
| Writer set | An authorized write creates a writer entry | `listWriters` | Repository revisions advance the entry | `removeWriter` removes visibility in the set; an authorized write can add it back |
| Record | `createRecord` with `space`, `repo`, `collection`, `record` and optional `rkey` | `listRecords`, `getRecord` | `putRecord` creates or replaces at a specified `rkey` | `deleteRecord` by key; `clearRecords` operates on the account's whole Space repo |
| Batch | `applyWrites` create operations | Check resulting records and revisions | `applyWrites` update operations | `applyWrites` delete operations |
| Attachment | `com.atproto.repo.uploadBlob`, then reference the blob in a Space record | `listBlobs`, `getBlob` | Upload replacement bytes and change the record reference | Remove the reference; confirm retention with the PDS |

- **Scope.** A writer needs the specific record actions `create`, `update`
  or `delete` for the required collections. Published Space Lexicons can
  declare those collections. List them explicitly for unpublished types.
  Blob uploads need separate `blob:` permission for the media type.
  Management uses `manage=create`, `manage=update` or `manage=delete`.
  The authority manages the Space. A read grant alone confers none of
  those management powers.
- **Ownership.** Record writes always target the signed-in author's own
  repo. An authority removing a member, excluding a writer from discovery
  and an author deleting a record are distinct operations. Deleting a
  Space does not guarantee erasure of every writer's copies. `clearRecords`
  preserves configuration-derived records in the authority's repository.
- **Policy.** A personal Space is private to its authority. A member Space
  uses invited DIDs and rights. A managed Space delegates policy to an app.
  Changing the policy type can discard the prior policy's state, including
  the membership list. A policy replacement can overwrite concurrent edits.
- **Consistency.** `applyWrites` is a transaction within one Space repo.
  A blob upload, a write by a different author and a change on a NAS
  are separate operations. Keep stable item IDs, reconcile on retries and
  test partial failure. For a full verified index, use the SDK's repository
  snapshot and sync APIs. Each writer's PDS serves its own data. The public
  firehose cannot backfill private content.

## Hawaii trip app

The [existing album](../experiments/family-nest/identity/README.md#family-album)
allows sharing by all members and removal by the sender or administrator.
With a member Space, family participants could contribute from their own
accounts. Store the trip item ID, author DID, Space URI, collection, key
and current CID. An authorized app can hide an item from the trip view
under its moderation policy. An administrator cannot promise removal from
another author's repository. Agree on that distinction before replacing
the existing album's deletion behavior.

Keep the trip's explicit sharing step, size checks and metadata stripping.
Select a processed copy for any export. The owner must choose the audience
before media crosses from the NAS into a Space. Avoid public references
to private trip details. No trip service or account was changed.

## Evidence

The [SDK tests](spaces/provider.spec.mjs) use simulated authorization and
resource servers. They exercise the real OAuth client, a local callback,
directory discovery, a second writer, removed writers, nested attachments
and rejection of mismatched bytes. Browser tests use simulated records.
On 2026-12-22 a live, read-only OAuth grant returned an empty account
directory. Direct URIs on a different host opened both Reading Room
Spaces: three group-profile records and six membership records. An
individual record from each was verified. No discussion Space, live
attachment or mutation was verified. [Subkey](../docs/subkey-storage.md)
uses a separate membership database.

The [dashboard](spaces.mjs) offers the two pinned Reading Room shortcuts
after authorization. They still require host approval on each access.
The native callback is on the server Mac's loopback interface. A browser
on a different Mac needed a separately approved, one-time transfer in
memory. Use a browser on the host for normal authorization. No callback
forwarding, saved tokens or automatic reauthorization are configured.

- [Spaces data and SDK operations](https://atproto.com/guides/spaces-data)
- [Space permission parameters](https://atproto.com/specs/permission)
- [Space sync and repository verification](https://atproto.com/guides/space-sync)
- [Space Lexicons](https://github.com/bluesky-social/atproto/tree/main/lexicons/com/atproto/space)
- [TypeScript SDK](https://github.com/bluesky-social/atproto/tree/main/packages/lex/lex-space)
