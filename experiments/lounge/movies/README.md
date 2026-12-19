# Barry’s private Movies service

**Status: local integration only.** The TV can open a searchable Movies
page in a new tab without a separate Plex sign-in. Tests use a simulated
[Plex Media Server API](https://developer.plex.tv/pms/) and sample video.
The existing [Plex Web link](../party/README.md#existing-plex-web-link)
requires Tailscale and a Plex login until this service is enabled.

## How access works

* `GET /api/den/tv` on Subkey checks the current session and Barry’s direct
  Crew grant or ownership. It submits a one-use, 60-second code by form
  POST to the configured HTTPS origin. The browser receives neither
  a Plex token nor the server’s address.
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
   sees exactly that section at `/library/sections/all`. Use the
   `X-Plex-Token` header. Keep the token out of URLs, logs, browser assets,
   chat, the Worker and the repository. The service contacts only loopback
   port 32400 and the Subkey authorization endpoint.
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

For rollback, restore the prior Worker version with its original bindings
and `SUBKEY_PLEX_HOST`, stop the gateway and remove its dedicated HTTPS
route. Revoke the viewer grant and gateway secrets. Check that the former
Movies URL is unavailable, the authorized TV opens the prior Plex Web
destination, and signed-out and indirect viewers remain denied.
