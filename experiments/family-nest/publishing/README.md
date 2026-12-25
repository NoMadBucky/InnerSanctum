# Family Nest publishing

<https://familynest.lounge.fyi/> introduces the iPhone app. Scroll, use
the arrow keys or choose **Autoplay**. Sound is opt-in. The
[announcement](https://familynest.lounge.fyi/#family-nest) links directly
to the reunion. Refreshing, even there, returns to the first spring.
Reduced motion shows still seasons, and the HTML story is readable
without JavaScript.

For the private planner and [native trip APIs](#private-trip-route), see
the [December 25 release](#travel2-release) and [rollback to travel1](#rollback-to-travel1).
The [Family TestFlight release](../identity/README.md#nest-preview-02-7)
followed verification of the service and site.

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

At this release the [web proxy](nginx.conf) forwarded five exact HTTPS
POST paths to the [Mac service](../identity/README.md#shared-calendar-reader) via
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

## Surf map and family sharing

On 2026-12-21 `swell1` replaced [days2](#shared-planning-and-travel-days)
at [the private planner](https://familynest.lounge.fyi/blonien). The
[feature guide](../README.md#island-guide-and-family-sharing) covers the
map, weather, Day & map, discoveries, games, suggested stops, check-in
requests, optional location sharing and album. The release also enabled
native POST `/v1/trip`, `/v1/locations` and `/v1/album`. The installed
apps, TestFlight, provider settings, tunnel and waitlist stayed unchanged.

* `swell1` used `3de3242` for the site, proxy and identity modules.
  `familynest-site-site:initial-swell1` retained that first image:
  `sha256:25c2c811fd8e909b6ae89fc4bd8a19b56ed3ea8793c4348d2e77a66623f7c8b0`.
* `swell1a` used the same revision with a working-tree change to `sky.js`
  and its import URLs. It kept the next forecast visible when NWS issued
  an evening bulletin before 6 pm HST. Only `site` was recreated for this
  correction. Final image:
  `sha256:09beec44a5e9736cb2b0705ea9395c0b36702f036a8534d0570b5d61ac375691`.
  Public digest (90 files, including `./` in each path):
  `a8edc64afb9455c0e05e48252ef80c5093114a4ccd0be67f4f722cf3606a0637`.
* `familynest-site-site:before-swell1` and `:previous` held `days2` at
  release. Confirm image IDs before using mutable tags.

The Mac identity LaunchAgent restarted once, clearing browser sessions.
The service updated `trip.mjs`, `directory.mjs`, `service.mjs` and
`conditions.mjs`, and added `locations.mjs` and `album.mjs`. Only
`terrain.seafloor` changed in the private settings. Startup added
`family_request`, `family_answer` and `family_media` to `plans.sqlite`.
Existing plan, check-in, chat and account rows, including native sessions,
matched the stopped backups after verification. The job, OAuth credentials,
pass file, calendar reader, chat module and server entry point were unchanged.

### Release checks

Loopback and public HTTPS each passed 116 page and asset requests (including
24 versioned URLs), four audio ranges and 35 excluded GET paths. Signed-out
reads returned 401 with `{}` and `private, no-store`. The browser-origin
checks, sign-in challenge, malformed callback and signed-out calendar check
passed. Cloudflare inserted a Web Analytics script on browser navigation.
Chromium and WebKit enforced the same-origin script policy and blocked it.

Read-only checks using the invited administrator's Google login covered
the ten days, both travel clocks, bookings, protected PDF digest, Day & map,
WebGL waves, WebAssembly relief, seafloor, tour exit, weather switch,
height chart, Roads, Nearby, Family and album controls. The updated panel
showed all five upcoming district forecasts alongside four station reports.
At that check four tide stations returned predictions and there were no
fresh beach observations. The shore forecast and all 32 modeled cells
were available. Sharing stayed off. Sign-out cleared the page and a new
session read returned 401. No live test messages, pins or uploads were sent.

Native sign-in and writes used fictional accounts in an isolated rehearsal.
It covered a `days2` upgrade, session and cookie separation, request limits,
snapshot and pass reads, a one-time pin, photo and video conversion and
cross-client access. The prior service reopened the upgraded database.
After re-upgrade the edits, chat, request, media and native login survived;
the memory-only pin was gone.

### Rollback to days2

The owner-only `Family Nest/rollback-20261221-swell1/` directory holds
the prior and installed modules and settings, LaunchAgent plist, both
stopped databases, `release.json`, `activated.json`, `outlook.json` and
`outlook-active.json`. There was no album directory before this release.

1. For an approved reversal, check the saved records against the running
   versions. Stop `fyi.lounge.familynest.identity` and make a fresh,
   owner-only backup of the current service, settings, databases and any
   `album/` together. Confirm database integrity. Stop on unexpected changes.
2. Restore the four replaced modules from their original filenames, remove
   only the two added service modules and remove only the reviewed
   `terrain.seafloor` object. Verify the unchanged job settings. Preserve
   later configuration edits, the pass file, all database rows and tables,
   account bindings and private media. Never overwrite newer data with the
   stopped copies or replay `initialPlans`.
3. Restart identity and restore the [days2 image](#shared-planning-and-travel-days)
   using the [site rollback procedure](#rollback) with `before-swell1` in
   place of `previous`. Recreate only `site`. Repeat the site, calendar
   and administrator checks. Confirm the three new native paths and both
   new browser paths return 404 for POST and the earlier trip still works.

### Standalone guide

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
Individual crests, foam and sets are illustrations. [Weather](../identity/README.md#weather-and-daylight)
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
  --file publishing/Dockerfile --tag nest-trip-local:check ./site
docker run --rm --network=none --read-only --tmpfs /tmp nest-trip-local:check -t
docker run --rm --network=none --read-only --tmpfs /tmp -i \
  --entrypoint /bin/sh nest-trip-local:check -s < Tests/PreviewProxy.sh
```

The local image passed `nginx -t` and matched all 90 static files.
These checks say nothing about the running service or public route.

## Travel day release

On 2026-12-23 at 10:45 CST, `travel1` replaced [swell1a](#surf-map-and-family-sharing)
at [the private planner](https://familynest.lounge.fyi/blonien). The
[travel guide](../README.md#travel-days-and-offline-copies) covers overnight
connections, separate itinerary and pass PDFs, offline status, stopping
location sharing and retrying interrupted album uploads.

Only `site` in `familynest-site` was recreated. The build used a snapshot
of the working tree based on `437cf6c`. Six files changed: `trip.html`,
`trip.css`, `trip.js`, `itinerary.js`, `family-map.js` and `album.js`.
The stylesheet and four scripts use `?v=travel1`. The other 84 files,
nginx configuration and Compose settings matched the running release.
The isolated image passed `nginx -t` before activation.

* Site `familynest-site-site:travel1`:
  `sha256:bbedb0701271616046dd8784ed4d64fda35e0cc3e614524b31c7227e7310088a`.
* Static digest (SHA-256 of the 90 checksum lines in path order, including `./`):
  `de7f2b152a7c894719143a851b2883b59ebf52252b49995679f1337f0b353b9f`.
* The 20 other containers, including the tunnel and waitlist, kept their
  IDs. Identity, the dashboard and Unsloth kept their process IDs. No
  account, trip data, provider, app or TestFlight changes were made.

### Publication checks

Before and after replacement, loopback and public HTTPS each matched
118 page and asset URLs, including 26 versioned URLs. Four audio ranges
returned the expected bytes and 35 excluded GET paths returned 404.
Seven browser and five native signed-out reads returned 401 with `{}`
and `private, no-store`. Four origin checks returned 403 and the empty
callback returned 400. The planner retained its private cache policy.

Desktop Chromium and WebKit at phone and tablet sizes loaded all five
`travel1` resources. Both showed the invited-account sign-in screen and
kept trip details empty. WebKit blocked the Cloudflare analytics script
under the existing same-origin script policy. In Chromium the public
story opened at the first spring, the reunion linked to `/join` and
the return link went back to the reunion. No signup was submitted.
Signed-in travel and sharing checks used fictional accounts locally.

### Rollback to swell1a

At publication `familynest-site-site:before-travel1` and `:previous` both
held `sha256:09beec44a5e9736cb2b0705ea9395c0b36702f036a8534d0570b5d61ac375691`.
For an approved reversal, verify that the running image still matches
`travel1` and the saved image matches this ID. Stop on any discrepancy.
From `experiments/family-nest/publishing/`, restore only the site:

```sh
docker image tag familynest-site-site:before-travel1 familynest-site-site:latest
docker compose --profile public up -d --no-build --no-deps --pull never --wait site
```

Compare the running files with the [swell1a digest](#surf-map-and-family-sharing)
and repeat the [publication checks](#publication-checks) against its
original asset URLs. Leave identity, private storage, the tunnel and
waitlist running. No database or service rollback is needed.

### Travel day checks

From `experiments/family-nest/`, use Node 22.13 or newer, FFmpeg and
FFprobe, the installed `identity/` dependencies and the repository's
`workspace/` development dependencies. Set `CHROMIUM` to a local Chromium
executable and `WEBKIT` to a Playwright WebKit launcher. All browser
requests are intercepted. The fixtures use fictional trips and positions.

```sh
npm --prefix identity test
node --test Tests/FamilyMap.mjs
WEBKIT="" CHROMIUM="${CHROMIUM:?}" node --test Tests/TripBrowser.mjs Tests/AlbumBrowser.mjs
WEBKIT="${WEBKIT:?}" node --test Tests/TripBrowser.mjs Tests/AlbumBrowser.mjs
```

The [browser tests](../Tests/TripBrowser.mjs) cover the overnight transfer,
separate downloads, a detached pass file, failed refresh, unsaved edits,
offline Stop, reconnect and expiry. The [location tests](../Tests/FamilyMap.mjs)
use the location handler and an in-memory database. Check that quick
resumes and stale fixes never send a duplicate timestamp. When offline,
Stop ends local updates immediately. Keep the tab open to retry removal
of that specific share on reconnect. The last pin can remain visible
for up to two minutes. A later share on another device must survive.

The [album tests](../Tests/AlbumBrowser.mjs) cover interrupted downloads,
confirmed removal, failed removal replies, upload cancellation, uncertain
delivery, retrying the same upload ID, returning to older items and
discarding previews. Check that a retry after a lost final reply produces
one shared copy and that a failed list refresh preserves the confirmation.

On December 23, 47 service tests, 14 location tests and 15 browser tests
per engine passed. A separate rehearsal used two members and an
administrator with fictional accounts and a disposable service on
loopback. Both browsers downloaded the five-page sample twice from one
fetch. The saved bytes matched, and the [QR check](../identity/README.md#local-iphone-trip-viewer)
decoded every page. The rehearsal also covered detaching passes, a
text-only check-in, offline Stop, an upload with a lost final reply,
administrator removal after a failed download and sign-out. The itinerary
and Bookings fit 32 widths from 320 to 1920 pixels in each browser.

Before relying on a phone for travel, verify sign-in with the invited
account, both saved PDFs in airplane mode, leg dates and times, and each
pass page. Real camera, permission, network and QR checks require devices.
Keep any live sharing tests and the [native preview](../identity/README.md#local-iphone-trip-viewer)
separate from publishing the website.

### Approval boundaries

Each live operation needs approval of its exact target, action, checks and
rollback. Build and verify only the approved subset. For a site-only
change, compare the image, [proxy](nginx.conf) and import URLs with the
running release. Leave the Mac service, private settings and native routes
unchanged. App distribution, provider changes and push delivery need
separate approval. See the [build 7 release record](../identity/README.md#nest-preview-02-7).

Before an approved service change, preserve the running site image, service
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

Restore databases and album from backup only with separate approval and
reconciliation of later writes.

## Native trip candidate

The **Nest Preview 0.2 (7)** client for iPhone and iPad required a
coordinated service, proxy and planner update. Compared with
[travel1](#travel-day-release), the candidate changed `trip.html`,
`trip.js` and `album.js` to load the `travel2` scripts and flag shared
photos with a location. The stylesheet, itinerary and map stay on their
previous versions. See [camera privacy](../identity/README.md#camera-location-and-raw).

On 2026-12-25 the isolated image passed the [proxy checks](#local-verification)
for all five native trip routes. Only the album forwarded a base64-encoded
512 KiB part, and it rejected a body over 720 KiB. POST responses including
errors carried `private, no-store`. A loopback rehearsal opened a disposable
database with the service at `d8b153a`, upgraded to the candidate, reverted
and upgraded again. It preserved the phone session, trip ID, original and
added plans, chat message, remaining photo, retired upload ID and retry
receipts. Both databases passed SQLite integrity checks. This used fictional
accounts and local files. The [live checks](#travel2-release) followed separately.
The local image `sha256:e168bbbafbaeb62ad01438e227a00811573ca9eed42a3806c0eb9a8e0dd20a18`
matched the candidate proxy and all 90 static files. The digest of its
ordered checksum lines was `468fc0ba9533c9af0e07aada313ce7fa13c8e491f8ddbc5b87f16830ab87c816`.

## Travel2 release

On 2026-12-25 at 17:43 CST, `travel2` replaced [travel1](#travel-day-release)
at the [private planner](https://familynest.lounge.fyi/blonien).
The four installed modules (`service.mjs`, `trip.mjs`, `chat.mjs` and
`album.mjs`), proxy and public files matched `643d8e5`. The Mac's
`fyi.lounge.familynest.identity` LaunchAgent restarted once, ending
browser sessions and clearing temporary location shares. Only `site` in
`familynest-site` was recreated. The tunnel and waitlist kept their IDs.

* `familynest-site-site:travel2`:
  `sha256:e168bbbafbaeb62ad01438e227a00811573ca9eed42a3806c0eb9a8e0dd20a18`.
  The running proxy and 90 files matched the [checked image](#native-trip-candidate).
* `familynest-site-site:before-travel2` and `:travel1`:
  `sha256:bbedb0701271616046dd8784ed4d64fda35e0cc3e614524b31c7227e7310088a`.
  Use these recorded IDs to identify the release pair.
* The owner-only `Family Nest/rollback-20261225-travel2/` holds the prior
  service, LaunchAgent plist, stopped account database, private trip
  directory including the plan database and passes, `release.json` and
  `activated.json`. There was no album directory at backup time.

Both databases passed integrity checks. Existing rows, including account
bindings, native sessions, plans, chat and media records, matched the
stopped backup after activation. The new trip ID remained stable across
checks. The roster digest, pass attachment and PDF digest matched.
OAuth, job settings, private configuration and the signed calendar reader
were unchanged. The reader successfully fetched the calendar.

Loopback and public HTTPS passed checks for the story, invitation, planner,
six versioned resources, excluded paths, web and native sign-in challenges
and signed-out calendar access. Seven web and five native trip reads
rejected signed-out access with 401, `{}` and `private, no-store`. Native
trip routes rejected browser origins and mixed credentials. A fresh Chrome
session loaded both `travel2` scripts and showed the sign-in screen with
private content hidden. Signed-in workflows and test writes used fictional
accounts on a disposable service. No live member session was used.

The [Family release](../identity/README.md#nest-preview-02-7) followed these
checks under separate approval. The operator left installed devices alone.

### Rollback to travel1

For a new reversal, obtain approval under the [operating boundaries](#approval-boundaries).
Confirm the current image, module hashes and settings against the saved
records. Stop on any mismatch. Ask testers to pause edits and uploads.
Warn them that tagged photos retain GPS even though the older viewer
lacks the location notice. Back up current data and code with identity
stopped. Restore only the four prior service modules from
`rollback-20261225-travel2/identity-service/` and restart the unchanged job.
Verify `:before-travel2` against the `travel1` ID above. From
`experiments/family-nest/publishing/`, restore the site:

```sh
docker image tag familynest-site-site:before-travel2 familynest-site-site:latest
docker compose --profile public up -d --no-build --no-deps --pull never --wait site
```

Repeat the [travel1 checks](#publication-checks). Expect POST `/v1/chat`
and `/v1/plans` to return 404. Preserve the current databases, additional
tables and album. Follow the precautions below for pending uploads.

### Coordinated release procedure

For subsequent releases, review the [approval boundaries](#approval-boundaries).

1. **Target and action:** preserve the current site image and the
   `fyi.lounge.familynest.identity` LaunchAgent, service and settings on
   the Mac. Warn users that browser sessions will end. With the service
   stopped, back up the private configuration, account and plan databases
   and album together. Update `service.mjs`, `trip.mjs`, `chat.mjs` and
   `album.mjs` together, preserving `calendar-reader`, OAuth and trip
   configuration. Restart the service. Recreate only `site` in
   `familynest-site` with the reviewed `nginx.conf` and `travel2` planner
   files. Leave the story, tunnel and waitlist alone.
2. **Verify:** before activation run the [isolated proxy](#local-verification),
   [web](#travel-day-checks) and [native](../identity/README.md#verify-the-native-candidate)
   checks. Use a disposable trip for writes and retries. Confirm a tagged
   JPEG is disclosed on full download and has no GPS in the preview.
   Verify both `travel2` scripts load after a fresh page load. After activation
   check the five native trip routes over loopback and HTTPS. Require
   `private, no-store`, rejection of unsigned, browser or mixed credentials,
   and no unexpected routes. Verify the story, invitation, planner,
   signed-out login and calendar boundaries. For approved member reads,
   confirm the same trip ID across refreshes, versions, role, QR attachment,
   chat and album without logging private content. Compare the existing
   plans, messages, accounts and media against the backup.
3. **Rollback:** stop native testing. Restore the pre-change site image
   and service modules together. Verify the previous routes, including
   the calendar pilot and web planner. Preserve current databases, album
   and the additional `native_trip`, `native_plan_receipt` and
   `removed_media` tables. Reconcile any album removals made during
   rollback before resuming interrupted uploads. Previously shared GPS
   remains in tagged JPEGs. The older web viewer lacks a location notice;
   alert members to that risk before reverting. Leave queued work on
   devices intact. Device installation and TestFlight changes require
   their own approval, checks and rollback.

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

The `/blonien` page serves a generic sign-in screen and local scripts,
styles and artwork. The [identity service](../identity/README.md#optional-private-web-trip)
requires the exact registered family and separate Google clients for web
and iOS. Keep trip data, calendar credentials, passes and media outside the
web image. Disable edge caching and request/response logging for private
routes, including callback queries, cookies and authorization headers.

* **Web:** the [proxy](nginx.conf) permits one GET callback and exact
  same-origin JSON POST routes under `/blonien/` for `login`, `session`,
  `conditions`, `terrain`, `save`, `delete`, `check-in`, `chat`, `passes`,
  `locations`, `album` and `logout`. Only the planner page allows
  WebAssembly compilation, same-origin geolocation and blob images and
  video. Camera and microphone privileges stay disabled. Browser captures
  use the device file picker. [Location sharing](../identity/README.md#family-check-ins-and-location)
  requires explicit consent.
* **Native:** the original five sign-in and calendar routes remain.
  `/v1/trip`, `/v1/locations` and `/v1/album` accept exact JSON POSTs
   with a native bearer token. `travel2` added `/v1/chat` and
  `/v1/plans`. The proxy rejects a browser origin or any cookie on these
  trip paths before stripping headers. The service checks the native
  login independently of the browser session.
* **Limits:** `travel2` allows 180 requests per minute per visitor
  for chat, location and native plan polling, separate from login and
  calendar. Only the two [album routes](../identity/README.md#family-album)
  accept up to 720 KiB per request for a 512 KiB part. Other trip JSON
  requests are limited to 16 KiB. Keep FFmpeg available to the Mac service
  and `album/` beside `plans.sqlite` in private storage.

The following scope describes initial activation. For later releases
review the [website release](#travel-day-release),
[service release](#surf-map-and-family-sharing) and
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
the approved release outside the story files. Follow the [approval
boundaries](#approval-boundaries). From an isolated approved tree, build
and recreate just the web service:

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
