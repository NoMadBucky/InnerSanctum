# Family Nest design

## The family and its members

The family is one [Atmosphere Group](https://www.atmospheregroups.org/spec/).
It has its own DID and a group host. Each person has a separate DID and
[personal data server (PDS)](https://atproto.com/guides/the-at-stack).
Barry brings an existing account. Natalie, Evan and Alex each get a
separate Docker PDS, volume and test identity. The isolated network
cannot reach outside providers. It has no stand-in for Barry, and the
prototype never provisions a second account for him. The family app
reserves his existing DID. Inviting it through a reachable group host
and accepting the invitation are separate steps.
The [test roster](README.md#local-family) uses the requested `lounge.fyi`
names in the local directory. Both the owning PDS and the DID document
must agree. Local resolution does not establish public handle ownership.

Allow **at most two admins**. Natalie founds the test family; the
second slot is for Barry after he accepts. Evan and Alex are members.
The local roster is fixed. The bridge checks the three pinned DIDs,
host endpoints and admin assignments when it signs in and provides no
membership or role-changing endpoints. This is a lab constraint. A
production group host needs to enforce the cap on every way of granting
roles, including concurrent requests and out-of-app management.

The group is the authority for its private `meta` and `members`
Spaces and for private family activity Spaces: Mail, Check-ins and the
experimental editable Calendar.
The group host issues credentials for those Spaces and tracks their
writers. When Alex shares a photo, Alex's PDS stores the encrypted blob
and the delivery record. The other two members fetch that record and
verify the blob through Mail. A separate disposable Alice/Bob trial
can change membership without touching this family.

[Spaces entered public beta on December 1, 2026](https://atproto.com/blog/the-spaces-public-beta-is-now-live).
They supply access control and authenticated records from multiple PDSes.
[Space access does not encrypt the contents](https://atproto.com/specs/space).
The calendar lab uses plaintext fixtures. On real devices, encrypt
family content before upload and keep encryption keys on approved
devices. Hosts can still observe identifiers, timing, sizes, and some
membership and delivery metadata. A group DID and handle can be public
even when all its activity Spaces are private.

## Which account comes back on a new phone?

The [Family Nest sign-in service](identity/README.md) holds four private
reservations. Google verifies the invited mailbox at first sign-in.
Pin Google's stable subject to the reservation, which has a permanent
app ID and at most one confirmed personal DID. Neither a typed handle,
a changed display name nor a reassigned address can select a different
person. Keep the email-to-DID association off the public network.

On the replacement phone:

1. Google sign-in restores the existing app profile and its DID. The
   previous app session stops working at the server.
2. The user's AT provider still controls login and recovery for that
   DID. A real client must prove control with AT OAuth and check current
   membership before asking for Space access.
3. An enrolled member [approves the new phone](#lost-phones-and-approvals)
   separately. The encrypted text backup and recovery code are needed
   for old messages. No Google token can unlock the backup.

Only step 1 is implemented as an app sign-in flow. Steps 2 and 3 use
isolated test identities and simulated devices in the lab.

## Proposed route: `blonien.lounge.fyi`

Use this as the family app's HTTPS origin for invitation entry, app
opening, and OAuth client metadata. Define a separate group DID and
keep the Groups API on its own service origin. Each person's AT sign-in
and data stay on their own provider. Moving the app origin or changing
a handle must not change who belongs to the family.

| Path | Purpose |
| --- | --- |
| `/` | Generic app entry; family name, roster, and activity require membership |
| `/invite` | Open the iPhone app. After sign-in, find the invitation in the recipient's private AT inbox |
| `/.well-known/apple-app-site-association` | [Apple Universal Links](https://developer.apple.com/documentation/xcode/supporting-associated-domains) for the signed app |
| `/oauth/client-metadata.json` | AT OAuth client identity and the exact permitted redirect and scopes |

The invite's URL opens the app or a generic instructions page.
The invitation itself is bound to the recipient's DID and stays in
their inbox Space, so the web URL needs no invitation secret. Publish
the association file over HTTPS without a redirect when there is a
signed bundle ID.
Use exact-host ingress for `blonien.lounge.fyi`; don't route a
wildcard on `lounge.fyi`. The [routing registry](../../project-registry.md)
records the local layout reviewed on 2026-11-24, with Milestones added
on 2026-12-17. It has no entry for this hostname. The live route,
upstream and rollback procedure are unconfirmed.

## What to carry over from Lounge

| Lesson from [Marginalia and Lounge Spaces](../lounge/README.md#at-protocol-spaces-pilot) | Family Nest decision |
| --- | --- |
| Linking an Atmosphere identity and authorizing a Space are distinct actions. | Use [AT OAuth](https://atproto.com/guides/auth) with narrow Space scopes and an explicit invitation. Request management access only for family administrators. |
| A Space reader can see the whole Space. | Start invite-only with `metaPublicRead: false`. Use separate Spaces or device-addressed ciphertext for narrower audiences. Never fall back to public repos or public blob routes. |
| Drawings and photos were fetched from the writer with a fresh grant. | Recheck access for preview, download and share; verify the blob CID before decrypting. A preview gets the same protection as the original. |
| Marginalia's place hint was a deliberate addition. | Make check-ins equally deliberate: choose who gets one, its precision and when it expires. |
| The pilot rebuilt the feed from verified writer snapshots. | Use that for the small first group. Treat notifications as prompts to fetch; recover from missed updates with a new writer inventory and verified snapshots. |

Lounge's Spaces pilot used simulated OAuth and PDS responses for its
automated app tests. The
[Reading Room trial](../atmosphere-groups/README.md#disposable-two-pds-trial)
separately exercised two real local reference PDS instances and group
membership. The public pilot recorded OAuth with two providers on
2026-12-17. That evidence covers admission and verified private group
metadata; the local lab covers the cross-PDS content path.

## What the family can share

| Feature | First family release |
| --- | --- |
| Calendar | Read one shared Google calendar on each phone. Use Google sharing permissions. Display timed and all-day events; keep editing in a separate simulator experiment. |
| Messages | One family conversation using [Signal Protocol](https://signal.org/docs/) sessions between devices. A sender encrypts to each approved recipient device for a small family; a private mailbox or relay holds the ciphertext while phones are offline. |
| Photos and files | Choose items from Photos or Files, preview their audience, and explicitly share. Encrypt content, previews and metadata before uploading; deliver the file key through authenticated device sessions. Start with a tested size limit on private Space blobs. |
| Location | Ask one person. They can ignore, decline, or preview and send one encrypted pin to the requester. No background or live sharing. |

### Google Calendar

The [calendar-only TestFlight pilot](README.md#nest-preview-on-testflight)
uses one subscription on the operator's Mac. Its Keychain holds the
address. The app requests `openid email` only. A current session for one
of the four reservations authorizes the next 30 days of titles and times
in the phone's time zone. The Mac checks the session again after fetching
the feed. The subscription never travels to the phone. Cloudflare terminates
HTTPS for this pilot, so the edge and origin can see these requests and
responses. This is distinct from the planned encrypted Spaces transport.

The original Family Nest app supports Google's private iCal subscription address.
It grants bearer access to the entire exported calendar. Limit it to the
Google Calendar HTTPS feed path, reject redirects and keep the address
in device-only Keychain storage. Each phone reads the feed directly with
an ephemeral session. Expand Google date-based recurrence rules in the
event's time zone, honoring exclusions, cancellations and moved instances.
Keep only the upcoming agenda in memory between refreshes. Disconnecting
one phone removes its local credential; resetting the URL at Google
invalidates every copy.

For per-person access, use
[native OAuth with PKCE](https://developers.google.com/identity/protocols/oauth2/native-app)
and only `calendar.events.readonly`. This scope covers readable events
across the authorized account. The app uses the calendar ID entered by
the user, so it needs no calendar-list permission. It calls
[`events.list`](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
with recurrence expansion, pagination and a 30-day window. Preserve
all-day dates as local calendar days and respect Google's exclusive end
date. Keep the access token and events in memory on this phone. Do not
copy them into the lab, backups or PDSes. The demo seat switcher has
no effect on Google authorization.

### Calendar revisions

Ordinary writes to a Space go to the writer's own repository. A shared
edit appends a new revision with the original event URI and the
parent revision references (URI and CID), so Bob doesn't need
write permission on Alice's repository. Retrying after an uncertain
write uses the same record key. Two writes against the same revision
form separate branches. A resolution refers to both branches; any
new branch still needs review. A cancellation is an explicit revision.

The **revision lab** rebuilds its separate fictional agenda from complete
verified revision histories.
If Alice leaves, her PDS might still serve a record at its known
address, but her records can disappear from the writer inventory.
The lab flags detectable gaps and a fresh reader cannot recover an
event that has vanished in full. Before using Spaces for real edits, test
encrypted checkpoints for events the family chooses to retain, with
explicit custody and retention rules. The member's own PDS remains
the origin of their contributions. On the iPhone, cache verified
state under device data protection and save pending changes durably
with their base revisions. Show when data was last checked and
retry when connectivity returns.

### Messages, devices, and keys

Use [libsignal's Swift package and matching XCFramework](https://github.com/signalapp/libsignal/tree/main/swift).
Third-party use is [unsupported and AGPLv3-licensed](https://github.com/signalapp/libsignal#license);
confirm the distribution and maintenance approach before committing
it to the shipping app. The app uses its own transport and device
directory; it does not send messages through the Signal service.
With a small family, prefer per-device fan-out over a new group
key protocol.

On 2026-12-18, the upstream `libsignal` v0.109.3 tests for a
two-device encrypted exchange and rejection of a prekey message
presented as a different sender passed on the iPhone Simulator.
The simulator links that release through [FamilySignal](FamilySignal/Package.swift).
Each seat gets a separate in-memory Signal store. The simulator directly
pins peer identities and passes public prekey bundles between these
stores. It encrypts one copy per recipient, writes the envelopes together
to the sender's private Space repository, then reads verified snapshots
when recipients open or refresh the conversation. The bridge sees device
IDs, routing, times, sizes and ciphertext. All three logical phones run
inside **one** trusted simulator process. Different simulators do not yet
exchange prekeys. Relaunching creates new keys.

Use verified AT sign-in for membership and separately enroll each
phone's cryptographic identity. Approve a new device in person or from
an already trusted device. Verify its key binding rather than silently
accepting replacements from a provider. Store private keys in Keychain
and protect ratchet state and the outbox on-device. New members and
replacement phones receive future messages only by default. A removed
device loses new envelopes and current access;
copies it received earlier cannot be recalled.

The prototype encrypts each attachment using a fresh AES-256-GCM key.
The name, content key and message ID travel inside Signal messages.
The Photos picker produces a resized JPEG without source metadata.
Files retain their contents, including any embedded metadata. The
1 MB limit applies before adding the GCM nonce and tag. Fetch the
blob with a fresh Space grant and verify its CID and authentication
tag before preview or export. Add durable retryable transfers later.
Use generic APNs notifications, with no family content, file names
or coordinates in payloads or server logs.

### Lost phones and approvals

An enrolled family member can validate a replacement. The lab rotates
the simulated phone's Signal and approval identities and clears its
local history. It does not reset a provider password, recover a DID
rotation key or change membership. Real recovery needs an authorized
provider sign-in or provider recovery as well as a new device binding.

Use the same tap ceremony for actions needing multiple people:

1. The replacement generates fresh keys. Bind them to the exact action,
   group DID, subject DID, prior device, eligible signers, threshold,
   random nonce and a 90-second deadline. Show a short code on both phones.
2. Bring the phones together. On compatible hardware, exchange discovery
   tokens through a trusted channel, then use Apple's
   [Nearby Interaction](https://developer.apple.com/documentation/nearbyinteraction/initiating-and-maintaining-a-session)
   to check proximity in the foreground. The system needs permission and
   a separate peer handshake. Neither distance nor a generic NFC tap
   authenticates the person. Require matching codes, local unlock and an
   explicit confirmation of the action.
3. Count signed approvals from distinct eligible members. Exclude the
   recovering person. Reject stale, duplicate or mismatched proofs.
   One other member suffices for replacement. Consume the challenge once
   at the threshold, revoke the old device and distribute the new binding.

The simulator exercises signing and verification with **Simulate tap**.
Physical proximity, cross-phone transport, durable replay protection
and authoritative revocation remain device-pilot work.

History recovery is separate and opt-in. Export only the member's own
text history under a fresh random 256-bit key. Authenticate the format,
group DID and owner DID. Keep the generated code apart from the encrypted
file. A helper never gets the code. Import merges by message ID, without
restoring sessions, attachment keys or coordinates.

### Location requests

The requester's phone generates a single-use Curve25519 reply key pair.
Only the public key, recipient DID and deadline go in the private
request. Core Location runs once, when the recipient asks for a preview.
Default to rounded coordinates. On explicit send, seal a fix less than
a minute old with CryptoKit HPKE, binding it to the verified request
CID, ID and parties. The recipient writes one response under the
request key on their own PDS. A decline contains no pin.

The display and reply window close 15 minutes after the request.
Discard the in-memory private key at expiry and sweep expired records
on the next lab read. Group readers can see request and response
metadata. A recipient can retain a copy of a pin they saw. Before real
use, verify request keys against enrolled devices outside the bridge.

## Device testing

The signed 0.2 Debug build includes the calendar and a one-phone
rehearsal. Its three logical devices use the same Signal encryption,
attachment protection, signed replacement and one-time pin flows as the
simulator. Delivery and check-ins stay in memory instead of connecting
to the Mac's unauthenticated simulator bridge. These test identities
have no authority over the real family accounts.

### Next: independent phones

Replace the simulator seat selector with scoped AT OAuth and verify
sign-in, invitations, device enrollment and recovery on two iPhones
with separate providers. Evaluate
[swift-atproto's Spaces support](https://github.com/nnabeyang/swift-atproto/releases/tag/0.47.0)
against the existing TypeScript lab before choosing the device
adapter. Verify the read-only Google grant with a shared test calendar
and recovery without the original phone. For messaging, prove that a
recipient can decrypt an offline delivery, a stranger cannot, and a
removed device receives no new envelopes. Apply the same checks to
file keys and expiring check-ins. Keep this work separate from the
invitation-only Nest Preview calendar build.
