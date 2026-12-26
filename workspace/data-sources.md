---
type: Reference
title: Data sources and access
description: What each project can see, what stays at the source and how to verify or revoke a connection.
tags: [projects, data, catalog, permissions, planning]
sources:
  - resource: Owner's project goals for visibility and in-place management, 2026-12-23
  - resource: /workspace/README.md
  - resource: /log.md
  - resource: /workspace/mailbox.md
  - resource: /workspace/public/explore.js
  - resource: /workspace/public/locations.js
  - resource: /workspace/public/photo-gather.js
  - resource: /workspace/public/photo-inventory.js
  - resource: /workspace/public/photo-files.js
  - resource: /workspace/public/photo-review.js
  - resource: /workspace/public/review-projects.js
  - resource: /workspace/public/review-picker.js
  - resource: /workspace/public/review-tags.js
  - resource: /workspace/public/review-viewer.js
  - resource: /workspace/review-store.mjs
  - resource: /workspace/public/quick-notes.js
  - resource: /workspace/public/daybook.js
  - resource: /workspace/public/xray.js
  - resource: /workspace/public/universe.js
  - resource: /workspace/server.mjs
  - resource: /workspace/house-study.mjs
  - resource: /workspace/weather.mjs
  - resource: /workspace/airthings.mjs
  - resource: /workspace/aura.mjs
  - resource: /workspace/public/aura-share.js
  - resource: /workspace/plex.mjs
  - resource: /workspace/home-assistant-movie-night.yaml
  - resource: /workspace/projector.mjs
  - resource: /workspace/gramps.mjs
  - resource: /workspace/library.mjs
  - resource: /workspace/library.py
  - resource: /workspace/mac-locations.mjs
  - resource: /workspace/mac-locations.test.mjs
  - resource: /workspace/gather-locations.test.mjs
  - resource: /workspace/workspace.test.mjs
  - resource: /workspace/clusters.mjs
  - resource: /workspace/universe.mjs
  - resource: /workspace/preferences.mjs
  - resource: /workspace/connections.mjs
  - resource: /workspace/network-inventory.mjs
  - resource: /workspace/planning.mjs
  - resource: /workspace/public/trending.js
  - resource: /workspace/trending.mjs
  - resource: /workspace/reading.mjs
  - resource: /workspace/archive-catalog.md
  - resource: /workspace/global-photos.md
  - resource: /docs/knowledge.md
generated: { by: openai/gpt-6.3-astra, at: "2026-12-26" }
---

# Data sources and access

**Checkout guide · December 26, 2026.** In the [project map](library-design.md),
choose **Sources** to see what the Mac index covered. Open a local file
in **File X-Ray** for its exact location. Other readers have their own
permissions and evidence. The proposed [source register](#one-record-per-scope)
would account for every known source, including gaps and offline copies,
while leaving originals in place.

The [December 23 Studio release](../log.md#2026-12-23) included the project
map, Gather and the optional Inbox reader. The [mailbox activation](mailbox.md)
was a separate operation that day. These records establish no current
connection or service health. The [project registry](../project-registry.md)
owns project routes and dated operating evidence. Listing a source here
grants no access.

## Existing readers and limits

**Who can see it?** A passkey or [remembered browser](README.md#stay-signed-in-on-a-personal-browser)
opens the single owner's dashboard. Each tab has a revocable grant. The
[server](server.mjs) checks the host, origin and grant on private JSON
requests and marks responses `no-store`. Project filters narrow what is
shown. File access still depends on the Mac account, reader rules and
any required provider authorization. Locking a tab cannot recall a copied
path or downloaded file, remove saved annotations or revoke provider trust.

**What does Sources check?** Open `/#explore/sources` or choose **Sources**
inside a project (for example `/#explore=bijou/sources`). The [view](public/explore.js)
requests **Mac files** coverage when enabled. **Locations
and copies** opens the project matrix with the same project selected.
**Project registry** opens Connections. **Planning** and **Gather photos**
have separate cards. Depending on the enabled features, the view adds
Synology Photos and File Station, Tasks, Calendar, Genealogy, Conditions, Inbox, Bluesky, Reading,
GitHub Trending, Spaces, Cloudflare, Network inventory and Containers.
Open a card to check its reader. Home shortcuts reveal their panels;
GitHub still waits for **Load rankings**. The cards
provide no combined health check or count across providers.

### Mac coverage

The [Mac library](library.mjs) shares one in-memory snapshot across the
local and optional tailnet listeners. A listing or coverage request can
start the metadata walk if the index is absent. The coverage response
contains summaries without individual file rows or IDs. The index expires
after 15 idle minutes. **Refresh Mac inventory** rereads all eligible roots
and replaces the random file IDs, including ones held by other tabs.

| What you see | How to read it |
| --- | --- |
| **All Mac folders** | Desktop, Documents, Downloads, Pictures, Movies, Music and GitHub under the Mac owner's home folder. Each root has a file count or **Unavailable**. **Partial** means the walk encountered errors. |
| **Files** | Eligible file occurrences, including untracked files. The global count includes files outside project folders. A project total covers its [reviewed folders](README.md#files-and-media-assets-on-this-mac) within GitHub. |
| **Media assets** | Recognized image, design, video, audio, font and document formats in those project folders. Code, `.md` and `.txt` stay under Files. The gallery is a subset; adding the two counts would double-count files. |
| **Index checked** | When the Mac built this snapshot. Opening Sources again can reuse it. **Latest file change** is the newest listed modification time in the selected project, when available. Neither date measures project progress. |
| **Incomplete** | A reviewed project folder was unseen or the GitHub walk reported errors. The warning can cover errors outside this project. A missing mapping says **No reviewed project folder**. An unavailable index needs a retry in Files. |

The [reader](library.py) checks names and filesystem metadata. It skips
links, other volumes, hidden or dataless items, protected stores including
`OKF/` and `SourceFiles/`, known application packages, generated folders
and common credential names. It stops descending at directory depth 100.
The [Blonien Cove gallery](README.md#blonien-cove-and-barry) admits only
specific reviewed files. The retired reader's archive belongs to Barry.
Intentional exclusions need not produce errors. Even a fully readable
root can omit files, and an innocuous name can conceal sensitive content.

The map [groups filtered matches](library-design.md#how-groups-open) by
immediate folder, direct file type or ordered range. Its badges count
occurrences within this snapshot. Logical bytes give no measurement of
disk allocation, duplicate content or restorable backups. Search matches
Mac names and paths; the separate pinned guides support text search.
Folder filters apply only to known rows. They cannot expand the read scope.

### Locations and copies

The [Locations guide](library-design.md#locations-and-copies)
walks through `/#explore/locations` and project views such as
`/#explore=bijou/locations`. The matrix combines two kinds of evidence:
the Mac's cached listing, when enabled, and Gather selections open in
this unlocked tab. Other provider cards add no columns or permissions.

**This Mac.** The protected `POST /library` with `view: "locations"` reads
the [existing index](mac-locations.mjs) and resolves current project links.
The request requires the tab grant and accepts a project filter, search,
page and temporary file ID. It rejects `path` and `refresh` fields.
When viewing a Gather source or saved list, the tab requests `countsOnly: true`.
The response includes coverage, counts, scan time and map revision without
any Mac file rows, paths or file IDs.
Neither a lookup nor **Reload view** starts a scan or extends the 15-minute
cache lifetime. A missing or expired index returns `checked: 0` (**Unknown**).
Open **Files** to build it or use **Refresh** there for a new observation.
The tab checks the scan time on existing session checks, including when
it becomes visible again. On expiry or replacement it retires old checks
and requests a fresh view of the cache. A page can still show an older
result until a check succeeds. Use **Reload view** to update map links.

* **Membership.** The server excludes files owned by projects outside the
  signed-in catalog from the rows, totals and root counts. A visible file
  belongs to its reviewed folder's project plus any visible projects that
  require, use or reference it through [private file links](#private-map-details).
  With no such membership it appears under **Unassigned**. Each occurrence
  counts once per source and once per applicable project, before search.
* **Coverage.** Any unavailable root or walk error marks **All files** and
  **Unassigned** incomplete (**Partial index**). Project rows flag an absent
  mapping, a missing component or an unavailable or partial GitHub root.
  A file linked in File X-Ray can be in another root. If a scan is partial
  and a link cannot be resolved, the linked project's count is incomplete
  too. If project links are unavailable, only folder assignments remain and all
  Mac counts are incomplete. Gather covers selected records only. A dash
  means no records in partial or unknown coverage. A zero means no eligible
  files in the scope the reader covered.

**Capability and freshness.** Expand **Coverage and access** for dates
and root status. Inspect a record to see what the reader actually checked.

| Observation | What it establishes | How to check further |
| --- | --- | --- |
| Mac **Listed** | The index observed metadata at the scan time. File modification time is separate. | **File X-Ray** requests a [preview](#previews-and-originals). **Check bytes** is offered for eligible originals; the read can still fail. |
| Gather **Attached** or **Example** | The tab holds a selected file or bundled example. An added date or a working preview supplies no checksum. | **Check for matches** reads eligible unchecked files, including those hidden by filters. |
| Gather **Saved only** | The inventory recorded a path, size and possibly a checksum. **Inventory saved** dates the export, even if the checksum is older. **Mixed** means only some records have files attached. | **Find offline** searches detached records across projects. **Reconnect files** in Gather requires a fresh selection and a successful comparison. |
| **Read** or **Reselected** | The tab completed a full read at the displayed time. **Reselected** also matched a saved record. | Compare the [copy evidence](library-design.md#compare-copies). A later change or loss of access can leave that observation out of date. |

For a Mac file, **Check bytes** uses the existing `/library/preview`
permission and file identity checks. The Mac sends the entire original,
including any embedded metadata, to the tab for SHA-256. Eligible files are nonempty
images, audio, video or fonts served in their original format, up to
32 MiB and within the preview cap (12 MiB for fonts). SVG, rendered images,
documents and thumbnails are excluded. The Mac's private occurrence key
cannot establish a content match.

The tab compares all open Gather records, the current Mac page when shown
and up to 64 Mac checks. A **Verified match** requires equal positive sizes
and full SHA-256 checksums from two reads this visit. A **Saved match**
uses at least one historical value. Starting a recheck drops the old
result, even if the read fails. Switching projects inside Locations keeps
completed checks after the tab confirms the same index and map revision.
The tab clears Mac checks on leaving Locations or when it detects a
missing index, a new scan or a changed map revision. Cancelled or late
reads cannot restore them. See
the [Mac coverage tests](mac-locations.test.mjs) and [dashboard tests](workspace.test.mjs).

### Previews and originals

**[File X-Ray](library-design.md#file-x-ray)** separates the original's
listed type, size, time and path from the preview's format and measured
dimensions, duration, page or text count. Unsupported, oversized or stale
items can still have listing details. **Copy Mac path** puts the location
on the clipboard for use with Finder.

* A preview takes a current file ID. The Mac checks the path components,
  file identity and size again, rejecting links and stale records. Supported
  browser formats can deliver original bytes, including embedded metadata.
  Some small image tiles and font specimens also use the original bytes.
* The [local renderer](render.swift) makes PNGs for PDF pages and additional
  image formats, up to 2,048 pixels on the long edge or 540 for resized
  thumbnails. Office previews extract text from DOCX, XLSX and PPTX.
  A selectable PDF page can supply text if copying is permitted.
* Input caps are 2 MiB for plain text and code, 4 MiB for SVG, 12 MiB for
  fonts, 32 MiB for supported Office documents and 128 MiB for other
  previewable formats. Extracted text is limited to 2,000,000 bytes.
  Larger or unsupported files require the original application.

### Private map details

The [map editor](public/universe.js) saves owner statements separately from
originals, plans and the registry. A link can associate a project with an
eligible file outside its folders. It changes neither the folder totals
nor the reader's permissions. The [graph key](library-design.md#how-to-read-the-graph)
distinguishes membership, owner relationships and dated registry evidence.

1. **Identity.** The browser uses project aliases and temporary file IDs.
   The Mac identifies an occurrence by hashing the relative path and a
   stamp containing device, inode, size and filesystem change time in
   nanoseconds (`ctime`). This SHA-256 key covers **metadata only**. A
   rename, edit or byte-identical replacement can break the match. The
   server returns current IDs and visible metadata; keys and stamps stay
   on the Mac.
2. **Resolution.** Sign-in supplies project settings first. File links
   and covers resolve against the current index after a listing or coverage
   check. The map can request coverage to resolve saved details. The
   `/universe` endpoint itself starts no scan. An unresolved file, alias
   or link drops out of the returned view. Its stored record can remain
   and still consumes space. A new snapshot can reconnect an unchanged
   occurrence. There is no automatic reassignment by name or similarity.
   During a refresh the initiating tab retires old covers and file links,
   even if you switch views. File X-Ray waits for the new inventory's
   annotations before offering edits. Other tabs can still show their
   last view until they reload or check the inventory again.
3. **Saving.** The [service](universe.mjs) validates the current revision,
   allowed fields, aliases and relationship types. Each list allows up to
   eight distinct targets, each requiring a reason of up to 240 characters.
   The server rechecks the selected file and targets using file metadata.
   A submitted cover also needs a successful thumbnail from an eligible
   non-SVG image in that project. Reviewed artwork is the fallback.
4. **Retention.** Both listeners share `universe.json` in the owner's
   `~/Library/Application Support/Inner Sanctum/` directory. The
   [private file helper](preferences.mjs) checks ownership, permissions
   and links and replaces the file atomically with mode `0600`. This is
   plain JSON. File references use the occurrence keys; free text is saved
   literally. Keep secrets and sensitive paths out of notes and reasons.
   Limits: 128 project records, 256 file records and 2,000,000 bytes total.

Stale edits and edits that would silently drop hidden links are rejected.
An unavailable cover survives an ordinary edit unless explicitly cleared
or replaced. **Reset details** removes the selected record and its outgoing
links; references held by other records remain. Unsafe or corrupt data
can disable editing. The [record tests](universe.test.mjs) and
[HTTP tests](universe-http.test.mjs) cover conflicts, hidden entries and
identical-byte replacements. A review date records a save. It supplies
neither a change history nor proof of a file's contents.

### Catalog, planning and local services

| Source | Visible scope | Access and limits |
| --- | --- | --- |
| [Projects and Connections](README.md#explore-project-connections) | The [signed-in catalog](catalog.mjs) includes selected guides, registry entries, components and exact shared hosts and checkouts. [Operating links](connections.mjs) require a matching component, date and quoted evidence. | Fixed [posters and highlights](previews.mjs) have their own reader. Guide paths, common locations and owner links grant no additional file or service access. Recorded use does not establish a current requirement. |
| [Plans and saved reading](README.md#planning-and-reading) | Progress note, state, goal, one current milestone, selected task, next step, dates, saved references and notes. | Private `planning.json` with revision checks. The [Progress view](library-design.md#progress-across-projects) can fall back to registry evidence. Follow-ups leave original task due dates unchanged. |
| [Quick notes](README.md#quick-notes) | Private text, optional web link and project, archive state and edit time. Both private dashboards share the planning file and its revision. | Up to 500 notes including archived ones. Only Quick notes searches their contents. Opening a link is explicit. Drafting a Personal task requires write access and a separate save. |
| [Today and Continue](README.md#find-your-way-around-home) | Loaded priorities, dates and calendar entries; up to six recent dashboard destinations or guides. | Today starts no provider request. Recent destinations and a resumable Mac or Gather image stay in the signed-in tab and clear on request, reload or lock. |
| [Personal and BHO tasks](README.md#tasks-and-highlights) | Two separately authorized lists. Monthly archives stay read-only. The task adapters have no general knowledge or attachment browser. | Access defaults off. Per-store read or write setting, verified Personal adoption and registered Work identity. Guarded writes stay in the original store. Work changes require confirmation. |
| [Personal knowledge graph](README.md#personal-graph-access) | Bundle-relative concept paths, types, titles, descriptions, tags and directed links. No bodies or attachments. The fictional example works independently. | Off by default. Opening Personal requires a signed-in tab, a private read permission for that listener and a matching adoption receipt. Leaving the graph clears the tab’s snapshot. |
| [Personal archive index](README.md#personal-archive-index) | Dated Personal Notion, Evernote and Obsidian labels, IDs, aliases, tags, dates, collection membership and resolved relationships. No previews or attachment contents. | Both private dashboards use a separate permission pinned to the same sealed Personal index and source manifest. The mixed archive stays local. Only the offline graph opens local reader cards directly. Manage that file separately. |
| [Conditions](README.md#conditions-traffic-and-services) | NWS observations at nearby stations and hourly Open-Meteo forecasts at two regional points. | The Mac sends fixed queries while Home is visible, with a shared in-memory cache. No browser location or indoor data goes to weather providers. Check times and previous-data labels. |
| [Indoor air](airthings/README.md) | Optional Wave Plus readings of radon, CO₂, VOCs, humidity, pressure and temperature. | One owner-confirmed Bluetooth monitor. The Mac checks every five minutes while awake with the service running, including when locked. Seven days in a private local database, readable from either unlocked dashboard. No cloud account or sensor writes. |
| [Homatics](projector/README.md#homatics-dongle-q) | Separate Android TV Remote pairing, Cast session and per-direction Wi-Fi usage. | Both unlocked dashboards use the Mac pairing. Traffic samples a single connected Wi-Fi client while open. Checks the receiver address and discards ambiguous intervals. Covers the whole dongle, including local traffic. No stored viewing or traffic history. |
| [Genealogy](gramps/README.md) | Visible people, life dates, family links and generation counts from Verified Wisconsin only. Research leads stay outside the tree. | Selecting Genealogy uses a saved Mac Keychain sign-in automatically on either unlocked dashboard, including remembered browsers. Saving is optional. The Mac matches the private starting preference after authentication. Close, lock, reload or 15 minutes clears the read-only copy. |
| [Home Hub](README.md#home-hub) | House overview with latest indoor readings, separate remotes and shared weather and gateway checks. Devices & plans groups possible matches from online names. | The overview uses configured local sources. Hints expose generic device families and counts and cannot select command destinations. |
| [Home Assistant Green](home-assistant.md) | Last successful connection check, Core version and connection hint. Links to the local controller after a successful check on the Mac, a likely home path or explicit confirmation. | No Home Assistant credentials or entity access. The Mac uses Tailscale path information transiently. The hint grants no access. |
| [Room presence](home-assistant.md#room-presence) | Current presence, motion, movement score, direction and sensor signal age from two approved kits while the panel is open. | One read-only ESPHome connection per kit, shared across approved viewers. No history, identity, counting, radar controls or Home Assistant token. |
| [3D home model](../docs/3d-home.md) | Private property label, house exterior, main-floor cutaway, room guide and plan. Cabin uses six separate renders. | Signed-in previews of reviewed local assets. Selecting a room sends no device commands. Original photographs, worksheets and editable models stay outside the preview set. SimLake has its own sign-in. |
| [Plex and DVR](home-assistant.md#plex-and-dvr) | Optional counts and up to five scheduled starts on request. App shortcuts use existing pairings independently. | Private HTTPS to one verified server. Separate login Keychain item; the token may have broader rights. Schedule access is localhost or both private dashboards. No returned titles, viewers, stored history or recording writes. |
| [Movie Night](home-assistant.md#movie-night-lighting) | The selected Android remote can wake and launch Plex. An optional Green automation follows one Plex player and one lamp while armed. | No Green credentials or player events pass through Inner Sanctum. Review Plex administrator access, Recorder scope and any PlexEx webhook separately. |
| [HDHomeRun FLEX DUO](home-assistant.md#hdhomerun-flex-duo) | Two tuner states and reception on open or refresh. Saved numbers, station names and favorite flags on request. | One confirmed unit on the Mac's LAN. Localhost or both private dashboards. Confirmed station keys use a paired Android remote after a fresh check. No viewer address, scan, stream, recording changes or stored viewing history. |
| [Aura Ink](home-assistant.md#aura-ink) | Gateway Wi-Fi status, check time, band and last activity when available. Optional one-photo [JPEG handoff](home-assistant.md#share-one-reviewed-photo) in Photo review. | A name match is tentative. A private MAC binding can restrict the panel and preparation to localhost. The browser checks access before preparing and sharing. No Aura credentials or automatic upload. Downloads, share targets and Aura keep their own copies. |
| [Oasis Side Table](oasis/README.md) | Playback, pattern queue and progress, drawing settings and LED controls. Staged sets and one lighting restore per strip stay in the open panel. | One confirmed table on the Mac’s LAN. Opening the remote reads status. Controls require explicit permission on the Mac. The dashboard stores no table history or Oasis credentials. |
| [Nest thermostat and Google Home](nest/README.md) | Thermostat readings and basic HVAC controls; volume and mute for individual speakers and displays. | One thermostat through Google Device Access and separately pinned local Cast devices. Both unlocked dashboards read on open and send only explicit controls enabled on the Mac. OAuth credentials stay in Keychain. |
| [Home projector](projector/README.md) | Optional Android TV remote, Cast controls, current app, playback, connection usage and privacy flags. | Either unlocked dashboard or the [Mac loop script](projector/README.md#background-playback). A separate pairing binds one projector. Each loop serves one verified SimLake movie temporarily over LAN HTTP to that address. Transfer totals stay in memory. Gateway counters cover shared connections. |
| [Docker Desktop](README.md#explore-project-connections) | Running and stopped container summaries on the local engine. A failed refresh can leave dated results. | Fixed local socket and limited listing command. No logs, environments, mounts or controls. The socket itself is privileged. |
| [Network inventory](README.md#saved-network-inventory) | A dated, owner-prepared report of equipment, interfaces, storage, recovery and component versions. Only the summary arrives at sign-in. | One fixed owner-only file. Localhost only unless the report explicitly allows both private dashboards. Includes remembered browsers. No automatic discovery, traffic history or file shortlist. Lock open tabs when withdrawing access. |
| [Network Devices](network-devices.mjs) | When enabled, unlock and refresh read the local gateway's device list. Start live traffic polls broadband and LAN counters while the panel is visible. | No router credentials or changes. The tab can retain the last list after a failed refresh. The server keeps counter baselines, including Wi-Fi MAC addresses, in memory for up to 90 seconds after the last successful sample. |
| [Route Health](route-health.mjs) and [Packet Diagnostics](gatus/README.md#packet-diagnostics) | Route Health reads the enabled local Gatus service. Packet Diagnostics displays a summary chosen in this tab. | Opening a health view uses configured routes. The browser keeps the selected packet summary local. Neither adds file locations. |
| [Local Chat](README.md#chat-with-unsloth-on-the-mac) | Conversation and explicitly chosen project summaries or reviewed text excerpts. A project selection grants no automatic file access. | Dedicated inference-only key in Mac Keychain for local Unsloth. The server rechecks selected preview text on send. No automatic map, plans, NAS, feed or task context and no cloud fallback. |

### Photos, files and copies

| Source | Visible scope | Access and limits |
| --- | --- | --- |
| [Synology File Station](file-station.md) | One requested folder at a time, 48 entries per page. Totals can include excluded entries. No recursive NAS inventory. | [Mac DSM session](README.md#dsm-sign-in-on-the-mac) and File Station rights. Selecting an eligible file up to 32 MiB delivers its bytes to the browser. **Save a copy** persists a download. |
| [Synology Photos](synology-photos.md) | Personal and Shared spaces, albums, metadata and still previews as permitted. Home can load recent items automatically. Counts cover the Photos index. | Same DSM session, separate Photos rights. Use DSM for originals and playback. A preview alone cannot establish access to native bytes. |
| [Gather photos](README.md#gather-photos) | Up to 500 entries per tab across chosen files or folders, examples, restored records and NAS previews. The [Photos sample](README.md#try-the-photos-sample) uses bundled examples. | Selecting cloud or network files can cause a download. The tab can use local selections, examples and reopened lists in Locations. |
| [Photo review](README.md#photo-review) | Still images in the existing Mac index, selected Gather files and inventories, requested Photos timelines and individual File Station folders. Counts keep separate occurrences. | Up to 12 previews per page, 500 images per edit. File Station reads require a preview request. [Mac thumbnails](global-photos.md#measuring-photo-review) have a five-minute RAM limit. Flags leave files in place. |
| [NAS previews in Gather](README.md#add-nas-previews) | Photos supplies up to 24 still previews per timeline page. File Station allows up to 12 selected stills per page, 24 Studio items per view including failures. | **Camera JPEG** uses bounded CR2 reads, including originals over 32 MiB. The Mac reads other eligible stills in full, up to 32 MiB. Leaving Gather clears NAS previews. They stay out of Locations, checksums, reconnection, saved inventories and Chat. |

**[Project use in Photo review](README.md#check-project-use-and-file-decisions).**
The Mac reader identifies project covers and returns permitted project
aliases for a current file. It separates direct uses from the projects
of files linked in File X-Ray. Both files must resolve in the same index.
The related file's identity, notes and reasons stay out of that evidence.
A changed index or project map can invalidate the listing. **Locations**
identifies missing folders for visible projects in the Mac index.
The [matching rules](public/review-projects.js) also use visible catalog
artwork, open listings, Gather source names and groupings in this tab.
A name from an inventory can suggest a project. It cannot confirm one.
A disconnected inventory's saved checksum cannot establish a
fresh match for a suggestion. No additional scan or provider query runs
to find projects. A missing match leaves project use unresolved.

**[Review progress](review-store.mjs)** saves stages, tags, flags, explicit
project confirmations and dismissals, derived copy identifiers, location
labels, reminders and checkpoints in `photo-review-progress.json` (mode
`0600`). Both private dashboards check the same revision. Keep sensitive
details out of free text. An optional progress download omits file paths,
suggestions and access handles. **Export album picks** and **Export flagged
list** can include names and paths. The flagged list can also include
project evidence. All three downloads are unencrypted and remain after lock.

**Save inventory** downloads an unencrypted [Gather list](public/photo-inventory.js)
in JSON Lines format (`.jsonl`, up to 8 MiB). Keep it private. It can
include labels, names, relative paths, dates, sizes, capture details,
favorites and checksums. Opening a list restores no media, file handles,
permissions, project assignments or fresh check times. Saving it again
dates a new export without rechecking the files.

* **Check for matches** uses [Web Crypto](public/photo-files.js) on recognized
  nonempty local stills, including listed-only formats, videos, RAW files
  and sidecars up to 32 MiB each.
  [Reconnection](README.md#save-and-reconnect-a-private-inventory) requires
  a case-sensitive relative path unique in both lists, the same size and
  a fresh full SHA-256 matching the saved value. Unmatched records stay
  detached. The inventory date survives a successful reconnection.
* **Group this source by project** applies to an entire [Gather selection](public/photo-gather.js)
  in this tab. A reopened list gets a new selection identity and starts
  unassigned. Grouping changes neither the saved list nor the project map.
  Removing the selection or locking, closing or reloading the tab discards
  its grouping and fresh checks. Downloads remain. See the [inventory and
  reconnection tests](gather-locations.test.mjs).
* Locations can request the cached Mac index while showing Gather. A Mac
  search sends its terms to the host. Locations keeps Gather names, paths,
  IDs, searches and checksums out of dashboard requests, URLs, browser
  history state, web storage and Chat. Review can save the source label
  and derived identifiers as described above. The matrix keeps overlapping selections separate.
  A saved path cannot locate a device or prove a deletion. Verify
  [NAS copies and restores](photo-inventory.md) independently.

**[File Station over Tailscale](file-station.md#canon-range-requests).**
On December 24 an isolated Gather build displayed five public CR2s from
Synology. The private operator window handled DSM authentication and
staging. The viewer could only list the test folder and request information
and bounded reads for those five files. The operator verified the full
copies by SHA-256 and removed them and the empty folder. Both viewing-test
sign-outs were confirmed. Check access with the normal non-administrator
reader separately before relying on it. No administrator login belongs in
the dashboard.

**[Canon contact sheet](README.md#try-the-canon-contact-sheet-offline).**
The offline study uses only files chosen in that tab, up to 500 at once.
It requests byte ranges for visible thumbnails and open camera JPEGs.
It saves no inventory, favorites or previews. Cloud providers can fetch
whole files. Use disposable local examples. These selections stay separate
from Gather, Locations and Chat.

**Other transports.** The December 23 [DSM review](global-photos.md#sftp-over-tailscale)
found SFTP disabled. In a separate [encrypted SMB rehearsal](global-photos.md#encrypted-smb-for-canon-previews)
the [development reader](canon-ranges.mjs) rendered five public CR2s
in Studio memory. The client used a temporary, read-only login and
guest-local Samba. It requested a change signal for the test folder
without receiving names. [Reopening alone missed edits](global-photos.md#detecting-a-change-during-viewing)
while another reader held the file. The dashboard has no SMB or SFTP
connection. The [December 24 recovery check after DSM sign-out](global-photos.md#dsm-recovery-after-sign-out)
found both trial accounts disabled. DSM omitted user identities for some
open files. The owner set that exercise aside. No password change was
attempted. The File Station test needed neither account. A later SMB test needs its
own approval, the verified private peer, encrypted traffic and a review
of the reader's effective permissions including inheritance.

**Credential review before expanding DSM access:** the current connector
uses an owner-only plaintext configuration file on the Mac. The code issues
reads, but the account may have greater privileges. Require a separate
least-privilege reader, check effective access and plan protected credential
storage before any broad inventory. Keep administrator sessions, SMB test
identities and the dashboard reader separate. **End DSM session** disconnects
both readers across dashboard tabs. Revoke device trust separately in DSM.

### Accounts and public reading

| Source | Visible scope | Access and limits |
| --- | --- | --- |
| [Personal calendar](README.md#personal-calendar-setup-on-the-mac) | Titles and dates or times for 90 days from today on the Mac, up to 1,000 events. No event bodies, family calendars or writes. | Secret iCal address in Mac Keychain. In-memory view. Remove the item to disconnect; reset the address at Google if disclosed. |
| [mailbox.org](mailbox.md) | INBOX counts and up to eight recent headers with unread flags. Each signed-in tab checks when Home first becomes visible, including on remembered browsers. No bodies, attachments, remote images, persistent index or Chat. | The reader enforces read-only INBOX access. The dedicated IMAP app password in the Studio login Keychain may have broader rights. **Clear inbox view** clears this tab only. [Revoke access](mailbox.md#verify-or-revoke-access) separately. |
| [AT Protocol Spaces](atproto-spaces.md) | Authorized records and attachments on demand. Membership-only Spaces may need a known link. Search covers loaded records. | Read-only OAuth through the host Mac. In-memory grant shared across signed-in views. Disconnect and check provider grants separately. |
| [Cloudflare](README.md#cloudflare-on-home) | Selected zones, Workers, hosts, Pages and tunnels in one account. Visible Home tabs request updates every 30 seconds when connected. | Scoped read token in Mac Keychain. Configuration status cannot establish uptime. Revoke at the provider as well as disconnecting locally. |
| [Headlines and Hacker News](README.md#headlines-and-hacker-news) | Eight fixed public feeds, up to 30 dated entries each. Top or New checks the first 30 stories in the selected list. Home pages 12 at a time. | The Mac requests feeds without account credentials. Hacker News waits for selection or refresh. Interest matching is local. Saved reading uses the private plan store. |
| [Bluesky](README.md#bluesky) | Up to 12 public Following or Discover posts. Following uses a fixed public account identifier and checks up to 200 follows. Coverage can be incomplete. | Public Mac requests without account credentials or Spaces grants. The signed-in timeline opens separately. |

**Studio Inbox activation · December 23, 2026.** The [guarded setup](mailbox.md#set-up-on-the-host-mac)
passed a read-only Inbox check before owner confirmation, saved a new
non-syncing login Keychain item and repeated the check successfully using
the retrieved credential. An earlier failed verification confirmed removal
of its own new item. The checks did not inspect a signed-in dashboard or
compare the preview with webmail.

### GitHub Trending

On Home, **GitHub Trending → Load rankings** asks the Mac for the fixed
[Python · This month](https://github.com/trending/python?since=monthly)
page. Opening Home alone makes no Trending request. The [panel](public/trending.js)
shows up to 25 repositories in GitHub order, six per page. Paging is
local. Monthly and total stars are separate; missing values stay absent.

* The protected `POST /trending` accepts only the tab grant and `load`
  action. The [Mac reader](trending.mjs) makes a public HTTPS GET with
  credentials omitted, redirects refused, an eight-second timeout and
  a 1,500,000-byte cap. GitHub can see the Mac's network request. No
  project data, local search, dashboard grant or GitHub account token
  goes with it.
* The reader parses public HTML, checks repository links and returns
  bounded plain text. It skips contributor images and scripts. The browser
  contacts GitHub only if you open a link, in a separate tab without a
  referrer. That visit can use the browser's own GitHub session. Rankings
  stay outside the private catalog and Chat.
* Concurrent loads share one request. Both listeners share the in-memory
  result and a **15-minute cooldown after each completed attempt**, including
  failures. **Refresh** respects the same interval. A changed page or
  failed request can leave **stale rankings** with their last successful
  check time, or **Rankings unavailable** if none succeeded. There is no
  polling. [Tests](trending.test.mjs) use simulated responses.

## One record per scope

**Proposed private register.** Use the smallest scope with one owner, access
policy and refresh method. A NAS folder, a Photos space and an invitation
to a particular album need separate records even on the same server. Link
a scope to any number of projects and components. Allow **Unassigned**.

| Record | What to capture privately |
| --- | --- |
| Identity | Stable source ID, parent source, display name, owner, Personal or Work boundary, related projects, components and reason for each link. |
| Data | Types and roles: original, working file, export, attachment, record, index, backup or reference. Name the authoritative application and the unit being counted. |
| Bounds | Exact authorized root, account, library, collection, fields or time range. Record exclusions, recursion, links, package and archive rules, file size, page and request limits. |
| Connection | Local reader, provider API, approved snapshot, link only or manual record. Include where it runs, required network, trusted target and safe way to open the original. |
| Authorization | Required identity and least privileges, effective privileges last checked, credential **kind**, custodian and reference to the approved secret store. Include renewal, expiry if known, disconnect and provider revocation steps. |
| Capabilities | Separately record permission to enumerate, read metadata, preview, retrieve original bytes, search content, annotate the catalog, write an original or share. Default unknown rights to unavailable. |
| Evidence | Last attempt and last successful observation, scope revision, coverage, expected and observed counts, bytes, exclusions, errors, source of evidence, last change and next check. |
| Retention | Which fields may be kept offline, who can see them, retention limit, purge on revocation, independent backup and restore evidence where applicable. |

Keep the real register outside Git and shared file roots. Store private
locators only on the host. No password, API key, cookie, private calendar
address, recovery key, MFA code or signed link belongs in a record, export,
graph, screenshot, Chat or activity log. A credential reference should work
only for its assigned reader. Never resolve one supplied by the browser.

### Example source card

> **Design proofs · example only**
>
> Projects: Blonien Cove · Kauai 2027. Owner: Personal.
> Bound: one approved proofs folder; PDF and PNG; no subfolders.
> Access: folder listing and selected previews. Requires a dedicated
> read-only NAS identity. No connection configured.
>
> Latest inventory: 8 entries in a dated example list. Current count
> unknown. One proof links to the milestone “Approve print size.”
> Available: inspect the list, show related work. Next: verify the
> folder identity and read scope before enabling previews.

## Sources that need a decision

Treat each row as a discovery question. Record **unknown** until the owner
confirms a source, account and boundary. Prefer a supported read-only API
when it can enforce the required scope. Where it cannot, use a dated,
reviewed export or a link to the original application.

| Source | Bound to agree | First useful level of access |
| --- | --- | --- |
| [Old drives, backups and boxes](archive-catalog.md) | A labeled physical item, volume or box and its custodian. Distinguish backup sets from working data. | Manual location and condition first. Approved, write-protected metadata listing later. Keep unlock keys separate. |
| [Apple Photos, Lightroom and cloud libraries](global-photos.md) | One library or album, original versus preview, edits, attachments, provider-only objects and exclusions. | Owner's native app permission or approved export. No package traversal, cloud downloads, export jobs or subscription changes by default. |
| [LightCraft and Immich](immich/README.md) | Verified original, working version, recipe, viewing copy, album and playback status. | Native editor and private viewer with independent access. The public rehearsal supplies no personal connection or write rights. |
| [Knowledge sources](knowledge-sources.md) | Selected Notion pages, Logseq graph or Obsidian vault. Keep Personal and Work separate. | Reviewed export, read-only page grant or local access to an approved folder. Confirm attachment access separately. |
| [Logic Pro](logic-pro.md) | Selected sessions, external recordings, versions and approved mixes. | Local project references and playback of selected exports. Leave package internals and editing to Logic Pro. |
| [Household finance with Sure](finance.md) | [Manual entry and CSV imports](finance.md#prepare-a-manual-import). Selected USD balances, verification dates, one or two months of transactions and split details. Optional historical balances and future entries. | [Approved on localhost and private Tailscale HTTPS](sure/README.md), including remembered browsers. Bank sync is off. The empty connection has no API key. After approval and account selection, the [reader](README.md#household-finance) uses an owner-wide read key over pinned TLS. Spending limits, statements and retirement inputs stay in the tab. |
| Other document services | One account, repository, collection and audience per record. Identify retention, version history and server-enforced permissions. | Link first. For an existing service, evaluate a scoped read API without importing its records again. |
| Family trips and contributions | Separate owner, traveler and family scopes for approved material. Distinguish a published selection from private drafts. | Open the existing signed-in app. A project link grants no access to passes, other accounts, private photos or locations. |
| [Additional Home Assistant data](home-assistant.md#before-adding-sensor-readings) | Explicit entities, audience, retention, permitted actions and revocation on the Green. | Keep the existing links until narrowly scoped access can be verified. The direct radar reader grants no access to Green entities. |

## Show coverage honestly

**Proposed register rules.** Track four independent facts: **connection**
(available, offline, needs sign-in, revoked or untested), **coverage** (complete within the stated
scope, partial, excluded or unknown), **freshness** (last success and
last attempt) and **capability** (listing, preview, original or source
handoff). Show the reason and next safe action for a gap.

* A folder that was never checked has an unknown count. Display zero only
  after a complete successful check of the selected scope.
* A permission failure or missing drive cannot establish deletion. Retain
  only prior evidence explicitly allowed by policy. A confirmed revocation
  removes affected rows, names, counts, edges, previews and search results.
* Compare like-for-like successful observations. Record changes in scope
  separately. Expose the source's actual observation date in a combined view.
* Adding a source to the register can be useful before any direct access.
  Keep **Link only**, **Dated inventory** and **Direct reader** visible
  beside the name. Never interpret a successful login as complete coverage.

## Qualify a direct connection

**Before adding or expanding a reader**, obtain separate approval for the
exact target, action, verification and rollback. The following is a proposed
qualification checklist.

1. Confirm the exact target, owner, purpose, visible audience, operations,
   excluded items, retention, verification and rollback. Set limits on
   requests, bytes and time. Recheck the identity when the source returns.
2. Start with a bounded list and a known authorized item. Check a denied
   boundary without listing its contents. Compare counts and paging with
   the native app. Check what happens when permission expires mid-request.
3. Add previews separately. Recheck source permission and file identity at
   open. Never fetch a cloud placeholder or substitute a thumbnail for an
   original without the owner's choice.
4. Exercise lock, disconnect, revocation and restart. Cancel late responses,
   clear unauthorized cached material and verify that dependent views lose
   it too. Record last verification, unresolved limits and rollback result.
5. Keep index annotations and changes to source objects distinct. Any future
   write needs an explicit operation, target, preview of affected items,
   revision check, confirmation where consequential, read-back and recovery.
