---
type: Reference
title: Synology Photos API
description: Media, albums, sharing roles, read tests and candidate write methods.
tags: [integration, synology, photos, nas, hawaii]
sources:
  - resource: /workspace/synology.mjs
  - resource: /workspace/synology.test.mjs
  - resource: https://kb.synology.com/DG/DSM_Login_Web_API_Guide/2
  - resource: https://kb.synology.com/en-global/DSM/help/SynologyPhotos/managing_photos?version=7
  - resource: https://kb.synology.com/en-global/DSM/help/SynologyPhotos/sharing?version=7
  - resource: https://kb.synology.com/en-global/DSM/tutorial/How_do_I_continue_my_mobile_backup_tasks_after_upgrading_to_Synology_Photos
  - resource: https://github.com/zeichensatz/SynologyPhotosAPI/tree/master/API
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Synology Photos: API findings and reuse

Inner Sanctum reads the library available to the connected DSM account. That
includes personal media, owned albums, albums shared with the account and
permitted Shared Space content. Synology enforces the account's permissions.
The dashboard has no API for changing media, metadata, albums or sharing.
See the [global photos plan](global-photos.md) for the whole collection,
including [format and playback tests](global-photos.md#photos-and-video-playback).
The [archive comparison](media-archive.md) covers NAS originals, direct
uploads, other organizers and [remote family access](media-archive.md#remote-family-access).

## Evidence and scope

On 2026-12-22 the saved NAS answered a targeted `SYNO.API.Info` query over
Tailscale. It advertised `SYNO.API.Auth` versions 1–7 and **73 Photos API
names**: 46 under `SYNO.Foto` and 27 under `SYNO.FotoTeam`. All returned
`entry.cgi`, minimum version 1 and JSON parameter formatting for Photos.
These are API families. Each family can implement several methods. A name
and version range establish neither a particular method's behavior nor
the signed-in account's rights.

| API suffix | Highest version, Foto | Highest version, FotoTeam |
| --- | ---: | ---: |
| `Browse.Item`, `Browse.Diff`, `Search.Search` | 7 | 7 |
| `Browse.Timeline`, `Browse.RecentlyAdded` | 6 | 6 |
| `Search.Filter` | 4 | 4 |
| `Browse.Person`, `Browse.Unit` | 3 | 3 |
| `Browse.Folder`, `Browse.Concept`, `Browse.GeneralTag` | 2 | 2 |
| `Browse.SimilarItem`, `Browse.SimilarTimeline` | 2 | 2 |
| `Browse.Geocoding`, `Browse.Similar` | 1 | 1 |
| `Thumbnail`, `Streaming`, `Download` | 2 | 2 |
| `Upload.Item`, `Upload.ConvertedFile`, `Upload.Face` | 8, 5, 1 | 8, 5, 1 |
| `BackgroundTask.File`, `BackgroundTask.Info`, `Sharing.Passphrase` | 1 | 1 |
| `Browse.Album`, `Browse.NormalAlbum`, `Browse.ConditionAlbum` | 5, 4, 4 | — |
| `Browse.Category`, `Favorite`, `Sharing.Misc` | 4, 2, 2 | — |
| `PhotoRequest`, `Upload.PhotoRequestItem` | 1, 3 | — |
| `Sharing.FolderPermission`, `Sharing.FolderBatchPermission` | — | 1 |

The table covers the families most relevant to a library or trip album.
The NAS also advertises package settings, indexing and administration.
Those functions are outside the media reader.

### Authenticated read tests

The owner authorized a one-time discovery and a returning sign-in test
over Tailscale on 2026-12-22. DSM issued a trusted-device ID and accepted
the returning sign-in without an OTP. DSM confirmed logout after each
session. The tests retained no library contents or session tokens. The
only persistent authorization change was the requested device trust.
The private [Mac settings](README.md#dsm-sign-in-on-the-mac) contain the
credentials. This reference omits addresses, account names and media data.

| Method and version | Parameters used | Result |
| --- | --- | --- |
| `Browse.Item.list` v7, `count` v1 | `offset`, `limit`, `sort_by="takentime"`, `sort_direction="desc"` | Both spaces returned media, counts and a second page |
| `Browse.Folder.list` v1, `Browse.Item.list` v7 | `id=0` at root, `id` for children, `folder_id` for contents | Both returned root folders; a personal folder returned subfolders and a shared folder returned media |
| `Search.Search.list_item` v7, `Search.Filter.list` v4 | `keyword` for search; no parameters for filters | Both returned matches and filter definitions |
| `Browse.Geocoding.list` v1 | `geocoding_id` on `Browse.Item.list` | Both returned places and matching items |
| `Browse.Person.list`, `Browse.Concept.list` v1 | `person_id` or `concept_id` on `Browse.Item.list` | Shared Space returned groups and matching items; personal lists were empty |
| `Browse.GeneralTag.list` v1, `Browse.RecentlyAdded.list` v6 | `offset`, `limit` | Both spaces returned empty lists; tag contents remain unverified |
| `Browse.Album.list`, `count`, `Sharing.Misc.list_shared_with_me_album` v2 | Personal namespace; page parameters on lists | Both album lists were empty. Membership, share context and previews inside albums have fixture coverage only |
| `Browse.Item.get`, `get_exif` v7 | `id` as an array | Both returned item and EXIF responses. The samples yielded no recognized camera fields in the reader |
| `Thumbnail.get` v2 | `type="unit"`, `id`, `cache_key`, `size="sm"` or `"xl"` | JPEG previews in both sizes from both spaces |
| `Favorite.list` v1, `Search.Search.list_album` v7 | Personal namespace; page parameters and a keyword for album search | DSM returned 103 (method unavailable). The reader omits these calls |

The [dashboard](public/photos.js) displays 24 entries per list and asks for
one extra to detect the next page. Its timeline uses the date-sorted item
list. The separate `Browse.Timeline.get` operation was not exercised. Video
streaming and original-file downloads were also outside the test. The
thumbnail and EXIF routes operate on references returned to the current tab.
These references, share keys and DSM session tokens stay out of URLs.

The Home card uses up to three items from each timeline, ordered by capture
time. This also works when **Recently added** is empty. Only reference IDs,
thumbnail availability and counts are needed on Home. The card and its
automatic sign-in behavior were tested with simulated libraries. See
[DSM session controls](README.md#dsm-sign-in-on-the-mac).

### Three ways to see shared material

- **Personal Space** is the connected user's `/home/Photos`. A new DSM
  account gets its own library. It won't inherit another user's albums.
- **Shared Space** is the `/photo` folder tree. `SYNO.FotoTeam` serves it.
  Custom access can allow specific folders. Synology reserves Shared Space
  timeline, search and filters for Full Access, which also grants management
  rights. A denied timeline can coexist with readable folders.
- **Shared with me** lists album invitations under `SYNO.Foto.Sharing.Misc`.
  A shared album can reference media from different folders. Keep its sharing
  context for subsequent requests. A Viewer may see a preview without being
  allowed to download the original. Treat sharing passphrases like credentials.

Synology Photos applies its own permissions. [File Station](file-station.md)
controls access to paths separately. Never use File Station to work around
a Photos denial. A Photos timeline alone cannot establish that a
[Lightroom library](lightroom.md) is backed up.

For family viewing, start with a private manual album of selected copies
and named Viewers. Keep original intake separate. Synology warns that
[mobile backup](https://kb.synology.com/en-global/DSM/tutorial/How_do_I_continue_my_mobile_backup_tasks_after_upgrading_to_Synology_Photos)
can save only the edited version. A [Photo Request](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/sharing?version=7)
accepts anyone with the link, drops original metadata and can convert
iOS HEIC to JPEG. Check each resource through a separately authorized
[transfer and restore test](media-archive.md#recovery-and-pilot).

## Protocol

Use the [DSM Login Web API guide](https://kb.synology.com/DG/DSM_Login_Web_API_Guide/2)
for discovery and session management. Query `/webapi/entry.cgi` with
`api=SYNO.API.Info`, `version=1`, `method=query` and
`query=SYNO.API.Auth,SYNO.Foto.,SYNO.FotoTeam.`. Check the expected path
and version range before using a particular method. Recheck after upgrades.

Use [`SYNO.API.Auth` v6](https://kb.synology.com/en-global/DG/DSM_Login_Web_API_Guide/3)
with `login` and `logout` for a named application session. Send form POSTs
with `account`, `passwd`, `session`, `format=sid` and `enable_syno_token=yes`.
Provide `otp_code` when DSM requires it. With explicit owner consent,
`enable_device_token=yes` and `device_name` can return `did`. A returning
login uses `device_name` and `device_id`. The dashboard can use an existing
device ID; only the separate Mac setup requested a new one. Send the session
ID in the `id` cookie and the returned `synotoken` in `X-SYNO-TOKEN` from
the server. End that session using the same name. Keep credentials out
of URLs, logs and command arguments. Use a private connection to the exact
NAS, with trusted HTTPS where available. The existing HTTP shortcut uses a
specific Tailscale peer and port; Tailscale encrypts the peer connection
but HTTP provides no TLS identity check.

For Photos requests, encode each method parameter as a JSON value inside
the form body. For example, `sort_by` is `"takentime"`, `limit` is a number
and `additional` can be `["thumbnail","resolution"]`. Login fields use
regular form strings. Inspect `success` and `error.code` even on HTTP 200.
Distinguish an empty list from denied access, an expired session and an
unsupported method. Use `offset` and `limit` to page results. Never treat
a single page as a full-library count.

## Create, read, update and delete reference

These are **candidates for other projects**. The method names come from
[community API definitions](https://github.com/zeichensatz/SynologyPhotosAPI/tree/master/API),
the [Python Photos client](https://github.com/N4S4/synology-api/blob/master/synology_api/photos.py)
and the [Rust album client](https://github.com/Caleb9/syno-photos-util/blob/main/src/commands/api_client.rs).
Synology's [developer catalog](https://www.synology.com/en-us/support/developer)
documents DSM login and File Station. I found no equivalent supported
public contract for Photos. Treat the write methods below as unverified
on this installation. No mutation was tested against the owner's library.

Prefix the following families with `SYNO.Foto.` or use `SYNO.FotoTeam.`
where the inventory above supports it. A dash means no independent
operation was established.

| Resource | Create | Read | Update | Delete or remove |
| --- | --- | --- | --- | --- |
| Photo or video | `Upload.Item.upload`, `upload_to_folder`, `Browse.Item.copy` | `Browse.Item.list`, `get`, `count`, `get_exif`, `get_tag` | `Browse.Item.set`, `rename`, `move`, `set_favorite` | `Browse.Item.delete` removes media |
| Folder | `Browse.Folder.create`, `copy` | `list`, `get`, `count`, `list_parents` | `rename`, `move`, `set_order` | `delete` can affect contained media |
| Manual album | `Browse.NormalAlbum.create`, `copy` | `Browse.Album.list`, `count`, `get` | `Browse.Album.set_name`, `set_cover`, `set_order` | `Browse.Album.delete` deletes the album |
| Album membership | `Browse.NormalAlbum.add_item` | `Browse.Item.list` with `album_id` | Add or remove members | `Browse.NormalAlbum.delete_item` removes membership |
| Conditional album | `Browse.ConditionAlbum.create` | `list`, `get`, `count`, `peek_item_count` | `set_condition` | `Browse.Album.delete` |
| Tags | `Browse.GeneralTag.create` | `Browse.GeneralTag.list`, `get`, `Browse.Item.get_tag` | `Browse.Item.add_tag` | `Browse.Item.remove_tag` detaches the tag |
| People | Recognition by Photos | `Browse.Person.list`, `get`, `list_face` | `set`, `merge`, `separate`, `show`, `set_cover` | `delete_face` affects recognition |
| Sharing | `Sharing.Passphrase.set_shared` | `get`, `get_permission`, `Sharing.Misc.list_shared_with_me_album` | `Sharing.Passphrase.update` | Verify revocation semantics on a test share |
| Previews and originals | — | `Thumbnail.get`, `Streaming.streaming`, `Download.download` | — | — |
| Search and discovery | — | `Search.Search.list_item`, `list_album`, `suggest`, `Search.Filter.list`, `Browse.Timeline.get`, `Browse.Diff.get` | — | — |

### Write parameters and permissions to confirm

The following shapes come from community clients. The inventory above
gives the NAS version ceilings. Method availability varies within those
ranges, as the two rejected read methods illustrate.

| Operation | Candidate request | Required authority to check |
| --- | --- | --- |
| Create a manual album | `Browse.NormalAlbum.create` v1: `name`, `item` array of media IDs | Permission to create an album and include each source item |
| Rename or delete an album | `Browse.Album.set_name` v1: `id`, `name`; `delete`: `id` array | Album owner or applicable album management role |
| Change rules | `Browse.ConditionAlbum.set_condition`: `id`, `condition` object | Owner; verify the scope of newly matched items |
| Change item details | `Browse.Item.set`: `id` array, `description` or `rating`; `set_favorite`: `id` array, `favorite` | Editing rights in the source space; verify which fields belong to the individual user |
| Delete underlying media | `Browse.Item.delete`: `id` array | Source deletion permission, independent of album curation |
| Share a collection | `Sharing.Passphrase.set_shared`: `policy`, `album_id` or folder target, `enabled`, `expiration`; `update`: `passphrase`, `permission`, `expiration` | Sharing rights and permission to assign the chosen roles |

For uploads, verify the multipart field name, target folder, collision
policy, time handling and returned item identity on the deployed package.
For `add_item` and `delete_item`, confirm the exact album and item array
keys on that version. The method inventory alone does not settle those
payloads. Test as the owner, a contributor and a viewer, including loss of
access between selection and submission. An upload-capable album can have
different rights from its source folder.

### What a separate writer would need to verify

1. **Create.** Upload a disposable file to a dedicated destination. Verify
   the resulting item and any indexing delay. A normal album references
   items; adding to one does not itself upload a file. Confirm whether
   `Browse.NormalAlbum.create` requires an initial `item` array.
2. **Read.** Retain the server, space, album and item identities separately.
   Check `thumbnail.unit_id` and the current `cache_key` before requesting a
   preview. Exercise a video, a Live Photo, a conditional album and a
   shared album with Viewer access. Test retraction by the owner.
3. **Update.** Verify title, cover, rating, description, tag and membership
   changes by reading them back. Confirm whether metadata also changes the
   file. Conditional albums include future matches automatically. Record
   the prior condition before editing it.
4. **Delete.** Test removing one membership, deleting the album and
   deleting an isolated file as three distinct actions. Check another
   album's reference and the original after each. Verify recovery on a
   disposable copy before promising undo. Folder deletion, recognition
   merges and permission changes need their own recovery checks.
5. **Failure handling.** For background work, inspect
   `BackgroundTask.Info.get_status` and `get_error_detail`. After a timeout
   reconcile the destination before retrying. Use stable client operation
   IDs to prevent duplicate uploads and orphaned files.

## Hawaii trip app

The [Family Nest album contract](../experiments/family-nest/identity/README.md#family-album)
already has explicit sharing, sender and administrator removal, resumable
parts, server-side media conversion and recovery. Keep that contract if
Synology becomes a source or destination. The trip stores processed copies;
see [the Hawaii assessment](media-archive.md#family-nest-and-hawaii) for
tested limits and a separate route for contributing originals.

- **Browse:** let the owner choose media in a private picker. Show the
  intended audience before sharing a selection. Never give family clients
  the owner's DSM session, library index or share credentials.
- **Import:** send selected media through the existing size checks and
  metadata stripping. Preserve the existing album UUID and sender. A
  Synology thumbnail alone is insufficient when the family needs a video.
- **Publish back:** a separate, explicitly enabled writer could upload a
  processed copy to a trip folder, then add its returned item to a manual
  trip album. Keep a mapping from the family item UUID to the destination
  item, album, ownership and completion state. Reconcile if the second
  step fails. Test Photo Request for contributions separately.
- **Remove:** apply the trip's sender/admin check. Remove the family copy
  and any managed membership according to the selected policy. Preserve
  an owner's original. Any deletion of a separately exported file needs
  explicit ownership and retention rules.

No change to the trip service, iPhone client or deployed album is part of
this exploration.

## Synology permission references

- [Photo sources and folder permissions](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/photos_desc?version=7)
- [Shared Space timeline and search](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/managing_photos?version=7)
- [Manual and conditional albums](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/managing_albums?version=7)
- [Album and folder sharing roles](https://kb.synology.com/en-global/DSM/help/SynologyPhotos/sharing?version=7)
