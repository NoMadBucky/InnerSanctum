---
type: Playbook
title: Immich on the Mac Studio · paused trial
description: Public media results, storage requirements and safeguards for the paused Immich rehearsal.
tags: [photography, video, synology, immich, lightcraft, docker, lima, recovery]
sources:
  - resource: Owner's Synology, Mac Studio, Lima and Docker Compose decisions, 2026-12-23
  - resource: Owner's requirement for temporary Studio use only, 2026-12-23
  - resource: Isolated Mac Studio pilot with public media on guest-local ext4 storage, 2026-12-23
  - resource: Guest-only Samba and CIFS rehearsal, DSM preflight and owner-approved trial provisioning, 2026-12-23
  - resource: Offline review of saved trial status, sign-out and Resource Monitor checks, 2026-12-23
  - resource: Approved DSM trial account and Resource Monitor checks, 2026-12-24
  - resource: /workspace/immich/trial-state.mjs
  - resource: /workspace/immich/trial-state.test.mjs
  - resource: https://kb.synology.com/en-global/DSM/help/DSM/ResourceMonitor/rsrcmonitor_connection?version=7
  - resource: https://kb.synology.com/DSM/tutorial/How_to_manage_ACL_settings_on_your_Synology_NAS
  - resource: https://kb.synology.com/en-us/DSM/help/DSM/StorageManager/volume_create_volume?version=7
  - resource: https://kb.synology.com/en-us/DSM/help/DSM/AdminCenter/file_share_create?version=7
  - resource: https://kb.synology.com/en-us/DSM/help/HyperBackup/data_backup_source?version=7
  - resource: https://kb.synology.com/en-us/DSM/help/SnapshotReplication/snapshots?version=7
  - resource: /workspace/global-photos.md
  - resource: /workspace/photo-inventory.md
  - resource: https://docs.immich.app/install/requirements/
  - resource: https://github.com/immich-app/immich/releases/tag/v4.0.1
  - resource: https://docs.immich.app/guides/custom-locations/
  - resource: https://docs.immich.app/administration/backup-and-restore/
  - resource: https://lima-vm.io/docs/usage/autostart/
  - resource: https://github.com/apple/container/releases/tag/1.8.0
  - resource: https://github.com/apple/container/blob/1.8.0/docs/technical-overview.md
  - resource: https://github.com/apple/container/blob/1.8.0/skills/container/references/docker-migration.md
  - resource: Local Apple container signature, version and CLI help checks, 2026-12-23
generated: { by: openai/gpt-6.3-astra, at: "2026-12-24" }
---

# Immich on the Mac Studio

**Paused trial.** The new photo viewer must work without permanent photo
storage on the Mac Studio. Both Studio configurations considered here
require persistent state. The [Canon viewing test](../global-photos.md#canon-cr2-on-synology)
used Synology File Station and temporary Studio processing. Keep the existing
sources, Synology Photos, Lightroom and Apple Photos intact.

**December 24, 2026:** the [disabled account check](#checking-the-disabled-accounts)
stopped because DSM did not identify every user with an open file.
Both trial accounts remained disabled. No password change was attempted.
The owner set that exercise aside. A separate test with five public CR2s
used the library share without activating either account or starting
Immich. The verified copies and empty test folder were removed.

**December 23, 2026:** the [Studio pilot](#studio-results) ran
Immich on local ext4. The [guest-only SMB rehearsal](#isolated-smb-rehearsal)
passed with Samba on loopback. Both VMs stopped. The [NAS trial](#nas-trial-approval)
paused with two empty shares and both accounts disabled. No NAS shares
were mounted and no media went to the NAS. There is no live Immich route
in the project registry. Persistent startup, personal media, migration and
remote access each require separate approval.

## Why the Studio trial is paused

An [external library](https://docs.immich.app/features/libraries/) can
keep originals in place. The one-share proposal would still have kept
the database, thumbnails, previews and converted video on the Studio.
The two-share templates move generated media to the NAS but still need
a persistent local PostgreSQL database. Do not put its live data directory
on an SMB share. A database dump alone cannot serve a running viewer.

Reconsider Immich only if there is a suitable host for its durable state,
with capacity, maintenance and recovery agreed separately. No NAS server
installation is assumed. The following sections preserve the earlier
design, its tests and the safeguards for the existing trial resources.
Any staging, account changes, mounts or cleanup still require
[approval and rollback](#accounts-and-rollback).

## Storage and processing

**Two-share design in the current templates:**

| Location | Contents | Access |
| --- | --- | --- |
| Synology library | Accepted original photos, videos and companions; a separate `Viewing` tree for versioned LightCraft exports | The viewer has read-only access to these two trees. The approved importer and publisher have separate roles. |
| Synology private archive | Full-quality edited masters, recipes, closed LightCraft catalog copies, presets, portable album records, checksums and transfer history | Outside Immich's mounts. Keep incoming files and incomplete batches out too. |
| Synology service share | Immich `/data`, including thumbnails, larger previews, encoded video, profiles and database dumps | One dedicated writer. Its account has no write access to the library. Exclude this tree from every external library. |
| Studio, native macOS | LightCraft, its active local catalog and the working selection | Copy only the current selection for editing. Close the catalog before backing it up. |
| Studio, local Linux disk | OS, containers, live PostgreSQL database, Valkey queue and server cache | Private guest storage on SSD. Keep it on the guest's ext4 filesystem. |

[Immich requires local database storage](https://docs.immich.app/install/requirements/).
It estimates a typical database at 1–3 GB. The [media directories](https://docs.immich.app/guides/custom-locations/)
can live on the NAS. The Studio reads originals over the network and writes
generated images and videos back there. There is no full Studio mirror.
The Studio and the NAS must both be available for this viewer.

Allow **10–20% of indexed media bytes** on the NAS as a first estimate
for generated files. For example, the 259 GiB of candidate media observed
in one Lightroom area could need another **26–52 GiB** if all were indexed.
That area is only one source. Add edits, dumps, retention, snapshots,
growth and backups separately. Measure actual NAS and guest usage on
the [pilot](#public-media-rehearsal) before sizing the full collection.
Measure grid latency with the NAS over wired Ethernet. Immich keeps both
thumbnail sizes together.

### One photograph from camera to phone

1. [Verify the complete batch](../photo-inventory.md#copy-and-verify-a-batch),
   including the CR2, in-camera JPEG and companions. Preserve paths. Record
   each location under a stable resource ID. Give the viewer only approved
   finished batches. A change to a mount path can break album links.
2. Copy the chosen original to a private Studio working folder and verify
   SHA-256 before opening or relinking. Use LightCraft's local catalog.
   Preserve the recipe, closed library, full-quality master and a versioned
   display export on Synology. Keep the original unchanged.
3. Publish only the reviewed export to `Viewing`. Record its parent ID,
   version, digest and [verified capture offset](#capture-times). Include
   the [approved sidecar](#captions-and-ratings) when needed. After the
   storage checks, scan the affected library manually. Pin that version in
   the viewing album. Test recovering the
   album order and cover from the [portable records](../photo-inventory.md#portable-records).
   Keep LightCraft picks separate from Immich favorites.
4. On the phone, confirm the chosen edit and video playback. Verify an
   original download independently. Immich cannot apply a LightCraft recipe.
   Leave mobile backup, sharing and automatic publishing off. Use a
   separate intake workflow for new originals.

## How the service stays up

**Selected host: Docker Compose inside one persistent ARM64 Linux VM.** The
[Lima template](studio.yaml) uses Apple's virtualization framework, Ubuntu
24.04 LTS, four CPUs, 8 GiB memory and a 24 GiB pilot disk. The Studio
reported 24 cores, 192 GiB memory and about 143 GiB free on the internal
volume on December 23. Recheck space and memory pressure first. Reserve
100 GiB free for macOS and existing work during the pilot; budget for
image downloads, updates and guest growth in addition to the disk.

| Method | Operating trade-off |
| --- | --- |
| Dedicated Lima guest | Selected. Immich recommends [Docker Compose](https://docs.immich.app/install/docker-compose/) on Linux and supports full VMs. Docker, mounts, restart policy and updates belong to this guest. Allow for Linux patching and CPU-based video conversion. |
| [Apple `container`](#apple-container) | Can run the ARM64 images independently of Docker Desktop. Apple isolates each service in its own VM. Direct use requires separate supervision and storage checks. |
| Existing Docker Desktop | Fewer initial steps. Shares resources, restarts and upgrades with other services; its [normal startup](https://docs.docker.com/desktop/settings-and-maintenance/settings/) is at sign-in. Leave it and Unsloth running independently. |
| Native macOS services | Good fit for LightCraft. Running Immich's server, job queue, codecs and database individually would require maintaining a separate deployment method. |

The [stack](stack.yaml) pins the [v4.0.1 release](https://github.com/immich-app/immich/releases/tag/v4.0.1)
server, PostgreSQL 19 with VectorChord 1.5.0 and Valkey by image index
digest. No machine-learning container. The [settings](settings.json)
turn off automatic external scans, watching, scheduled integrity jobs,
face import, ML, maps and reverse geocoding. Run checks explicitly after
verifying storage. Retain Immich's [startup folder checks](https://docs.immich.app/administration/system-integrity/).
The Studio's native editor can use Metal. Budget CPU time for the guest;
assume no Apple GPU acceleration for [Immich video](https://docs.immich.app/features/hardware-transcoding/).

The guest can run without an open terminal. Start it manually for the
pilot. After separate approval, [Lima autostart](https://lima-vm.io/docs/usage/autostart/)
can run it at login or as a system LaunchDaemon at boot. Prefer boot
for the persistent viewer once tested. Keep FileVault enabled; a cold
restart may require someone to unlock the Mac. A sleeping Studio cannot
serve the library. Verify startup, logout, sleep, recovery after power loss
and [boot-time network performance](https://github.com/lima-vm/lima/issues/6041).
Container restart flags alone cannot start a Mac or verify NAS mounts.

### Apple container

The Studio already has Apple's signed `container` **1.7.1**. The version
and help checks required no service start. The review also covers
[1.8.0](https://github.com/apple/container/releases/tag/1.8.0) from December 15,
which includes security fixes and enables ordered journaling for newly
created named volumes by default. Review upgrades separately.

**Direct use.** Immich, PostgreSQL and Valkey would run in three
[lightweight VMs](https://github.com/apple/container/blob/1.8.0/docs/technical-overview.md).
There is a [community report of Immich working](https://github.com/immich-app/immich/discussions/25726#discussioncomment-15725906)
with a startup script. Apple's [migration guide](https://github.com/apple/container/blob/1.8.0/skills/container/references/docker-migration.md)
documents no built-in Compose or restart policy. Its [service manager](https://github.com/apple/container/blob/1.8.0/Sources/ContainerPlugin/ServiceManager.swift)
supports system and user sessions, and a [custom boot service](https://github.com/apple/container/issues/2142#issuecomment-6842363091)
has worked in a community test. The runtime [reloads retained containers as stopped](https://github.com/apple/container/blob/1.8.0/Sources/Services/ContainerAPIService/Server/Containers/ContainersService.swift#L92-L164).
We would need to manage startup, service discovery on a [private network](https://github.com/apple/container/blob/1.8.0/docs/networking.md),
dependency health checks and coordinated shutdown. Stock Immich has no
documented Metal or VideoToolbox acceleration on either runtime.

For this option PostgreSQL would need a bounded local [ext4 named volume](https://github.com/apple/container/blob/1.8.0/docs/volumes.md).
The usual way to expose Synology would be macOS SMB mounts shared into
the server VM using VirtioFS. [Direct SMB volume support](https://github.com/apple/container/issues/1911)
is still a request. The Linux checker below deliberately rejects forwarded
directories: it cannot see the original SMB mount. Verify the shares on
the Mac and the files inside the container separately before any scan.

**Apple `container machine`** is a second option. It can run a persistent
[Linux environment with systemd](https://github.com/apple/container/blob/1.8.0/docs/container-machine.md).
It would require a trusted image, Docker Engine and Compose inside it,
plus tests of guest SMB, storage persistence and unattended startup.
Disable the default writable home mount (`--home-mount none`) and prevent
[SSH agent forwarding](https://github.com/apple/container/blob/1.8.0/Sources/ContainerCommands/Machine/MachineHelpers.swift#L60-L64)
on every boot. Lima already provides a documented boot service and lets
us keep this access off in the VM template.

Both [Apple named volumes](https://github.com/apple/container/blob/1.8.0/Sources/ContainerResource/Container/Filesystem.swift#L105-L115)
and [Lima VZ disk images](https://github.com/lima-vm/lima/blob/v2.3.1/pkg/driver/vz/vm_darwin.go#L348)
use [best-effort disk synchronization](https://developer.apple.com/documentation/virtualization/vzdiskimagesynchronizationmode/fsync).
Use a UPS and prove database recovery from a separate backup for either host.

## Public media rehearsal

Each step involving a real host requires an agreed target, actions,
verification and rollback. Record the actual names and evidence privately.
Use fresh test locations, individual credentials and public fixtures only.

1. **Studio.** Check the disk reserve, current workloads, virtualization,
   free port and the absence of a conflicting VM. Use a short, private
   Lima home such as `~/.lima-photos` without default or override files.
   Validate the template with Lima 2.3.1. Reserve `studio-photos-pilot`
   for the local trial. Install [Docker Engine and its Compose plugin](https://docs.docker.com/engine/install/ubuntu/)
   in the guest. Require Engine 28 or newer for [loopback publishing](https://docs.docker.com/engine/network/port-publishing/).
   No Mac folders, Docker sockets or SSH agent forwarding. Keep the guest
   daemon's live restore off and use only the guest CLI.
2. **Storage.** For a Studio-only smoke test, simulate the two roots with
   local test folders in a disposable guest. Leave the NAS service units
   off. With [fresh approval](#accounts-and-rollback), use a **fresh** guest and the
   [two test mounts](#nas-mounts-and-startup). Never cover local test data
   with a mount. Do not use personal files in either test.
3. **Fixtures.** The December 23 rehearsal set has 11 public inputs
   (five [5D Mark IV CR2s](../global-photos.md#canon-raw-editor-trial),
   an iPhone 12 Pro DNG, test HEIC, three [WebPs and one MP4](../photo-samples/README.md))
   and five matching LightCraft JPEG edits. Verify the [16 public checksums](public.sha256)
   on read-back, including the CR2s over 32 MiB. The staged files total
   209,179,726 bytes. Keep the manifest outside the viewer. The test
   copies illustrate the layout; several are previews. Preserve and verify
   file times before the first scan. File hashes do not cover these times.
4. **First start.** In the guest, put the reviewed stack, settings,
   [first-run override](first-run.yaml) and checker in `/opt/studio-photos`.
   Supply a fresh, root-only random alphanumeric database secret at
   `/etc/studio-photos/db-password` outside Git, without a trailing newline.
   Create the three local guest directories. Pull only the pinned images.
   Validate the resolved configuration. After the storage checks, use
   `-f stack.yaml -f first-run.yaml` only for initial owner enrollment on
   trusted loopback. Recreate from `-f stack.yaml` alone immediately.
   Confirm `IMMICH_ALLOW_SETUP=false`. Complete the initial password change
   if requested, sign in again and verify the sole administrator, both
   onboarding states and **effective** settings before importing anything.
5. **View.** Check `GET /api/server/ping` for `{"res":"pong"}` and require
   sign-in for private data. Add `/external/originals` and `/external/edits`
   as [external libraries](https://docs.immich.app/features/libraries/) for
   one test owner. Check the container mounts and read a known file from
   each before scanning. Reconcile the 11 inputs and five edits separately
   from visible tile counts. Test thumbnails, search, album order, cover,
   editing round trip, playback, seeking, download hashes and a guest restart.
6. **Roll back.** Stop only the guest's test project and VM. Verify the
   test listener disappears and existing Docker workloads, Unsloth,
    dashboard, NAS sources and network routes are unchanged. Under the
    [approved rollback plan](#accounts-and-rollback), withdraw only the
    trial route, grants and autostart entry if enabled. Preserve failed
    batches and evidence. No volume pruning or source deletion.

**Before accepting a new deployment:** compare the paths listed by the
source, guest and server with the manifest. Check every digest too.
Repeat a manual scan unchanged, then add a test export in a folder with
spaces. Confirm it appears once and prior album memberships survive.
Include a separate test tree with over 300 subfolders before scaling.
There are reports of [external scans failing on Immich 4.0.1](https://github.com/immich-app/immich/issues/34372)
and [incomplete SMB listings in a particular Apple container image](https://github.com/apple/container/issues/1732).
Repeat the Immich scans on the approved DSM shares.
Any mismatch blocks the [personal trial](../global-photos.md#first-trial-and-rollout).

### Studio results

On December 23, 2026 the Mac Studio ran Lima 2.3.1 with an ARM64 Ubuntu
24.04.5 guest, Docker Engine 29.10.2, Compose 5.8.1 and the three pinned
images. Local ext4 directories stood in for both NAS shares. Only Immich
was published, on loopback. Setup was closed after test owner creation.
All 30 specified settings matched the running server. Sign-in was
required for albums and original downloads. Writes from the server to
both external trees failed with a read-only filesystem error.

| Check | Result |
| --- | --- |
| Import | 11 inputs and five edits. The guest, server and downloaded files matched all 16 paths and SHA-256 digests. An unchanged second scan queued zero imports and kept every ID. |
| Viewing | All 16 thumbnails and 16 larger previews decoded. One early tile showed an error. A reload after processing showed the photo. The five CR2s and five edits all appeared in the Canon camera filter. |
| Playback | Chromium played the eight-second 1280 × 720 H.264/AAC clip from the album and sought forward and back. Requests for the first and last bytes returned HTTP 206 with matching data. The stream matched the source. This clip did not require a transcode. |
| Organization | Verified a private five-item album, ascending date order, exact membership, a favorite and the chosen LightCraft cover. The web checks included a 390 px viewport. Physical phone and native app tests remain open. |
| Restart | After adding one version, stopped the stack, shut down the guest and started it manually. Zero project containers started automatically. Rechecked storage and replaced all three containers. All 17 IDs, downloads, previews and album checks passed without a rescan. The guest took 9.5 seconds to start and Compose reported healthy after another 62 seconds in this run. |
| Directory scan | Added 301 test copies of one public JPEG with distinct comment fields, one per numbered folder with spaces. All appeared once. The next scan queued zero imports. All 318 downloads matched by path and SHA-256. These represented 16 fixtures, one additional version and 301 directory tests. |
| Recovery | PostgreSQL 19 used local `19/docker` with checksums and `fsync` on. Restored a 17-item `pg_dump` and later Immich's own 318-item backup into separate empty databases in the same cluster. Verified IDs, paths, dates, favorites, album order, cover and membership. The second comparison included EXIF, captions, ratings and file references. Independent recovery still needs another destination. |

The first 16 files used about 7.7 MiB for thumbnails and previews. The
guest reported about 5.3 GiB used in total, including a 321 MiB database
directory. Measure again with representative videos and a larger library.
Valkey warned that the guest's `vm.overcommit_memory` was zero. Review
its background save requirements and memory limits before persistent use.

**End state.** PostgreSQL shut down cleanly. The VM stopped and Studio
port `12283` closed. The same 21 Docker Desktop container IDs and the
same dashboard and Unsloth listening processes remained. The private
pilot directory occupied about 8.4 GiB including the cache and evidence.
No host autostart, NAS, personal media or routing changes were made.
The NAS checker refused startup without its configuration. The three
systemd units passed dependency and syntax checks with temporary mount
definitions only. They were never enabled.

### Isolated SMB rehearsal

On December 23, 2026 the fresh `studio-photos-nas` Lima guest ran ARM64
Linux `6.8.0-155-generic` on ext4, Docker Engine 29.10.2 and Compose 5.8.1.
The three pinned images were present. No Immich stack containers started.
Samba 4.19.5 ran entirely on guest loopback in private PID, mount and
network namespaces. Both [SMB 3.1.1 sessions](#nas-mounts-and-startup)
were encrypted and used separate accounts.

- **Permissions.** Samba denied each account the other share. A library
  write failed at the server (`EACCES`) even with a writable client mount,
  and at the client (`EROFS`) with `ro`. The service account could not
  write at the share root (`EACCES`). Inside `Immich`, writing a test file,
  `fsync`, read-back in both directions and deletion all succeeded.
- **Contents.** All [16 public SHA-256 digests](public.sha256) matched
  over CIFS and again after recovery. Both directory listings returned
  all 301 numbered subfolders with spaces in their names.
- **Mount identity.** Linux reported a read-only VFS mount over a writable
  CIFS superblock. This is normal. A remount immediately reused both the
  `mountinfo` ID and device number. The revised [checker](check_storage.py)
  detected the replacement using `statx` with `STATX_MNT_ID_UNIQUE`. It
  also rejected a missing share, wrong marker, empty `Originals` and a
  simulated low-space condition.
- **Disconnect.** The external `timeout` returned 124 after 20.02 seconds
  in isolation. Actual NAS timeout behavior and a systemd stop of the
  running stack remain unverified.

Shutdown was clean. No test mounts remained. All 21 Docker Desktop
container IDs, the Tailscale Serve configuration and the listeners for
the dashboard and Unsloth were unchanged.

### Capture times

- **Five undated files.** The test transfer initially gave the copies a
  zero modification time. Immich placed the HEIC, three WebPs and MP4 on
  January 1, 1970. Restoring their file times and rescanning refreshed the
  modification times but left the timeline dates at 1970. Immich can
  [fall back to the earliest file time](https://github.com/immich-app/immich/blob/v4.0.1/server/src/services/metadata.service.ts#L1003-L1070).
  Flag missing dates for review before indexing. Preserve the source and
  confidence of a date even if the viewer shows a precise time.
- **Five Canon pairs.** Each CR2 recorded a `+01:00` offset. The matching
  LightCraft JPEG retained the local clock time and fractional seconds
  but lacked the offset. Immich showed matching local times and stored UTC
  instants one hour apart. A new test version with the verified
  `OffsetTimeOriginal` matched both times and retained identical decoded
  pixels. It appeared once after a manual scan of a folder with spaces.
  Keep parent IDs and offsets in the portable records. Where permitted,
  apply verified offsets to new viewing versions only. Leave the RAW,
  existing edits and privacy exports untouched.

### Captions and ratings

Treat Immich as a viewer for these read-only files. In the Studio test,
`PATCH /api/assets/{id}` returned the new caption and four-star rating.
Its [XMP write](https://docs.immich.app/features/xmp-sidecars/) then failed
against the read-only mount. The queue showed no failures, yet a new read
returned an empty caption and no rating. Favorites and album membership
survived separately.

Keep captions, ratings and tags in the portable records. A separate
publisher can place approved XMP next to a **new viewing copy** using the
full filename plus `.xmp`. Never give the viewer write access to originals.
For the extra test JPEG, adding the sidecar after indexing and scanning
the library left both fields empty. A targeted **Refresh metadata** on
that photo imported the caption and rating. The offset remained correct
and search found the rating. Check the files, metadata and search results
again after processing. Exclude private fields from any shared edition.

## NAS trial approval

The read-only DSM preflight on December 23, 2026 found SMB 3.1.1 encryption
available for negotiation, three healthy Btrfs volumes on SHR and no
explicit grants to the default `users` group on the eight shares checked.
**User Home is enabled:** each new user would get a `home` outside the
two test shares. Both proposed share names and both local usernames were
available. The preflight session signed out without making changes.

With the owner's approval, two empty shares and two disabled accounts
were then created for the public rehearsal. The eight original shares and
the recorded administrator, default and access settings matched the
baseline. No existing accounts, shares, groups, application permissions
or homes were changed. The temporary DSM administrator signed out and the
browser closed. See [Accounts and rollback](#accounts-and-rollback) for
the limits on further work.

### Choosing the test volume

**Both trial shares were created on `/volume3`.**
The owner confirmed availability and [exclusion from existing backups](#backup-and-snapshot-choices)
for this trial. The 318 Studio test downloads totaled about 301 MiB.

| DSM path | Total GiB | Free GiB | Shares at preflight | Use in the trial |
| --- | ---: | ---: | ---: | --- |
| `/volume1` | 4,941 | 3,736 | 5 | Leave room for `homes` and `photo`. Check the effects of account creation here even if the test files go elsewhere. |
| `/volume2` | 4,800 | 4,008 | 2 | Most free space. Outside this trial. |
| `/volume3` | 983 | 980 | 1 | Least occupied at preflight. Keep the existing share untouched. Check both new quotas and cleanup in one place. |

These are rounded-down DSM readings from December 23. Recheck before use.
All three [volumes share one storage pool](https://kb.synology.com/en-us/DSM/help/DSM/StorageManager/volume_create_volume?version=7)
on two disks with one-disk fault tolerance. Splitting shares between
volumes can separate capacity limits and schedules. It gives no independent
copy or protection against loss of the pool. While isolation or retention
is uncertain, keep the trial on the Studio. Leave the pool, existing
shares and protection jobs intact.

The [shared folder quotas](https://kb.synology.com/en-us/DSM/help/DSM/AdminCenter/file_share_create?version=7)
are [recorded below](#accounts-and-rollback). Enforcement remains untested.
Stop with at least 1 GiB unused in the service quota and on its volume.
Check both: SMB may report volume space even when a share is nearly full.
Leave room for snapshots separately.
Keep WriteOnce locks, indexing, sync and the recycle bin off for the trial.
For future shares, review creation-only options such as data checksums
and any scrub impact before creation.
Keep the public fixtures and checksums on the Studio.

### Backup and snapshot choices

The owner confirmed that existing backups, scheduled scripts, snapshots,
replication and sync do **not** cover these two new shares or any automatic
home directories for the trial accounts under `homes` on `/volume1`.
The package check alone could not establish this: none of the 29 installed
IDs matched the tools checked. Leave protection jobs unchanged. Stop if observed coverage
differs. Recheck job selections, external clients, destinations, encryption,
last successful run and retention before choosing permanent storage.

| Policy found | Public rehearsal | Permanent library |
| --- | --- | --- |
| Selected folders only | Prefer shares outside current jobs with no new scheduled backups or snapshots. Recreate fixtures from their verified sources. | Explicitly include the library, private archive and service state, and test restoring them. |
| Whole volume or system | [Hyper Backup automatically includes new shares on a selected volume](https://kb.synology.com/en-us/DSM/help/HyperBackup/data_backup_source?version=7). Choose another volume or approve the retained copies, destination and expiry first. | Check what the job really captures. A NAS job cannot capture the live database or active catalog on the Studio. |
| Ordinary snapshots | Optional if deliberately rehearsing file recovery. Restore a test file to an empty path and compare its hash. Record expiry and storage use. | Fast recovery from mistakes. Take a recovery point before major changes and keep versions according to the loss window. |
| Immutable snapshots or replication | [Protected snapshots can prevent deleting a share](https://kb.synology.com/en-us/DSM/help/SnapshotReplication/snapshots?version=7). Choose a different target or explicitly accept delayed cleanup and record the earliest removal date. | Where supported, consider a 7–14 day lock after measuring storage growth and practicing recovery. Protect the independent copy too. |

Leave existing schedules, permissions and retention intact. If a policy
is unknown or conflicts with cleanup, stop. Even public test data can
include private account records and database dumps. Never purge backup
history to erase a trial.

### Accounts and rollback

**DSM configuration, December 23.** Both accounts were disabled with no
active sessions. Their random passwords were not retained. DSM showed
these permissions; access over SMB remains untested.

| Trial share | Quota | Read-only | No access |
| --- | ---: | --- | --- |
| `StudioPhotosTestLibrary` | 2 GiB | `studiopilotread` | `studiopilotdata` |
| `StudioPhotosTestService` | 5 GiB | `studiopilotdata` | `studiopilotread` |

The owner accepted inherited access to other resources for these trial
accounts. This supersedes the proposed SMB-only restrictions and individual
`homes` denials. Keep existing permissions and User Home unchanged.
The [ACL](https://kb.synology.com/DSM/tutorial/How_to_manage_ACL_settings_on_your_Synology_NAS)
for writing inside the service share's `Immich` directory remains untested.

**Keep both accounts disabled.** Before enabling either account or
cleaning up trial resources, obtain fresh, explicit owner approval for
the exact actions, verification and rollback. The plan must include a
reliable way to disable both accounts and remove trial credentials even
if the administrator session expires. The owner must sign in again as
administrator in a separate local DSM window on the Studio. Keep the
dashboard read-only. The [Canon reader recovery check](../global-photos.md#dsm-recovery-after-sign-out)
concerns one account. It leaves Immich paused. The following two-account
test requires its own approval.

For an approved test, check each encrypted session before loading media
without listing private content. Verify each account is denied the other
trial share. Confirm library writes fail even with a writable client and
the service account cannot write at its share root. Test writing,
syncing, reading back and deleting a file inside `Immich`. Check quota
enforcement and free space. Stop on unexpected access. Record effective
permissions before and after without storing secrets.

For rollback, stop the test stack, unmount both shares and stop the VM.
Disable both accounts, verify their sessions are closed and remove trial
credentials. Inventory remaining test data, homes and retained copies.
Remove only explicitly approved trial resources. If deletion is blocked,
leave access disabled and record the remaining retention. Compare existing
permissions, jobs, services and routes with the baseline. Keep the evidence
and investigate any discrepancy.

Live SMB access, disconnect handling under systemd, the
[public Immich rehearsal](#public-media-rehearsal) over SMB and an
[independent restore](#private-access-and-recovery) remain unverified.

### Checking the disabled accounts

**December 24, 2026 · verification incomplete.** The [approved reader check](../global-photos.md#dsm-recovery-after-sign-out)
matched the private Tailscale peer, both share identities, both user IDs
in the share permissions, all four grants and the eight original shares'
recorded permissions. Both quotas showed zero use and both accounts were
disabled. Two complete **Connected Users** lists included the reviewing
administrator and neither trial name. In both **Accessed Files** lists
some rows showed `-` for the user with no user ID. The row counts
matched DSM's totals. We could not tell which accounts had those files open.

No password change was attempted. The first window closed without a
verified logout. DSM confirmed sign-out in the second window. No VM,
SMB client or Immich service was started. Keep both accounts disabled.

**Offline review, December 23.** The saved records matched both account
creation records, distinct share identities, quotas and grants. The final
check recorded two disabled accounts and zero sessions. DSM then showed
the login screen after sign-out. The records lack a second, independent
check of open files. They cannot establish current state.

For a separately approved check, first verify the original Tailscale peer,
route and fresh owner login in a temporary window. Use the administrator
account separate from the dashboard. Match user IDs and share identities
against the private records before reading the following summaries:

- Confirm the eight original shares and their permissions match the
  baseline. Check both trial accounts are disabled, both trial quotas
  show zero use and the four [permissions](#accounts-and-rollback) match.
  Quota use alone cannot establish that a directory is empty.
- Refresh both **Connected Users** and **Accessed Files** in
  [Resource Monitor → Connections](https://kb.synology.com/en-global/DSM/help/DSM/ResourceMonitor/rsrcmonitor_connection?version=7).
  In the private window, give `trialActivity` only each unfiltered list's
  full account names and independent total (`{ users, total }`). Never
  use shortened display labels. Require the signed-in administrator
  to appear in Connected Users. Count both trial names across all services,
  including qualified names. Keep only aggregate counts outside the window.
  Stop if either list is filtered, incomplete, ambiguous or reaches 500 rows.
- Require zero connections and open files. Wait at least 30 seconds
  after completing both reads, then repeat the whole check from fresh
  data. On every exit, including a failed check, sign out if possible,
  confirm the login screen and close the temporary window. Report any
  unconfirmed sign-out separately. Complete the review, including the
  offline evaluation, within five minutes of sign-in. These are local
  review limits. A clock discrepancy or missed check leaves the observation
  unverified.

The [offline checker](trial-state.mjs) compares the two timestamped
summaries and sign-out result. Run `node --test workspace/immich/trial-state.test.mjs`
from the repository root for [fictional examples](trial-state.test.mjs).
The checker has no DSM connection. It relies on the operator for the
source, identity and freshness of each read. It cannot certify credential
removal, rule out later reconnection or authorize account activation.

## NAS mounts and startup

After [fresh approval](#accounts-and-rollback), use separate sessions for
the two **guest SMB 3.1.1 mounts** on the same verified NAS.
Require `cifs-utils`, a working kernel CIFS client and Linux 6.8+ with
unique mount IDs. The checker refuses to proceed if these IDs are unavailable.
Give the library account read-only rights and a second account write
rights only inside `Immich` on the service share. Keep both credentials
in separate root-only guest files. Do not reuse owner or DSM admin credentials.

The checker requires the [rehearsed](#isolated-smb-rehearsal) options
`vers=3.1.1,seal,nosharesock,nodfs,actimeo=0,cache=none` and
`nosuid,nodev,noexec`. The rehearsal also used `soft,echo_interval=5,sec=ntlmssp`.
Validate support, filesystem semantics, throughput and quota on test shares first.
Restrict access at the share and directory levels. The native dump was
created with mode `0644` in the disposable guest. Test that unrelated
accounts cannot open the service tree or backups.

| Guest mount | Mode | Subfolders exposed to the server |
| --- | --- | --- |
| `/srv/photos/library` | `ro` | `Originals` → `/external/originals`, `Viewing` → `/external/edits`, both read-only |
| `/srv/photos/service` | `rw` | `Immich` → `/data`, writable |

Keep `/srv/photos/local/{postgres,queue,cache}` on the guest's ext4 root.
Mount the PostgreSQL parent directory so the [PG19 cluster](https://github.com/immich-app/base-images/blob/977791ed97563c400f9265ff9c6b29d4064af19b/postgres/immich-docker-entrypoint.sh)
under `19/docker` survives container replacement. No auto-created bind
directories. Leave the underlying mount points empty.

After approval, a storage operator places a distinct `.studio-photos-id`
at each share root (32 random lowercase hexadecimal characters and one
newline). These identity files stay outside container binds. Record the
exact share sources and IDs privately in `/etc/studio-photos/mounts.json`,
replacing every placeholder:

```json
{
  "library": {"source": "//nas.invalid/TrialLibrary", "id": "<library-id>"},
  "service": {"source": "//nas.invalid/TrialService", "id": "<service-id>"}
}
```

- Run [check_storage.py](check_storage.py) with `--initial` only before
  first setup on empty service and working storage. It checks mount
  identity, mode, encryption, directory enumeration and markers. It requires
  at least 1 GiB reported available on both the guest disk and service
  share as an emergency reserve for this pilot. Check actual quotas and
  batch sizes separately. It never writes to the NAS. With explicit
  approval, write, read back and remove a unique disposable file on the
  service share. Test a denied write on the disposable library.
- After enrollment, verify all three units with `systemd-analyze verify`
  inside the guest. The [service](studio-photos.service) requires already
  active mounts, the existing database and six Immich markers. It records
  mount and directory identities under `/run` before starting Compose.
  Docker restart policies are off. The [timer](studio-photos-check.timer)
  runs a [check](studio-photos-check.service) about every minute and
  requests a stop on failure. Automatic NAS mounting needs its own approval.
  When the mounts are late at boot, leave the viewer stopped until both
  are verified. Before a planned reboot, stop the viewer and confirm
  PostgreSQL shut down cleanly before stopping the VM.
- Before any rescan run `check_storage.py --running` and verify the
  container's view. The timer cannot eliminate a mid-scan failure or
  block an administrator from starting a scan. Simulate a disconnect,
  wrong share, empty directory, full service volume and a changed mount
  on the test system. Confirm containers actually stop and no files appear
  on the underlying disk. Preserve the index, restore the correct mounts,
  verify identities, paths and counts, then restart deliberately. Never
  empty trash or recreate markers to silence an error.

## Private access and recovery

The template forwards guest loopback `2283` to Studio loopback `12283`.
Check both listeners. Only the server gets a published port. Loopback
limits inbound access; the viewer bridge allows outbound traffic. Restrict
and test guest and container egress before private data. Keep mobile
backup off on each phone; the server still supports uploads.

For later remote access prefer a separate Tailscale identity in the guest,
owner-only HTTPS on the root URL and Immich sign-in. Leave the Studio's
existing routes alone. Keep Funnel off. Confirm [proxy headers and WebSockets](https://docs.immich.app/administration/reverse-proxy/),
video ranges and denied access from an unrelated device. Test desktop,
Wi-Fi and cellular [response times](../global-photos.md#acceptance-checklist).
Family sharing requires separate accounts and a reviewed selection.

Keep [database dumps](https://docs.immich.app/administration/backup-and-restore/)
on the NAS (default 2 a.m. daily, last 14). Protect them, the full `/data`
tree, original and edited files, closed catalogs, configuration, access
rules and portable records with **independent backups**. Keep keys separate.
Rehearse a fresh isolated restore with identical container paths, matching
versions and no sharing. Verify hashes, edits, album membership and account
boundaries. Before upgrades retain the previous complete state; recover
it in isolation rather than running older code against an upgraded database.

### Choosing permanent protection

Size the permanent volume after the [source inventory](../photo-inventory.md).
For example, 259 GiB of candidate Lightroom media plus 26–52 GiB of
generated files is **285–311 GiB** before other sources, edits, versions,
staging and growth. Count existing files in place once. Track peak free
space during imports and how much changed data each snapshot retains.

As a starting policy for review, keep daily recovery points for 30 days
and monthly ones for a year for originals, sidecars, edited masters,
recipes, closed catalogs, manifests and portable album records. Back up
each accepted batch before releasing its source. Schedule a daily database
dump and take another after major organization work. Keep writes paused
while pairing the dump with its matching files and configuration. A day
between backups risks up to a day of recent work. Adjust the schedule
after measuring how much could be lost and how long a restore takes.

Keep a full independent recovery set initially, including `/data`.
Shorten retention for regenerated thumbnails and transcodes only after
proving the rebuild time and confirming they can be reproduced. Never
exclude uploads, profiles or dumps as if they were a cache.

| Independent destination | Benefit | Obligation |
| --- | --- | --- |
| Rotating encrypted USB disks | Fast local restore and an unplugged copy. | Rotate, verify and keep one offsite. Budget for the whole set on each disk. |
| A second NAS in another location | Automated versioned copies and remote recovery. | Separate credentials, retention protected from the source, maintenance and adequate bandwidth. |
| Encrypted cloud backup | Offsite automation without another NAS. | Verify privacy, recurring storage and retrieval costs, upload time and a complete download with the recovery key. |

Aim for the working copy and two independent copies, including one
offsite and one offline or immutable. A local snapshot shares the fate of
its volume. SHR can help with disk failure within the pool's tolerance.
Neither protects against losing the NAS. Rehearse a restore to fresh
storage with the original NAS unavailable. Compare the manifest, open an
edit, play a video, recover the album and check access from a phone.
Repeat after upgrades and on a regular schedule.
