---
type: Playbook
title: Keeping and finding knowledge
description: Where to file a decision, how to revisit its evidence and how to check recovery.
tags: [knowledge, okf, indexing, privacy]
sources:
  - resource: /OKF_SPEC/SPEC.md
  - resource: /docs/operator-guide.md
  - resource: /create-cutover.md
  - resource: /workspace/README.md
  - resource: /workspace/catalog.mjs
  - resource: /workspace/preferences.mjs
  - resource: /workspace/planning.mjs
  - resource: /workspace/tasks.mjs
  - resource: /workspace/archive-catalog.md
  - resource: /workspace/global-photos.md
  - resource: /workspace/photo-inventory.md
  - resource: /workspace/knowledge-sources.md
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Keeping and finding knowledge

Keep each decision with its evidence. When reading or a conversation changes
your mind, record the conclusion where the next person will look for it.

## Where a record belongs

| Durable record | Where to find it | How to maintain it |
| --- | --- | --- |
| Reusable design decision or integration brief | `docs/` or `workspace/` in Git; start at the [project index](../index.md) or [guide directory](../workspace/index.md). | Edit the original guide. Keep ownership, routes and dated operating evidence in the [registry](../project-registry.md). Verify live status separately. |
| Private decision or research conclusion | Personal Note in `OKF/`. The [guarded writer](operator-guide.md#concepts) creates `<seven-digit ID>.md` in the routed directory. | Read by `bho:` ID or indexed path; update by revision. Confirm the schema and route before creating a Note. The [sample routes](../concept-routes.toml) cover only Video. |
| Personal observation tied to a day | `OKF/Documents/journal/YYYY-MM/YYYY-MM-DD.md` | Use [journal read](operator-guide.md#personal-journal) by date; edit by entry number and day revision. Link to the lasting decision. |
| Firm decision | Work bundle in the sibling checkout (`../BHO/OKF/` from the project root) | Use the firm's approved writer and review process. Keep Personal and Work notes separate. |
| Confirmed task, notes, status and due date | `Events/tasks/` in the owning bundle; monthly `completed/` archives are read-only. | In [Tasks](../workspace/README.md#tasks-and-highlights), check the destination. Personal uses the guarded task writer; Work requires confirmation through the [BHO bridge](../workspace/work_tasks.py). |
| Originals | Owning Mac, NAS or service. Personal's catalog and native attachments are in `SourceFiles/`, beside `OKF/`. | Cite an approved locator. InnerSanctum has no authority to write `SourceFiles/`. |
| Offline media and physical collections | The proposed [archive register](../workspace/archive-catalog.md) links each source ID to a private inventory and gaps. | Keep real locations and manifests outside Git and the knowledge bundles. Record recovery evidence independently of discovery. |
| Photos, videos and organization | The [global photos plan](../workspace/global-photos.md) defines the workflow. A [portable catalog](../workspace/photo-inventory.md#portable-records) would link captures, files, edits, albums, backup checks and access rules. | Keep real records private alongside their own protected backups. Rebuild viewer indexes from the catalog. Keep only procedures and examples in Git. |

## Private dashboard records

Both sign-in addresses share these owner-only files under
`~/Library/Application Support/Inner Sanctum/`. They hold operational
data worth backing up. Use the dashboard to edit; reload on a revision conflict.

| File | What persists | Where to revisit it |
| --- | --- | --- |
| `preferences.json` | Areas, notes, matching phrases, review dates, project aliases, highlighting, order and NAS shortcut | [Areas](../workspace/README.md#interests-and-private-shortcuts): link one topic to zero, one or many projects. Pause it to retain its ID and links. |
| `planning.json` → `saved` | Article URL, title, source, optional discussion link, annotation and area IDs | **Reading → Saved**. Link the same reference to several areas. The article itself stays with its publisher. |
| `planning.json` → `plans`, `steps` | Plans by project alias, selected tasks, private next steps and follow-ups by task ID | [Overview and Weekly review](../workspace/README.md#planning-and-reading). Edit the original task to change a commitment. |
| `task-highlights.json` | Ordered task IDs and revision | **Tasks → Highlighted tasks**. Keep the `personal:` or `work:` prefix on every task reference, including in plans. |

Feed caches, tab layouts, unsaved task drafts and dashboard Chat are
temporary. **Save to research** keeps a reference; **Draft task** still
needs confirmation. Handle `owner.sqlite`, `task-access.json` and secrets
under separate [access procedures](../workspace/README.md#access-and-data).
Keep credentials, sessions and recovery codes out of notes, guides and search.

## How to capture a change

1. Find the existing title, tags or ID. Record the date, decision, rationale,
   scope, evidence, unknowns and next check. Distinguish proposals, vendor
   claims, fixture tests and observations. Use synthetic examples.
2. For a guide, use `Reference` or `Playbook` with title, description, tags,
   sources and accurate [OKF provenance](../OKF_SPEC/SPEC.md). Reserve
   `verified` for a documented check. Link from the directory and record
   significant changes in the [log](../log.md). Check links and lint the
   changed paths before pinning reviewed, non-secret guides.
3. Use Markdown links within each bundle. A leading `/` starts at that
   bundle's root. Keep one private integration summary with links to
   decisions, project names, guide paths and headings. Cite published
   evidence by commit URL. Keep private details out of Git.
4. Set a review date on the area or plan. At **Weekly review**, follow
   links back to the evidence and check open questions. Revisit sooner
   when permissions, providers, schemas or recovery steps change. Date
   superseding decisions and link to the previous reasoning.

## Finding information

After sign-in, search Home with two or more characters across reviewed
guide names, paths and text, or open **Files → Pinned workspace guides**.
The [catalog](../workspace/catalog.mjs) selects reviewed files and supplies
**Overview → Project briefs**. Links grant no access. Never crawl the
checkout as one bundle: the project and Personal have separate OKF roots.
Home offers no general Personal or Work full-text search.

For a dated Personal snapshot, the [archive index](../workspace/README.md#personal-archive-index)
connects Notion, Evernote and Obsidian records to the OKF graph. On either
private dashboard, choose **Knowledge graph → Open Personal OKF**. Search
by title, alias, tag, date or record ID. Choose **Archive sources** to
browse collections and journal years. To open a source on the Mac, paste
the ID into the dated archive reader or choose **Open archive record**
in the offline graph.

Start with [workspace priorities](roadmap.md#private-workspace-priorities)
for the global photos plan and Home design. The [future briefs](../workspace/index.md#future-development)
include [Notion, Logseq and Obsidian](../workspace/knowledge-sources.md),
[mailbox.org](../workspace/mailbox.md), [Logic Pro](../workspace/logic-pro.md),
local inference and Home Hub. A brief records intent; check release evidence
separately. Keep private source selections, credentials and contents out
of the project guides.

## Check a backup and rehearse recovery

Current backup coverage is unverified. For each store, check the owner,
capture date, exclusions and whether an independent off-device copy exists.
[Historical checkpoints](../archive/relocation-plan.md#separate-follow-ups)
can predate later writes. Obtain separate approval for the exact targets,
actions, checks and rollback.

1. **Verify coverage.** Check the intended Git commit includes the guides
   and catalog. Preserve uncommitted files separately. For Personal, require
   a [stopped checkpoint](operator-guide.md#adopted-checkout-maintenance)
   of `OKF/` (indexes, log, writer marker, `.innersanctum/` and receipts)
   and Notes including drafts. Preserve Auth and `SourceFiles/` separately.
   Check the three dashboard files together. Arrange Work recovery with
   its operator independently.
2. **Restore in isolation.** Check out the commit in a fresh directory.
   Restore each private store to its own empty, owner-only offline target
   outside repositories and sync. Independently compare inventories and
   SHA-256 hashes with the capture manifest, including hidden files. Stop
   on gaps, drift or pending writes.
3. **Test the copies read-only.** Follow guide and decision links, check a
   journal day and task against their indexes and audit history, and match
   catalog entries to attachment bytes. Parse the dashboard files, check
   ownership and modes (`0700` directory, `0600` files), revisions, area IDs,
   project aliases and task references. Flag missing links for review;
   empty defaults can mask missing files.
4. **Record the result privately:** date, verifier, scope, gaps and next
   test. Reconcile newer changes before proposing any live restore. Never
   overwrite live data, remove a marker, rebind a copy or start a writer
   during rehearsal. [Interrupted write recovery](operator-guide.md#preview-and-recovery)
   finishes an existing operation on its original target.

## Future search

If guide search misses known answers, test [SQLite FTS5](https://www.sqlite.org/fts5.html)
on disposable fixtures. Measure misses, false matches, latency and rebuild
time. Keep a replaceable index per authorized source, keyed by ID or path,
revision and heading. Recheck access at query and preview; test deletion,
revocation and full rebuilds. Protect snippets and temporary files. Exclude
secrets, attachments and live service data. Review excerpts individually
before sharing with local Chat.
