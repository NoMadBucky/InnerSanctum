---
type: Reference
title: Exploring projects and files
description: Trace a project decision to a file, find recorded locations and compare the evidence for each copy.
tags: [design, projects, milestones, graph, storage, media, documents]
sources:
  - resource: Owner's questions about project progress, graph navigation and media previews, 2026-12-23
  - resource: /workspace/data-sources.md
  - resource: /workspace/README.md
  - resource: /log.md
  - resource: /workspace/public/home.js
  - resource: /workspace/public/explore.js
  - resource: /workspace/public/locations.js
  - resource: /workspace/public/photo-gather.js
  - resource: /workspace/mac-locations.mjs
  - resource: /workspace/locations-sample.mjs
  - resource: /workspace/locations.test.mjs
  - resource: /workspace/workspace.test.mjs
  - resource: /workspace/public/bridges.js
  - resource: /workspace/public/roots.js
  - resource: /workspace/public/camera.js
  - resource: /workspace/public/files.js
  - resource: /workspace/public/xray.js
  - resource: /workspace/public/universe.js
  - resource: /workspace/universe.mjs
  - resource: /workspace/library.mjs
  - resource: /workspace/clusters.mjs
  - resource: /workspace/clusters.test.mjs
  - resource: /workspace/connections.mjs
  - resource: /workspace/planning.mjs
  - resource: /workspace/archive-catalog.md
  - resource: /workspace/graph-research.md
  - resource: https://www.factorio.com/blog/post/fff-380
  - resource: https://hci.ucsd.edu/hollan/Pubs/JH1995-1.pdf
  - resource: https://www.yfiles.com/resources/how-to/collapsing-groups-in-diagrams
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Exploring projects and files

**Dashboard guide · December 24, 2026.** Start with a stalled project, a
familiar picture or a question about a connection. The [project map](public/explore.js)
shows a project's plan alongside its files and recorded relationships.
Inspect the evidence, record what you know and leave the originals in place.

From File X-Ray, open [Locations and copies](#locations-and-copies) to
compare a file on the Mac with selections and saved lists in Gather.

| Question | Open after sign-in |
| --- | --- |
| What needs attention? | **Progress** (`/#explore/progress`) compares plans, next steps and dates. |
| Why are two projects connected? | **Map** (`/#explore`) → **Between projects** shows the evidence for each end. |
| Which file am I looking at? | Open a project → **Files** or **Media assets** → select a file for **File X-Ray**. |
| Where else was this file seen? | **Locations** (`/#explore/locations`) compares the Mac index with Gather records open in this tab. |
| What did the reader cover? | **Sources** (`/#explore/sources`) shows the Mac index and links to other readers. |

The map shows the sources available to your signed-in session.
The [proof example](#from-all-projects-to-a-single-proof)
and [document tools](#choosing-document-tools) describe proposals. The
[source guide](data-sources.md) explains access, retention and gaps.

## Each marble is a world

Open the [Orb of the Secret Fire](../docs/home-design.md#the-orb-of-the-secret-fire)
with a click, tap, **Command+K** or **Ctrl+K**. Its twelve positions hold
Home Hub and up to eleven project marbles. Choose the **Bijou marble** to
enter its map (`/#explore=bijou`); choose the **Bijou name** to open project
details (`/#project=bijou`). The sunset returns home. Reopening the Orb
highlights the current project. Search also finds **Project map**,
**Project progress**, **Data sources** and **Locations
and copies**. A fresh unlock starts Home in **Daily**.
The [Home layouts and playback controls](README.md#home-and-the-orb-of-the-secret-fire)
remain available independently of the map.

The map carries the artwork into the project. Behind the glass, the project
sits furthest back, the open branch in front of it and the contents closest.
Depth helps separate overlapping items. It carries no claim about priority,
completion or number of copies. The [scene](public/roots.js) projects a
deterministic 3D layout onto a canvas with upright HTML controls and labels.
Small points in the glass are illustrations; choose a named item or list row.

At **All projects**, **Activity** sorts by the last dated registry update.
**Next steps** brings projects with a next step to the top. **Projects**
keeps catalog order. Inside a project, read the plan state and next action,
then choose **Files**, **Media assets** or **Connections**. A checkout
without the Mac reader offers pinned **Highlights** and **Connections**.
**Project details** leads to the guides, gallery and recorded update.

## How to read the graph

Select a line to highlight its endpoints. Its type, direction and reason
appear below the map, or beside it in a short, expanded landscape view.
**Key → Connections in this view** offers the same choice by name,
including lines that are hard to pick. The key lists the current drawing;
opening a branch or changing page changes the list. A crossing or a short
distance between two items has no meaning.

| Mark | Read it as | Evidence |
| --- | --- | --- |
| Green strand | **Contains** | Membership in the displayed project, component, group or page. Check the Mac path for the actual location. |
| Solid gold arrow | **Requires** | A recorded hosting requirement or an explicit owner dependency. |
| Dashed blue arrow | **Uses** or **Recorded use** | The owner names a use, or the registry records an observation such as a past playtest. |
| Short blue dashes | **References** (arrow) or **Related** (undirected) | A reference points to its target. Related projects have no implied direction. |
| Violet | **Derived from**, **Revision of** or **Companion** | Arrows point back to the source or earlier version. Companion files are peers. These are owner statements. |
| Dotted gray | **Shared host** or **Shared checkout** | An exact registry location. Each project retains its own route and access rules. |

**Weights.** For green group membership, each tenfold increase adds width
and brightness. **Key** shows 1, 10, 100, 1,000 and 10,000; the scale stops
there. Dots sample up to 96 members. Read the badge for the exact filtered
count. Typed links use fixed styles: a requirement is heavier than use,
which is heavier than a reference. File size, recency and confidence play
no part. The project accent changes the ambient light.

### Between projects

The overview draws the first eleven projects, up to three project, file
or resource connections and up to two shared checkouts. **Between projects**
lists all routes the current snapshot can resolve, including shared hosts.
You can also select an overview line and choose **Trace between projects**.
Inside a project the list is limited to routes involving it. A resource
shared by three projects counts as one route.

* Choose a row, use **Previous** or **Next**, or jump to another page
  (12 routes per page). For a shared item with more than two projects,
  choose the pair to compare. The current project stays in the pair.
* Read each end separately. Check the owner reason and review date,
  registry evidence or Mac inventory path. A shared file can belong to
  one project's Mac folder while a second project *requires* it. **Inspect
  file** opens that occurrence. **View record** opens a shared resource.
  A direct project link or a link between files in different projects
  keeps its recorded direction even when you start at the destination.
* Choose a project marble to enter its map or **Back to map** to resume
  the previous view. The [route builder](public/bridges.js) requires two
  distinct visible projects. It never joins files by matching names.

For example, open **Mac session**. The [registry](../project-registry.md#last-recorded-status)
lists a logged-in Mac as a Family Nest hosting requirement on December 23.
The December 22 Milestones entry describes a December 17 playtest and its
subsequent retirement. One end says **Requires**, the other **Recorded
use**. Neither establishes current uptime.

For one project, **Connections** includes owner links, covers, featured
files, components and registry evidence, 12 entries per page. Step through
the current page with **Previous** and **Next** to see the path and reason.
Follow a resource to the separate [Connections catalog](README.md#explore-project-connections).
An operating link depends on the [reviewed component, date and registry
sentences](connections.mjs); a changed entry needs review.

## Movement and framing

The [camera](public/camera.js) starts in **3D**. Moving it changes the
view only. Open a group to change the set of records.

| Control | In the dashboard |
| --- | --- |
| Activate | Click or tap empty space, or focus the graph frame and press **Enter**. Until then the wheel scrolls the page. |
| Rotate | Drag empty space in 3D to turn and tilt. **Orbit left/right** or **Shift+←/→** turns the view and enables 3D. |
| Pan | **Shift-drag** in 3D or use the arrow keys. Choose **Overhead** for a flat view and drag to pan. **3D view** restores perspective. Switching clears rotation at the current scale. |
| Zoom | Use the wheel toward the pointer, pinch around the midpoint, or use **+ / −** (80–350%). Buttons favor a focused or selected item or open branch. |
| Focus | Choose **Focus**, then an item, or press **F** on a map item. Center it at 146%, dim unrelated items and orbit around it. **Return** restores the camera. This leaves the branch, list and inspected record alone. |
| Expand or reset | **Expand graph** fills the window. **Reset** or **0** fits this level at 100% in 3D. Filters remain; use **Clear filters** separately. |
| Leave | **Escape** dismisses the active dialog or line details, cancels or returns from focus, closes the expanded graph or releases the map, one step at a time. |

### Controls that stay out of the way

Hover or keyboard focus highlights a neighborhood. The map hides crowded
labels; the caption, list and **Key** give text alternatives. Extra label
detail appears above 132% zoom and disappears below 122%. Reduce Motion
skips animated opening, focus travel and turns. The camera schedules drawing
by animation frame and makes no source requests itself.

**Back** or the open branch goes up one level. Choose a neighboring marble
to switch groups (up to two shown), **Project root** to leave nested
groups, or **All projects** for the overview. The unlocked tab remembers
each map's filters, branch, page, scroll, selection and camera in memory.
The URL can retain a project alias and view, such as `/#explore=bijou/sources`.
Paths, searches, file IDs and camera positions stay out of map URLs and
browser history state. Lock or reload discards the map's memory. Browser
Back follows routes; individual gestures have no history entries.

## Thumbnails in project space

Search **Files** by words in a name or path. Filter by type, sort by
**Recent first**, **Name**, **Largest first** or **Source first**, and
switch between list and gallery. **Media assets** narrows the results to
recognized project formats. Code, `.md` and `.txt` stay in Files. Source
first moves Musky Theory's `LocalData/` working copies last and favors
images within each Media assets group. It cannot identify a master copy.

### How groups open

The [Mac index](library.mjs) filters first. [Grouping](clusters.mjs) then
counts each matching occurrence once at that level:

* **Up to 12 files:** the map shows the files directly. If they span one
  to three immediate child folders, it can show those containers too.
* **Larger selections:** each file belongs to its first child folder or,
  if directly in the current folder, to a group by type. Groups sort by
  decreasing count, then name. Summaries include file and asset counts,
  logical bytes and latest modification. The picker shows count, size
  and date. A flat selection of a single type splits into numbered ranges
  in the chosen sort order; open a range to subdivide it.
* **Group and file pages are separate.** Choose a marble or **Open a group**.
  **Previous groups** and **Next groups** browse 12 groups at a time.
  **Map this page** draws the 12 or fewer files on the current list page.
  A direct file page jump does likewise. **Show groups** restores grouping.
  **Refresh Mac inventory** replaces the index. The map leaves old numbered
  ranges when the index changes because their contents may have moved.

Each group has up to three distinct examples, favoring images and PDFs,
then recent modifications. At the top level with up to nine groups on
the page, the map shows examples from one group. It prefers a group whose
examples already include a featured file. A featured file can still fall
outside the sample.

The [gallery queue](public/files.js) loads nearby images, PDF first pages
and font specimens, three requests at a time per queue. Audio and video
get play symbols. A failed thumbnail can leave just the format label.
The separate Files and Media assets browsers use 24 items per page.

**Measured scope.** In a December 23 in-memory check of 10,000 fictional
images in one flat folder, three range selections reached a file page.
Traversing every range recovered all 834 pages in order, ending at
9,997–10,000. No level returned more than 12 groups or 36 examples per
request. The [grouping tests](clusters.test.mjs) also check 100 folders
of 100 files each. These checks cover aggregation. Filtering still examines
the index; scan time, decoding, frame rate and physical phone usability
need separate measurements.

### File X-Ray

Select a local file on the map or in the list. [File X-Ray](public/xray.js)
sits beside **Preview** on a wide screen. At 800 CSS pixels or less, switch
between them without losing the page or zoom. Inspecting pauses playback.

* **Original file** gives the listed type, exact size in bytes and modification
  time. **Location** gives the Mac root, folder, list check time when known
  and `~/…` path. **Copy Mac path** works with Finder's **Go to Folder**
  on the Mac. The listing stays visible even if preview fails.
* **Preview** identifies what arrived: original media, a rendered PNG,
  a font sample, plain text or extracted text. Dimensions, duration, page
  number and characters shown describe the available preview. A rendered
  image can be smaller than its source. Use **Zoom in / Fit preview**,
  page through a PDF or try **Show page text** where allowed.
* **In the project map** shows owner details and links. Follow a file
  relationship in either direction or open a linked project. When both
  files are on the same mapped page, the map can draw their relationship.
  The file list alone establishes no version history, checksum, additional
  copy or use. Choose **[Locations and copies](#locations-and-copies)**
  to follow this exact Mac occurrence. For recognized images, **Review this
  image** opens the same file in [Photo review](README.md#photo-review),
  including artwork without a browser preview. Pinned guides and NAS
  items have their own viewers.

### Record a connection

Use **Edit map** in a project or **Edit project details** on its details
page. Set purpose, Emerald, Amber or Blue lighting, the opening tab and
project links (**Requires**, **Uses**, **Related to**). In File X-Ray,
**Use as project cover** offers an eligible, previewable image from that
project. A private thumbnail can appear on the shelf, Orb and map. The
reviewed artwork remains the fallback.

**Edit file details** lets you record a role (Source, Reference, Export,
Proof, Guide or Other), version label, note and featured flag. For example,
mark a proof **Required by** a project and **Derived from** a drawing. Use
**Used by** or **Referenced by** when the project uses or cites a file
without depending on it. Other file links include **Revision of**,
**Companion to** and **References**. Type at least two characters to search
and check the path before choosing a target.

[Photo review](README.md#check-project-use-and-file-decisions) lists
project covers and direct project links. A relationship between files
can suggest the other file's project. Only direct connections within
the current Mac index count. Confirming or dismissing suggestions in
Review leaves the project map unchanged.

Give each destination a reason. Each list accepts up to eight distinct
targets. Saving dates the record; **Reset details** removes that record
and its outgoing links after confirmation. Incoming links belong to
their own records. The Mac saves [private map details](data-sources.md#private-map-details)
for the owner's signed-in tabs. They grant no access and leave originals
unchanged. A move, edit or even a byte-identical replacement can detach
an annotation.

## Progress across projects

**Progress** shows every project. From a project map, its highlighted row
comes first. The other projects keep their catalog order. Choose a name
to open its map. Read across the row:

* **Where it stands** shows the private progress note and review date,
  falling back to the dated registry update. A plan can be **Active**,
  **Waiting**, **Paused** or **Complete**. **No plan yet** differs from
  **Plan unavailable**.
* **Milestone & goal** shows one current milestone and the longer goal.
  **Next step** shows the private action or selected task title. A closed,
  moved or inaccessible task can leave a reference marked unavailable.
* **Dates** distinguishes task due date, private follow-up, project deadline,
  review and target month. **Edit plan** and **Edit next step** use the
  [planning service](planning.mjs) when available. To change a task's own
  due date, use [Tasks](README.md#tasks-and-highlights).

File counts, commits and recent changes supply no completion percentage.
Use [Looking ahead and Weekly review](README.md#planning-and-reading) for
date-based planning. A sequence of accepted milestones with evidence for
each decision is still proposed.

## Locations and copies

Choose **Locations** beside **Map** or
follow **Locations and copies** from **Sources**. Open `/#explore/locations`
for all projects or `/#explore=bijou/locations` for Bijou. From File X-Ray,
the [view](public/locations.js) finds the page containing the selected Mac
file by its temporary ID. If the ID no longer resolves, choose a record
again. The view never substitutes a file with the same name or path.
Bookmarks retain the project and view. The tab keeps the source, search,
page and file selection in memory.

### Read the project matrix

1. In **Files by project**, choose a cell to list that project's records
   from one source. The arrows page through three sources at a time.
   **This Mac** appears when the Mac reader is enabled. If the index is
   missing, choose **Open Files** to build it, then return. **Reload view**
   checks the cache again. To rescan, use **Refresh** in Files.
2. Check **All files** for the source total. A Mac file in Bijou's folder
   marked **Used by** Subkey counts once in each row and once in the Mac
   total. **Unassigned** finds records with no visible project. Selections
   can overlap each other or the Mac index, so the headline counts records
   across sources. It cannot tell you how many physical copies exist.
3. Open **Coverage and access** for the Mac roots, index time and the
   dates of the visible Gather selections. A dash means no record under
   partial or unknown coverage. A zero means the reader counted none in
   the covered scope. Check [access and limits](data-sources.md#locations-and-copies)
   before drawing conclusions about missing files.
4. Search by words in a name or path. All words must match, in any order.
   Search narrows the list, leaving the matrix totals intact. Browse 12
   records per page or enter a page number. Select a row for its path,
   size, projects and evidence. **Back to files** returns focus to the row.

### Bring in a Gather inventory

In **Gather photos** (`/#photos=gather`), choose files, a folder, **Try a
collection** or **Open saved inventory**. Choose **Locations and copies**
in the same tab to see **All Gather sources**. Synology previews stay out
of the matrix. Select a single Gather source → **Group this source by
project** → check one or more projects → **Apply to this tab**. This groups
every record in that selection, even across filters. Clear the checkboxes
and apply to undo it. The project map and saved inventory stay unchanged.
Remove a source, lock or reload the tab to discard its grouping.

**Find offline** shows saved records with no file attached across all
projects. Choose **Saved only** in the source menu to keep a project filter.
The inventory date tells you when someone saved the list. A record can
appear here even with the drive connected. Locations cannot detect a drive,
open a saved path or confirm that a file still exists. You still need an
unlocked dashboard to use your own records.

### Compare copies

Use **Check for matches** in Gather before **Save inventory**. For an
eligible saved entry, use **[Reconnect files](README.md#save-and-reconnect-a-private-inventory)**
to reselect and check the original. Then return to Locations, select
**This Mac** and choose **Check bytes** on an eligible file. This reads
the entire original into the tab, up to 32 MiB (12 MiB for fonts). Use
**Cancel check** to stop or **Check again** for a new read. Opening a
preview in **File X-Ray** alone supplies no checksum.

**Copy evidence** compares the selection with all open Gather records,
the current Mac results page when shown and up to 64 Mac files checked
in this view. Check a file, switch projects in the matrix, then check a
renamed file to compare the two. Leaving Locations clears the Mac checks.
Files elsewhere in the index remain unchecked.

| Label | Evidence |
| --- | --- |
| **Verified match** | Both files were read in full this visit. Their positive sizes and SHA-256 checksums agree. |
| **Saved match** | Size and checksum agree, but at least one checksum comes only from a saved list. |
| **Same name only** | The names match. There is insufficient evidence to compare contents. |
| **Different records** | The names match, but recorded sizes or checksums disagree without two fresh checks. |
| **Different bytes** | Both same-named files were checked this visit and the results differ. |

Every occurrence stays separate. A match alone cannot identify the
original, establish version order or verify an independent backup or restore.

### Try the fictional example offline

With the workspace dependencies installed, run `node workspace/locations-sample.mjs`
from the repository root. Open the printed `Locations.html` path. Compare
the eagle print with its renamed copy, then choose **Find offline** and
search `Proof 1/ eagle` for the earlier revision. The [standalone example](locations-sample.mjs)
simulates the Mac Studio, Synology and Cove USB records and checks. It has
no network access, connected readers or picker. **Reset view** starts over.

## Sources and storage

**Sources** keeps the project context when available. Check the Mac file
and media counts, index time and latest observed project file change.
Expand **All Mac folders** for partial or unavailable roots. Other cards
open the corresponding reader under its own permissions. The [Mac folder
counts](data-sources.md#mac-coverage) exclude project links to files elsewhere.
Those links can add records to a project's **Locations** row.

**Proposed:** a **Storage** treemap would show logical bytes, with physical
allocation separate where known. Clones, compression and snapshots make
reclaimed space uncertain.

## From all projects to a single proof

**Design proposal · fictional example.** Imagine planning a family activity
for Kauai: the **2027 Blonien Cove T-shirt**. This is a test of what remains
to build. The trip, links, versions and milestones below are illustrative.

1. **All projects.** Choose “1 shared design” between Blonien Cove and
   Kauai 2027. See one logical work, its versions and a count of uses.
2. **Project.** Open a sequence of outcomes under its round cover: choose
   artwork, approve a proof, order shirts. Mark each **Done**, **Current**,
   **Waiting** or **Upcoming**. Sequence and actual dates stay separate.
3. **Milestone.** Open “Approve a proof” for the decision, next action,
   proposed date and acceptance evidence. Expand three to six selected
   examples into a contact sheet grouped by work and revision.
4. **File.** Extend **Locations** beyond the [fictional example](#try-the-fictional-example-offline)
   to retain approved observations of Studio, Synology and removable drive
   copies. Follow an older revision to the drive to reconnect.
5. **Preview.** Compare two proofs side by side. Follow the chosen version
   to the second project. Back restores the exact selection in the first.

Other proposed previews include video stills, audio waveforms and trusted
renders for design and 3D files. Keep a labeled tile when a preview fails.
Never fetch a cloud placeholder or start playback to fill a tile.

### Connections worth surfacing

A proposed **Show what this affects** action would trace only the work
waiting on this version. “The trip uses proof 2; proof 3 awaits review”
needs two version links and an approval record. Two projects waiting on
one decision need explicit dependencies. “Only known editable copy offline”
needs a defined search scope, a last check and a named drive to reconnect.

An arbitrary **Why are these connected?** query, automatic suggestions,
map lines for verified matches and a history of corrections remain
proposals. Filter inaccessible records before calculating any paths or
counts. Label suggestions separately and require review. Leave tasks and
accepted versions untouched when a new draft appears.

## Lessons from games, maps and graph tools

The [graph research](graph-research.md) compares evidence history, local
queries, grouping and navigation. Its trials and third-party tools are
proposals. The checkout draws the map in the dashboard without a graph
server, external layout service or model.

| Precedent | What to borrow |
| --- | --- |
| [Supreme Commander](https://bfme2.heavengames.com/interviews/taylor) | Strategic zoom toward the pointer. A distant symbol and the detailed object are the same target. |
| [Factorio remote view](https://www.factorio.com/blog/post/fff-380) and [history](https://www.factorio.com/blog/post/fff-397) | Its developers found that people tried to work inside a static preview. Let them select things there and jump directly between places. |
| [Cities: Skylines II](https://www.paradoxinteractive.com/games/cities-skylines-ii/features/traffic-ai) | Switch from a network overview to one road. Keep the familiar geography while changing which property is visible. |
| [Pad++](https://hci.ucsd.edu/hollan/Pubs/JH1995-1.pdf) and [Mapbox label placement](https://docs.mapbox.com/help/dive-deeper/optimize-map-label-placement/) | Semantic zoom changes representation as space allows. Give important labels priority over overlapping ones. |
| [Apple zoom transitions](https://developer.apple.com/documentation/uikit/enhancing-your-app-with-fluid-transitions) | Track the selected object's identity through a reversible transition, including a different selection on return. |
| [Obsidian local graph](https://obsidian.md/help/plugins/graph), [Bloom](https://neo4j.com/docs/bloom-user-guide/current/bloom-visual-tour/bloom-scene-interactions/) and [yFiles](https://www.yfiles.com/resources/how-to/collapsing-groups-in-diagrams) | Limit depth, expand by relationship and preserve the surrounding layout as groups open. |

A [study of shortest-path tasks](https://arxiv.org/abs/2008.07944) found
that readers struggled with dense graphs above 50 nodes and sparse ones
above 100. Those results concern a particular task. Test how well someone
can follow a proof to the right decision before increasing visual density.

## Choosing document tools

**Research only.** Keep authorized **references** in the overview.
These candidates are based on documentation. Qualification against the
owner's stores would require a separate decision.

| Tool | Best use here | Boundary to verify |
| --- | --- | --- |
| [NeoFinder](https://www.cdfinder.de/guide/1/info.html) | Commercial Mac catalog for offline disks and network volumes. First candidate for removable media. | Review [catalog settings](https://www.cdfinder.de/guide/3/3.3/cataloging_settings.html) for content reads. Test a [tabular export](https://www.cdfinder.de/guide/10/export_catalogs.html) for paths, dates and identity; XML requires a Business license. |
| [DEVONthink](https://www.devontechnologies.com/blog/20230818-understanding-indexing-files) | Commercial research desk for a deliberately selected document collection. External indexing leaves files in place. | The default is import. Indexed items can affect originals and external moves can break references. Test [relocation](https://www.devontechnologies.com/blog/20211130-relocate-indexed-files), tags and sync with disposable files. |
| [Recoll](https://www.recoll.org/usermanual/webhelp/docs/RCL.INDEXING.REMOVABLE.html) | Open-source search within approved text, with separate indexes and support for absent volumes. | The mount point must be a configured top directory and empty when unmounted for that preservation mode. The [index can reveal nearly all text](https://www.recoll.org/usermanual/webhelp/docs/RCL.INDEXING.STORAGE.SECURITY.html). Test Mac helpers and isolation before considering OCR. |
| [Diskover Community](https://github.com/diskoverdata/diskover-community) and [GrandPerspective](https://grandperspectiv.sourceforge.net/) | Metadata analytics across network storage or a focused Mac treemap. | Compare operating cost, export fidelity and [edition limits](https://diskoverdata.com/platform/features). Neither supplies owner-reviewed project progress. |
| [TagSpaces](https://docs.tagspaces.org/tagging) | Visual browsing and tagging of existing files. | Tags can rename files or create sidecars. Review [read-only and indexing controls](https://docs.tagspaces.org/ui/locations) by edition. Keep project annotations in the private catalog. |
| [Paperless-ngx](https://docs.paperless-ngx.com/usage/#the-consumption-directory), [Docspell](https://docspell.org/docs/configure/file-backends/) and [Mayan EDMS](https://docs.mayan-edms.com/chapters/features.html) | Managed records: searchable paperwork, correspondence or formal document workflows respectively. Consider a read connector to an existing repository. | Each manages its own documents. Paperless removes consumed files from its intake folder. Never point a consumer at an existing archive. Review ownership, exports and recovery before any separate intake. |

## What a first trial would prove

**Proposed trial for the wider catalog.** Keep Personal and Work indexes
separately protected on the Studio. [SQLite on local storage](https://www.sqlite.org/useovernet.html)
could hold approved metadata and typed relationships. Keep reviewed
associations and decisions portable and backed up separately from
rebuildable indexes. Preserve the [photo inventory](photo-inventory.md)
identities. Authorize **before** computing visible nodes, counts, edges,
paths and layouts. No automatic sharing with Chat.

Keep new scans, offline thumbnails, indexes, integrations and rollout
subject to separate approval. Use fictional material first. On desktop
and a physical phone, measure response and dropped frames during rapid
reversals and resize. Check [single-tap alternatives](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)
and try these tasks:

1. Find a waiting project, the exact proof blocking it and the next action.
   Compare two revisions and return to the original row, even after a resize.
2. Find both projects using one proof. Reconcile the graph, list and matrix
   without double-counting. Separate an unrelated file with the same name.
3. Locate a version on an offline drive. Distinguish a permitted historic
   record from a current preview, verified byte match and tested restore.
4. Revoke one source during a preview. Ensure its name, counts, paths,
   thumbnails, links and history disappear, including late responses.
5. Repeat with the keyboard, Reduce Motion and no 3D. Compare time,
   wrong turns and ability to explain the relationship with the plain list.
