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
   [Staging](stage.mjs) excludes the authenticated shell, private cabin
   and fire art, source maps, secrets and database. Inspect the bundle.
2. In a disposable Worker with fictional identities, verify cold restarts
   across OAuth, invitation, Crew confirmation, mail pickup and removal.
   Check passkeys, all five eras, touch landscape, the sample lounge,
   contact handling, quotas and authorization of direct media requests.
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
