# Family Nest

An iPhone app for an invite-only family. Each person has their own
Atmosphere account and PDS. A separate family group controls access to
shared Spaces; a person's contributions are written on their own PDS.
See the [design](Design.md) for calendar, Signal Protocol messages, photos
and documents, location, and the proposed `blonien.lounge.fyi` route.

## Local family

| Person | PDS inside Docker | Role |
| --- | --- | --- |
| Natalie | `natalie.test` on `localhost:2583` | Founder and admin |
| Evan | `evan.test` on `localhost:2584` | Member |
| Alex | `alex.test` on `localhost:2585` | Member |
| Barry | Existing account outside this lab | Second admin slot reserved |

The private family group `family.groups.test` has a separate DID and
host on internal port 2600. Each server has its own Docker volume.
The local identity directory and the group are isolated from the
public network. The simulator bridge can act as any test member, so
use fictional data. Only `127.0.0.1:4781` is published to the Mac.

## Start the prototype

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

### Calendar

Choose **Preview sample events** to try a timed and an all-day event
without Google. For real read-only access, enable Google Calendar API
for a Google Cloud project and create an **iOS OAuth client** for
`com.example.familynest`. In the Xcode scheme's Run environment set
`FAMILY_GOOGLE_CLIENT_ID` to that client ID. Start the app, enter the
shared calendar ID from Google's **Integrate calendar** settings and
choose **Connect Google Calendar**. Each person needs read access in
Google. `primary` explicitly selects the signed-in person's own calendar.
No Google credentials belong in Docker.

The phone requests only `calendar.events.readonly`. Pull to refresh.
**Disconnect** clears the in-memory session. The preview and offline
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
  **Check in once**. Preview a sample pin or use a simulated Core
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
  FamilyNest/{GoogleCalendar,CheckIn,FamilyLab,FamilyMessage,Recovery}.swift \
  Tests/Offline.swift -o "$TMPDIR/family-nest-offline"
TZ=America/Chicago "$TMPDIR/family-nest-offline"
```

The **disposable** Alice/Bob trial verifies cross-PDS edits, retries,
conflicts, departure, outsider denial, sealed delivery, private blobs
and one-shot replies. It replays the public feeds to check for record
or blob leaks. No persistent family membership changes. The Swift
exercise checks Google requests and dates, threshold approvals, replay
rejection, encrypted backups, attachment integrity and pin expiry.

On December 18, 2026 the iPhone Simulator smoke test opened the
read-only sample agenda and the separate revision lab, exchanged
Signal messages across all three seats, replaced Alex's simulated
phone with Evan's approval, and confirmed that only a new message
appeared on the replacement. Alex then requested a check-in from
Natalie. Evan saw no request, and Alex opened the rounded sample pin.
A second test shared a sample photo as Natalie and opened the encrypted
attachment as Evan. Recreating the Docker containers preserved the
three personal DIDs and the group DID.
