# Route health and network traffic

[Gatus](https://github.com/TwiN/gatus/tree/v5.38.0) runs the HTTPS checks.
Inner Sanctum reads the latest results in **Connections → Route Health**.
The [project registry](../../project-registry.md) remains the catalog of
supported routes, including routes with no monitor.

## Gatus pilot

[The configuration](config/config.yaml) selects three registered public
routes: the MatterKeep landing page, the Family Nest story, and the Musky
Theory site. Each exact route must return HTTP 200 without following
redirects. These are reachability checks; a page can return 200 while still
showing the wrong content. Add a known page marker when we have one. For
private paths, review the expected signed-out result before adding probes.
Review the monitor list when a route moves or retires. A new registry entry
does not automatically start a probe.

For an approved pilot on the Mac Studio, run from the repository root:

```sh
docker compose -f workspace/gatus/compose.yaml up -d
```

Set `INNER_SANCTUM_GATUS=1` in the workspace server's launch environment.
After its next start, open [Route Health](http://localhost:8765/#connection=route-health)
in the unlocked workspace. It shows where the checks ran and when each probe
completed. **Refresh** reads saved results; Gatus probes every five minutes
whether the workspace is open or closed. The reader marks results older than
15 minutes as stale. Keep the probe group and interval aligned if moving it.

Verify that the [local Gatus dashboard](http://127.0.0.1:18180/) lists the three
checks and compare its results with Route Health. The Compose port is bound
to loopback; the Mac Studio probe goes through public HTTPS but still shares
the Studio and its internet connection. It cannot report the Studio's own
outage while the machine is down. Start a separately approved off-site probe
when we need that view. The pilot stores history in a Docker volume and
doesn't send notifications.

To stop the pilot, use `docker compose -f workspace/gatus/compose.yaml down`
without `--volumes`. Unset `INNER_SANCTUM_GATUS` for the next workspace start
to remove the view.

## Options for observing traffic

| Question | Source | What it can see |
| --- | --- | --- |
| What is connected to Home Wi-Fi? | BGW320 [Network Devices](../README.md#explore-project-connections) | Gateway-reported device status and last activity. We have not verified a supported flow export on the BGW320. |
| Which Mac apps and services are using the network? | macOS `nettop` for a live look; [Little Snitch Network Monitor](https://help.obdev.at/littlesnitch7/monitor-overview) for history | Mac process, destination and bytes transferred. Other clients' traffic is outside its view. |
| What happened during a failed or slow connection? | [Wireshark](https://www.wireshark.org/docs/wsug_html_chunked/ChapterCapture.html) on the Mac Studio for a short diagnostic capture | Packet timing, connection resets, retransmissions, and bytes between endpoints. An ordinary capture shows traffic visible on the selected interface, and HTTPS contents remain encrypted. |
| How much traffic reaches our published services? | [Cloudflare Tunnel metrics](https://developers.cloudflare.com/tunnel/observability/) and application request counters | Connector traffic and proxy errors. Use application or edge metrics for per-route counts rather than inferring them from tunnel totals. |
| What is using the private tunnel? | [Tailscale flow logs](https://tailscale.com/docs/features/logging/network-flow-logs) | Tailnet traffic on Premium and Enterprise, not the rest of the home LAN. |
| Which home devices use the most bandwidth? | A compatible gateway with [traffic flows](https://help.ui.com/hc/en-us/articles/32201256219799-Understanding-Traffic-Flows-in-UniFi-Network), or [a flow collector such as ntopng](https://www.ntop.org/guides/ntopng/what_is_ntopng.html) | Device-level traffic on the monitored path. A gateway won't see same-network traffic switched locally. A Mac on ordinary Wi-Fi cannot see every client's traffic. |

Use Gatus for continuous route health and Wireshark when there is a specific
problem to reproduce. Wireshark's [Conversations](https://www.wireshark.org/docs/wsug_html_chunked/ChStatConversations.html)
view can summarize peers and byte counts without keeping a running capture.
Whole-home packet visibility depends on the capture point: a
[mirrored switch port](https://wiki.wireshark.org/CaptureSetup/Ethernet)
sees only the traffic copied to it. For routine whole-home bandwidth, prefer
a gateway that reports per-device byte counts. Keep raw packet captures out
of Inner Sanctum. No traffic collector is part of this pilot.

## Packet Diagnostics

Install the [Wireshark macOS app](https://www.wireshark.org/download.html)
in `/Applications`. The summary command uses the app's bundled TShark and
works with saved captures without the macOS live-capture helper.

From the checkout, turn a saved `.pcap` or `.pcapng` into a summary. Use a
capture outside this repository of at most 32 MiB and 50,000 packets:

```sh
node workspace/wireshark-summary.mjs ~/capture.pcapng > ~/capture-summary.json
```

Unlock Inner Sanctum, then open **Connections → Packet Diagnostics** and
choose the JSON file. The browser reads it locally. It shows totals, the
capture duration, TCP reset and retransmission flags, and up to 20 IP pairs
by bytes. IP addresses are included; packet contents and resolved hostnames
are not. The tab keeps no history. Use **Clear summary** to remove the
current view. The original capture and JSON stay wherever you saved them.
