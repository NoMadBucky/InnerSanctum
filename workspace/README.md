# Inner Sanctum local workspace

The workspace is a single-owner dashboard at <http://localhost:8765/>.
The library reads originals in place. After unlocking, the owner can manage
research areas, browse Synology Photos and File Station, connect a read-only Cloudflare
inventory and chat with a local model. The app binds only to `127.0.0.1`.
Tailscale Serve can add a private HTTPS address.
Each address has its own WebAuthn relying party and passkey.
Signing in with a passkey or a [remembered browser](#stay-signed-in-on-a-personal-browser)
opens the entire dashboard. There are no additional dashboard passkey prompts.
The Mac handles device connections, Bluetooth and local services. On a
phone or tablet, connect to Tailscale and use the full private HTTPS address
with its own passkey. [Finance](#household-finance) and the
[Personal knowledge graph](#personal-graph-access) can each be limited
to localhost. **Open Sure** opens a separate sign-in on the Mac or,
when enabled, through the [private editor gateway](sure/README.md#private-editor-over-tailscale).

## Dashboard parity

The Mac's localhost page and the private Tailscale HTTPS page are two
ways into the same workspace. **Keep features in sync wherever possible.**
The same approved sources should offer the same readings, controls,
navigation, error handling and privacy protections on both pages. Use
the Mac's connection to home equipment so a phone away from home can
use the same controls. Layouts can adapt to screen size.

Each address has its own passkeys, remembered browsers and tab grants.
Keep owner restrictions in force. For example, a localhost-only source
stays local, and a direct link to a home-network device needs a browser
on that network. Document any difference and its reason next to the
feature. Test both addresses at desktop and phone widths, including
signed-out refusals, lock and cancellation, before an approved release.
Parity does not expand the audience or enable public access.

## Home and the Orb of the Secret Fire

After unlocking, use the [Home](../docs/home-design.md) banner to open
the [Project map](#project-map), inspect a file in File X-Ray or browse
the [feeds](#home-feeds). The optional [mailbox.org preview](mailbox.md)
requires separate setup. The Studio passed the approved read-only Inbox
checks before and after saving to Keychain on December 23, 2026.

After sign-in, click or tap the **Orb of the Secret Fire** to explore.
Hover over the Orb or give it keyboard focus to see the **Explore**
tooltip with the shortcut. **Ctrl+K** or **Command+K** opens or closes
the map from any page when no other dialog is open.

The twelve stationary marbles lead to Home Hub and eleven projects.
Choose a project marble to explore its map or its name to read project
details. **Project map** opens all projects together. **[Knowledge graph](#knowledge-graph)**
opens a separate view of linked concepts. Type to find sections, places, active
interests, guides and project briefs. Try `Inbox`, `Bluesky`, `Headlines`,
`Media assets`, `Locations` or `USB drives`. Search `Canon RAW` to open
Gather photos. Enter opens the first match. Use the
arrow keys to choose another result. Escape closes the map. The central
sunset returns home. On phones, search sits above the marbles and matches
appear just below the field. A book marks a guide.

Choose **Actions** or start an Orb search with `>` to narrow the list to
frequent actions. Try `> capture`, `> review images` or `> project overview`.
Use **Continue** to return to work in this tab. The Orb and Home can find
**Quick notes** by name. Search the notes themselves in [Quick notes](#quick-notes).

The Orb rises gently with waves crossing the lake. The setting sun
glows behind the glass. Look inside the sunset marble to see the same
backlit Orb, wooded shore and shifting reflection. The light changes
with your device's local time, without using your location. The silent
30-second loop shows twelve scenes orbiting the sunset.
The stationary Orb in navigation and on the map shares that view. The
public artwork contains no private project names or files.
At sign-in, select the Orb to pause
or play. Once inside, use **Pause emblem animation** or **Play emblem
animation** in the footer. Pause holds the Orb, ripples, shifting
reflections and flying birds still. Reduce Motion starts with a still
image and disables the lake effects.

### Find your way around Home

The banner shows your local date and time. The schedule link shows
**Now** for a timed event in progress or **Next** with today's next
start time and title. If there is no such event or the calendar is
incomplete, unavailable or cleared, the link reads **View schedule**.
Select it to open **Looking ahead**. On projects and search results,
the trail shows the page name and a **Home** link. **Inner Sanctum**
also returns home.

Use the first row on phones to browse **Projects**, **Areas**, **Files**
and **Media assets**. The second row groups tools and photo actions.
On desktops the same groups share a row when space allows. Home search
and the Orb find the same enabled destinations.

The four Home shortcuts work in all three layouts. In Agenda they follow
the tasks and calendar.

- **Today** brings together highlighted tasks, due and overdue work,
  follow-ups, reviews and today's remaining calendar events. It shows up
  to five per group from the loaded lists. Check the warnings for missing
  sources. **Looking ahead** also includes tasks assigned to others.
- **Continue** remembers up to six recent dashboard destinations, projects
  or guides. Return to [Photo review](#photo-review) to resume a listed
  Mac or Gather image. **Clear recent destinations**, lock and reload
  clear this history. It stays in the signed-in tab.
- **Overview** opens [project plans](#planning-and-reading) and dated updates.
- **Quick capture** saves a private note, web link or both.

On Home, type a name like `weekly review`, `project map` or `retirement`
and press Enter to open it. A broader search like `project` keeps the
results open. **Go to** shows the first eight destinations and **Guides**
shows the first five guides. Expand a list to see more. Use Down to
select the first match, the arrows to move through destinations, files
and guides, and Enter to open one. Escape returns to the field; press
Escape there to clear it.

Choose a layout in the Home banner or type its name in the Orb:

- **Daily** starts with [Home Hub](#home-hub), highlighted tasks and, on
  wide desktops, the calendar. Services and optional Finance follow.
- **Gallery** puts photos and project posters first on phones. On desktop,
  photos sit beside Home Hub above the posters. Choosing Gallery switches
  the shelf back from Updates to posters.
- **Agenda** puts highlighted tasks and calendar events first, followed
  by planning links and optional Finance.

Open **Sections** and choose a name under **Jump to** to move directly
to a panel. Under **Optional sections**, use the checkboxes or choose
**Hide optional** for a shorter page. The count shows how many optional
panels are visible. Select a panel's name to reveal it and move focus
there. **Show all** restores the available panels. Hiding a panel leaves
its connection settings alone. Hiding Inbox also clears its preview.
Scroll past the banner to keep **Top**, **Explore** and **Sections**
within reach.

Layout and section choices stay in this tab as you browse. A new tab,
reload or fresh unlock starts in **Daily** with all available sections
shown, including after remembered sign-in.

On the project shelf, swipe or use the arrows to browse. Choose **Updates**
for the latest dated registry entry per project, newest first. Choose it
again for posters. **View all projects** opens the full grid.

### Conditions, traffic and services

The services row follows each layout's main panels. Jump there through
**Sections** or find a view by name in the Orb. Select a view to open
it, then select it again to collapse it.

- **Conditions** (`/#conditions`) shows the latest National Weather Service
  observations near the house and cabin. The two large temperatures are
  station readings. Select a location, then drag the graph or use the
  slider's arrow keys to compare the **forecast** for the same hour.
  The lines show temperature and sea-level pressure. Blue bars show
  precipitation probability. Times use Central time. On either dashboard,
  **Indoor air · Wave Plus** opens [indoor measurements](airthings/README.md)
  for the house. The weather providers receive no indoor readings.
- **Traffic** reuses the [gateway device list](#network-devices). Each
  dot represents an interface reported on. Diamonds flag possible IoT devices
  based on their names. Expand a group for the evidence. **Start live
  traffic** shows recent internet rates and a separate ranking of local
  clients and ports by total, sending or receiving. Switching views stops
  sampling. Only the gateway on the Mac's network supplies these readings.
- **Services** reads configured local containers and route checks on
  opening. Expand the bars to see each record. Cloudflare shares the
  existing Home check. Deployment results, running containers, NAS Photos
  sessions and successful route checks each answer different questions.
  The [saved inventory](#saved-network-inventory) can include dated NAS
  package versions. Services does not query the NAS for installed packages.
- **Network inventory** appears below these controls when a private report
  is available. It shows the saved gateway counts and available space on
  the Studio and NAS. Open it for models, firmware and recovery evidence.
- **Genealogy** (`/#genealogy`) opens the
  [verified tree](gramps/README.md) on either private dashboard. Selecting
  Genealogy uses your saved Gramps sign-in automatically. To save one, select
  **Remember in Mac Keychain** when you sign in. Anyone with an unlocked
  dashboard, including a remembered browser, can then open the tree.
  **Close tree → Sign in once** uses a different account for a single visit.
  **Close tree → Forget sign-in** removes the login
  from both dashboards. The diagram opens on your matching record.
  Select **Browse** for the furthest generation and filter by parent.
  **Earliest birth** jumps to the earliest dated ancestor. Choose any
  generation, follow the path between relatives, or search by name or
  Gramps ID. **Previous person** retraces your steps. **Back to me**
  returns to your starting record. **Close tree**
  clears this tab's copy. It also clears on lock, reload or after 15 minutes.
  **Open research** lists matching areas and open Personal tasks while
  the tree is closed. Leads never contribute to the diagram or counts.
  **Gramps Web status** checks the service on the Mac. **Open Genealogy**
  returns to the dashboard tree. On localhost, **Open Gramps Web** opens
  the separate application, which manages its own sign-in.

The [weather reader](weather.mjs) checks Madison (KMSN) and Eagle River
(KEGV) for regional observations. [Open-Meteo](https://open-meteo.com/)
provides the next 24 hourly forecasts at public points for Madison and
Lake Laura, Wisconsin. Conditions at each property can differ. The Mac
sends only fixed station or forecast queries. It never sends a property
address, browser location or dashboard credentials. Home refreshes every
five minutes while visible. **Refresh weather** can reuse a result less
than a minute old. The reader selects the newest of eight station
reports with a valid temperature. It labels an earlier report, a reading
over 90 minutes old or data from a failed refresh as previous. It drops
observations after six hours and forecasts after two hours.

Run `node workspace/systems-preview.mjs` from the repository root to
generate a self-contained HTML preview with a fictional family and
sample weather. Append `--genealogy` to open the tree first.

### Home Hub

Open [the house on the Mac](http://localhost:8765/#house) or add `/#house`
to the private Tailscale address. Home Hub starts here when the house study,
Homatics, Wave Plus, Oasis, Nest, Google Home, Plex DVR, HDHomeRun, Aura Ink,
Room presence or Home Assistant is
available for that dashboard. Both dashboards use the Mac's device connections.
No pairing or Bluetooth permission is needed on a phone.

- **[Explore in 3D](../docs/3d-home.md)** opens the exterior. Switch to
  **Main floor** and choose a room by number or name. **Full walls** raises
  the cut walls. **Plan → Dimensions** shows approximate lengths. Expand
  **Measurements** to read the list. Use **Reset** to return to the full
  view. Still views and the room guide work without WebGL. Room selection
  never operates a device.
- Choose **Temperature**, **Humidity**, **CO₂** or **Radon · 24 h** to open
  that chart. [Indoor air](airthings/README.md) also shows VOCs, pressure
  and long-term radon. The time is the last successful Bluetooth read.
  **Previous** flags a failed check or readings over ten minutes old.
- **Compare hours** opens the two latest complete hours of five-minute
  intervals. Each column gives the median and sample count. Missing or
  stale measurements can pause a comparison. Select another measurement
  to compare it. Radon keeps the monitor's own averaging periods.
- **[Room presence](home-assistant.md#room-presence)** opens a live view
  of two approved mmWave sensors. Each room shows its own signal age,
  presence and any motion, direction and movement score the kit reports.
  **Show floor plan** matches the rooms to the installed main-floor guide.
  **Stop**, close, hide the tab, switch properties or lock to clear it.
  The Mac reads the sensors directly. Inner Sanctum keeps no presence history.
- **Outside** selects the house in Conditions. Home compares the station
  with the indoor monitor when the readings are fresh and at most 30 minutes
  apart. **Network** opens the gateway list. Both reuse existing checks.
- **Homatics remote** controls the streaming dongle. **Homatics Wi-Fi**
  opens [Traffic](projector/README.md#homatics-dongle-q) directly. Allow
  about 90 seconds for the first download and upload rates. They cover
  every app and local transfer on that device. Use **Projector remote**
  for the display, HDMI and picture controls. Opening a remote reads
  status. The overview sends no keys and starts no bandwidth sampling.
- **[Plex & DVR](home-assistant.md#plex-and-dvr)** lets you choose the
  paired screen, open Plex or use **Movie Night** to wake it first if
  needed. **Check schedule** shows counts and the next five recording
  times when the optional private reader is enabled. Manage recordings
  in Plex Web. The separate [Movie Night automation](home-assistant.md#movie-night-lighting)
  on the Green follows playback only when its helper is on.
- **Oasis Side Table** opens [the local sand table remote](oasis/README.md)
  for playback, the pattern queue, drawing speed and lighting. Stage a
  pattern set, pick a random favorite or apply a lighting preset. Restore
  the last verified lighting change on each strip while the remote stays
  open. **Open Oasis Control** opens the official web app.
- **Nest thermostat** shows temperature, humidity, HVAC state and available
  controls. **Google Home** chooses an approved speaker or display and
  adjusts its volume or mute. See the [Google device guide](nest/README.md).
- **[HDHomeRun](home-assistant.md#hdhomerun-flex-duo)** checks both FLEX
  DUO tuners and shows reception while in use. **Show channels** loads
  the saved lineup. Filter by number, station name or favorites. With a
  free tuner and HDHomeRun in front, confirm a station to send keys
  through a [paired remote](projector/README.md#plex-and-hdhomerun).
  The Mac's tuner connection stays read-only.
- **[Aura Ink](home-assistant.md#aura-ink)** shows the frame's Wi-Fi entry
  from [Network Devices](#network-devices). **Possible match** means the
  name is the only clue. **Refresh** checks the gateway again. A frame
  reported off can still display a photo. **Review album picks** opens
  [Photo review](#photo-review) to prepare one JPEG. **Open Aura uploader**
  opens Aura's own sign-in. Manage schedules and Wi-Fi in the Aura Frames app.
- **[Home Assistant Green](home-assistant.md#check-the-green-from-home-hub)**
  shows when the controller answered and its Core version. **Refresh**
  checks again. **Overview**, **Automations** and **ESPHome** open under
  Home Assistant's own sign-in. On [private HTTPS](home-assistant.md#configure-or-disconnect),
  status works away from home. Links appear automatically on this Mac
  or when a recent direct connection suggests the browser is on the
  Green's network. Otherwise, choose **I’m on home Wi-Fi · Show links**
  only on the trusted home network. These plain HTTP links expire on
  Tailscale after two minutes. **Refresh** checks the connection again.
- **Devices & plans** lists the configured sources. **Other devices to
  check** groups possible matches by name from the last gateway list.
  **Refresh device list** reads the gateway again. See the
  [Home Assistant guide](home-assistant.md) for evidence and access limits.
  The Orb also finds **Indoor air**, **Homatics Wi-Fi** and both remotes.

**Try Home Hub offline.** With workspace dependencies installed, run
either command from the checkout and open the printed HTML file. Each
example is self-contained, uses fictional devices and resets on reload.

- `node workspace/living-room-preview.mjs` builds the living room preview.
  Choose a screen, try Movie Night, check the schedule or send a favorite
  channel. Try a manual lighting change during playback and restore an
  Oasis light after applying a preset. Prepare a sample JPEG for Aura.
  The playback events, share sheet and download are simulated. No devices
  or accounts are contacted.
- `node workspace/house-preview.mjs` shows fictional readings, missed
  checks, a disconnected radar and Aura Ink's Wi-Fi panel.

The checkout also has two optional Green examples: a
[native dashboard](home-assistant-rooms.yaml) and a compact
[Mushroom card](home-assistant-mushroom.yaml). Run
`uv run workspace/check-room-cards.py` to check both with fictional states.
Neither example installs anything on the Green. Review
[access, retention and compatibility](home-assistant.md#a-small-dashboard-for-the-green)
before any trial.

Select **Cabin → Explore** for the [exterior study](../docs/3d-home.md).
Switch between **Angled** and **Top down**. Choose an upper or lower level
and adjust **Exterior opacity** to see how the footprint fits the shell.
The sections are illustrative. **Open SimLake** requires its own sign-in.
**Home** returns to the house. With neither a study nor local devices it
shows **Model pending** and links to plans. The [projector remote](projector/README.md) has
playback, app, volume and input controls, plus Cast details, data usage
and privacy checks. **Cast** can loop either
[private SimLake movie](projector/README.md#simlake-video) when available.
The [background player](projector/README.md#background-playback) runs
independently of the dashboard.

The Mac keeps six cabin WebPs and an optional `house.json` with `name`
and `city` in `~/Library/Application Support/Inner Sanctum Artwork/`.
The house viewer reads seven [reviewed files](house-study.mjs) from
`~/Library/Application Support/Inner Sanctum/House Studies/Home 1.6/Artwork/`.
Keep directories owner-only (`0700`) and files private (`0600`). Each
study is checked independently at server startup. Missing, unsafe or
changed files hide that study. Labels and previews require a signed-in
tab. The viewer requires a release with this code; installing a study
does not update a running dashboard.

## Project map

Choose **Project map** on the shelf, in the Orb or in Connections.
The [exploration guide](library-design.md) covers camera controls, group
counts, evidence, file details and keyboard navigation. Try these paths:

1. At `/#explore`, switch between **Activity** (dated registry updates),
   **Next steps** and **Projects**. Open **Progress** to compare each
   plan's state, current milestone, goal, next action and dates. **Sources**
   shows Mac coverage and links to the other enabled readers.
2. Select a strand or choose **Key** for the list of visible connections.
   **Between projects → Mac session** shows why Family Nest requires a
   logged-in Mac and when Milestones used one. A shared host or checkout
   establishes a location only. Use **Back to map** to resume your view.
3. Open a project, for example `/#explore=bijou`. **Files** and **Media
   assets** share a searchable list and gallery. Open a folder, file type
   or numbered range to narrow the selection. **Map this page** shows
   the exact list page of up to 12 files. **Connections** shows components,
   featured files and recorded links. With the Mac reader disabled, use
   **Highlights** for pinned items.
4. Select a file to open **File X-Ray**. Compare original and preview
   details, copy the location or follow a related file. On a phone,
   switch between **Preview** and **File X-Ray** to keep your zoom or page.
   Choose **Edit file details** to record its role, version and uses.
   **Use as project cover** opens a review form for a supported image
   from that project. Save to use its private thumbnail on the shelf,
   Orb, project page and map. Reviewed artwork fills in when unavailable.

**Edit map** sets purpose, accent lighting, opening tab and project
relationships. Each link needs a reason. **Reset details** asks before
removing the selected record and its outgoing links. Other records keep
their own links. [Private map details](data-sources.md#private-map-details)
stay separate from original files, knowledge stores, permissions and Chat.

**Focus** or **F** centers a branch and highlights its neighbors; **Return**
restores the camera. Drag to orbit, Shift-drag or use the arrow keys to
pan. Activate the map to zoom toward the pointer or use **+ / −**. The
list also works without gestures. Escape closes one layer at a time.
Filters, branch, selection and camera stay in the unlocked tab. Bookmark
`/#explore/progress`, `/#explore/sources`, `/#explore/locations` or a project view such as
`/#explore=bijou/progress`. URLs can retain project aliases.

### Locations and copies

Choose **Locations** in Explore, search
the Orb for **Locations and copies**, or use `/#explore=bijou/locations`
for a project. From **File X-Ray**, follow the same file into Locations.
If the inventory has changed, choose the record again.

1. Select a project and source in **Files by project**. One file can
   belong to several projects. The **All files** row counts it once per
   occurrence. A dash indicates incomplete coverage. Expand **Coverage
   and access** to see when a source was observed.
2. **This Mac** reads the existing index. **Reload view** checks that
   index again. Neither walks the disk. Open **Files** to build or refresh
   the index. Scans replace temporary file IDs; the server drops the
   index after 15 idle minutes.
3. For a disconnected drive, open a [saved inventory](#save-and-reconnect-a-private-inventory)
   in Gather, then choose **Locations and copies → Find offline**. This
   searches saved paths with no attached file. Select one Gather source
   to **Group this source by project** for this tab. Reopening a list
   starts a new selection. Gather searches and records stay in the tab;
   Synology previews stay out of Locations.
4. Compare **Saved match** with **Verified match**. A verified match
   requires equal nonzero sizes and equal full SHA-256 checksums from
   two reads this visit. Use **Check for matches** or **Reconnect files**
   in Gather. For eligible Mac originals, **Check bytes** reads the file
   into this tab. This view keeps up to 64 Mac checks until departure or
   invalidation. Compare across open Gather records, the current Mac page
   and those checks. Matching content alone establishes no independent
   backup or successful restore.

For an offline demonstration, run `node workspace/locations-sample.mjs`
and open the printed `Locations.html` file. The 22 fictional records
include the Blonien Cove shirt artwork, a renamed Synology copy, a
different illustration with the same name and a saved USB inventory.
**Find offline** narrows the list to four entries. **Reset view** starts
over. The study uses simulated checks and has no network access.

### Offline illustration

The private review copy at `workspace/preview/Roots.html` runs from
one local file. Choose **Between projects → Inspect file → See album proof**
to compare the Blonien Cove shirt with the opening pages of the Kauaʻi album.
Close the preview and choose **Next** to trace the proof back to the eagle
print. **Back to map → Shirts → Front prints** opens 768 examples grouped
into ranges.

All six projects and 6,889 file records are fictional. The illustration
uses sample stills, local fonts and the dashboard's map controls. It has
no account, network access, original file contents or persistent edits.
`workspace/preview/` is Git-ignored, excluded from the checkout's Mac
inventory and absent from fresh clones. The dashboard does not serve it.

The same private directory holds `Inner Sanctum Study.app`, a separate
SwiftUI and Metal experiment for Apple Silicon on macOS 26 or newer. Try
**Blonien Cove → Shirt artwork.ai → File X-Ray**, then follow the design
to Family Nest. This study uses its own 12 fictional projects, 25 files
and a bundled 30-second Orb film. It never connects to dashboard accounts.
`Snapshots/` and `Verification.txt` show offscreen checks. Window gestures,
live playback and end-to-end performance still need a hands-on test.
`Dashboard/` shows the web checkout with sample files and simulated services.

## Knowledge graph

Choose **Knowledge graph** from the Orb, the project shelf or Connections,
or open `/#knowledge` after unlocking. The first view is a fictional marine
survey. For a standalone copy, run these commands from the repository root:

```sh
npm --prefix workspace ci --ignore-scripts
node workspace/knowledge-sample.mjs
```

Open the printed `Knowledge.html` file. It includes the fonts, artwork, example
and [3d-force-graph](https://github.com/vasturiano/3d-force-graph) renderer.
The example works offline and makes no requests to the dashboard.

Try **The night survey → 1 hop → Lantern Sound**. Select **Incoming** to see
what points there. **Back** retraces selections. **2 hops** includes the next
set of neighbors in either direction. **All** includes unlinked concepts.
Point size reflects the number of neighbors, and color indicates type.
Strands gather between clusters of the same two types. Choose a point to
separate its links and see their direction. The positions are for readability.

Drag to orbit, right-drag to pan and pinch or scroll to zoom. With the graph
focused, use the arrow keys to rotate, `+` or `-` to zoom and `0` to fit.
**Expand graph** gives the view more room; Escape closes it. On a phone,
**Details** jumps to the selected concept and **Graph** returns to the map.
Use **Find a concept** to search titles, types, descriptions, tags and paths.
Choose a type in the key or **Browse all concepts**. Use the up and down
arrow keys in search results and connection lists, then Enter to select.
These lists work even when WebGL is unavailable. The drawing shows up to
1,500 concepts and 3,000 links at once. The count flags a limited view.
Search and both connection lists still cover the entire result.

### Personal graph access

Personal access defaults to off and is independent of Tasks and Mac files.
The Studio owner approved read-only access on localhost and private
Tailscale HTTPS, including remembered browsers. The graph starts with the
example on both addresses. Choose **Open Personal OKF** to read Personal.
Only after separate approval, the owner can enable the [reader](knowledge.mjs)
with `knowledge-access.json` (mode `0600`) in the Mac's private directory,
`~/Library/Application Support/Inner Sanctum/`. Set `personal` to `read`,
`adoption` to the SHA-256 of the approved Personal adoption receipt and
`access` to `local` for localhost. `both`
also permits signed-in browsers on the private Tailscale dashboard and
requires explicit approval for that scope. Remembered tabs have the same
access as other unlocked tabs on their origin. Unlock again after enabling.

**Open Personal OKF** requests a read-only snapshot. It starts at the
[Personal archive](#personal-archive-index) when separately enabled, or
one hop from the concept with the most neighbors. **Refresh** rereads the bundle and
keeps the selection if its path still exists. Closing Personal, leaving
the graph or locking clears the tab's copy. To disable the reader, remove
the permission file and lock all browsers to clear already loaded copies.
The server rechecks permission for each read.

The [guarded CLI reader](../src/innersanctum/graph.py) uses the checkout's
`.venv` (`uv sync --locked` from the repository root) and requires a
settled, adopted OKF 0.3 bundle and matching receipt. The checkout guard
checks both data roots for nested Git metadata. The scan holds the same
exclusive marker lock as other Personal CLI operations. If a read or write
reports that the marker is busy, retry after the scan finishes.
The graph reads concepts
only from `OKF/`. It scans visible Markdown and follows the
[OKF link rules](../OKF_SPEC/SPEC.md#6-links-and-paths).
Markdown and recognized path fields from one concept to another share a
single directed link with the contributing fields listed. Missing local
Markdown targets are counted. Links never trigger a file read or network
request. The tab receives bundle-relative paths, types, titles, bounded
descriptions and tags, links and counts. Bodies, other metadata, Work OKF
and `SourceFiles/` stay out of the response. No graph data goes to Chat,
dashboard search, URLs or persistent browser storage.

For testing, use `uv run --locked innersanctum graph --bundle <directory>`
on a disposable standalone fixture outside repositories and SynologyDrive.
The reader checks for changes and refuses pending writes, visible symlinks,
unsafe Markdown files, individual Markdown inputs over 1 MiB,
more than 10,000 visible entries, more than 64 MiB of
scanned Markdown or more than 50,000 distinct references. The dashboard
limits a read to 60 seconds and 8 MiB of JSON.

### Personal archive index

**Studio release · December 26, 2026.** On [localhost](http://localhost:8765/#knowledge)
or the private Tailscale address ending in `/#knowledge`, unlock and
choose **Open Personal OKF**. Both dashboards, including remembered
browsers, use the same separately sealed December 25 Personal index.
**Archive sources** returns to the three collections and journal years.
See the [release checks](../log.md#2026-12-26).

The [archive reader](../src/innersanctum/graph_archive.py) adds a dated
Notion, Evernote and Obsidian index to the Personal graph. It uses the
**Personal** classification in a sealed Knowledge archive. Work, Other,
Logseq, restricted locators and previous versions stay out. Check the
classification before approving a snapshot. The graph includes attachment
labels and links. It replaces potentially sensitive titles with **See
original title in archive** and skips suspect tags and aliases. This
filter can miss sensitive text, so keep the entire graph private. It
never opens native files, copies note bodies, runs plug-ins or creates
OKF notes, appointments, journal entries or tasks.

Choose **Archive sources** to browse notebooks, exported sections, vault
folders and **Journals by year**. A journal date can be a creation date.
Tables and rows remain independently searchable outside the year list.
Use **Browse all concepts → All sources** to filter by source. **Find a
concept** also matches aliases, dates, tags and exact archive IDs.
An existing Obsidian citation shares its OKF point only while the path,
ID, type and revision match. A changed citation gets a separate archive
point with a review message. Equal files keep both addresses; the arrow
on an identical-file link establishes no order of creation. Possible
imports and suggested row-to-page matches stay in the archive for review.

**Offline copy.** After reviewing the archive and verifying the approved
digest of `SHA256SUMS.txt`, pipe the guarded graph directly to the
[offline builder](knowledge-archive.mjs). Keep the data out of terminal
output and Git. For an authorized Personal read:

```sh
uv run --locked innersanctum graph --live-checkout "$CHECKOUT" \
  --expect-adoption "$ADOPTION_SHA256" --archive "$ARCHIVE" \
  --expect-archive "$MANIFEST_SHA256" | node workspace/knowledge-archive.mjs
```

Use `~/Family History/Knowledge archive - YYYY-MM-DD/` for the sealed
source. The reader checks the seal, pinned manifest and three fixed
metadata files in `Records.noindex/`. It accepts up to 50,000 positions
and 100,000 relationship rows. The graph limits above still apply.
For development, use `--bundle` with disposable data and an isolated
`HOME` for the builder.

The offline builder also checks the local `Start here.html` reader
against the dated seal and manifest before creating the copy.
Open `Start here.html` inside the new `Personal knowledge graph - YYYY-MM-DD.noindex/`
folder beside the archive. **Open archive record** opens the corresponding
card in the local reader. The browser can retain the file URL and ID in
history. The copy contains the combined graph summaries and connections.
Keep it owner-only. The builder refuses to replace an existing folder.
Move the old copy aside before rebuilding; remove unneeded copies separately.
Locking the dashboard cannot revoke an offline file.

**Dashboard access.** A release containing this reader and separate owner
approval are required. `knowledge-access.json` alone grants no archive
access. In the same private directory, `knowledge-archive-access.json`
(mode `0600`) must specify `personal: "read"`, the same `adoption` digest,
`snapshot` as `YYYY-MM-DD`, `sha256` as the approved manifest digest and
`access` as `local` or `both`. Both permissions must cover the listener,
including remembered browsers. The server checks them before and after
reading. Private HTTPS also requires a matching seal that explicitly sets
`localOnly` to `false`. A local-only archive stays on the Mac even with
two `both` grants. Leave sealed files intact.
The server selects the dated folder; browsers cannot supply a path or
digest. Both listeners show the ID to paste into the Mac reader. Direct
file links work only in the offline copy. To disable the index, remove
its separate permission, lock all browsers and close any offline views.

**Personal summaries on both dashboards.** A mixed local archive can
contain historical Work and restricted locations. Keep its seal intact.
With the owner's approval for a specific Personal selection and audience,
use the [index builder](../src/innersanctum/graph_index.py) to create a
separately sealed set of summaries. The builder preserves record IDs,
labels, verified relationships, OKF citation checks and a count of possible
matches. It omits the underlying text, files, candidate pairs and original
locations. The Mac uses the citation checks privately to avoid duplicates.

From the checkout, preview the selected snapshot and counts:

```sh
uv run --locked python -m innersanctum.graph_index \
  --snapshot "$DAY" --expect-archive "$MANIFEST_SHA256" --access both
```

Use `local` for a Mac-only index. After checking the selection and
audience, repeat the command with `--install "$INDEX_SHA256"` using the
digest from the preview. The builder creates an owner-only
`Knowledge archive - YYYY-MM-DD/` under
`~/Family History/Personal graph indexes.noindex/`. It refuses replacement.
The digest covers the audience and the source manifest. Changing the seal
alone invalidates the copy. Building a copy leaves dashboard access unchanged.

To enable this index, specify `index: "personal-graph-v1"` in the separate
archive permission with `sourceSha256` set to the original manifest digest
and `sha256` set to the **index** digest. Keep the snapshot and adoption
checks described above. With `access: "both"` on both permissions and
`localOnly: false` on the index, localhost and private HTTPS read the
same summaries after unlock and **Open Personal OKF**. Refresh checks
current OKF revisions. The archive selection stays fixed. A missing index
never switches the reader to the mixed archive.

## Browse the library

Choose **Inner Sanctum** in the upper left to return home and clear search
and filters. **Projects** and **Files** share a search box. After sign-in,
Home lists the five most recently modified originals, newest first.
Select a row to preview the file, or **View all files** for the full list.
Search shows up to three matching files as you type. The shortcuts open the
last seven days, documents, images or the largest files. On Home, search two
or more characters to match the titles, paths and text of the pinned
workspace documents, including the [integration guides](index.md). Guide
search uses the signed-in snapshot and stays separate from Mac file search.

Choose **Projects** (`/#projects`) for the poster grid and **Project briefs**.
Search the briefs by title, goal or status. **Overview** also lists them.
Each opens a guide with expandable **Sources and metadata**. Briefs create
no project routes, deadlines or Chat permissions. Start with the
[Global photos plan](global-photos.md) and [archive register](archive-catalog.md).
In the Orb, try `Canon CR2 Synology`, `HEIC RAW`, `SMB Canon`, `SFTP Tailscale`,
`Photo inventory` or `Lightroom bulk export`.
In this checkout, search `graph zoom` for [Exploring projects and files](library-design.md)
or `source boundaries` for [Data sources and access](data-sources.md).
The guides distinguish the working map from proposed cross-source catalogs.
Try `Graphiti Gephi` for the [graph research](graph-research.md) or
`Sure budget` for [Household finance with Sure](finance.md).
The [future development list](index.md#future-development)
includes Notion, Logseq, Obsidian, Logic Pro and Home Hub.

Choose a project's poster to see its purpose, source location, guide paths
and dated registry update. Select the media asset count by the title to open
the full project gallery directly. A project without media assets shows
its file count and links to **Project files** instead. A site opens in a
new tab only when you follow its link.
Milestones has a game endpoint only. Bijou opens with a native app overview
and a link to its opening reel. **Library** brings you back to your search.

Drag **Media assets** horizontally with the mouse, swipe, scroll with a
trackpad or use the arrow buttons. Click a card to open its preview.
With a media asset focused, use the left
and right arrow keys to move between cards. More items load as you scroll.
**View all** opens the grid with the project selected and other filters
cleared. Three pages also have handpicked highlights and a separate guide:

- **Musky Theory** (`/#project=musky-theory`): first outing poster and tour,
  field log artwork, Lure Atlas, iPhone screen and pilot brief.
- **Bijou** (`/#project=bijou`): iPhone and Mac icons, opening reel, marquee,
  monogram and movie journal guide.
- **Subkey** (`/#project=subkey`): five radio illustrations and the first
  meeting section of the shared lounge guide.

Append the fragment to either workspace address to bookmark a project.
The alias can appear in browser history. A bookmark still requires sign-in.
Images load as you browse. Videos and the three project-specific guides
load on demand. Pinned workspace documents arrive with the signed-in snapshot.
Close the preview with **Close** or Escape.

### Blonien Cove and Barry

**Blonien Cove** (`/#project=gallery`) is the site at `bloniencove.com`.
Open `/#assets=gallery` for the photographs,
guide images, branding, fonts and lake research tables. **Project files**
also includes the two font notices. The Mac reads only the reviewed files
in `GitHub/BlonienCove-passkeys`. The list in [library.py](library.py) applies
to both discovery and preview. Open a photograph to view the original file
with its metadata intact. **Copy Mac path** points to the source.

**Barry** (`/#project=barry`) holds the former MatterKeep reader's artwork
in `Cove/static` and its design notes and reusable code in **Project files**.
Old `cove` project, file and media asset bookmarks open Barry. Research links
and task filters also show Barry for past reader associations. Browsing
leaves saved settings and task tags intact. The old reader checkout, its
former dashboard poster and the older `BlonienCove` checkout are skipped
to avoid duplicate entries. The public reader address returns HTTP 410.

### Files and media assets on this Mac

- Open **Files** (`/#files`) for names, paths, sizes and modification dates
  under Desktop, Documents, Downloads, Pictures, Movies, Music and GitHub
  in the Mac owner's home folder. Browse subfolders, choose a project or file
  type, or search by words in the path. **Documents** includes `.txt` and
  `.md` files. The workspace guides and three project guides are also
  available under **Pinned workspace guides**.
- **Media assets** (`/#assets`) collects recognized images, video, audio, fonts,
  design files, 3D models and documents in the reviewed project directories.
  Source code, `.txt` and `.md` stay under Files and are excluded from
  gallery counts and searches. A project link such as `/#assets=bijou`
  scopes the list to that project's folders. **Sources first** puts Musky
  Theory's `LocalData/` at the end and shows images first within each group.
  **Hide LocalData** filters out those working copies.
  Working copies and originals can have identical names.
- **Refresh** rereads the directory metadata. The checked time belongs to that
  snapshot. Both listeners share one in-memory index, discarded after 15
  minutes without use. Refresh invalidates previous file identifiers.
  Unreadable or missing locations are flagged; the app cannot grant itself
  macOS permissions.
- Select a result to preview it. The gallery loads thumbnails on the current
  page, including the first page of PDFs. Large photos and additional Mac
  image formats get resized locally. OTF, TTF, WOFF and WOFF2 cards show a
  sample in the font itself. Select one for a larger sample. The browser
  releases the fonts when their cards or previews close. Unreadable files
  keep their format label. Some formats and codecs require their original apps.
  **Copy Mac path** works with Finder's **Go to Folder** (Shift-Command-G)
  on the Mac. Browsing reads originals in place. The workspace saves no
  thumbnail files, font installations or duplicate library items.

The [Mac library](library.mjs) maps the reviewed registry components to
specific folders in one GitHub walk. Untracked originals count. Subkey uses
`experiments/lounge/party/`; neighboring experiments and shared lounge files
remain available through Files. A new registry entry cannot expand access.
The [reader](library.py) skips hidden or cloud-only entries, other volumes,
links, common credential names, backups, application databases, generated
directories and the separate `OKF/` and `SourceFiles/` stores. These checks
use names and filesystem metadata. An ordinary document may still contain
sensitive information. Review the content before sharing it in Chat.

Preview requests take random identifiers. The reader checks every path
component again and verifies the file identity, size and change time.
PDF pages and additional image formats are [rendered locally](render.swift).
Office previews extract plain text from DOCX, XLSX and PPTX. Formatting and
graphics are omitted. Preview limits are 2 MiB for plain text, 4 MiB for SVG,
12 MiB for fonts, 32 MiB for supported Office files and 128 MiB for other
supported media. Extracted text is capped at 2,000,000 bytes.

## Household finance

Use **Finance** for the [household review](finance.md#review-the-household).
On an authorized dashboard, the optional **Household finance** card opens
the summary, **Transactions** or **Retirement**. Home shows no balances.
Hiding this card in **Sections** leaves Finance in the tools row.

| To do this | Where to start |
| --- | --- |
| Check what changed | **Summary** (`/#finance`) shows current net worth beside activity for the selected month. Open today, the last seven days or **Needs review** to see matching entries. |
| Find a purchase | **Transactions** (`/#finance=transactions`). Search by name or category, then narrow by account, day or activity. Quick filters count matches in the chosen account and search. Press a quick filter again to clear it. |
| Check what you own and owe | **Accounts** (`/#finance=accounts`). Choose an account for its transactions. Review its verification date separately from the time of the last read. |
| Understand spending | **Spending** (`/#finance=spending`). Select a category or a balance change to see its entries. Open the [monthly limit](finance.md#check-a-monthly-spending-limit) (`/#finance=limit`) to test a target. |
| Check a bank, card or loan statement | **Statement** (`/#finance=statement`). A new comparison starts with the selected eligible account. [Compare balances and posted lines](finance.md#check-a-statement) before changing anything in Sure. |
| Compare two retirement dates | **Retirement** (`/#finance=retirement`). Open it directly from Home or the Orb to [plan without loading accounts](finance.md#compare-retirement-dates). Enter your own after-tax assumptions. |

The section bar follows you as you scroll. After opening a list of entries
from an account or spending category, use Back to return to that section.
Jumps within Finance keep the month, filters and unfinished forms. A plan
started in **Retirement** stays open when you choose **Household summary**,
even if Sure is unavailable. URLs contain only the destination.

**Change months** returns to the period selector. Refreshing or changing
the period starts a new read and clears the forms. Closing a form clears
its inputs. Leaving Finance or locking clears the entire view.

The [Mac operator guide](sure/README.md) covers the persistent service,
access, backup, recovery and rollback. The Studio owner approved Finance
on localhost and private Tailscale HTTPS, including remembered browsers.
The household starts empty. Until accounts are selected, both dashboards
show setup instructions and the retirement planner. Choose **Open Sure**
for the full editor, including manual entry and imports. Bank sync is off.
Before [manual entry or a CSV import](finance.md#prepare-a-manual-import),
confirm [patch support and recovery](finance.md#next-household-checks).

### Try Finance offline

The [Sure trial](finance.md) uses fictional records. To repeat it on a
Mac with Docker Desktop running and the workspace dependencies installed:

```sh
node workspace/sure/trial.mjs --preview
```

The [runner](sure/trial.mjs) starts a uniquely named [Compose project](sure/compose.yaml)
on the local Docker socket. It may pull three pinned images. No host ports
or private folders are shared. It reads the API inside the web container,
checks [fictional statements](sure/statements.mjs) and compares a portable
export with a [full restore](finance.md#recovery-and-export). It removes the
project, encrypted test backup and temporary credentials. If interrupted,
use the printed project name to identify only that trial's resources.

The optional `--preview` writes a self-contained `Finance.html` in a new
temporary folder. Open it locally with fictional figures only:

1. Choose **Today** or **Dec 19–25** below net worth. Try **Possible
   repeats** and **Check posting**. Open **Balance changes** and select
   **Transfers, net** to see why moving $700 into savings left bank
   balances unchanged in total. Under Accounts, **Net worth change** shows
   how a lower car estimate affects the household. **Next 30 days** shows
   three future entries. With **Include previous month** selected, open
   **Compare spending** and select a category amount to see its entries.
2. Under **Spending & activity**, open **Check a monthly spending limit**.
   Select **Groceries**, enter `40` and choose **Check limit**. Select the
   December amount to see the three entries behind the $5.25 overage.
3. Clear **Include previous month**. Open **Check a statement** →
   **Use sample statement** → **Compare**. Change a cent or remove one
   transit fare. Select **Include previous month** again for the cross-month
   checking example.
4. Open **Compare retirement dates** → **Use sample plan** → **Compare
   dates**. Check monthly savings targets and expand either annual table.
   Try removing the first-year loss.

Delete the temporary folder when done. Omit `--preview` for checks alone.

### Finance access and limits

- The [reader](finance.mjs) checks the configured audience at unlock and
  the settings on every read. Choose localhost only or localhost and
  private HTTPS, including remembered browsers at those addresses. An
  empty connection has no API key. The Mac uses a certificate-pinned
  TLS reader at `127.0.0.1:3078`. **Open Sure** on localhost opens
  `http://127.0.0.1:3077/`. On the Studio's private dashboard it opens
  the same editor on HTTPS port `8767` for the approved Tailscale user.
  Sure has its own login and can edit the full household. Locking the
  dashboard leaves Sure open. Sign out of Sure separately at each address.
- The [operator](sure/README.md#connect-and-choose-accounts) manages
  `sure.json` in the owner-only [workspace directory](#access-and-data).
  It stores the installation identity, certificate, audience, selection
  and, once accounts are chosen, a 90-day read key. Sure grants access
  to the owner's data. The Mac restricts the dashboard to the selection.
  The browser cannot choose a URL, key or account ID. **Through** records
  the last statement or valuation the owner verified. A read or comparison
  never advances that date.
- Only the selected active USD accounts in Sure reports count. Unlisted
  accounts stay outside the view. The reader accepts up to 32 accounts
  and 2,000 source transactions per month, including excluded entries.
  It withholds all figures on incomplete pages, missing accounts, invalid
  amounts or mixed currencies. Select one or two adjacent months within
  the current and previous eleven months. Balances show the latest values
  in Sure. A dashboard refresh does not contact the bank.
- Optional **historical net worth** compares the same selected
  accounts over the loaded period. It reuses bank, card and loan histories
  and reads one prior close for a completely quiet account. Other accounts
  need two closing values, one before the period and one through its end.
  If any history is missing, Finance names the accounts to check and
  withholds the comparison.
- Optional **Next 30 days** adds one request for transactions
  dated tomorrow through day 30 when viewing the current month. It skips
  excluded entries and split parents. If there are more than 100 source
  records or no remaining quota, Finance shows a notice instead of a partial
  list. It never guesses bill dates from past payments.
- Each read requests one account at a time, transaction pages of 100,
  one daily balance page per bank, card and loan, and up to 20 split
  details. The self-hosted trial reported no API quota. The reader also
  handles finite limits and HTTP 429. Reaching the quota during an optional
  read leaves verified balances visible. A split beyond the detail limit
  prevents line matching on its date. [Posting discrepancies](finance.md#review-the-household)
  can pause activity totals while leaving current balances available.
- [Spending limits](finance.md#check-a-monthly-spending-limit),
  [statement comparisons](finance.md#check-a-statement) and [retirement
  scenarios](finance.md#compare-retirement-dates) use the open tab only.
  These inputs never go to the server or Sure. Only the offline preview
  provides sample buttons. The retirement calculation uses manual inputs
  and never takes the household balance sheet as available savings.
- No financial rows go to Home, the Orb, Chat, OKF or browser storage.
  To [disconnect](sure/README.md#renew-or-withdraw-access), lock open
  sessions and use the operator to remove the link and revoke the
  reader. Unlock again to see the updated shortcuts.

## Tasks and highlights

When enabled, **Tasks** (`/#tasks`) shows open Personal and BHO tasks
together. Timed deadlines sort by instant, date-only deadlines at the end
of that day on the Mac, and undated tasks last. Search by title or filter
by project, status or assignment. **All statuses** includes completed and
failed tasks. Records in monthly `completed/` archives are read-only.
**Refresh** reads both stores again. An unavailable store is labeled.

Drag a task into **Highlighted tasks**, or select its star. Drag within
highlights to reorder, or use the up and down buttons. Select the star
again to remove a highlight. Highlights also appear on Home.
Only the order of source-qualified IDs and its revision are saved in
`task-highlights.json` in the private workspace directory. This leaves
deadlines, project cards and both knowledge stores unchanged.

**Add task** shows where the original will be filed. The BHO project
selects shared Work OKF. All other projects and **No project** select
Personal OKF. Personal project assignments use the task's existing `tags`
field with `inner-sanctum:project:<alias>`. Existing tasks without this tag
start under **No project**. All BHO tasks belong to BHO, including those
assigned to others. New Work tasks default to **Assign to me**.

Select a task to see its notes, edit it, complete or reopen it, or confirm
deletion of the original. Edits stay in the original store. A Work change
requires confirmation. If a save cannot be confirmed, copy any draft text,
close the editor and refresh before deciding whether another edit is needed.
The app never retries a write or sends tasks to Chat.

### Operator setup

Task access defaults to off. Only after approval, the Mac owner can enable
the integration at startup with `task-access.json` (mode `0600` in the
private workspace directory). Set `adoption` to the approved Personal
adoption receipt SHA-256 and `personal` and `work` separately to `read` or
`write`. Use `read` for a store whose writing has not been approved.
Remove this file and restart the workspace to disable access. A rollback
of the interface leaves confirmed user edits in their owning stores.

The [task service](tasks.mjs) requires a signed-in tab. It calls the
guarded `innersanctum task` command in the checkout's `.venv` for Personal,
and the [Work bridge](work_tasks.py) in the sibling BHO website's `.venv`
for the active, registered owner. The latter uses the native event
publisher's authorization, validation, revision checks, reference checks
and audit. Neither adapter starts the BHO website, changes registrations,
releases a maintenance hold or enables a different publisher. Both locate
originals under `Events/tasks/` and read back changes. Test only with
external, disposable bundles.

## Explore project connections

Choose **Connections** beside **Library** or bookmark `/#connections`.
Search by project, component, resource or path. Try **Docker**, open
**Read registry evidence**, then follow **Family Nest**. Its project page
shows the requirements for hosting the site separately from the trip API
and iPhone app. Follow **Mac session** to compare those requirements with
the Milestones playtest.

- **Operations** distinguishes explicit hosting requirements from recorded
  use. The dates refer to observations in the [registry](../project-registry.md).
  Inner Sanctum makes no live project availability checks.
- **Shared locations** groups exact hosts and checkouts. Each project keeps
  its own routes and folders. Sharing a location implies no dependency.
- **Components** lists the parts of each project. Choose one to open its
  project page. Library search also includes component and resource names.

**View registry** opens the same snapshot used for these connections.
Individual resources and shared locations have bookmarkable links, such as
`/#connection=docker`. The browser can retain identifiers in history.
Following a bookmark still requires an unlocked workspace.

**Containers** opens `/#connection=docker`. It lists running and stopped
containers on the local Docker Desktop engine, grouped by Compose project.
Search by name, service, image, state or port. **Refresh** asks the engine for
another snapshot. If the engine is unavailable, the last successful check
stays labeled with its time. The [reader](containers.mjs) uses a fixed local
socket and `docker container ls --all` with a limited output format. It
doesn't inspect environments, logs or mounts, or control containers.
The dated registry evidence appears separately below the inventory.

Connections puts monitoring and inventory ahead of the project registry
records. The cards show counts from the latest snapshot in the tab when
available. Open a card for detailed counts, status, and timestamps.

### Saved network inventory

Choose **Network inventory** on Home, in Connections, in the project map's
**Sources** or in the Orb. Bookmark `/#connection=network-inventory` for the
overview. The Orb also accepts **firmware**, **time machine** and **network
storage**. Each view has its own bookmark, such as
`/#connection=network-inventory&view=versions`. Only the view name goes
in the link. Search terms, addresses and filters stay in the open panel.

- **Overview** shows the gateway reading time, connection counts and
  storage totals. Select a **Backup gaps** row to open its **Not configured**
  or **Blocked** records. Other recovery limits appear under **Backups**.
- **Equipment** lists devices and groups with a model, role, evidence
  source and date. Choose the component count to see that equipment's versions.
- **Interfaces** starts with the gateway's **Reported on** rows. Filter
  by status, likely role, repeated labels or **Needs identification**.
  Names can recur and a single device can have several interfaces. The
  interface IDs apply to one report. Names and addresses never supply
  device bindings or control destinations.
- **Storage** shows free and used space by source and volume. Count each
  volume once, even if several shares point to it. Unknown capacity stays
  unknown. A meter flags 10% free or less for review. Estimates can
  overlap and include files in use.
- **Backups** separates local copies, documented restore tests, exclusions
  and gaps. Open the evidence before relying on a copy. A restore test
  covers only the data and date described. Counts refer to records,
  which can describe different parts of the same system.
- **Versions** distinguishes installed readings, device advertisements,
  historical records and unknowns. Search the component, model, version
  or source. The date identifies the evidence for that row.

**Reload saved report** rereads one file on the Mac. Opening the inventory
adds no equipment queries, mounts, traffic collection, transfers or changes.
The separate [live gateway reader](#network-devices) keeps its own schedule.

The [report reader](network-inventory.mjs) accepts only `network-inventory.json`
in `~/Library/Application Support/Studio Readiness.noindex/`. Keep the
directory and file owner-only (`0700` and `0600`), outside Git. Do not link
the file or directory. Without a valid report the feature stays hidden at
sign-in. No other readiness file or archive shortlist is served.

Prepare the report separately using the [fictional example](network-inventory.test.mjs)
and the reader's schema. Review the text for private identifiers. Use a
report-specific alias, display name, optional private IPv4 address, status,
connection type and estimated role for each interface. Use an empty string
for an unavailable address or omitted label. Remove identifier suffixes
from display names and check the remaining text manually. Omit hardware
addresses, serial numbers, credentials, activity times, traffic, paths and
filenames. Use exact equipment names in storage and version rows. Record
the gateway time in Unix milliseconds, other evidence dates as `YYYY-MM-DD`,
sizes in bytes, an empty volume list for unknown capacity and `null` for
an unknown version. The maximum file size is 1,000,000 bytes.

Release and report activation require approval. `access: "local"` limits
even the summary to localhost. `access: "both"` also includes private
Tailscale HTTPS. Both include remembered browsers on the approved origins.
The server checks the report again on each authenticated read. Sign-in
returns only the summary. Leaving the panel clears the details; locking
clears the entire view. When narrowing access, lock open tabs as well as
replacing or withdrawing the file. Verify the allowed and denied views
after sign-in. Roll back to the previous approved file or its absence.

### Network Devices

**Network Devices** opens `/#connection=network-devices` in Connections when
the BGW320 reader is enabled. To opt in, set
`INNER_SANCTUM_NETWORK_DEVICES=1` in the workspace server's launch environment
(for example, `INNER_SANCTUM_NETWORK_DEVICES=1 npm --prefix workspace start`).

The server on the Mac reads the gateway's fixed local Device List once after
each unlock, including a reload that resumes a remembered sign-in. Use
**Refresh** in Network Devices for another check. It defaults to **Reported
on**. Select **All interfaces** to include previously seen records. One
device may have multiple interfaces. The timestamp is when the Mac read
the list; each row's last activity is reported by the gateway.
If a refresh fails, the unlocked tab keeps its previous snapshot and marks
it as such. The reader uses no router credentials, follows no redirects
and saves no device records to disk.

Choose **Start live traffic** to see household internet download and upload
rates and a separate table of Wi-Fi clients and Ethernet ports, busiest first.
Sending and receiving are from the device's perspective. Local transfers count
too, so the rows need not add up to internet usage. An Ethernet port combines
everything behind it. Names come from matching IP addresses in the device list;
use **Refresh** if addresses have changed.

The Mac reads the BGW320's broadband and LAN statistics independently, waiting
five seconds after each successful response. Rates average two readings;
`—` indicates a missing baseline or a counter reset. On December 25, 2026,
the home gateway took about 40 seconds per LAN read. Allow about 90 seconds
for initial device rates and 45 seconds between updates. Failed reads retry
after 30 seconds. Stop, leave the panel, hide the tab or lock to end polling.
A pending read can finish. The server shares samples across unlocked tabs
and discards each baseline after 90 seconds without a successful update.

**Route Health** opens `/#connection=route-health` when the
[Gatus pilot](gatus/README.md) is enabled. It reads the latest checks for
selected hosted routes from the Mac's loopback service.

**Packet Diagnostics** opens `/#connection=packet-diagnostics`. Load a
[summary from a saved Wireshark capture](gatus/README.md#packet-diagnostics)
to see packet counts, TCP flags, and busiest IP pairs in the unlocked tab.
The browser doesn't upload the summary.

### How the catalog works

The design borrows Backstage's [system model](https://backstage.io/docs/features/software-catalog/system-model/)
and [two-way relations](https://backstage.io/docs/features/software-catalog/well-known-relations/).
The existing Node app builds both views from the same records at sign-in.
There is no Backstage installation, separate catalog database or discovery job.

[Connections](connections.mjs) defines components within each registry alias.
An operating link requires a matching component, evidence date and quoted
registry sentences. If any change, the link drops out of the next snapshot
until reviewed. To maintain the list, check the registry entry, update its
mapping and run the workspace tests. Shared locations come directly from
the routing table. Adding a connection grants no new access to files or services.

## Interests and private shortcuts

Use **Add area** to save a topic, an optional question or note, phrases to
match in Reading, a review date and links to zero or more registered projects.
Home shows the first four highlighted active areas. Use the stars and arrows
in **Areas** to choose and order them independently of task highlights.
In the Orb, type `Interest` to see all active areas or search by name.
Selecting a result opens **Areas** at that entry. Notes and matching phrases
stay out of the Orb and the browser address.
**Areas** searches all topics, including paused ones. Edit, pause, resume or
remove an area there. Removing an area leaves the projects and originals intact.
The list starts empty. **ATProto Spaces**, **Atmosphere & ATProto** and
**Local LLM** shortcuts open separate editable drafts. The Local LLM
area links to the [integration plan](local-llm.md). Creating an area or
opening its brief makes no inference request.

Under **Synology NAS**, choose **Set up** and enter the private HTTPS address
for DSM or File Station. Examples include `https://diskstation.local:5001/`
and `https://nas.example.ts.net:5001/`. Use a trusted address reachable from
the device opening the link. Keep credentials, query strings and fragments
out of the shortcut. The browser opens it in a new tab on request. Synology
handles authentication. The shortcut alone grants no API access. The
workspace does no mounting, sync or file indexing on the NAS.

For a NAS that runs Tailscale directly, the owner can separately approve
one HTTP shortcut. Verify the peer in the Mac's Tailscale device list and
confirm the exact IPv4 address and DSM port with the owner. Only a local
call to `updatePreferences` can supply the `confirmedHTTP` option. The
saved root URL is the approval; web requests cannot grant it or change the
HTTP destination. Replacing or removing the shortcut clears the exception.

Connect Tailscale on the device opening the shortcut first. Tailscale
encrypts the connection between peers. HTTP provides no browser-level TLS
verification. Prefer HTTPS when DSM has a trusted certificate.

When the saved address points to the DSM root, **Open in DSM** on the Photos card asks
that same server and port to open `?launchApp=SYNO.Foto.AppInstance`. This
requires the package and a Synology account with access. DSM may prompt for
sign-in. The link carries no token. **Cloudflare Dashboard** opens
<https://dash.cloudflare.com/> in a separate tab. Both shortcuts wait for a
click, omit the referrer and leave authentication to the destination.

To use the dashboard on an iPhone, open the private HTTPS address with
Tailscale connected. Safari's **Add to Home Screen** keeps the address handy.

## Photo review

Choose **Review** beside **Photos** on Home,
search the Orb for `Photo review`, or open `/#photos=review`. You can also
open it from [Gather photos](#gather-photos) or [Locations and copies](#locations-and-copies).
From a project, **Review project images** opens all stages with that project
selected and suggested matches included. This view leaves the originals
and their albums in place.

To review a specific image, choose **Review this image** in **File X-Ray**,
**Locations and copies** or Gather’s **Photo info**. Review opens to that
image, even on a later page or if it has already been integrated. The
shortcut uses the current Mac index or the open selection in this tab.
If a rescan replaces the file, reopen it in Files to check the new version.

**Try it offline.** From the repository root with the workspace dependencies
installed, run `node workspace/photo-samples/offline.mjs --review`. The
printed `Photo-review.html` path is a temporary, owner-only file. Open it
without a server. It uses 14 public example records in three locations,
simulated camera details and no network access. Search for `bluebird` and
mark one copy reviewed. Choose **All** to see both copies again and
integrate the reviewed one. The second copy keeps its own status. Use
**Review suggestions** and **Check by evidence**. Uncheck **Project name
in path** to keep just the two Wildlife links. Confirm them, reselect the
batch, flag both copies for archive and undo the flag.
Practice progress files stay separate from dashboard records. The
offline example excludes frame sharing.

### Find images

- **Mac Studio:** With no Gather selection, Review tries the
  [existing Mac index](#files-and-media-assets-on-this-mac). **Read Mac
  index** also adds it to a selection. This metadata request cannot start
  or prolong a scan. If the index is unavailable, **Open Files** can build
  one. Check the date, unreadable roots and **Missing project folders**.
  A project with several folders appears in that list if even one is
  missing. Hidden files, application libraries and the other Mac
  exclusions still apply.
- **Gather:** Add local files, exported folders or saved inventories in
  Gather, then choose **Photo review**. A saved record can show dates,
  camera and lens even when its drive is disconnected. Reconnect files in
  Gather for previews. Keep the [original inventory](photo-inventory.md#gather-inventories)
  to recover those same entries. Picking files again creates new entries.
  Gather examples stay out of dashboard totals.
- **Synology:** Choose **List Personal**, **List Shared** or **NAS folders**.
  A folder covers its direct children. Inventory subfolders separately.
  **More** continues up to 480 entries at a time. Only the latest batch
  for that location is browsable; earlier batches keep their counts and
  decisions. Start again from the beginning to revisit them. A direct
  jump from Gather carries over its selected listings and checks the
  current connection. Leaving Review clears its NAS listings and images.

**View images** jumps to the grid. On smaller screens, expand **Filters**
for more search options. On phones, **Locations, lists & progress** opens
the sidebar, including **Images by project**. Search the open
listings by name, folder, project, tag or available metadata. Filter by
format, location, stage, project or flag. Once images have private tags,
choose **Review tags** to match an exact tag across the open listings or
find images with **No review tags**. This filter ignores filenames and
provider tags. Sort by location, name, newest file or largest file.
**Large thumbnails** gives each image more space.
Choose a thumbnail to see details, then open it for a larger view. The
preview shows the file's location, stage, tags, flag, linked projects
and suggestions. Swipe or use the arrow buttons or left and right arrow
keys to move between images, even across pages of 12. Tap a detail or
press **Z** to zoom. Scroll or use the arrow keys to pan, then tap or
press **Z** again to fit the image. Zoom uses the preview already on
screen. Check **Select** or press
Space on the focused checkbox to build a batch. Esc returns to the
current thumbnail with your selection intact.

Synology Photos supplies its existing previews. **Read camera details**
requests available EXIF fields. For File Station, choose **Create preview**
or confirm a page of previews. Stepping through larger previews leaves
unrequested File Station images as placeholders. The Studio requests
[embedded JPEG ranges](file-station.md#canon-range-requests)
for eligible CR2s. It reads other supported files in memory, up to
32 MiB each. The [image list](public/photo-files.js) recognizes common
stills, camera RAW, layered and vector artwork, icons and textures by
extension. Illustrator, EPS, Affinity Designer, Sketch and Figma files
appear here and stay under **Design** in Files. These and formats such
as PSB or JPEG 2000 can be listed without a working preview. Page-layout
documents and 3D models stay in Files. Unknown extensions can be missed.
Use Gather to inspect videos, sidecars and possible pairs.

### Review images in batches

Check individual images or **Select page**. The selection follows you
across pages. To select a range, check the first image, then Shift-click
the last checkbox, even on a different page. Shift-click a checked box
to clear a range. **Select all … results** includes every page when the
filtered list has at most 500 images. For larger lists, start with
**Select a group**. Choose a range of up to 500 in the current sort order
and check its first and last files. The contact sheet opens at the start
of that group. A new search, filter, sort or listing clears the selection.

Choose **View … selected** to step through just your batch in the current
sort order. Uncheck an image to leave it out. While the viewer stays open,
you can go back and check it again. Close the viewer and open it again to
see only the remaining selection.

After an edit, **Reselect last batch** includes images that already had
the chosen value and skips any you explicitly unchecked. The button
shows how many still match the current filters and selects only those
images. If you just marked a batch Reviewed in **Needs review**, choose
**All** to bring it back into view.

| Action | What changes |
| --- | --- |
| **Tag selected** | Enter comma-separated tags or reuse tags from other batches in the open listings. Review shows how many selected images have each tag and how many would change. Each image holds up to 32 private tags of 64 characters each. Provider tags stay intact. |
| **Review selected** | Mark inspected images Reviewed. Already reviewed or integrated images keep their stage. |
| **Integrate selected** | Add the selected images to the curated album picks. |
| **Reset status** | Return just the Integrated picks to Reviewed, or send every selected Reviewed and Integrated image back to Needs review. Both choices remove the affected album picks and preserve tags, project choices and flags. |
| **Link projects** | Check suggested links or choose one or more projects manually for the selection. Existing links stay in place. |
| **Saved project choices** | Reset checked confirmations or dismissals, even after reopening progress. This appears when the selection has editable project decisions. |
| **Flag selected** | Check affected projects, suggestions and album picks. Choose **Keep**, **Flag for archive**, **Flag for deletion** or **Clear flag**. |

Advancing to Reviewed or Integrated requires a successful preview during
this visit. You can correct an earlier status with **Reset status** after
reopening progress, even if the preview is no longer available.
**Next page needing previews** finds selected images on other pages.
Check the count in the confirmation dialog: a missing preview or an
existing status can leave some rows unchanged. Listed-only images still
accept tags, flags and project links. **Undo** restores the previous
values for the last edit while the listing stays open, even after autosave.
For example, if 12 of 14 images are tagged **Landscape**, choose that
tag and **Add tags** to update the other two. Undo affects just those two.

### Check project use and file decisions

For a first pass, open **Images by project** under **Locations**. The list
separates recorded links from suggestions across all stages in the open
listings. An image used in three projects counts in each row and once in
the overall total. Choose a project to see its matches, then use **Review
suggestions** to confirm links for just that project. Choose the count
beside a project to inspect its archive and deletion candidates, including
unconfirmed matches. These shortcuts replace your filters and clear the
current selection.

Choose **With suggestions** to revisit every image with undecided project
links, including images already linked to another project. **Project
matches flagged for archive or deletion** brings together candidates
from all projects. **No link or suggestion** excludes both
recorded and proposed matches. **No recorded link** can still show
suggestions. Check the underlying evidence before making a decision.

1. Choose **All** to include every stage. Inspect **Project use** for a
   file's project folders, project cover, exact catalog artwork paths,
   current File X-Ray links and earlier confirmations. Follow a project
   name to see its page.
   **Find in Locations and copies** opens the same Mac or Gather record
   for a closer look at copies and their checksums.
2. **Review suggestions** groups likely links by project and explains
   each match. Checking images narrows this action to **Suggestions for
   selection**. Its count shows how many checked images have suggestions.
   Both this button and **Link projects** respect the current project
   filter. **Clear selection** brings back suggestions for the full results.
   For example, if a proof in one project is **Derived from**
   a drawing in File X-Ray, Review suggests that project for the drawing.
   It follows only direct file relationships. Other clues include a Gather
   grouping, matching checksums and sizes, a distinctive artwork filename,
   a matching filename and size, or a project name in a path or Gather
   source name. For a camera roll with generic filenames, include a
   distinctive project name in **Source name** when adding the files
   to Gather.
   A layered original and a published image can also match by a
   distinctive name shared across formats when it points to one project.
   Check a whole project or individual links. When the reasons vary, use
   **Check by evidence** to select links across projects. For example,
   choose **Uncheck all**, then check **Matching checksum and size** to
   review those copies first. Check the link and image totals before
   choosing **Confirm links** or **Dismiss suggestions**. For more than
   500 matching images, use **Suggestion group** to jump ahead or go back.
   Only the displayed group changes. Reopen the dialog for remaining
   matches. Unsaved checkbox choices last until the dialog closes.
3. Choose **Add project** for a missing link. Remove a confirmation or
   restore a dismissal in the image details. To correct a batch, filter
   by **Confirmed in Review** or **With dismissed suggestions**. Select
   the images and open **Saved project choices**. Check individual choices
   or a whole project. If you see both confirmations and dismissals, use
   **Check by decision** to choose one kind. **Reset checked choices**
   removes just those decisions. Suggestions can return. Links from
   project folders, catalog artwork and File X-Ray stay in place.

   A project filter shows recorded links; enable **Include suggested
   matches** to widen it. Choose **Multiple project links** to find
   shared files. **Covers and posters** includes custom covers and exact
   catalog poster or fallback paths. The latter can still be listed when
   a different image is currently on display.
4. Before flagging a batch, expand **Check files and project use**. Check
   each file’s location, stage, existing flag, projects and suggestions.
   Review calls out custom covers and catalog poster paths separately.
   Uncheck individual files or use **Uncheck project matches** to set
   aside every linked or suggested image. **Uncheck album picks** leaves
   Integrated images alone. **Uncheck kept images** leaves earlier Keep
   flags intact. **Check all images** restores the full batch.
   Counts and project names update as you choose. If another project
   match arrives before you apply a flag, check the new suggestion and
   choose the flag again. If Mac files aren't included, choose **Read Mac
   index** under **Locations** to compare open Gather or NAS images with
   the indexed project files. The new listing clears the selection.
5. Use **File decisions** to revisit archive and deletion candidates.
   Flags are reversible reminders. They never move, archive or delete
   files or remove album picks. **No recorded link** can mean incomplete
   coverage. Check missing listings, project use and backups independently
   before acting on a flag.
6. **Export flagged list** downloads unencrypted JSON for all archive and
   deletion candidates. It includes stages, tags, recorded project links
   and separate suggestions where available. It also records the scope
   of the project check and warns about missing folders. Open listings
   can supply names, paths and folder labels. Earlier records may have
   only an ID and saved decisions. Relist their sources for current
   evidence. Keep this list private; it contains no photos or reader
   permissions.

**Continue** on Home or **Back** from a linked project can restore the
last Mac or Gather image and its filters if the same record is still
available. Search terms, NAS listings and pending selections are excluded.
Reopen a NAS location separately.

### Track progress

1. Add unopened drives, cloud libraries, cards, phones or physical albums
   under **Still to inventory**. These reminders have no image count.
   Remove a reminder once its records are listed.
2. Review opens in **Needs review**. Choose **Reviewed** to leave an
   inspected image out, or **Mark integrated** to pick it directly once
   the preview works. Both decisions remove it from the queue. Choose
   **All** to see all stages. **Reset** returns an image to Needs review.
   Select several images to review or integrate them together.
3. The chart counts image records across all listed locations, including
   earlier listings outside the current view. A location reaches **Reviewed**
   or **Integrated** only with a complete listing and all its records at
   that stage or beyond. **Partial** flags gaps, changing counts and
   unfinished batches. A complete Gather listing covers just that selection.
   RAW and JPEG, edits, exports and overlapping locations can all count
   separately. [Archive coverage](global-photos.md#measuring-photo-review)
   and verification of copies are separate questions.
4. Decisions, reminders and review tags **autosave** after a short pause.
   Wait for **Autosaved privately** before locking or reloading. Browsing
   alone does not save a new listing. **Save progress** saves immediately
   and adds a checkpoint. Photo Review restores the workspace host’s
   private copy on first opening after unlock. A stale tab cannot overwrite
   another tab’s save; **Load saved progress** restores the latest copy.
5. **Import progress** opens an existing progress download in the current
   tab. Confirming the import enables autosave for those decisions. **Export
   progress** makes an optional unencrypted backup. Reopen inventories or
   list sources again for previews. Offline practice still saves and opens
   files, and locking or reloading discards unsaved work.

The [progress file](public/photo-progress.js) holds labels, reminders,
record identifiers, stages, tags, flags, confirmed and dismissed project
aliases, copy identifiers and up to 365 checkpoints. Version 3 reads
versions 1 and 2. Suggestions and their evidence are computed again from
open listings. Limits are 20 MiB,
250,000 image records, 2,000 listed locations and 2,000 reminders. It omits
file rows, media, credentials, checksums and access handles. Folder names
from File Station appear only while connected. Their short labels in the
file match **Saved as** in the details pane. Treat user-entered labels as
private. The file cannot authorize reads or certify a backup.

**Duplicates.** Needs review hides known exact copies of reviewed or
integrated files. Uncheck **Hide exact copies** to see them. Each copy
keeps its own decision and tags. Matching uses a derived identifier from
the full file’s SHA-256 when available: Mac thumbnail reads, whole-file
File Station previews and checksummed Gather entries. Older decisions can
gain identifiers when you reopen their previews. Unknown matches, similar
photos and preview-only sources stay visible. No separate archive scan runs.

### File a curated album

For a single frame photo, select an unflagged Integrated image with
a working preview. **[Prepare for Aura](home-assistant.md#share-one-reviewed-photo)**
appears when this dashboard has Aura access. Inspect the new JPEG before
sharing or downloading it. Downloaded copies remain after lock.

1. In **File decisions**, choose **Show album picks** to clear other
   filters and see Integrated images in the open listings. Reviewed images
   stay where they are and are excluded. Leave inaccessible images in
   **Needs review**.
2. Choose **Export album picks** for an unencrypted JSON handoff of only
   Integrated records across all locations, including earlier batches.
   It includes review tags. Open listings can supply filenames, paths or folder labels, size and
   modification time where available. If a pick has only a review ID, relist
   the source and export again. A Gather inventory can describe a file that
   is disconnected. This export is separate from **Save progress** and
   contains no images or access handles.
3. In the approved private Synology folder, reuse exact copies and copy
   only missing files. Read each NAS copy back and compare it against the
   source by size and SHA-256. File the album details and verified NAS paths
   in Personal OKF through the guarded writer. Keep the files on the NAS.
   The Review page prepares the handoff; it does not perform the transfer or
   file the OKF record.

## Gather photos

Unlock the dashboard and choose **Photos** on Home,
search for `Gather photos` in the Orb or open `/#photos=gather`.
**Sample** opens the [original album demonstration](#try-the-photos-sample)
at `/#photos=sample`. Gather opens without importing anything.
Testing the NAS picker with live files or trying personal media requires
separate approval of the exact target, action, verification and rollback.

### Try Gather offline

From the repository root with Node.js 22.13+ and the workspace dependencies
installed, run `node workspace/photo-samples/offline.mjs --gather`. Open
the printed `Gather-photos.html` path. The [builder](photo-samples/offline.mjs)
embeds the viewer, examples, fonts and **Guide** in an owner-only file
(`0600`) in a fresh temporary directory. It needs no running dashboard,
sign-in or NAS. The offline page blocks network requests.

1. In an empty view choose **Try a collection**. Grand Teton, Glacier and
   Travel picks contain 15 entries: 14 WebPs and one MP4 or WebM clip.
   Gather reads the [bundled media](photo-samples/README.md) as files
   without the sample catalog's fictional dates and camera settings.
2. Open the mountain bluebird. Mark it as a favorite, choose **Compare**
   to pin it and select another still on the filmstrip. Close the viewer,
   filter by **Videos** and play the clip.
3. Choose **Check for matches → Check files**, then filter by **Matching
   checksums**. `Mountain bluebird.webp` and `Bird study.webp` have the same
   bytes. Both remain in the grid.
4. Choose **Save inventory → Download list**. Reload, choose **Open saved
   inventory** and select the download. Use **Reconnect files → Reconnect
   examples** to see the media again. The favorite stays with its own entry.

To try a Canon preview offline, choose **Add source → Choose files**,
select a disposable, nonpersonal `.CR2` and choose **Add to view**.
Open a **CR2 · Preview** tile. In **Photo info**, the **Displayed** field
should read **Embedded camera JPEG**. Try **Compare** with a bundled still.
The collection includes no RAW files. The separate **Sample** album
simulates RAW sources.

### Try the Canon contact sheet offline

Run `node workspace/photo-samples/offline.mjs --canon` from the repository
root. Open the printed `Canon.html` file. This private development study
has no network access, bundled camera files, sign-in or connection to the
dashboard. Use disposable local examples. Individual files can arrive
without their parent path, so the viewer cannot check which folder they
came from. Selecting a cloud file can cause the provider to download it in full.

1. **Choose CR2 files** opens up to 500 selected files, 12 per page.
   Search by filename. Each visible tile requests the small JPEG stored
   by the camera. The caption shows the original's size and how much of
   the file the viewer requested for that tile.
2. Open a tile, even one marked **Thumbnail unavailable**. The camera
   may still have supplied a larger JPEG. **Photo info** shows the
   displayed dimensions and the bytes requested for that preview.
   The byte count excludes the tile and any extra reads by the device.
3. Choose **Compare** to pin one frame and use the filmstrip or arrow
   keys to change the other. **Zoom** shows the selected frame alone.
   Closing returns to its tile. Replacing or clearing the selection,
   reloading or leaving the page releases the file references and clears
   favorites. The original files stay in place.

The [contact sheet](photo-samples/canon.js) requests slices in the browser.
It saves no catalog or thumbnails. In a separate [local SMB test](global-photos.md#encrypted-smb-for-canon-previews)
the Studio read ranges over an encrypted connection and returned temporary
JPEGs. Both show the camera's rendition. Checking the original or applying
RAW edits requires a separate workflow.

### Review local files

Use disposable exports for testing. **Choose files** or drop individual
files. Where supported, **Choose folder** includes subfolders. Review the
count, size and skipped entries, name the source (up to 80 characters)
and choose **Add to view**. Use **Add source** to combine selections.
For example, naming a selection **Family Nest proofs** can suggest
Family Nest for every image in [Photo review](#photo-review). Check the
suggestions before confirming them.

The limit is **500 items per tab** across files, examples, saved records
and NAS previews. A batch must fit before the picker skips hidden paths,
protected stores and known application packages. Keep `OKF/`,
`SourceFiles/` and library packages out of the picker.
Individual files can arrive without their parent path. For Apple Photos,
use an exported folder.

Search by name, source, date or camera. Filter by format, **Favorites**,
**Undated** or **Needs review** and group by date, source or name.
The [metadata reader](public/photo-metadata.js) checks at most the first
512 KiB of a still for JPEG, TIFF (including some RAW), PNG or WebP details.
It skips GPS and leaves missing capture dates undated. Previewing or playing
a file can read more. Browser support determines image and video playback.
Gather lists non-RAW stills without previews if the file exceeds 64 MiB
or its known dimensions exceed 100 megapixels. Sidecars and unknown
formats also stay listed without previews.

**Local Canon `.CR2` previews** use the camera's embedded JPEG. Gather
looks for a single JPEG strip identified by the first TIFF directory
(IFD0) within the first 16 KiB. The strip can be farther into the file.
The strip can be up to 12 MiB and the JPEG frame up to 40 megapixels.
Even a `.CR2` over 64 MiB can have a preview. Other local RAW files and
CR2s without a usable JPEG stay listed under **Needs review**.

Gather uses the JPEG's orientation when available and otherwise uses the
CR2 orientation. It makes a thumbnail up to 540 pixels on the long edge
and a copy up to 2,048 pixels for viewing, zoom and comparison.
The **Dimensions** field and saved inventory use only the dimensions
reported in the CR2 metadata. Gather leaves missing values blank because
the embedded JPEG can have different dimensions.
Gather doesn't decode or validate the RAW sensor data or apply sidecar
edits. Open the original in a RAW editor to verify resolution and edits.

**Possible pairs** suggests companions by filename stem within one source
and folder, including names such as `frame.dng` and `frame.dng.xmp`.
**Check for matches** uses Web Crypto to read every eligible unchecked
local file across all sources, even when filtered. This includes recognized
sidecars and RAW files with or without previews. Empty files, unknown formats,
files over 32 MiB, records without files and NAS previews are skipped.
Larger videos may still play. Matches require equal sizes and identical
SHA-256 checksums of the entire files, including all RAW data. A saved
checksum reports an earlier read. Keep every copy and verify
[NAS copies and backups](photo-inventory.md) independently.

**Immich formats** counts final filename extensions in the **current
filtered view** against a [static Immich 4.0.1 list](public/photo-formats.js).
XMP sidecars and unlisted files count separately from listed media.
The report runs in the tab, including offline. It contacts no Immich
server and cannot establish import, decoding, edit or playback support.

### Save and reconnect a private inventory

Gather keeps local selections and favorites in this tab. It never uploads
local files or sends their names, inventories or searches to the server
or Chat. Selecting cloud or network files may cause the device to download
them. Choose **Clear all → Clear view**, lock, reload or close the tab to
discard the selection. Originals and downloads stay in place.

**Save inventory** downloads all local and example sources, including rows
outside the current filter. The [version 1 JSON Lines file](public/photo-inventory.js)
(`Photos-YYYY-MM-DD.jsonl`, up to 8 MiB) is **unencrypted**. It includes
source labels, names, relative paths, sizes, timestamps, selected capture
details, favorites and available checksums. It contains no media, file
handles or NAS sources. Keep it in private, encrypted storage outside Git,
sync, workspace search roots and the knowledge stores.

Check files before saving if you want to reconnect them. Opening a complete
list restores records only. Gather rejects overlapping record IDs.
**Reconnect files** requires Web Crypto and asks you to choose the source
again. A relative path must be unique in both lists and match exactly,
including case. Size and a fresh full SHA-256 must match the saved values.
Gather rebuilds eligible previews from the reselected files and keeps the
saved details and favorites. Unmatched or unchecked entries stay detached.
This includes any `.CR2` over 32 MiB, even if you saw its camera JPEG.
Add those files as a separate source to review them. Nothing is merged,
deleted or written to originals.

### Add NAS previews

With a DSM root saved, the signed-in dashboard offers two choices at the
start or under **Add source**. Both use the [Mac's DSM session](#dsm-sign-in-on-the-mac)
and require the corresponding account rights. For a fresh code, reconnect
in **NAS files** or **Synology Photos** first.

- **Synology Photos → Personal** or **Shared** adds up to 24 timeline
  items at a time. Use **Add source** again for the next page. These are
  existing Synology still previews, including for videos. Dates use your
  device's time zone. Use DSM for originals and playback.
- **NAS files · Mac Studio** browses [File Station folders](file-station.md#mac-studio-previews-in-gather).
  Check up to 12 eligible stills on one page, then choose **Create previews**.
  The tab receives temporary JPEGs and limited capture details. The view
  holds up to 24 Studio items, including failed renders.

**Canon CR2.** Select files marked **Camera JPEG**,
including originals over 32 MiB. The Studio reads the start of each CR2
for the grid. Open a tile to request the larger embedded image. If the
small thumbnail is missing, try opening the tile anyway. Choose **Compare**
to pin a photo, then use the filmstrip or arrows to change the other one.
**Zoom** returns to one image. The Studio reads other supported stills
in full, up to 32 MiB each. **NAS files** also links to **Gather photos**;
choose the folder again there. The link carries no path or selection.

**Displayed** identifies the source as **Synology still preview**,
**Mac Studio · JPEG preview** or **Embedded camera JPEG**. A preview
cannot confirm a full RAW decode, original integrity or sidecar edits.
Leaving Gather clears both NAS sources and their favorites. A detected
access change can also clear them. Local selections survive navigation
within the unlocked tab. Neither NAS source participates in checksum
matching, pairing, reconnection or inventory downloads.

## Try the Photos sample

For a standalone copy, run `node workspace/photo-samples/offline.mjs`
from the repository root with the workspace dependencies in place. Open
the printed `Photos-offline.html` path in a browser. The file includes
the sample media, viewer, fonts, credits and **Guide**. It needs no
sign-in or network, uses a still emblem and has **Reset** in place of
Home. The builder writes an owner-only file in a new temporary directory.
Run it again to recreate the sample.

In the checkout, sign in and choose **Sample** beside **Photos** on Home, search
for `sample library` in the Orb, or open `/#photos=sample`. The
[22 photographs and eight-second clip](photo-samples/README.md) are bundled
with the app. You can try this without a NAS connection. Here is a short
review sequence:

1. Change the thumbnail size and jump to July 2026. Select **Undated**
   under Year to find the scan. On a phone, expand **Filters** first.
2. Clear the filters. Search `Canon bird` and open the bluebird. Inspect
   its two example source files in **Photo info**. Choose **Compare** to
   see a sample edit beside the preview. On a narrow phone they stack.
3. Favorite it, add it to **By the water** and choose **Set cover**.
   Close the viewer, then open **Albums** to see the new cover.
4. Choose **Videos** and play the Yellowstone clip. In **Needs review**,
   find the missing motion companion and the pending backup.

Use the filmstrip, swipe a still or press Left/Right to move. **C** compares,
**Z** zooms, **F** toggles the favorite and **I** shows details. With the
zoomed image focused, arrows pan. Escape dismisses a phone info sheet or
closes the viewer. The viewer follows the selection you opened; the grid
updates when you close it. Changes stay in this tab until lock or reload.

The original sample's RAW and Apple ProRAW filenames (`.NEF`, `.CR3`,
`.DNG`) are fictional. All stills use WebP previews, including HEIC and
Live Photo examples. Camera settings, capture dates, edits and copy
statuses are illustrative. Video playback uses a local MP4 or WebM. This
exercise cannot establish native format support, original quality, NAS
coverage or backup recovery. The proposed [one-album trial](global-photos.md#first-trial-and-rollout)
requires separate approval.

The catalog arrives with the signed-in snapshot. The sample reads only
fixed sample IDs through the protected preview endpoint. It never asks
DSM for an item or saves changes. The sample directory is excluded from
the Mac file index, recent files and project **Media assets**.

## Browse Synology Photos

When the saved DSM root and private credentials match, the [reader](synology.mjs)
connects from the Mac on visible Home visits, including remembered sign-ins.
The **Synology Photos** card shows counts when available and up to three
thumbnails per library, newest capture first. Leaving Home or hiding the
tab releases the card's images. Select **Personal**, **Shared** or
**Browse photos**, or open `/#photos` or `/#photos=shared`. The dashboard
has no Photos upload, edit, share or delete actions.

- Switch between **Personal Space** and **Shared Space**. Browse the
  newest items first, recently added media, folders, people, places,
  subjects and tags. Select a name in the path to go back up a level.
  **Search this space** queries DSM. Switching spaces repeats the search.
- Under **Personal Space**, **My albums** and **Shared with me** use the
  account's album lists. **Shared Space** browses the shared folder tree.
  Synology permissions determine which views are available.
- Select a thumbnail for a larger preview and available metadata. Use the
  arrow keys for adjacent items on the page. Videos show stills. **Open
  in DSM** opens the original app separately for playback and originals.
  See [read tests, API versions and the CRUD reference](synology-photos.md)
  for the features tested with a live library and those tested with fixtures.

The [global photos plan](global-photos.md) keeps storage on Synology.
An [isolated File Station test](global-photos.md#canon-cr2-on-synology)
displayed all five public Canon CR2s using temporary Studio processing.
The [encrypted SMB rehearsal](global-photos.md#encrypted-smb-for-canon-previews)
used a local server and five public CR2s. Their thumbnails required
120,341 file bytes. The [SFTP experiment](global-photos.md#sftp-over-tailscale)
also ran locally. DSM reported SFTP disabled on December 23. The dashboard
has no SMB or SFTP connection. Further live tests need separate approval.
The [Immich trial](immich/README.md) is paused. The dashboard has no
Immich connection. See the [viewing tests](global-photos.md#photos-and-video-playback)
and [album organization](global-photos.md#organize-once). Home's photo counts
cover the connected Synology spaces only. Use the [inventory procedure](photo-inventory.md)
to plan verification of originals outside the dashboard.

## Browse NAS files

Select **Browse NAS files** on the card or open `/#nas`. File Station
lists the DSM account's shared folders on demand. Open a folder, then
filter its children by name or pattern such as `*.jpg`. The path buttons
return to a parent folder. Counts include entries excluded by the reader.
Folders are paged in groups of 48. There is no recursive scan, mount,
automatic download or NAS connection from the browser itself.

Select an eligible file up to 32 MiB here to read its bytes into browser
memory. Common raster images and small text files have inline previews.
For a JPEG rendered on the Mac, see [Gather's Studio previews](#add-nas-previews).
**Save a copy** writes to the browser's downloads. Locking cannot recall
those copies. Use DSM
for larger files and missing metadata. File Station has separate rights
from Photos. Its [read methods and CRUD guide](file-station.md) explain
the limits and the checks needed for a separate write-capable application.
NAS content is excluded from Chat. See the [Lightroom bulk export
procedure](lightroom.md#bulk-export). Adobe is not connected.

### DSM sign-in on the Mac

The NAS shortcut must be the exact private DSM
root, including scheme, port and trailing slash. Keep `workspace/.env`
as an owner-only regular file (mode `0600`, no links) on the host Mac.
The reader parses these names with Node's dotenv syntax:

| Name | Contents |
| --- | --- |
| `SYNOLOGY_DSM_URL` | Approved DSM root, matching the saved shortcut |
| `SYNOLOGY_DSM_ACCOUNT` | DSM account with only the required Photos and File Station rights |
| `SYNOLOGY_DSM_PASSWORD` | DSM password |
| `SYNOLOGY_DSM_DEVICE_ID` | Optional trusted-device ID issued by DSM for Inner Sanctum |

**This file is plain text.** Anyone who obtains it may be able to sign
in with the account's full privileges, including any write access. Keep it
out of Git, shared backups, browser files and shell commands. Never store
the authenticator setup key, OTP or session token here. The Mac reads only
the named values for this service and never exports them to child processes.
The file scanner excludes `.env`. An HTTP connection also requires the Mac
to see the approved IP online via `/usr/local/bin/tailscale`.

If DSM asks for a fresh code, enter it in Photos or NAS files. The code is
used once. **End DSM session** drops the shared connection for all dashboard
tabs and asks DSM to sign out. After this or a failed sign-in, automatic
login pauses until you connect explicitly or restart the server. Leaving
the view clears this tab's search,
previews and results. The Mac attempts logout when the last participating
dashboard grant closes or locks. It also drops a session if the shortcut
changes or the credentials file changes on the next request. Revoking
device trust is separate: remove **Inner Sanctum** in DSM's account
security settings and remove the device ID from the file. To disable
the reader, end the session and remove the DSM entries on the Mac.

## Home feeds

The first visible Home visit in a signed-in tab loads the available panels,
including after automatic sign-in. GitHub Trending waits for a request.
There is no extra dashboard passkey
check. Returning from another page leaves the loaded feeds in place.
[Cloudflare](#cloudflare-on-home) checks the connected account's inventory
every 30 seconds while Home is visible. These panels supply no data to Chat.

**Google Calendar** shows up to five ongoing or upcoming personal events.
**Overlapping times** marks intersecting timed events, including overlaps
with a later row outside the five shown. All-day entries and zero-duration
reminders do not count. Open **Looking ahead** for the full 90 days.
**Refresh calendar** checks Google again. **Clear events** removes calendar
entries from the banner, Home, Looking ahead and Weekly review in this tab
until you load the calendar again, reload or sign in again.

### Inbox

Choose the envelope in the banner to jump to **Inbox**. The optional
[mailbox.org reader](mailbox.md) checks **INBOX only**. The panel shows
the total, the unread count when available and up to eight messages,
newest arrival first. Each row shows sender, subject, date and unread
status. A dot marks unread mail. The banner badge shows the whole
folder's unread count, capped at **99+**. A missing badge can mean zero
or an unavailable count. **Open webmail** opens mailbox.org separately.

The protected `POST /inbox` accepts only a load request from a signed-in
tab. The Mac reads a dedicated IMAP app password from its login Keychain.
Without that item, Home makes no IMAP connection. If setup is missing
or sign-in fails, see **Setup guide**. The [reader](mailbox.py) opens
INBOX read-only and requests just flags and selected headers, preserving
unread status. The password itself may allow broader access. No bodies,
attachments or remote images are fetched. The workspace keeps the preview
in memory and out of search, Chat and the knowledge stores.

Use **Refresh** for another check. There is no polling. **Clear inbox view**,
hiding Inbox in **Sections**, going offline or locking cancels a pending
read and clears the rows and badge. Showing Inbox again in the same
unlocked tab leaves it clear until **Refresh**. A new signed-in Home visit
after reload or unlock can read it again. For a new connection or to
remove an existing one, see [verification and revocation](mailbox.md#verify-or-revoke-access).

### Bluesky

**Following** is the default. It shows up to 12 public posts, newest first.
The [Mac reader](bluesky.mjs) uses the owner's fixed account identifier
(DID) to check up to two pages of 100 public follows. It requests eight
recent entries per eligible author and verifies authorship. The panel
flags incomplete coverage. Choose **Discover** for up to 12 posts in
Bluesky's public Discover order. Select a post to open the original, or
**Account & my posts** for the profile and signed-in timeline shortcuts.

Both feeds use public requests without account credentials or Spaces
authorization. Home displays plain text, omitting replies, reposts,
labeled posts and authors, and media embeds. The browser contacts Bluesky
only when you open a link. The Mac caches the two feeds separately for
five minutes. **Refresh** and retries after incomplete or failed checks
can request new posts after 30 seconds. If a check fails, the panel shows
the time of any retained results. Following never falls back to Discover.

### Headlines and Hacker News

**Feeds** starts with all eight [publishers](#reading-sources), newest
first. Filter by publisher and use **Previous** and **Next** to browse
12 headlines per page. **My interests** appears when a title or source
matches an active area. It filters the current selection locally, includes
all matching areas and excludes paused ones. Short uppercase acronyms
match whole words.

Choose **Hacker News** for **Top** (front-page order) or **New** (newest
submissions). Each list requests the first 30 stories and shows up to
12 per page on Home. The ranks refer to the original list, so filtering,
unavailable stories and duplicate links can leave gaps. Open the comment
count for the discussion. **Feeds** returns to your publisher selection.

Select a headline to open the original in a separate tab. Choose
**Open in Reading** to continue with the selected source or **Saved & notes**
to revisit your research. Home and Reading share the Hacker News order in
this tab. A new tab, reload or fresh unlock restores the defaults:
Bluesky **Following**, Headlines **Feeds** and Hacker News **Top**.

### GitHub Trending

On Home, choose **GitHub Trending → Load rankings**. You can also open
the panel from **Sections**, **Sources** or the Orb. The [reader](trending.mjs)
requests GitHub's public [Python · This month](https://github.com/trending/python?since=monthly)
page anonymously from the Mac. It keeps GitHub's order, shows up to 25
repositories six at a time and separates monthly stars from total stars.
Repository links open GitHub in a separate tab.

**Refresh** reuses the server's in-memory result for 15 minutes after each
attempt, including a failure. Page markup can change. If a check fails,
the panel labels any retained rankings as stale and shows their check time.
The request carries no dashboard credentials, interests or project data.

## Planning and reading

Home links to six views. A project name opens the project; select the rest of the
row to edit its plan. **Refresh plans & tasks** reads current planning data
and both enabled task sources. Reload to pick up area edits from another tab.

- **Overview** (`/#overview`) puts highlighted tasks and research interests
  above all projects. Search projects, goals, next steps and registry text.
  Filter by plan status or **Due or overdue**. **Priorities first** leads
  with due dates and highlighted next tasks. You can also sort by name or
  latest registry entry. A target month alone never counts as overdue.
  Until you add a plan, the progress column shows the dated registry
  entry. Saving a plan records your review date and leaves **Registry**
  available below the row. Check Services separately for current health.
  Open plans also appear on Home. A project's **Related work** links to
  its notes, available tasks and active research areas.
- **Quick notes** (`/#notes`) keeps [private notes and web links](#quick-notes).
- Select an open task for the project's next step. Choose **Edit next step**
  or **Plan next step** in the task editor for a private action and follow-up
  date. If a task moves, closes or becomes unavailable, the plan keeps the
  reference until you choose another task. Highlighting a task leaves the
  selected next step alone. Edit the original task to change its actual due
  date or notes. Shared edits still require confirmation.
- **Looking ahead** (`/#ahead`) lists open task deadlines, project milestones
  with firm deadlines, review dates, follow-ups and personal calendar events.
  A target month appears separately without an invented deadline.
- **Weekly review** (`/#review`) includes overdue items and dates through the
  next seven days. It also flags missing plans, goals and next actions,
  waiting projects without a follow-up, and active or waiting plans last
  reviewed more than seven days ago. **Hide others’ tasks** filters both
  date views. Paused projects can retain a return date.
- **Reading** (`/#reading`) shares Home's headlines and includes saved items
  and notes. **Refresh all** requests the eight public feeds and the selected
  Hacker News list. Choose **Hacker News** to switch between **Top** and
  **New** or refresh just that list. Choose **Feeds** or a publisher for
  the feed list, or **Saved** to revisit your references. Reading starts
  with up to 30 items. **Show more** adds up to 30 more. **Sources and
  last checks** shows timestamps and an OPML download.
- **Account & Spaces** (`/#account`) has a [read-only Spaces browser](#at-protocol-spaces).
  The Bluesky, Leaflet and Reading Room shortcuts open in their own tabs.
  Use those apps for the full signed-in timeline, personal feeds and
  subscriptions.

Select **Read** on an interest to match its name or any comma-separated
phrase against headlines and source names in this tab. **Save to research**
keeps a reference, optional note and links to interests. **Draft task**
opens the existing task form with a title and, for an article, its public
link. The draft starts in Personal and leaves out private annotations.
Review the destination and content before choosing **Create task**.

The [planning service](planning.mjs) stores plans, task steps, quick notes
and saved references in `planning.json` (mode `0600`) in the private workspace directory.
It checks revisions across both origins. A plan uses a project alias; a task
reference always includes its store and ID. The [reader](reading.mjs) fetches
only fixed HTTPS endpoints. On the first visible Home visit in a signed-in
tab, it checks the eight feeds, reusing successful checks for five minutes.
Hacker News waits for selection or an explicit refresh. The Mac keeps the
last good public response for each publisher and each Hacker News list
separately in memory, shares concurrent requests and waits 30 seconds
between manual checks or retries. Each feed supplies up to 30 dated
entries. The combined list keeps the newest entry for each URL. A Hacker
News list keeps the first ranked discussion for each URL. Interest
matching, plans, saved items, tasks and calendar events stay outside Chat.

### Quick notes

Use **Quick capture** on Home or in the Orb. Enter a note of up to 2,000
characters, a full HTTP or HTTPS link without credentials, or both. For a
link alone, the host name becomes the note. Select an optional project.
**Capture a note** on a project preselects it. Saving never fetches a link.

Find text, URLs and project names in **Quick notes**. Filter by project
and **Current**, **Archived** or **All notes**. Choose **Edit note** to
change the text, move it into or out of the archive, or confirm permanent
removal. With Personal task writing enabled, **Draft task** copies the
note and link into a Personal task form. Check the contents and destination
before creating the task. Closing the draft leaves the note intact.

The two private dashboards share up to 500 notes including archived ones,
within the 1,900,000-byte planning file limit. A concurrent save can
require a refresh. Copy pending edits before reloading. Searches run in
the tab. Note text stays out of dashboard search, URL fragments, Chat and
provider requests.

### Sample preview

Open [the planning preview](planning-preview.html) as a local file. It is
separate from the running dashboard. Use sample data only: anyone with the
file can open it, and reloading discards edits. The preview never reads the
Mac's Keychain, task stores, account sessions or calendar. **Refresh top 30**
is the only control that fetches data directly. External links open in
another tab.

### Reading sources

The [Barry archive](../project-registry.md#retired-reader) preserves the
former Cove reader's source list in `Personal/Cove/reference/cove/sources.py`
in MatterKeep, commit `ac479d4`. Its eight public RSS and Atom feeds are
in [barry-feeds.opml](barry-feeds.opml). All eight returned dated headlines
on 2026-12-22. The preview shows one sample per publisher. The dashboard
keeps the `/deeplinks/` filter on the broader EFF Updates feed. An OPML
import carries the feed URL; other readers may show all EFF updates.

The archive also covered Hacker News Top Stories and Bluesky Following.
The standalone preview starts with a dated snapshot. **Refresh top 30**
requests front-page stories from the [official API](https://github.com/HackerNews/API).
The dashboard also offers [New](#headlines-and-hacker-news).

Account controls, private Spaces and relationships in the standalone
preview use examples. The dashboard's [public Following view](#bluesky)
needs no Bluesky sign-in. For future account features:

- A signed-in [Bluesky timeline](https://bsky.network/docs/bluesky-api/viewing-feeds/)
  would require a separate [AT Protocol OAuth](https://atproto.com/guides/auth)
  review. Verify the owner's DID and preserve authorship on reposts.
- Use [Leaflet's shared account](https://lab.leaflet.pub/3mtz2mbkozs2c)
  to show the owner's published writing, authors followed on Bluesky and
  [publication subscriptions](https://standard.site/docs/lexicons/subscription/)
  separately. Pair a [document](https://standard.site/docs/lexicons/document/)
  with its Bluesky discussion when the reference is available.
- [Space permissions](https://atproto.com/guides/permission-requests#space-permissions)
  are separate from following someone. The [Reading Room pilot](../experiments/atmosphere-groups/README.md#public-pilot-and-personal-identity)
  documents the group console and separate identities.

### AT Protocol Spaces

Install the optional SDK on the host Mac with Node 22.19 or current Node
24+ and `npm --prefix workspace/spaces ci --ignore-scripts`. The dashboard
starts a [separate process](spaces.mjs) on demand. It uses the dashboard's
Node if compatible, otherwise `/opt/homebrew/bin/node`. The rest of the
dashboard can stay on Node 22.13.

1. Open **Account & Spaces** in a browser on the host Mac. Enter a handle
   or DID, choose **Connect Spaces**, then **Continue with provider**.
   Review the provider's request for read access to personal and shared
   Spaces. This native OAuth flow uses a temporary callback on the Mac's
   loopback interface. Leave the initiating tab open and signed in.
2. After authorization, return and choose **Check connection**. All
   signed-in dashboard devices can now browse with that account. The
   directory lists Spaces the account controls or has written to. Select
   a pinned Reading Room profile or membership shortcut, or paste a known
   `at:space/…` URI for a Space you can read through membership alone.
   These shortcuts do not grant access or preload any private records.
3. Select a Space and author. **More records** loads the next page.
   Search matches collection names, record keys and JSON in loaded records.
   Open a record for the current JSON and attachment previews. Each request
   uses the Space's own access rules. No private content goes to Chat.
4. **Disconnect** ends the connection for every dashboard browser and
   attempts provider sign-out. Authorization lives in process memory.
   A server restart requires reconnecting. Check the provider's connected
   apps to revoke any remaining authorization.

The [Spaces API and CRUD notes](atproto-spaces.md) cover membership,
permissions and future use in the trip app. The dashboard requests no
Space management, record writes, blob uploads or public posting rights.

### Personal calendar setup on the Mac

The [standalone setup helper](PersonalCalendarSetup.swift) accepts Google's
**Secret address in iCal format** only in a masked native prompt. Compile
with `swiftc -parse-as-library -O` in a private build directory and launch
the executable with `setup`. Never put the address in chat, a command,
the preview or an OPML file. The helper checks the format, adds a new
non-synchronizing Keychain item and verifies the stored bytes locally.
It refuses to replace an existing item. This step does not test Google
access, retrieve events or enable a calendar service.

The first visible **Home**, **Looking ahead** or **Weekly review** view
in a signed-in tab [loads the personal calendar](calendar.mjs) automatically
for 90 days starting today on the Mac. The Mac may prompt for Keychain access.
Simultaneous requests share a single read. The Mac checks the address again,
refuses redirects, limits the response to 16 MB and passes the calendar
through a pipe to an [isolated parser](events.mjs). The tab receives only
titles and dates or times, up to 1,000 events. Timed events display in the
browser's time zone. All-day dates stay on the calendar day. Check Google
Calendar if a partial result or refresh failure is reported. Locking discards
the tab's events. There is no disk cache, periodic polling, family calendar
access or calendar writing.

To undo storage, remove only **Inner Sanctum — Personal Google Calendar**
in Keychain Access (service `local.innersanctum.workspace.calendar`,
account `personal-google-ical`). Family Nest has a separate item. If the
link was disclosed, reset the secret address in Google Calendar.

## Cloudflare on Home

The optional panel shows one account. The separate **Cloudflare Dashboard**
shortcut works without connecting the panel.

1. On Home, choose **Connect Cloudflare**.
2. In Cloudflare, copy the [account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)
   and create a dedicated [account API token](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/).
   Restrict it to this account and the domains you want. Give it only the
   read permissions below for the lists you need. Never supply a global key
   or a token with write access. Cloudflare controls the token's permissions.
3. Enter the ID and token in the panel and choose **Connect and save**.
   The Mac checks access before saving. Use **Manage** to replace the
   connection or **Disconnect** to remove it from Mac Keychain. Revoke the
   old token separately in Cloudflare.

| List | Read permission | Shows |
| --- | --- | --- |
| Domains | Zone → Zone → Read | Zone name and activation or pause state |
| Workers | Workers Metadata Read-Only | Worker name and last update |
| Worker hosts | Workers Metadata Read-Only | Custom hostnames and assigned Workers |
| Pages | Pages Metadata Read or Pages Read | Project, subdomain and latest deployment stage status |
| Tunnels | Cloudflare Tunnel Read | Tunnel name and reported health |

If the token editor offers only **Pages → Read**, this permits reading
additional project details. The panel keeps only the fields above.

Select a list to filter it or see its last successful check. A zone's state
describes its Cloudflare configuration. Website uptime and registrar renewals
are outside the panel's scope. Missing permissions and incomplete lists are
flagged separately. A failed connection can leave older rows visible with
their timestamp. Checks pause when Cloudflare asks the Mac to back off.

Once connected, visible, signed-in Home tabs request updates every 30 seconds.
Switching tabs, leaving Home, searching the library or locking stops that
tab's checks. **Refresh** requests an earlier check. Both listeners share one
in-memory snapshot and coalesce concurrent reads. The [reader](cloudflare.mjs)
uses only HTTPS GET requests to `api.cloudflare.com`, rejects redirects and
limits each paginated list to ten pages per check. It retains selected
metadata in memory and offers no Cloudflare data source to Chat.

## Chat with Unsloth on the Mac

1. In Unsloth Studio on the Mac, load a local chat model. Open **Settings →
   API**, create a dedicated **inference-only** key and copy it once.
2. Unlock the workspace and choose **Chat** (or bookmark `/#chat`). Paste
   the key in **Unsloth API key** and choose **Save to Keychain**. The Mac
   checks the key against Studio's model list before saving it. Key
   permissions are set in Studio. **Change key** replaces the saved value.
   Revoke old keys in Studio.
3. **Chat access** starts with the conversation only. Use **Choose sources**
   or **Discuss in Chat** on a project to review its summary, components
   and dated update. Choosing a project grants no access to its files.
4. For individual excerpts, choose **Browse files** in the picker. Open a
   text preview, highlight just the passage you want, then choose **Review
   in Chat**. For a PDF, try **Show page text** first. A short preview can
   be shared in full. Check the file name, page and text in the review.
   Choose **Use sources**. You can include up to four excerpts of 6,000
   characters each, with a combined limit of 12,000 characters for all
   project text and excerpts.
5. Send a message. Desktop Enter sends and Shift-Enter inserts a line break.
   **Stop** cancels a reply. **New chat**, **Lock** and reload clear the
   conversation and selections from the tab. Applying a change to the
   selection starts a new conversation so earlier replies cannot carry
   information over. Use **Check connection** after starting Studio or
   changing the loaded model.

The server calls only `http://127.0.0.1:8989/v1/models` and
`http://127.0.0.1:8989/v1/chat/completions`. It rejects redirects, checks for
a loaded local chat model and leaves model selection to Studio. It sends
the current conversation and only the selected references as plain text,
with tools and MCP disabled. There is no cloud fallback or automatic access
to windows, folders, credentials, research areas or other projects.
Studio's own listener, logging and model settings remain under its control.
The library works when Studio is offline.

Each selected excerpt uses an identifier issued for a successful text preview
in this signed-in tab. The server rechecks the original each time you send and
passes only its name, applicable page number and selected text to the model.
If the original changes, the index refreshes or the identifier drops out of
the last 64 text previews, remove or reselect that excerpt. An unavailable
selection stops the request before it reaches Studio.

Inner Sanctum stores no transcript on disk. The browser sends up to ten recent
complete exchanges and the current prompt, within a 48,000-byte JSON limit.
Each prompt may contain up to 4,096 characters. Replies stream as plain text,
with a 1,024-token limit and a three-minute timeout. Only one reply can run
at once across the two addresses.

## Start on the Mac

Use Node.js 22.13 or newer. File browsing uses `/usr/bin/python3` with
macOS file flags. PDF and additional image previews need `/usr/bin/swift`
and the macOS SDK. The container view uses `/usr/local/bin/docker` and
`~/.docker/run/docker.sock`.

Keep the checkout complete. [server.mjs](server.mjs) loads the following
at startup, even without a configured NAS or mailbox. Missing files can
prevent either listener from starting:

- `mailbox.mjs` and the banner files in `public/`: `lake.js`,
  `boreal.webp`, `boreal-small.webp` and `waterline.webp`.
- `network-inventory.mjs` and `public/network-inventory.js`. The saved
  report is optional and stays outside the release.
- `home-assistant.mjs` and its pinned `ws` dependency, `room-presence.mjs`,
  `public/room-presence.js`, `device-json.mjs`, `hdhomerun.mjs`,
  `public/hdhomerun.js`, `plex.mjs`, `public/plex.js`, `aura.mjs`,
  `public/aura.js`, `public/aura-share.js`, `airthings.mjs`,
  `airthings/reader.mjs`, `projector.mjs`, `projector-tour.mjs`
  and `public/projector-commands.js`. Keep the `house`, `airthings` and
  `projector` JavaScript and CSS files in `public/`. Bluetooth setup and
  remote pairing are optional. The [ESPHome reader](home-assistant.md#configure-or-disconnect-room-presence)
  has its own optional Python environment.
- `house-study.mjs`, `public/house-model.js`, `public/house-model.css`,
  `public/house-scene.js` and the pinned `three` dependency. The private
  models and guide are optional.
- `finance.mjs`, `public/finance.js`, `public/finance-review.js`,
  `public/finance-plan.js` and `public/finance.css`. The server never
  needs the disposable `sure/` project.
- `clusters.mjs`, `mac-locations.mjs`, `universe.mjs` and `trending.mjs`. Keep the `explore`, `locations`,
  `universe`, `xray` and `trending` JavaScript and CSS files in `public/`
  alongside `bridges.js`, `roots.js` and `camera.js`.
- `photo-samples/catalog.mjs`, `file-station.mjs` and `studio-preview.mjs`.
- The `photo-sample` and `photo-gather` JavaScript and CSS files in
  `public/`, plus `photo-files.js`, `photo-formats.js`, `photo-inventory.js`
  and `photo-metadata.js` there.

The [catalog](catalog.mjs) reads the pinned guides at sign-in, including
`mailbox.md`, `library-design.md`, `data-sources.md`, `graph-research.md`,
`finance.md` and `immich/README.md`. Inbox checks use `mailbox.py` with
`/usr/bin/python3`. The dashboard needs only the guide from `immich/`.
Keep `photo-samples/` for the protected examples and offline builds. The
[Studio worker](studio-preview.swift) runs on demand and needs macOS 14.2+,
Swift, the macOS SDK and a suitable ImageIO decoder.

For an approved manual start on an unused port, from the repository root:

```sh
npm --prefix workspace ci --ignore-scripts
npm --prefix workspace start
```

Leave that process running. On the first start, open the private setup file
in a browser on the same Mac. In a second Terminal window:

```sh
open -a Safari "$HOME/Library/Application Support/Inner Sanctum/Setup.html"
```

Select **Create passkey**, approve the browser prompt, then select
**Unlock with passkey**. For later visits, open <http://localhost:8765/>.

To stop a manually started server, press Control-C in its terminal. A restart
uses the same registered passkey. The npm command installs no startup agent.
If the server stops while a page is unlocked, lock or close that page too.

## Stay signed in on a personal browser

Select **Keep me signed in on this browser** before unlocking with a passkey.
That browser profile can reopen the same address after refreshes, browser
quits and Mac restarts, with no fixed expiry. **Anyone using the profile
has full dashboard access** until you lock it. This includes opening files,
viewing the personal calendar and configured [Inbox preview](#inbox),
operating paired remotes, viewing live room presence, reading indoor air history, changing plans, tasks
and research notes, and managing connections.
Shared Work edits, deletions and disconnecting
Cloudflare still ask for confirmation. External services can require their
own sign-in, and macOS can prompt for access. Leave the box unchecked on shared devices.
Ordinary tabs lock on reload, close or 15 minutes of inactivity.

- **Lock** forgets this browser at this address. The Tailscale address and
  localhost have independent browser keys as well as independent passkeys.
- **Lock all browsers** at the bottom of the page revokes remembered sign-ins
  and open sessions on both running listeners. Passkeys stay registered.
  Connected tabs check for revocation every 30 seconds and when brought to
  the foreground. A disconnected device can still display previously loaded
  content until it reconnects or closes the page.
- Clearing site data, browser eviction or a private browsing session ending
  can remove the saved key. Sign in with the passkey again to restore access.
  The library snapshot and chat history are discarded on every reload.

## Persistent access on the host Mac

The owner-approved installation uses the user LaunchAgent
`local.innersanctum.workspace` in `~/Library/LaunchAgents/`. It starts at
login and restarts on exit. The pinned installation runs the tested
`workspace/server.mjs` under `~/Library/Application Support/InnerSanctum Recovery/`.
The Studio checkout remains the working directory for native readers,
task commands, media previews and the private NAS settings. The release
contains its own dashboard code, guides and Node dependencies. Editing
the checkout or restarting the job does not publish a new dashboard build.
Tailscale Serve runs in background mode (`--bg`) on HTTPS port 8765.
The Mac must be awake, the user logged in and Tailscale connected. No
terminal needs to stay open. Do not start a second copy on those ports.

Before a release, verify the loaded job and its on-disk configuration
still select the reviewed build. If a pin uses `native-root.mjs`, check
that the installed path it expects matches the intended release and
that the working directory is the canonical Studio checkout. A stale
path can disable native readers even if both dashboard entry pages load.
Stop on a mismatch. Resolve it under separate approval before switching
builds. Keep native settings and credentials out of the release.

Inspect with `launchctl print "gui/$(id -u)/local.innersanctum.workspace"`
and `tailscale serve status --json`. A restart invalidates temporary grants
and regenerates any pending enrollment file. Startup, route, update and rollback
operations require approval for the specific change. Keep other Serve routes
intact and Funnel off.

## Optional Tailscale session

Use only with approval for the specific machine, route, checks, and rollback.
Confirm the host's full MagicDNS name, HTTPS availability, and that port
8765 is unused in `tailscale serve status --json`. Record existing routes
before the change. The following example uses a placeholder hostname.

1. Stop the local-only process. Start the workspace with the approved
   MagicDNS hostname. The local page stays on 8765. A separate loopback
   listener on 18765 accepts only the configured Tailscale host and port.

   ```sh
   node workspace/server.mjs --tailscale machine.example.ts.net
   ```

2. In another terminal, start the foreground HTTPS proxy. Keep it running
   for this session. Existing Serve routes must remain intact.

   ```sh
   tailscale serve --https=8765 http://127.0.0.1:18765
   ```

3. Verify that `https://machine.example.ts.net:8765/` presents a trusted
   certificate and a locked page. Confirm that `/Setup.html` and
   `/project-registry.md` return 404, the existing Serve configuration is
   unchanged, and Funnel is off. On the host Mac, `http://matterkeep:8765/`
   redirects to that HTTPS address if `matterkeep` resolves to `127.0.0.1`.
   Other devices should bookmark the full HTTPS address. A direct link
   such as `https://machine.example.ts.net:8765/#house` keeps its destination
   through unlock. Test the configured features with the HTTPS passkey,
   then lock the tab and confirm that private data clears.
4. For first use, open the private setup file on the host Mac. Replace the
   example name with the same full hostname. Use a passkey provider
   available to the devices you intend to use.

   ```sh
   open -a Safari "$HOME/Library/Application Support/Inner Sanctum/machine.example.ts.net/Setup.html"
   ```

5. To roll back or end the session, stop this foreground Serve command
   with Control-C first. Verify its port was removed and the earlier routes
   remain. Stop the dual-listener app, restart `npm --prefix workspace start`
   and check the localhost page. Keep both credential records. Never reset
   the whole Serve configuration.

## Access and data

- The owner-only directory `~/Library/Application Support/Inner Sanctum/`
  contains the public credential record in `owner.sqlite`. The authenticator
  manages the private key. Its sync settings depend on the passkey provider.
- Before enrollment, keep `Setup.html` private. It carries a one-time
  enrollment secret in a URL fragment. The page clears the fragment, and the
  server invalidates it on restart or successful registration. Each hostname
  accepts one credential. There is no web reset or password fallback.
- Remembering a browser requires a fresh passkey assertion. The browser
  stores a non-exportable Web Crypto signing key in this origin's IndexedDB.
  The server keeps the public key and browser ID in `owner.sqlite`, bound
  to the owner and exact origin. Resuming requires a signature over a fresh,
  single-use challenge valid for one minute.
- A successful sign-in returns one snapshot and a random access token.
  The tab holds the token in memory and sends it only in same-origin POST
  bodies. There are no session cookies. Active tabs and remembered browsers
  periodically renew access. **Lock** discards the view, revokes
  the media URLs and requests revocation on the Mac. Unrenewed tokens expire
  after 15 minutes. Restarting clears every token. The Mac account still
  controls access to files on disk.
- Both addresses share the owner's areas and shortcut in `preferences.json`
  (mode `0600` in the private workspace directory). Updates check the last
  seen revision and replace the file atomically. If another tab has saved
  changes, reload to refresh. Preferences stay outside the repository,
  Personal OKF and BHO. [DSM credentials](#dsm-sign-in-on-the-mac) are
  local to this checkout. The optional Studio key is a separate macOS Keychain
  item, service `local.innersanctum.workspace.unsloth`, account `studio`.
  The optional Cloudflare account ID and token use a different Keychain
  item, service `local.innersanctum.workspace.cloudflare`, account `inventory`.
  The [mailbox.org setup helper](mailbox.md) stores the primary address and
  dedicated IMAP app password together in a separate, non-syncing login
  Keychain item, service `local.innersanctum.workspace.mailbox`, account
  `personal-imap`. The optional [Gramps sign-in](gramps/README.md#remembering-a-gramps-sign-in)
  uses the Mac login Keychain, service `local.innersanctum.workspace.gramps`,
  account `verified-wisconsin`.
  The server never returns saved secrets to clients.
- The owner-only `universe.json` (mode `0600`) contains versioned map
  settings and owner annotations in plain JSON. An occurrence key is a
  hash of path and filesystem metadata. A move, edit or replacement can
  detach a record. See [private map details](data-sources.md#private-map-details)
  for limits, conflict checks and retention. **Refresh Mac inventory** can
  invalidate file IDs in other tabs. Reload to pick up another tab's edits.
- The [snapshot](catalog.mjs) includes `project-registry.md`, `README.md`,
  `docs/roadmap.md`, `docs/operator-guide.md`, the reviewed
  [guides and briefs](index.md), the knowledge plan and Subkey storage
  review. Dates describe recorded observations. The
  catalog makes no live project checks. The file index excludes `OKF/` and
  `SourceFiles/`. The optional task integration reads its own scoped records
  after sign-in. Fonts and browser scripts are served locally.
- [The preview list](previews.mjs) names the posters and handpicked
  highlights available at ordinary sign-in. Musky Theory, Bijou and Subkey
  use their first highlight. Barry has an original notebook illustration.
  The remaining seven posters reference specific reviewed images in the
  project folders. The Mac checks the file contents against a fixed digest
  and generates a resized JPEG without the source photo's location or camera
  metadata. If the artwork changes or is unavailable, the project has its
  own [illustrated fallback](posters/). These illustrations stay outside
  the public routes. The server accepts fixed identifiers, rejects
  linked files and serves guides as plain text. Neither registry paths nor
  links in guides grant access to other files.

## Verify

Run `npm --prefix workspace test`. To include the WebAuthn browser tests, set
`CHROMIUM` to a local Chromium executable if Playwright's default Chromium
is absent. Tests use virtual authenticators, ephemeral loopback ports,
disposable state directories, a simulated Keychain, sample calendar events
and simulated responses from publishers, Hacker News, Studio, Bluesky,
[Gramps](gramps.test.mjs), [weather providers](conditions.test.mjs),
Synology Photos, File Station and Cloudflare. They never read the real DSM credentials
or enroll a key on the user's page. The task browser
integration uses synthetic stores and a disposable BHO registry;
it requires both local Python environments. Run `uv run --locked pytest`
from the repository root for the Personal writer tests and the
[offline Studio storage checks](../tests/test_studio_photos.py).
Run `npm --prefix workspace/spaces test` under the newer Node for the
SDK and OAuth tests. These use simulated providers and a loopback callback.

The [Home Assistant tests](home-assistant.test.mjs) use a loopback server
and simulated name resolution and Tailscale paths to check the greeting,
links, access limits and cancellation. The [presence tests](room-presence.test.mjs)
cover shared subscriptions, changed permissions, timeouts and redaction.
From the repository root, run `uv run --project workspace/presence --locked python -m unittest discover -s workspace/presence`
to exercise the [simulated sensors](presence/test_reader.py).
The [HDHomeRun tests](hdhomerun.test.mjs) simulate discovery, idle and
active tuners, favorites, channel checks, address changes and interruptions.
The [Plex tests](plex.test.mjs) use disposable HTTPS certificates and a
simulated Keychain. The [remote tests](projector/README.md#verification)
cover power, app focus and key delivery. Run
`uv run --no-project workspace/check-movie-night.py` for the
[Movie Night blueprint](home-assistant-movie-night.yaml) with simulated
player, light and final credits events.
The [Aura Ink tests](aura.test.mjs) use fictional gateway entries to check
name matches, duplicate records, permission changes and address privacy.
Browser tests cover reviewed JPEGs, sharing and cancellation, expired
source access and [Oasis](oasis.test.mjs) lighting restoration.
The [network inventory tests](network-inventory.test.mjs) use disposable
reports to check permissions, private fields, evidence dates and capacity.
Browser tests exercise both dashboard addresses with fictional records.
The [workspace tests](workspace.test.mjs) check the animated lake, keyboard
and section navigation, Inbox cancellation and privacy, Following and
Discover, headline paging, Hacker News order and on-demand Trending.
They also exercise grouped inventories, cross-project evidence, File X-Ray,
editing during a refresh, delayed saves, cover replacement, preview
cancellation and lock cleanup. See the tests
for [grouping](clusters.test.mjs), [project links](bridges.test.mjs),
[map persistence](universe-http.test.mjs) and [Trending](trending.test.mjs).
The [knowledge graph tests](knowledge.test.mjs) cover access, duplicate
titles, neighborhoods and drawing limits. [Reader tests](../tests/test_graph.py)
exercise a disposable OKF bundle. [Archive tests](../tests/test_graph_archive.py)
check scope, provenance, damaged inputs and stale citations. The browser
tests check offline navigation in Chromium and WebKit, and passkey access,
refresh and cleanup in Chromium.
The [Finance tests](finance.test.mjs) check cents, splits, posting, refunds,
changes in net worth, future entries, monthly limits, spending over equal
date ranges, duplicate-sensitive matching and retirement targets at
one-cent boundaries.
The authenticated browser tests also check local-only input and clearing.
Locations has tests for [cached Mac records](mac-locations.test.mjs),
[Gather selections](gather-locations.test.mjs) and the [offline review](locations.test.mjs).
The [Inbox tests](mailbox.test.mjs)
use a simulated Keychain and [mock IMAP replies](mailbox_tests.py).
See the [mailbox.org guide](mailbox.md) for the separate setup helper
checks. Any rollout or account trial needs approval of the exact target,
action, verification and rollback.

The workspace suite includes [picker](photo-files.test.mjs),
[metadata](photo-metadata.test.mjs), [inventory](photo-inventory.test.mjs)
and [Immich report](photo-formats.test.mjs) tests. The [offline photo tests](photo-gather.test.mjs)
exercise comparison, playback, matching, downloads and reconnection with
bundled and disposable files. Synthetic CR2s test all eight orientations,
visible tile requests, preview sizes, cancellation and metadata handling.
The [range tests](canon-ranges.test.mjs) cover read budgets, damaged
files, concurrent reads, changes visible only after reopening, failed
closes and lock during cleanup. [File Station tests](synology.test.mjs)
check exact byte ranges, ignored ranges, early cancellation and access
loss during a transfer.
The tests check for network requests in Chromium and WebKit.
Set `CHROMIUM` and `WEBKIT` to compatible local executables
when needed. A missing browser skips its tests.

The [signed-in browser tests](workspace.test.mjs) use Chromium and simulated
DSM replies for selection, paging, privacy, cancellation and lock. Studio
rendering tests require a Mac and use [synthetic images](studio-preview.test.mjs).
These tests do not transfer a file from a live NAS or decode a camera RAW.
