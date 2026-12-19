# Barry’s private Movies service

**Status: live family pilot.** On 2026-12-19 the [hub release](../party/README.md#family-movies)
enabled one-click playback. The restricted non-owner viewer saw one
library with 215 movies. The library and section both reported sync
disabled. The gateway mounted its UID 1000, mode 0600 file read-only
and received HTTP 206 at two offsets of a direct-play MP4.

With Wi-Fi and Tailscale off, the host confirmed that the TV opened the
catalog without a Plex login, playback and seeking worked, and signing
out of Movies blocked the catalog after reload. Unsigned requests to
the active gateway get HTTP 403 and **Reopen the TV in your lounge to
watch movies.** The HTTPS-only trial has a different denial message.
Public-hostname requests from the development Mac sometimes timed out;
the private route to DSM with the same TLS hostname worked. Confirm
home-network routing and real HLS conversion separately.

This pilot is for immediate family. The access check uses Barry’s direct
Crew, so keep that audience family-only while Movies is enabled. Before
expanding the Crew, disable Movies or give it a separate audience.

## Catalog and daily TV preview

Live since the [2026-12-19 cabin update](../party/README.md#cabin-and-daily-movie).
The [catalog](catalog.mjs) reads the configured movie section in batches
and retains only shelf metadata in memory for one minute. Search and sort
apply before pagination. Name follows Plex’s sort title. Release defaults
to newest first, falling back to year. Audience and critic scores use
`audienceRating` and `rating` out of ten. Unknowns stay last in either
direction. Random keeps the same shuffle across pages until reshuffled.

The gateway cycles through a shuffled list of movies with artwork, changing
at midnight in Chicago. If no covers exist, all titles are eligible. The
same pick appears on the cabin TV and the first unfiltered catalog page.
`GET /api/den/marquee` checks the Subkey session and cabin grant before
and after fetching the preview. The Worker requests only `/marquee` from
the configured gateway, with a dedicated credential derived from the
existing shared key. It follows no redirects, sends no browser credentials
and issues no movie passes. The gateway rechecks the library and movie
before asking Plex for a 96 × 144 thumbnail. Only the title, a bounded
inline image and expiry reach the cabin. The TV draws a title card if
the poster fails and shows **Movies** if the preview is unavailable.

On Nazgul, `subkey-movies-release:4feecdf` (`01349ff904e8`) passed checks
before and after replacing just `gateway`. All five orders and search
worked with the 215-title library. Plex supplied a JPEG thumbnail and
two direct MP4 ranges. The protected gateway preview matched the pick.
The public preview URL denied an unsigned request. The production Compose
file and read-only credential mount were retained.

For an approved rollback of this update, restore the previous Movies-enabled
hub version listed in the release record. Restore the prior `gateway/`
sources from `.gateway-before-4feecdf` in the project directory. Retag
`subkey-movies-rollback:a7d148f` (`71e6142c2acd`) as `subkey-movies-gateway`
and recreate only `gateway` with `--no-build`. Keep the database, production
Compose file and credential mount. Recheck unsigned denials and family
playback.

## How access works

* `GET /api/den/tv` on Subkey checks the current session and Barry’s direct
  Crew grant or ownership. It submits a one-use, 60-second code by form
   POST to the configured HTTPS origin. The browser sees the Movies
   endpoint, never a Plex token or the internal Plex URL.
* The [gateway](server.mjs) exchanges the code with the Worker at
  `POST /api/den/movie-access`. It sets a secure, HTTP-only, host-only
  movie cookie for up to six hours. The [Worker](passes.mjs) stores hashes,
  one pending code and one active pass per Subkey login. Opening Movies
  again replaces the pass. The gateway gets no Subkey session or profile.
* The gateway checks the pass with Subkey before each catalog, cover,
  title, file, seek, playlist and segment request. Removing Crew or signing
  out invalidates access. Open file transfers recheck every 30 seconds
  and stop on denial or a failed check. Bytes already delivered cannot
  be recalled. **Sign out of Movies** revokes just the movie pass.
* The gateway accepts one shared movie section. It requests only selected
  metadata, validates movie and part IDs, and has no generic Plex proxy,
  edit or deletion route. Compatible MP4 files play directly. Other
  formats default to [Plex conversion](streams.mjs) to H.264/AAC HLS.
  Browsers without native HLS load the local `hls.js` player on demand.
  One conversion per pass is active; idle conversions expire after two
  minutes. Reopen the title if the server drops a paused conversion.

## Configuration for an approved trial

1. Use [Manage Library Access](https://support.plex.tv/articles/201105738-creating-and-managing-server-shares/)
   to grant a dedicated non-admin Plex viewer access to **Movies only**.
   Leave downloads, other libraries and administrative access off.
   Check [remote playback eligibility](https://support.plex.tv/articles/requirements-for-remote-playback-of-personal-media/).
   Keep Plex authentication enabled. The
   [unauthenticated network allowance](https://support.plex.tv/articles/200430283-network/)
   grants owner access.
2. On the Plex host only, supply `PLEX_VIEWER_TOKEN` for that viewer
   and `PLEX_MOVIE_SECTION` (the numeric library key). Verify the viewer
   sees exactly that section at `/library/sections/all`. Confirm that
   **Allow Downloads** is off in Plex and that `allowSync` is false on
   both the library list and the movie directory. The [Plex examples](https://support.plex.tv/articles/201638786-plex-media-server-url-commands/)
   show a movie results page with `allowSync="1"` even when the directory
   has `allowSync="0"`; check the directory for the restriction. Use the
   `X-Plex-Token` header. Use the server-specific `accessToken` from
   [Plex resource discovery](https://developer.plex.tv/pms/). The gateway
   does not renew it. If it stops working, reauthorize the viewer, recheck
   its library access and recreate the container with the replacement token.
   Keep tokens out of URLs, logs, browser assets, chat, the Worker and the
   repository. The service contacts only loopback port 32400 and the Subkey
   authorization endpoint.
3. Choose a dedicated HTTPS origin reachable by Crew browsers without
   Tailscale. Configure `SUBKEY_MOVIES_ORIGIN` (origin only, no trailing
   slash) and `SUBKEY_MOVIES_KEY` (32 random bytes encoded as unpadded
   base64url) privately on the gateway. Use the same two secrets together
   on the hub when enabling it. Neither belongs in a public build.
4. With Node 24 or newer and production dependencies installed, run
   `node movies/server.mjs` from `experiments/lounge` on the Plex host.
   Route only the dedicated HTTPS host to `127.0.0.1:4780`. Preserve
   `Host`, set `X-Forwarded-Proto: https`, pass byte ranges through, and
   disable caching, response buffering and logging of queries, cookies,
   headers and form bodies. Keep Plex itself private. Use a connection
   suitable for video; movie traffic does not go through the hub Worker.
5. Before enabling the hub, check that an unsigned browser cannot open
   the gateway, a poster or a video. Follow the [hub release checks](../party/README.md#release-checks)
   with separate approval for the host, HTTPS route, secrets and Worker.
   Confirm a single TV click, the full library count, search and paging,
   direct play, seeking and conversion on an outside network on iPhone
   and Android. Check direct URL denials after sign-out and disconnection.
   Monitor gateway upload, Plex conversion load and Worker usage. Six-second
   segments alone can require about 600 authorization checks per hour.

For an approved playback rollback, restore the prior Worker version with
its original bindings and `SUBKEY_PLEX_HOST`, retaining the database.
Restore the [trial Compose configuration](synology/docker-compose.yml)
with the approved origin, the `--check-https` command and no credential
mount. Recreate only `gateway` with its existing image. Check the trial
denials below, the [Plex Web fallback](../party/README.md#existing-plex-web-link)
for the authorized TV, and denials for signed-out and indirect viewers.
Removing the HTTPS route and revoking the viewer are separate teardown
steps.

## Synology DSM 7 HTTPS trial

This path uses an existing TCP 443 forward to the NAS and DSM’s
[reverse proxy](https://kb.synology.com/en-us/DSM/help/DSM/AdminCenter/system_login_portal_advanced?version=7).
It needs no new router forward. Check for a conflicting hostname in
Web Station and Login Portal. Direct DNS publishes the home IP. Review
existing public services separately before linking that address to Subkey.
Agree on the exact hostname, changes, checks and rollback before going live.

1. From `experiments/lounge` on the development Mac, replace the example
   hostname below. The [packager](synology/pack.sh) copies only the listed
   runtime sources, dependency manifests and container configuration.
   The archive contains no credentials or cabin media.

   ```sh
   sh movies/synology/pack.sh movies.example.org > movies/synology/subkey-movies.zip
   ```

2. Extract the ZIP in a new, private `docker/subkey-movies` folder on the
   NAS, outside any web root. `docker-compose.yml` and `gateway/` should be
   side by side. In [Container Manager → Project → Create](https://kb.synology.com/en-us/DSM/help/ContainerManager/docker_project?version=7),
   name the project `subkey-movies`, choose that folder and use the
   supplied [Compose file](synology/docker-compose.yml). Leave Web Station
   integration off. Build and start. The host network lets the container
   share the NAS loopback. Check for **Movies HTTPS check listening on
   loopback port 4780**. Stop on a port conflict. This mode cannot serve
   the catalog or contact Plex or Subkey.
3. Under **Control Panel → Login Portal → Advanced → Reverse Proxy**,
   create one rule named **Subkey Movies**. Source: **HTTPS**, the exact
   hostname, **443**. Destination: **HTTP**, **127.0.0.1**, **4780**.
   Use HTTP/1.1 and pass through backend error pages. DSM must preserve
   the request host and set `X-Forwarded-Proto` from the HTTPS connection.
   Never forward 4780 on the router or point this rule at Plex or DSM.
4. For the approved name only, create a **DNS-only** A record to the
   public IPv4 address. Check for stale IPv6 records and arrange DNS
   updates if the address changes. In **Control Panel → Security →
   Certificate**, add a new [Let’s Encrypt certificate](https://kb.synology.com/en-us/DSM/help/DSM/AdminCenter/connection_certificate?version=7)
   for that name. DSM needs inbound TCP 80 for issuance and renewal of a
   custom domain. Under **Settings → Configure** assign the certificate
   to the new reverse proxy rule only. Keep the existing default.
5. From a phone on cellular with Tailscale off, open the HTTPS origin.
   Require a trusted certificate and **Subkey Movies: HTTPS check only.**
   with HTTP 403 at `/`, `/catalog` and `/play/1/2`. A generic 403, a
   DSM sign-in page or a certificate warning fails this check. Confirm
   existing sites still work. To undo this trial, remove the new DNS
   record, stop the project, then remove only its rule and dedicated
   certificate once cached DNS expires. Recheck the existing sites.

### Enable playback separately

After a successful trial and approval, create `.env.gateway` next to the
Compose file, outside `gateway/`. Restrict it to the gateway user (numeric
UID 1000, mode 0600). Include only `PLEX_VIEWER_TOKEN`, `PLEX_MOVIE_SECTION`
and `SUBKEY_MOVIES_KEY` as `NAME=value` lines. The viewer’s server token
is distinct from the account token. Never copy the sign-in `.env` to DSM.
In the project YAML remove the `command` override and uncomment the
read-only mount. Recreate the container. Its [default command](synology/Dockerfile)
loads the file at runtime. Verify the unsigned denials again, then follow
the hub checks above. The gateway requests unbuffered delivery with
`X-Accel-Buffering: no`; verify actual seeks and mid-stream revocation
through DSM. Start with one direct-play film before testing conversion.
