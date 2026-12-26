# InnerSanctum roadmap

**Proposed.** The workspace priorities below were updated December 26,
2026. The OKF prototype plan dates from November 25. Scheduling and
approval for live operations are separate decisions.

## Private workspace priorities

1. **[Global photos plan](../workspace/global-photos.md).** One private
   library for browsing, organizing, editing and playing photos and videos
   across sources. The [working sample](../workspace/README.md#try-the-photos-sample)
   uses public-domain media. Keep originals on Synology and use the
   Studio for temporary processing. The [offline Canon contact sheet](../workspace/README.md#try-the-canon-contact-sheet-offline)
   works with local CR2 examples. The [December 24 File Station test](../workspace/global-photos.md#canon-cr2-on-synology)
   displayed five public CR2s over Tailscale in an isolated Gather build.
   All ten images matched the reference renders. The temporary copies
   and folder were removed. Next, with approval, check the intended
   non-administrator reader and a physical phone. Keep both trial accounts
   disabled and SFTP off. The separate [DSM recovery exercise](../workspace/global-photos.md#dsm-recovery-after-sign-out)
   is set aside. Revisit [edits hidden by concurrent readers](../workspace/global-photos.md#detecting-a-change-during-viewing)
   if testing SMB again.
   Check that LightCraft can restore a
   complete session without keeping a permanent local catalog.
   [Immich](../workspace/immich/README.md) requires persistent storage.
   The [public Studio test](../workspace/immich/README.md#studio-results)
   used guest-local storage. The [NAS rehearsal](../workspace/immich/README.md#nas-trial-approval)
   is paused. Both trial shares reported zero quota use on December 24.
   Before resuming, verify how to deactivate the accounts and remove trial
   credentials if DSM signs out, then obtain fresh operational approval.
   With separate approval, check HEIC,
   RAW and video in one familiar album on desktop and phone. Test search,
   album reconstruction, independent recovery and new imports. Use the
   [inventory and NAS procedure](../workspace/photo-inventory.md) and
   [Lightroom bulk export](../workspace/lightroom.md#bulk-export) to plan
   the migration. Include offline and physical sources in the
   [archive catalog](../workspace/archive-catalog.md).
2. **[Home layouts](home-design.md) · Design approved December 23.**
   Daily is the starting layout. Choose Gallery for photos and project
   posters or Agenda for priorities and appointments. The desktop and
   phone banner shows today's schedule and offers layout and section
   controls. Open the Orb of the Secret Fire to navigate from any page.
   Layout and section choices last for the current unlocked tab.
3. **[Home feeds](../workspace/README.md#home-feeds).** Start with public
   Bluesky Following or switch to Discover. Browse 12 headlines per page.
   Home and Reading share the tab's choice of Hacker News Top or New,
   each with up to 30 stories. Load GitHub Trending on demand for Python
   this month. Compare monthly stars and total stars separately.
4. **[mailbox.org](../workspace/mailbox.md) · Optional.** Preview up to
   eight recent INBOX headers and check unread counts without changing
   flags. The Studio passed read-only checks before and after Keychain
   setup on December 23. Remembered browsers can see these headers.
5. **[Explore projects and files in place](../workspace/library-design.md).**
   Move from the Orb to **Map**, **Progress** and **Sources**. Trace a
   relationship between projects, open a folder or range, inspect a file
   and choose a cover. The owner can record typed links, reasons and
   version labels independently of originals. In [Locations and copies](../workspace/README.md#locations-and-copies),
   compare cached Mac records with open Gather lists
   and find a saved path on a disconnected drive. Review navigation on a
   physical phone before extending coverage. A wider [source register](../workspace/data-sources.md#one-record-per-scope)
   and milestone history remain planned.
6. **[Household finance with Sure](../workspace/finance.md).** Review
   changes in net worth, income, daily and weekly spending, refunds and
   possible duplicates. Compare spending over equal parts of two months.
   Check monthly spending limits and future entries for the next 30 days.
   The [local trial](../workspace/README.md#household-finance) checked
   fictional statements across two months and restored an encrypted
   backup. [Compare retirement dates](../workspace/finance.md#compare-retirement-dates)
   and monthly savings targets. Confirm release support, access and backup
   custody before using private records. Brokerage setup and investment
   collaboration are deferred.

See the [change log](../log.md) for dashboard release checks.
Public feed checks used no credentials. Automated Inbox tests use simulated
mail and Keychain responses. Deployment and live account trials each require approval of
the exact target, action, verification and rollback.

### Future development

| Area | First question to answer |
| --- | --- |
| [Notion, Logseq and Obsidian](../workspace/knowledge-sources.md) | Can I find a page, block, database row or vault note and follow its links back to the right source? |
| [Logic Pro](../workspace/logic-pro.md) | Can I listen to a mix, locate the session on an offline drive and restore an editable copy? |
| [AT Protocol Spaces](../workspace/atproto-spaces.md#airspace-and-colibri) | Can a read-only channel view retain group boundaries and authorship with synthetic Colibri records? |
| [Graph research](../workspace/graph-research.md) | Can a corrected link keep its earlier evidence and effective date without sending private data off the Mac? |
| [Family contributions and sharing](../workspace/media-archive.md#remote-family-access) | Can family members submit originals directly to private NAS storage and browse selected albums securely from elsewhere? |
| [Local LLM](../workspace/local-llm.md) | Can Unsloth answer accurately from just the sources the owner chose? |
| [Home Hub](../workspace/home-assistant.md) | The [house viewer](3d-home.md) in source supports the exterior, main floor and a dimensioned plan. Verify estimated areas before adding floors. Which room readings can be shown with a source and time, independently of device controls? |

The [guide directory](../workspace/index.md) records the proposals.
New connections, vault or drive scans, exports and device control each
require separate review.

## Long-term goal

Make a personal OKF bundle easy to start, useful to explore, and safe to
develop over time. The bundle itself is the source of truth. A person can
still read the Markdown without the app, and the UI's search indexes and
graph can be rebuilt from it.

| Component | Responsibility | What it does not own |
| --- | --- | --- |
| **OKF Builder** | Lead a back-and-forth conversation about purpose, scope, sources, and useful concept types. Draft a bundle structure and sample concepts for review. | Ongoing editing or unreviewed setup changes. |
| **OKF Clerk** | Search and read the bundle, explain validation findings, guide source review, and apply approved changes through the guarded writer. | Direct writes to Markdown, indexes, or audit state; claiming verification just because validation passed. |
| **OKF Viewer** | Give the human a web-based card browser, facets, readable concept details, and navigable connections. Surface trust evidence and hand off edits or checks to the Clerk. | Canonical writes or a second source of truth. |

The first prototype should answer one question: **Can I find a concept,
understand its context, and safely change it without dropping to the shell?**
Start with the Clerk and Viewer together. A hand-authored bundle is enough
to test the loop; no Builder, production deployment, or sibling integration
is required.

## 1. Make one Clerk edit work end to end

Use a synthetic v0.3 bundle outside the checkout, rebuilt from a deterministic
fixture. Start with the existing Video route and a few cross-linked concepts.
Include similar titles, absent optional fields, both v0.3 link forms, and
at least one unresolved link. The fixture should make the interface's behavior
visible without copying private records or attachments.
First, verify that the guarded CLI can create, read, update, and delete on
that v0.3 fixture; treat this as a baseline check, not as live qualification.

Build the smallest web flow that can search by title or text, open a card,
read the Markdown and source references, and hand off an edit. Search can
start with plain text; semantic search is not a prerequisite. The Clerk
proposes a change against the revision the user opened. Show a readable diff
and any affected index or audit paths before confirmation. On approval, use
the existing CLI, then reopen the canonical record and refresh the card.
Show one schema refusal and keep the draft so the user can fix it. Validate
the mechanics with a deterministic proposal before adding an LLM. Use an
unverified record for this first edit; don't add a trust badge yet.

**Done when:** The user can find the intended record, approve a body change,
and see it in the detail and card views. A stale revision leaves the user's
draft intact and offers a fresh comparison instead of overwriting. One
successful operation produces one audit entry.

## 2. Round out CRUD and failure handling

| Action | Proposed user flow |
| --- | --- |
| **Create** | Choose a supported type and route, fill a schema-backed template, preview the target and required fields, then open the saved concept. A preview does not reserve an ID. |
| **Read** | Open from search, a facet, or a link. Show rendered Markdown, source references, and a raw view. The editor keeps the exact revision that was opened. |
| **Update** | Show the before/after change. Include the parent listing change when a title changes. Apply against the opened revision; don't offer a move in this prototype. |
| **Delete** | Confirm the exact title and path, note that deletion is permanent, and show known incoming links. Explain that the operation does not remove attachments or fix those links. |

Cover the expected failures: bad schema input, a stale revision, an ambiguous
parent listing, and an interrupted or uncertain write. For a retryable
integration request, retain a stable request ID for the same arguments;
distinguish a completed historical receipt from current content. An uncertain
write should lead to request status and documented recovery, not an automatic
new write. Keep ordinary concepts as the first scope; journal entries already
have their own date-and-entry workflow and can follow later.

**Done when:** All four operations work on the fixture. Successful writes
are reflected in canonical files, any affected listings, the audit, and the
Viewer after read-back. Refused writes don't change canonical files, and an
interrupted request can be reconciled without duplicating the operation.

### Clerk validation and trust

Use [OKF v0.3 conformance rules](../OKF_SPEC/SPEC.md#11-conformance) and
[provenance, trust, and lifecycle rules](../OKF_SPEC/SPEC.md#5-provenance-trust-and-lifecycle)
as distinct parts of the workflow:

| Question | Proposed Clerk behavior |
| --- | --- |
| **Is it valid?** | Explain OKF format findings separately from this bundle's schema and the writer's safety checks. Point to the field or file and say whether the proposed write is blocked. A broken link or missing optional metadata is not an OKF conformance failure. |
| **Where did it come from?** | Show `sources` and `generated` when present. Let the reviewer follow a claim's footnote to the matching `sources[].id`. Show an unresolved source or scope descriptor honestly; don't invent a citation or a credibility score. |
| **Was this version checked?** | Make verification a separate action against the exact opened revision and its sources or resource. Writing, approving an edit, and passing schema checks do not verify its claims. Record the actual verifier in `verified`; never record human review just because an assistant checked the material. |
| **Does it need another look?** | Show `stale_after` separately from the trust tier and lifecycle `status`. A human-reviewed concept can still be stale; stale does not mean false, and an unreadable review date does not mean fresh. |

Start with pre-save findings from the guarded writer. Later, explore a
read-only bundle check that lists findings and links to the affected files.
Review what the existing offline readiness report already covers before
reusing it; a ready snapshot is not proof that every claim is correct.

Calculate the tier from current verification events only: **unverified**,
**machine-confirmed**, or **human-reviewed**. Events before `generated.at`
remain visible as history but do not count. Use the same calculation in
the Clerk and Viewer. Show who checked the concept and when, alongside
recorded source references; don't imply that `verified` identifies exactly
which claims were checked.
Keep unverified concepts visible by default. Runtime attestation for
computations is separate and out of scope for this prototype.

**Writer gap to close before showing trust badges in the editable Viewer:**
Today's ordinary Update preserves `generated` and `verified`. Plan an explicit,
guarded way to record a meaningful change in `generated` without erasing
prior verification, and a separate revision-checked verification action.
Trivial edits such as formatting shouldn't advance `generated.at`. Decide how
the Clerk proposes that distinction and how the user confirms it. Don't
work around the existing guard with direct file writes.

**Acceptance case:** Open a fixture concept with a source-linked claim and a
current human review. Change the claim; the prior review goes into history,
and the tier falls to unverified if no current event remains. Check the new
claim against its source and record explicit human verification; the tier
returns to human-reviewed. Also test a machine-only check, a formatting-only
edit, a revision that changes while review is open, and an independently stale
concept. Use fixed times to test equal timestamps, date-only values, and the
single-event and list forms of `verified`.

## 3. Make the Viewer worth using

Develop the visual language from the first card, then add breadth once the
edit loop works. Keep the same selected concept as the user moves between
browsing, reading, and inspecting connections.
Give the title and excerpt visual priority. Use consistent type labels and
accent colors across cards and graph nodes, with text as well as color.
Make the reading view quieter than the browse view, and let cards work even
when a concept has no image or optional metadata.

| Surface | What the first useful version shows |
| --- | --- |
| **Cards** | Clear title and type, a short description or excerpt, and a few meaningful fields. Let the layout breathe on desktop and reflow to one column on narrow screens. |
| **Facets** | Type, collection, and one meaningful type-specific field such as `video_status`. Show counts, active filters, a clear-all action, and a useful empty state. Don't conflate viewing state with lifecycle `status`. |
| **Concept detail** | Readable Markdown with source references and incoming and outgoing connections. Once the trust workflow is safe, lead with the evidence here before adding dense card badges or a trust facet. Show unavailable targets without treating them as invalid records. |
| **Graph** | Start with a concept's immediate neighborhood. Label nodes and show direction. Pair it with a keyboard-accessible link list; avoid a whole-bundle graph as the starting view. |

Follow the [OKF v0.3 path and graph rules](../OKF_SPEC/SPEC.md#6-links-and-paths):
resolve both bundle-root and document-relative links, and draw directed edges
from standard Markdown links and recognized path fields that actually resolve
to concepts. Don't infer relationship types from link text, silently read
outside the bundle, or make broken links prevent browsing. Use synthetic
cards for visual review; confirm that editing a link refreshes both endpoints'
connection lists and the graph.

**Done when:** A person can narrow the card grid, understand why a result
matches, open it, and follow a connection without losing their place. Review
desktop and narrow layouts, keyboard navigation, and empty and broken-link
states. Capture screenshots of representative states for design review.

## 4. Revisit the Builder after real use

Take note of where creating the fixture or adding a new concept type was
unclear. If that friction repeats, prototype a short conversation that gathers
the user's goals, proposes types and a folder layout, and produces a reviewed
plan and starter files on disposable data. Test whether someone else can
create a different useful bundle without hand-editing configuration. Until
then, don't introduce a general setup wizard or a second write path.

## Boundaries and open decisions

* **Next decision:** Choose the fixture's subject and sketch the card grid,
  concept detail, and review screen around one realistic edit. Use the result to
  decide which fields earn space on the cards and in the facets.
* **Decide after the first loop:** Whether the Clerk is primarily a chat
  surface or an edit panel with conversational help, and whether plain-text
  search is enough. Leave framework and deployment choices open for now.
* **Separate operations:** Personal backup and restore coverage still merits
  its own plan; the November 25 format audit was not a restore backup. No
  live integration follows from prototype success. Any later operation needs
  approval for the exact target, action, verification, and rollback. Don't
  change writer authority, bindings, sync, or publisher holds as part of
  this roadmap.
