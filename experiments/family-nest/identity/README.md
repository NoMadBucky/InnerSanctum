# Family Nest sign-in service

This Mac holds the four private reservations in
`~/Library/Application Support/InnerSanctum/Family Nest/accounts.sqlite`.
The directory is owner-only and the file is mode `0600`. Keep it out of
the app, repository, Docker lab, public DIDs and Spaces. No Google account
is bound until its first successful sign-in. Authentication returns only
the phone's own profile and an opaque session token.

## Private iPhone preview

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

For a preview rebuild, read **only the Google client ID** from the local
job file. Its origin is for the old pilot. From `experiments/family-nest`,
set `BUILD` to a new local directory and `NUMBER` to the next build number:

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
Signal package or lab screens. The export setting applies only to this
target's use of Apple system HTTPS, Keychain and CryptoKit for PKCE.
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

For rollback, expire the affected build in TestFlight and reinstall the
previous signed build 5 on the paired device if authorized. Restore the
[prior website image](../publishing/README.md#rollback) to remove public
API access. Restore the saved `server.mjs` and `service.mjs` together and
restart the LaunchAgent. Verify the prior sign-in route, preserve the
private directory and Keychain, and leave unrelated routes alone.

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
4. After separate deployment approval, route only the identity service's
   five POST endpoints: `/v1/google/begin`, `/v1/google/finish`,
   `/v1/session`, `/v1/calendar` and `/v1/sign-out`. Suppress caching and request-body
   and authorization logging. The simulator fixture bridge on port 4781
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
address. Each sign-in replaces that person's previous 12-hour app session.
The server stores only the token hash. The phone keeps the token in
device-only Keychain and rechecks it on launch and return from background.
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

With `FAMILY_TRIP_DIR` unset the browser routes are disabled. Invalid trip
files disable the trip and leave native sign-in and calendar requests available.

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
* `plans.sqlite`: created on first start, seeded once from `initialPlans`.
  Subsequent edits and deletions persist here. Preserve it across upgrades.
  The service hides expired check-ins and removes them on the next trip read
  or edit. Protect backups as carefully as the original.

The login uses a five-minute state, nonce and PKCE challenge. A successful
verified sign-in can pin the account subject. Each person has one 12-hour
browser session in memory, independent of their iPhone session. Sign-out,
replacement and service restarts invalidate browser sessions. Only the
administrator can save or delete plans. Each member controls their own
one- or four-hour check-in. A printed copy includes names and booking codes;
it omits check-ins and transient conditions.

The [conditions reader](conditions.mjs) fetches fixed public NWS Honolulu
products: SRF shore forecasts, OMR beach observations and OSO wind stations,
plus the northern forecast and alerts for the four coastal zones. It also
requests NOAA high/low predictions at five fixed tide stations. Readings
are timestamped in Hawaiʻi time. Forecasts expire after 18 hours, beach
observations after 24 and wind after two. Refreshes normally share a
ten-minute cache. No device location, account, booking or selected beach
goes to these services.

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
It checks the hour, coordinates, units and ranges and returns only the
configured cells. The model time is the forecast's valid hour. The model
runs daily and resolves roughly 500 m. Pins may share a cell. Keep the
cell offset visible when zooming. The [wave display](../site/waves.js)
converts significant height to feet, uses peak period for the optional
illustration and reverses the source bearing for travel arrows. These
estimates cannot establish exact breaking surf, currents or safe entry.
The separate NWS layers show observed beach faces and shore forecasts.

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
