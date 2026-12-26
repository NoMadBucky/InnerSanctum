---
type: Reference
title: Notion, Logseq and Obsidian
description: Future read-only search across selected Notion pages, Logseq graphs and Obsidian vaults, with links back to each source.
tags: [knowledge, notion, logseq, obsidian, planning, privacy]
sources:
  - resource: /docs/knowledge.md
  - id: export
    resource: https://www.notion.com/help/export-your-content
  - id: access
    resource: https://developers.notion.com/reference/capabilities
  - id: files
    resource: https://github.com/logseq/docs/blob/master/pages/setting___preferred%20file%20format.md
  - id: graph
    resource: https://github.com/logseq/docs/blob/master/db-version.md#graph-export
  - id: links
    resource: https://obsidian.md/help/links
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Notion, Logseq and Obsidian

**Future development · December 23, 2026.** Find a note and reopen it
in context. This proposal extends [Keeping and finding knowledge](../docs/knowledge.md)
and grants no new access. Discovery and search would be read-only and
off by default. Choose Personal or Work, then approve each source before
listing its contents. Show the source, snapshot date or last check and
a link to the matching page, block or file.

For an existing export, the [Personal archive index](README.md#personal-archive-index)
already supports a sealed snapshot of Notion, Evernote and Obsidian. The
offline graph links to the dated reader on the Mac. Logseq, Work and
live connections remain outside that index.

## What to preserve

* **Notion:** Start with a dated export of Markdown pages and CSV rows.
  A database export covers the current or default view.[^export] Keep row
  and page links; flag missing property types or relations. Consider API
  access separately, limited to approved pages with **Read content** only.
  Sharing a parent includes its children.[^access] Stay with the export
  if that scope is too broad.
* **Logseq:** For file graphs, retain Markdown or Org pages and journals.[^files]
  For DB graphs, evaluate a version-compatible export with attachments. Standard
  Markdown export omits block properties.[^graph] Check block order, nesting,
  IDs, properties and references against the original.
* **Obsidian:** Keep paths relative to each vault, YAML properties, aliases
  and tags. Resolve Markdown links, wikilinks and embeds within the approved
  scope, including heading and block targets.[^links] Keep any links
  written to OKF in standard Markdown.

## Access and recovery

Keep Personal and Work indexes separate. Preserve attachment links, flag
missing files and exclude attachment contents from search. Recheck access
before search, preview and opening a link. On revocation, discard pending
results and remove that source’s index and cached snippets.

Register offline copies in the [archive catalog](archive-catalog.md).
Leave originals unchanged. Verify an independent backup and rehearse
recovery with attachments in isolation. No automatic migration, task
creation or sharing with Chat.

**Synthetic acceptance check:** Use “Orchard” as the title of a Personal
Notion row, Logseq block and Obsidian note. Add a Work note with the same
title. Search Personal and expect three distinct links. Revoke the graph
during a search. Only two links should remain, with no cached block text.

[^export]: Notion, [Export your content](https://www.notion.com/help/export-your-content).
[^access]: Notion, [Connection capabilities](https://developers.notion.com/reference/capabilities).
[^files]: Logseq, [Preferred file format](https://github.com/logseq/docs/blob/master/pages/setting___preferred%20file%20format.md).
[^graph]: Logseq, [Graph export](https://github.com/logseq/docs/blob/master/db-version.md#graph-export).
[^links]: Obsidian, [Internal links](https://obsidian.md/help/links).
