# Family Nest sign-in service

This Mac holds the four private reservations in
`~/Library/Application Support/InnerSanctum/Family Nest/accounts.sqlite`.
The directory is owner-only and the file is mode `0600`. Keep it out of
the app, repository, Docker lab, public DIDs and Spaces. No Google account
is bound until its first successful sign-in. The iPhone receives only its
own profile and an opaque session token.

## Private iPhone preview

On 2026-12-18 **Nest Preview 0.2 (5)** was installed alongside Family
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
Tailscale Serve terminates HTTPS on private port `9443` and forwards to
`127.0.0.1:4782`. Connect the phone to the same tailnet. The Cloud project
owner and the family member signing in can be different people.

For an approved preview rebuild, read the two settings from the local
job file. From `experiments/family-nest`, set `BUILD` to a disposable
build directory and `NUMBER` to the new build number:

```sh
JOB="$HOME/Library/LaunchAgents/fyi.lounge.familynest.identity.plist"
CLIENT=$(plutil -extract EnvironmentVariables.FAMILY_GOOGLE_CLIENT_ID raw "$JOB")
ORIGIN=$(plutil -extract EnvironmentVariables.FAMILY_IDENTITY_ORIGIN raw "$JOB")
xcodebuild -project FamilyNest.xcodeproj -scheme FamilyNest \
  -configuration Debug -destination 'generic/platform=iOS' \
  -onlyUsePackageVersionsFromResolvedFile -derivedDataPath "${BUILD:?}" \
  PRODUCT_BUNDLE_IDENTIFIER=fyi.lounge.familynest.preview \
  'INFOPLIST_KEY_CFBundleDisplayName=Nest Preview' \
  "CURRENT_PROJECT_VERSION=${NUMBER:?}" \
  "FAMILY_GOOGLE_CLIENT_ID=${CLIENT:?}" "FAMILY_IDENTITY_ORIGIN=${ORIGIN:?}" build
```

Before installation, check the signed app's `Info.plist` for the
`.preview` bundle ID and both settings. Launch `fyi.lounge.familynest.preview`.
The pilot checks verified a fresh challenge over HTTPS, rejection of
invalid proof and missing sessions, and Google's redirect to sign-in.
For the end-to-end check, sign in on the phone with the invited account
and open **Calendar → My account**. Verify the profile again after
relaunch. A physical phone replacement is a separate test.

To roll back this pilot with approval, reinstall the signed preview
build 4. Confirm the port mapping with `tailscale serve status` before
running `tailscale serve --https=9443 off`. Unload the job with
`launchctl bootout "gui/$(id -u)" "$JOB"` and move its plist out of
`LaunchAgents`. Verify the other routes still match their prior state.
Retire the preview client and dedicated project in Google Cloud only
after checking for other clients. Preserve the private account database.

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
   four POST endpoints: `/v1/google/begin`, `/v1/google/finish`,
   `/v1/session` and `/v1/sign-out`. Suppress caching and request-body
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
