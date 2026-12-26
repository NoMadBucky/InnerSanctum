---
type: Playbook
title: Global photos plan
description: Find, view, organize and add photos and videos across every source, with verified originals on Synology.
tags: [photography, video, library, organization, viewing, nas, synology, lightroom, heic, raw]
sources:
  - resource: Owner's request for image review, temporary thumbnails and progress by location, 2026-12-24
  - resource: /workspace/public/photo-review.js
  - resource: /workspace/public/photo-progress.js
  - resource: /workspace/public/review-sources.js
  - resource: /workspace/public/review-projects.js
  - resource: /workspace/public/review-picker.js
  - resource: /workspace/public/review-tags.js
  - resource: /workspace/public/review-viewer.js
  - resource: /workspace/public/photo-files.js
  - resource: /workspace/public/aura-share.js
  - resource: /workspace/review-store.mjs
  - resource: /workspace/mac-images.mjs
  - resource: /workspace/photo-progress.test.mjs
  - resource: /workspace/mac-images.test.mjs
  - resource: Owner's global photos, access and organization request, 2026-12-23
  - resource: Owner's Synology storage, Studio processing, LightCraft and Immich decision, 2026-12-23
  - resource: Owner's requirement for temporary Studio use only and Canon RAW browsing, 2026-12-23
  - resource: Local prefix reads and ImageIO checks of five public EOS 5D Mark IV files, 2026-12-23
  - resource: Local OpenSSH read-only SFTP subsystem test over pipes with the same five public files, 2026-12-23
  - resource: Studio SMB 3.1.1 range, rendering and change tests with Samba 4.19.5 on isolated guest loopback, 2026-12-23
  - resource: Read-only review of Synology DSM file transfer settings over Tailscale, 2026-12-23
  - resource: Offline review of the saved DSM account controls and simulated administrator session loss, 2026-12-23
  - resource: Owner-approved DSM check of disabled accounts, permissions, connections, open files and sign-out, 2026-12-24
  - resource: Owner-approved File Station range, checksum, Gather and cleanup test on Synology over Tailscale, 2026-12-24
  - resource: /workspace/canon-stream.mjs
  - resource: /workspace/file-station.mjs
  - resource: /workspace/synology.test.mjs
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/MainMenu/security?version=7
  - resource: Local Studio process and socket shutdown tests using anonymous pipes and Unix socket pairs, 2026-12-23
  - resource: /workspace/immich/trial-state.mjs
  - resource: /workspace/immich/trial-state.test.mjs
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/connection_security_security?version=7
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_user_manage?version=7
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_user_advanced?version=7
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/ResourceMonitor/rsrcmonitor_connection?version=7
  - resource: https://kb.synology.com/en-global/DSM/tutorial/What_should_I_do_if_I_cannot_sign_in_to_my_DSM_account
  - resource: https://kb.synology.com/en-global/DSM/tutorial/smb_connection_cannot_be_killed_in_resource_monitor
  - resource: https://kb.synology.com/en-global/DSM/tutorial/group_permission_not_take_effect
  - resource: Local Studio comparison of Swift script and temporary compiled ImageIO worker, 2026-12-23
  - resource: Offline Chromium and WebKit contact sheet checks with the five public Canon files, 2026-12-23
  - resource: /workspace/canon-reader.js
  - resource: /workspace/canon-ranges.mjs
  - resource: /workspace/canon-ranges.test.mjs
  - resource: /workspace/photo-samples/canon.js
  - resource: /workspace/photo-gather.test.mjs
  - resource: https://tailscale.com/kb/1131/synology
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_ftp_sftp?version=7
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/system_terminal?version=7
  - resource: https://kb.synology.com/en-global/DSM/tutorial/How_to_access_files_on_Synology_NAS_via_FTP
  - resource: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/320f04f3-1b28-45cd-aaa1-9e5aed810dca
  - resource: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/3e3d2f2c-0e2f-41ea-ad07-fbca6ffdfd90
  - resource: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/d6ce2327-a4c9-4793-be66-7b5bad2175fa
  - resource: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/598f395a-e7a2-4cc8-afb3-ccb30dd2df7c
  - resource: https://datatracker.ietf.org/doc/html/draft-ietf-secsh-filexfer-02
  - resource: /workspace/immich/public.sha256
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
generated: { by: openai/gpt-6.3-astra, at: "2026-12-24" }
---

# Global photos plan

**One private library for all years, cameras and sources.** Open a trip
on the Mac, see the phone pictures beside the camera photos and movies,
compare two edits, pick the best frames and continue on the phone. From
any picture, find the original, its other versions, every album it belongs
to and the evidence for the Synology copy.

**Storage decision, December 23:** keep verified originals on **Synology**.
Use the **Mac Studio** for temporary processing. The new viewer must be
able to start with no local photo library, thumbnail cache or catalog.
Leave existing sources, applications and the [paused Immich trial](immich/README.md)
intact.

**Use File Station over the existing private Tailscale connection.** On
December 24 the Studio [displayed five public Canon CR2s from Synology](#canon-cr2-on-synology)
in an isolated build of Gather. All ten images matched local renders.
The NAS served file ranges and the Studio made temporary JPEGs. This
works without a new NAS service or a permanent Studio catalog. Keep
the viewer read-only and administrator credentials out of Inner Sanctum.
Leave both SMB trial accounts and [SFTP](#sftp-over-tailscale) disabled.
Keep automatic Synology Photos counts and previews on Home.

**Available now.** The [album sample](README.md#try-the-photos-sample)
demonstrates six albums, covers, search, comparison and video. Its RAW
labels and storage records are fictional. [Gather photos](README.md#gather-photos)
can show actual selected files. Try its [offline collection](README.md#try-gather-offline)
without a server. See the [Canon editor trial](#canon-raw-editor-trial).
Keep Lightroom and Apple Photos available.
Testing personal media, deployment, migration, sharing and
subscription changes each need separate approval.

## Measuring photo review

[Photo review](README.md#photo-review) combines the
current Mac image index, Gather selections and inventories, and requested
Synology listings. Practice offline with the public examples. Tests used
disposable files and simulated providers. Testing with personal media
still requires separate approval.

**Two questions have different answers.** How many listed image records
have we organized? Divide the integrated count by the number of listed
image records, retaining each occurrence. How much of the archive have
we found and protected? That remains unknown. The earlier Mac, NAS and
Adobe totals cover different populations, with possible overlap. Never
add them together. Keep a [register of sources](archive-catalog.md) and
use **Still to inventory** to flag outstanding locations. Compare dated
counts as well as percentages: finding another drive may lower the
percentage while the number of integrated images grows.

The location bars summarize the records in each selection, indexed Mac
root, Synology Photos space or File Station folder. An interrupted or
inconsistent listing cannot remove earlier work. A newer complete listing
can retire absent records. Prior checkpoints keep their original totals.
Replacements at the same path can look identical if the provider reports
the same size and time. A renamed or changed file can also start a new
record. These identifiers are for organization. Preserve independent
[original and backup evidence](photo-inventory.md).

**Review a batch.** [Select up to 500 images](README.md#review-images-in-batches)
across pages. For a longer list, choose **Select a group**. Use **View …
selected** to inspect the batch and uncheck individual images before
editing. Swipe through the [previews](public/review-viewer.js) or tap
to zoom. A working preview is required to advance to Reviewed or
Integrated. **Reset status** can return earlier picks to Reviewed or
return a batch to Needs review. Recognized but unsupported formats can
still receive tags, project links and a Keep, Archive or Deletion
candidate flag. Undo the last edit within the same listing.
Counts for review, integration and file decisions are independent.
Flagging an album pick leaves it in the album and excludes it from
[Aura Ink sharing](home-assistant.md#share-one-reviewed-photo).

**Share one photo with a frame.** In **Aura Ink → Review album picks**,
choose an unflagged Integrated photo with an available preview. Inspect
the new JPEG before sharing or downloading it. The browser strips camera
metadata and the original filename. Check the visible image for private
details and choose the frame in Aura. A downloaded copy stays on the
device after you lock Inner Sanctum.

**Check every project before retiring an asset.** [Project use](README.md#check-project-use-and-file-decisions)
shows all known links for this occurrence from project folders, covers,
catalog artwork paths, File X-Ray and explicit confirmations. A directly
related file can suggest another project. Inspect the reasons for
[suggestions](public/review-projects.js) and confirm or dismiss them by
project, file or [type of evidence](public/review-picker.js). For a long
list, choose a group of up to 500 images to review at a time.
To revisit a batch, select the images and open **Saved project choices**.
Reset individual confirmations or dismissals, or check an entire project.
**Images by project** groups matches across all stages in open listings.
Use the flag counts there to check archive and deletion candidates for
one project or across projects. Before flagging a batch, you can uncheck
project matches, album picks and images marked Keep. Shared files appear
under every matching project. A filename match can be coincidental.
A matching copy can serve a different purpose. Suggestions never create
further links on their own. Coverage ends at the current catalog and
authorized listings. A project may also reference an image from elsewhere.
Check **Locations** for missing project folders, even when the GitHub
folder was readable. Check the flagged list, missing sources and verified
backups before doing any work on originals. Review performs no file moves
or deletions.

The [Mac reader](mac-images.mjs) pages at most 1,000 image records or
512 KiB per request. It keeps a shared RAM budget of **48 Mac thumbnails,
12 MiB and five minutes**, evicting the oldest when needed. Entries belong
to one dashboard grant. Reuse checks the file identity again. Grant
revocation, replacement or expiry of the Mac index clears the applicable
entries. A listing alone leaves the index lifetime unchanged; opening
previews uses the existing file reader. Browser previews clear on departure
from Review. Decisions and searchable review tags autosave in private
workspace state. **Save progress** also records a checkpoint. **Needs
review** hides known exact copies of earlier picks and reviewed images
using identifiers derived from full-file checksums. Unknown copies stay
visible, and each occurrence retains its own stage. A progress download
backs up decisions, including flags and explicit project choices. It
contains no media, file paths, computed suggestions or reader handles.
Album and flagged lists can contain filenames and paths. This design
requires no permanent Studio thumbnail directory or photo database.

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
| [NAS files · Mac Studio](file-station.md#mac-studio-previews-in-gather) | Up to 12 checked stills per page, 24 per view. **Camera JPEG** uses the CR2 thumbnail first and the larger embedded image on open. | Other stills require a whole read up to 32 MiB. Confirm the intended reader's access and try a physical phone before wider use. |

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
| Synology | Serve approved originals and companions read-only. Keep any separately approved edit masters, closed catalogs, portable records and viewing exports in [separate trees](media-archive.md#nas-folder-ownership). No new NAS application is required for the proposed viewer. |
| Studio viewer | Read requested files and render in memory. Discard browser previews on departure or lock. Apply the [short RAM limit](#measuring-photo-review) to Mac thumbnails. No permanent photo database, generated media or index on the Studio. |
| LightCraft on the Studio | Edit a verified temporary selection only after testing a complete session restore. Use a temporary local catalog. Preserve recipes, masters and the closed catalog on approved durable storage before retiring the working set. Do not open a live catalog over SMB. |
| Private catalog, later | Preserve stable capture IDs, versions, album order, permissions, locations and verification history in protected portable records on the NAS. A separately approved publisher could write versioned snapshots. Keep the viewer read-only. |
| Independent backup | Protect files, sidecars, closed catalogs, portable records, settings, access rules and keys. Provide an offline or immutable copy and encrypted offsite protection independent of the NAS. |

In the proposed viewer, resolve an item by stable ID and the caller's
rights. Prefer a verified NAS resource for ordinary viewing. Offer the
Mac source separately to the owner, including when the NAS is down, only
if authorized, online and still the expected version. Show **Mac only**,
**On NAS**, **Offline**, **Preview only** or **Original missing** with a
date. Keep independent backup and restore results separate. Never substitute
a preview for a requested original or bypass a source denial.

## Immich and album organization

**Immich is on hold.** Both Studio designs require persistent viewer
state. The [Studio test](immich/README.md#studio-results)
covered [camera searches](https://docs.immich.app/features/searching/) and
one private album.[^search] Keep exact positions in the portable records;
the tested album sort was chronological. Rehearse recovering all required
fields and manual album order independently.[^tags] Test mobile navigation once
private phone access has been approved and checked.
For now retain existing albums in their source applications. For broader
search and ordered albums, test reading a small versioned catalog file
from the NAS into memory. Check the result after a cold start with the
Studio empty. Any new persistent records need an approved writer. Avoid
maintaining two editable copies of the same album.

**Synology Photos** remains the existing dashboard reader. Its
[indexed roots](synology-photos.md#three-ways-to-see-shared-material)
can be available with the Studio off. Its counts represent that index only.
Keep permissions and current folders intact. Some
[Synology metadata operations](https://kb.synology.com/en-global/DSM/tutorial/What_metadata_standards_does_Synology_Photos_support)
can modify the media file. Allow those experiments only on isolated copies.

Check [resources and storage](media-archive.md#mac-studio-and-nas).
On disconnect stop reads and show the source as unavailable. Preserve
album links. Keep a separate count of offline or unsupported items.

Keep Immich's external mounts read-only. In the Studio pilot, a caption
and rating appeared to save, then disappeared after a failed sidecar
write. An [explicit metadata refresh](immich/README.md#captions-and-ratings)
imported them from an independently published XMP. Keep portable records
for captions, ratings and precise [capture times](immich/README.md#capture-times).
Test renames and album recovery on disposable copies before adoption.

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

## Browsing Canon RAW without a local library

**Local evidence, December 23.** All five public EOS 5D Mark IV CR2s
matched the [fixture hashes](immich/public.sha256) in a separate full-file
check. In a second pass, the Studio read just the beginning of each file.
The first 80 KiB contained a 160 × 120 thumbnail in all five. The larger
embedded JPEG also came before the sensor data. The [Studio renderer](studio-preview.mjs)
produced a 160 × 120 tile and a 2,048 × 1,365 preview from each pair of
JPEGs in memory. No NAS, personal files or persistent preview store were
involved.

| CR2 | Whole file | End of thumbnail, bytes from start | End of large JPEG, bytes from start |
| --- | ---: | ---: | ---: |
| Standard | 32.33 MiB | 69,983 | 2,215,013 |
| Dual Pixel | 59.07 MiB | 70,041 | 2,166,332 |
| Multiple exposure | 40.89 MiB | 72,979 | 3,573,566 |
| mRAW | 21.13 MiB | 70,208 | 2,242,804 |
| sRAW | 14.51 MiB | 70,130 | 2,233,938 |

**Offline viewer.** The [contact sheet](photo-samples/canon.js) uses
the same [range reader](canon-reader.js) as the Studio experiment.
It reads slices of files chosen in the browser. Only visible tiles and
filmstrip entries request small JPEGs. Opening or comparing pictures
requests the larger JPEGs. A page holds up to 12 thumbnails. The dialog
keeps up to two display copies so stepping through comparisons can reuse
the pinned image. Closing releases the inspection images. Changing pages
or searches releases the previous grid. There is no persistent photo cache.

Chromium at 1,440 pixels wide and WebKit at 390 pixels displayed all
five public CR2s, including the 59 MiB Dual Pixel example. Both requested
the same payload sizes as the local SFTP test below. The [browser tests](photo-gather.test.mjs)
also use asymmetric synthetic frames to check all eight TIFF orientations
in both sizes. A phone-sized window does not establish performance on an
actual phone. A browser's requested ranges cannot establish disk or
cloud-provider transfer costs.

**NAS viewer.** Page through an approved folder. Use each
file's own offsets; the sample positions above are measurements. Apply
orientation once. Label the result **Embedded camera JPEG**. An approved
edit may have a different crop and color. Keep the edit, the camera JPEG
and the original individually identifiable.

If the preview is missing, invalid or too large, keep a visible unavailable
tile. Offer a separate, explicit full RAW render on the Studio only for a
tested decoder and within a reviewed memory and time budget. Only a full
read can verify the original. Other RAW formats, HEIC, HDR and motion
files need independent tests. A 160-pixel tile may look soft on a dense
display; measure grid quality and latency before adding a second size.

The [32 MiB limit](file-station.md#mac-studio-previews-in-gather) still
applies to whole-file transfers and renders. Local checksums have their
own 32 MiB limit. Gather can preview larger CR2s by range.

### Canon CR2 on Synology

**December 24, 2026 · isolated Gather test.** We copied five public
[EOS 5D Mark IV files](immich/public.sha256) to a new `CanonView-20261224`
folder in the verified, empty `StudioPhotosTestLibrary` share on `/volume3`.
Full read-backs matched all five sizes and SHA-256 digests, **176,086,392
bytes** in total. The separate viewing passes used [File Station](file-station.md#canon-range-requests)
over Tailscale. They covered standard RAW, Dual Pixel, multiple exposure,
mRAW and sRAW. Three originals exceeded 32 MiB.

The owner signed in to DSM in a private window. The first session could
not be confirmed as a separate administrator and ended before staging.
The next passed. A temporary helper used that session for file operations
and exposed only listing, metadata checks and bounded reads for the five
files to the isolated viewer. The viewer had its own test login and no
DSM credentials. This demonstrated the viewing path. The ordinary
dashboard account's access to this share was **not tested**.

| From selection to display | First pass | Second pass |
| --- | ---: | ---: |
| Five thumbnails | 2,341 ms sequentially | 1,833 ms with two at a time |
| Open the first picture | 809 ms | 808 ms |
| Pin it and open the next | 666 ms | 693 ms |
| Next three comparisons | 680–708 ms each | 653–698 ms each |

Both passes displayed five 160 × 120 thumbnails and five 2,048 × 1,365
inspections. Their JPEG bytes matched independent local ImageIO references.
The browser received 53,889 bytes of thumbnail JPEGs and 3,013,131 bytes
of inspection JPEGs per pass, excluding framing and metadata. The pinned
image was reused. We checked details, navigation, zoom, closing during
another read, clearing the selection and locking. Chromium displayed the
grid and comparisons at 1,440 and 390 CSS pixels. The narrower view
simulated a phone. Timings include the private helper and Swift startup;
two passes cannot predict a large library's performance.

#### Which ranges to request

The viewer initially requested up to 640 KiB per tile and 12.5 MiB per
inspection, cancelling once it had the embedded JPEG. DSM returned HTTP
206. On the second pass the helper passed 408,318 and 13,320,090 bytes
respectively to the Studio reader for the completed views. Network and
browser buffers can read ahead. These counts exclude the cancelled open
and do not measure wire traffic.

In a separate check, all 25 exact ranges returned HTTP 206 with matching
byte counts, offsets and contents. The times below sum the individual
fetches, excluding rendering. Each strategy covered all five files.

| File Station read | Requests | Response body bytes | Sum | Median per file |
| --- | ---: | ---: | ---: | ---: |
| Two directories and the small JPEG | 15 | 120,341 | 350 ms | 70 ms |
| First 80 KiB per thumbnail | 5 | 409,600 | 133 ms | 26 ms |
| Through the end of each larger JPEG | 5 | 12,431,653 | 397 ms | 64 ms |

**Start with 80 KiB per tile.** That covered every sample in one request
each and used 0.23% of the full originals. Three targeted reads saved
bytes but cost two extra round trips per picture here. On open, use the
length found in that file's header and validate the fresh bytes. After
cleanup we tested these tighter bounds locally against simulated HTTP 206
and 200 responses. All ten images matched again. The live timings above
belong to the earlier, wider requests.

**Cleanup verified.** We removed the five verified copies individually,
checked the directory was empty, removed it and confirmed the share was
empty again. Both viewing-test sessions signed out and the temporary
windows closed. The source hashes still matched. No personal media,
account changes, permissions changes, service changes or deployment.

**Next check.** With separate approval, use the intended non-administrator
reader in an authorized folder and a physical phone. Confirm rendering,
permissions and cancellation over the normal dashboard connection. Check
tile sharpness and speed on a full page. Keep the [offline contact sheet](README.md#try-the-canon-contact-sheet-offline)
for testing local examples.

### SFTP over Tailscale

**NAS review, December 23, 2026.** The saved DSM root and Tailscale
peer matched the earlier trial. DSM reported **SFTP disabled** on both
reads of its SFTP settings. Terminal SSH was enabled separately. The
Studio had a saved SSH host key. We did not verify the current key,
network exposure or effective file permissions. DSM confirmed both review
logouts. No SSH login, file transfer or configuration change took place.

**If separately enabled:** the signed-in Mac or phone requests a picture from
Inner Sanctum. The Studio opens a read-only file handle through
[Synology's SFTP service](https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_ftp_sftp?version=7)
at the NAS's private Tailscale address. SFTP runs over SSH and can
[read at a specific offset](https://datatracker.ietf.org/doc/html/draft-ietf-secsh-filexfer-02#section-6.4).
No mount, shell commands, NAS image processor or public port forwarding
are needed. Credentials stay on the Studio. Reopening a folder costs
another read. Search across folders needs existing source metadata or a
separately maintained catalog.

**Protocol test, December 23:** a read-only local OpenSSH SFTP subsystem
ran over pipes with only `open`, `fstat`, `read` and `close` allowed.
For each public CR2, two 4 KiB reads located the JPEGs. Reading the
small JPEG brought the five-file total to **120,341 bytes** for all
five tiles, from **176,086,392 bytes** of originals. Opening each larger
JPEG required another **2,096,284–3,500,582 bytes** per photo. All ten
JPEGs decoded. Full-file hashes matched before and after the test.
These are file payload sizes. The test used no SSH login, listener,
Tailscale connection or DSM account. It measured no network overhead
or latency.

**Range reader.** The [CR2 reader](canon-ranges.mjs) accepts a
caller-managed open handle or a `canonFile` token for an authorized file
revision. Reuse the same token across views. Only after a job starts
does the reader ask the transport to open that file. It checks the
handle before reading and after rendering, closes it, then independently
reopens the file to check permission and identity. A failed close retires
the token and discards the result. The reader accepts no paths or
credentials. The [File Station adapter](canon-stream.mjs) now uses the same
reader with a forward stream. The [tests](canon-ranges.test.mjs)
cover rotation, metadata removal, malformed directories, cancellation,
incomplete or oversized responses and changes during a read.

For the tested Canon layout, directory reads are at most 4 KiB each.
The second directory and JPEGs must start at offsets of 512 KiB or less.
A tile may request at most 128 KiB of JPEG data with a 512-pixel maximum
edge. Inspection allows 12 MiB, 8,192 pixels per edge and 40 megapixels.
Before requesting a second JPEG packet, the reader checks the first
packet for a valid frame and premature end marker. It checks the whole
strip again before decoding. An unsupported file stays unavailable;
there is no automatic full-file retry.

The reader runs up to two tiles at once or one inspection, with priority
for inspections and space for 14 waiting requests. It signals cancellation
after 30 seconds including queue time. A cancelled job holds its slot
until pending reads, rendering and cleanup finish. Each managed close
gets a separate five-second deadline even on lock. The transport must
enforce time and byte limits and tear down the connection on close timeout.

Repeating the SFTP test through this reader produced five 160 × 120 tiles
and five 2,048 × 1,365 previews with no EXIF, application or comment
segments. A fresh inspection re-reads the first 4 KiB, for a total of
12,098,773 bytes across the five inspections. The public files all had
orientation 1. Changing the standard example's orientation in memory
through all eight TIFF values produced the expected rotations and
reflections in both sizes, checked against independent pixel transforms.

**Round trips.** Both tile strategies needed three SFTP reads per file
at a 32 KiB request limit. Targeted reads depend on the preceding result.
Reading the first 80 KiB allows all three requests at once but used
409,600 bytes for the same five tiles. The larger previews took **65–108
reads** each. The reader now allows eight outstanding requests per handle
(256 KiB in flight), stops scheduling on failure and waits for outstanding
requests before returning. In the local SFTP test, all five larger JPEGs
matched sequential reads byte for byte. Both tile strategies also produced
identical output. The next test should compare these approaches over the
actual connection.

**Studio timings.** In a separate local file test, compiling the same
[ImageIO worker](studio-preview.swift) once took 993 ms. After warm-up,
median time per tile fell from 325 ms to 11 ms and inspection from 430 ms
to 129 ms. Each of the five originals was read by range once per size
with the Swift script and three times with the compiled helper. All ten
outputs were byte-identical across runs. The temporary build was removed.
The Studio reader still uses the script. Prefer a reviewed compiled
helper for a grid. Neither timing includes the network or the phone.

[Tailscale's Synology notes](https://tailscale.com/kb/1131/synology#limitations-and-known-issues)
distinguish ordinary SSH over the tailnet from the Tailscale SSH server,
which cannot run on Synology. DSM restricts [interactive terminal login](https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/system_terminal?version=7)
to administrators. Keep shell access out of the viewer. Before considering
SFTP, verify the host key independently, check the non-administrator
reader's [application and folder permissions](https://kb.synology.com/en-global/DSM/tutorial/How_to_access_files_on_Synology_NAS_via_FTP)
including inheritance, and review firewall rules, router forwarding and
tailnet access. Enabling file transfer can grant access to other users or
networks even when SSH already uses the same port. Leave SFTP off.

### Encrypted SMB for Canon previews

**Local result, December 23, 2026.** All five 160 × 120 tiles and five
2,048 × 1,365 inspections matched direct local ImageIO renders byte for
byte. This included the 59 MiB Dual Pixel CR2. Each image is an **Embedded
camera JPEG**. The Studio needed no mounted share, permanent catalog or
thumbnail cache. The dashboard has no SMB client. Synology Photos and
File Station remain independent.

The Mac used a temporary `smbprotocol` 1.18.0 client over a private pipe
to Samba 4.19.5 on guest loopback. The guest held the [five public CR2s](immich/public.sha256)
and temporary credentials in memory inside an isolated namespace. The
server required SMB 3.1.1 encryption. A non-administrator could read the
test library. Attempts to create a file, open a link or enter the other
share failed. The client allowed only fixed names and refused redirects.
There was no host SMB listener, NAS connection or personal media.

#### What crossed the connection

The client checked each [offset and length](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/320f04f3-1b28-45cd-aaa1-9e5aed810dca)
against the [returned data length](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/3e3d2f2c-0e2f-41ea-ad07-fbca6ffdfd90).
Requested, returned and unique file bytes agreed within each pass.
The Mac and guest independently counted [encrypted frames](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/d6ce2327-a4c9-4793-be66-7b5bad2175fa)
in both directions. Counts include the four-byte frame lengths, opens,
metadata, change notifications and closes. The metadata control performed
the same checks without any file reads.

| One pass over five files | Reads | File bytes | To server | From server | Total SMB bytes | Encrypted frames |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Metadata only | 0 | 0 | 13,026 | 13,950 | 26,976 | 105 |
| Targeted tiles | 15 | 120,341 | 15,561 | 136,331 | 151,892 | 135 |
| First 80 KiB per tile | 15 | 409,600 | 15,561 | 425,590 | 441,151 | 135 |
| Fresh inspections | 376 | 12,098,773 | 76,570 | 12,163,859 | 12,240,429 | 857 |

**Use targeted tiles first.** They used 65.6% less SMB traffic than the
prefix for identical pictures. Each read added 305 bytes above the file
data and metadata control. The two strategies took similar time locally.
The prefix permits three simultaneous requests; the targeted reads depend
on one another. Compare again on the intended network.

| CR2 | Targeted tile bytes | Inspection bytes | Inspection reads |
| --- | ---: | ---: | ---: |
| Standard | 23,383 | 2,149,125 | 67 |
| Dual Pixel | 23,441 | 2,100,380 | 65 |
| Multiple exposure | 26,379 | 3,504,678 | 108 |
| mRAW | 23,608 | 2,176,692 | 68 |
| sRAW | 23,530 | 2,167,898 | 68 |

**Local time with the temporary compiled worker.** One connection served
an initial pass and ten repeats, alternating grid order. Two tiles could
run together. Inspections ran one at a time, with at most eight reads
outstanding. Every pass reread the ranges and rendered fresh JPEGs.

| Five pictures | First pass | Median repeat | Median worker per picture on repeats |
| --- | ---: | ---: | ---: |
| Targeted tiles | 99 ms | 91 ms | 12 ms |
| Prefix tiles | 87 ms | 91 ms | 12 ms |
| Inspections | 944 ms | 945 ms | 128 ms |

One inspection took a median **183 ms** across 50 repeats, including the
worker. The regular Swift script took 1,064 ms for one targeted grid and
2,508 ms for five inspections. The compiled and script runs produced 180
matching results. The compiled run's session setup through share selection
took another 11 ms and 1,696 bytes. Teardown added 496 bytes.

These times include the test relay and Mac processing. They exclude guest
startup, staging, separate full-file hash checks and browser display. The
first pass used an already exercised Mac. SMB byte counts exclude outer
transport overhead. Disk read-ahead, Synology performance, Tailscale
latency and phone display time remain unmeasured.

#### Detecting a change during viewing

**Reopening alone missed edits.** After a one-byte edit outside the
thumbnail, Samba still reported the old timestamps to a second handle.
Closing the first handle before reopening exposed the edit when the
viewer was the sole reader. Another open handle could keep the old times
visible even in the directory entry. A brief exclusive reopen detected a
competing data reader but missed a metadata-only reader.

The temporary client added a [change notification](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/598f395a-e7a2-4cc8-afb3-ccb30dd2df7c)
for the immediate test directory. It requested zero bytes of names,
waited for the server to acknowledge the request before opening the file
and checked the result at final close. It also compared volume serial,
filesystem file ID, size, write and change times, link count and deletion
state across the original handle and a fresh read-only open.

- The client withheld the image after all 20 same-size edits with another
  reader present: ten with a data reader and ten with a metadata-only reader.
  Both unchanged controls displayed correctly. A separate edit, truncation,
  same-size replacement, removal and permission loss also withheld images.
- With eight reads outstanding, cancellation, simulated lock and forced
  disconnect delivered no image. Lock cancelled all 14 queued requests
  before they opened a file. A new tile worked after cancellation and
  a new session worked after disconnect.
- Full SHA-256 checks of the five public files matched before and after.
  The isolated server and temporary credentials disappeared with the
  namespace. The guest was stopped after checking for leftover processes,
  mounts and test files.

Notifications can arrive late or be unsupported. An unrelated edit in
the same folder can also invalidate a preview. Use a quiet, approved
folder and reject uncertain results. These checks cannot prove the full
original, detect every earlier change or guarantee an atomic snapshot.
The change notification was part of the disposable client only.

#### Before a separate SMB trial

The [NAS preflight](immich/README.md#nas-trial-approval) established
encryption capability only. **Keep both [trial accounts disabled](immich/README.md#accounts-and-rollback).**
The [File Station test](#canon-cr2-on-synology) required neither account.
If the SMB plan resumes, revisit [recovery after sign-out](#dsm-recovery-after-sign-out).
Account checks, an empty SMB session and a media trial each need separate
approval of the exact target, actions, checks and rollback.

1. Confirm the recorded NAS peer, private routing and effective read-only
   access including inheritance. Limit a proposed trial to the five
   public files in a new, otherwise empty folder in `StudioPhotosTestLibrary`.
   Keep the service share, defaults, home settings and existing media intact.
2. Require encrypted traffic in both directions and test denials, file
   identity and notification behavior before relying on previews. Stop on
   unexpected access, redirects, links, extra reads or stale output.
   Repeat the controls, timings and hash comparisons above.
3. Stop the client and run the [reader cleanup](#reader-cleanup).
   Remove only the approved staged copies and directory. Confirm the
   initial permissions, services and routes.

### DSM recovery after sign-out

**Set aside.** This exercise concerned a proposed SMB login. Identifying
every open file on the NAS is unnecessary for the separate read-only
File Station viewer. Keep both trial accounts disabled.

**December 24, 2026 · stopped before the password change.** The owner
signed back into the same Synology over Tailscale with the separate
administrator. Both trial accounts were disabled. Two [fresh checks](immich/README.md#checking-the-disabled-accounts)
about 94 seconds apart found no trial names in **Connected Users**.
In **Accessed Files**, DSM returned `-` for some users with no account ID.
We could not rule out an open file for a trial account. No password
change was requested. No account was enabled, no other connection was
ended and no media was transferred.

The first temporary window closed without a confirmed DSM sign-out.
On re-entry, [Account Activity](https://kb.synology.com/en-global/DSM/help/DSM/MainMenu/security?version=7)
showed the earlier login time on the row marked current. There was no
separate row for the first login. DSM confirmed the second sign-out
and displayed the login screen. Both temporary profiles were removed.
We could not independently verify that DSM revoked the first session.

**Keep the reader disabled.** The Studio can stop its own work. Only
DSM can confirm the account state, remaining connections and a password
change. The owner must be available to sign back in with the separate
administrator account, including its second factor, throughout any test.
No unattended cutoff has been verified.

The December 23 account dialog showed **Deactivate this account → Immediately**
and **After** with a date field. It showed no time-of-day control. The
[DSM logout timer](https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/connection_security_security?version=7)
covers browsing sessions. [Password expiration](https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_user_advanced?version=7)
uses days. Neither establishes when an open SMB session ends. Synology
documents [deactivation](https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/file_user_manage?version=7),
[password reset](https://kb.synology.com/en-global/DSM/tutorial/What_should_I_do_if_I_cannot_sign_in_to_my_DSM_account)
and [disconnecting a user](https://kb.synology.com/en-global/DSM/help/DSM/ResourceMonitor/rsrcmonitor_connection?version=7)
as separate controls.

#### Checking recovery with both accounts disabled

If the owner revisits the password exercise, two questions remain:

- When **Accessed Files** shows `-` under **User**, can that row belong
  to an authenticated SMB user? Which read-only view can identify the
  account that has the file open? A file's owner can differ from its reader.
- When **Account Activity** shows an earlier login time on the current
  row, how can the administrator verify that DSM revoked the earlier
  browser session without ending unrelated sessions?

Keep any support inquiry generic. Omit account names, network addresses,
file paths, screenshots and session data. Do not disconnect clients to
clear the list. Use a **new private DSM window on the Studio** on the same
recorded Synology peer over Tailscale. No dashboard login, saved
administrator session, SSH, scheduled script, SMB connection or file transfer.

1. After specific approval, recheck the private route, administrator
   identity and [recorded accounts, shares and permissions](immich/README.md#accounts-and-rollback).
   Match both local account IDs and both `/volume3` share identities to
   their private creation records. Check both accounts are disabled and
   neither has a session or open file. Stop on any difference.
2. Only if explicitly approved and DSM allows it **while disabled**, set
   a new random password once for `studiopilotread`, then discard it.
   Send no mail, save no password and keep **Immediately**
   selected. Require DSM's success response and reread the disabled state.
   Leave `studiopilotdata` and all other settings untouched.
3. Run the [paused trial checks](immich/README.md#checking-the-disabled-accounts)
   twice after the change, sign out and close the temporary window.

**Stop and rollback:** If DSM requires activation, cancel without saving.
The old password was discarded and cannot be restored. If interrupted,
discard local secrets, then have the owner sign back in for verification.
If the change unexpectedly enabled the verified reader, immediately
disable that reader alone and recheck. Include this action in the approval.
If the reset response is lost, mark it **unconfirmed** and do not repeat
it. Leave every other account and connection alone.

This exercise could establish that an administrator can regain access
and replace a credential while the account stays disabled. Ending an
active SMB session still requires a separately approved test with an empty
library before using that account for media.

#### Reader cleanup

For a later, owner-supervised test of `studiopilotread` only:

1. On completion, lock, loss of administrator control or deadline, stop
   new reads. End the single-use client and check that its process
   and socket are gone. Keep the trial password in memory only. Use no
   mount, saved login or automatic retry. Synology warns that a running
   client can [reconnect after disconnection](https://kb.synology.com/en-global/DSM/tutorial/smb_connection_cannot_be_killed_in_resource_monitor).
2. If the administrator session expired, have the owner sign in again.
   Recheck the peer and the reader's identity before any action. Under
   **Control Panel → User & Group → User → Edit → Info**, deactivate the
   reader **Immediately**, save and reread. Keep the service account disabled.
3. In **Resource Monitor → Connections → Connected Users**, refresh and
   inspect the trial connection. Use **Kill connection** only with prior
   approval and an exact match on reader, Studio client, SMB and trial
   resource. Leave ambiguous rows alone. **Accessed Files** is for checking:
   its kill action can close other files. Never [clear the SMB cache](https://kb.synology.com/en-global/DSM/tutorial/group_permission_not_take_effect);
   that disconnects other clients.
4. Replace the trial password once while disabled. Verify the response, the
   disabled account and both activity lists again. A lost reset response
   leaves credential removal **unconfirmed** even with zero sessions.
   Recheck through a fresh login; do not retry the reset. On every exit,
   sign out if possible, close the window and report any unconfirmed
   sign-out or exposure to the owner. If the NAS or administrator is unavailable,
   keep the client stopped and treat the reader as potentially active.
   Never resume on the strength of a local disconnect.

**Offline rehearsal, December 23.** In a simulation the administrator
session expired immediately before or after each of nine steps. With
fresh owner sign-in, 17 cases could finish verification. The lost password
change response stayed unresolved. Eleven more faults, including a
different peer, a returning session and a partial list, all prevented
a success report. These were simulated decisions. No NAS operation ran.

**Studio shutdown tests.** In seven local cases a separate supervisor
stopped a worker blocked on a Unix socket. The peer observed closure on
explicit stop, loss of the controller or a deadline. Even with both the
controller and worker suspended, the peer saw closure about one second
after launch. A separate test gave only the relay the peer socket.
The connection closed on all 20 relay exits, even with the worker
suspended. A suspended worker still needs cleanup.

For a future trial, give only the supervisor the network socket and set
an independent deadline before issuing credentials. The one-second limit
was a test setting. A stalled supervisor, Mac sleep, SMB server cleanup
and actual credential handling still need verification. No such client
is installed in the dashboard.

## Photos and video playback

Keep the original unchanged. Prefer existing thumbnails and color-managed
previews. Generate missing display sizes in memory on demand. For video,
test native seeking first. Any persistent posters, edited previews or
playback copies would need separate approval and storage on the NAS.
Key saved renditions by source digest, edit version and processing
settings. Apply orientation once. Replace stale previews after an edit.
Record which decoder or embedded image produced the preview.[^settings]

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

**Immich NAS trial paused.** With owner approval, two empty shares were created
on `/volume3` and both trial accounts were left disabled. The owner accepted
inherited access to other resources. Existing permissions stayed unchanged.
The owner confirmed [no existing backup or snapshot coverage](immich/README.md#backup-and-snapshot-choices)
for the new shares or any automatic trial home directories on `/volume1`.

**Enabling accounts and removing trial shares are on hold.** Both require a fresh
administrator sign-in and [explicit owner approval of the rollback plan](immich/README.md#accounts-and-rollback),
including how to disable accounts and remove credentials if the session
expires. For any reconsideration of the two-share trial, first resolve
its persistent storage requirements. Verify SMB permissions and quota enforcement before the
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
- **Withstand failure:** interrupt an upload, retry it, drop the SFTP session
  or SMB test mount, deny a request and restore into an empty directory. No lost album
  links, duplicate imports, overwritten files or leaked private content.
  Verify the archive can be used without the organizer or Adobe.

**Today's limit:** Inner Sanctum's [Photos reader](README.md#browse-synology-photos)
shows Synology listings, metadata and previews, including stills for video.
The [File Station reader](README.md#browse-nas-files) handles whole files
up to 32 MiB. [Gather](README.md#add-nas-previews) can preview larger
Canon CR2s. Global indexing, video playback, organization and intake
for the owner's collection remain planned. Neither reader performs a migration.
