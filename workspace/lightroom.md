---
type: Playbook
title: Lightroom bulk export and recovery
description: Preserve Lightroom albums, originals, videos and edits through a staged export, NAS verification and independent restore.
tags: [integration, lightroom, adobe, photography, backup, migration]
sources:
  - id: export
    resource: https://helpx.adobe.com/lightroom/web/share-your-work/review-and-download/download-all-synced-files.html
  - resource: https://helpx.adobe.com/lightroom/desktop/save-share-and-export/save-share-photos.html
  - id: versions
    resource: https://helpx.adobe.com/lightroom/desktop/edit-photos/edit-photos.html
  - id: video
    resource: https://helpx.adobe.com/lightroom/desktop/edit-videos/edit-videos.html
  - id: local
    resource: https://helpx.adobe.com/lightroom/desktop/introduction/release-notes.html
  - resource: https://helpx.adobe.com/lightroom/desktop/organize-photos/organize-photos.html
  - resource: https://helpx.adobe.com/lightroom/desktop/troubleshooting/known-issues.html
  - resource: https://helpx.adobe.com/lightroom/desktop/troubleshooting/fixed-issues.html
  - resource: https://helpx.adobe.com/lightroom/web/share-your-work/share-and-invite/share-photos-and-albums-for-review.html
  - resource: /workspace/global-photos.md
  - resource: /workspace/photo-inventory.md
  - resource: Synthetic Lightroom Classic catalog import and inspection tests, 2026-12-23
  - resource: https://github.com/storytold/lightcraft/issues/1234
  - resource: https://github.com/storytold/lightcraft/blob/v0.23.0/crates/engine/src/lightroom_sqlite.rs
  - resource: https://github.com/storytold/lightcraft/blob/v0.23.0/crates/engine/src/lightroom_catalog.rs
  - id: classic
    resource: https://helpx.adobe.com/lightroom-classic/desktop/manage-catalogs-and-files/back-catalog.html
  - id: sidecars
    resource: https://helpx.adobe.com/lightroom-classic/desktop/organize-photos-in-lightroom-classic/create-xmp-acr-files.html
  - id: sync
    resource: https://helpx.adobe.com/lightroom-classic/desktop/technical-support/workflow-issues/sync-issues/sync-faq.html
  - id: keywords
    resource: https://helpx.adobe.com/lightroom-classic/desktop/help/lightroom-mobile-desktop-features.html
  - resource: https://helpx.adobe.com/lightroom/desktop/add-import-and-capture-photos/access-photos.html
  - resource: https://developer.adobe.com/lightroom/lightroom-api-docs/getting-started/create-integration/
  - resource: https://developer.adobe.com/lightroom/lightroom-api-docs/getting-started/authenticate-customers/
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Lightroom bulk export and recovery

Lightroom is one source for the [global photos plan](global-photos.md).
Start by rebuilding a familiar album without Adobe. Preserve three things
separately: the original files, how the edits look and how to continue
editing them. Keep the subscription, sync settings, cloud library and
existing originals intact.

## Rehearse one album

Proposed only. Agree on the exact sources, destinations, actions, checks
and rollback before each operation. Keep the item list and all media
outside Git, Chat and OKF.

1. **Choose an existing album** of about 12–20 items. Record membership,
   order and expected edits. Aim for a cloud original, a Classic-synced
   photo, a RAW+JPEG pair, video with audio, a crop or mask, two versions
   and a photo in two albums. Add any available extra examples to the
   private test list without changing the album.
2. **Find each original.** Check space for the batch, backup and restore.
   Copy local files into a fresh, unsynced folder. For selected cloud
   photos use Lightroom desktop's [Original export](https://helpx.adobe.com/lightroom/desktop/save-share-and-export/save-share-photos.html).
   Photos synced **from Classic** upload as Smart Previews.[^sync] Trace
   those to the original disk or its backup. Check native format, dimensions
   and video duration against the source. Count preview-only items as gaps.
3. **Preserve the work.** Keep both files of each pair, embedded metadata,
   XMP, ACR and other companions. Retain an approved backup of the closed
   Classic catalog (`.lrcat` and `.lrcat-data` where present). Render each
   valued photo edit as a full-size TIFF or high-quality JPEG and check it
   against Lightroom. In the [private catalog](photo-inventory.md#portable-records)
   link files to versions and albums; record dates, orientation, captions,
   keywords, ratings, flags, stacks and sharing restrictions.
4. **Verify the copies.** Record SHA-256 hashes, comparing with source
   bytes wherever accessible. Follow the [batch procedure](photo-inventory.md#copy-and-verify-a-batch)
   for an approved NAS destination and independent backup outside sync.
   Read back and verify both copies.
5. **Restore from the backup alone** into an empty folder with the source
   and staging folder unavailable. Verify every hash. Offline, in non-Adobe
   software, decode each original, play the video with sound and rebuild
   the album from the manifest. Compare order, metadata and renders.
   A render proves appearance only. Where editability matters, reopen and
   adjust the existing edits on a copy. Record lost controls or history.
    Repeat the [viewing and organizing tests](global-photos.md#acceptance-checklist)
    with the replacement tools under consideration.

### Check a LightCraft import

The [Canon trial](global-photos.md#canon-raw-editor-trial) favors LightCraft
for the first editing session. **Treat every skipped settings table as
a failed migration.** These checks apply to a copy of a Classic `.lrcat`
catalog. The [Lightroom cloud export](#bulk-export) is a separate workflow.

On 2026-12-23 both LightCraft 0.23.0 and RAWmakase 0.14.0 imported a
small synthetic Classic catalog with a Canon virtual copy, a collection,
ratings, flags and color labels. Within each editor the imported Canon
+1.5 EV result matched a direct +1.5 EV adjustment. LightCraft also kept
the monochrome virtual copy. This exercise provides no comparison with
Adobe's own rendering, custom profiles, masks or edit history.

With LightCraft, a second test varied only the padding of the develop
settings in two synthetic catalogs with identical records. Each referenced
five public CR2s plus virtual copies. The test exceeded the
[256 MiB per-table payload limit](https://github.com/storytold/lightcraft/blob/v0.23.0/crates/engine/src/lightroom_sqlite.rs).
The importer [can skip optional tables](https://github.com/storytold/lightcraft/blob/v0.23.0/crates/engine/src/lightroom_catalog.rs)
and continue. The size of the entire `.lrcat` or the number of cloud
files cannot predict this result.

| Develop-settings text | Imported | Failed records | Edited | Inspection and import |
| --- | ---: | ---: | ---: | --- |
| 137,886 bytes | 1,029 | 0 | 1,029 | No warnings; checked exposure and point curve present. |
| 257.25 MiB | 1,029 | 0 | 0 | Both warned that `Adobe_imageDevelopSettings` exceeded the bounded import size. |

1. With permission, keep a closed original catalog and an independent
   backup. Record the expected edited IDs, virtual copies, named versions,
   ordered collections, missing originals and reference renders first.
2. On a disposable copy, inspect with `library.inspectLightroom`. Save
   all warnings privately. In the padded test `missing` and `skipped`
   were empty; the warning identified the [problem](https://github.com/storytold/lightcraft/issues/1234)
   before import. Stop on any skipped table or unexplained difference.
3. Import into an empty test library. Compare the import mapping and
   `catalog.stats` with the source. Check the actual controls and render
   every valued version after reopening. Verify the source hashes and
   [relinked files](photo-inventory.md#reconcile-without-deleting).
4. Keep unsupported settings, Adobe catalogs, XMP/ACR companions and
   full-quality reference renders. Resolve exceptions on new test copies.
   Repeat on the exact replacement version before any subscription decision.

## Before a full export

Proceed only after the sample passes the owner's requirements. For each
approved read-only inventory, record the date, scope, source identity,
sync state, incomplete pages and unreadable entries privately.

| Source | Evidence to collect | What can be missing |
| --- | --- | --- |
| Lightroom cloud | Confirm the intended account, All Photos count, videos, storage used, sync errors, albums and shared contributions. Check what Adobe lists for export. | Unsynced devices, local-only files, shared media assets without download rights and Classic originals for synced Smart Previews. |
| Lightroom desktop | Check sync status and original storage preferences on each source Mac. Locate `.lrlibrary` packages and separate original folders. | A managed library can contain a cache and previews. Its size or presence cannot prove that all full-resolution files are local. |
| Lightroom Classic | Locate `.lrcat`, `.lrcat-data`, catalog ZIPs, original folders, sidecars and any offline volumes. Check missing-original reports on the owning computer. | A Classic catalog backup preserves catalog data. The photographs and exports need their own backup.[^classic] |
| NAS | Use [File Station](file-station.md) to count probable RAW, image, video, sidecar, catalog and preview files separately, with bytes, exclusions and unreadable paths. | [Photos](synology-photos.md) indexes selected paths. Other folders and packages need separate accounting. A partial name scan cannot establish coverage. |

Include [other sources](media-archive.md#discovery-and-migration). Match
items by source ID where available and files by digest where readable.
Reconcile counts and bytes by resource type; track duplicates, gaps and
uncertain matches separately. Report **verified, missing and unknown**
totals. Resolve the source for each required original before scaling up.
Avoid opening a live library on a network share or altering its internals.

### Desktop and Classic limits to check

- Since Classic 15.0, heavy edits, masks or AI settings can produce a
  second `.ACR` sidecar alongside `.XMP` when metadata is saved.[^sidecars]
  Treat scans that omitted `.ACR` as incomplete. Preserve both, embedded
  edits and catalog data. Leave automatic writing and sync settings alone.
- Classic downloads cloud originals, including videos. It cannot upload
  videos or sync history steps, snapshots or PSB files. Deletions can
  propagate to the cloud.[^sync] Classic 15.4+ adds keyword sync. Verify
  settings and older images; hierarchies flatten in the cloud apps.[^keywords]
- Lightroom desktop **Local** can hold separate XMP and ACR sidecars for
  RAW files and can have its own named versions.[^local] Check both
  **Local** and **Cloud**. Preserve linked originals, embedded metadata,
  sidecars and rendered versions from each. Do not turn on sync or switch
  the synced catalog to collect an older library.

[^sidecars]: [Adobe: XMP and ACR sidecars](https://helpx.adobe.com/lightroom-classic/desktop/organize-photos-in-lightroom-classic/create-xmp-acr-files.html).
[^sync]: [Adobe: Classic sync FAQ](https://helpx.adobe.com/lightroom-classic/desktop/technical-support/workflow-issues/sync-issues/sync-faq.html), October 2025.
[^keywords]: [Adobe: Sync keywords](https://helpx.adobe.com/lightroom-classic/desktop/help/lightroom-mobile-desktop-features.html), June 2026.
[^local]: [Adobe: Lightroom desktop releases](https://helpx.adobe.com/lightroom/desktop/introduction/release-notes.html), versions 9.3 and 10.0; [Local editing and versions](https://helpx.adobe.com/lightroom/desktop/add-import-and-capture-photos/access-photos.html).

### Space and timing

Adobe's [web export](https://lightroom.adobe.com/lightroom-library-download)
covers synced files and needs no developer project. Adobe describes
originals and full-size latest edits by capture date. Allow up to **10 days**
for preparation. ZIPs of up to about **4 GB** each are available for up to
**14 days after the email**.[^export] Confirm current terms before requesting.

Complete the [space worksheet](photo-inventory.md#space-worksheet). Record
an upper estimate for download bytes, expanded media, supplemental exports,
backup and restore. If the account shows only a file count, get size
evidence from storage usage and representative exports; include extra
room for renders and retries. Postpone the request if capacity or timing
is uncertain. Leave **Archive locally**, moves and cleanup out of the export.

## Bulk export

Use the documented web process for synced files. The old Downloader's
availability and behavior are unconfirmed. Do not assume the web ZIPs
will reproduce its sidecars. Adobe describes original images and videos
and full-size versions with the latest edits.[^export] Album membership,
editable settings, older versions and the original camera bytes behind
a Classic Smart Preview need independent evidence.

### 1. Record the library before requesting

1. Confirm the account and profile, app versions, cutoff time, sync status
   and an unfiltered **All Photos** count. Check photos and videos separately.
   Review [Sync Status](https://helpx.adobe.com/lightroom/desktop/organize-photos/organize-photos.html),
   including **Synced From Lightroom Classic**. Record pending uploads,
   excluded local folders, disconnected devices and sync errors.
2. Capture the folder and album tree, covers, counts, manual order, smart
   rules, membership, stacks, virtual copies, version names, metadata and
   [shared contributions and rights](https://helpx.adobe.com/lightroom/web/share-your-work/share-and-invite/share-photos-and-albums-for-review.html).
   For each album, record an ordered list of source IDs or unique local
   references with identifying evidence. Keep memberships in multiple
   albums. Preserve private reference views for difficult arrangements.
3. If no reliable structured export is available, transcribe and check
   the pilot album manually. Estimate the remaining effort. For larger
   libraries, require a reviewed extraction method or a separate plan
   for manual capture. Record incomplete lists explicitly. The [optional
   API](#optional-dashboard-api) has no authorized connection.
4. On the [library download page](https://lightroom.adobe.com/lightroom-library-download),
   **View library** lets the owner check the scope. Reconcile differences
   before requesting. Stop at any unexpected profile, terms or access
   prompt. Obtain explicit approval before **Export my photos**.

### 2. Request, receive and track every part

1. With approval, choose **Export my photos** once. Record the request
   time, displayed count and status. If the request times out, check its
   status before retrying. Do not rely on being able to cancel a request.
2. When the email arrives, verify the account and Adobe destination.
   Record receipt time, displayed expiry and an earlier internal deadline
   for retries. Use **Download** or revisit the official page. Never
   paste a signed link into the catalog or a task.
3. List every offered ZIP in a private download log. Keep downloads
   intact in a fresh, unsynced folder with automatic expansion off.
   Start with one; keep simultaneous downloads within Adobe's approximate
   browser limit of six. Start more as earlier downloads finish. The
   link can be revisited during availability.[^export]
4. For each part, record the following. Absence of a provider size or
   hash is an unknown. Preserve failed attempts separately.

| Download log | Evidence |
| --- | --- |
| Identity | Batch, displayed part name or number, expected part count, expected bytes if shown and attempt number. |
| Delivery | Start and completion time, observed bytes, SHA-256 of the local ZIP, provider comparison if available, archive test result and error. |
| Expansion | Unique output root, member count, expanded bytes, file roles, validation result and exceptions. |
| Destination | Manifest ID, NAS read-back result, independent backup result, restore sample and unresolved items. |

### 3. Validate and extract

1. Compare offered parts with completed downloads. Check for incomplete
   browser files, duplicate names, HTML error pages, zero bytes and
   unexpected sizes. Test every ZIP's integrity, including member CRCs.
   Inspect member lists and expansion sizes before extracting. If a
   multipart set is indicated, retain the entire set and confirm the
   extraction method first.
2. Expand each independent archive into its own empty directory. Preserve
   its date folders and names. Reject absolute paths, parent traversal,
   links, repeated paths, case or Unicode collisions and unexpected size
   growth. Never merge by filename or overwrite a prior extraction.
3. Compare every member against the extracted tree. Hash each file and
   classify originals, edited renders, sidecars and unknowns. Test large
   videos individually, including any larger than the nominal ZIP size.
   Verify full duration, audio and seeking. A clean ZIP only establishes
   archive integrity.
4. For a missing or corrupt part, retry that part to a new destination
   while it is available. Preserve the discrepancy and verify again.
   If the listing changes, the link expires or a large file cannot be
   accounted for, stop and reconcile with Adobe before a new request.

### 4. Fill the gaps and rebuild

- **Selected photos:** in Lightroom desktop select the grid items and
  use **File → Export** or **Shift+E**, **Custom Settings → File Type →
  Original**. Check **More Options** for all metadata and original names
  where applicable. Verify the actual output. Avoid **Export with Previous**
  because it can reuse the previous destination.
- **Valued versions:** in Detail use **Versions → Named** or **Auto**,
  then the version's **… → Export with these settings**.[^versions]
  Export to a version-specific directory. Retain full-quality renders,
  catalogs, profiles, presets and edit instructions. Check crops, healing,
  masking, DNG rotation and batch exports against the source app; consult
  [known issues](https://helpx.adobe.com/lightroom/desktop/troubleshooting/known-issues.html)
  and [fixes](https://helpx.adobe.com/lightroom/desktop/troubleshooting/fixed-issues.html)
  for the installed version.
- **Video:** use **File → Export → Video Type → Original → Export Video**
  and separately **MP4** for the edited result.[^video] Keep the untrimmed
  recording. Check cuts, sound, orientation, color and slow motion. Track
  alternative cuts explicitly; do not depend on a video Versions panel.
- **Local and Classic:** reconcile every Smart Preview with its native
  file, including disconnected volumes and backups. Keep unmatched previews
  labeled. Include original folders outside the library, local-only videos,
  catalogs, sidecars, linked masters and versions omitted by the web export.
- **Close the batch:** link each resource to its source, capture and album
  entries. Count missing, extra and ambiguous items by type. Do not
  equate ZIP members with the displayed library count. Complete [NAS
  verification and backup](photo-inventory.md#copy-and-verify-a-batch).
  Recreate the album tree in the trial organizer, compare ordered IDs and
  pinned versions, and inspect the collection on desktop and phone.

[^versions]: [Adobe: Create, view and export Versions](https://helpx.adobe.com/lightroom/desktop/edit-photos/edit-photos.html#versions).
[^video]: [Adobe: Export videos in Lightroom](https://helpx.adobe.com/lightroom/desktop/edit-videos/edit-videos.html#export-videos).

## Before cancellation

Test every ZIP, reconcile each extracted batch with the inventory and
include local-only files and changes since the first pass. Verify every
backup digest and repeat the offline restore across sources and formats.
Keep Adobe until required originals, companions, organization, appearance
and editable history are recoverable and the owner accepts the results.
Cancellation, deduplication and source deletion each need separate approval.

[^classic]: [Adobe: Back up a catalog](https://helpx.adobe.com/lightroom-classic/desktop/manage-catalogs-and-files/back-catalog.html).
[^export]: [Adobe: Download all synced files](https://helpx.adobe.com/lightroom/web/share-your-work/review-and-download/download-all-synced-files.html). Verify the actual export contents before relying on a ZIP.

## Optional dashboard API

As of 2026-12-22 the Adobe Developer Console listed **Lightroom Services**
with **Requires Adobe review**. An entitled project and a customer grant
have yet to be established. A Developer Console login alone confers no
library access. Inner Sanctum has no active Lightroom connector.

- [Register a project](https://developer.adobe.com/lightroom/lightroom-api-docs/getting-started/create-integration/)
  only after approval. Check API entitlement and the service health
  endpoint. Keep client credentials outside the repository and browser.
- [Adobe IMS OAuth](https://developer.adobe.com/lightroom/lightroom-api-docs/getting-started/authenticate-customers/)
  requires customer consent and scopes `openid`, `AdobeID`,
  `lr_partner_apis` and `lr_partner_rendition_apis`. These scopes do not
  establish a read-only restriction. Allowlist GET operations on the Mac,
  request no writes or rendition generation, and encrypt any retained
  tokens at rest. Adobe documents separate setup for refresh renewal.
- [API requests](https://developer.adobe.com/lightroom/lightroom-api-docs/guides/calling-api/)
  use `X-API-Key` and an OAuth bearer token. Begin with aggregate catalog,
  media asset and album counts. Check paging, revoked access and which media assets have
  full originals before considering media reads. Never forward credentials
  to arbitrary links returned by a provider.
