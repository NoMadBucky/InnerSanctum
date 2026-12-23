---
type: Playbook
title: Cataloging drives and other archives
description: Account for every physical and digital source, find offline files and track gaps and recovery evidence.
tags: [archive, inventory, usb, preservation, recovery, privacy]
sources:
  - resource: Owner's archive and USB drive request, 2026-12-23
  - resource: /workspace/archive-register.csv
  - resource: /workspace/media-archive.md
  - resource: /workspace/lightroom.md
  - resource: /docs/knowledge.md
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Cataloging drives and other archives

**Start with one drawer, with everything unplugged.** The first useful
result is being able to find a particular drive again and knowing which
ones might hold the only copy of something. The catalog covers **all
file types** and physical originals. The [global photos plan](global-photos.md)
uses these IDs to [connect each capture to its sources](photo-inventory.md#portable-records).

## Take stock

1. Pick one place to check. Record its name, date, who checked, count
   found, places still to search and anything remembered but missing.
   Keep the list even if the count is zero. Include offsite storage.
2. Give each item a permanent ID such as `USB-001`, `DISK-001` or
   `BOX-001` on a tag or sleeve. Keep existing labels and order intact.
   Give identical-looking items distinct IDs. Record who owns each,
   where it lives, its markings, condition and likely contents or era.
3. Use a **private copy** of the [blank register](archive-register.csv).
   Start with one row per source. Flag anything that might hold the only
   copy. Set damaged, untrusted or unclear-ownership items aside.
   Keep uninspected contents **unknown**. Match the count to the tags
   before moving to the next drawer.

| Look for | How to record it |
| --- | --- |
| USB sticks, hard drives, SSDs, memory cards, CDs, DVDs, tapes and old computers or phones | One ID per physical item. Add child IDs for each volume, backup set or session when identified. Record the reader, cable or adapter needed. |
| Mac, NAS, cloud accounts, mailboxes, application libraries, disk images, exported notebooks and compressed archives | Link each collection to its source. Record versions, account scope and export date where known. A ZIP or library package can have an inventory of its own. |
| Prints, slides, negatives, albums, journals, letters, papers, recordings and boxes of mixed material | Preserve folder and page order. Start with a box count, then list folders, rolls or individual items. Record the unit and link any scans or transfers back to the original. |

The December 22 Mac and NAS counts are **partial, aggregate evidence**.
They contain no individual file list. The Adobe export count covers a
different view. Carry forward access gaps, unopened containers and
cloud-only items. There is no verified count of old drives yet.

## Record coverage separately from recovery

Use `parent_id` to keep a volume or folder with its physical source.
Use `last_checked` for the evidence date and `scope` for what was actually
examined. Leave unmeasured counts and bytes blank. Count a parent and
its contents in separate totals.

| Coverage | Minimum evidence |
| --- | --- |
| Expected | Someone remembers the source; it has yet to be located. |
| Located | Tag, physical or account location and description. Contents unchecked. |
| Blocked | A reason such as damage, missing reader, encryption or permission, and the next safe action. |
| Partial | A dated count or incomplete listing, with exclusions and a way to resume. |
| Cataloged | A dated item list for the stated scope, reconciled to counts, with every child accounted for and no unresolved gaps in that scope. |

Keep **independent copy** and **restore check** separate. Record the
destination ID, date, method, extent and exceptions. Record a sample as
a sample. A file list, matching filename or synchronized folder cannot
establish that a backup will restore.

## First digital pass, once approved

Choose one known, healthy drive. Agree on its ID, owner, read-only access
method, exact scope and private output location before connecting it.
Verify write protection and volume identity before reading. Keep automatic
imports, sync, indexing and file previews off. Never initialize or repair
an unfamiliar disk. Stop on read errors, clicking or disconnects. Resolve
hardware concerns with a recovery specialist first, especially if the
drive may hold the only copy.

1. List metadata only. Include documents, code, mail, photos, audio,
   video, catalogs, sidecars, hidden entries, empty directories and
   files without recognized extensions. Record links without following
   them. Stay on the approved volume. Do not launch files, expand archives,
   fetch placeholders or descend into unapproved collections.
2. Save a dated, private manifest with source and volume IDs, exact
   relative paths, entry types, logical bytes, available timestamps and
   per-entry exceptions. Preserve original names losslessly. Register
   nested collections for later review. Check totals by folder, reconcile
   against a second listing if safe, and look up a sample while offline.
3. If interrupted, stop, safely disconnect, preserve the prior catalog
   and keep the new run marked partial. On return, confirm identity and
   reconcile changes before accepting a new snapshot. A missing volume
   must never erase its last listing.
4. Seek separate approval for content reads, hashing, copies or opening
   containers. Compare SHA-256 digests where safe. Preserve every source
   location even for identical bytes; review variants separately. Link
   [photo companions and edits](media-archive.md#nas-folder-ownership)
   and check for missing [Lightroom originals](lightroom.md#rehearse-one-album).
   Test a restore from an independent copy before any disposal decision.

For [Logic Pro](logic-pro.md), record where sessions and external recordings
live. For [Notion, Logseq and Obsidian](knowledge-sources.md), distinguish
the active collection from old exports and backups. Finding either during
a drive inventory grants no access to its contents.

## Where the catalog belongs

Keep the register, manifests and their backups owner-only and encrypted,
outside Git, dashboard file roots, synchronized folders, Chat, OKF and
`SourceFiles/`. Keep Work material under its own authority. Never store
passwords or recovery keys in the register. Keep raw filenames in the
manifest; treat any imported spreadsheet fields as text. Only the blank
template and procedure belong here. A [private decision note](../docs/knowledge.md)
can later point to the approved location and record aggregate progress.

A future signed-in viewer should answer **“Which drive has this file?”**
even with the drive offline. Show source ID, location, last observation,
coverage and restore evidence. Count missing, blocked and partially
cataloged sources alongside completed ones. Report coverage for named
places and dates only. New discoveries reopen the list. Cataloging
never grants permission to move, merge, delete or share originals.
