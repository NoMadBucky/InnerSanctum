# InnerSanctum Change Log

## 2026-12-26

* **[Home Hub](workspace/home-assistant.md#plex-and-dvr) and [Photo review](workspace/README.md#photo-review) · published at 16:42 CST.**
  Both private dashboards now include **Plex & DVR → Check schedule**.
  The Mac uses a dedicated login Keychain item and verifies the owned
  server over HTTPS. Both readers agreed with the Plex Web calendar on
  the upcoming count and next five starts. The Recording Priority panel
  in Plex Web loaded on recheck. No recordings or priorities changed.
  Release `b8d5aaf6136a` includes the full workspace, refreshed guides,
  batch photo decisions and Home shortcuts. Retained `a8371e1fc2ef` for
  rollback. Both builds support version 3 progress and private quick notes.
  Passed 599 checkout tests, 283 Python tests, 230 packaged dashboard
  tests, 21 Android tests and the Home Assistant simulations. Rehearsed
  update, rollback and reinstall with disposable sign-ins on both origins.
  Each live address and the loopback backend served all 108 assets and
  denied all 45 signed-out private actions. Chromium and WebKit stayed
  locked at phone and desktop sizes. Passkeys, remembered browsers, photo
  progress, plans and Serve routes were preserved. Funnel stayed off.
* **[Photo review](workspace/README.md#photo-review) and [Home](docs/home-design.md) · published at 16:24 CST.**
  Both private dashboards now offer batch tags and status changes,
  suggested project links, reversible archive and deletion flags, Home
  shortcuts and private quick notes. Pinned `local.innersanctum.workspace`
  to `a8371e1fc2ef` and retained `b37b62cd9094` for rollback.
  Passed 201 release tests. Rehearsed update, rollback and reinstall with
  disposable sign-ins and both progress formats. The previous build leaves
  version 3 progress intact but cannot display it. The existing version 2
  file was verified in memory and left unchanged.
  Localhost, private HTTPS and the loopback backend each served all 108
  assets and denied 21 signed-out requests. Fresh Chromium and WebKit
  sessions stayed locked. Passkeys, remembered browsers, source settings
  and Serve routes were preserved. Funnel stayed off.
* **[Home Hub · Living room](workspace/home-assistant.md#plex-and-dvr) · published at 16:15 CST.**
  Localhost and private Tailscale HTTPS now offer Plex & DVR, Movie Night
  screen controls, HDHomeRun favorites and channel shortcuts, Oasis presets
  and a one-photo JPEG handoff to Aura. Verified the paired screens, tuner,
  Green and table with status reads. Verified the existing Plex DVR and its
  direct HTTPS identity. The schedule reader and Green lighting automation
  remained off at release. No playback, recording, lighting or delivery
  changes were made.
  Pinned `local.innersanctum.workspace` to `b37b62cd9094` and retained
  `73c0e534c759` for rollback. Passed 132 dashboard and 21 Android tests
  on the release, the Home Assistant simulation and 283 Python tests.
  Rehearsed update, rollback and reinstall with disposable remembered
  browsers and version 2 photo progress. Both addresses served all 102
  assets and denied signed-out device requests. Passkey registrations,
  remembered browsers, saved progress and Serve routes were unchanged.
  Funnel stayed off.
* **[Aura Ink](workspace/home-assistant.md#aura-ink) · published at 14:12 CST.**
  Both private dashboards now show a read-only Wi-Fi panel in Home Hub
  and link to Aura's photo uploader. The panel reuses Network Devices
  and labels name matches as tentative. No hardware address was saved.
  Passed 515 isolated dashboard tests, 42 tests on the release and 283
  Python tests. Rehearsed the switch, rollback and reinstall with
  disposable sign-ins on both origins. Both live addresses served all
  100 expected assets and refused signed-out device reads. Chromium and
  WebKit stayed locked. Pinned `local.innersanctum.workspace` to
  `73c0e534c759` and retained `ff9ef3e85e1c` for rollback. Serve routes
  were unchanged and Funnel stayed off.
* **[Personal archive index](workspace/README.md#personal-archive-index) · published at 13:53 CST.**
  Localhost and private Tailscale HTTPS now use the same read-only index
  of Personal Notion, Evernote and Obsidian records from December 25.
  The original mixed archive keeps its local-only seal. Both installed
  readers returned identical graph data, matching the verified offline
  copy. Search, navigation, revocation, lock and rollback passed with
  disposable passkeys and remembered browsers on both origins. Fresh
  Chromium and WebKit sessions at phone and desktop widths stayed locked
  without requesting Personal data. Both live addresses served all 99
  expected assets. Pinned `local.innersanctum.workspace` to `ff9ef3e85e1c`
  and kept `9ee22a54ca74` for rollback. Passkey registrations and Serve
  routes were preserved. Funnel stayed off.
* **[Home Hub · Explore in 3D](docs/3d-home.md) · published at 01:45 CST.**
  The local and private HTTPS dashboards now show the exterior, main floor
  and dimensioned plan. Room selection leaves device controls alone. The
  editable study, offline viewer, printable plan and illustrated review
  remain on the Mac alongside the previous study and photo archives.
  An independent rebuild reproduced all five GLBs and the printable plan
  byte for byte. Passed 487 dashboard, 254 CLI, 16 projector and two
  Spaces tests. Rehearsed the update, rollback and reinstallation with
  disposable passkeys and remembered browsers for both origins. Pinned
  `local.innersanctum.workspace` to `5362d163acb9` and retained
  `ae1f07fe08f2` for rollback. On localhost, the loopback backend and
  Tailscale HTTPS, each entry page and 97 assets matched the release.
  Each refused seven anonymous previews and hid 26 direct paths. Fresh
  Chromium and WebKit sessions stayed locked. Both passkey databases,
  device bindings and Serve routes were unchanged. Funnel stayed off.

## 2026-12-25

* **[Home Hub](workspace/README.md#home-hub) · device controls published.**
  Enabled the confirmed Oasis Side Table and three Google Home speakers
  and displays. Checked a small brightness change on the table and a
  one-point volume change on each Cast receiver, then verified that all
  previous settings were restored. Both dashboard addresses and the
  loopback backend served the new assets, preserved enrollment and denied
  signed-out device requests. Retained the previous release and read-only
  bindings for rollback. [Nest authorization](workspace/nest/README.md#nest-thermostat)
  is deferred.
* **[Studio dashboard](workspace/README.md#persistent-access-on-the-host-mac)
  · private release at 17:46 CST.** Pinned `local.innersanctum.workspace`
  to build `987d07787c082c24`. Kept the original launch settings and a
  runnable copy of the 15:05 release for rollback. Rehearsed an update,
  rollback and second update with disposable remembered browsers on both
  dashboard addresses. Passed 448 dashboard tests, 254 CLI tests, 16
  projector tests and two Spaces tests. On localhost, the loopback backend
  and Tailscale HTTPS, each entry page and 83 assets matched the release.
  Each listener hid 250 paths and denied 37 anonymous POSTs. Fresh Chromium
  and WebKit tabs stayed locked. Both passkey registrations were preserved.
* **[Knowledge graph](workspace/README.md#knowledge-graph) · published.**
  Added a separate 3D view of OKF concepts, with bundled strands between
  types, one- and two-hop neighborhoods and searchable connection lists.
  Both dashboards start with the fictional marine survey. **Open Personal
  OKF** requests a read-only snapshot, including in remembered browsers.
  Verified the separate permission against the approved adoption pin without
  opening or changing Personal notes. Tested reading, refresh and clearing
  on lock with disposable bundles.
* **[Finance](workspace/finance.md) and [Open Sure](workspace/sure/README.md#private-editor-over-tailscale)
  · published.** Enabled setup, retirement planning and the editor link
  on localhost and private HTTPS, including remembered browsers. Sure
  requires its own sign-in. Updated only its web and gateway services and
  added one private Serve route on port `8767` for the owner's Tailscale
  identity. All backend listeners stayed on loopback and Funnel stayed off.
  Checked both live sign-in pages without submitting credentials. Tested
  both logins, live updates, denial for another Tailscale user and rollback
  with a disposable household. Verified the existing backup receipt. The
  live household was empty, with no dashboard key, imports or bank sync.
* **[Household finance](workspace/finance.md) · fictional trial.**
  Added daily and weekly review, changes in net worth, cash and debt,
  owner and source labels, refunds, monthly spending comparisons and
  [limits](workspace/finance.md#check-a-monthly-spending-limit),
  a 30-day list of future entries and local
  [statement comparisons](workspace/finance.md#check-a-statement).
  Checked eight monthly statements, one crossing months, a one-cent
  difference and a repeated CSV import. A [full restore](workspace/finance.md#recovery-and-export)
  preserved balances, ownership, pending status and a receipt. The portable
  export lost information and recalculation overstated card debt by $37.50.
  Added a [retirement comparison](workspace/finance.md#compare-retirement-dates)
  with monthly savings targets and annual shortfalls. Verified the offline
  preview in Chromium and WebKit and read Sure from a temporary dashboard
  behind a passkey. Removed the trial services. The trial used no bank
  connection or brokerage account.
* **[Saved Gramps sign-in](workspace/gramps/README.md#remembering-a-gramps-sign-in)
  · private release at 12:00 CST.** With **Remember in Mac Keychain**
  selected, the Mac saves the sign-in after a successful read of
  Verified Wisconsin. **Open my tree**
  works on either unlocked dashboard, including remembered browsers.
  **Forget sign-in** removes the item for both. The starting preference
  and 15-minute tree lifetime are unchanged. Tests used fictional logins
  and simulated storage. Publication made no Keychain or Gramps changes.
  Snapshot `447fc1f69f37005a` passed 356 dashboard tests. Preserved
  `bdb0e372010585fb` and rehearsed rollback before restarting only
  `local.innersanctum.workspace`. Localhost, the loopback backend and
  private HTTPS each matched the entry page and 70 assets, hid 195 paths
  and denied 33 anonymous POSTs plus three Gramps actions. Fresh Chromium
  and WebKit tabs stayed locked. Both listeners remained on loopback,
  Tailscale routes stayed unchanged and Funnel stayed off.
* **[Genealogy](workspace/gramps/README.md#viewing-the-tree-in-inner-sanctum)
  · private release at 11:45 CST.** Both dashboards now center the tree
  on a unique match to an owner-only Mac preference after Gramps sign-in.
  If the match is missing or ambiguous, the viewer chooses a record.
  Browse generations, follow either parent’s line, jump to the earliest
  dated birth and return to the starting person. Only visible records
  in Verified Wisconsin supply relationships. Tested with fictional
  families; the live match and ancestry depth await the owner's sign-in.
  Snapshot `bdb0e372010585fb` passed all 350 dashboard tests. Preserved
  `5429884f558ee111` and rehearsed rollback before restarting only
  `local.innersanctum.workspace`. On localhost, the loopback backend and
  private HTTPS, the entry page and 70 assets matched. Each returned 404
  for 185 private paths and 403 for 33 anonymous POSTs. Fresh Chromium and
  WebKit tabs stayed locked. Both listeners remained on loopback, Tailscale
  routes stayed unchanged and Funnel stayed off.
* **[Household finance with Sure](workspace/finance.md) · local trial.**
  Added a [read-only Finance view](workspace/README.md#household-finance)
  for selected accounts, net worth, spending by category and transaction
  review. Verified seven fictional balances, split purchases, transfers
  and two months of activity against Sure v2026.12.9. Removed the disposable
  services. Documented separate brokerage access for future collaboration.
  No live Finance deployment, real accounts, imports or invitations.
* **[Finance Plan](workspace/finance.md) · research only.** Compared
  Sure, Wealthfolio and Actual Budget for a single household ledger,
  retirement scenarios and investment collaboration. Documented sharing
  defaults and proposed checks with fictional accounts. No financial
  software was installed and no accounts were connected.
* **[Genealogy](workspace/gramps/README.md), [Conditions](workspace/README.md#conditions-traffic-and-services)
  and [TV controls](workspace/projector/README.md) · private release at 11:17 CST.**
  Both dashboards now show station observations and synchronized hourly
  forecasts. The read-only Verified Wisconsin tree requires a separate
  Gramps sign-in and clears on lock, close or after 15 minutes. The paired
  projector remote is available only on unlocked localhost. Local passkey
  setup is still pending. Verified both weather stations and 24 aligned
  forecast hours. Tested family navigation with 5,000 fictional people
  and the remote with simulated devices. No live Gramps sign-in, projector
  command or pairing change. Monitoring and Photo Review remain available.
  Snapshot `5429884f558ee111` passed 346 dashboard, 226 repository Python,
  10 projector Python and two Spaces tests. Preserved the previous release
  and rehearsed rollback before restarting only `local.innersanctum.workspace`.
  The entry page and 70 assets matched on localhost, the loopback backend
  and private HTTPS. Each returned 404 for 180 private paths and 403 for
  33 anonymous POSTs. Fresh browsers stayed locked. Both listeners remained
  on loopback, Tailscale routes stayed unchanged and Funnel stayed off.
* **[Home](workspace/README.md#conditions-traffic-and-services) and
  [Photo Review](workspace/README.md#photo-review) · private release at 07:26 CST.**
  Restarted only `local.innersanctum.workspace` on the Mac Studio.
  Home now shows simulated conditions, opt-in traffic and service checks.
  Genealogy is local to the Mac. Photo Review adds autosave, bulk tags,
  exact-copy filtering and a curated album limited to Integrated images.
  Snapshot `e3f43560daee5b83` passed 324 dashboard tests, 226 Python
  tests and two Spaces tests. On localhost, the loopback backend and
  private HTTPS, the entry page and all 65 assets matched. Each returned
  404 for 143 private paths and 403 for 30 requests without a grant.
  Fresh browsers showed the existing local setup and HTTPS passkey screens
  without requesting private data. Tailscale routes stayed unchanged and
  Funnel stayed off. Retained the previous release and rehearsed its
  restore on a disposable copy. No live sign-in, progress import, NAS
  transfer or changes to Gramps records or Personal OKF accompanied the release.

## 2026-12-24

* **[Photo review](workspace/README.md#photo-review) · private release at 10:12 CST.**
  Published `/#photos=review` on the Mac Studio. Only
  `local.innersanctum.workspace` restarted. All 317 dashboard tests passed
  on snapshot `3fd9d51fc5a2341e`, along with 226 Python and two Spaces tests.
  The entry page and 62 assets matched on localhost, the loopback backend
  and private HTTPS. Each blocked 75 private paths and 25 requests without
  a grant. A fresh browser opened the Review link at the passkey screen
  without requesting private data. Tailscale routes, Docker containers
  and Unsloth stayed unchanged. Rehearsed a restore on disposable copies
  and retained the previous version. No live sign-in, personal media
  scan or NAS changes were part of this release.
* **[Photo review](workspace/README.md#photo-review) · development and testing.**
  Added a searchable contact sheet, inspection, review stages, location
  summaries, an inventory checklist and dated checkpoints. Progress stays
  in the unlocked tab unless saved to a private file. Counts cover listed
  image records and keep copies separate. Added a bounded Mac thumbnail
  cache in RAM and an offline practice page. Used bundled examples,
  disposable Mac files and simulated Synology responses. These tests left
  the running dashboard, original media and NAS settings untouched. All 317 isolated
  dashboard tests, 226 Python tests and two Spaces tests passed. A
  50,003-image test loaded 12 thumbnails, then one more for a search.
  A 481-item timeline retained decisions across batches. Ending the test
  DSM session in another tab blocked a cached inspection. Chromium and
  WebKit passed the offline workflow down to 320 CSS pixels. A separate
  synthetic progress file round-tripped 250,000 records, 2,000 locations,
  2,000 reminders and 365 checkpoints. A physical phone and personal
  sources remain untested in Review.
* **[Private dashboard release](workspace/README.md#gather-photos) · 07:52 CST.**
  Published [Canon CR2 previews](workspace/file-station.md#canon-range-requests),
  [Locations and copies](workspace/README.md#locations-and-copies) and the
  [mailbox.org reader and setup checks](workspace/mailbox.md) on the Mac Studio.
  The Orb opens Gather for `Canon RAW`. When displaying a Gather list,
  Locations requests Mac counts without file rows. It flags incomplete
  coverage for unresolved project links when a scan is partial.
  Connections and network monitoring were
  preserved. Only `local.innersanctum.workspace` restarted.
  All 285 dashboard tests passed on source snapshot `04f9da6dfe6fc21d`,
  along with 226 Python tests and two Spaces tests. Signed-in tests used
  disposable data, including a 12-photo selection and simulated mail.
  On localhost, the loopback backend and private HTTPS, the entry page and
  58 assets matched. Each blocked 65 private paths and 20 requests without
  a grant. A fresh HTTPS browser stayed at the passkey screen. Tailscale
  routes, Docker containers and Unsloth were unchanged. Rehearsed a
  restore on disposable copies and retained the previous release.
  Verification used no personal media, live Inbox or new credentials.
  The normal DSM reader and a physical iPhone still need a Canon test.
* **[Canon CR2 on Synology](workspace/global-photos.md#canon-cr2-on-synology) · isolated development.**
  Checked five public copies by SHA-256. Gather displayed all five
  thumbnails and larger camera JPEGs over File Station and Tailscale.
  Verified comparison, zoom, cancellation and desktop and phone layouts.
  Confirmed exact partial reads, then tightened request sizes in development.
  Removed the five verified copies and empty folder. Both viewing-test
  sessions signed out. No deployment, account changes or personal media.
* **[DSM recovery check](workspace/global-photos.md#dsm-recovery-after-sign-out) · stopped.**
  Both trial accounts were disabled and permissions matched the baseline.
  Two checks found no named trial sessions, but some open files had no
  identified user. No password change, account activation or media transfer.
  The second sign-out was confirmed. The first could not be independently
  verified. Both temporary browser profiles were removed.

## 2026-12-23

* **[DSM recovery after sign-out](workspace/global-photos.md#dsm-recovery-after-sign-out) · offline.**
  Rehearsed loss of administrator access during reader cleanup. Added a
  [check for two fresh observations](workspace/immich/README.md#checking-the-disabled-accounts)
  of disabled accounts, sessions and open files. A lost password change
  response stays unconfirmed. No NAS contact or account changes.
* **[Canon RAW previews](workspace/global-photos.md#encrypted-smb-for-canon-previews) · local development.**
  The Studio reproduced five public thumbnails and five larger camera
  JPEGs over encrypted SMB. The grid used 120,341 file bytes. Added
  close and reopen checks to the reader. A temporary folder change
  notification caught edits masked by other readers. Stopped the isolated
  guest. No NAS access, dashboard deployment or permanent photo cache.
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
