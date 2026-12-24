# Graph research for the Studio project map

Public documentation and source review, 2026-12-23. The checkout implements
[project exploration](library-design.md) with HTML controls and a local canvas.
The private offline illustration uses the same renderer with fictional data.
The tools below are design references and candidates for separate trials.
Their hardware performance and offline behavior remain untested.

**Glass shows containment.** A project contains groups and a group contains
files. The [map key](library-design.md#how-to-read-the-graph) distinguishes
membership, requirements, recorded use, references, versions and locations.
Two files can share a group without either using the other.

| Tool | Useful capability | What running it adds |
| --- | --- | --- |
| [Graphiti 1.0.1][graphiti] | Trace a changing claim to the observations behind it. | Apache-2.0 Python 3.11+ library, graph database, model and embeddings. Studio would supply access control and rendering. |
| [Gephi Desktop 0.11.4][desktop] | Detect communities by modularity, filter by attributes or connections and replay a [timeline][time]. | Separate Java/OpenGL app with an Apple Silicon build. CDDL 1.0 or GPLv3. |
| [Gephi Lite 1.1.2][lite] | Explain colors and sizes with a live legend; [filter dates][dates] without timeline playback. | GPLv3 browser app using Sigma.js and Graphology. Can run from a local static build. |
| [MrLesk/groma.md][groma] | Trace a project connection to individual file pairs. | Scans code and writes its own C4 architecture profile in OKF v0.2 Markdown. Use as a design reference only. |
| [PyGraphistry][pygraphistry] | Query a file's neighbors by link type and date. | Local CPU queries are possible; interactive plotting uses a server. |
| [Toto][toto] / [3dGraph][3dgraph] | Inspect a selection or narrow the visible neighborhood independently of camera travel. | Pre-release Three.js library. Studio would supply accessible HTML controls. |

## Graphiti: show why a link exists

An [episode][episodes] records a source event. Its `reference_time` dates the
event. A derived [relationship][edge] cites episode IDs and distinguishes
when the claim applied (`valid_at`, `invalid_at`) from when the system
recorded and retired it (`created_at`, `expired_at`). A [correction][correction]
can close an old interval while keeping the earlier claim.

The checkout shows direction, type and reasons from the current snapshot.
An owner review date records the latest save. To test historical queries,
keep proposed `references` links in a separate review list with
**Confirm** and **Reject**. Record the owner's decision and any later correction
alongside the prior version. A detected community can suggest a group; only
the owner can approve it.

Graphiti can use an embedded database such as Relate. Its [defaults][defaults]
retain raw episodes and select OpenAI clients for generation, embeddings and
reranking. [Usage telemetry][telemetry] is on by default. For a separately
approved trial, set `GRAPHITI_TELEMETRY_ENABLED=false` before initialization and
`store_raw_episode_content=False` in the client. Verify structured output,
embeddings and any model-based reranking exclusively through local Unsloth at
`local:8989`. Block other destinations. If a capability is missing, skip that
workflow. No cloud fallback.

## Gephi: keep the map recognizable

[ForceAtlas2][layout] moves nodes until stopped. [Lite][motion] can keep it
running across filter changes and fix selected nodes in place. A Studio trial
could pin each glass project by stable ID. Opening one would reveal named
groups and file counts; selecting a group would reveal its files. Keep other
projects still. Filter by link type, review status and date, updating the
legend and counts together.

For an optional offline comparison, turn off [Desktop tracking][tracking] and
plugin checks; block outbound traffic. [Gephi's privacy notice][privacy] covers
Sentry reports, Lite's local processing, hosted Matomo analytics and optional
GitHub Gist uploads. Use only a [local Lite build][local] with analytics,
updates, remote images, maps and GitHub disabled. [Workspace files][files]
include graph data and filter settings. Remove sensitive fields **before**
export; hidden labels offer no privacy.

## groma.md: keep the evidence behind a project connection

Groma's [product model][model] assigns stable IDs to elements. Its [Markdown
contract][components] separates `groma.parent` from directed relationships.
The [viewer][viewer] can expand one connection into its underlying file pairs.
[Drift checks][drift] flag missing files and endpoints without an owner.

In Studio, let the owner inspect each dated file pair behind a project link.
If a source disappears, flag the link for review and preserve its history.
A matching filename alone cannot justify reconnecting it.

## PyGraphistry: keep queries local

[GFQL][gfql] can query local dataframes on CPU with `g.gfql(...)` and
`engine='polars'`. [Interactive `.plot()`][plot] uploads graph data to the
configured Graphistry server, even when the result appears in a notebook.
[Enterprise self-hosting][hardware] requires x86 Linux and a RAPIDS-compatible
NVIDIA GPU. The M2 Ultra is unsupported as that server. If larger maps warrant
a separate trial, compare local CPU queries on invented data only. Keep
rendering in Studio and skip `.plot()` and remote queries.

## Toto: let the owner explore without motion

The [3dGraph interaction model][interaction] separates selection (details),
focus (neighbors within a chosen number of hops) and travel (camera movement).
Its [accessibility guide][accessibility] leaves keyboard navigation and text
summaries to the app.

Selecting a file or line in Studio leaves the camera still. **Focus** or
**F** deliberately centers an item and highlights neighbors; **Return**
restores the prior view. Keyboard-accessible HTML links, a list and **Key**
provide text alternatives. Reduce Motion skips animated travel.

## Candidate trial with invented data

1. In memory, define two projects, four groups, twenty files, two identical
   filenames and one excluded record. Keep existing private read ranges fixed.
   Use only approved fixture records, with no scans or live reads or writes.
2. Record `F1 references A` on June 1. On June 10 confirm a correction
   effective June 5 pointing to B. For June 7, show A as known then and B
   with today's evidence. Verify that rejecting a similar-name suggestion
   leaves both histories intact.
3. Expand, filter, collapse and reopen. Check for zero project drift, distinct
   file IDs and no excluded record in counts, search or exports. With motion
   off, use only the keyboard to follow F1's link and read the correction.
4. If separately approved, compare [GEXF][gexf] files offline: validity
   intervals in Desktop, flat snapshots in Lite, which omits GEXF hierarchy
   and dynamics. Use only synthetic IDs, link types and dates. Verify zero
   outbound requests.

[graphiti]: https://github.com/getzep/graphiti/tree/v1.0.1
[desktop]: https://gephi.org/desktop
[time]: https://docs.gephi.org/desktop/User_Manual/Import_Dynamic_Data
[lite]: https://github.com/gephi/gephi-lite/tree/1d62b508a35f1841ef628897f703706fe860e53b
[dates]: https://docs.gephi.org/lite/user-manual/differences-with-gephi
[groma]: https://github.com/MrLesk/groma.md
[pygraphistry]: https://github.com/graphistry/pygraphistry
[toto]: https://toto.tech/graph
[3dgraph]: https://github.com/a-funk/3dGraph
[episodes]: https://help.getzep.com/v4/graphiti/core-concepts/adding-episodes
[edge]: https://github.com/getzep/graphiti/blob/v1.0.1/graphiti_core/edges.py#L56-L104
[correction]: https://github.com/getzep/graphiti/blob/v1.0.1/graphiti_core/utils/maintenance/edge_operations.py#L804-L839
[defaults]: https://github.com/getzep/graphiti/blob/v1.0.1/graphiti_core/graphiti.py#L241-L348
[telemetry]: https://github.com/getzep/graphiti/blob/v1.0.1/README.md#telemetry
[layout]: https://gephi.org/quickstart
[motion]: https://gephi.wordpress.com/2026/10/07/gephi-lite-v1-1/
[tracking]: https://github.com/gephi/gephi/blob/v0.11.4/modules/DesktopBranding/src/main/resources/org/gephi/branding/desktop/reporter/Bundle.properties#L6-L11
[privacy]: https://gephi.org/legal
[local]: https://docs.gephi.org/lite/integration/deploying
[files]: https://docs.gephi.org/lite/user-manual/file-formats
[model]: https://github.com/MrLesk/groma.md/blob/main/docs/product-model.md
[components]: https://github.com/MrLesk/groma.md/blob/main/docs/component-markdown.md
[viewer]: https://github.com/MrLesk/groma.md/blob/main/docs/viewers/web/index.md#hierarchy-details-and-flows
[drift]: https://github.com/MrLesk/groma.md/blob/main/docs/architecture-findings.md#cli-check
[gfql]: https://pygraphistry.readthedocs.io/en/latest/gfql/index.html
[plot]: https://pygraphistry.readthedocs.io/en/latest/visualization/10min.html
[hardware]: https://graphistry-admin-docs.readthedocs.io/en/latest/planning/hardware-software.html
[interaction]: https://github.com/a-funk/3dGraph#interaction-model
[accessibility]: https://github.com/a-funk/3dGraph/blob/main/docs/ACCESSIBILITY.md
[gexf]: https://docs.gephi.org/desktop/User_Manual/Import/GEXF_File_Format
