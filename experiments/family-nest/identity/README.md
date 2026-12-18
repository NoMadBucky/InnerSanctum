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
The Mac service accepts this client only.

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
