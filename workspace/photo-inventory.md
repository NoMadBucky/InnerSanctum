---
type: Playbook
title: Photo inventory and Synology copies
description: Account for every source, verify each NAS copy and keep a portable record of captures, edits and albums.
tags: [photography, video, inventory, nas, synology, backup, migration, metadata]
sources:
  - resource: Owner's comprehensive photo record and Synology copy request, 2026-12-23
  - resource: /workspace/global-photos.md
  - resource: /workspace/archive-catalog.md
  - resource: /workspace/archive-register.csv
  - resource: /workspace/lightroom.md
  - resource: /workspace/media-archive.md
  - resource: /workspace/file-station.md
  - resource: /workspace/public/photo-gather.js
  - resource: /workspace/public/photo-files.js
  - resource: /workspace/public/photo-inventory.js
  - resource: /workspace/photo-gather.test.mjs
  - resource: Local LightCraft 0.23.0 relinking trial on public Canon photos, 2026-12-23
  - id: apple-export
    resource: https://support.apple.com/guide/photos/export-photos-videos-slideshows-and-memories-pht6e157c5f/mac
  - id: apple-backup
    resource: https://support.apple.com/guide/photos/back-up-your-library-pht6d60d10f/mac
  - id: icloud
    resource: https://support.apple.com/en-us/111762
  - id: library
    resource: https://support.apple.com/en-us/108345
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Photo inventory and Synology copies

Use this procedure for the [global photos plan](global-photos.md).
For each capture, answer: **Where did it come from? Which files and edits
belong to it? Where is the verified NAS copy? Can I find and play it?
Can I restore it independently?** Keep a dated answer to each question.

The earlier aggregate counts describe different scopes. They cannot tell
us which originals overlap. There is no complete item manifest yet.
Gather can help with a small selection. The archive procedure below
still requires approval for each source and operation.

## Before touching a source

Copy this worksheet into private, encrypted storage outside Git, OKF,
`SourceFiles/`, Chat, gallery roots and sync. Protect backups the same
way. Keep credentials, recovery keys and expiring download links separate.
Use one sheet per operation. An approval to list names covers no content
reads, downloads, permission changes or writes.

| Record | Fill in before starting |
| --- | --- |
| Scope | Operator, date, source ID and owner, account or volume identity, exact paths or selection, exclusions, cutoff and time zone. |
| Action | Metadata listing, content read, export request, download, local copy, NAS write, backup, restore or viewer trial. List approved actions separately. |
| Destinations | Fresh batch ID, exact staging path, NAS share and path, independent backup device, empty restore path, private evidence location and allowed writers. |
| Limits | Usable bytes per volume, reserve, elapsed time, deadline, network budget, file-size limits and conditions for stopping. |
| Acceptance | Expected items, units, bytes if known, required edits and albums, digest checks, viewing tests and who reviews exceptions. |
| Stop and rollback | How to stop the new job, isolate partial output, revoke temporary grants, preserve previous files and catalog, and verify the prior view. Note irreversible actions such as requesting a provider export. |

Resolve unknown capacity, conflicting writers, missing consent, unreliable
media or an unclear target before that operation. Keep Work media separate.
Use a healthy disposable batch to test transfers and failures before using
irreplaceable material.

## Map the sources

Start with one row per physical or logical source in a **private copy**
of the [blank register](archive-register.csv). Give accounts, libraries,
volumes, folders, backups and containers their own child IDs. Mark
**expected, located, blocked, partial or cataloged** using the
[archive procedure](archive-catalog.md#record-coverage-separately-from-recovery).
Include places still to check. Record which sources may contain the only
copy and address those risks first.

| Source | First approved check | What to bring forward when separately approved |
| --- | --- | --- |
| Lightroom cloud, desktop Local and Classic | Compare account and sync status, catalogs, devices and original locations. Identify Smart Previews and missing disks. | [Export synced files](lightroom.md#bulk-export), then collect local originals, catalogs, renders, versions, collections and sidecars. |
| Apple Photos and iCloud | Identify every library, device, personal and shared scope, referenced files, hidden items, originals optimized away and pending sync. | Use the [Apple procedure](#apple-photos-and-icloud). Track actual resources and album relationships. |
| Mac Studio and other computers | List all approved volumes and user folders, including loose files, imports, downloads, scans, exports, editing projects, old libraries and local backups. | Keep the original tree and active Mac links. Include sidecars, layered masters, linked files, disk images and packages requiring separate review. |
| Synology | Separately inventory permitted shares, homes, Photos spaces, Drive folders, previous Lightroom exports, backups and unindexed paths. Check online-only sync entries at the source. | Establish the underlying file location where permitted. Record an existing verified NAS original in place; keep Photos and Drive IDs as additional references. Do not count different views of one path as separate copies. |
| Phones, cameras, cards, old USB drives and discs | Tag disconnected media first. Identify device-only photos, pending uploads and card folders. Follow [safe intake](archive-catalog.md#first-digital-pass-once-approved). | Preserve the entire approved camera or video folder structure and companion files. Reconcile every item with any previous import. Stop on failing media. |
| Other clouds, family contributions, messages, shared albums and older exports | Identify access rights, original availability, expiration, compressed downloads and whether a rendition is the only surviving version. | Preserve available generations, context, owner and permissions. Request missing originals separately. Keep a received JPEG distinct from a camera original. |
| Prints, albums, negatives, slides, tapes and film | Count boxes, pages, rolls and recordings. Record order, condition, inscriptions, date range and physical location. | After a separate digitization decision, link fronts, backs, archival scans or video transfers, and viewing copies to the physical ID. Retain the physical source. |

List every entry, including unknown extensions and unreadable items.
Record skipped trees, exclusions, links without following them, permission
errors, incomplete pages and unopened archives. Keep a resume position
and check for repeats or missing pages. A placeholder needs a source
retrieval decision. A damaged device needs a recovery decision.

### Apple Photos and iCloud

1. Record Photos version, counts by type and scope, last sync, missing
   items, albums, folders, favorites, edits and shared permissions before
   export. A permission denial stays **blocked**. Do not open or modify
   the library package internally.
2. Check **Photos → Settings → iCloud** with approval. **Optimize Mac
   Storage** can leave full originals in iCloud. A switch to **Download
   Originals to this Mac** requires permission and space for the full
   library. For a bounded alternative, iCloud.com allows up to 1,000
   selections at a time; choose **Unmodified Originals** and record the
   selected IDs or an unambiguous selection list.[^icloud]
3. In Photos on Mac, select a recorded batch, then **File → Export →
   Export Unmodified Original**. Choose **Export IPTC as XMP** where
   available and retain original names. Export to a fresh unsynced
   directory. Check every Live Photo for both a still and a video.[^apple-export]
   Test both members of RAW+JPEG pairs. Record missing resources and
   resolve them from the device, disk or separately authorized export.
4. Export valued current edits separately with **Export Photos** or
   **Export Videos** at the required size, quality and profile. Compare
   crops, dates, portrait effects, motion, audio and trims. Preserve
   available adjustment data and a consistent library backup.
5. Back up each library and its referenced files separately.[^apple-backup]
   Keep the live library on supported Mac storage.[^library] Test a
   restored copy on isolated Mac storage with sync and sharing disabled.
   Do not designate it as the system library.

[^icloud]: [Apple: Download iCloud photos and videos](https://support.apple.com/en-us/111762), December 17, 2026. Deletions can propagate to synced devices.
[^apple-export]: [Apple: Export photos and videos on Mac](https://support.apple.com/guide/photos/export-photos-videos-slideshows-and-memories-pht6e157c5f/mac).
[^apple-backup]: [Apple: Back up your photo library](https://support.apple.com/guide/photos/back-up-your-library-pht6d60d10f/mac).
[^library]: [Apple: Prepare storage for Photos](https://support.apple.com/en-us/108345). Keep the live library off network shares.

## Gather inventories

Use [Gather photos](README.md#gather-photos) in the checkout or offline
to rehearse intake on public examples. Select up to 500 items per tab,
name the sources and note skipped paths. Folder selection preserves the
relative directory; a flat selection may provide only filenames. **Possible
pairs** uses names within one source and folder. Keep every occurrence.
Confirm RAW+JPEG, Live Photos and sidecars separately, including appended
names like `frame.CR2.xmp`. Preserve unknown companions for later review.

1. Review **Undated** and **Needs review**. Inspect the **Displayed**
   and **Dimensions** fields separately. The local CR2 viewer uses a
   camera JPEG; the dimensions come from source metadata. Use **Immich
   formats** to plan tests of the filtered extensions. A supported name
   and a visible thumbnail establish neither a full decode nor a backup.
2. **Check for matches** reads the complete contents of each eligible
   local file across all sources, including recognized sidecars, up to
   32 MiB per file. It skips unknown and empty files. For larger files,
   arrange a separately authorized streaming read and hash. The standard,
   Dual Pixel and multiple-exposure [Canon examples](global-photos.md#canon-raw-editor-trial)
   all exceed this limit even though Gather can display their previews.
3. **Save inventory** downloads an unencrypted [version 1 JSON Lines file](public/photo-inventory.js)
   up to 8 MiB. Its snapshot, sources and items include paths, sizes,
   selected metadata, favorites and any checksums across all local and
   example sources. There are no photo bytes, permanent handles, NAS
   records or album relationships. Keep the list in encrypted private
   storage. Do not promote temporary item IDs to permanent capture IDs.
4. **Open saved inventory** restores listings. **Reconnect files** asks
   for the source again and requires an exact unique relative path in both
   lists, equal size and a matching freshly computed SHA-256. A saved hash
   describes a previous read. Leave unmatched items detached and record
   exceptions. **Reconnect examples** provides a safe rehearsal.

This list covers a selection only. Record skipped paths, gaps, source
identity and independent verification in the full inventory below.
Synology Photos stills and [Studio previews](file-station.md#mac-studio-previews-in-gather)
are temporary. Neither supplies the NAS read-back evidence.

[Photo review](README.md#photo-review) can save decisions
and dated counts in a separate progress file. Keep both downloads to
resume a Gather review: the inventory restores the listing and progress
restores the decisions. Save eligible checksums in Gather before exporting
the inventory if you plan to reconnect. A working preview and an Integrated
label leave the original and backup verification steps below outstanding.

## Portable records

Use versioned UTF-8 JSON Lines exports, one record per line, with a
schema version, batch ID and observation time. IDs are local and stable
across renames, transfers and application changes. Keep native IDs scoped
to provider, account, library and version. Preserve original names and
relative paths losslessly, with a reversible mapping for any encoding or
filesystem restrictions. A search index can be rebuilt from these records.

| Record | Minimum fields |
| --- | --- |
| Source snapshot | Source and parent IDs, scope, date, last sync, collection or volume identity, listing method, expected totals and units, exclusions, errors and resume point. |
| Source item | Source snapshot and item IDs, original locator, version, capture link or unresolved status, expected resources, observed metadata, restrictions and evidence of any suggested match. |
| Capture | Capture ID, media type, original and corrected time, offset and precision, event, location, caption, creator, keywords, rating, favorite, rights, selected display version and group relationships. |
| Resource | Resource ID, capture or collection link, role, original name, format and codec, bytes, SHA-256 when read, dimensions or duration, companion and parent IDs, edit version, decoder result and origin of the reference hash. |
| File location | Resource ID, device or service and path, source item ID, local or cloud availability, copy role, batch, observed bytes and digest, read-back time, verification result and failure reason. |
| Organization | Album ID and parent, title, type, cover, source IDs, membership rows with capture ID, version and position; saved rules and dated results. Keep removals and revisions. |
| Access and tests | Owner, allowed audience, approved derivative IDs, publication and revocation history; client, version, preview and playback result; independent backup and restore evidence. Keep restricted fields outside shared exports. |
| Exception | Affected IDs, missing or uncertain evidence, impact, responsible person, next action, resolution and date. Preserve the original observation. |

Keep every original metadata value with its source. An owner correction
changes the display value. Retain conflicting values for review. Never
let a second import silently undo a correction. Represent unknown values
as unknown, including an unmeasured count. Preserve an earlier snapshot
when a device goes offline.

### Reconcile without deleting

- Match **files** by byte length and SHA-256 after approved reads. Record
  every occurrence, even if identical. Changed bytes at a known path are
  a new version or a conflict. Preserve both. Never overwrite or deduplicate
  during intake.
- **Verify before relinking.** In the LightCraft 0.23.0 trial,
  `library.findMissing` attached a disposable CR2 with a one-byte change,
  the same name and the same size. It reported `verified: false` and kept
  that link after reopening. Restrict relinking to a fresh directory of
  independently verified resources. Compare every resulting path and
  digest to its expected resource ID, then recheck edits and albums.
- Match **captures** using reliable source IDs, pairing identifiers,
  explicit edit lineage and reviewed evidence. Name, time, dimensions,
  camera and visual similarity can suggest a match. Two similar exposures
  stay separate until confirmed. Record ambiguous relationships in Review.
- Count **source items**, **captures**, **original resources**, **edits
  and companions**, **locations** and **album memberships** separately.
  Reconcile each source snapshot against its own units, in both directions.
  Every expected item needs a match or exception; every extra file needs
  a source or explanation. Never subtract one provider's total from another.

**Check the arithmetic.** The [trip example](global-photos.md#organize-once)
has three captures, five original resources, one TIFF and four album
memberships. Finding the same RAW on a second disk adds a location.
If the Live Photo movie is missing on the NAS, report **4 of 5 original
resources** verified there and **2 of 3 captures** complete there, even
if all three tiles display. The TIFF and album order have their own checks.

## Space worksheet

Measure **usable free bytes** by volume, including quotas and snapshot
retention. Use consistent units. Check maximum single-file size, filename
and path limits, case collisions, available network throughput and the
largest video. Keep operating space for existing services.

| Destination | Peak additional space to budget |
| --- | --- |
| Staging | All retained ZIPs + expanded originals and edits + supplemental local files + failed attempts, temporary output and extraction overhead. |
| NAS library | Files still needed + incoming and final copies if both coexist + portable records, edits, viewing exports and catalog backups + snapshots, growth and reserve. Count proposed new copies conservatively until existing files are verified. |
| Optional NAS service storage | Budget separately for any approved catalog snapshots or generated previews. The [paused Immich trial](immich/README.md#storage-and-processing) has different requirements. Reading embedded CR2 previews needs no writable share. |
| Studio | Bound temporary rendering memory, the current editing selection, temporary catalog and export space. Verify durable copies and a fresh-session restore before releasing working files. No permanent photo library, database or preview cache. Keep a reserve for existing workloads. |
| Each independent backup | Protected files, database and portable records, retained versions, encryption and backup overhead, growth and reserve. |
| Restore test | Empty space for an entire test batch, its catalog, working copy and rebuilt previews. Identify where a full restore could fit. |

Add simultaneous demands on the **same** volume. For example, 100 GB of
retained ZIPs, 140 GB extracted, 10 GB temporary and 50 GB reserve require
300 GB free on staging alone. A slower staged approach must still have room
to retain all delivered ZIPs through verification. Measure sustained bytes
per second and divide each transfer size by its rate. Add read-back,
retries, extraction and operator time. Do not start a time-limited export
on a file count alone.

## Copy and verify a batch

1. **Freeze the list.** Save a dated manifest of expected resources and
   album relationships. Preserve a digest of the manifest separately.
   Record additions and changes during the run for the next pass. Leave
   the existing library, sync settings and album contents alone.
2. **Stage.** Copy to a fresh, private, unsynced batch. Retain source
   paths, sidecars, metadata, file times and directory structures. Check
   the capture time and offset on each edited version against its parent.
   Record [missing dates and offset differences](immich/README.md#capture-times)
   before indexing. File timestamps alone cannot prove capture time. Use a separate
   authorized transfer process for large files; the dashboard's
   [File Station reader](file-station.md) is bounded. Reject links,
   conflicting names or unexpected mounts. Never use a mirror with deletion.
3. **Establish a reference.** For stable readable sources compare source
   bytes and SHA-256 with staging. Recheck identity, size and modification
   time for changes during the read. For a provider export without a source
   digest, record **matches delivered export** and check provenance, type,
   full resolution, duration and edit state independently. Leave
   camera-original identity unconfirmed where evidence is insufficient.
4. **Write only the approved NAS batch.** Verify host, share, permissions
   and free space again. Use a dedicated restricted transfer account and
   fresh filenames. Keep incomplete transfers out of indexing. If an
   approved existing NAS resource matches and is protected, record its
   location directly. A NAS-only file needs an independent backup; its
   first hash is a baseline, with provenance checked separately.
5. **Read back.** Close and reopen the destination independently. Re-list
   the final paths and recalculate every digest from NAS bytes. Compare
   file counts, bytes, relative paths and per-file digests with the
   reference. Record mismatches and unexpected extras. A successful
   transfer message or thumbnail is insufficient.
6. **Protect.** Copy the verified files, manifests, organization, application
   state and permissions to an independent destination. Verify the backup
   through actual reads or isolated restores. Plan [three copies](media-archive.md#recovery-and-pilot)
   including encrypted offsite protection and an offline or immutable
   copy. Confirm keys can be recovered separately.
7. **Restore and view.** Restore to an empty target with the original and
   NAS unavailable to the restore job. Compare every restored digest;
   rebuild a representative album, reopen required edits and run the
   [viewing tests](global-photos.md#photos-and-video-playback). Cover each
   source, device family, file type and exception class. Record the sample
   size and untested remainder separately from full verification.
8. **Accept.** Keep completed archive batches read-only. Authorize indexing
   only for accepted locations, reconcile the viewer's results, and check
   that the original tree is unchanged. Compare a fresh source snapshot
   against the cutoff and process changes as new batches.

**Stop on failure.** Pause the affected job, isolate the incomplete batch
and retain the last good manifest and catalog. Verify the source, device,
permissions and remaining space. Re-read a suspected mismatch if safe.
On retry, verify already completed files and give uncertain attempts
separate paths. Resume only from a reconciled list. If an index goes
wrong, withdraw that test view and restore its prior catalog in isolation.
No cleanup, permission expansion or source deletion is implied.

## Completion report

Use one line per source and a separate consolidated view by capture.
Report the date and exclusions. For each metric state the denominator,
verified count and bytes where meaningful, missing count, unresolved
count and exception references. A zero denominator is **unassessed**
unless a complete listing confirms the source was empty.

| Claim | Evidence required |
| --- | --- |
| Accounted for | Every known source is listed; all in-scope source items and extra files are reconciled. Separately disclose blocked sources and unknown totals. |
| On Synology | Every required resource has a verified NAS location. Show reference quality and all incomplete captures. Count previews and renders separately. |
| Organized | Required metadata, versions, album relationships, order and saved rules survived an independent rebuild. |
| Viewable | Indexed captures reconcile to the expected list. Report unsupported files and per-client test results separately. |
| Protected | Independent copies verified for all required resources and catalogs. Report actual restore coverage and failures separately. |

Claim completeness only for a named scope and date with no outstanding
gaps for that claim. Never describe the entire collection as complete
while a relevant source is missing, blocked or still unexamined.

## Ongoing intake and checks

- **After each shoot or import:** choose one [intake route](media-archive.md#direct-uploads)
  per source. Use isolated phone inboxes, a complete card copy or a scan
  batch. Keep the device or card intact. Reconcile native files and
  companions before accepting the batch; retry without overwriting.
- **After each editing session:** save a new version, export the changed
  organization, back it up and refresh only affected previews. Compare
  with the phone view. Treat source deletions as review items.
- **Proposed weekly review:** check missed phone uploads, sync and import
  exceptions, new sources, incomplete pairs, backup results and storage
  forecasts. Record the last successful run per source.
- **Proposed monthly check:** reconcile source changes, verify a rotating
  set of digests and check that the rotation covers the collection on an
  agreed schedule. Review sharing and revoke obsolete grants with approval.
- **Proposed quarterly and after upgrades:** restore a different album
  and video, test catalog rebuild, access denials and playback, and record
  elapsed time. Reopen failed checks. Review backup retention, offsite
  access and available restore space.

These are proposed operating intervals. No recurring jobs, reminders,
device imports or retention changes have been set up.
