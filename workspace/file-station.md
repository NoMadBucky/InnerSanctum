---
type: Reference
title: Synology File Station API
description: Folder browsing, Mac Studio previews in Gather, file transfers and the contract for a separate writer.
tags: [integration, synology, file-station, nas, photography, crud, hawaii]
sources:
  - id: api
    resource: https://global.download.synology.com/download/Document/Software/DeveloperGuide/Package/FileStation/All/enu/Synology_File_Station_API_Guide.pdf
    title: Synology File Station Official API
  - resource: https://kb.synology.com/en-global/DG/DSM_Login_Web_API_Guide/3
  - resource: https://office-suite-api.synology.com/
    title: Synology Drive OpenAPI v1
  - resource: /workspace/file-station.mjs
  - resource: /workspace/canon-stream.mjs
  - resource: /workspace/canon-reader.js
  - resource: /workspace/synology.mjs
  - resource: Owner-approved five-file Canon CR2 viewing and cleanup test over Tailscale, 2026-12-24
  - resource: https://www.rfc-editor.org/rfc/rfc9110.html#section-14.2
  - resource: /workspace/public/photo-gather.js
  - resource: /workspace/public/photos.js
  - resource: /workspace/studio-preview.mjs
  - resource: /workspace/studio-preview.swift
  - resource: /workspace/studio-preview.test.mjs
  - resource: /workspace/synology.test.mjs
  - resource: /workspace/workspace.test.mjs
generated: { by: openai/gpt-6.3-astra, at: "2026-12-24" }
---

# Synology File Station API

Use File Station for files and folders on an existing share. Use
[Synology Photos](synology-photos.md) for albums, media IDs, tags and
library permissions. Creating a shared folder at the DSM administration
level, changing ACLs and granting external links require separate authority.
Inner Sanctum provides a read-only [browser](public/nas.js) at `/#nas`.
The dashboard also uses File Station for [Mac Studio previews in Gather](#mac-studio-previews-in-gather).

For a [media archive](media-archive.md#nas-folder-ownership), keep each
uploader in its own inbox. Verify the native RAW, JPEG, motion file and
sidecars independently before publishing selected copies. Compare
[Synology Drive v1](media-archive.md#synology-drive) for versioned folders
and mobile backup. Its separate REST contract warns that a failed thumbnail
generation can return original bytes. Never use that route as a preview
permission boundary.

## What was verified

On 2026-12-22 the owner's NAS advertised `SYNO.FileStation.List`,
`Download`, `Search`, `CreateFolder`, `Rename` and `Delete` through v2,
`Upload` v2–3 and `CheckPermission`, `CopyMove`, `Sharing` and `Thumb`
through v3. Discovery reported `entry.cgi` and JSON parameter formatting.
Authenticated `List.list_share` v2 and `List.list` v2 returned shared
folders and child names over Tailscale. A bounded follow-up checked names
in one share. DSM confirmed both test logouts. No file body, archive or
library database was read. The owner's counts belong in Personal.

On 2026-12-24 an [isolated Gather test](global-photos.md#canon-cr2-on-synology)
displayed five public CR2s from Synology. The separate operator used a
private DSM window to create one directory, upload without overwrite,
read back and verify the copies, serve restricted reads and remove the
verified copies and empty directory. DSM confirmed sign-out. The dashboard
has no writer. Its normal DSM account was unused. Rename, replacement,
copy, move and sharing remain documentation only.[^api]

[^api]: [Synology File Station Official API](https://global.download.synology.com/download/Document/Software/DeveloperGuide/Package/FileStation/All/enu/Synology_File_Station_API_Guide.pdf), especially pp. 23–39 and 65–94.

## Mac Studio previews in Gather

In the signed-in dashboard, [Gather photos](README.md#gather-photos)
(`/#photos=gather`) offers **NAS files · Mac Studio** with a saved DSM
root. It works independently of the Photos index. **Personal** and
**Shared** use existing Synology Photos previews, up to 24 timeline
items per page, including stills for videos. The offline build has
neither NAS option.

On **Create previews**, the Mac uses [bounded reads](#canon-range-requests)
for CR2s marked **Camera JPEG**. Other supported stills require a full read.
Permission to list names alone is insufficient. A new live trial needs
separate approval of the target, reads, verification and rollback.

**Where the 32 MiB limit comes from:** Inner Sanctum buffers the whole
attachment in memory. Its [File Station reader](file-station.mjs) checks
the advertised size and the [DSM client](synology.mjs) bounds the received
bytes. The [Node renderer](studio-preview.mjs) and [Swift worker](studio-preview.swift)
also enforce the input limit. Gather has a separate limit for full-file
hashes. A CR2 preview can fit even when the full original exceeds the
whole-file limit.

1. The [picker](public/photo-gather.js) lists shares and folders in pages
   of 48. Select up to 12 stills on one page. Uncheck all to navigate.
   The view allows 24 Studio items, including render failures, within the
   overall 500-item limit. Listing or checking boxes requests no file bodies.
2. Whole-file rendering requires a nonempty file up to 32 MiB with a known
   modification time outside recognized library and application packages. The extension
   list covers JPEG (`jpg`, `jpeg`, `jpe`, `jfif`), PNG, GIF, WebP, TIF/TIFF,
   HEIC/HEIF/HIF, AVIF, DNG, CR2, CR3, NEF, ARW, RAF, ORF and RW2.
   Videos and sidecars are ineligible.
3. **Create previews** sends one `/nas` `render` or `camera` request per
   checked file. The [reader](file-station.mjs) accepts the tab's listing
   handle, rechecks the path, size and modification time with `List.getinfo`
   and requests a `Download.download` attachment. Local filenames,
   saved inventories and Photos IDs cannot select a NAS path. Downloads
   and whole-file renders run alone per DSM connection.
4. The [Mac](studio-preview.mjs) pipes the bytes to a [Swift ImageIO worker](studio-preview.swift)
   with a 25-second timeout. It needs macOS 14.2+, Swift, the macOS SDK and
   an installed decoder. Source limits are 32,768 pixels per edge and
   100 megapixels. The worker renders the primary image, applies orientation
   and flattens transparency on white. The tab receives a fresh sRGB JPEG
   (up to 2,048 pixels on the long edge and 4 MiB) with embedded metadata
   stripped. Dimensions, orientation, capture time and offset, camera and
   lens can arrive separately. A decode failure leaves an unavailable tile.
   The render response never falls back to the original.

A preview may use an embedded image. It cannot prove a full RAW decode,
file integrity or backup status. Leaving Gather clears NAS previews. They
stay out of local matching, saved inventories and Chat. In the separate
[NAS browser](README.md#browse-nas-files), selecting an eligible file
delivers its bytes to the tab and **Save a copy** can persist them.

[DSM fixtures](synology.test.mjs) and [browser tests](workspace.test.mjs)
cover selection, stale handles, denials, cancellation and response contents.
[Renderer tests](studio-preview.test.mjs) use synthetic JPEG, PNG and HEIC
data. The live evidence remains limited to the [checks above](#what-was-verified).

### Canon range requests

A regular `.CR2` larger than 4 KiB and smaller
than 4 GiB with a known modification time outside excluded packages gets
the **Camera JPEG** option. It takes precedence over whole-file rendering.
The browser sends only the connection, listing ID, `action: "camera"`
and `kind: "tile"` or `"preview"` through the authenticated `/nas` route.
The [Mac](canon-stream.mjs) sets the byte range. **Never** use offsets,
paths, URLs or API methods supplied by the tab.

- A CR2-only batch loads up to two tiles together. Mixed batches stay
  sequential. An inspection has priority and runs alone. For a tile, try
  the first 80 KiB. If a valid directory requires more, allow one adjacent
  range after the first complete 206 response, up to 640 KiB in total.
- Opening requests a fresh prefix through the end of the main JPEG.
  Only a length hint stays with the in-memory listing handle. Without a
  hint the upper bound is 12.5 MiB. Both requests stop short of the file
  size. The [CR2 reader](canon-reader.js) validates offsets and lengths
  again and cancels the stream before decoding. A missing tile can still
  have a working inspection. Never retry with a full download.
- Recheck the handle and file metadata before reading and after rendering.
  Reject changed names, paths, sizes, modification times or access. Same-size
  replacements within a timestamp interval can escape detection. The two
  metadata reads cannot give an atomic snapshot or verify file integrity.
- The tab receives a metadata-stripped JPEG and limited details for each
  tile, then a JPEG alone on inspection. It reuses the active and pinned
  images during comparison. Zoom drops the pin. Close releases the
  inspections. Leaving Gather or losing access clears the NAS selections.

**Observed DSM behavior.** The official v2 API documents GET with `path`
and `mode`. [HTTP Range](https://www.rfc-editor.org/rfc/rfc9110.html#section-14.2)
is defined for GET. On this installation, both GET and the existing
form POST returned the requested 4,096 bytes at offset 45,616. The
responses were HTTP 206, unencoded `application/octet-stream` attachments,
with the expected `Content-Range`, `Content-Length` and bytes. All 25
additional POST [ranges](global-photos.md#which-ranges-to-request) matched.
This behavior may depend on DSM and any intermediary.

The [client](synology.mjs) accepts 206 only with an exact range, total and
length. If DSM ignores the initial Range and returns 200, require the
original length, no `Content-Range` and an unencoded attachment. Consume
only the needed prefix and cancel. A 200 can transfer extra bytes through
read-ahead; it never counts as confirmed range support. Reject a 200 for
a continuation. Only simulated responses exercised these 200 cases.
For DSM errors accept a JSON envelope of at most 4 KiB without attachment
or range headers. HTTP 403 and DSM missing-file code 408 clear the NAS
selection even when the other frame in a comparison fails first.

**Native thumbnails.** `Thumb.get` v2 at `medium` returned five decodable
840 × 560 images of 1,411,254 bytes each. A coarse pixel comparison
ranked the corresponding camera thumbnail closest in each case, with
near ties on similar shots. A repeated response advertised `image/jpeg`
but its signature was BMP. The `large` probe advertised 5,644,854 bytes
and was cancelled at the 4 MiB safeguard. Prefer the embedded thumbnail:
the five 80 KiB reads together took 409,600 file bytes. Never rely on
the advertised image type alone.

## Establish the session

1. Pin an approved DSM origin. Prefer trusted HTTPS. For the specific
   approved HTTP exception, verify the Tailscale peer first. Refuse
   redirects. Discover `SYNO.API.Auth,SYNO.FileStation.` via
   `SYNO.API.Info` v1 `query` at `/webapi/entry.cgi`. Check the returned
   path and version range. Discovery establishes neither method support
   nor the account's permissions.
2. Use a named application session with
   [DSM authentication](synology-photos.md#protocol). Keep the session ID,
   trusted-device ID, password and anti-CSRF token on the server. Only the
   reader shares a connection across Photos and File Station. A writer
   should use its own login with rights limited to its export folder.
3. Send fixed `api`, `method`, `version` form fields. At this endpoint
   encode each ordinary File Station argument as a JSON value within
   the POST form. For instance, `folder_path` is `"/Trip"` including the
   quotes, `additional` is `["size","time"]`, and `offset` is `0`.
   Multipart uploads have their own encoding. Never build URLs with
   credentials or accept raw provider methods or arbitrary paths.
4. Check both HTTP status and the DSM `success` envelope, including any
   item errors. Distinguish method unavailable (103), insufficient rights
   (105 or 407), expired sessions (106, 107 or 119) and missing paths
   (408). Downloads on success return bytes. On failure show a safe error
   without exposing server diagnostics. End the named session in cleanup.

## Create, read, update and delete

Prefix each family with `SYNO.FileStation.`. The example paths below
describe an isolated test share. Check rights on the source **and**
destination. A successful permission check does not reserve a name.

| Intent | Method and version | Request and verification |
| --- | --- | --- |
| List shares | `List.list_share` v2 | Page with `offset`, `limit`, `onlywritable=false`. Read `shares`, `total` and `offset`. A listed share can still deny a child operation. |
| Browse a folder | `List.list` v2 | Pass its `folder_path`, `additional=["size","time","mount_point_type"]`, name ordering and optional `pattern` such as `*.jpg,*.dng`. Page `files` until exhausted; refresh if the directory changes. |
| Inspect one file | `List.getinfo` v2 | `path=["/Trip/a.jpg"]`, `additional=["size","time"]`. Check exact identity, `isdir`, size and `time.mtime` in seconds. Request `perm` only if needed. |
| Retrieve | `Download.download` v2 | `path=["/Trip/a.jpg"]`, `mode="download"`. Require one regular file, an attachment and matching length. Multiple files or folders may produce a ZIP. `Thumb.get` is only a preview. |
| Check creation | `CheckPermission.write` v3 | `path="/Trip"`, `filename="day-1"`, `create_only=true`. Treat the actual write result as authoritative. |
| Create a folder | `CreateFolder.create` v2 | `folder_path=["/Trip"]`, `name=["day-1"]`, `force_parent=false`. Pair each parent with one new basename and verify `folders` by listing the parent. |
| Create a file | `Upload.upload` v2 | POST multipart form fields `api`, `method`, `version`, `path` (destination directory), `create_parents=false`, then binary `file` with a basename **last**. Omit `overwrite` to fail on collision. Read back the result and compare bytes. |
| Replace contents | `Upload.upload` v2 or v3 | Prefer a new versioned name. For approved replacement only, v2 `overwrite=true` replaces and `false` skips; v3 uses `overwrite` or `skip` strings. Optional upload `mtime` is in milliseconds. Verify the actual version and content after a skip. |
| Rename | `Rename.rename` v2 | Pair `path=["/Trip/a.jpg"]` with `name=["b.jpg"]`. Read the new path, verify the old path and update references. |
| Copy or move | `CopyMove.start` v3 | `path=["/Trip/b.jpg"]`, `dest_folder_path="/Trip/day-1"`, `remove_src=false` to copy or `true` to move. Omit `overwrite` to surface conflicts. Check `status` by `taskid`; verify both locations. |
| Delete | `Delete.delete` v2 or `Delete.start` v2 | Use a one-element `path` array, explicitly `recursive=false`. The documented default is recursive. The blocking call waits; the background call returns `taskid` for `status`. Confirm absence and restore a disposable copy. |

`Search.start` creates temporary server state. A separate client must
page `Search.list`, `stop` a canceled job and `clean` its results. The
dashboard uses `List.list` folder filters only. For copy, move and delete,
bound progress checks, inspect final errors and verify effects after
`stop`. Stopping work cannot undo a completed step.

## Implementation and safety checks

- The [reader](file-station.mjs) accepts a tab-specific handle from the
  previous listing. It checks the parent and basename, skips hidden and
  selected sensitive names and advertised mounts or links, and rechecks
  file metadata before requesting a bounded range or a whole attachment
  up to 32 MiB. A stale handle requires a fresh listing. These filters
  cannot identify all
  confidential files or prevent a same-size, same-time replacement.
  Restrict the DSM account and shares accordingly.
- For a separate writer, allowlist a dedicated subtree and accepted
  basenames. Reject traversal, alternate mounts, links, collisions and
  uncertain paths. Require explicit target, audience, operation, prior
  version, verification and recovery plan for destructive actions.
- Use an operation ID, intended path, size and content digest in a private
  manifest. On timeout reconcile before retrying. Upload a uniquely named
  copy, verify it, then publish the reference. Avoid assuming an atomic
  transaction across names, folders, database rows and Photos indexing.
  Preserve previous versions until an independent restore passes. Never
  assume recycle-bin or snapshot coverage.
- Rehearse with disposable data: no-access and read-only accounts, Unicode
  and comma names, collisions, permission changes, interrupted uploads,
  duplicate retries, concurrent edits, nonempty directories and recovery.
  [Reader fixtures](synology.test.mjs) exercise the fixed read surface.

For a [Hawaii trip export](synology-photos.md#hawaii-trip-app), keep the
family album's own item ID and sender. Copy only owner-selected, processed
media into a dedicated trip folder. Track NAS path, digest and export
state separately from Photos album membership and any
[Space record](atproto-spaces.md#hawaii-trip-app). Removing a family post
must preserve the owner's original. Never hand clients a DSM session.
