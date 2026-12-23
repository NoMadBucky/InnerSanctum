# Inner Sanctum local workspace

The workspace is a single-owner dashboard at <http://localhost:8765/>.
The project library is read-only. After unlocking, the owner can manage
research areas, browse Synology Photos, connect a read-only Cloudflare
inventory and chat with a local model. The app binds only to `127.0.0.1`.
Tailscale Serve can add a private HTTPS address.
Each address has its own WebAuthn relying party and passkey.
Signing in with a passkey or a [remembered browser](#stay-signed-in-on-a-personal-browser)
opens the entire dashboard. There are no additional dashboard passkey prompts.

## Browse the library

Choose **Inner Sanctum** in the upper left to return home and clear search
and filters. **Projects** and **Files** share a search box. After sign-in,
Home lists the five most recently modified originals, newest first.
Select a row to preview the file, or **View all files** for the full list.
Search shows up to three matching files as you type. The shortcuts open the
last seven days, documents, images or the largest files.

The centered globe runs on a 30-second loop at sign-in and above the
library. The sunset represents Inner Sanctum. Twelve smaller scenes orbit
behind it, one for each project. The public animation uses illustrations
and contains no private project files or names. Reduce Motion starts with
a still image. Select the globe at sign-in or use the workspace footer to
pause or play the animation.

Choose **Projects** (`/#projects`) for the poster grid without Home panels.
Choose a project's poster to see its purpose, source location, guide paths
and dated registry update. Select the asset count beside the title to open
the full project gallery directly. A project without gallery assets shows
its file count and links to **Project files** instead. A site opens in a
new tab only when you follow its link.
Milestones has a game endpoint only. Bijou opens with a native app overview
and a link to its opening reel. **Library** brings you back to your search.

Drag **Project assets** horizontally with the
mouse, swipe, scroll with a trackpad or use the arrow buttons. Click a card
to open its preview. With an asset focused, use the left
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
Images load as you browse. Selecting a video or guide loads it on demand.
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
Old `cove` project, file and asset bookmarks open Barry. Research links
and task filters also show Barry for past reader associations. Browsing
leaves saved settings and task tags intact. The old reader checkout, its
former dashboard poster and the older `BlonienCove` checkout are skipped
to avoid duplicate entries. The public reader address returns HTTP 410.

### Files and assets on this Mac

- Open **Files** (`/#files`) for names, paths, sizes and modification dates
  under Desktop, Documents, Downloads, Pictures, Movies, Music and GitHub
  in the Mac owner's home folder. Browse subfolders, choose a project or file
  type, or search by words in the path. **Documents** includes `.txt` and
  `.md` files. The four workspace guides and three project guides are also
  available under **Pinned workspace guides**.
- **Assets** (`/#assets`) collects recognized images, video, audio, fonts,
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
**Areas** searches all topics, including paused ones. Edit, pause, resume or
remove an area there. Removing an area leaves the projects and originals intact.
The list starts empty. The two ATProto shortcuts open editable drafts.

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

When the saved address points to the DSM root, **Synology Photos** asks
that same server and port to open `?launchApp=SYNO.Foto.AppInstance`. This
requires the package and a Synology account with access. DSM may prompt for
sign-in. The link carries no token. **Cloudflare Dashboard** opens
<https://dash.cloudflare.com/> in a separate tab. Both shortcuts wait for a
click, omit the referrer and leave authentication to the destination.

**Home Hub** is a placeholder until a hub exists. A single-owner iPhone app
is a future idea. For now, open the private HTTPS address on an iPhone with
Tailscale connected. Safari's **Add to Home Screen** keeps the address handy.

## Browse Synology Photos

On Home, choose **Browse** beside the external **Synology Photos** link,
or open `/#photos`. The [reader](synology.mjs) connects from the Mac when
you open Photos. The same features work after a passkey or remembered
sign-in. The dashboard has no Photos upload, edit, share or delete actions.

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

### DSM sign-in on the Mac

The NAS shortcut must be the exact private DSM
root, including scheme, port and trailing slash. Keep `workspace/.env`
as an owner-only regular file (mode `0600`, no links) on the host Mac.
The reader parses these names with Node's dotenv syntax:

| Name | Contents |
| --- | --- |
| `SYNOLOGY_DSM_URL` | Approved DSM root, matching the saved shortcut |
| `SYNOLOGY_DSM_ACCOUNT` | DSM account with access to Photos |
| `SYNOLOGY_DSM_PASSWORD` | DSM password |
| `SYNOLOGY_DSM_DEVICE_ID` | Optional trusted-device ID issued by DSM for Inner Sanctum |

**This file is plain text.** Anyone who obtains it may be able to sign
in with the account's full privileges, including any write access. Keep it
out of Git, shared backups, browser assets and shell commands. Never store
the authenticator setup key, OTP or session token here. The Mac reads only
the named values for this service and never exports them to child processes.
The file scanner excludes `.env`. An HTTP connection also requires the Mac
to see the approved IP online via `/usr/local/bin/tailscale`.

If DSM asks for a fresh code, enter it in the Photos view. The code is
used once. **End DSM session** drops the connection for all dashboard
tabs and asks DSM to sign out. Leaving the view clears this tab's search,
previews and results. The Mac attempts logout when the last participating
dashboard grant closes or locks. It also drops a session if the shortcut
changes or the credentials file changes on the next request. Revoking
device trust is separate: remove **Inner Sanctum** in DSM's account
security settings and remove the device ID from the file. To disable
the reader, end the session and remove the DSM entries on the Mac.

## Home feeds

Home loads these panels as soon as the signed-in tab is visible, including
after automatic sign-in. No additional passkey check is needed to read them.

- **Google Calendar** shows the next five ongoing or upcoming personal events.
  Open **Looking ahead** for the full 90 days. **Refresh calendar** checks
  Google again. **Clear events** clears all three views in this tab until
  you load the calendar again, reload the page or sign in again.
- **Bluesky** shows up to 12 text posts in public Discover order. Select a
  post to open the original on Bluesky. **Following & my posts** opens the
  account shortcuts. Your personalized timeline stays on Bluesky.
- **Headlines** combines the eight [recovered feeds](#reading-sources),
  newest first. Filter by publisher or page through six headlines at a time.
  **Hacker News** requests the top 30 in front-page order with discussion
  links. **Feeds** returns to your publisher selection. Select a headline
  to open the original in a separate tab, **Open in Reading** to work with
  the selected source, or **Saved & notes** to revisit your research.
- **Cloudflare** shows the connected account's inventory and checks it every
  30 seconds while Home is visible.

The Mac requests [public Discover](bluesky.mjs) without account credentials.
It omits replies, reposts, labeled posts and authors, and media embeds.
The browser renders plain text and sends no requests to Bluesky until you
open an external link. The Mac shares public results for five minutes;
**Refresh** can request new posts after 30 seconds. If a check fails,
the panel dates any retained posts. None of these panels feed Chat.

## Planning and reading

Home links to five views. A project name opens the project; select the rest of the
row to edit its plan. **Refresh plans & tasks** reads current planning data
and both enabled task sources. Reload to pick up area edits from another tab.

- **Overview** (`/#overview`) puts highlighted tasks and research interests
  above all projects. Until you add a plan, the progress column shows an
  excerpt of the dated registry entry. Saving a plan records your review date.
  Open plans also appear on Home. Each project page shows its plan separately
  from operating evidence, the poster and gallery.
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
  and notes. **Refresh all** requests the eight public feeds and Hacker
  News. Choose **Hacker News** for the front-page order, **Feeds** or a
  publisher for the feed list, or **Saved** to revisit your references.
  **Sources and last checks** shows timestamps and an OPML download.
- **Account & Spaces** (`/#account`) has a [read-only Spaces browser](#at-protocol-spaces).
  The Bluesky, Leaflet and Reading Room shortcuts still open in their own
  tabs. Following, personal feeds and subscriptions remain in those apps.

Select **Read** on an interest to match its name or any comma-separated
phrase against headlines and source names in this tab. **Save to research**
keeps a reference, optional note and links to interests. **Draft task**
opens the existing task form with a title and, for an article, its public
link. The draft starts in Personal and leaves out private annotations.
Review the destination and content before choosing **Create task**.

The [planning service](planning.mjs) stores plans, task steps and saved
references in `planning.json` (mode `0600`) in the private workspace directory.
It checks revisions across both origins. A plan uses a project alias; a task
reference always includes its store and ID. The [reader](reading.mjs) fetches
only fixed HTTPS endpoints. On the first visible Home visit in a signed-in
tab, it checks the eight feeds, reusing successful checks for five minutes.
Hacker News waits for selection or an explicit refresh. The Mac keeps the
last good public responses in memory, shares concurrent requests and waits
30 seconds between manual checks or retries. Each feed supplies up to 30
dated entries. The combined list keeps the newest entry for each URL. Interest
matching, plans, saved items, tasks and calendar events stay outside Chat.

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
The preview starts with a dated snapshot. Refresh requests the top 30
from the [official API](https://github.com/HackerNews/API) in front-page
order, with links to the stories and comments.

**Account & Spaces** links to the original apps. Account controls, private
Spaces and relationships in the preview use examples. For live access:

- Connect the owner's account using [AT Protocol OAuth](https://atproto.com/guides/auth)
  and verify its stable account identifier (DID). Use the signed-in
  [timeline and author feed](https://bsky.network/docs/bluesky-api/viewing-feeds/)
  for Following and My posts. Check authorship so a repost keeps its credit.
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
   directory lists Spaces the account controls or has written to. Paste a
   known `at:space/…` URI for a Space you can read through membership alone.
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
`~/.docker/run/docker.sock`. From the repository root:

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
viewing the personal calendar, changing plans, tasks and research notes,
and managing connections. Shared Work edits, deletions and disconnecting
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
`local.innersanctum.workspace` in `~/Library/LaunchAgents/`. It starts the
dual-listener command below from this checkout at login and restarts it on
exit. Tailscale Serve runs in background mode (`--bg`) on HTTPS port 8765.
The Mac must be awake, the user logged in and Tailscale connected. No
terminal needs to stay open. Do not start a second copy on those ports.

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
   Other devices should bookmark the full HTTPS address.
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
  The server never returns saved secrets to clients.
- The snapshot includes `project-registry.md`, `README.md`, `docs/roadmap.md`,
  and `docs/operator-guide.md`. Dates describe recorded observations. The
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
  the public asset routes. The server accepts fixed identifiers, rejects
  linked files and serves guides as plain text. Neither registry paths nor
  links in guides grant access to other files.

## Verify

Run `npm --prefix workspace test`. To include the WebAuthn browser tests, set
`CHROMIUM` to a local Chromium executable if Playwright's default Chromium
is absent. Tests use virtual authenticators, ephemeral loopback ports,
disposable state directories, a simulated Keychain, sample calendar events
and simulated responses from publishers, Hacker News, Studio, Bluesky,
Synology Photos and Cloudflare. They never read the real DSM credentials
or enroll a key on the user's page. The task browser
integration uses synthetic stores and a disposable BHO registry;
it requires both local Python environments. Run `uv run --locked pytest`
from the repository root for the Personal writer tests.
Run `npm --prefix workspace/spaces test` under the newer Node for the
SDK and OAuth tests. These use simulated providers and a loopback callback.
