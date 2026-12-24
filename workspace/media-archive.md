---
type: Reference
title: Photo archive recovery, storage and access
description: Storage, backup, viewer, upload and sharing options for the global photos plan.
tags: [integration, photography, nas, synology, lightroom, backup, migration, crud, hawaii]
sources:
  - resource: /workspace/global-photos.md
  - resource: /workspace/immich/README.md
  - resource: /workspace/photo-inventory.md
  - resource: /workspace/synology-photos.md
  - resource: /workspace/file-station.md
  - resource: /workspace/lightroom.md
  - resource: /workspace/archive-catalog.md
  - resource: /experiments/family-nest/identity/README.md
  - resource: /experiments/family-nest/identity/album.mjs
  - resource: /experiments/family-nest/identity/trip.test.mjs
  - resource: https://www.synology.com/en-global/dsm/7.2/software_spec/synology_photos
  - resource: https://kb.synology.com/en-global/DSM/help/SynologyPhotos/sharing?version=7
  - resource: https://kb.synology.com/en-global/DSM/tutorial/How_do_I_continue_my_mobile_backup_tasks_after_upgrading_to_Synology_Photos
  - resource: https://kb.synology.com/en-global/DSM/tutorial/How_does_Synology_Photos_process_and_display_my_photos
  - resource: https://kb.synology.com/en-global/DSM/help/SynologyPhotos/backup_and_restoration?version=7
  - resource: https://www.synology.com/en-global/dsm/7.2/software_spec/synology_drive
  - id: drive
    resource: https://office-suite-api.synology.com/
    title: Synology Drive OpenAPI v1
  - resource: https://github.com/mikespub/synology/blob/4f8f925a4f7a50d242d3211a46b1cfa8e1465230/tools/openapi/Synology_Drive.json
    title: Public Drive v1 schema mirror for comparison
  - id: immich
    resource: https://github.com/immich-app/immich/blob/v4.0.1/open-api/immich-openapi-specs.json
  - resource: https://docs.immich.app/features/libraries/
  - resource: https://docs.immich.app/features/mobile-backup/
  - resource: https://docs.immich.app/features/supported-formats/
  - resource: https://docs.immich.app/features/xmp-sidecars/
  - resource: https://docs.immich.app/features/sharing/
  - resource: https://docs.immich.app/install/requirements/
  - resource: https://docs.immich.app/guides/custom-locations/
  - resource: https://docs.immich.app/administration/backup-and-restore/
  - resource: https://docs.immich.app/guides/remote-access/
  - id: photoprism
    resource: https://github.com/photoprism/photoprism/blob/261029-963b58c50/internal/api/swagger.json
  - resource: https://docs.photoprism.app/user-guide/library/import/
  - resource: https://docs.photoprism.app/user-guide/organize/stacks/
  - resource: https://docs.photoprism.app/user-guide/users/roles/
  - resource: https://docs.photoprism.app/developer-guide/api/auth/
  - resource: https://docs.photoprism.app/getting-started/config-options/
  - resource: https://docs.photoprism.app/getting-started/advanced/backups/
  - resource: https://memories.gallery/
  - resource: https://memories.gallery/config/
  - resource: https://memories.gallery/file-types/
  - resource: https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/basic.html
  - resource: https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/chunking.html
  - resource: https://docs.nextcloud.com/server/latest/developer_manual/client_apis/OCS/ocs-share-api.html
  - resource: https://docs.nextcloud.com/server/latest/admin_manual/maintenance/backup.html
  - resource: https://github.com/nextcloud/photos/blob/b1202a942581d0a2b5744faf61f6c9f78e05188c/src/store/albums.ts
  - resource: https://github.com/nextcloud/photos/blob/b1202a942581d0a2b5744faf61f6c9f78e05188c/src/store/collections.ts
  - resource: https://docs.digikam.org/en/setup_application/collections_settings.html
  - resource: https://docs.digikam.org/en/setup_application/database_settings.html
  - resource: https://docs.digikam.org/en/setup_application/metadata_settings.html
  - resource: https://docs.digikam.org/en/left_sidebar/albums_view.html
  - resource: https://www.photosync-app.com/support/nas/answers/how-to-transfer-photos-using-smb
  - resource: https://www.photosync-app.com/premium
  - resource: https://www.photosync-app.com/support/release-notes/photosync-4-9-5-for-ios-released
  - resource: https://developer.apple.com/documentation/photos/phassetresource
  - resource: https://developer.apple.com/documentation/photos/phassetresourcemanager
  - resource: https://developer.apple.com/documentation/photos/phphotolibrary
  - resource: https://developer.apple.com/documentation/photokit/delivering-an-enhanced-privacy-experience-in-your-photos-app
  - resource: https://support.apple.com/guide/photos/export-photos-videos-slideshows-and-memories-pht6e157c5f/mac
  - resource: https://support.apple.com/en-us/108345
  - resource: https://support.apple.com/en-us/111762
generated: { by: openai/gpt-6.3-astra, at: "2026-12-24" }
---

# Photo archive recovery, storage and access

Start with the [global photos plan](global-photos.md) for everyday access,
organization and playback. Use the [inventory and copy procedure](photo-inventory.md)
for existing sources and ongoing intake. This reference compares services
and APIs for those workflows. Leave sources, sync and subscriptions intact.

## Recovery and pilot

Choose one familiar album and decide which edits must remain adjustable.
[Rebuild it without Adobe](lightroom.md#rehearse-one-album) from an
independent copy. Test [search, organization and playback](global-photos.md#acceptance-checklist)
on the same material. Record elapsed time and any losses. Before expanding,
check [coverage](#discovery-and-migration) and
[capacity and timing](lightroom.md#space-and-timing). Each operation
requires approval of the target, action, checks and rollback.

Plan three copies across independent systems, including an encrypted
offsite copy and an offline or immutable backup. Keep recovery keys
separate. RAID, sync, snapshots and trash alone cannot cover loss of the
NAS. Back up the files, manifest, permissions and consistent application
state. Where applicable, include [Photos package data](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/backup_and_restoration?version=7),
[Immich database and media](https://docs.immich.app/administration/backup-and-restore/),
[PhotoPrism index and storage](https://docs.photoprism.app/getting-started/advanced/backups/)
or [Nextcloud configuration, apps, data and database](https://docs.nextcloud.com/server/latest/admin_manual/maintenance/backup.html).
Restore with sharing disabled and check permissions before reconnecting.
Repeat after migration and apply the [cancellation checks](lightroom.md#before-cancellation).

## Discovery and migration

Use the [archive register](archive-catalog.md) to track old USB drives,
other offline media and physical collections alongside the Mac, NAS and
cloud sources. Record every file type. Link photos and their companions
back to each source ID so an unplugged drive stays findable.

Inventory each source only with permission. Record scope, date, last sync,
account, omissions, pagination, unreadable entries and offline media
privately. Treat screen counts as observations of one view and extension
counts as candidate files. **Do not subtract them or infer overlap.**

| Source | Often missed |
| --- | --- |
| [Lightroom cloud, desktop and Classic](lightroom.md#before-a-full-export) | Other accounts or catalogs, Smart Previews, local-only work, shared items, missing volumes, catalog backups, `.lrcat-data`, `.xmp`, `.acr`, embedded edits, virtual copies, masks, presets and exports. |
| Apple Photos and iCloud | Other libraries and devices, referenced files outside packages, shared libraries or albums, optimized placeholders, pending uploads, hidden items and adjustment resources. Check download rights and [original availability](https://support.apple.com/en-us/111762). |
| Local and offline storage | Other computers, secondary internal and external volumes, cards, old phones, detached drives, backups, optical discs, scanner folders, prints, slides and negatives needing digitization. |
| NAS and other clouds | Other permitted homes, shares and packages outside Photos; cloud-only placeholders, shared contributions, exports with JSON companions, old sync destinations and offline backups. |

For an approved Apple export, compare [Export Unmodified Original](https://support.apple.com/guide/photos/export-photos-videos-slideshows-and-memories-pht6e157c5f/mac)
plus optional IPTC XMP with full-quality edited exports. Check both halves
of Live Photos and RAW pairs independently. Preserve library backups for
organization and adjustment history. [Keep the active Photos library](https://support.apple.com/en-us/108345)
on supported Mac storage.

## NAS folder ownership

These are proposed roles and example names. Preserve the existing layout
until copies and restores pass. Give each writable tree one responsible
application or person; enforce this with NAS permissions and read-only
mounts. Keep unreviewed uploads outside every family gallery.

| Example area | Who can write | What belongs there |
| --- | --- | --- |
| `Intake/<source>/<batch>` | One uploader per isolated destination | New files under unique names, incomplete work and transfer receipts. No access to other senders' files. |
| `Archive/<source>/<batch>` | Owner's importer after verification | Original tree, exact names and associated files. Make completed batches read-only. Index only approved paths. |
| `Edits` and `Catalogs` | Designated editor or backup job | Versioned working copies, sidecars, closed catalog backups, presets, album exports and full-quality renders. Keep live databases on supported storage. |
| `Viewing` | Owner's publisher | Selected LightCraft exports for private browsing. Give the viewer read-only access. Keep the separate family selection out of this tree. |
| `/photo/Published/<event>` | One publisher | Reviewed, privacy-checked derivatives for a specific audience. Family reads through the gallery. Separate any uploads by contributors. |
| `AppData/<service>` | That service alone | Managed uploads, configuration, database backups and generated media. Never overlap the archive, inbox or another service's library. |

**One capture can have several originals.** Keep the camera RAW and its
in-camera JPEG, native DNG/ProRAW, Live Photo still and motion file, burst
members, videos with audio, layered masters and scan masters. Retain
associated XMP, ACR, AAE, JSON, subtitles and unfamiliar companions.
Preserve embedded metadata, filenames, case and relative paths. An embedded
preview, converted DNG, edited JPEG or video transcode cannot replace the
source. Grouping them on screen is a reversible presentation choice.

Keep a private manifest outside Git, Chat, OKF and the gallery. Record a local
capture ID, source/library and item IDs, resource role, path, original
name, bytes, SHA-256, capture time with offset if known, dimensions or
duration, and links to companions, edits, versions and albums. Record the
owner, consent, permitted audience and publication history separately.
Two cameras can reuse a name; one file can appear in many albums. Preserve
both relationships even when the bytes match.

## Later projects

- **Rollout:** follow the [five-file Canon test](global-photos.md#canon-cr2-on-synology)
  with a separately approved check using the intended reader and a physical
  phone. Verify the archive remains usable if the organizer disappears.
- **New uploads:** test [PhotoSync and camera transfers](#direct-uploads)
  in a private inbox with a single writer per source.
- **Family sharing:** evaluate named access to a [private album](#remote-family-access)
  of selected derivatives, separate from the owner's library. Keep
  [Family Nest](#family-nest-and-hawaii) for the trip.

**Inner Sanctum stays a private, read-only viewer.** `/#photos` shows the
owner's permitted Synology previews and metadata; videos show stills.
`/#nas` browses folders and can retrieve eligible files up to 32 MiB.
Neither route performs bulk backup or grants family access. The
[API options](#provider-contracts) are for separately authorized apps.

### Mac Studio and NAS

**Use the NAS for files and the Studio for temporary work.** Keep existing
Synology Photos previews. For supported CR2s in approved folders, the
Gather viewer uses [File Station ranges](file-station.md#canon-range-requests)
to render the camera JPEG in memory. Reopening a folder may
require another read. The Studio must be online for Inner Sanctum;
Synology Photos can still show its own indexed roots independently.

Keep the new viewer free of permanent Studio storage. Durable catalog
exports, edits and recipes belong in approved NAS storage with independent
backups. Test restoring a closed LightCraft catalog into a fresh temporary
session before depending on that workflow. The [Immich pilot](immich/README.md#why-the-studio-trial-is-paused)
required persistent database storage and remains on hold.

The [local encrypted SMB test](global-photos.md#encrypted-smb-for-canon-previews)
explored a separate option. A live SMB test needs its own approval.
Record indexing time, where applicable, and peak disk use.
Compare first and repeat visits on a wired desktop, a phone on home Wi-Fi
and the phone over cellular via an approved VPN. Time the first grid,
search results, preview, original download, video start and seeking. Note
scroll stalls, server load and home upload speed. Interrupt the test
connection. Check that reads stop, stale previews disappear and albums
survive reconnection.

## Evidence and choices

Research date: **2026-12-23**, updated for the **2026-12-24** Canon test.
These findings confer no permission to
connect, install, copy, expose a service, change sync or cancel a plan.

- **Verified** means a specific earlier read or disposable test passed.
  On 2026-12-22 [Photos reads](synology-photos.md#authenticated-read-tests)
  returned items, search results and JPEG previews in both spaces;
  [File Station reads](file-station.md#what-was-verified) listed shares
  and children. On 2026-12-24 a separate operator verified five public
  CR2 transfers by SHA-256. An isolated Gather viewer displayed all five
  using bounded reads. The operator removed the copies and confirmed
  sign-out. Nonempty albums had fixture coverage only. The Family Nest
  evidence below is local. Current service health was outside this review.
- **Contract-only** means a published guide or named schema describes the
  feature. This applies to provider writes and alternative products unless
  a specific test is cited. An internal client or community method is a candidate
  with weaker evidence. Check the deployed version and actual account.
- **Unknown** includes archive coverage, exact camera/phone fidelity,
  effective permissions, recovery, connection speed and spare compute,
  disk and backup capacity.

| Option | Best use | Main cost or deciding test |
| --- | --- | --- |
| [Synology Photos](#synology-photos) | Existing dashboard source for NAS timelines, counts and previews | Fixed roots; compare original resources and edited mobile uploads. Private write API is uncertain. |
| [File Station](#file-station) | General files, arbitrary companions and a small app's export folder | Check path permissions and collisions. The app must track albums itself. |
| [Synology Drive](#synology-drive) | Phone or desktop backup, shared folders, versions and a documented REST API | Requires compatible packages and isolated sync settings. Test version retention and thumbnail disclosure. |
| [Immich](#immich) | Tested search and albums in a desktop browser, including a 390 px viewport | Paused pending a suitable database host. Physical phone and native app tests remain open. |
| [PhotoPrism](#photoprism) | Browse an existing folder tree, especially RAW+JPEG stacks | Check file grouping, edition-specific roles and which file gets downloaded. |
| [Nextcloud Memories](#nextcloud-memories-and-webdav) | Prefer if Nextcloud already handles identities and file sharing | Maintain Nextcloud, previews and indexing; DAV file access and album operations differ. |
| [digiKam](#digikam) | Owner's desktop culling, tags, ratings, grouping and RAW work | Maintain a local catalog and test metadata round trips. Pair with a family gallery. |
| [PhotoSync or PhotoKit](#direct-uploads) | Direct phone transfers or a custom Apple app that can account for individual resources | Verify device permissions, iCloud retrieval, background completion and every companion. |

## Direct uploads

Test on disposable files in an empty destination. Include reused filenames,
paired files, a scan, an edited HEIC, a cloud-only item, a video over 32 MiB
and a missing companion. Interrupt and retry; simulate full storage. Check
for one verified copy per resource, unchanged sources and visible failures.
Measure throughput and growth. On failure stop the uploader and keep receipts.

1. **Camera, card or computer:** copy the complete source tree to a new
   NAS batch over private SMB or a checked file transfer. Include unfamiliar
   files. Retain the source; compare counts, bytes and per-file digests
   after read-back. Promote a complete batch only after resolving conflicts
   and confirming an independent copy. Avoid bidirectional sync here.
2. **Phone to NAS:** try [PhotoSync over SMB](https://www.photosync-app.com/support/nas/answers/how-to-transfer-photos-using-smb)
   on home Wi-Fi or a restricted VPN. Use a dedicated account limited to
   its own inbox. Start with Selected, then New; check full original
   quality on each network, both RAW and JPEG, videos and
   [Apple's two-file Live Photo format](https://www.photosync-app.com/support/release-notes/photosync-4-9-5-for-ios-released).
   Disable conversions, overwrite and deletion after transfer. PhotoSync
   documents default SMB overwrite and name/size checks when disabled.
   Verify even skipped files. Try [iOS charging autotransfer](https://www.photosync-app.com/premium)
   only after the manual test; check license, pending queue and missed items.
3. **Fewest new tools:** compare Synology Photos mobile backup to a
   private destination, or Drive photo backup to an isolated folder. Use
   one uploader per source. Check the NAS independently: a phone timeline
   can include local-only items. Synology warns that a photo edited before
   [Photos backup](https://kb.synology.com/en-global/DSM/tutorial/How_do_I_continue_my_mobile_backup_tasks_after_upgrading_to_Synology_Photos)
   may yield only the edit. Keep a separate route for unmodified originals.
4. **Custom Apple app:** use the system picker for voluntary sharing. For
   an authorized archive export, handle [limited or revoked access](https://developer.apple.com/documentation/photokit/delivering-an-enhanced-privacy-experience-in-your-photos-app).
   Enumerate `PHAssetResource.assetResources(for:)` for each accessible
   media asset. Inspect [resource types](https://developer.apple.com/documentation/photos/phassetresource)
   and content types for original, alternate, paired video, adjustment and
   edited resources. Use [PHAssetResourceManager](https://developer.apple.com/documentation/photos/phassetresourcemanager)
   to request data or write protected temporary files. Allow iCloud fetches
   only by consent; report offline, denied and failed resources. Send each
   through a resumable uploader. The app supplies NAS transport, receipts
   and cleanup.

For a separately authorized Apple library editor, [PhotoKit change requests](https://developer.apple.com/documentation/photos/phphotolibrary)
run inside `performChanges`. Media asset creation, updates and deletion use
`PHAssetCreationRequest` or `PHAssetChangeRequest`. Removing an item from
an album via `PHAssetCollectionChangeRequest` changes membership. Keep all
these writes out of the export path.

## Remote family access

First test isolated accounts and disposable copies. Check viewer,
contributor, outsider and revoked access over local and cellular networks.
Test album removal, link revocation, file deletion and restore separately.
If private data leaks, revoke test access and disconnect the test index.

- **Default:** individual accounts, MFA and a private VPN such as Tailscale
  limited to the gallery endpoint. Use trusted HTTPS, restrict device and
  network access, patch promptly and test over cellular. Restrict DSM app
  rights separately. If DSM administration shares the same port, isolate
  the gallery before granting network access. Keep SMB, admin interfaces,
  databases, API credentials, NAS mounts and Inner Sanctum off the public
  internet. A network grant alone gives no album rights.
- **Without a VPN client:** prefer the trip app for its invited audience.
  A new internet-facing gallery needs separate approval and maintenance.
  Isolate the [HTTPS reverse proxy](https://docs.immich.app/guides/remote-access/)
  and gallery from management services; require authenticated requests for
  thumbnails, downloads and video ranges. Apply rate and size limits, redact
  logs, disable open enrollment and test client login and session expiry.
- **Publish deliberately:** grant view first; decide download, upload,
  re-sharing and removal independently. Use a manual selection. Remove GPS,
  identifying filenames and hidden metadata from copies, then inspect
  pictures, voices, captions and thumbnails. Keep private face and location
  indexes out. Viewers can still capture what they see.
- **Revoke:** remove membership, sessions, links, cached previews and VPN
  grants as applicable. Test a former member, saved URL and stale session.
  If an exceptional link is approved, prefer a password, short expiry and
  disabled uploads/downloads where supported. A forwarded link can spread;
  downloaded copies and backups can survive revocation.

## Family Nest and Hawaii

**Verified locally:** three earlier disposable [trip tests](../experiments/family-nest/identity/trip.test.mjs)
passed, covering membership, stale sessions, validation, conversion,
retries, privacy, startup recovery and sender/admin removal. The
[album service](../experiments/family-nest/identity/album.mjs) uses
authenticated POST `/blonien/album` on web and `/v1/album` on native.
Members `list`, `get` and share via sequential `part` requests (512 KiB,
item UUID, 120 seconds idle expiry). Only sender or administrator can
`remove`. There is no in-place original editor. Input and processed copy
each have a 32 MiB limit; the shared quota is 2 GiB including thumbnails.

The [family album](../experiments/family-nest/identity/README.md#family-album)
keeps a metadata-stripped JPEG or H.264/AAC MP4 and a thumbnail. It
discards the temporary input. A family post cannot recover a native
original. Back up the private album directory and `plans.sqlite` together
with the service stopped. The local tests establish no NAS integration or
current deployment status.

**Proposed reuse:** check access in a private picker and retain the trip's
checks at submission and delivery. Show the intended audience and obtain
the contributor's permission for any onward publication. A separate publisher
could copy the approved processed item to a dedicated event folder, verify
the bytes, wait for indexing, then attach it to a private manual album.
Record trip UUID, sender, destination, digest, provider item and album IDs,
membership and completion state. Retry only the failed step. Recheck
removal before retrying so a withdrawn item cannot reappear.

On removal, withdraw the post and revoke managed access under an agreed
retention policy. Track deletion of an exported derivative separately.
Never propagate it to an owner's archive. If relatives want to contribute
originals, offer a separate opt-in private inbox with its own consent,
capacity and verification. Keep NAS credentials and paths out of trip clients.

## Provider contracts

For an app, distinguish uploading a file, updating metadata, adding it to
an album, revoking access and deleting the last copy. Store provider,
instance, account, space, file ID, version and album ID separately. Scope
credentials to the smallest possible tree and operation. Enforce origin,
path, size and content checks on the server. Reject unexpected redirects,
links and mounts. Use a unique operation ID and destination; after timeout
read back identity, bytes and digest before retrying. Recheck authorization
at delivery. Never bypass a denial through another API.

### Synology Photos

Personal Space indexes `/home/Photos`; Shared Space indexes `/photo`.
Use private manual albums of copies for named viewers. [Roles](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/sharing?version=7)
include Viewer, Downloader and manual-album Provider (can also add and
remove own contributions). Shared folders have separate Uploader and
Manager roles. Prefer Custom folder access; Full Access grants management.
Photo Request permits anyone with the link to upload, loses original
metadata and can convert iOS HEIC to JPEG. Reserve it for casual copies.

The [format list](https://www.synology.com/en-global/dsm/7.2/software_spec/synology_photos)
covers selected RAW types. Test each camera, HEIC/HEVC playback and actual
file retrieval. Some [preview generation](https://kb.synology.com/en-global/DSM/tutorial/How_does_Synology_Photos_process_and_display_my_photos)
depends on Image Assistant or the uploading device. Earlier tests covered
DSM discovery and selected `SYNO.Foto` and `SYNO.FotoTeam` reads. Upload,
metadata changes, moves, album creation, membership, sharing and deletion are
[community candidates](synology-photos.md#create-read-update-and-delete-reference).
Prefer an official file API for delivery and manual curation until each
package-specific step is proven.

### File Station

Use the [official file operations](file-station.md#create-read-update-and-delete)
on an existing, allowlisted share. DSM session plus `List.list` and
`List.getinfo` identify paths; `Download.download` reads bytes.
`CreateFolder.create` and multipart `Upload.upload` create; omit overwrite
to surface collisions. `Rename.rename`, `CopyMove.start` and an expressly
approved versioned replacement change files. `Delete.delete` defaults to
recursive: enforce `recursive=false` for one disposable file. Check task
results, permissions and both paths. A folder write creates no album grant.

### Synology Drive

Drive offers [custom mobile backup and versioning](https://www.synology.com/en-global/dsm/7.2/software_spec/synology_drive).
The reviewed v1 contract requires DSM 7.2.2 nano3+ and Drive 3.5.2+.[^drive]
Under `/api/SynologyDrive/default/v1`, `POST /login` requests `format=sid`;
keep the `id` cookie server-side and `POST /logout` with `_sid`. Verify
MFA compatibility and Team Folder permissions before choosing it. Never
weaken account security for an integration.

| Operation | Drive v1 contract |
| --- | --- |
| Read | `GET /files` by `path` or `id:…`; page `POST /files/list` with `offset` and `limit`. `POST /files/download` takes `files`; multiple files can yield ZIP. `GET /files/thumbnail` may return the original on failure. Never proxy it to preview-only viewers. |
| Create | `POST /files` for a folder or small base64 payload (1 MB limit). For media, multipart `PUT /files/upload` with `path`, `file`, `conflict_action=stop`. |
| Update | `PUT /files` updates metadata. `POST /files/copy` or `/files/move` supports `dry_run`; set conflict behavior explicitly and reconcile asynchronous results. |
| Share or delete | `GET /sharing`, `PUT /sharing/permissions` for member roles; `POST /sharing/create-link` may return an existing link. `POST /files/delete` accepts `files`, defaults to trash and can affect a subtree. Avoid `permanent`. Verify recovery independently. |

[^drive]: [Synology Office Suite API](https://office-suite-api.synology.com/) (portal may require sign-in). The reviewed Drive v1 export and this [public schema mirror](https://github.com/mikespub/synology/blob/4f8f925a4f7a50d242d3211a46b1cfa8e1465230/tools/openapi/Synology_Drive.json) share the route set; their annotations differ.

### Immich

Mount an [external library](https://docs.immich.app/features/libraries/)
read-only for one owner on all workers. Network watching can miss changes.
Block scheduled and manual rescans on mount loss until each worker can
verify the expected share and read a known file. Missing files can enter
trash on rescan; moves can break metadata and albums. The [Studio pilot](immich/README.md#captions-and-ratings)
confirmed silent loss of caption and rating changes on read-only storage.
Publish approved sidecars separately and verify a metadata refresh.
[Mobile backup](https://docs.immich.app/features/mobile-backup/) uses
Immich-managed storage. Budget for that tree and temporary iCloud downloads
separately from the [viewer](#mac-studio-and-nas).

The v4.0.1 API uses `/api` and supports scoped `x-api-key` access.[^immich]
Use a dedicated account; separate `asset.read`, `asset.view`,
`asset.download`, upload, album membership and delete permissions.

| Operation | Immich v4.0.1 contract |
| --- | --- |
| Create | Multipart `POST /assets` needs `assetData`, `fileCreatedAt`, `fileModifiedAt`; optional `sidecarData` and `livePhotoVideoId`. Check returned ID and status: 200 duplicate, 201 created. Resumable `/uploads` is Alpha. |
| Read or edit | Page `POST /search/metadata` by cursor; `GET /assets/{id}` and its `/thumbnail`, `/video/playback`, `/original` routes. Full-size previews can redirect to originals. `PATCH /assets/{id}` updates details; the `/edits` API is Beta. |
| Organize | `POST /albums` with `albumName`; `GET`, `PATCH`, `DELETE /albums/{id}`. `PUT` or `DELETE /albums/{id}/assets` with `ids` changes membership. Check each result. `POST /stacks` groups `assetIds`; verify both [supported RAW](https://docs.immich.app/features/supported-formats/) and JPEG survive independently. |
| Share or delete | [Named album viewers and editors](https://docs.immich.app/features/sharing/) are narrower than partner sharing. `/shared-links` supports expiry, metadata, upload and download controls. `DELETE /assets` with `ids` targets media assets; avoid `force`. Test `POST /trash/restore/assets` and independent recovery. |

[^immich]: [Immich v4.0.1 OpenAPI](https://github.com/immich-app/immich/blob/v4.0.1/open-api/immich-openapi-specs.json). Stability and permissions are per operation.

### PhotoPrism

Index a read-only originals mount with `PHOTOPRISM_READONLY` and separate
writable storage. [Import](https://docs.photoprism.app/user-guide/library/import/)
can copy, rename or move files. [Same-name stacks](https://docs.photoprism.app/user-guide/organize/stacks/)
tie RAW+JPEG, Live Photos and sidecars together. Check each member; the
primary can be a JPEG. [Guests](https://docs.photoprism.app/user-guide/users/roles/)
can view and download shared resources. Viewer sees much of the library;
User can edit and delete. Check the edition: Community includes Guest;
Essentials and Plus offer User and Viewer.

Build `261029-963b58c50` describes bearer access below `/api/v1`.[^photoprism]
Use [limited, expiring credentials](https://docs.photoprism.app/developer-guide/api/auth/).
Keep tokens, including those embedded in provider paths, out of client
links and logs. Writes below require a suitable account and configuration.

- `GET /photos` with `count`, `offset`, `q`; `GET /photos/{uid}` lists
  details. `/photos/{uid}/dl` returns the primary file. `PUT /photos/{uid}`
  changes details. On a **separate writable library**, `POST` multipart
  `files` to `/users/{uid}/upload/{token}`, then `PUT` processing options
  there. `POST /index` starts indexing.
- `POST /albums`, `GET`, `PUT` or `DELETE /albums/{uid}`; `POST` or
  `DELETE /albums/{uid}/photos` changes selected memberships. Recreating
  a soft-deleted album title can restore old assignments. Inspect membership
  before sharing. Create links under `/albums/{uid}/links`; update or
  revoke with `PUT` or `DELETE` on the link UID.
- `POST /batch/photos/archive` and `/batch/photos/restore` change archive
  state. `/batch/photos/delete` can permanently purge archived items;
  `DELETE /photos/{uid}/files/{fileuid}` removes an actual file.

[^photoprism]: [PhotoPrism release Swagger](https://github.com/photoprism/photoprism/blob/261029-963b58c50/internal/api/swagger.json). Generated endpoints may include planned features. Confirm support in the release and user guide.

### Nextcloud Memories and WebDAV

[Memories](https://memories.gallery/) adds a timeline, maps and metadata
tools; Nextcloud mobile apps upload and the Photos app supplies albums.
Use read-only external storage for existing files and a separate upload
folder. EXIF editing can change files. [External changes](https://memories.gallery/config/)
may need a Nextcloud files scan followed by Memories indexing. Budget for
network reads, [RAW previews](https://memories.gallery/file-types/) and
video transcoding.

- [WebDAV](https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/basic.html):
  use a revocable app password over HTTPS at `/remote.php/dav/files/{user}/`.
  `PROPFIND` with `Depth: 1` lists children, file IDs, ETags and permissions;
  check individual statuses. `GET` reads; `MKCOL` creates a folder; `PUT`
  can overwrite. Use unique paths, test conditional writes, and specify
  `Destination` and `Overwrite: F` for `COPY` and `MOVE`. `DELETE` targets
  a file or tree. For [chunked uploads](https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/chunking.html)
  use a unique upload collection, numbered parts and final `MOVE` of `.file`.
- [OCS shares](https://docs.nextcloud.com/server/latest/developer_manual/client_apis/OCS/ocs-share-api.html):
  `GET` or `POST /ocs/v2.php/apps/files_sharing/api/v1/shares` with
  `OCS-APIRequest: true`; `PUT` or `DELETE` by share ID. Check OCS status.
  Specify permissions explicitly: read 1, update 2, create 4, delete 8,
  re-share 16. Read can expose the full file.
- **Candidate only:** Nextcloud Photos uses an [album DAV collection](https://github.com/nextcloud/photos/blob/b1202a942581d0a2b5744faf61f6c9f78e05188c/src/store/albums.ts)
  under `/photos/{user}/albums` and [collection operations](https://github.com/nextcloud/photos/blob/b1202a942581d0a2b5744faf61f6c9f78e05188c/src/store/collections.ts)
  including copy into and removal from an album. Verify the exact app build,
  collaborator rights and underlying file survival before automating.

### digiKam

Register a [network collection](https://docs.digikam.org/en/setup_application/collections_settings.html)
read-only and keep [SQLite databases](https://docs.digikam.org/en/setup_application/database_settings.html)
on a local SSD. Try grouping pairs, tags, ratings and RAW processing on
copies. Creating, renaming or deleting a physical [album](https://docs.digikam.org/en/left_sidebar/albums_view.html)
can affect folders on disk. Disable automatic metadata writes on originals.
[Sidecar settings](https://docs.digikam.org/en/setup_application/metadata_settings.html)
allow `name.ext.xmp` or `name.xmp`; the latter can collide for a pair.
Test imports and exports in both directions. No supported remote album
CRUD contract was established here. Exchange approved files and metadata
through a separate folder; avoid editing digiKam's database directly.
