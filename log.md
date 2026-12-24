# InnerSanctum Change Log

## 2026-12-23

* **[Private dashboard release](workspace/README.md#project-map) · 18:15 CST.**
  Published the Project map, File X-Ray, recursive Orb, Home and feed
  updates, optional Inbox and [Gather photos](workspace/README.md#gather-photos)
  on the Mac Studio. Only `local.innersanctum.workspace` restarted.
  All 203 workspace tests passed on source snapshot `f1280149c2885b01`.
  The entry page and 52 assets matched on localhost, the loopback backend
  and private HTTPS. A fresh browser stayed at the passkey screen.
  Private files and requests without a grant remained blocked. Tailscale
  routes, Docker containers and Unsloth were unchanged. The previous
  release was retained; rollback was unnecessary. Signed-in tests used
  disposable data. No mailbox setup, NAS trial or media migration.
* **[Project map](workspace/library-design.md):** Connected the Orb to
  project activity, progress, next steps and [source coverage](workspace/data-sources.md).
  Added grouped file browsing, File X-Ray, private covers and owner links.
  **Between projects** shows the role and evidence at each end. Verified
  navigation with fictional projects and disposable files. The map uses
  the existing reader permissions.
* **[Home](docs/home-design.md):** Reflected the lake and floating Orb
  inside the sunset marble. Added the schedule shortcut, section controls,
  public Bluesky Following, 12-headline pages, Hacker News Top/New and
  on-demand GitHub Trending for Python this month. Tested the optional
  [Inbox](workspace/mailbox.md) with simulated mail and Keychain services.
* **Research:** Added [graph tools](workspace/graph-research.md),
  [Finance Plan](workspace/finance.md) and [Airspace and Colibri](workspace/atproto-spaces.md#airspace-and-colibri)
  to searchable briefs. Included the Aura frame and Oasis side table in
  [Home Hub planning](workspace/home-assistant.md).
* **[NAS rehearsal](workspace/immich/README.md#nas-trial-approval):**
  Verified guest storage checks with isolated Samba. Paused before mounting
  Synology. Both trial accounts remained disabled and both shares empty.
  Existing share permissions matched the baseline. Resuming or removing
  trial resources requires separate approval.
* **[Home design approved](docs/home-design.md):** Set Daily as the
  starting layout. Gallery opens the poster shelf and Agenda leads with
  tasks and appointments. Added layout search in the Palantir and kept
  the selection local to each signed-in tab. Fixed poster navigation,
  keyboard focus on resize and calendar warnings that outlasted a
  shorter event. Publication remains separate.
* **Photos and Home prototype:** Added a signed-in [sample library](workspace/README.md#try-the-photos-sample)
  with [public-domain photos and video](workspace/photo-samples/README.md),
  filters, adjustable grid, comparison, filmstrip and temporary favorite
  and album changes. Added a [standalone offline build](workspace/photo-samples/offline.mjs).
  Refined the desktop layout switcher, phone navigation
  and calendar. No owner media, storage changes or publication.
* **Global photos plan:** Made [access, viewing and organization](workspace/global-photos.md)
  the active brief for the whole collection. Added a [source inventory and
  NAS verification procedure](workspace/photo-inventory.md), a [Lightroom bulk
  export checklist](workspace/lightroom.md#bulk-export) and tests to run
  before choosing a viewer. No new media access, export or NAS changes.
* **Archive:** Planned an [independent album restore](workspace/lightroom.md#rehearse-one-album)
  and added a [source register](workspace/archive-catalog.md) for old USB
  drives, backups, other files and physical collections. Documented later
  [storage and family access decisions](workspace/media-archive.md).
* **Workspace source:** Added [three Home layouts](docs/home-design.md),
  Palantir navigation, project posters and dated updates, a private
  [cabin study](docs/3d-home.md), neutral calendar overlaps and local
  interest matches. Added active interest names to Palantir search.
  Renamed the gallery **Media assets**, preserving links.
* **Future development:** Added [searchable briefs](workspace/index.md#future-development)
  for Notion, Logseq, Obsidian, mailbox.org, Logic Pro, local inference
  and Home Hub, including network management and TV control. Updated the
  [knowledge and recovery guide](docs/knowledge.md). No new connections
  or deployment in this revision.

## 2026-12-22

* **Knowledge:** Indexed the [integration guides](workspace/index.md) as
  project OKF concepts and added a [filing and search plan](docs/knowledge.md)
  and [Subkey storage review](docs/subkey-storage.md).
* **Workspace source:** Added a Home photo card, read-only File Station
  browsing, Reading Room shortcuts and search across pinned guides. See
  [Synology access and checks](workspace/README.md#browse-synology-photos).

## 2026-12-18

* **lounge.fyi:** Documented [Bumps](experiments/lounge/Design/Bumps.md),
  a proposal for remembering people you've met, visiting their public
  lounges and exploring connections shared by mutual consent.
* **Family Nest accounts:** Configured [Google sign-in and profile recovery](experiments/family-nest/identity/README.md)
  for Nest Preview build 5 with a private family directory and Tailscale
  HTTPS. Verified the first iPhone sign-in against Barry's original DID.
* **Family Nest on iPhone:** Added a [signed-device test path](experiments/family-nest/README.md#try-it-on-an-iphone),
  read-only Google iCal subscriptions in device-only Keychain storage,
  and a single-phone sharing rehearsal. Migrated the three local PDS
  handles while preserving the personal and group DIDs.
* **Family Nest:** Added the [SwiftUI prototype](experiments/family-nest/README.md)
  and [design](experiments/family-nest/Design.md). Three local Docker PDSes
  share private family Spaces. The simulator exercises encrypted delivery,
  phone replacement, optional history backups and one-time check-ins.
  The Google Calendar connection is read-only.

## 2026-11-25

* **Bijou home pairing:** Replaced long pairing strings with seven-character
  invitations and nearby Mac discovery. Existing pairings keep their
  credentials. See the [pairing guide](experiments/barrys-bijou/run.md#try-home-sync).
* **Barry’s Bijou prototype**: Built the iPhone and Mac movie journal,
  including offline rankings and a fixture-only OKF placement writer.
  The [build and pairing guide](experiments/barrys-bijou/run.md) records
  the two-client sync rehearsal and remaining device checks.
* **Clerk validation and trust**: Added a roadmap for format and schema
  feedback, source attribution, and revision-bound verification. Identified
  the writer changes needed before the editable Viewer shows trust badges.
* **Product direction**: Documented the Builder, Clerk, and Viewer proof of
  concept in the [roadmap](docs/roadmap.md). Prioritized a disposable Clerk and
  Viewer CRUD loop and moved CLI and maintenance details to the
  [operator guide](docs/operator-guide.md). No tooling or live changes.
* **Personal format verification**: A verified offline copy of the live
  bundle already declared `okf_version: "0.3"`. Source inventories and
  SHA-256 hashes matched before and after copying 1,127 visible files.
  The [readiness report](README.md#personal-v03-readiness) found zero
  blockers. Updated repository docs; no live write or service check.
* **Personal v0.3 readiness**: Added a read-only report for offline
  snapshots and a disposable rehearsal of the Video and timestamp migrations,
  a v0.2 path fallback repair, and the version declaration. The synthetic
  Personal Notes read and BHO movie reader and filter checks passed.
* **BHO Movies reader qualification**: The initial signed-in test failure
  came from a test fixture overwriting the synthetic workspace root after
  sign-in. With fixture order corrected, 21 route cases passed on the
  unchanged control and 21 passed with a v0.3 declaration and
  `video_status` separate from lifecycle `status`. This tested BHO
  source `1445c1ada`, not the deployed service. No live checks.

## 2026-11-24

* **Relocation closeout**: Marked the v0.2 move historical and aligned the
  status docs with the recorded Personal and BHO Notes Save acceptance.
  Separated backup coverage, displaced-record review and v0.3 conversion
  from the completed move. No live checks or changes.

* **Clerk archive**: Added private conversation snapshots and recoverable
  audit links for body edits on disposable bundles. Saving a conversation
  does not create a concept or audit entry. No live changes.

* **Notes Save rollout preparation**: Qualified the installed Personal
  entrypoint on a disposable `/barry` mount, with the existing BHO Source
  client held live. Recorded artifact pins and a separate preflight gate.

* **Notes Save migration**: Added receipt lookup and path/adoption pins for
  client updates. Prepared a Notes-only Personal adapter that retains draft
  checks and supports the existing BHO Source wire contract. No live activation.

* **Read-only project hub**: Added the [seven-target project registry](project-registry.md)
  and project-local OpenCode status and planning commands. No global configuration,
  live service, or store changes.

* **Journal client migration**: Added replay-safe write receipts and an
  existing-day append precondition. Prepared MatterKeep Personal's local
  journal operator and a default-off BHO append adapter. No live activation.

* **Personal CRUD**: Added guarded reads, revision-checked updates and deletes
  for concepts and journal entries. New writes use the shared audit log and
  recovery mechanism. Tested on disposable bundles only.

* **Personal journal command**: Added guarded, date-addressed entry creation
  and insertion, with index updates for new days and shared write recovery.
  Tested on disposable bundles only.

* **BHO dashboard restored**: Verified the dashboard and its existing brokered
  Personal read path with Personal publisher selections disabled. MatterKeep
  Personal remains offline; sampled canonical files and journals did not change.

* **Live writer handover**: Transferred `OKF/` authority to InnerSanctum
  after verifying the stopped checkpoint and separate backups. Verified
  the first ordinary Video Create and its index and audit updates. The
  former writer and BHO remain offline; attachments were unchanged.

* **Writer handover candidate**: Added and rehearsed exact-checkout adoption
  with a stopped Personal checkpoint. No live marker or service changes.

* **Live Create preparation**: Checked the live Video route and adapted
  Create to preserve repeated historical audit sections and legacy tagged
  metadata. Added the [handover plan](/create-cutover.md); no live writes,
  service changes or writer transfer.

* **Standalone concept Create**: Added schema-driven templates and a
  recoverable local writer for disposable bundles. No MatterKeep runtime
  dependency, live store changes or writer cutover.

## 2026-11-23

* **Specification relocation** (`2026-11-23T18:18:30-06:00`, `mk-agent/gpt-6-2-sol`):
  Updated project links for the move of the specification and license to
  [OKF_SPEC](/OKF_SPEC/index.md). No Personal store changes.

* **Repository layout** (`2026-11-23T18:16:32-06:00`, `mk-agent/gpt-6-2-sol`):
  Updated the project index and README for the then-root-level [OKF v0.3 specification](/OKF_SPEC/SPEC.md)
  and its license, and documented the Git-ignored copies of the MatterKeep
  Personal bundle and source files. No registry cutover or format conversion.

* **Creation** (`2026-11-23T16:35:32-06:00`, `mk-agent/gpt-6-2-sol`): Added the
  [README](/README.md) describing the format requirements and listed it in the
  [bundle index](/index.md). Started this change log.
