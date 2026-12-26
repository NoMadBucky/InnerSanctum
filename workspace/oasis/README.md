# Oasis Side Table

On either unlocked dashboard, choose **Home Hub → Home → Oasis Side Table**.
The remote reads the table on open. Use **Refresh** for changes made in the
Oasis Control app. The Mac must be awake and able to reach the table on the
house network.

| Controls | What they do |
| --- | --- |
| Playback | Play or wake and play, pause, stop, sleep, previous and next. Show drawing progress when the pattern length is known. |
| Pattern queue | Search public patterns by name or ID, add one or a comma-separated list of IDs, select and reorder entries, remove, replace or clear. Removing, replacing or clearing stops the current drawing. |
| Drawing | Set speed, repeat, automatic cleaning and the pause between patterns when the table reports those settings. |
| Lighting | Turn the LEDs on or off, choose a color and effect, and set brightness and animation speed. A second strip gets its own controls when reported. Some effects choose their own color. |

**Open Oasis Control** opens [Grounded’s web app](https://app.grounded.so/).
Use Oasis Control for the account library and the
[mobile app](https://grounded.so/pages/app) for setup, schedules, sleep
timers and firmware. The local remote sends pattern IDs to the table; it
does not upload designs or sync account playlists.

## Bind the table on the workspace Mac

1. In Oasis Control, confirm the physical Side Table and compare its serial
   with the label. Match that unit to its Wi-Fi IP and MAC address on the
   gateway. The **Possible Oasis table** hint is only a name match.
2. Once the local connection is approved, use the Oasis Control mobile app
   near the table. On newer firmware open the table’s settings and tap the
   serial number ten times to enable HTTP mode. This opens an unencrypted
   device interface to clients that can reach it on the LAN. Use it only on
   the trusted house network. The work from the browser to the dashboard
   stays under the existing sign-in.
3. Save `oasis.json` in the existing owner-only
   `~/Library/Application Support/Inner Sanctum/` directory. Keep the file
   mode `0600` and replace the example IP and MAC below with the confirmed
   values. A DHCP reservation can keep the address stable.

   ```json
   { "host": "192.168.1.50", "mac": "02:00:00:00:00:01", "control": false }
   ```

4. Start the updated dashboard using the
   [workspace run guide](../README.md#persistent-access-on-the-host-mac).
   Open the remote and compare the playback, queue and light readings with
   the app. To enable commands after that check, set `control` to `true` and
   restart the dashboard. Both unlocked dashboard addresses can then send
   commands, including remembered browsers.

Opening Home Hub alone does not contact the table. The signed-in
`/oasis` route checks the pinned MAC address before reading state and again
before sending each command. If a queue changes after you read it, index
and replacement commands require a fresh view. If a write cannot be
confirmed, refresh before issuing another. A sent command is not replayed.
The IP and MAC remain on the Mac and the dashboard keeps no table history.

## Connection recovery and rollback

HTTP mode can turn off after a table restart. A new pattern may also fail to
download in this mode. If that happens, turn HTTP mode off by power-cycling
the table, then play the design once through Oasis Control before turning
HTTP mode back on. Inner Sanctum talks to the table over the LAN throughout.

For the first hardware check with commands enabled, record the present LED
brightness and change it on one strip. Compare the dashboard with the table
and the app, then restore the original brightness. To withdraw control, set
`control` back to `false` or remove `oasis.json`; the running dashboard
stops using the binding as soon as the file changes. Restart for the
read-only or unconfigured view, and power-cycle the table to close HTTP
mode if it was enabled for this integration.

## Protocol and catalog

The local protocol and bundled catalog are based on the
[Oasis Control community integration, v2.8.0](https://github.com/natekspencer/ha-oasis-control/tree/2.8.0).
The snapshot contains public pattern IDs, titles, line counts, and LED
effect names and codes. It includes no drawing files, images or accounts.
See the upstream [MIT license](LICENSE).
