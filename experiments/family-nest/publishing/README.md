# Family Nest public story

<https://familynest.lounge.fyi/> introduces the iPhone app. Scroll, use
the arrow keys or choose **Autoplay**. Sound is opt-in. The
[announcement](https://familynest.lounge.fyi/#family-nest) links directly
to the reunion. Refreshing, even there, returns to the first spring.
Reduced motion shows still seasons, and the HTML story is readable
without JavaScript.

## First publication

On 2026-12-18 the development Mac served [the static site](../site/)
through the dedicated `familynest-lounge` Cloudflare Tunnel. The proxied
`familynest` CNAME in `lounge.fyi` pointed to
`4fbea9e5-e752-4f4a-93f8-a8b4ae1aceca.cfargotunnel.com`. The connector
had four edge connections. Both containers restart with Docker unless
explicitly stopped. The Mac must be awake, online and running Docker Desktop.

The first release was built from the working tree based on `18d06b2`.
The local `familynest-site-site` image ID was
`sha256:e25d3f4ff4a7e5b6273e4acf94a487d0377bc75dc60abc1c5cf3b114556396cf`.
The SHA-256 of the sorted public file checksums was
`7ef386ea5bb67e2f1132db8749632a81206ef6901342eae8bd71d46332b9c504`.
To compute the same digest from this directory:

```sh
(cd ../site && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256)
```

Public HTTPS returned 200 with trusted TLS. The browser verified the
root and all 45 files against the release. Thirteen private or unrelated
paths returned 404. Chromium and WebKit with an iPhone viewport played
the story and music. The reunion kept moving, and reduced motion held a
still frame. These are dated observations.

## Seasons release

On 2026-12-18 the `familynest-site` project replaced just the static site
container behind `familynest-lounge`. Nine stops cover two turns of the
seasons from spring to spring. The children carry flowering twigs from the
first nest into two new ones. Three generations gather on the original
branch before the iPhone announcement.

The [full poem](https://familynest.lounge.fyi/poem.html) and four excerpts
use Anne Bradstreet's public-domain *In reference to her Children* (23 June
1659), [*Several Poems*, 1678, pp. 245–248](https://digital.library.upenn.edu/women/bradstreet/1678/1678.html#children).
The reading page is served with the story and links back to the reunion.

The release was built from the working tree based on `18d06b2`. The image
ID was `sha256:27debd4df14a57d3e50cd491051897593196905c2f6adc8e425004c8765e2642`.
The digest using the command above was
`509d5fe8bdf475d155d040323a73e7cc53a68ee1c93b9ecf0cc1499b19d8b15d`.
The first image was tagged `familynest-site-site:previous` before the update.
Loopback and trusted public HTTPS served the expected root and all 59
files byte for byte. Each of the four audio range requests returned the
requested 400 bytes with HTTP 206. Thirteen private or unrelated paths
returned 404 on both origins.

Desktop Chromium and iPhone-sized WebKit completed the public story in
53.4 seconds. Both passed checks for the changing mix, replay, scrolling
in both directions, continuing motion at the reunion, poem navigation,
reduced motion and the no-script fallback. WebKit also kept its place
on rotation.

## Ink and Morning Song release

On 2026-12-18 the new Parent Birds close-up became the story's home
button, favicon and touch icon. [Hand-drawn strokes](../site/ink.js)
write Bradstreet's four excerpts and the closing line in sequence. The
HTML retains the words for screen readers and the no-script story.
Reduced motion shows the finished handwriting immediately.

The `familynest-site` project replaced the static site container using
the working tree based on `6728ca1`. The image ID was
`sha256:003bc49913999bd46db90c5432987210415de9af15e6fbb814fefa53da337b32`.
The public file digest was
`d436cf269e77d18750f162e393e90dc788042d8c27b20b50158bb25d2120e8eb`.
The [Seasons image](#seasons-release) was saved as
`familynest-site-site:previous` for [rollback](#rollback).
Loopback and public HTTPS returned the expected root and all 60 files
byte for byte, HTTP 206 with the correct 400 bytes for each of the four
audio files, and HTTP 404 for all 13 private or unrelated paths.

Public Autoplay completed all nine stops in 53.38 seconds in desktop
Chromium and 53.35 seconds in iPhone-sized WebKit. Both browsers finished
all five inscriptions and started all four music layers on the same
clock. The mix grew from the parents to the full chorus. Replay, manual
scrolling, continued motion at the reunion, poem navigation, reduced
motion, keyboard controls and the no-script fallback passed. WebKit
also kept the reader's place on rotation.

## Invitations and waitlist

On 2026-12-18 the [reunion](https://familynest.lounge.fyi/#family-nest)
gained a tappable QR code. It encodes only
<https://familynest.lounge.fyi/join>. Anyone can read the instructions or
join the waitlist. Apple delivers individual TestFlight invitations;
the public page cannot grant access, identify invitees or read signups.
The app independently verifies an invited Google account.

The [waitlist](waitlist/server.mjs) accepts an email by same-origin form
POST at `/waitlist`. New and duplicate addresses get the same response.
It stores the address and UTC signup time in `/data/waitlist.sqlite`
in `familynest-site_signups`, a private Docker volume. The service has
one internal network, no published ports and no access to the account
directory. Keep the volume through upgrades and rollback. Never use
`down -v` on this project. To count signups locally without printing
addresses, from this directory:

```sh
docker compose exec -T waitlist node -e '
  const db = new (require("node:sqlite").DatabaseSync)("/data/waitlist.sqlite", {readOnly:true})
  console.log(db.prepare("SELECT count(*) AS signups FROM signup").get().signups)'
```

The [web proxy](nginx.conf) also forwards five exact HTTPS POST paths
to the [Mac service](../identity/README.md#shared-calendar-reader) via
`host.docker.internal:4782`. The same tunnel terminates HTTPS at
Cloudflare. Rate limits, body limits, no-store responses and rejection
of browser origins apply to the app API. The simulator bridge and
private files have no web routes. Calendar access depends on the Mac's
logged-in session, Keychain, Docker and Google.

The release used the working tree based on `201ac05`. Image IDs:

* Site: `sha256:6af8c1dab5939b33b05ba47e2ba59e8ad4d8ffcb92d2c2d15494eb7360748450`
* Waitlist: `sha256:b9850cdaae69a3dac9dda30e8dc06751bf21c7212e75f35100dfc08a2693031d`
* Public file digest: `8cb2178f0b3572e6b4b246d0aa7542822dd0685fbad0ba3e1443c1741a455342`

Loopback and public HTTPS matched all 63 files plus `/` and `/join`,
all four audio ranges and 25 excluded paths. Desktop Chromium and mobile
WebKit played all nine stops with synchronized music in 53.38 and 53.37
seconds, respectively. Both passed replay, navigation, reduced motion
and no-script checks. QR decoding from both live screenshots returned
the join URL. A browser signup was saved, verified and removed. Duplicate
handling, storage across recreation and throttling were checked in a
disposable Compose project. Unauthenticated calendar reads returned
401, invalid proofs returned 403, and responses had `no-store`.

## A quicker flight home

On 2026-12-18 the `familynest-site` project replaced only the web container
from the working tree based on `56534a5`. Autoplay now takes 40 seconds.
The parents pick visible berries from the moving branches. The children
bend down to lift the two flowering twigs, then tuck them into the nests
across the valley. Green pairs with orange, and pink with purple. The
camera leaves room for separate poem and invitation links below the birds.

* Site: `sha256:ac893919b0d5bee6eb5a52fd180822ce3a6687693118cdd3638fe376901048a6`
* Public file digest: `d4a9ba6ba20e6ffdf1b84e2a86f920c01afea72b44dbd0c0ef07116993a07d71`
* Rollback at release: `familynest-site-site:previous` held the
  [first QR release](#invitations-and-waitlist) (`6af8c1da`).

Loopback and public HTTPS matched all 66 files plus `/` and `/join`.
All four audio range requests returned the expected bytes with HTTP 206.
All 25 excluded paths returned 404 and signed-out calendar reads returned
401 with `{}` and `private, no-store`.

Public Autoplay took 40.08 seconds in Chromium and 40.06 in mobile WebKit.
Both passed all nine stops, handwriting, sound during playback, looping,
pause and resume, replay, poem return, reload, reduced motion and no-script
checks. The QR decoded to <https://familynest.lounge.fyi/join> from all
14 public screenshots. WebKit taps on the image and Brave taps on the label opened
the waitlist and returned to the reunion in both orientations. In local
WebKit tests the parents' music continued when Web Audio was unavailable,
suspended or missing a part. These checks used desktop browsers with
simulated touch and phone viewports.

## A page for each season

On 2026-12-18 the web container was replaced from the working tree based
on `56534a5`. The story and [full poem](../site/poem.html) now use
regular-weight EB Garamond. A swipe turns to the next passage. **Read the
poem** has one label and appears at the reunion in place of the down arrow.

* Site: `sha256:9d32c3b8e65ddfe2980f10bb7bd57a1d9b4a37a148597ae81c94c4ddeea95874`
* Public file digest: `06928f9e0e2dc5c4cb1a5192c77484c82cb7b7c2d9d80bd32da452428f8686cf`
* Rollback at release: `familynest-site-site:previous` held
  [A quicker flight home](#a-quicker-flight-home) (`ac893919`).

Loading the prior page with the cached `201ac05` stylesheet and scripts
reproduced the doubled label and overlapping arrow. Revision `folio1`
gives the story assets fresh URLs, including the audio player and tracks.
In the isolated preview, WebKit showed all 94 poem lines without wrapping
at 11 sizes. The native player worked after simulated blocked and stalled
starts. Speaker output in Brave on a physical iPhone needs confirmation.

Loopback and public HTTPS matched all 69 files plus `/` and `/join`,
served all four audio ranges and returned 404 for 25 excluded paths.
Signed-out calendar requests returned 401 with `{}` and `private, no-store`.
All 53 versioned resources matched over HTTPS. Each MP3 returned the
first two bytes with HTTP 206 for an iPhone-style range request.

Public Autoplay took 40.13 seconds in desktop Brave and 40.04 in WebKit,
both with simulated phone viewports. Both completed all eight passages
and the closing inscription, played the four music parts, kept the reunion
moving and passed rotation, replay, poem return, reload, reduced motion
and no-script checks. Brave touch gestures and Chromium wheel bursts
advanced one passage at a time. In ten WebKit layouts the QR decoded to
<https://familynest.lounge.fyi/join>, and tapping it opened the waitlist
with a working link back to the reunion.

## Private trip release

On 2026-12-21 revision `83c39c7` added the [private trip](https://familynest.lounge.fyi/blonien).
The Mac [identity service](../identity/README.md#optional-private-web-trip)
and the `site` container changed. The tunnel and waitlist kept their
original container IDs. All 69 existing public files matched the prior
image. The nine additions contain the sign-in page, code and artwork.

* Site: `sha256:8bcd15cb1a36bb6addac8b252e3f36c0b9568b5929f02589a7b5182985627046`
* Public file digest (78 files, [including `./` in each path](#first-publication)):
  `7450c43f654eec27fabd73eb09f1c2914d9b6201a0d356e65947cb299873b9a3`
* Rollback at release: `familynest-site-site:previous` and
  `familynest-site-site:before-trip-83c39c7` held
  [A page for each season](#a-page-for-each-season) (`9d32c3b8`).
  Follow the [trip rollback steps](#private-trip-route) for both services.

Loopback and public HTTPS passed checks for the story, `/join`, audio
ranges, excluded files, the native sign-in challenge and signed-out
calendar. Desktop Chromium played all nine stops in 40.12 seconds with
music. The invitation link opened `/join` at desktop and phone widths.

The trip page, callback and API returned `private, no-store`.
Signed-out requests for the session, conditions and terrain returned
401 with `{}`. On browser navigation Cloudflare inserted a Web Analytics
script into the HTML. Chromium enforced the script policy and blocked it.
No analytics beacon was observed. Keep the same-origin script restriction.

The invited administrator signed in through Google. Checks covered the
editing dialogs, forecast timestamps, WebAssembly relief, zoom, roads,
distance radar, nearby listings and print layout. Sign-out cleared the
page and the next session read returned 401. Member permissions and
editing were tested with fictional accounts. No invitations were sent.

## Island map update

On 2026-12-21 the `coast4` working tree based on `5c638e1` updated the
[private planner](https://familynest.lounge.fyi/blonien). Tapping the
island zooms to a region. The compass restores north-up, and the home
switch controls the approximate driving origin on the surf map. Roads
retains mileage and travel times. The distance radar was removed. The
wave display distinguishes initial loading from missing data.

* Site: `sha256:3998229eeaba661ef17031f2b08a587022dc14c460c5fd645f0ea8d2ea10804f`
* Public file digest (78 files, including `./` in each path):
  `e908d613c6e3b9eaf4ef7ca6e3c9aaf93e14fe443222b1021275eb9c638b144f`
* Rollback image: `familynest-site-site:before-coast4` holds the
  [private trip release](#private-trip-release) (`8bcd15cb`).

Seven files changed in the web image. The tunnel and waitlist kept their
container IDs. The private terrain grid doubled in each dimension, from
1,128 × 918 to 2,256 × 1,836. Restarting the identity LaunchAgent cleared
web sessions. Its code and settings were unchanged. Account bindings,
native sessions, plans, itinerary and road geometry matched the backup.

Loopback and public HTTPS checks covered the deployed files, versioned
assets, story, invitation page, four audio ranges, 19 excluded paths,
native sign-in challenge and signed-out calendar. Chromium Autoplay visited
all nine stops. Checks with an invited administrator session covered
WebAssembly relief, map taps, rotation, north-up, home visibility, forecasts,
roads, nearby listings and print sections. Session, terrain and
conditions returned 200 with `private, no-store` while signed in and
401 with `{}` while signed out. Sign-out cleared the planner.

For an approved rollback, restore the private grid before switching web
images: the prior renderer has a lower cell limit. The owner-only
`Family Nest/rollback-20261221-coast4/` directory contains the previous
`trip.json`, job settings, stopped database backups and `release.json`.
Preserve later edits and copy only the previous `terrain` into the private
trip file with its original permissions. Restart the identity LaunchAgent.
Leave the account and plan databases in place. Restore the saved image
using the [site rollback procedure](#rollback) with `before-coast4` in
place of `previous`, then repeat the trip and site checks.

## Shared planning and travel days

On 2026-12-21 two approved updates to `/blonien` followed `coast4`.
Both used owner-only backups with identity stopped, replaced only the
`site` container and restarted the identity LaunchAgent. A restart clears
browser sessions. The tunnel, waitlist and native sign-in and calendar
service were preserved.

* `days1` added shared plan and booking edits, version checks, private
  chat, protected pass downloads and phone navigation. It installed the
  web trip and chat modules. Image:
  `sha256:a3b92affbe4a46089b1f6ea37d96017c76567ec05876233a3495d719dafb9908`.
  `familynest-site-site:before-days1` retained `coast4`.
* `days2` added the two travel days and their local clocks, preserving
  airport-local ticket times. The service code stayed at `days1`.
  Image: `sha256:7a34049dcd74cb29457de28b4956c9dbf7658e5c762e3d96b6f841973819cbc6`.
  Public digest (80 files including `./` in paths):
  `762b8db42de1d56d5fb5b502278767a6345e849dae70b2a38719c50991a2cbc5`.
  At release, `familynest-site-site:before-days2` and `:previous` held
  `days1`. Check image IDs before using mutable tags.

Verification covered loopback and public HTTPS, 91 asset requests, four
audio ranges, 24 excluded paths including `/v1/trip`, signed-out reads,
native challenge and calendar. An invited administrator verified ten days,
two plan clocks, five confirmed bookings, the ticket digest, print order,
terrain, all 34 spots and sign-out. The `days2` checks compared accounts,
chat, check-ins, passes and job settings with the backups. Separate
Chromium and WebKit sessions with fictional accounts exercised concurrent
edits, role restrictions, replies, reactions, pagination and retries.

The private `Family Nest/rollback-20261221-days1/` and
`Family Nest/rollback-20261221-days2/` directories contain the corresponding
release records, previous settings and stopped database backups. For an
approved reversal, first back up the current state and compare it with
the release record. Rehearse the inverse edits on a database copy. Stop
on changed versions or new entries affected by a shorter date range.
With identity stopped, reverse only unchanged release edits and restore
the corresponding settings and site image. A return past `days1` also
requires the prior web trip module. Preserve later edits, chat, check-ins,
account bindings and ticket files. Restart identity and repeat the
[trip checks](#private-trip-route). `initialPlans` seeds an empty store
once. Never rerun a historical migration to refresh an existing trip.

## Local surf map preview

`swell1` is a **local candidate** based on `days2`. The
[feature guide](../README.md#local-trip-preview) covers the interactive
map, selected-day schedule, discoveries, games, suggested stops and
family features. The last recorded live release is [days2](#shared-planning-and-travel-days).

The standalone `Kauai-Surf-Preview.html` in the owner-only
`Family Nest Draft/` directory uses the general Princeville driving origin.
It includes no member accounts, private itinerary, passes, check-ins,
sharing or album. The dated SWAN example is valid December 21, 2026 at
8 am HST. Saved district forecasts expire like live ones. The preview
opens offline and waits for **Refresh** before contacting NWS, NOAA or
PacIOOS. After that, it can refresh while open. It omits credentials and
referrers. Check the displayed times and use current hazard information.
The private planner keeps its separate driving origin.

### Surf and weather design

On December 21 the comparison with [Windy.com](https://www.windy.com/?waves,22.052,-159.532,10),
[Windy.app](https://windy.app/news/long-awaited-swell-map-ios.html) and
[Surfline Charts](https://support.surfline.com/hc/en-us/articles/16345467668763-Surfline-Charts-map-of-wave-height-period-wind-and-swell-components)
informed the fixed scales, height and period layers, direction arrows and
tap-to-inspect values. [Surf-Forecast](https://www.surf-forecast.com/regions/Kauai)
illustrates the value of comparing regional conditions with individual
spots. The planner keeps the [SWAN model](https://www.pacioos.hawaii.edu/metadata/swan_kauai.html),
NWS beach observations, shore forecasts, winds and tides distinct. No
third-party map or surf widgets load in the planner.

The saved [model grid](../identity/README.md#island-guide) contains 13,246
water samples. All 32 distinct guide cells for the 34 breaks matched the
smaller query. Colored charts use the available grid; the moving overview
blends representative coastal trains and a close-up uses the selected cell.
Individual crests, foam and sets are illustrations. [Weather](../identity/README.md#local-weather-and-daylight)
uses independent station and district timestamps. The switch hides the
weather overlay while leaving present-day lighting and forecasts available.

### Local verification

On 2026-12-21 Chromium and WebKit exercised phone and tablet layouts,
pinch, rotation, fullscreen and its viewport fallback, switching dates,
forecast expiry, partial station reports, weather controls, charts and
reduced motion. Both ran the games offline and completed all 12 discoveries.
Tests also covered WebGL loss, Canvas fallback, missing terrain, concurrent
edits, chat, check-in requests, delayed location callbacks, interrupted
uploads, account replacement and album deletion. The seven-page itinerary
and five separate passes were checked independently. See the [native
checks and limitations](../identity/README.md#local-iphone-trip-viewer).

From `experiments/family-nest`, verify the isolated web image without
connecting it to the Mac service:

```sh
docker build --quiet --build-context webconfig=./publishing \
  --file publishing/Dockerfile --tag nest-trip-local:swell1 ./site
docker run --rm --network=none --read-only --tmpfs /tmp nest-trip-local:swell1 -t
```

The local image passed `nginx -t` and matched all 90 static files.
These checks say nothing about the running service or public route.

### Approval boundaries

**Do not deploy this entire checkout for a map-only or story-only update.**
The [proxy](nginx.conf) and [identity service](../identity/README.md#optional-private-web-trip)
also contain new routes, permissions, schema changes and media processing.
Each live operation needs approval of its exact target, action, checks and
rollback. Build and verify only the approved subset.

1. **Map and planner:** an isolated web release for `/blonien` would
   need the reviewed site files, the existing `days2` routes and the
   updated `conditions.mjs` for full-grid waves, station observations
   and district forecasts. Separately review adding `terrain.seafloor`
   to the private settings. A map-only release needs no new tables,
   upload permission, location permission or native routes.
2. **Family sharing:** review [locations](../identity/README.md#local-family-check-ins-and-location)
   and the [album](../identity/README.md#local-family-album) separately.
   The candidate adds `family_request`, `family_answer` and `family_media`,
   private `album/` storage, FFmpeg and browser POST routes
   `/blonien/locations` and `/blonien/album`. Only the trip shell allows
   same-origin geolocation and blob images and video. Only album routes
   accept 720 KiB JSON requests. Preserve the original limits elsewhere.
3. **Native:** the local proxy also allows `/v1/locations` and `/v1/album`.
   It still excludes `/v1/trip`. A web release must preserve the deployed
   native allowlist unless the precise expansion is approved. The offline
   viewer requires a separately reviewed `/v1/trip` route and service.
   App distribution, provider changes and push delivery are separate work.

Before an approved change, preserve the running site image, service
modules, job settings and private trip configuration. With identity
stopped, back up account and plan databases and any album together,
owner-only. A restart clears web sessions. Recreate only `site` in
`familynest-site`. Preserve the calendar reader, tunnel, waitlist and
OAuth settings.

Repeat the [site](#verify) and [trip](#private-trip-route) checks.
Compare protected records and files to the backup. Check signed-in
terrain, model and observation labels, weather, tour exit, roads, nearby
listings and logout. Verify all unapproved routes stay excluded. Check
signed-out rejection and `private, no-store` for approved APIs. Rehearse
schema, permission, expiry, media and rollback tests with disposable data.

For rollback restore the saved image, service and job settings. Revert
only the approved terrain change in the private settings. Keep later
edits, chat, account bindings, added tables and private album files.
Restore databases and album from backup only with separate approval and
reconciliation of later writes. Restart identity and repeat verification.

## Preview and artwork

Serve only `site/` for the local story preview. From this directory:

```sh
python3 -m http.server 4897 --bind 127.0.0.1 --directory ../site
```

Open <http://127.0.0.1:4897/>. Use `/join.html` for a static form preview.
The `/join` alias and POST endpoints require the web proxy. For local
integration use an unused project name, e.g.
`SITE_PORT=18791 docker compose -p nest-demo up --build -d --wait site`.
Leave the tunnel profile off. Use only fictional signups, with
`Origin: https://familynest.lounge.fyi` and `X-Forwarded-Proto: https`
in loopback POST tests. The proxy can still reach the Mac service.

[Story controls](../site/story.js) drive the [canvas scene](../site/theatre.js).
One vertical swipe or wheel gesture turns one page. Each of the eight
seasons has a passage from Bradstreet; the reunion closes in handwriting.
The eggs split along the drawn cracks. At breakfast the chicks call in
turn, three seconds apart, so one parent always stays with them.

Art, music and fonts are local. Fraunces, DM Sans and EB Garamond ship
with their [OFL licenses](../site/assets/fonts/). The poem uses the Latin
regular and italic faces from `@fontsource/eb-garamond` 5.3.1 at weight 400.

The WebP layers and `stage.json` come from [the Blender model](../story-art/model.py).
[Morning Song](../story-art/score.py) is an original 16-bar loop at 96 BPM.
Keep the score tempo and `seasonSeconds` in sync: two bars per season.
The sound tap starts the parents' track through native browser playback.
If playback is refused or stalls at startup, the browser's own player
appears. **Sound on** requires the playback clock to advance.
Web Audio adds the other three parts at the current beat. Scrolling mixes
in the fledglings, partners and grandchildren without restarting the music.
The blue parent's rising clarinet call and the coral parent's flute reply
sit over soft upright piano, plucked bass and percussion. Mint and pink
answer on pizzicato viola and marimba. Their partners add bowed cello
and harp. The grandchildren play plucked violin, piccolo and glockenspiel.

The recordings come from the [Versilian Studios Chamber Orchestra,
Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e)
([CC0](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE)).
`--fetch` downloads missing samples to an external directory. Omit it
when rendering offline from a populated cache. Only the four finished
MP3s go into the site.

Regeneration is optional and overwrites the corresponding assets. Use
Python 3.11 with `bpy==4.5.9`, `numpy<2`, Pillow and SciPy, plus `ffmpeg`
with `libmp3lame` for the score:

```sh
python ../story-art/model.py
python ../story-art/score.py "$HOME/Library/Caches/FamilyNest/VSCO-2-CE" --fetch
```

Use `model.py --draft --out PATH` for disposable low-resolution proofs.
The favicon comes from the Parent Birds app icon. The social image
`cover.jpg` uses the opening scene and the announcement title.

## Private trip route

The deployed `days2` `/blonien` page serves a generic sign-in screen and local
scripts, styles and artwork. Its [identity service](../identity/README.md#optional-private-web-trip)
requires the exact registered family and a separate Google web client.
The page has no public trip data, calendar token or location tracking.
The proxy permits one GET callback and exact same-origin JSON POST routes
for `login`, `session`, `conditions`, `terrain`, `save`, `delete`, `check-in`,
`chat`, `passes` and `logout`. Chat has a separate request limit so four
browsers behind one address can poll without exhausting the login and
calendar allowance. Only the trip shell allows WebAssembly compilation for the
[island guide](../identity/README.md#island-guide). Its browser requests
stay on the same origin until someone follows a link. Keep the browser
cookies out of the native routes. Disable edge
caching and request/response logging for these paths, including callback
queries, cookies and authorization headers.

The following scope describes initial activation. For later releases
review the [release history](#shared-planning-and-travel-days) and
[approval boundaries](#approval-boundaries) before proposing an update.

1. **Target and change:** the `fyi.lounge.familynest.identity` LaunchAgent
   on the Mac and only the `familynest-site` web container serving
   `https://familynest.lounge.fyi/blonien`. Preserve the prior service,
   job settings and running web image. Back up private databases while
   quiescent. Verify the roster digest and OAuth callback locally. Install
   the tested service modules together (including `chat.mjs`), preserve
   `calendar-reader`, set
   `FAMILY_TRIP_DIR` and restart the job. Build and replace only `site`
   using the approved procedure below. Preserve the tunnel and waitlist.
2. **Verify:** require `private, no-store` on the shell, callback and
   API. Signed-out session, chat, passes, terrain and conditions reads must return 401
   with `{}`. Confirm the public image excludes private files and exports.
   Check the existing story, invitation, native sign-in and calendar.
   With authorized members verify Google sign-in, shared editing controls,
   administrator-only deletion, chat visibility, any authorized ticket
   download, forecast timestamps, map zoom, driving and nearby views,
   sign-out and print preview. Never log the itinerary, messages or tickets.
   Use a disposable trip for test posts, conflicts and other mutations.
   No production mutations or invitations are part of these checks.
3. **Rollback:** restore the saved web image and recreate only `site`.
   Restore the saved service and LaunchAgent settings together and
   restart. Verify the prior trip behavior, site and native endpoints.
   Preserve account pins, plans, chat history, the Keychain and signup
   volume. An earlier service can ignore the additional chat tables.

## Approved operations

Agree on target, action, checks and rollback before each live operation.
Run these commands from `experiments/family-nest/publishing/`. Its
[Compose project](compose.yaml) is `familynest-site`. The parent directory
has a different Compose project containing the private family lab.
The web image copies a snapshot of public files. Checkout edits take
effect only after rebuilding and recreating the site container.

Before a new story release, change the `?v=` value to a fresh revision
in `index.html`, `poem.html` and the imports in `story.js`. The modules
forward their revision to the artwork and audio requests. The public edge
has served scripts, styles and media with four hours of browser caching,
even when the HTML revalidates. A new query on the page alone does not
refresh its dependencies.

```sh
docker compose --profile public ps
cloudflared tunnel info familynest-lounge
cloudflared tunnel --config cloudflared.yml ingress validate
cloudflared tunnel --config cloudflared.yml ingress rule https://familynest.lounge.fyi/
```

The hostname must match `http://site:8080`; other hosts must hit the
404 fallback. Only the connector mounts the tunnel's owner-readable UUID
JSON file from `~/.cloudflared/`. Set `CONNECTOR_UID` to the file owner's
UID if it differs from 501. Keep the zone certificate outside all
containers. Reuse the established DNS record and tunnel.

To release an approved update, tag both running images for rollback first:

```sh
docker image tag "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q site)")" familynest-site-site:previous
docker image tag "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q waitlist)")" familynest-site-waitlist:previous
```

For a story-only release, first verify the build context and proxy match
the approved release outside the story files. The current checkout also
contains [unreleased trip changes](#approval-boundaries). From an isolated
approved tree, build and recreate just the web service:

```sh
docker compose --profile public build site
docker compose --profile public up -d --no-build --no-deps --wait site
```

If an approved release also updates signups, build `site waitlist` and
omit `--no-deps` so Compose updates both services.

### Verify

Compare the loopback and HTTPS root with the intended release. Require
HTTP 200 for the page and assets, 206 for audio byte ranges and 404 for
private paths. Use a browser or curl; the edge rejected the default
Python `urllib` user agent with Cloudflare error 1010 at first publication.

```sh
curl -fsS http://127.0.0.1:8791/ | cmp - ../site/index.html
curl -fsS https://familynest.lounge.fyi/ | cmp - ../site/index.html
curl -fsS https://familynest.lounge.fyi/join | cmp - ../site/join.html
curl -si -H 'Content-Type: application/json' -d '{"zone":"America/Chicago"}' https://familynest.lounge.fyi/v1/calendar
curl -fsS -r 0-399 -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/assets/morning-song.mp3
curl -sS -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/lab/roster.mjs
curl -sS -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/FamilyNest/PhoneSecrets.swift
```

On desktop and phone, try short and long swipes, trackpad momentum and
reverse direction. Check the eight excerpts against the complete poem,
one line per verse line, including on narrow phones. Check playback
through all nine stops, optional music layers, rotation and replay. Confirm
motion continues at the announcement and stops with reduced motion enabled.
Tap sound during Autoplay. Verify audio range requests with the release
query as well. Check that **Read the poem** replaces the arrow, then
follow the link and return to the reunion. Scan and tap the QR in both
orientations. Refresh from the reunion and check for the eggs at the beginning.
Expect 401 with `{}` and `private, no-store` from the calendar
probe. Check that neither `/waitlist` nor `/data/waitlist.sqlite` can
be read with GET.

### Rollback

For a story-only update, confirm the previous tag matches the intended
image, restore it and repeat verification against that release:

```sh
docker image tag familynest-site-site:previous familynest-site-site:latest
docker compose --profile public up -d --no-build --no-deps --wait site
```

For updates that also changed the signup service, restore both saved tags
and recreate both services with `docker compose up -d --no-build --wait site`
instead. Check the schema before any downgrade and repeat verification.

For a failed first publication, remove only the new `familynest` CNAME
after confirming it still targets the UUID above. Run
`docker compose --profile public down` here. Confirm no connectors remain,
then delete the unused tunnel with
`cloudflared tunnel delete 4fbea9e5-e752-4f4a-93f8-a8b4ae1aceca`.
Verify the DNS record is absent and loopback port 8791 has closed. Record
the outcome in the [project registry](../../../project-registry.md).
