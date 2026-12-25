# Family Nest

The private Family group can test [Nest Preview 0.2 (7)](#nest-preview-on-testflight)
on iPhone and iPad. The [trip app](#iphone-design-preview) and
[web planner](https://familynest.lounge.fyi/blonien) share the same plans,
chat and album. Save and check the travel PDFs before losing coverage.
Build the trip app with **NestPreview**. The separate **FamilyNest** scheme contains the
[practice app](#try-it-on-an-iphone) and [Atmosphere and Signal experiments](Design.md).

## Private trip planner

Open the [family planner](https://familynest.lounge.fyi/blonien) in a
browser and sign in with the invited Google account. All four members can
add and edit plans and bookings. Only the administrator can delete them.
Flight tickets are read-only. Updating a reservation here does not change
it with the provider. The [December 21 release](publishing/README.md#surf-map-and-family-sharing)
added the interactive island guide, check-in requests, optional location
sharing and the family album.

Before losing service, open **Bookings** and save the itinerary and passes
as separate PDFs. Open both offline and check all pass pages. These private
downloads remain on the device after sign-out. Editing and chat need a
connection to the Mac. The [chat service](identity/README.md#shared-trip-planning)
stores messages on the host, independently of the simulator's Signal lab.

### Travel days and offline copies

The [December 23 website update](publishing/README.md#travel-day-release)
added the travel controls below. If the planner was already open, finish
any edits or uploads and reload once while online.

* Tap **Up next** to open the right date and highlight the connecting
  flight. On an overnight journey, each airport shows its own date and
  time. **All days** and the printed itinerary include a short summary
  on the arrival day. Check your airline for delays and gate changes.
* On a phone, **Trip PDFs** opens **Bookings**. Save the itinerary and
  any attached passes separately. On iPhone or iPad, spread two fingers on
  the print preview, then choose **Share → Save to Files → On My iPhone**
  or **On My iPad**.
  If the pass download needs a second tap, **Download again** is available
  for one minute. Open both files in airplane mode. Check every pass page.
  Keep the airline's boarding passes separately.
* The open tab shows the last successful update when a refresh fails.
  **Retry** checks for changes. A closed tab needs a connection to reopen.
  The itinerary can still advance to the next travel day while offline,
  until the 12-hour session expires. Replace your downloads after edits.
* If you stop location sharing while offline, updates stop on this device
  immediately. Keep the tab open to confirm removal on reconnect. A pin
  already sent can remain visible for up to two minutes.
* If an upload loses its final reply, leave the album open and use
  **Retry sharing**. Selecting the file again starts a new upload and
  could create a duplicate. **Shared with family** confirms delivery
  even if the album has trouble reloading. The sender and administrator
  can still remove an item if its download fails.

### Island guide and family sharing

* In **Guide**, pinch to zoom, drag to rotate and tap the compass for
  north-up. **Swell tour** opens a full-screen view with a **Seafloor
  only** option. Choose **Height** or **Period**, then tap colored water
  for modeled values. The moving waves illustrate the model. Check local
  warnings and lifeguard advice before entering the water.
* **Weather** shows or hides clouds, rain and temperatures. Tap the clock
  for station observations, district forecasts and outlooks. If a bulletin
  starts with a future period, the panel labels it **Next forecast**.
  Lighting follows the current time on Kauaʻi.
* **Roads** shows mileage, estimated drive times and where each drive
  ends. **Nearby** lists stops around the driving origin.
* **Day & map** pairs the whole island with the selected day's schedule
  on landscape tablets and desktops. Changing dates preserves the camera.
  **Island ideas** uses the day and selected coast to suggest short stops.
  Check opening hours and travel time before saving a draft.
* In **Guide**, zoom in to find 12 illustrated discoveries across four
  shores. The field guide has clues, progress and an off switch. **Games**
  includes **Ride the Set** (up to four riders, timed or untimed) and
  **Kauaʻi Stories** (four chapters on surfing, history, farming and
  navigation). Finds and scores last until reload. Both games work offline
  in the standalone surf preview.
* In [Family](identity/README.md#family-check-ins-and-location),
  request a check-in from everyone or reply by text or one approximate
  pin. Location sharing is off by default. On Kauaʻi you can share for up
  to one hour and stop at any time. The browser pauses while hidden or
  offline. Pins disappear within two minutes of the last update. Open the
  planner to see active requests; there are no push alerts.
* Choose **Album** in **Chat** or **Family album** in **Family**. Take or
  select a photo or short video, review it, then choose **Share with
  family**. The sender and administrator can remove a [shared item](identity/README.md#family-album).
  Sharing media or locations requires a connection.

### iPhone design preview

**Nest Preview 0.2 (7) for iPhone and iPad** entered [Family testing](identity/README.md#nest-preview-02-7)
on December 25 and requires iOS or iPadOS 18 or later.
On a wide iPad, the next event and passes sit beside the itinerary. Album
puts the photo beside the sharing and export controls. A narrow window
or accessibility text size switches to one column. With a keyboard, use
Command-N for a plan, Command-S to save it and the arrow keys to step
through QR passes. In Chat, Return adds a line, Shift-Command-D sends and
Command-period hides the keyboard. The [December 25 service update](publishing/README.md#travel2-release)
enabled native chat and itinerary edits. Use the [website instructions](#travel-days-and-offline-copies)
if the app is unavailable.

**Choose one device for the app per person.** Signing in on iPad replaces
that account's iPhone app session, and vice versa. Use the web planner on
the other device. Drafts, queued changes and private photos stay on the
device where you made them. Let it finish sharing before switching.

**Before leaving coverage:** Sign in while online. Open **Trip**, pull
down to refresh and check the saved itinerary, QR status and sign-in
deadline. Open **Calendar** to save its agenda. Under **Flight details &
trip PDFs**, save the itinerary and the original QR passes separately to
**On My iPhone** or **On My iPad**. Save airline boarding passes separately.
In airplane mode, relaunch the app and open both files in Files. Check every QR
page. The PDFs contain private details, retain the last confirmed version
and outlast the app's 12-hour login. Replace them after important changes.

* **Trip:** **Up next** jumps to the next timed item or flight. Each
  airport uses its own clock, including after midnight. Use **+** or
  **Edit** to change a plan or booking. Only an administrator can delete
  one. To undo an offline deletion before sync starts, open **Edit** and
  choose **Cancel deletion**. Review competing edits before choosing a
  version. Changing a reservation’s date, type or confirmation may detach
  QR passes for everyone. If a new download fails, you may see **Travel
  details changed** on the older copy. Refresh and check the booking before
  using it. After **QR passes updated**, replace the saved PDF in Files.
  Check the airline for live flight updates.
* **Chat:** Your draft saves privately on this device after a short pause.
  Tap **Send** even when offline. **Waiting to send** means the message
  is queued here. **Sent** confirms delivery to the family server. If
  Chat shows **!**, check the conversation and move the failed message
  back to a draft before retrying. Long-press a message to reply. Older
  history, reactions and removal require a connection. Everyone in the
  trip can read this chat, including through the web planner. The family
  server stores the messages. There are no push notifications.
* **Album:** Take or choose a photo or short video (up to 32 MiB to share).
  Camera captures save privately as review opens. Wait for **Saved
  privately** before leaving. **Back to album** keeps the capture;
  **Delete local copy** removes it from Family Nest on this device.
  For imported files or shared photos, choose **Keep on this iPhone** or
  **Keep on this iPad** to save a private copy. Shared previews are cached;
  open and keep full files while online. Tap an open photo to view it full
  screen, pinch or double-tap to zoom and drag to pan. Saved photos work
  offline. **Save to Photos** makes a separate copy that can sync with iCloud.
* **Sharing:** Tap **Share with family** to queue a copy for everyone.
  Pause or resume the same item after an interruption. A final upload
  might already have arrived. The app keeps camera captures and items
  you saved first. It releases temporary imports after delivery.
  If a local file is damaged, open its entry to remove it and choose the
  original again. Other uploads can continue. If a new recording is too
  large, save it to Photos before closing the app and trim it there.
* **Photo locations:** **Keep camera locations** starts on. With your
  permission and a recent fix, photos taken here keep their location
  privately. Photos exports retain the capture time and available location.
  A Wi-Fi iPad may have only an approximate location or none.
  This never starts live map sharing. **Include location with family**
  starts off for every photo. Turning it on shares coordinates that anyone
  on the trip can save, even after the photo is removed. Imported photos
  and shared videos omit location tags in the family album.
* **RAW:** Choose **RAW** to use the rear 1× camera. The app checks for
  Apple ProRAW, then Bayer RAW. If the camera is busy, try full screen.
  If neither format is available, choose **Photo** for JPEG. Sharing sends
  only a JPEG and retains the original DNG here.
  Save the DNG to Files or use **Save RAW to Photos** before signing out.
  **Save JPEG to Photos** saves only the companion. Keep exported originals
  private: they can contain coordinates and sync through iCloud.
* **Family:** Check-ins and optional location sharing need a connection.
  Pins expire within two minutes. A request never starts tracking.
* **Calendar:** The last saved 30-day agenda is read-only and uses its
  original time zone until refreshed. Trip edits leave Google Calendar alone.

Open the app when service returns and leave it open until the waiting
count clears. Check for review warnings in Trip, Chat and Album. If the
login expires, reconnect and sign back in with the same account on the
same device to resume saved work. **Sign out and clear** deletes unsent
changes, drafts and private copies for this trip. Files, Photos and copies
already shared with family remain.

## Nest Preview on TestFlight

**Nest Preview 0.2 (7)** is available to the four invited Family testers.
Build 6 is still available as the read-only iPhone calendar pilot.
The [QR at the reunion](https://familynest.lounge.fyi/#family-nest)
opens [installation instructions and the waitlist](https://familynest.lounge.fyi/join).
Joining the waitlist does not issue an invitation or a family account.

1. In [TestFlight](https://apps.apple.com/app/testflight/id899247664),
   open **Nest Preview** and choose **Update** for **0.2 (7)**. New testers
   should first open Apple's invitation on their iPhone or iPad, choose
   **View in TestFlight** and install the app.
2. Choose **Sign in with Google** with the invited account while online.
   Build 7 opens **Trip** first. Open **Calendar** for the next 30 days.
   **View a sample calendar** works offline with fictional events.
3. Try the [offline checks](#iphone-design-preview) on one device per person.
   Edits and messages go to the real family. Label a practice plan **TEST**
   and leave reservations alone. Keep QR codes and private details out
   of TestFlight feedback.

The [Mac service](identity/README.md#private-iphone-preview) reads the
family subscription. The Mac must be online with the operator logged in,
Keychain accessible, and Docker and the [tunnel](publishing/README.md)
running. The preview has its own Keychain and installs alongside the
original Family Nest 0.2 (3). Switching from the old private server address
requires one new Google sign-in. The practice tabs belong to the main app.
The [physical-device checks](identity/README.md#verify-the-native-candidate)
are part of this private test. Keep separate copies of travel documents.

## Google sign-in and account recovery

The main iPhone app requires Google sign-in before opening any tab, including
practice. Choose **Sign in with Google** with the invited account. The
first sign-in pairs its Google account ID with the private reservation.
Later sign-ins must match both the account ID and the verified address.
On a replacement iPhone, use the same button to recover the same Family
Nest profile and any linked DID. Check **Calendar → My account** for the
DID or pending link and to sign out.

Google sign-in gives no family role, PDS session or message keys.
[Phone approval and history restore](#messages-and-phone-recovery)
are separate. The three Docker identities stay in the lab.

The service accepts the four reserved family accounts. Barry's existing DID is pinned;
Natalie, Evan and Alex need confirmed public DIDs before linking. The
Google Cloud owner account does not grant access to the family.

## Local family

| Person | PDS inside Docker | Role |
| --- | --- | --- |
| Natalie | `natalieblonien.lounge.fyi` on `localhost:2583` | Founder and admin |
| Evan | `evanblonien.lounge.fyi` on `localhost:2584` | Member |
| Alex | `alexblonien.lounge.fyi` on `localhost:2585` | Member |
| Barry | Existing account outside this lab | Second admin slot reserved |

The private family group `family.groups.test` has a separate DID and
host on internal port 2600. Each server has its own Docker volume.
The local identity directory and the group are isolated from the
public network. The three handles resolve **inside the lab**. No public
handle proofs or DNS records are provisioned. The simulator bridge can
act as any test member, so use fictional data. Only `127.0.0.1:4781`
is published to the Mac.

## Try it on an iPhone

For the pilot, use the [preview build settings](identity/README.md#private-iphone-preview).
For the main app, after [configuring sign-in](identity/README.md#configure-the-app),
open `FamilyNest.xcodeproj`, select **FamilyNest**, your development team
and a paired iPhone running iOS 18 or later. Run the Debug build. The
bundle ID is `fyi.lounge.familynest`. The Home Screen icon is the two
parent birds in a nest. Sign in before these checks:

1. **Calendar:** Paste the **Secret address in iCal format** from Google
   Calendar's **Integrate calendar** settings into the private field.
   Choose **Connect family calendar**. If already configured, the agenda
   opens automatically. The account button also shows the test roster.
2. **Messages:** Send a test message. Switch from Natalie to Evan using
   the person menu to read and reply. Try the key button for recovery.
3. **Photos & Files** and **Location:** Switch people to try the recipient
   side of a transfer or request. A location fix requires explicit action.

The calendar is real and read-only. Each phone connects directly to
Google. The other three tabs say **Practice on this iPhone**. All three
test identities run in memory on the same device, so these tabs send
nothing to other phones. Relaunching resets practice history. The
simulator can also run this mode with the `-practice` launch argument.

### Repeat a signed install

For another paired iPhone already covered by the development profile,
enable Developer Mode and unlock it. From `experiments/family-nest`,
use its exact identifier from `xcrun devicectl list devices`:

```sh
DEVICE="your-iPhone-identifier"
BUILD="$TMPDIR/FamilyNest-Device"
xcodebuild -project FamilyNest.xcodeproj -scheme FamilyNest \
  -configuration Debug -destination 'generic/platform=iOS' \
  "FAMILY_GOOGLE_CLIENT_ID=$FAMILY_GOOGLE_CLIENT_ID" \
  "FAMILY_IDENTITY_ORIGIN=$FAMILY_IDENTITY_ORIGIN" \
  -derivedDataPath "$BUILD" build
xcrun devicectl device install app --device "$DEVICE" \
  "$BUILD/Build/Products/Debug-iphoneos/FamilyNest.app"
xcrun devicectl device process launch --device "$DEVICE" fyi.lounge.familynest
```

The app bundle includes the Parent Birds icon and no calendar
credentials. Configure each device separately.

## Start the Docker prototype

With Docker Desktop and Xcode installed, run from the repository root:

```sh
cd experiments/family-nest
docker compose build directory
docker compose up -d --wait natalie evan alex groups
docker compose run --rm --no-deps bridge node family/setup.mjs setup
docker compose up -d --wait
docker compose exec -T bridge node family/setup.mjs check
open FamilyNest.xcodeproj
```

Use **FamilyNest** in Debug on an iPhone Simulator running iOS 18 or later.
Xcode resolves the pinned [Signal package and XCFramework](FamilySignal/Package.swift)
on the first build. The fixture bridge is disabled on physical phones.

`setup` is for initial provisioning. With an existing family it checks
the stored identities and roles. `docker compose down` stops the lab;
`docker compose up -d --wait` restarts it. Keep all named volumes
together, including the bridge volume containing test credentials.
The Compose project name stays fixed across the app rename to preserve
the original DIDs.

To upgrade an earlier `.test` family, stop `gateway` and `bridge`,
rebuild `directory` and start the four servers as above. Substitute
`docker compose run --rm --no-deps bridge node family/setup.mjs handles`
for the `setup` command. It authenticates by pinned DID and checks both
directions of the name binding. The command can resume after interruption.
To revert, stop the gateway and bridge, run the same command with
`restore-test-handles`, then restart using the old source and image.

### Calendar

In the main Family Nest app, the private feed needs no additional Calendar OAuth grant. Its address
grants read access to anyone holding it. The app uses a device-only
Keychain item scoped to the signed-in profile,
retrieves the feed over HTTPS without redirects and displays the next
30 days. Pull to refresh. **Disconnect** removes the stored address
and clears events. Reset the address in Google to revoke the link for
everyone. Neither the address nor the events go into the Docker lab.
Reconnect once after upgrading from a build without sign-in. An old
unscoped address is never assigned to whoever signs in first.

For a paired development install, Debug also consumes a one-time
`Library/Caches/calendar.setup` file in the private app container when
the signed-in person opens Calendar. It deletes the file and saves the
address in Keychain before connecting. An existing subscription takes
precedence. A `calendar.saved`
receipt in the same directory indicates Keychain read-back and becomes
`calendar.connected` after a successful fetch. Neither receipt contains
calendar data. Never put the link in build settings, source files, shell
arguments or test data.

Choose **Preview sample events** to try timed and all-day events
without connecting a calendar. To use account-based calendar access,
enable Google Calendar API for the sign-in project's iOS client. Enter the
shared calendar ID from Google's **Integrate calendar** settings and
choose **Connect Google Calendar**. Each person needs read access in
Google. `primary` explicitly selects the signed-in person's own calendar.
No Google credentials belong in Docker.

The separate Calendar OAuth flow requests only `calendar.events.readonly`.
**Disconnect** clears its in-memory session. The main app's sample and offline
tests use fixtures; live consent requires a configured client.

**Open revision lab** is an independent simulator experiment. Try
editing **Pizza night** as Evan and reading the result as Alex.
Concurrent edits or cancellation appear under **Needs review**. These
fictional events use plaintext Space records and never edit Google.

### Messages and phone recovery

Use the person menu on one simulator to switch phones. Send a message
as Natalie, reply as Evan and read both as Alex. Each phone has its own
Signal sessions and history. Pull to refresh. Relaunching creates fresh
simulated phones; earlier ciphertext remains unreadable to them.

Open the key button in Messages to try **Phone recovery**. For a
recoverable copy, first choose **Create encrypted backup**, save the
code separately, and save the file to Files. Choose **Replace**, simulate
a tap with another member and approve. The replacement starts without
history. Enter the code and choose the backup to merge your old text
messages. This exercises local device approval; actual phone proximity
and provider login recovery still need real-device integration.

### Photos, files and location

* **Photos & Files:** Choose a photo or file, review the audience,
  then share. Switch seats and open it. Each attachment is encrypted
  separately. Its name and key travel in Signal envelopes. The limit is
  1 MB after photo resizing and before encryption.
* **Location:** Ask one member. As that person, decline or choose
  **Check in once**. Preview a sample pin or use a one-time Core
  Location fix, choose precision, and send once. Return to the original
  seat to see the pin. The request and reply expire together after
  15 minutes. There is no background tracking.

## Verify without a simulator

From `experiments/family-nest` after building the Docker image:

```sh
docker run --rm --platform linux/amd64 --network none \
  --mount "type=bind,source=$PWD/lab,target=/home/node/family,readonly" \
  family-nest-lab:0.15.0 node family/run.mjs

swiftc -swift-version 6 \
  FamilyNest/{GoogleCalendar,FamilyIdentity,CalendarFeed,CheckIn,FamilyLab,FamilyMessage,Recovery}.swift \
  Tests/Offline.swift -o "$TMPDIR/family-nest-offline"
TZ=America/Chicago "$TMPDIR/family-nest-offline"

swiftc -swift-version 6 -D NEST_PREVIEW \
  FamilyNest/{SavedTrip,TripPDF,FamilyIdentity,GoogleCalendar,CalendarFeed}.swift \
  Tests/SavedTripTests.swift -o "$TMPDIR/nest-trip-tests"
TZ=Pacific/Honolulu "$TMPDIR/nest-trip-tests"
TZ=America/Chicago "$TMPDIR/nest-trip-tests"

swiftc -swift-version 6 -D NEST_PREVIEW \
  FamilyNest/{TripStore,SavedTrip,FamilyIdentity,GoogleCalendar,CalendarFeed}.swift \
  Tests/LocalTripTests.swift -o "$TMPDIR/native-sync"
TZ=Pacific/Honolulu node Tests/LocalTrip.mjs "$TMPDIR/native-sync"
TZ=America/Chicago node Tests/LocalTrip.mjs "$TMPDIR/native-sync"
```

The [native sync test](Tests/LocalTrip.mjs) needs the [service dependencies](identity/package.json),
Node 22.13+ and local FFmpeg. It uses a disposable trip on a random
loopback port. It tests two members, restart, conflicting edits and
deletions, lost replies, private drafts, chat history, unread counts,
interrupted media, missing and damaged files, encrypted copies, session
replacement, a failed QR download, chat during a blocked download, photo
location consent, interrupted private saves, sign-out during recovery and
a revised flight. Add `-O -D NEST_LARGE_MEDIA_TEST`
and `FamilyNest/SampleDNG.swift` to the native sync compile command for
the large-file checks. These reopen a 39 MB synthetic DNG byte for byte,
share only the JPEG, transfer a padded 32 MiB sample over 64 requests and
reject a file one byte over the limit. Local timings exclude the public
proxy and cellular network.
See [simulator verification](identity/README.md#verify-the-native-candidate)
for the in-app checks.

The **disposable** Alice/Bob trial verifies cross-PDS edits, retries,
conflicts, departure, outsider denial, sealed delivery, private blobs
and one-shot replies. It replays the public feeds to check for record
or blob leaks. No persistent family membership changes. The Swift
exercise checks private feed validation, recurrence exceptions, DST,
Google OAuth requests, threshold approvals, replay
rejection, encrypted backups, attachment integrity and pin expiry.

Before the sign-in requirement, the December 18, 2026 iPhone Simulator
smoke test opened the read-only sample agenda and the separate revision lab, exchanged
Signal messages across all three seats, replaced Alex's simulated
phone with Evan's approval, and confirmed that only a new message
appeared on the replacement. Alex then requested a check-in from
Natalie. Evan saw no request, and Alex opened the rounded sample pin.
A second test shared a sample photo as Natalie and opened the encrypted
attachment as Evan. Recreating the Docker containers preserved the
three personal DIDs and the group DID.

On the same date, version 0.2 (build 3) installed and launched on an
iPhone 16e. The device confirmed Keychain read-back and a successful
read-only calendar fetch. A disposable Docker family also completed
fresh provisioning, handle rollback and migration with the same DIDs.
