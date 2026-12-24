---
type: Reference
title: Data sources and access
description: What each project can see, what stays at the source and how to verify or revoke a connection.
tags: [projects, data, catalog, permissions, planning]
sources:
  - resource: Owner's project goals for visibility and in-place management, 2026-12-23
  - resource: /workspace/README.md
  - resource: /workspace/public/explore.js
  - resource: /workspace/public/xray.js
  - resource: /workspace/public/universe.js
  - resource: /workspace/server.mjs
  - resource: /workspace/library.mjs
  - resource: /workspace/library.py
  - resource: /workspace/clusters.mjs
  - resource: /workspace/universe.mjs
  - resource: /workspace/preferences.mjs
  - resource: /workspace/connections.mjs
  - resource: /workspace/planning.mjs
  - resource: /workspace/public/trending.js
  - resource: /workspace/trending.mjs
  - resource: /workspace/reading.mjs
  - resource: /workspace/archive-catalog.md
  - resource: /docs/knowledge.md
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Data sources and access

**Checkout guide · December 23, 2026.** In the [project map](library-design.md),
choose **Sources** to see what the Mac index covered. Open a local file
in **File X-Ray** for its exact location. Other readers have their own
permissions and evidence. The proposed [source register](#one-record-per-scope)
would account for every known source, including gaps and offline copies,
while leaving originals in place.

This guide describes the checkout, including optional features. It makes
no claim about deployment, current connections or live health. The
[project registry](../project-registry.md) owns routes and dated operating
evidence. Listing a source here grants no access.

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
requests **Mac files** coverage when enabled. **Project registry** opens
Connections. **Planning** and **Gather photos** have separate cards.
Depending on the enabled features, the view adds Synology Photos and File
Station, Tasks, Calendar, Inbox, Bluesky, Reading, GitHub Trending, Spaces,
Cloudflare and Containers. Open a card to check its reader. Home shortcuts
reveal their panels; GitHub still waits for **Load rankings**. The cards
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
| [Personal and BHO tasks](README.md#tasks-and-highlights) | Two separately authorized lists. Monthly archives stay read-only. The task adapters have no general knowledge or attachment browser. | Access defaults off. Per-store read or write setting, verified Personal adoption and registered Work identity. Guarded writes stay in the original store. Work changes require confirmation. |
| [Home Hub](README.md#home-hub) | Illustrative cabin views from six reviewed renders when available, optional house labels and planning links. | The Mac validates pinned artwork separately. SimLake requires its own sign-in. Device readings and controls remain proposed. |
| [Docker Desktop](README.md#explore-project-connections) | Running and stopped container summaries on the local engine. A failed refresh can leave dated results. | Fixed local socket and limited listing command. No logs, environments, mounts or controls. The socket itself is privileged. |
| [Local Chat](README.md#chat-with-unsloth-on-the-mac) | Conversation and explicitly chosen project summaries or reviewed text excerpts. A project selection grants no automatic file access. | Dedicated inference-only key in Mac Keychain for local Unsloth. The server rechecks selected preview text on send. No automatic map, plans, NAS, feed or task context and no cloud fallback. |

### Photos, files and copies

| Source | Visible scope | Access and limits |
| --- | --- | --- |
| [Synology File Station](file-station.md) | One requested folder at a time, 48 entries per page. Totals can include excluded entries. No recursive NAS inventory. | [Mac DSM session](README.md#dsm-sign-in-on-the-mac) and File Station rights. Selecting an eligible file up to 32 MiB delivers its bytes to the browser. **Save a copy** persists a download. |
| [Synology Photos](synology-photos.md) | Personal and Shared spaces, albums, metadata and still previews as permitted. Home can load recent items automatically. Counts cover the Photos index. | Same DSM session, separate Photos rights. Use DSM for originals and playback. A preview alone cannot establish access to native bytes. |
| [Gather photos](README.md#gather-photos) | Up to 500 entries per tab across chosen files or folders, examples, restored records and NAS previews. Local selections and searches stay in the tab. | Local selection may cause the device to download cloud files. Optional inventory downloads are unencrypted and contain metadata, never media or NAS records. The [Photos sample](README.md#try-the-photos-sample) uses bundled examples. |
| [NAS previews in Gather](README.md#add-nas-previews) | Photos supplies up to 24 still previews per timeline page. File Station allows up to 12 selected stills per page, 24 Studio items per view including failures. | **Create previews** reads each eligible file up to 32 MiB in full on the Mac and returns a JPEG and limited details. Leaving Gather clears NAS previews. They stay out of checksums, reconnection, saved inventories and Chat. |

**When do bytes matter?** In Gather, **Check for matches** reads eligible
unchecked local files across filters, including recognized RAW files and
sidecars, up to 32 MiB each. Matches require equal sizes and full-file
SHA-256 checksums. [Reconnection](README.md#save-and-reconnect-a-private-inventory)
also requires a unique, exact relative path and a fresh checksum. Matching
entries stay separate. A saved checksum describes an earlier read. Verify
[NAS copies and restores](photo-inventory.md) independently. These checks
do not run in the project map.

The [December 22 File Station check](file-station.md#what-was-verified)
covered listings and logout. Transfer and rendering tests used fixtures.
Actual transfer permissions and headers still need a separately approved
test with a disposable file.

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
| [mailbox.org](mailbox.md) | Optional INBOX counts and up to eight recent headers with unread flags. No bodies, attachments, remote images, persistent index or Chat. | Read-only IMAP selection with a dedicated app password in login Keychain. Clear the preview and revoke access separately. Synthetic testing only. |
| [AT Protocol Spaces](atproto-spaces.md) | Authorized records and attachments on demand. Membership-only Spaces may need a known link. Search covers loaded records. | Read-only OAuth through the host Mac. In-memory grant shared across signed-in views. Disconnect and check provider grants separately. |
| [Cloudflare](README.md#cloudflare-on-home) | Selected zones, Workers, hosts, Pages and tunnels in one account. Visible Home tabs request updates every 30 seconds when connected. | Scoped read token in Mac Keychain. Configuration status cannot establish uptime. Revoke at the provider as well as disconnecting locally. |
| [Headlines and Hacker News](README.md#headlines-and-hacker-news) | Eight fixed public feeds, up to 30 dated entries each. Top or New checks the first 30 stories in the selected list. Home pages 12 at a time. | The Mac requests feeds without account credentials. Hacker News waits for selection or refresh. Interest matching is local. Saved reading uses the private plan store. |
| [Bluesky](README.md#bluesky) | Up to 12 public Following or Discover posts. Following uses a fixed public account identifier and checks up to 200 follows. Coverage can be incomplete. | Public Mac requests without account credentials or Spaces grants. The signed-in timeline opens separately. |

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
| [Financial apps](finance.md) | Budget and investment records have distinct owners, dates and permissions. | Research only. Compare with invented transactions before considering a private export or connection. |
| Other document services | One account, repository, collection and audience per record. Identify retention, version history and server-enforced permissions. | Link first. For an existing service, evaluate a scoped read API without importing its records again. |
| Family trips and contributions | Separate owner, traveler and family scopes for approved material. Distinguish a published selection from private drafts. | Open the existing signed-in app. A project link grants no access to passes, other accounts, private photos or locations. |
| [Home Hub](home-assistant.md) | One property, device and permitted set of readings. | Status only if supported with an appropriate identity. Any control, location or photo access is a separate decision. |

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
