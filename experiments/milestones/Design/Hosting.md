# Milestones game server and Cloudflare route

The [project registry](../../../project-registry.md) maps `/project-status milestones`
to this checkout. The former game endpoint `wss://milestones.lounge.fyi/play`
is offline.

## Playtest retirement

On 2026-12-22 the owner retired the public playtest. The server and connector
jobs were unloaded on the Mac Studio, port 8787 was closed and Cloudflare
reported zero connectors. The proxied `milestones.lounge.fyi` CNAME pointed
to the dedicated `milestones-lounge` tunnel. After checks for other uses, the
CNAME was removed first and Cloudflare confirmed tunnel deletion at 20:29 CST.
Both authoritative nameservers returned NXDOMAIN. The public `/play` WebSocket
could no longer connect. The three other tunnels stayed healthy.

The game source and local playtest instructions remain available. The old
tunnel ID cannot be reused. The owner is considering Cloudflare Workers for
a future relaunch. No Worker was deployed. The tunnel instructions below
apply only if a new Mac-hosted playtest is separately approved.

## Playtest deployment

On 2026-12-17 the `lounge.fyi` zone was active in Cloudflare. The dedicated
locally managed tunnel `milestones-lounge` had four edge connections. The
proxied `milestones` CNAME pointed to that tunnel’s UUID under `cfargotunnel.com`.
After Universal SSL became active, the [public check](#verify-and-record)
passed a two-guest Long Play rotation with a mixed pack. The HTTPS root
returned 404 as intended. This is a dated result, not continuous monitoring.

The host was the development Mac. The original Build 11 server came from
the working tree based on `b9ab56e`, with SHA-256
`13ee39a9ffd2ae96c2b9ae6f9c67cd73a362fa8c57877bbbdda6ebd6bcc6170a`.
It was restored briefly after a development-signed iPhone launch failed.

On 2026-12-17 at 15:12 CST, after the TestFlight install, the server was
switched to the Release build for Milestones 0.1 (12), recorded in `4a3588a`.
The deployed executable's SHA-256 was
`7366f2653ef623333432b0ca9807e6ac1d92d1197150a7109d3bac67386a6b41`.
Two guests completed a public Long Play rotation over trusted TLS with a
three-word invitation, live previews, Guess Along, a five-second automatic
handoff and equal turns. The HTTPS root returned 404.

The server and connector ran as separate session-only user `launchd` jobs
using private temporary copies. These were the operator checks for that
deployment:

```sh
launchctl print "gui/$(id -u)/org.innersanctum.milestones.playtest.server"
launchctl print "gui/$(id -u)/org.innersanctum.milestones.playtest.tunnel"
cloudflared tunnel info milestones-lounge
```

## Prepare the host

Run from `experiments/milestones` on the Mac hosting the game. Use the same
protocol revision for the [app and server](../README.md#run-the-game-server).
The game server listens only on loopback. One process holds all rooms; keep
the Mac awake and both processes running for the duration of the playtest.
Stopping the server discards in-progress games.

```sh
swift build -c release --disable-automatic-resolution
cloudflared tunnel --config Support/milestones.yml ingress validate
cloudflared tunnel --config Support/milestones.yml ingress rule https://milestones.lounge.fyi/play
cloudflared tunnel --config Support/milestones.yml ingress rule https://milestones.lounge.fyi/
```

Expect the `/play` rule to reach `http://127.0.0.1:8787` and the root to
match the 404 fallback. These checks read [local rules](../Support/milestones.yml)
only. Confirm port 8787 is free before starting the server in its own terminal:

```sh
PORT=8787 swift run -c release --skip-build MilestonesServer
```

Run `python3 Tools/check_room.py` in a second terminal with `websockets` 15 installed.
It opens a disposable game on loopback by default.

## Publish the first route

Agree on the host, exact route, public check and rollback below before
operating the service. Confirm in Cloudflare that `lounge.fyi` is an active
zone and `milestones.lounge.fyi` has no conflicting record or route. Stop if
either check fails. Registration alone does not establish DNS hosting.

1. Follow Cloudflare’s [locally managed tunnel setup](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/).
   If needed, run `cloudflared tunnel login` and authorize the account for
   `lounge.fyi` in your browser. Keep the certificate and tunnel credentials
   in the operator’s `~/.cloudflared/`, outside the checkout.
2. Run `cloudflared tunnel create milestones-lounge` once. Save the returned
   UUID in the operator record. Use that UUID in place of `TUNNEL_UUID` below.
   Start the connector in a separate terminal:

   ```sh
   cloudflared tunnel --config Support/milestones.yml run TUNNEL_UUID
   ```

3. Confirm `cloudflared tunnel info TUNNEL_UUID` shows a connected instance.
   In **lounge.fyi → DNS → Records → Add record**, create a proxied CNAME
   named `milestones` targeting `TUNNEL_UUID.cfargotunnel.com`, TTL Auto.
   The equivalent CLI command for that zone is:

   ```sh
   cloudflared tunnel route dns TUNNEL_UUID milestones.lounge.fyi
   ```

## Verify and record

Check the CNAME target in Cloudflare (`TUNNEL_UUID.cfargotunnel.com`).
Under **SSL/TLS → Edge Certificates**, wait for `*.lounge.fyi` to be
**Active**. After DNS and TLS are ready, run:

```sh
python3 Tools/check_room.py --url wss://milestones.lounge.fyi/play
curl -sS -o /dev/null -w '%{http_code}\n' https://milestones.lounge.fyi/
```

Require a trusted TLS connection, two distinct seats, host start, live
preview, Guess Along, reveal, handoff and equal final attempts. Expect a
404 for `https://milestones.lounge.fyi/`. Update the `milestones` status
row with the date, deployed revision, host, process lifetime and observed
result. Keep codes and reconnect keys out of the record.

## Stop a playtest

After the last game, stop only the two approved playtest jobs:

```sh
launchctl bootout "gui/$(id -u)/org.innersanctum.milestones.playtest.tunnel"
launchctl bootout "gui/$(id -u)/org.innersanctum.milestones.playtest.server"
```

For foreground runs use Control-C in their respective terminals instead.
Confirm that `lsof -nP -iTCP:8787 -sTCP:LISTEN` returns no listener and the
dedicated tunnel no longer has a connector. Record the stop in the registry.

## Roll back a failed first publication

Remove the new `milestones` CNAME only if it still targets this tunnel.
[Stop the playtest](#stop-a-playtest). Delete the newly created, unused tunnel with
`cloudflared tunnel delete TUNNEL_UUID`. Confirm the record is gone, the
public WebSocket no longer connects and the loopback listener has closed.
Record the rollback date and reason in the registry.
