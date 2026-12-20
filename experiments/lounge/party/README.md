# Subkey Worker

[subkey.party](https://subkey.party/) is the browser hub for the
[invite-only pilot](../README.md#subkey). The five-stop Radio tuner loads
Stream World Radio on demand. **Features** uses a fictional lounge.
**What’s playing?** opens Shazam in a separate tab. It takes an explicit
chat post to share a result. Only a user's own device needs microphone
or camera access for meetings. One-time location pins are lounge-only.

## Authority and persistence

* [Worker `subkey-party`](worker.mjs) serves the apex domain. Binding
  `COUNTS`, SQLite Durable Object class `DoorCounts`, named instance
  `subkey` is the single authority for visits, membership and lounges.
  Keep all three identifiers stable. There is no Mac tunnel, second
  production database or separate subdomain required for `/lounge`.
* [Membership](membership.mjs) serves the identity-only `atproto` client
  at `/client-metadata.json` with callback `/oauth/callback`. The provider
  handles login and supported signup. One-time state survives a cold start.
  Subkey rotates its secure, HTTP-only session cookie on authentication.
  A discoverable passkey and an optional linked DID identify the same
  person. Usernames are editable. Neither sign-in nor discovery admits
  anyone. The standalone preview's browser OAuth metadata is excluded.
* [The ledger](../personal.mjs) starts with a single founder bound to
  `SUBKEY_OWNER_DID`. The stored DID must match on every restart. Confirmed
  invitations add an immutable parent and depth. Encounters and reciprocal
  Crew grants are separate. Direct media, cards, mail and room actions
  check the current session and permissions. Calls and private PDS saves
  are gated separately.
* `/api/mix` returns a small directory. `/api/home?party=1` omits lounge
  content. WebSockets invalidate a changed authorized view; the browser
  fetches it again. Chat, presence, pins and active calls are transient.
  SQLite retains accounts, sessions, invitations, guestbooks, cards,
  pair identifiers and waiting ciphertext. An alarm prunes expired rows.
  [Sonic mail](../sonic.mjs) deletes a packet after authenticated pickup,
  never on download alone. Browsers keep the delivered mail and keys.
* `POST /counts` records a visible visit using a 24-hour HTTP-only cookie
  scoped to `/counts`. The server keeps a hash and expiry. `GET /counts`
  doesn't renew the window. The member total and `/radar` come from the
  same anonymous invitation histogram frozen on first use each UTC day.
  Both endpoints return its UTC `day` and `asOf` minute. The page displays
  that minute in local time. A snapshot from an older Worker shows only
  its UTC date until rollover. The single `radar_time` row is saved with
  the histogram, keeping the original `radar` table compatible with rollback.

## Public lounge domains

These are separate Cloudflare targets. Each custom domain is an exact
hostname. The [apex redirect](../apex/wrangler.jsonc) serves only
`lounge.fyi/` with a temporary, non-cacheable 302 to `https://subkey.party/`.
The [public entrance](../porch/wrangler.jsonc) for `badgernomad.lounge.fyi`
serves only `dist/porch`. Neither target needs secrets, a database or the
development Mac. Keep the Atmosphere verification TXT record at
`_atproto.badgernomad.lounge.fyi`. Do not point the old Node OAuth trial
at this public entrance.

The entrance requests the handle’s recent public posts and reposts from
Bluesky, independently of Subkey's member feed directory. Its card link
opens `/#barry-card` on `subkey.party`. Only that origin handles passkeys,
OAuth and private reads. `/api/cards/badgernomad` checks current membership
and the actual cabin owner’s card audience on every read. The card link
does not grant entry. The separate Crew check governs the cabin, its lake
views, boat, lighting, prints and destinations, the musky and its caption,
the badger, the fox, the TV and the host’s music.

After `npm run build`, dry-run the two additional targets with
`npx wrangler@4 deploy --dry-run --config porch/wrangler.jsonc` and
`npx wrangler@4 deploy --dry-run --config apex/wrangler.jsonc`.
Confirm domain and Worker availability before a first release. With
approval, publish the hub first, then each approved domain using its own
config without `--dry-run`. Verify HTTPS, the exact redirect destination,
public posts and post links, the handle lookup, and the signed-out card
handoff. Verify card and cabin denials on the public host and for signed-out
hub requests. On a failed first release remove only the newly created
custom domains and their new Workers. Check that the handle still resolves
and the affected web routes are gone. Roll back the hub separately.

## Private TV

The TV appears only inside Barry’s cabin. The
[Movies service](../movies/README.md) opens a read-only library using
the existing Subkey login. It takes precedence when `SUBKEY_MOVIES_ORIGIN`
and `SUBKEY_MOVIES_KEY` are configured together. The Worker checks the
session and current direct Crew grant at handoff and on each playback
request. Only the separate service handles the Plex viewer credential
and video. The [daily TV preview](../movies/README.md#catalog-and-daily-tv-preview)
returns a title and a small thumbnail through the same access check,
without creating a playback session. The immediate-family pilot uses
Barry’s entire direct Crew as its audience.

### Existing Plex Web link

With only `SUBKEY_PLEX_HOST`, the TV opens Plex Web. Use the verified
Tailscale machine’s full `*.ts.net` name without a scheme, port, trailing
dot, path or token.
Keep it out of source control, public assets and the public entrance.
Fictional preview seats ignore the environment setting.

`GET /api/den/tv` checks the session and current direct Crew grant again
before issuing a private, non-cacheable 303 to HTTPS on port 8443 at
`/web/index.html`. The shorter `/web/` can redirect to plain HTTP behind
the proxy. The browser opens Plex directly. Subkey handles no media or
Plex credentials. Signing out or disconnecting closes access to the
Subkey link. Tailscale and Plex control access to the destination itself.

On the Plex machine, `tailscale serve status` should show a tailnet-only
HTTPS listener on 8443 proxying to `http://127.0.0.1:32400`. Verify a
trusted certificate and a 200 for `/web/index.html` from another tailnet
device. An unauthenticated `/library/sections` must return 401 or 403.
Keep Funnel off. No public DNS route is needed. For an approved rollback
of this listener only, use `tailscale serve --https=8443 off` and recheck
Serve status. Omit the hub secret to disable the TV.

## Administrator mail

The public [contact form](public/contact.html) posts to `/api/contact`
without sign-in. [Contact](contact.mjs) sends plain text through `EMAIL`
from `contact@subkey.party`. The only destination is the verified Worker
secret `SUBKEY_CONTACT_TO`. A visitor's optional reply address is unverified.
Never put the destination in static assets, source control or client errors.
SQLite stores temporary abuse counters, with three attempts per source
bucket per hour and 30 total per 24-hour window. Provider errors return
a generic response.

The administrator confirmed receipt through the remote Worker email
binding on 2026-12-18 (local time). The standalone Wrangler email command
uses separate API permissions. Local simulated sends do not prove delivery.

## Pilot usage

* The founder can use **Your profile → Hosted space → Check pilot storage**
  for aggregate allocated database bytes and payload totals. SQLite
  allocation includes indexes and free pages. Deleting content frees
  member quota immediately even if the database keeps its allocation.
  For a local SQLite trial, run `node hosting.mjs <sqlite-path>`.
* [Budgets](../budgets.mjs) count authored JSON in UTF-8, images, card
  copies and outgoing encrypted packets against 10,000,000 bytes per
  member. Independent guestbook image limits are 25 MB per lounge and
  500 MB overall. Waiting mail is capped at 100 MB overall. Delivered
  mail and local downloads do not use hosted quota.
* Review [Workers](https://developers.cloudflare.com/workers/platform/pricing/)
  and [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)
  in Cloudflare during the pilot. Check requests, CPU errors, object
  duration, row reads/writes, disk and billing. On Free, plan for 100,000
  dynamic Worker requests and 100,000 object requests per day, 13,000
  GB-seconds per day, 5 million rows read and 100,000 rows written per
  day, and 5 GB stored. A live socket can keep the object active.
* HTTPS calls require relay-only WebRTC. Leave `SUBKEY_TURN_KEY_ID`,
  `SUBKEY_TURN_KEY_TOKEN`, `SUBKEY_TURN_ACCOUNT_ID` and
  `SUBKEY_TURN_ANALYTICS_TOKEN` unset until authorized setup and relay
  verification. [TURN](../turn.mjs) requires account-wide analytics,
  warns at 10 GB/day UTC and pauses at 20 GB or on unavailable readings.
  The [Realtime allowance](https://developers.cloudflare.com/realtime/pricing/)
  is shared with SFU usage. The guard assumes a TURN-only account and
  cannot guarantee a bill cap. Check the full billing cycle, latency of
  reporting, credential revocation and actual relay candidates before use.
* Leave `SUBKEY_PRIVATE_PHOTOS` unset pending a verified private, owner-only
  PDS save and read with both stages of consent.

## Release checks

Obtain approval for the exact target, action, verification and rollback.
From `experiments/lounge`:

1. Run `npm test`, `npm run build` and
   `npx wrangler@4 deploy --config party/wrangler.jsonc --dry-run`.
   Only `dist/pilot` belongs in [the asset binding](wrangler.jsonc).
   [Staging](stage.mjs) excludes the authenticated shell, source maps,
   secrets and database. Inspect all twelve private WebP modules: two
   cabin interiors, two lake strips, both prints, lighting overlay, boat,
   TV, badger, fox and musky. Keep those files, print destinations and musky dialogue
   out of public assets. The Movies application is separate from `dist/pilot`.
2. In a disposable Worker with fictional identities, verify cold restarts
   across OAuth, invitation, Crew confirmation, mail pickup and removal.
   Check passkeys, all five eras, touch landscape, the sample lounge,
   contact handling, quotas and authorization of direct media requests.
   In the cabin, check hover, keyboard focus and navigation on both prints,
   the blue magazine, hummingbird icon, dance and all 16 lighting combinations.
   Check the fixed-size TV, contour highlights, seasonal startup, rolling
   screen and five choices on the window, icon and selector. On open water
   test the boat’s departure and return. Check the birds, snow and winter
   equipment storage. The room should stay fixed while the view changes.
   Tap Mojo on his angled loveseat for the dedication. Check
   that he stays still. Tap the fox on the sofa and shelf. Check his spot,
   lights and lake view across rotation and Guestbook. Test the replica’s caption, dismissal
   and replay. With reduced motion check still art and instant changes.
   Test direct TV, `/api/den/marquee` and art denials before confirmation,
   after disconnection and after sign-out. Verify Spotify and Lofi Cafe
   load only on request. Try the hi-fi chooser in both layouts. Hide and
   restore the mini player without reloading it. Switch stations and change
   the host’s soundtrack. Confirm the previous player stops. On iPhone, test
   mute and unmute before and after rotation. Also start a station muted:
   if iOS suspends it, **Unmute** should rejoin the stream in one tap.
   After an explicit **Pause**, unmuting should stay silent. Touch players
   use the provider’s `https://radio.loficafe.net/listen/` MP3s on Play.
   Check the lounge’s `media-src` policy and the desktop embed separately.
   Check both sides of a knock and all scanner modes on phones, including
   Stop during permission prompts, denial, timeouts and retry.
3. Confirm the custom domain, Worker, bindings and rollback version with
   `npx wrangler@4 deployments status --config party/wrangler.jsonc`.
   If approved, deploy the tested configuration. Supply new secrets
   together with the version using `--secrets-file` and a private JSON
   file outside the checkout. Remove the file immediately. Check names
   only with `npx wrangler@4 secret list --config party/wrangler.jsonc`.
4. Verify the production version, HTTPS assets and policies, OAuth metadata,
   provider handoffs, cancellation, counts, radar, temporary signal labels,
   session updates and sign-out. Check the form without sending duplicate
   mail. Signed-out `/lounge` redirects to `/enter/`; protected API reads
   return 401. Unknown files, private art paths and database paths must
   return 404. Do not seed fictional memberships on the live ledger.
5. If verification fails, restore the agreed version with
   `npx wrangler@4 rollback <version> --config party/wrangler.jsonc`.
   Retain the database. Recheck traffic, the restored assets, counts and
   private-path denials. The old public-only Worker returns 404 for all
   membership API requests.

## Release record

### Winter, cabin lights and musky playback

On 2026-12-20 at 14:05 CST, `subkey-party` served the winter cabin on
`cf9e68aa-fcb9-4745-b450-c84ba443b1d5`. At 14:12 CST, Cloudflare
reported 100% of traffic on `5bed6e73-b8db-4d64-a83e-61a10ec8bcd7`
(`cabin-winter-musky-2026-12-20`). The fix advances the musky one
whole frame at a time over three seconds. The agreed pre-winter rollback
is `43f681cd-3125-401d-a764-f263deaf673c`, retaining the database.

Both releases matched the tested Worker, private shell, twelve private
images, 58 public HTTPS assets, eight bindings and runtime settings.
Sign-in handoffs, passkey challenge, private-path denials, radar, signal
cancellation and WebSocket sign-out passed. Disposable tests covered
Crew access and revocation, all 16 lighting combinations, winter startup,
boat trips, focus outlines, phone rotation and reduced motion. The fix
passed all 81 musky poses at four viewport sizes, dismissal and replay.

### Blonien Cove windows and Mojo’s loveseat

On 2026-12-20 at 13:21 CST, `subkey-party` switched 100% of traffic to
`43f681cd-3125-401d-a764-f263deaf673c` (`cabin-cove-2026-12-20`).
Rollback: `75df38d6-ebda-4331-b7cf-6fc7fa653af7`, retaining the database
and five secrets. All eight bindings and runtime settings matched.

The deployed Worker, private shell, eleven private images and 58 public
HTTPS assets matched the tested files. Access denials, OAuth handoffs,
passkey challenge, radar, signal cancellation and WebSocket sign-out passed.
A disposable Worker verified host and direct Crew access, cold restarts and
revocation. Browser checks covered the four views, Flex’s shelf, Mojo’s
dedication, reduced motion and touch rotation. The Cove link opens a
separate site with its own authentication.

### Lake views and the mantel

On 2026-12-19 at 19:39 CST, `subkey-party` switched 100% of traffic to
`75df38d6-ebda-4331-b7cf-6fc7fa653af7` (`cabin-lake-2026-12-19`).
Rollback: `53174eb4-fd66-4cfb-8c7c-e68082fb1c89`, retaining the database
and five secrets. All eight bindings matched the preceding release.

The deployed Worker, private shell, eleven cabin images and 58 public
HTTPS files matched the tested build. Page policies, sign-in handoffs,
passkey challenge, counts, radar, signal cancellation and WebSocket
sign-out passed. Signed-out visitors, guests and revoked sessions were
denied the images, TV and daily preview. A disposable Worker verified
host and direct Crew access and revocation across restarts.

Chromium and WebKit verified that only the view through the glass changes
between skies. Both tested Flex’s trip to the mantel and back, animated
prints, silent musky captions, the hi-fi chooser, rotation and reduced
motion. A live Lofi Cafe stream kept playing through the window change,
the musky routine and hiding and restoring the controls in Chromium.

### Cabin and daily movie

On 2026-12-19 at 16:20 CST, `subkey-party` switched 100% of traffic to
`53174eb4-fd66-4cfb-8c7c-e68082fb1c89` (`cabin-2026-12-19`, source
`4feecdf`). The [Movies gateway](../movies/README.md#catalog-and-daily-tv-preview)
went first. Rollback: `90098a98-0791-4687-b1ba-5f5a47423444`, retaining
the database and five secrets, then the previous gateway image and sources.

The cabin now has a vintage hi-fi, a blue magazine linking to Barry’s
public posts and a pixelated daily TV pick. Phones use native mute for
Lofi Cafe. The iPhone simulator verified audible and silent states on a
live stream, including recovery after a muted start. Physical iPhone
confirmation is pending.

All 58 public HTTPS files and HTML policies matched the build. The lounge
music policy, OAuth metadata, counts and radar passed. Signed-out visitors,
guests and revoked sessions were denied the preview, TV and seven private
images. The deployed Worker, private shell and artwork matched the tested
bundle.

### Family Movies

On 2026-12-19 at 12:55 CST, `subkey-party` switched 100% of traffic to
`90098a98-0791-4687-b1ba-5f5a47423444` (`movies-2026-12-19`).
Rollback: `73ad250b-fdcb-4d76-9818-1f9c8e15321f`, retaining the database
and restoring the [unmounted gateway trial](../movies/README.md#synology-dsm-7-https-trial).
The secret-only version added the Movies origin and shared key together.
The Worker script, SQLite namespace, email binding and original secrets
were retained. The Plex viewer token stays on the movie server.

All 58 public files and HTML policies matched. Counts and radar agreed.
Signed-out, guest and revoked sessions were denied the TV and seven cabin
images. The gateway denied unsigned media, invalid handoffs and invalid
cookies. The host confirmed the catalog, direct playback, seeking and
Movies sign-out on cellular without Tailscale or a separate Plex login.

### Landscape lounges, cabin animation and music

On 2026-12-19 at 11:56 CST, Cloudflare reported 100% traffic on
[Subkey](https://subkey.party/) for `73ad250b-fdcb-4d76-9818-1f9c8e15321f`
(`landscape-2026-12-19`). Rollback: `1dadfe67-ea1c-4314-9c6f-d3c40d26489c`.
The SQLite and email bindings and all three existing secrets were retained.
The TV uses the existing Plex Web link. The separate Movies gateway is in
HTTPS check mode.

HTTPS checks matched 58 public assets, the 404 page and the page policies.
The date-only snapshot matched the public member total. Provider handoffs,
passkey challenge, temporary signal cancellation and WebSocket sign-out
passed. Signed-out requests, guests and revoked sessions were denied the TV
and all seven cabin images.

In disposable lounges, touch rotation opened full view for both scenes in
Chromium and WebKit. Returning to portrait preserved the chat draft and
selected music. Brave also verified native fullscreen and keyboard exit.
The cabin added interactive lights and turntable controls, a shimmering
ink-blue lake and a knee-bend dance that settles back to sleep. Lofi Cafe
stations load on request.

### Radar timing and Web Audio guidance

On 2026-12-18 at 23:17 CST, Cloudflare reported 100% traffic on
[Subkey](https://subkey.party/) for `6edd967`, version
`1dadfe67-ea1c-4314-9c6f-d3c40d26489c`. Rollback:
`982e7665-d711-439c-85e6-9ae2cb8ef28a`. The database and email bindings
and all three secrets were retained.

The live radar showed the next UTC boundary in local time and matched
the public member total. With Web Audio unavailable in a simulated phone
browser, the scanner explained the possible Lockdown Mode restriction
without registering a signal. HTTPS checks matched 58 assets, the 404
page and page policies. Sign-in handoffs, passkey challenge, signal
cancellation, WebSocket sign-out and private-access denials passed.

### Phone audio, sign-out and Barry’s cabin

On 2026-12-18, Cloudflare reported 100% traffic for both releases of
`3ce64d8`:

* 22:41 CST · [Subkey](https://subkey.party/) · `subkey-party` ·
  `982e7665-d711-439c-85e6-9ae2cb8ef28a`. Rollback:
  `37241bcb-2fc2-4694-81d1-77dd30bf3e1b`. The release added the private
  TV secret and retained the SQLite and email bindings and both prior secrets.
* 22:42 CST · [Barry’s Lounge](https://badgernomad.lounge.fyi/) ·
  `badgernomad-lounge` · `0947dfcf-90d7-4466-b4f7-ad00d765d831`. Rollback:
  `66c474cd-9a70-4d43-8306-4b87faca024c` with `porch/wrangler.jsonc`.

HTTPS checks matched 58 hub assets, its 404 page, seven entrance assets
and the page policies. Some entrance responses included a Cloudflare
analytics tag blocked by the page policy. The hummingbird, eight feed
entries, Bluesky post link, card sign-in prompt and handle lookup worked.
The bare root returned a non-cacheable 302 to Subkey over HTTP and HTTPS.

The hub passed OAuth handoffs, passkey challenge, counts, radar and
WebSocket sign-out checks. Signed-out requests, guests and revoked cookies
could not open the TV or any of the six cabin images. A disposable Worker
verified owner and direct Crew access. All three scanner modes started and
stopped in production Chromium with simulated input and muted output.
Testers subsequently reported working iPhone listening and a successful
invitation after resolving a [Lockdown Mode restriction](../README.md#iphone-lockdown-mode).
Signed-in Plex playback still needs confirmation.

### Lounge update and public entrance

On 2026-12-18 at 21:56 CST, Cloudflare reported 100% traffic on each
of these versions:

* [Subkey](https://subkey.party/) · `subkey-party` ·
  `37241bcb-2fc2-4694-81d1-77dd30bf3e1b`. The previous connected beta
  `e76c69e1-7a89-4628-acd2-da9742f2c70f` was the agreed rollback target.
  The existing SQLite binding and both Worker secrets were retained.
* [Barry’s Lounge](https://badgernomad.lounge.fyi/) · `badgernomad-lounge` ·
  `66c474cd-9a70-4d43-8306-4b87faca024c`.
* [Bare domain](https://lounge.fyi/) · `lounge-fyi-redirect` ·
  `d035ce34-fa5c-4bdb-99cc-fee3e2efc276`.

HTTPS checks matched 59 hub assets and seven entrance assets, including
the expected page policies. The hub passed the sign-in handoffs, passkey
challenge, counts, radar, temporary signal cancellation, session sign-out
and private-access checks. The entrance displayed eight public posts and
reposts. A post opened on Bluesky and the card link led to Subkey sign-in.
The handle and its TXT record still matched. The bare root returned a
non-cacheable 302 over HTTP and HTTPS. Both names resolved through Google
and Cloudflare; the initial browser checks used the published addresses
while the Mac cached the earlier negative DNS responses.

In disposable lounges, Chromium and WebKit rendered the Spotify playlist
and controls after opt-in. Signed-out Spotify showed a preview. The live
owner’s soundtrack and card audience require a signed-in check.

### Connected beta

On 2026-12-18 at 21:11 CST, Cloudflare reported connected beta version
`e76c69e1-7a89-4628-acd2-da9742f2c70f` at 100% on `subkey.party`.
The existing counter object retained the rolling visitor count. Radar
and the public total both showed one founding member. HTTPS checks
verified 58 public assets, the 404 page, browser policies, the contact
form and validation, provider login and signup handoffs, a passkey
challenge, signal labels and cancellation, WebSocket sign-out and
private-access denials. The owner still needs to finish provider sign-in
and register a physical passkey. Calls and private PDS saves are disabled.

The previous public-only release and agreed rollback target for that
deployment was `8b95f515-6c14-4d04-95b6-e0cc35bc0006`.
The earlier counter-enabled version was `934b06ac-8274-47ea-ac70-00361eaaa95d`.
