---
type: Playbook
title: Global photos plan
description: Find, view, organize and add photos and videos across every source, with verified originals on Synology.
tags: [photography, video, library, organization, viewing, nas, synology, lightroom, heic, raw]
sources:
  - resource: Owner's global photos, access and organization request, 2026-12-23
  - resource: Owner's Synology storage, Studio processing, LightCraft and Immich decision, 2026-12-23
  - resource: /workspace/immich/README.md
  - resource: /workspace/photo-inventory.md
  - resource: /workspace/media-archive.md
  - resource: /workspace/lightroom.md
  - resource: /workspace/synology-photos.md
  - resource: /workspace/file-station.md
  - resource: /workspace/README.md
  - resource: /workspace/photo-samples/catalog.mjs
  - resource: /workspace/public/photo-sample.js
  - resource: /workspace/public/photo-gather.js
  - resource: /workspace/public/photo-metadata.js
  - resource: /workspace/public/photo-formats.js
  - resource: /workspace/studio-preview.swift
  - resource: https://github.com/immich-app/immich/blob/v4.0.1/server/src/utils/mime-types.ts
  - resource: https://docs.immich.app/features/xmp-sidecars/
  - resource: Local editor, recovery and preview trials with public media and synthetic catalogs, 2026-12-23
  - resource: https://raw.pixls.us/
  - resource: https://github.com/storytold/lightcraft/releases/tag/v0.23.0
  - resource: https://github.com/storytold/lightcraft/blob/v0.23.0/docs/catalog-persistence.md
  - resource: https://github.com/pch/rawmakase/releases/tag/v0.14.0
  - resource: https://my.canon/en/support/8203140100
  - id: iptc
    resource: https://iptc.org/standards/photo-metadata/
  - id: search
    resource: https://docs.immich.app/features/searching/
  - id: tags
    resource: https://docs.immich.app/features/tags/
  - id: settings
    resource: https://docs.immich.app/administration/system-settings/
  - id: downloads
    resource: https://docs.immich.app/features/editing/
  - resource: https://docs.immich.app/features/libraries/
  - resource: https://docs.immich.app/features/supported-formats/
  - resource: https://docs.immich.app/administration/backup-and-restore/
  - id: synology
    resource: https://www.synology.com/en-global/dsm/7.4/software_spec/synology_photos
  - resource: https://www.synology.com/en-global/dsm/7.4/software_spec/image_assistant
  - resource: https://kb.synology.com/en-global/DSM/tutorial/Unable_to_view_HEIC_photos_HEVC_videos_on_Synology_Photos
  - resource: https://kb.synology.com/en-global/DSM/tutorial/What_metadata_standards_does_Synology_Photos_support
  - resource: https://kb.synology.com/en-global/DSM/tutorial/Why_is_uploaded_photo_smaller_than_one_in_iOS_Photos
  - id: proraw
    resource: https://support.apple.com/en-us/119916
  - id: hdr
    resource: https://immich.app/blog/v4.0.0-release
  - resource: https://github.com/immich-app/immich/blob/v4.0.1/server/src/services/metadata.service.ts
  - resource: https://kb.synology.com/en-global/DSM/tutorial/How_does_Synology_Photos_process_and_display_my_photos
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Global photos plan

**One private library for all years, cameras and sources.** Open a trip
on the Mac, see the phone pictures beside the camera photos and movies,
compare two edits, pick the best frames and continue on the phone. From
any picture, find the original, its other versions, every album it belongs
to and the evidence for the Synology copy.

**Decided December 23:** store verified originals on **Synology**.
Do the processing on the **Mac Studio**.
Use **LightCraft** natively for editing and **Immich** for desktop and
phone viewing. Run Immich with **Docker Compose inside a dedicated Lima
Linux VM**. The [Studio deployment guide](immich/README.md) covers the local
working database, separate NAS permissions, viewing copies and public
rehearsal. No full copy of the library needs to fit on the Studio.

**Available now.** The [album sample](README.md#try-the-photos-sample)
demonstrates six albums, covers, search, comparison and video. Its RAW
labels and storage records are fictional. [Gather photos](README.md#gather-photos)
can show actual selected files. Try its [offline collection](README.md#try-gather-offline)
without a server. See the [Canon editor trial](#canon-raw-editor-trial).
Keep Lightroom and Apple Photos available. Connecting the NAS, trying
personal media, migrating, sharing and changing subscriptions each need
separate approval.

## What Gather can show

After signing in, choose **Photos** on [Home](../docs/home-design.md)
or open `/#photos=gather`. Name each source, compare frames, open **Photo
info** and check **Needs review**. Local selections survive internal
navigation until lock or reload. Save a [private inventory](photo-inventory.md#gather-inventories)
before leaving if needed. Tests of Gather and the Studio renderer used
public examples and disposable files.

| Choice | What appears | What still needs verification |
| --- | --- | --- |
| Files or exported folders | The browser reads the selected items locally. It can play compatible clips and show **Embedded camera JPEG** for supported CR2s. | The JPEG represents the camera's processing. Verify sensor data, actual RAW dimensions, edits and sidecars in a native editor. |
| Synology Photos · Personal or Shared | Up to 24 existing timeline previews at a time. Movies have stills. | The index can omit files and has separate IDs. Check every native resource and movie independently. |
| [NAS files · Mac Studio](file-station.md#mac-studio-previews-in-gather) | With permission, **Create previews** reads up to 12 checked stills per page sequentially, 24 per view. The Mac returns a temporary JPEG up to 2,048 px and selected metadata. | The 32 MiB input cap excludes many RAWs. ImageIO can use an embedded preview. A live NAS transfer and render still need a separately approved test. |

The NAS choices require the signed-in dashboard and clear when leaving
Gather. They never enter inventory downloads. **Immich formats** checks
the current filtered view against the [v4.0.1 filename extensions](https://github.com/immich-app/immich/blob/v4.0.1/server/src/utils/mime-types.ts)
offline. XMP and unlisted files have separate counts. Use the report to
choose test cases; it cannot establish import, pairing, decoding or playback.

## Everyday use

Start at **Photos**. Keep project **Media assets** separate. The proposed
Home card shows recent captures, the last album opened, **Continue
organizing** and a small count of items needing attention. Show source
coverage and the last successful update alongside counts. While only
Synology is connected, label those counts **Synology Photos**.

| View | What to do there |
| --- | --- |
| **All photos** | Scroll by capture date, jump by year or month, switch to videos or recently added, and expand a stack to see each file. Show undated scans in a visible group. |
| **Albums** | Browse by event, trip, project or collection. Choose a cover and order. Open an album as a contact sheet, full-screen slideshow or sequence of photos and playable clips. |
| **Search** | Combine date range, event, person, place, subject, caption, rating, favorite, camera, lens, format, duration, source, filename and storage status. Save the query. Keep manual labels useful with all automated recognition off. |
| **Inbox** | See each import with its source, new captures, existing matches, missing companions and failed transfers. Resume the last selection. |
| **Review** | Work through uncertain dates, possible duplicates, files lacking previews, offline originals, uncopied media and unverified backups independently. |
| **Shared** | Inspect exactly which derivative each audience sees. Show contributions awaiting review separately. A private album starts with no audience. |

**Desktop first.** Use a collection sidebar, adjustable grid, filmstrip
and optional details pane. Keep the selection when switching to full
screen, zooming to 100%, comparing two frames or returning from an editor.
Support keyboard selection, arrow navigation, multi-select, batch tags,
ratings, undo and visible equivalents for every shortcut. Show which
version is on screen. **Open original**, **Open working copy** and
**Save display copy** must have distinct results.

**Phone.** Use the same album IDs, covers, order, favorites and captions.
Offer date jumping, swipe, pinch, play, scrub and a compact Info sheet.
Load previews first on cellular; show size before fetching an original.
Offer an explicit, removable offline selection of private previews for
travel only if the client can protect it. Otherwise show **Offline**.
Keep pending uploads and device-only items distinct from the NAS library.

## Organize once

Use one designated organizer for changes. During the pilot use a private
test catalog. Keep Inner Sanctum read-only: **Organize** would open the
chosen application's authorized view. The dashboard never writes tags,
files, albums or sharing permissions. Keep an export of the catalog that
can rebuild the organization in a different app.

1. **Bring in existing context.** Retain source folders, album trees,
   collection sets, ordered memberships, favorites, flags, ratings,
   keywords, captions, versions and the original spelling of names. Give
   same-named albums distinct IDs. Preserve smart album rules and a dated
   list of their results. Record unsupported fields for manual review.
2. **Group by capture.** A RAW+JPEG pair or Live Photo can occupy one tile.
   Keep both files individually accessible. Group bursts and edits
   reversibly. Prefer the owner's chosen edit as the cover, then a camera
   rendition, then a labeled preview. Preserve every source location.
3. **Set the date carefully.** Prefer a confirmed correction, then recorded
   capture time with its offset when available. Keep the source value and
   precision. A scan can have a decade, a separate scan date and a box or
   page reference. Never silently date it from a copy timestamp.
4. **Describe in batches.** Start with event, place and subject; add
   people, captions, photographer, rights and restrictions where useful.
   Reuse names and aliases. Distinguish a favorite from a rating and
   **Needs review** from a deletion request. Use IPTC fields where they
   round-trip.[^iptc] Keep private identities and precise locations restricted.
5. **Curate.** Put one capture in multiple albums by reference. An ordered
   album can pin a particular edit. A saved search such as “five-star
   lake pictures since 2020” stays dynamic. Publishing uses a reviewed
   selection so a new match never becomes visible to somebody automatically.
6. **Edit on a copy.** Open the full original in a compatible native editor
   using a separate working folder. Save the recipe, any linked files and
   a full-quality render as a new version. Link it to the capture, compare
   with the previous version and choose the display version explicitly.
7. **Commit the organization.** After each session export changed records,
   memberships and removals to a new [portable catalog snapshot](photo-inventory.md#portable-records).
   Back up the application database as well. Reopen the album on the
   phone. If a change will not export, retain it in the private catalog
   and flag the application limitation before continuing.

**Example:** A trip includes a camera RAW+JPEG, an iPhone Live Photo and
a separate video. That is three captures and five original files. Add a
cropped TIFF of the camera photo. A chronological trip album shows all
three; a print album shows only the crop. Searching for the camera returns
the pair with its TIFF. Removing the crop from the print album leaves the
trip, original files and edit intact. Sharing the crop later requires a
separate, reviewed copy.

[^iptc]: [IPTC Photo Metadata](https://iptc.org/standards/photo-metadata/) covers descriptive, administrative and rights information. Test application mappings on copies.

## Where things live

| Layer | Responsibility |
| --- | --- |
| Original sources | Keep existing Mac originals available through the private Mac connection over Tailscale. Keep application libraries on supported storage. Retain NAS originals in place. Never require a move to join the catalog. |
| Synology | Hold verified originals and companions, edit masters, catalog backups and reviewed viewing exports. Store Immich-generated media on a separate writable share. Keep incoming, accepted, editable and published files in [separate trees](media-archive.md#nas-folder-ownership). |
| LightCraft on the Studio | Edit selected working copies. Keep the live catalog on local SSD. Export each chosen rendition under a new version ID. |
| Private catalog | Keep stable capture IDs, file and version relationships, metadata, album order, source locations, permissions and verification history. Protect the full records outside dashboard roots. Give the viewer only authorized fields and media. |
| Immich on the Studio | Read approved NAS files through read-only mounts. Generate thumbnails, previews and video renditions on the Studio, write them to NAS service storage and serve search and playback. Keep live PostgreSQL, queue and cache on the Studio. |
| Independent backup | Protect files, sidecars, closed catalogs, portable records, settings, access rules and keys. Provide an offline or immutable copy and encrypted offsite protection independent of the NAS. |

In the proposed viewer, resolve an item by stable ID and the caller's
rights. Prefer a verified NAS resource for ordinary viewing. Offer the
Mac source separately to the owner, including when the NAS is down, only
if authorized, online and still the expected version. Show **Mac only**,
**On NAS**, **Offline**, **Preview only** or **Original missing** with a
date. Keep independent backup and restore results separate. Never substitute
a preview for a requested original or bypass a source denial.

## Immich and album organization

Use **Immich** as the viewer. The [Studio test](immich/README.md#studio-results)
covered [camera searches](https://docs.immich.app/features/searching/) and
one private album.[^search] Keep exact positions in the portable records;
the tested album sort was chronological. Rehearse recovering all required
fields and manual album order independently.[^tags] Test mobile navigation once
private phone access has been approved and checked.
If important changes cannot be preserved, evaluate [digiKam](media-archive.md#digikam)
as the sole desktop organizer with a one-way export to Immich. Avoid
maintaining two editable copies of the same album.

**Synology Photos** remains the existing dashboard reader. Its
[indexed roots](synology-photos.md#three-ways-to-see-shared-material)
can be available with the Studio off. Its counts represent that index only.
Keep permissions and current folders intact. Some
[Synology metadata operations](https://kb.synology.com/en-global/DSM/tutorial/What_metadata_standards_does_Synology_Photos_support)
can modify the media file. Allow those experiments only on isolated copies.

Check [resources and storage](media-archive.md#mac-studio-and-nas)
and verify every worker sees the right read-only share. Block automatic
scans on mount loss. A verified NAS batch should appear once. Use a
catalog lookup for additional Mac and offline locations. If the application
cannot represent offline or unsupported items, retain them in a companion
index and show the separate counts. Test rebuilding both indexes.

Keep Immich's external mounts read-only. In the Studio pilot, a caption
and rating appeared to save, then disappeared after a failed sidecar
write. An [explicit metadata refresh](immich/README.md#captions-and-ratings)
imported them from an independently published XMP. Keep portable records
for captions, ratings and precise [capture times](immich/README.md#capture-times).
Test renames and album recovery on disposable NAS copies. Keep the live
edit catalog on the Studio and preserve its backups separately.

[^search]: [Immich searching](https://docs.immich.app/features/searching/) documents metadata and optional machine learning searches. Start with metadata. Keep face analysis, OCR, AI, remote maps and external services off pending separate review.
[^tags]: [Immich tags](https://docs.immich.app/features/tags/) describes hierarchical tags and XMP writes. [External libraries](https://docs.immich.app/features/libraries/) have different write and rescan behavior. Verify exports independently.

## Canon RAW editor trial

**Selected editor: [LightCraft](https://github.com/storytold/lightcraft/releases/tag/v0.23.0).**
Version 0.23.0 started closer to Canon's colors on four related frames,
and Compare, Survey, ratings, picks and an album worked in a small local
library. Retain [RAWmakase 0.14.0](https://github.com/pch/rawmakase/releases/tag/v0.14.0)
as a second opinion. Either editor can sit beside a separate photo and
video viewer. Keep darktable, ART and RawTherapee as additional RAW
candidates and GIMP for pixel editing.

**Evidence, 2026-12-23.** On the M2 Ultra, the signed Mac builds ran in
separate disposable environments with network access denied and writable
outputs separate from the read-only inputs. The five public CC0 EOS 5D
Mark IV files matched the [raw.pixls.us](https://raw.pixls.us/) checksums
before and after testing. Each editor produced full-size 16-bit
ProPhoto/ROMM RGB TIFFs and byte-identical edited JPEGs after reopening.
No personal files were used.

| CR2 sample ID | Original dimensions | MiB | Observation |
| --- | --- | ---: | --- |
| Standard 983 | 6720 × 4480 | 32.33 | LightCraft tracked the camera look; RAWmakase started darker with a more cyan sky. |
| Dual Pixel 980 | 6720 × 4480 | 59.07 | Both rendered the main image. [Canon's special adjustments](https://my.canon/en/support/8203140100) remain unverified. |
| mRAW 982 | 5040 × 3360 | 21.13 | Both exported the correct reduced dimensions. |
| sRAW 981 | 3360 × 2240 | 14.51 | Both exported the correct reduced dimensions. |
| Multiple exposure 986 | 6720 × 4480 | 40.89 | Both showed a color cast, strongest in RAWmakase. Its **Fit Camera Look** declined this file. Retain a trusted render. |

All five contained a 6720 × 4480 JPEG. In Chromium and WebKit, Gather
showed labeled 2,048 px display copies and kept the correct source
dimensions. Only mRAW and sRAW fit the Studio and browser checksum caps;
both produced Studio previews from local test bytes. Separately, both
editors still developed all five copies with their embedded JPEGs blanked
and the sensor data unchanged. LightCraft's fallback was darker.
RAWmakase's default pixels stayed the same. Its **Fit Camera Look**
substantially improved the standard example and accepted the four
ordinary exposures. Resemblance to Canon measures the starting look;
color accuracy and other lighting need a broader trial.

**Speed.** For six alternating runs per app on the standard CR2, median
time to a 1,600 px quality-92 JPEG including command startup was 1.92 s
in LightCraft and 2.22 s in RAWmakase. LightCraft's five-photo benchmark
showed all thumbnails in 124 ms, a median 85 ms for the full camera JPEG
and 680 ms for a cold 2,560 px loupe render. These timings cover local
samples only. Both also handled a public iPhone 12 Pro linear DNG and a
test HEIC. Ordinary iPhone exports retained location. Check EXIF and XMP
on every sharing preset. LightCraft's `metadata=none` and
`removeLocation=true` removed both metadata blocks in a test JPEG.

### Stability and recovery

- **Observed locally:** both native windows opened and quit cleanly.
  LightCraft ran 126 scripted commands including 60 adjustments across
  five photos and repeated Compare, Survey, grid and edit views. All five
  sets of controls survived reopening. In its headless UI, three simulated
  slider drags ended at +0.52 EV, which also survived reopening. The
  scripted keys changed views. Native shortcut delivery, sustained
  interactive performance, crash rates and NAS reliability remain open.
- **Interruption:** a forced stop of a disposable LightCraft command
  process left five complete journal records. Reopening recovered the
  rating, pick, membership, cover and exposure. Twelve further edit and
  reopen cycles passed. A deliberately truncated copy recovered only
  the four complete changes. The [journal writes asynchronously](https://github.com/storytold/lightcraft/blob/v0.23.0/docs/catalog-persistence.md);
  quit cleanly, preserve the complete closed library and test upgrades
  on copies. Older builds can refuse the upgraded format.
- **Relocation:** with the test paths unavailable, a copy of the closed
  catalog and five CR2s restored to different folders. Album order, cover,
  ratings, picks and all five recipes survived; fresh renders matched
  the prior pixels. A separate altered file with the same name and length
  also relinked, marked `verified: false`. [Verify every file by digest](photo-inventory.md#copy-and-verify-a-batch)
  before relinking. This was a local rehearsal on one disk.
- **Reported upstream:** on Apple Silicon, LightCraft has reports of
  [panel scrolling problems](https://github.com/storytold/lightcraft/issues/6028)
  and [SMB sidecar write failures](https://github.com/storytold/lightcraft/issues/6390).
  The [sidecar change](https://github.com/storytold/lightcraft/pull/6428)
  followed the release. The [Radeon reset report](https://github.com/storytold/lightcraft/issues/5813)
  involved an Intel Mac. RAWmakase shipped a [Develop autosave fix](https://github.com/pch/rawmakase/pull/1672);
  [cached preview](https://github.com/pch/rawmakase/pull/1676) and
  [background reader](https://github.com/pch/rawmakase/pull/1677) changes
  came later. No spontaneous RAWmakase crash was reproduced locally.
- **Lightroom Classic:** a synthetic import reported success for 1,029
  records while skipping every edit with a warning. Check the
  [settings table and per-version results](lightroom.md#check-a-lightcraft-import)
  before accepting any imported library.

**Next hands-on check:** use the five public files. In LightCraft, start
with **G** for grid, **N** for Survey and **Shift+C** for Compare. Select
just the standard shot, use **D** for detail, **E** to toggle the editing
panel and **Y** for before/after. Try +0.5 EV, switch images repeatedly,
then quit and reopen. Check the exposure and ratings. In a later approved
album, include portraits, high ISO, masks, crops, lens corrections and
favorite Lightroom versions. Require a full independent restore before
relying on this editor.

## Photos and video playback

Keep the original unchanged. Generate a small grid thumbnail and a
color-managed larger preview for each display version. For video, generate
a poster and a seekable playback file when needed. Key generated files by
source digest, edit version and processing settings. Apply orientation
once. Replace stale previews after an edit. Record which decoder or
embedded image produced the preview.[^settings]

| Test material | Viewing requirement | Check against the original |
| --- | --- | --- |
| JPEG, PNG, WebP, GIF, TIFF and scans | Accurate orientation, color and transparency; animation where present. Offer a flattened preview for layered or multipage masters. | Check dimensions, profiles, bit depth, layers or pages in a capable app. Retain scan backs and physical references. |
| HEIC / HEIF, including wide color and HDR | Use native display where tested; otherwise offer a labeled sRGB JPEG or WebP preview. Inspect highlights and skin tones on both devices. | Preserve the container, auxiliary images and edit data. Compare with a trusted Apple rendering. |
| Camera RAW, DNG and Apple ProRAW | Test each actual camera and compression mode. Compare an embedded JPEG, a full RAW decode and the preferred render. Mark previews that show only the camera rendition. | Decode the whole original independently. Verify full pixel dimensions and sidecars. Keep the original RAW even if a DNG exists. |
| RAW+JPEG, bursts, Live Photos | Expand the stack. Play motion with sound when present; if pairing fails show both resources with an explicit play action. | Check IDs, timing, sequence and separate recovery of every member. |
| H.264/AAC MP4 and MOV | Test direct playback, pause, seek near the end, rotate and resume. Include a long video larger than 32 MiB. | Verify audio, duration, frame rate, dimensions and seeking in the native file. |
| HEVC/H.265, HDR, 4K, slow motion, ProRes and older clips | Test the actual container, codec, audio and client. Provide a compatible H.264/AAC MP4 copy with checked SDR tone mapping when needed. | Preserve HDR, original tracks, subtitles, timing, rotation and edit instructions. Compare bright and dark scenes and audio sync. |
| Unsupported or damaged resource | Keep a visible entry, failure reason and retry path. Offer a compatible native application where safe. | Separate an unsupported decoder from corruption. Preserve the bytes and seek another source for damaged files. |

### Format checks for each viewer

- **Synology Photos:** DSM 7.4 lists RAW variants including CR2, CR3,
  NEF, ARW, RAF and DNG. HEIC/HEIF and HEVC files already on the NAS
  can require Image Assistant for previews or compressed playback.[^synology]
  Test a file delivered by SMB as well as one from a phone. Check both
  [Live Photo files](https://kb.synology.com/en-global/DSM/tutorial/Why_is_uploaded_photo_smaller_than_one_in_iOS_Photos);
  the displayed size can cover only the still.
- **Immich:** the v4 release notes describe SDR output for iPhone-style
  HEIF gain maps and WebP previews, and limits on mobile HDR display.[^hdr]
  Test stills separately from HDR movies. Check [Live Photo linking](https://github.com/immich-app/immich/blob/v4.0.1/server/src/services/metadata.service.ts#L175-L203)
  and test recovery of the motion file even when it has no separate tile.
- **Both:** check actual 12 MP and 48 MP ProRAW examples where available.
  A DNG-compatible app can show a different image from a ProRAW-aware
  editor.[^proraw] Verify both members of each camera pair. Test manual
  grouping if the viewer fails to pair them automatically.

Test current Mac Safari, Chrome and Firefox, iPhone Safari and Immich's
native client. Include a device without local originals so an on-device
copy cannot hide a server failure. Log native, generated, still-only, failed and untested
results per format and device. A JPEG thumbnail cannot prove RAW decoding.
An original download must return the intended bytes, including after an
edit.[^downloads] Record both the viewing result and the original check.

[^settings]: [Immich image and transcoding settings](https://docs.immich.app/administration/system-settings/) describe embedded RAW previews, color and stream conversion. Compare the [supported formats](https://docs.immich.app/features/supported-formats/) with the exact devices.
[^synology]: [Synology Photos 7.4 specifications](https://www.synology.com/en-global/dsm/7.4/software_spec/synology_photos), [preview generation](https://kb.synology.com/en-global/DSM/tutorial/How_does_Synology_Photos_process_and_display_my_photos) and [desktop versus mobile assistants](https://kb.synology.com/en-global/DSM/tutorial/Unable_to_view_HEIC_photos_HEVC_videos_on_Synology_Photos). Desktop generation may need both the utility and browser extension. The mobile assistant cannot generate compressed videos for existing files. Verify the installed package and obtain approval before adding software.
[^hdr]: [Immich v4.0.0 HDR preview limitations](https://immich.app/blog/v4.0.0-release). Recheck the selected release before testing.
[^proraw]: [Apple: About Apple ProRAW](https://support.apple.com/en-us/119916).
[^downloads]: [Immich editing](https://docs.immich.app/features/editing/) describes the edited download default and original option. Test the actual file digest.

## Access from home and away

| Person or process | Allowed path | Required isolation |
| --- | --- | --- |
| Owner | Desktop or phone over private HTTPS, using Tailscale away from home. Keep passkey and remembered sign-in for Inner Sanctum. External apps retain their own sign-in. | Check authorization on every search, thumbnail, original and video range. No credentials or filesystem paths in links. Lock clears dashboard previews. |
| Catalog and preview service | Read only approved originals. Write index, thumbnails, edits and video copies only in designated storage. | No permissions to delete originals, grant shares, administer DSM or read unrelated collections. |
| Family contributor | Later, send selected originals directly to an isolated NAS inbox with individual credentials and a receipt. | No access to other inboxes, the owner's collection, dashboard or DSM administration. |
| Family viewer | Later, named access to a private album of reviewed copies, with download decisions made separately. | Check GPS, faces, captions, voices and filenames. Test a revoked user, cached links, video seeking and unrelated albums. |

Use the [family access checks](media-archive.md#remote-family-access)
before any invitation. Keep automatic publication off. A trip app post
can be a useful display copy; [obtain originals separately](media-archive.md#family-nest-and-hawaii).

## First trial and rollout

**December 23, 2026:** the [Studio pilot](immich/README.md#studio-results)
ran Immich on local storage. A separate [guest-only Samba rehearsal](immich/README.md#isolated-smb-rehearsal)
verified encrypted sessions, write restrictions, all 16 public file
hashes and two listings of 301 folders. Both VMs stopped. No NAS shares
were mounted and no media went to the NAS. DSM confirmed that all three
[Btrfs volumes](immich/README.md#choosing-the-test-volume) use the same
two-disk SHR pool. Keep recovery copies outside this NAS.

**NAS trial paused.** With owner approval, two empty shares were created
on `/volume3` and both trial accounts were left disabled. The owner accepted
inherited access to other resources. Existing permissions stayed unchanged.
The owner confirmed [no existing backup or snapshot coverage](immich/README.md#backup-and-snapshot-choices)
for the new shares or any automatic trial home directories on `/volume1`.

**Account enablement and cleanup are on hold.** Both require a fresh
administrator sign-in and [explicit owner approval of the rollback plan](immich/README.md#accounts-and-rollback),
including how to disable accounts and remove credentials if the session
expires. Verify SMB permissions and quota enforcement before the
[public rehearsal](immich/README.md#public-media-rehearsal)
with Immich over SMB, reviewing [capture times](immich/README.md#capture-times)
before indexing. Verify that systemd stops the stack on disconnect and
prove [independent recovery](immich/README.md#private-access-and-recovery).
Choose [permanent protection](immich/README.md#choosing-permanent-protection)
after sizing the complete archive. The rehearsal commits no personal files
to a volume or a backup provider.

The first trial with personal media requires separate approval. A WebP
preview with an example RAW or HEIC label does not test the native file.
The sample clip tests short MP4 or WebM playback. Keep original video codecs, HDR, seeking
over the network, performance and recovery open until tested on the approved
album. Sample NAS and backup indicators carry no verification evidence.

1. **Set the scope.** Name sources, editors, must-keep albums and edits,
   devices, destinations, backup owner and acceptable wait times. Start
   the [source inventory and space worksheet](photo-inventory.md). Record
   unknowns explicitly. Agree on exact actions, checks and rollback for
   each operation before accessing anything.
2. **Try the whole experience on one album.** Use 12–20 familiar items,
   supplementing with examples from other sources for missing formats.
   Do the [independent restore](lightroom.md#rehearse-one-album) and the
   tests below before committing to a large export or an organizer.
3. **Prove scale.** Repeat on a representative batch across years, cameras
   and sources, including long movies. Compare indexing time, peak disk
   use, server load, repeat searches and restore time. Estimate full
   costs and record the choice and unresolved gaps.
4. **Bring in the collection.** Process approved batches using the
   [inventory procedure](photo-inventory.md) and [Lightroom bulk export](lightroom.md#bulk-export).
   Verify every NAS copy and independent backup, import the organization
   and repeat the viewing tests. Publish each accepted batch privately.
   Recheck additions and changes before declaring coverage.
5. **Keep it current.** Rehearse a new phone capture, camera card, edit,
   scan and changed album from intake through search and backup. Review
   exceptions and [maintenance](photo-inventory.md#ongoing-intake-and-checks).
   Hold family access and any subscription decision for separate approval.

### Acceptance checklist

Record device, software version, date, batch, result, evidence and next
action for every check. These proposed viewer targets still need network measurements.

- **Find:** recover known examples by date, caption, camera, format, event
  and original name across sources. Find an undated scan and an offline
  drive reference. Compare results with an expected list prepared in advance.
- **Organize:** add one item to two albums, reorder, change the cover,
  favorite, tag and correct a date. Undo a batch change. Rebuild the
  albums and saved search from the export in a fresh catalog. Compare
  every ID, order, edit and caption; originals must retain their hashes.
- **View:** pass every required row of the format table on desktop and
  phone. Record missing samples as untested. Require playable video,
  correct orientation and a usable preview for each required format.
- **Measure:** try first and repeat visits separately. Across ten repeat
  attempts aim for nine within 2 seconds for grid or search, 1 second
  for a preview and 3 seconds for video start on the home network.
  Try 5, 3 and 6 seconds respectively over cellular. Record stalls,
  seeking, transfer volume and the slowest result. Agree on exceptions.
- **Withstand failure:** interrupt an upload, retry it, disconnect a test
  mount, deny a request and restore into an empty directory. No lost album
  links, duplicate imports, overwritten files or leaked private content.
  Verify the archive can be used without the organizer or Adobe.

**Today's limit:** Inner Sanctum's [Photos reader](README.md#browse-synology-photos)
shows Synology listings, metadata and previews, including stills for video.
The [File Station reader](README.md#browse-nas-files) handles eligible
files up to 32 MiB. Global indexing, video playback, organization and intake
for the owner's collection remain planned. Neither reader performs a migration.
