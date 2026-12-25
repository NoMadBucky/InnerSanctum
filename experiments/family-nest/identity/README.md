# Family Nest sign-in service

This Mac holds the four private reservations in
`~/Library/Application Support/InnerSanctum/Family Nest/accounts.sqlite`.
The directory is owner-only and the file is mode `0600`. Keep it out of
the app, repository, Docker lab, public DIDs and Spaces. No Google account
is bound until its first successful sign-in. Authentication returns only
the phone's own profile and an opaque session token.

## Private iPhone preview

The [December 21 service release](../publishing/README.md#surf-map-and-family-sharing)
enabled the native trip snapshot, location and album APIs. The
[0.2 (7) app](#local-iphone-trip-viewer) supports iPhone and iPad,
offline chat and itinerary changes, private camera locations and RAW
capture on compatible devices. The [December 25 service update](../publishing/README.md#travel2-release)
preceded the private Family test.
See the [build 7 release record](#nest-preview-02-7). The history below
concerns the calendar pilot.

On 2026-12-18 **Nest Preview 0.2 (6)** was installed and launched on the
iPhone 16e. The [preview target](../NestPreview.xcconfig) uses
`https://familynest.lounge.fyi` over ordinary Wi-Fi or cellular. A fresh
owner sign-in was recorded after the change. The app presents the shared
calendar automatically. Only the original app uses device-specific feed
setup. The [public QR](../publishing/README.md#invitations-and-waitlist)
contains no invitation or account identifier.

The earlier **Nest Preview 0.2 (5)** was installed alongside Family
Nest on the iPhone 16e. Google Auth Platform lists **Nest Preview for
iPhone** in the **Family Nest** project (External / Testing). The iOS
client, Apple team and bundle ID matched the signed build. Google's
callback scheme matched the one the app derives from the client ID.
The Mac service accepts only this client for native sign-in.

Barry signed in with the invited account and reached Calendar. The
service confirmed an active session and a pinned Google subject on
the reservation with his original DID. The other three reservations
were unclaimed. This verified first sign-in on the phone; replacement
and session recovery have been tested offline.

The Mac's `fyi.lounge.familynest.identity` LaunchAgent runs a tested copy
of the service in `identity-service/` beside the private database. It
starts at user login. Editing this checkout does not update that copy.
The legacy Tailscale route on private port `9443` forwards to the same
`127.0.0.1:4782` as the new HTTPS proxy. Changing the origin changes the
session's Keychain key. The Cloud project owner and the family member
signing in can be different people.

For an approved preview rebuild, read **only the Google client ID** from
the local job file. Its origin is for the old pilot. From
`experiments/family-nest`, set `BUILD` to a new local directory and `NUMBER`
to the next build number:

```sh
JOB="$HOME/Library/LaunchAgents/fyi.lounge.familynest.identity.plist"
CLIENT=$(plutil -extract EnvironmentVariables.FAMILY_GOOGLE_CLIENT_ID raw "$JOB")
xcodebuild -project FamilyNest.xcodeproj -scheme NestPreview \
  -configuration Release -destination 'generic/platform=iOS' \
  -onlyUsePackageVersionsFromResolvedFile -derivedDataPath "${BUILD:?}/DerivedData" \
  -archivePath "$BUILD/NestPreview.xcarchive" \
  "CURRENT_PROJECT_VERSION=${NUMBER:?}" \
  "FAMILY_GOOGLE_CLIENT_ID=${CLIENT:?}" archive
```

Check the signed app's `Info.plist` for `fyi.lounge.familynest.preview`,
the correct client and the public HTTPS origin. The archive has no
Signal package or lab screens. The pilot's export setting covered its
use of Apple system HTTPS, Keychain and CryptoKit for PKCE. Review the
offline vault and privacy disclosures before distributing a new build.
The release simulator test opened the sample, checked all-day and timed
entries and returned to sign-in. For the device check, use the invited
account, check the agenda and **My account**, then relaunch.

The [App Store Connect record](https://appstoreconnect.apple.com/apps/6849313823/testflight)
is **Nest Preview**, team `8UZ38XK35F`, SKU `familynest-preview`.
On 2026-12-18 Apple validated and processed the HTTPS archive for 0.2 (6).
The development-signed archive and symbols are in Xcode Organizer.

The same day, the **Family** external group was verified against the four
reserved addresses. Its only build, 0.2 (6), was **Waiting for Review**.
**Automatically notify testers** was selected for this build. All four
testers still showed **No Builds Available** pending approval. There was
no public link. The prerequisite **Internal** group had no testers or builds
and automatic distribution was off.

Use Xcode-managed signing and preserve the approved build number. Upload,
review and invitations require approval. Give reviewers the signed-out
sample instructions. Keep public links off. Never use waitlist addresses.
Check tester status after review before resending an invitation. To revoke
testing access, remove the tester or build from the group. An email already
sent cannot be recalled.

The pilot rollback plan was to expire the affected build in TestFlight,
reinstall the previous signed build 5 on the paired device and restore
the saved proxy and service together. Reassess that plan before use:
the same host now serves the private trip. Any build, device or service
reversal requires separate approval. The [trip rollback](../publishing/README.md#rollback-to-days2)
keeps calendar access and leaves TestFlight and installed apps alone.

### Nest Preview 0.2 (7)

On 2026-12-25, App Store Connect showed **0.2 (6)** in **Testing**
with the **Internal** and **Family** groups. Internal used **Manual for
Xcode Builds**. Family had four testers and no public link. Initial approval
for build 7 covered validation, upload and verification only.

Xcode uploaded the validated universal 0.2 (7) archive on December 25
at 17:22 CST. App Store Connect reported **Complete** and
[build 7](https://appstoreconnect.apple.com/apps/6849313823/testflight/ios/ae5ff04b-ebff-490c-b163-1dbebcb1dbcc)
showed **Ready to Submit**, **Groups (0)** and **Individual Testers (0)**.
At that point no beta review or invitations had been requested.
Apple confirmed a validated arm64 binary for iPhone and iPad, iOS 18.0
minimum, with symbols and `get-task-allow` disabled.

After separate approval and [service verification](../publishing/README.md#travel2-release),
the shared beta description and review notes were updated to distinguish
the two builds. Build 7's **What to Test** covers offline travel documents,
sync, camera, RAW and location privacy. It was submitted for Beta App Review
with **Automatically notify testers** selected for **Family** only.

App Store Connect then showed **Testing** for 0.2 (7), four invites,
one external group and no individual testers. The Family list showed one
installation of build 7, one of build 6 and two testers still **Invited**.
The public link remained off. Build 6 stayed in testing for both groups
and remained the only Internal build. The operator added no testers, resent
no invitations and left devices alone. Invitation counts do not confirm
email delivery.

This private test includes the first [physical-device checks](#verify-the-native-candidate).
Verify passes in Files before traveling. To halt distribution, first
protect pending work and get separate approval to remove build 7 from
Family. Verify the remaining assignments and preserve build 6. Removing
access cannot recall email or recover unsynced work on a device.

The signed app matched build 6's team, bundle ID, Keychain access,
public HTTPS origin and Google iOS client.
The archive and matching debug symbols are in Xcode Organizer. The app
uses the operating system's HTTPS, Keychain and CryptoKit, including
AES-GCM for local files. The Signal lab and simulator trip fixtures are
excluded. See Apple's [encryption documentation requirements](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/).

For an approved upload, check the latest version, build uploads and
automatic distribution settings in [TestFlight](https://appstoreconnect.apple.com/apps/6849313823/testflight)
first. Use Xcode-managed signing with `manageAppVersionAndBuildNumber`
set to `false`. For Xcode 27.2 use `destination=upload` with
`method=validation` to validate, then `method=app-store-connect` for the
approved upload. Check **Build Uploads** for processing errors, then
verify the version, build, device families and group access. If a transfer
is interrupted, check Apple’s record before attempting another upload.

For future uploads, stop on a failed check before assigning the build.
Expiring a build requires separate approval. The signed-out sample shows
only the calendar. Keep private trip details out of review notes and
screenshots.

## Shared calendar reader

The signed `calendar-reader` executable sits beside the deployed server
in the owner-only service directory. It uses the same parser as the
main iPhone app. To build a candidate from `experiments/family-nest`:

```sh
swiftc -swift-version 6 -O FamilyNest/{CalendarFeed,GoogleCalendar,FamilyIdentity}.swift \
  identity/CalendarReader.swift -o "${BUILD:?}/calendar-reader"
codesign -f -s - -i fyi.lounge.familynest.calendar-reader "$BUILD/calendar-reader"
```

Install only with approval, mode `0700`. A replacement executable can
require Keychain reauthorization. For first setup only, pipe the result
of a local masked prompt directly to `calendar-reader setup` on stdin.
It checks the feed before adding a non-synchronizing Keychain item and
refuses to overwrite an existing one. Never log the address, put it on
the command line, or send it to an app or the web server.
`calendar-reader check` tests a saved subscription without printing events.
Resetting the private address at Google revokes all copies.

The service accepts a time zone only, verifies the session, invokes the
reader with that zone and rechecks authorization before responding. It
coalesces simultaneous reads in the same zone. The response contains
titles, times, all-day flags, local row numbers and a partial-result flag.
Google event identifiers, descriptions and locations are excluded.
Cloudflare and the web proxy handle the data in transit. Disable caching
and keep request bodies, responses and authorization headers out of logs.

## Configure the app

1. Create a Google **iOS OAuth client** for the exact bundle being
   installed: `fyi.lounge.familynest.preview` for Nest Preview or
   `fyi.lounge.familynest` for Family Nest. Use External / Testing.
   Google [exempts basic sign-in](https://support.google.com/cloud/answer/15549945)
   from the test-user list when requesting only `openid email`. Keep
   the allowlist in the private directory. Calendar OAuth requires
   separate configuration. Set `FAMILY_GOOGLE_CLIENT_ID` to the same
   public client ID for the service and the matching app. There is no
   client secret.
2. With Node 22.13 or newer, from this directory run `npm ci` and
   `npm test`. The tests use disposable SQLite directories, fictional
   claims and offline signing keys. To run the local service with the
   configured client ID, use `npm start` only when the LaunchAgent is
   stopped. It listens on `127.0.0.1:4782`.
3. Set the Xcode build settings `FAMILY_GOOGLE_CLIENT_ID` and
   `FAMILY_IDENTITY_ORIGIN`. The latter must be an approved HTTPS origin
   without a path. Only Debug on the simulator also accepts
   `http://127.0.0.1:4782`. Debug can take both settings from the scheme's
   Run environment. Missing configuration keeps the app signed out.
4. The calendar pilot uses five native POST endpoints:
   `/v1/google/begin`, `/v1/google/finish`,
   `/v1/session`, `/v1/calendar` and `/v1/sign-out`. The service also
   accepts `/v1/trip`, `/v1/locations` and `/v1/album` for the trip client.
   Build 7 also uses `/v1/chat` and `/v1/plans`.
   Suppress caching and request-body and authorization logging.
   The simulator fixture bridge on port 4781
   can impersonate any lab seat and must stay private to the Mac.

## How sign-in and recovery work

The [phone](../FamilyNest/FamilyIdentity.swift) requests `openid email`
in a system browser using OAuth state, S256 PKCE and a single-use,
five-minute nonce. Google Calendar access is a different grant. The
phone sends the ID token and attempt identifier to the [service](service.mjs).
It verifies Google's signature, issuer, audience, authorized party,
token age, expiry and nonce. It requires a verified, exact mailbox
(case insensitive; no alias, dot or tag substitution). For a non-Gmail
address, Google must also attest to hosting it via the `hd` claim.
See [Google's backend verification guidance](https://developers.google.com/identity/sign-in/ios/backend-auth).

The [directory](directory.mjs) atomically pins Google's stable `sub`.
Signing in again must match both the original subject and the approved
address. Each native sign-in replaces that person's previous 12-hour app
session, including a session on another iPhone or iPad. Browser sign-in
is independent. Finish syncing before switching devices. The server
stores only the token hash. The app keeps the token in device-only
Keychain and rechecks it on launch and return from background.
It clears the local session on sign-out. Neither a new phone nor a new
Google account at a recycled address can overwrite a DID.

## Directory operations

* The initial reservations already exist on this Mac. `node manage.mjs init`
  is for a **new** installation only. It takes private JSON on stdin:
  four keys `barry`, `natalie`, `evan`, `alex`, each with an `email`
  and optional confirmed `did`. It refuses to overwrite an existing file.
* After verifying the person's control of their public AT account,
  `node manage.mjs assign PERSON` accepts a PLC DID on stdin for an empty
  slot only. It cannot replace or duplicate a DID. No network operation,
  group invitation or signing authority follows from this local association.
* `node manage.mjs disable PERSON` revokes the session and blocks further
  logins while preserving the subject and DID.
* For recovery of the service itself, preserve the directory in a
  separate encrypted backup with the service stopped. The Reading Room
  backup does not contain this database. Restore the original directory
  rather than rerunning initialization, which would lose subject pins.

On 2026-12-18 the offline tests covered first use, restart, replacement,
revocation, reassignment attempts, replay and forged claims.
The [Google mark](https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg)
on the sign-in button comes from Google.

## Optional private web trip

On 2026-12-21 the Mac LaunchAgent enabled the [private trip release](../publishing/README.md#private-trip-release)
from `83c39c7`. `FAMILY_TRIP_DIR` points to the owner-only `Family Nest Trip/`
directory beside `Family Nest/`. The four active reservations matched the
trip digest. After browser sign-in and sign-out, the account bindings and
native sessions matched the backup. The signed calendar reader was unchanged.

The owner-only `rollback-20261221-83c39c7/` directory under `Family Nest/`
holds the prior service, LaunchAgent plist, a database backup taken with
the service stopped, and the image IDs in `release.json`. Preserve the
current account and plan databases during service rollback. Further live
changes require [approval for both services](../publishing/README.md#private-trip-route).

The [island map update](../publishing/README.md#island-map-update) later
replaced the private elevation and hillshade grid. Its rollback requires
restoring the previous grid before reverting the web image.

The [shared planning and travel-day releases](../publishing/README.md#shared-planning-and-travel-days)
added chat, protected passes and day-specific clocks. On December 21,
[`swell1`](../publishing/README.md#surf-map-and-family-sharing) enabled
the [native snapshot](#local-iphone-trip-viewer), [location sharing](#family-check-ins-and-location),
[family album](#family-album) and expanded conditions reader. The `swell1a`
outlook update and [December 23 travel update](../publishing/README.md#travel-day-release)
changed only the website. The identity service kept running during `travel1`.

Starting this service against a trip creates additional tables and can run
album recovery. Use a disposable trip for testing. See the
[release boundaries](../publishing/README.md#approval-boundaries)
before proposing any live update.

An unset `FAMILY_TRIP_DIR` or invalid trip configuration disables both
browser and native trip features. Native sign-in and calendar remain available.

The [trip service](trip.mjs) uses one process and the existing four directory
reservations. Browser sign-in requires a **Web application** OAuth client
distinct from the iOS client, with the exact Google redirect URI
`https://familynest.lounge.fyi/blonien/callback`. The existing web client in
the same project has only this redirect and requests `openid email` for
[basic sign-in](https://support.google.com/cloud/answer/15549945).
Keep `FAMILY_GOOGLE_CLIENT_ID` pointed at the iOS client.

Prepare a dedicated absolute directory outside the checkout, the web root
and the public Docker build contexts, owned by the LaunchAgent user (`0700`,
files `0600`). Set `FAMILY_TRIP_DIR` to that directory only at activation.
Keep these files private:

* `web-client.json`: Google's downloaded `web` credentials, including the
  redirect URI and client secret. Never pass a secret via a command argument.
* `trip.json`: `rosterDigest`, `trip` and `initialPlans`. The digest covers
  JSON-encoded `[person, lowercaseEmail]` pairs sorted by person, using
  SHA-256 in lowercase hex. Compare locally without printing addresses.
  Stop on a mismatch and resolve it with the owner. Preserve existing pins.
  The itinerary uses ISO local dates, IANA time zones per airport and an
  explicit offset on each flight timestamp. It can include a private guide
  with an embedded coast outline, area and beach data and source links.
  Keep the optional `terrain` object alongside `trip` at the top level.
  Only the authenticated `terrain` POST returns it, so refreshing the
  session does not download the elevation grid or local streets again.
* `passes.pdf` (optional): reviewed, receipt-free ticket pages. Set the
  top-level `passBook` in `trip.json` to the saved reservation's `planId`,
  `day`, `confirmation` and the PDF's lowercase hex `sha256`. An authorized
  download rechecks the file, digest and booking. Changing the booking
  type, date or confirmation can disconnect the passes. Confirm actual
  plan IDs in the private database before enabling downloads.
* `plans.sqlite`: created on first start, seeded once from `initialPlans`.
  Subsequent edits and deletions persist here. Changes to `initialPlans`
  do not update an existing itinerary. Preserve the database across upgrades.
  The service hides expired check-ins and removes them on the next trip read
  or edit. Protect backups as carefully as the original.

The login uses a five-minute state, nonce and PKCE challenge. A successful
verified sign-in can pin the account subject. Each person has one 12-hour
browser session in memory, independent of their iPhone session. Sign-out,
replacement and service restarts invalidate browser sessions.
Each browser login also receives an independent `viewId`.
The planner echoes it after the first session read so the service can
reject drafts and other actions from an old tab after the cookie changes.
Only the verified cookie authenticates a browser.

### Shared trip planning

All invited members can add and edit itinerary entries
and reservations. Save checks the entry version and returns 409 for a
concurrent edit. The editor keeps the unsaved text until the member
chooses to reload or cancel. Only the administrator can delete entries.
The issued flight schedule remains read-only. Planner edits have no
effect on provider bookings or the shared calendar. Each member controls
their own one- or four-hour check-in.

`trip.dayZones` optionally maps an ISO date to a `zone` (IANA identifier)
and a display `label`. Other dates use `trip.zone`. The itinerary,
upcoming event and editor use the plan's local clock. Each flight retains
the date, time and time zone of each airport. The last arrival day stays
visible for connections and ground transport. Guide conditions use Hawaiʻi
time regardless of the selected itinerary day.

The [trip chat](chat.mjs) uses the web session or a verified native session
and the same private database.
It adds message, reaction and per-member read tables without changing
the plan schema. The sender comes from the verified session. Retrying
the same send uses the original nonce. Replies reference a message ID.
Removing your own message clears its text and reactions and leaves a
placeholder. Backups may retain prior text. Messages are readable on
the host and persist across restarts. This is separate from the simulator's
Signal experiment. There is no external chat provider or push delivery.

The web planner requires a connection to reopen, refresh or write.
Chat refreshes every five seconds while visible. Session refreshes include
an unread count without message text. An unsent draft stays in the tab
until reload, session expiry or sign-out. Save the itinerary and ticket
PDFs separately before going offline. Printing includes names and booking
codes and omits chat, check-ins and transient conditions. Downloaded
copies remain on the device after sign-out. The native app uses a separate
session. Only build 7 syncs the trip.

The [conditions reader](conditions.mjs) fetches fixed public NWS Honolulu
products: SRF shore forecasts, OMR beach observations, OSO wind stations
and [island weather](#weather-and-daylight). It also requests NOAA high/low
predictions at five fixed tide stations and an [island-wide wave model](#island-guide).
Readings are timestamped in Hawaiʻi time. Forecasts expire after 18 hours,
beach observations after 24 and wind after two. Refreshes normally share
a ten-minute cache. Missing observations stay blank. No device location,
account, booking or selected beach goes to these services.

### Family check-ins and location

The [location service](locations.mjs) accepts same-origin browser POST
`/blonien/locations` and native bearer POST `/v1/locations`. It
adds `family_request` and `family_answer` to `plans.sqlite`. A request
posts to chat and prompts all four members, including the requester,
for four hours or until closed. A written check-in, **I’m okay** or a
one-time pin acknowledges it. The request and answers survive reconnects.
The web session updates each minute, the open Family panel polls every
15 seconds and the foreground app checks about every 20 seconds. No push
service wakes a closed app. A request never activates tracking.

Each person can start one sharing session across devices. A new start
replaces the prior grant. Updates need that grant and the original login.
Stop revokes the grant; **Remove my pin & stop sharing** can revoke a
different device even while its pin is absent. The window ends after an
hour or at login expiry, whichever comes first. The clients round fixes
to three decimals before sending, show at least 100 m uncertainty and
target 20 seconds between updates. Pins are limited to the Kauaʻi area.
At 45 seconds a pin is stale. Within two minutes it disappears, including
after a lost connection. Only the latest fix is held in server memory.
The database, chat and offline trip omit coordinates.

The [browser](../site/family-map.js) asks permission on an explicit
action over HTTPS and pauses while hidden or offline. The [development app](../FamilyNest/TripLocations.swift)
requests When In Use permission and shows a stop control. Only an explicit
ongoing share enables background updates with the iOS indicator. The
credential for that share stays in memory; quitting ends updates. There
is no automatic relaunch. Neither client sends pins to a map provider.
Treat the map as approximate and use emergency services in an emergency.

### Family album

The [browser](../site/album.js) and [development app](../FamilyNest/AlbumScreen.swift)
use authenticated POST `/blonien/album` and `/v1/album` respectively.
Everyone may share. Only the sender and administrator may remove an item.
Captures and selections remain on the device until explicitly shared.
Videos may include sound. Web camera options depend on file picker support.
The native camera limits recordings to 60 seconds. Photos and Files imports
use the system pickers. The app converts selected photos, including HEIC,
to JPEG. Playback uses temporary protected files on iOS and revocable
in-memory URLs in the browser. Build 7 caches the first 12 previews
separately from the trip. As camera review opens, the app saves a protected
private copy. Check for **Saved privately** before closing the app. If
storage fails, keep reviewing and retry or export. A recording over
32 MiB stays in a protected temporary file for direct export to Photos.
Save it before leaving the app or the session ends. For imports and
downloads, **Keep** saves a private copy. Only **Share with family**
queues delivery. The app retains prior saves and camera captures after
acknowledgement and releases temporary copies of directly shared imports.
Export to Photos requests add-only permission. Review and the
[full-screen viewer](../FamilyNest/PhotoViewer.swift) use the same
orientation-correct image, decoded off the main thread at up to 4,096
pixels on its long side. Zooming never opens the DNG or fetches another
copy. Private thumbnails decode one at a time with a bounded, in-memory
cache for each login.

#### Camera location and RAW

With **Keep camera locations** on and When In Use permission, the
[still camera](../FamilyNest/CameraLocation.swift) samples location only
while open in the foreground. It uses available shutter metadata or a
recent fix near the shot. Approximate fixes can be several kilometers
away; Wi-Fi iPads may have no fix. Denial, opting out or a missing fix
still allows a photo. This never starts a live map share. The app keeps
the shutter time in its encrypted media index, using the capture callback
time if the camera provides no timestamp. Photos exports keep the capture
time and available coordinates. Each family share starts with **Include
location with family** off, including a new share of a downloaded copy.

The [RAW camera](../FamilyNest/RawCamera.swift) checks the rear 1× camera
for Apple ProRAW and then Bayer RAW. The encrypted DNG can exceed the
album limit. **Save RAW to Photos** and **Save DNG to Files** export that
original, which may contain GPS. **Save JPEG to Photos** exports the
companion. A missing JPEG still permits recovery of an intact DNG. Only
the JPEG can be uploaded. Exports may sync via iCloud.

The app keeps private coordinates in the encrypted index, separate from
the JPEG upload. The upload omits the private capture time.
An explicit opt-in sends `cameraGPS` on the last part
of a trip-bound native photo upload. Pause and retry preserve the choice.
The server validates the coordinates and adds EXIF GPS to the normalized
full JPEG only. A tagged download carries `X-Photo-Location: included`
and the web viewer warns the recipient. Lists and thumbnails omit GPS.
The server and authorized recipients can read shared coordinates.
Removal cannot revoke a recipient's saved copy.

The [album service](album.mjs) requires local FFmpeg with the `fd` input
protocol and `mjpeg`, `libx264` and `aac` encoders. The Mac uses
`/opt/homebrew/bin/ffmpeg`. Install FFprobe alongside it for the media
tests. Check for skipped tests before approving a release. The service
accepts sequential 512 KiB parts with an item UUID for retries. Native
`resume` reports the offset of this login's unfinished transfer or a
completed receipt. A new login or service restart restarts an incomplete
item at byte zero. `removed_media` keeps retired UUIDs so a missed final
reply cannot resurrect a removed item. Pausing stops further attempts;
an in-flight final part can still succeed. Incomplete transfers expire
after 120 seconds without progress. Input and shared copies are each
limited to 32 MiB per item. The shared quota including thumbnails is 2 GiB.

Originals use unlinked temporary files. FFmpeg strips supplied metadata
and creates a JPEG thumbnail plus a JPEG or H.264/AAC MP4 before the
optional [camera location](#camera-location-and-raw) is applied. Images and
audio can still reveal personal information. The host can read shared
media. Keep `album/` beside `plans.sqlite` outside the web root, with
directories `0700` and files `0600`. Back up both together with the
service stopped. At startup the service restores staged copies with
`family_media` rows and discards unfinished work. Resolve conflicting
copies from a consistent backup. Removal cannot erase earlier backups.

### Local iPhone trip viewer

The [service](service.mjs) accepts `POST /v1/trip` with `{}` and a valid
native bearer token. For native trip routes the [proxy](../publishing/nginx.conf)
rejects requests carrying a browser origin or cookies before forwarding
the authorization header. The [snapshot](trip.mjs)
checks the reserved account and roster digest. It returns the account and
session expiry, sync time, travel clocks, airports, flights, current plan
rows and any matching, verified PDF. If the registered PDF is unreadable,
refresh fails to protect a good saved copy. Chat, check-ins, location,
album, guide data and credentials are excluded.

Build 7 opens [Trip](../FamilyNest/TripScreen.swift) first and saves the
snapshot automatically. It runs natively on iPhone and iPad from OS 18.
The single resizable iPad scene supports all four orientations. At 720
points or wider, Trip and Album use two columns unless accessibility text
is selected. The service now includes the verified person,
role, trip ID and plan versions. The ID is created once in `native_trip`
in `plans.sqlite`. Preserve the database, including `native_plan_receipt`,
when upgrading the same trip. Start a new database and album for a new
trip. Older snapshots remain readable until their original expiry.

`/v1/plans` accepts the trip ID for a lightweight refresh and optionally
a nonce plus `plan` or `delete`. The mutation and receipt commit together.
Retries by the same account with the same payload return the current
itinerary. A conflicting version or reused nonce with different content
returns 409. Only the administrator can delete. The `documentRevision`
returned by both `/v1/plans` and `/v1/trip` changes when the configured
flights, clocks or approved PDF change. This prompts a new verified
snapshot even when the same reservation still owns the passes. Polls
omit the PDF and passenger list. `/v1/chat` uses the same
trip ID and web room. Only the author receives their own retry IDs.
An unchanged chat page or album list can be refreshed without resending
message bodies or thumbnails. The current client sends the trip ID on
every album operation. Existing album clients remain compatible. Chat
and uploads can proceed while a replacement PDF downloads.

The [store](../FamilyNest/TripStore.swift) uses two [protected stores](../FamilyNest/SavedTrip.swift)
with AES-GCM, device-only Keychain keys, complete file protection and
backup exclusion:

* The last successful trip and passes, most recent 40 chat messages,
  album previews and last opened calendar are bound to the current
  session. Calendar times retain the zone of the request. A refresh
  leaves the original 12-hour deadline in place. The app clears these
  copies on expiry, rejection, replacement or explicit sign-out.
  Offline devices learn about revocations on reconnect.
* A separate key per service, account and trip protects saved changes,
  a private chat draft, pending sends and private media. Explicit saves
  reach disk first. Chat saves a draft after 350 ms of idle time or when
  leaving the chat. It keeps the text and parent ID without storing a
  quoted message in the journal. Only **Send** moves it to the queue.
  Relaunch, reconnect or foregrounding resumes delivery. Rejected edits
  stay available for comparison. After expiry the same verified member
  can reopen this work after downloading the same trip. **Sign out and
  clear** discards it. App deletion and phone replacement lose local work.
  Check the waiting count before removing a build.

A camera save authorized before expiry can finish sealing the capture
after the session locks. An encrypted receipt lets the next verified login
for the same member and trip recover the private item exactly once. This
never queues sharing. A damaged receipt leaves the protected originals
in place and displays a warning without blocking unrelated work. Explicit
sign-out cancels outstanding saves for that trip, even from an earlier login.

There is no general background sync or push. Location has its own
explicit consent and expiry. For longer journeys, use [separate PDFs](../FamilyNest/TripPDF.swift)
and airline boarding passes. The itinerary includes confirmed plans,
names and booking references. Exports to Files and Photos remain after
sign-out and can sync to other devices.

The local Trip tab groups each flight's departure and arrival by the
airport's calendar date and sorts them alongside plans by instant. An
overnight connection has its own day even without a plan. Trip status
distinguishes a saved itinerary from saved QR passes. When a successful
refresh no longer includes previously attached passes, the app flags
their removal and updates its own saved copy. Replaced passes prompt
the member to save the new PDF in Files. If a small refresh detects a
change but the full download fails, the app flags the older copy on Trip,
in the pass viewer and at export. An encrypted session marker keeps this
warning through an offline relaunch without overwriting the usable PDF.

On 2026-12-23 the [saved trip test](../Tests/SavedTripTests.swift) reopened
the encrypted copy and decoded five distinct fictional QR codes in order.
It rendered each PDF page at 390 and 600 pixels wide on macOS, with runs
in both Honolulu and Chicago time zones. The preview sources compiled
unsigned for arm64 iOS 18. Verify the actual display, locked-device
protection and scanning with a physical phone before relying on the app.

On 2026-12-21, [Swift tests](../README.md#verify-without-a-simulator)
ran in both travel time zones. With fictional accounts, iPhone and iPad
simulators exercised opt-in, removal, cold offline launch, failed refresh,
reconnection, sign-out and revocation. All five sample QR pages decoded on
each. The iPad used iPhone compatibility mode. An iPhone simulator also
verified Photos selection, album sharing, a one-time pin, a background
update received by the test server and removal after Stop. Test actual
camera and microphone permissions, locked-screen delivery, cellular
interruptions, battery use and member sign-ins on physical devices before
distribution. The API release left TestFlight, installed apps and provider
settings unchanged.

### Verify the native candidate

Run the [Swift and loopback checks](../README.md#verify-without-a-simulator)
and `npm test` in `identity/` with FFmpeg and FFprobe. Use Xcode with the
resolved package versions. From `experiments/family-nest`, set `SIM` to
the ID of a **disposable simulator** and `BUILD` to an external temporary
directory. Use one simulator at a time. Tests save fictional JPEG and DNG
files to simulator Photos and change location permissions. For the window
test use an iPadOS 26+ simulator with windowing enabled and normal text.
The large-text test checks the single-column layout on iPhone and at
the largest text size on iPad. On iPadOS 27.2 it confirms reported clipping
against the rendered text, because the accessibility audit flags some
fully visible labels. If the last line extends below the Trip list,
the test scrolls, requires the full label to fit in the list and checks
the rendered words again. Missing text still fails.

On 2026-12-25, 111 of 112 UI checks passed on the first run across
iPhone 16e, iPhone SE (3rd generation), iPad Air 11-inch (M4) and iPad
mini (A17 Pro), all on 27.2. The mini's initial screenshot ended before
the last word of the one-hour sign-in warning. After the test scrolled
to reveal it, the focused rerun passed. Vision confirmed the full warning
in the second image and rejected the original crop. Neither run had
skips or runtime warnings. The signed app was unchanged.

Run the simulator checks in a separate shell so a failed test also shuts down
the device you booted. Use a fresh, stopped test device for each run.

```sh
SIM="${SIM:?}" BUILD="${BUILD:?}" /bin/sh -e <<'SH'
xcrun simctl boot "$SIM"
trap 'xcrun simctl shutdown "$SIM"' EXIT
xcrun simctl bootstatus "$SIM"
xcodebuild -project FamilyNest.xcodeproj -scheme NestPreview \
  -configuration Debug -destination "platform=iOS Simulator,id=$SIM" \
  -onlyUsePackageVersionsFromResolvedFile -derivedDataPath "$BUILD/Debug" \
  FAMILY_GOOGLE_CLIENT_ID=123-test.apps.googleusercontent.com \
  FAMILY_IDENTITY_ORIGIN=https://offline.invalid \
  -parallel-testing-enabled NO test
SH
```

Repeat on both iPhone and iPad. The unsigned device build runs once,
without a simulator:

```sh
xcodebuild -project FamilyNest.xcodeproj -scheme NestPreview \
  -configuration Release -destination 'generic/platform=iOS' \
  -onlyUsePackageVersionsFromResolvedFile -derivedDataPath "${BUILD:?}/Release" \
  FAMILY_GOOGLE_CLIENT_ID=123-test.apps.googleusercontent.com \
  FAMILY_IDENTITY_ORIGIN=https://offline.invalid CODE_SIGNING_ALLOWED=NO build
```

For manual runs use `-sample-trip` in Debug on the simulator. Use **Go
offline** or relaunch with `-sample-trip -sample-offline` after saving
the trip. Add `-sample-camera` to exercise location permission and
`-sample-raw` for a [synthetic sensor chart](../FamilyNest/SampleDNG.swift).
The [fixture](../FamilyNest/TripRehearsal.swift) has a separate
Keychain namespace and an in-memory server that resets on process exit.
The [UI tests](../NestPreviewUITests/TripUITests.swift) use unique sample
IDs, and cancel the Files pickers to avoid writing to a synced provider.
Neither the fixture nor its controls ship in the Release app.

On Apple silicon, also run the HTTP and PDF tests inside a disposable
simulator. The Swift client talks to a temporary loopback
service with its own database. The test uses in-memory keys; the UI tests
above exercise the simulator Keychain separately. The iOS client also
tests [photo and movie import](../FamilyNest/AlbumMedia.swift), including
rotated HEIC and JPEG images with fictional GPS metadata.

```sh
xcrun --sdk iphonesimulator swiftc -target arm64-apple-ios18.0-simulator \
  -swift-version 6 -D NEST_PREVIEW \
  FamilyNest/{TripStore,SavedTrip,FamilyIdentity,GoogleCalendar,CalendarFeed,PhoneSecrets,AlbumMedia,CameraLocation}.swift \
  Tests/LocalTripTests.swift -o "${BUILD:?}/ios-native-sync"
xcrun --sdk iphonesimulator swiftc -target arm64-apple-ios18.0-simulator \
  -swift-version 6 -D NEST_PREVIEW \
  FamilyNest/{SavedTrip,TripPDF,FamilyIdentity,GoogleCalendar,CalendarFeed,PhoneSecrets}.swift \
  Tests/SavedTripTests.swift -o "${BUILD:?}/ios-pdf-tests"
SIM="${SIM:?}" BUILD="${BUILD:?}" /bin/sh -e <<'SH'
xcrun simctl boot "$SIM"
trap 'xcrun simctl shutdown "$SIM"' EXIT
xcrun simctl bootstatus "$SIM"
for zone in America/Chicago Pacific/Honolulu; do
  TMPDIR="$BUILD" SIMCTL_CHILD_TZ="$zone" node Tests/LocalTrip.mjs \
    xcrun simctl spawn "$SIM" "$BUILD/ios-native-sync"
  SIMCTL_CHILD_TMPDIR="$BUILD/" SIMCTL_CHILD_TZ="$zone" \
    xcrun simctl spawn "$SIM" "$BUILD/ios-pdf-tests"
done
SH
```

For the large-file run, also compile the first command with `-O`,
`-D NEST_LARGE_MEDIA_TEST` and `FamilyNest/SampleDNG.swift`. Inspect the
Release `Info.plist` for device families 1 and 2, four iPad orientations,
OS 18 minimum, permissions, version and expected origin. Confirm that the
[privacy manifest](../PrivacyInfo.xcprivacy) is in the app and declares
`CA92.1` for the camera location preference in the app's own defaults.
Check the binary and resources for test controls, lab endpoints, credentials
and databases.
An unsigned verification build cannot be installed on a physical device.

Before travel use, verify a separately approved signed build and service:

1. Use two invited test members on iPhone and iPad. Verify replacement
   login with the same member, offline relaunch, locked-device protection
   and recovery by the original member after expiry. Check a competing
   edit, private draft, queued send and paused upload over cellular.
2. Save both PDFs to local Files. Verify them offline after sign-out and
   scan each fictional pass with a second device. Rotate and resize the
   iPad with a pass open. Check large text, VoiceOver and keyboard controls.
3. Test camera, microphone, Photos and location denial and approval,
   including reduced accuracy. Check a real fix and an unavailable fix.
   Verify untagged and explicitly tagged JPEG downloads, thumbnails,
   capture times on private exports, offline zoom and the separate live
   map controls.
4. Check ProRAW, Bayer RAW and unsupported hardware. Rotate the device,
   interrupt capture, and try full screen if multitasking blocks access.
   Inspect original DNG orientation, metadata and editability in a RAW
   editor. Verify the companion upload, low storage and oversized video
   export. Review privacy, encryption and location disclosures before
   distribution.

### Weather and daylight

The service checks NWS district forecasts and alerts for North
(`HIZ029`), East (`HIZ030`), South (`HIZ031`), Southwest (`HIZ003`) and
Mountains (`HIZ004`). The [weather panel](../site/sky.js) shows issue
times, rain chances, temperature ranges and up to 14 periods per district.
The original two-period North summary remains available. Named periods
without timestamps use approximate 6 am and 6 pm boundaries in Hawaiʻi.
If the bulletin skips ahead, the panel labels the next period **Next
forecast** and keeps later periods readable. Only a current period can
supply the forecast overlay. Reject future issue times and forecasts aged
18 hours or more.

The four fixed NWS observation stations are Hanalei (`HLIH1`), Līhuʻe
Airport (`PHLI`), Lāwaʻi (`044HI`) and Barking Sands (`PHBK`). A sky
report less than 90 minutes old takes priority at its station. Temperatures
are checked separately. A temperature alone leaves the district forecast
sky in place. Earlier precipitation totals cannot establish present rain.
Clouds and rain elsewhere illustrate the district forecast, including
possible showers over the period. Check radar and warnings for local hazards.

The [clouds](../site/clouds.js) use a small volume per visible bank, with
directional lighting, shadows projected onto relief and three layers of
rain. Shape, height and movement are illustrative. The Weather switch
starts on, persists within the current map and leaves the weather panel
accessible when off. Dawn, day, dusk and night use current solar elevation
at the island center, independent of trip dates and saved forecast times.

### Island guide

The [map](../site/atlas.js) uses an approximate outline derived from the
[2024 Census county boundaries](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_500k.zip)
(GEOID `15007`, main island). Positions are for orientation only.
`trip.guide.map` holds the beach pins, reporting stations, simplified roads
and routes. Tap the island or a label to zoom to a coastal area. Drag to
rotate and tap the compass for north-up. The home switch uses the guide's
home name and the approximate driving origin. An arrow points toward home
when its pin is off screen or covered by a beach label. The driving view
traces selected road segments to the listed stop. Stops may precede a walk
or shuttle. Confirm access and directions separately. Road geometry
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
via [Geofabrik](https://download.geofabrik.de/north-america/us/hawaii.html).

Where the guide assigns water cells, the reader requests one island-wide
grid for the current UTC hour from [PacIOOS SWAN](https://www.pacioos.hawaii.edu/waves/model-kauai/).
It checks the hour, coordinates, units and ranges. The service returns
the configured cells at full precision and includes the optional `seaV1`
field for the [height and period charts](../site/wave-chart.js).
It is a 150 × 122 grid at 0.005° spacing,
north first, with three big-endian unsigned 16-bit values per cell:
centimeters, tenths of a second and degrees from. A zero period means
no sample. The model time is the forecast's valid hour. The model
runs daily and resolves roughly 500 m. Pins may share a cell. Keep the
cell offset visible when zooming. The [wave display](../site/waves.js)
converts significant height to feet, uses peak period for the optional
illustration and reverses the source bearing for travel arrows. These
estimates cannot establish exact breaking surf, currents or safe entry.
The separate NWS layers show observed beach faces and shore forecasts.

The [ocean layer](../site/ocean.js) blends up to 12 coastal wave
trains, with the grid modulating their strength in WebGL. A selected break
uses its own cell. Peak period sets the cadence at 1× and 4×. Direction,
period and significant height are model values; spacing, foam, sets and
breaking locations are illustrations. Beach reports have their own time
and station and do not drive motion. WebGL 2 falls back to Canvas 2D.
Reduced motion starts paused. The [zoom controls](../site/map-zoom.js)
support two fingers, a trackpad or buttons. The map key describes the
current terrain exaggeration. Depth contours are omitted.

For the optional `terrain.seafloor` layer, use Smith, Johnson and the
University of Hawaiʻi Mapping Research Group's [50 m Main Hawaiian Islands
Multibeam Bathymetry Synthesis, version 21](https://www.pacioos.hawaii.edu/metadata/hmrg_bathy_50m_mhi.html),
distributed by PacIOOS. The [generator](../terrain/seafloor.py) expects
the [Kauaʻi NetCDF subset](https://pae-paha.pacioos.hawaii.edu/erddap/griddap/hmrg_bathy_50m_mhi.nc?z%5B(21.60):1:(22.50)%5D%5B(-160.05):1:(-159.05)%5D)
in a private working directory. The December 21 input SHA-256 was
`90c073062dcba8e38c6ec5d77efbbf6597771496989bf3c9c96f7411fb977ab1`.
From `experiments/family-nest`, with `WORK` pointing to that directory:

```sh
umask 077
uv run --no-project --with numpy --with scipy --with pillow \
  python terrain/seafloor.py "${WORK:?}/hmrg.nc" "$WORK/seafloor.json"
```

This writes a new JSON object containing the map bounds and a 2,001 ×
1,801 WebP with shaded slopes and transparent survey gaps. Keep the
source, output and standalone guide outside `site/` and version control.
Test with a disposable terrain payload. The renderer also accepts the
existing grid alone. Any live settings or service change requires separate
[release approval](../publishing/README.md#approval-boundaries).

The [relief renderer](../site/terrain.js) uses [USGS 3DEP](https://www.usgs.gov/3d-elevation-program)
elevation and hillshade. Its deflate payload has two row-delta byte
planes, with elevation stored in 6.4 m steps and zero reserved for water.
The grid is limited to 4,194,304 cells. The renderer uses smaller frames
during motion, then supersamples the settled view and interpolates
magnified land cells. The wave forecast retains its original grid spacing.
The client falls back to JavaScript if WebAssembly is unavailable and to a
flat map without a usable grid. Rebuild the small, import-free renderer
from `experiments/family-nest/` after editing [relief.c](../terrain/relief.c):

```sh
uv run --no-project --with ziglang==0.17.1 python -m ziglang cc \
  -target wasm32-freestanding -O3 -nostdlib -Wl,--no-entry \
  -Wl,--export=__heap_base -Wl,--export-memory -Wl,--strip-all \
  -o site/relief.wasm terrain/relief.c
chmod 644 site/relief.wasm
```

Optional `trip.guide.nearby` supplies `home`, `island`, `areas` keyed by
map area name, `places` keyed by listing ID, print `pages`, a dated `note`,
water precautions and reference links. The home and area lists contain an
outing idea and ordered `ids`. The island view uses the same regional
groupings as the print pages. Recheck hours, holiday exceptions, reservations
and closures with each linked operator before updating the guide. The
conditions refresh does not update listings or access restrictions.
Only user-initiated links open maps and venue sites. Keep all guide data,
standalone exports and printouts out of Git and the public image.

Run `npm test` for the offline authentication, authorization, persistence,
revocation and condition tests. Use fictional data in a disposable directory
for integration testing. Keep production data out of the test harness.
