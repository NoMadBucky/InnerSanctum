---
type: Reference
title: Home Assistant
description: Check the Green and room sensors, use Plex and HDHomeRun, plan Movie Night lighting and prepare a photo for Aura Ink from either private Home Hub.
tags: [integration, home-assistant, home-hub, airthings, networking, tv, planning, privacy]
sources:
  - resource: /docs/home-design.md
  - resource: /workspace/public/house.js
  - resource: /workspace/home-assistant.mjs
  - resource: /workspace/room-presence.mjs
  - resource: /workspace/presence/reader.py
  - resource: /workspace/public/room-presence.js
  - resource: /workspace/home-assistant-rooms.yaml
  - resource: https://www.home-assistant.io/dashboards/sections/
  - resource: https://www.home-assistant.io/dashboards/markdown/
  - resource: https://www.home-assistant.io/integrations/marketplace/
  - resource: https://esphome.io/components/seeed_mr24hpc1/
  - resource: https://files.seeedstudio.com/wiki/mmWave-radar/MR24HPC1_User_Manual-V1.5.pdf
  - resource: /workspace/hdhomerun.mjs
  - resource: /workspace/public/hdhomerun.js
  - resource: /workspace/plex.mjs
  - resource: /workspace/public/plex.js
  - resource: /workspace/home-assistant-movie-night.yaml
  - resource: /workspace/check-movie-night.py
  - resource: https://developer.plex.tv/pms/
  - resource: https://www.home-assistant.io/integrations/plex/
  - resource: https://github.com/Scogun/plexex/tree/0.14.10
  - resource: /workspace/aura.mjs
  - resource: /workspace/public/aura.js
  - resource: /workspace/public/aura-share.js
  - resource: https://help.auraframes.com/hc/en-us/articles/360060198714-Where-to-find-my-Aura-frame-s-MAC-address
  - resource: https://help.auraframes.com/hc/en-us/articles/360050878954-Uploading-photos-using-the-Web-Uploader
  - resource: /workspace/network-devices.mjs
  - resource: /workspace/airthings/README.md
  - resource: /workspace/airthings/Reader.swift
  - resource: /workspace/projector/README.md
  - resource: /workspace/server.mjs
  - resource: https://www.home-assistant.io/integrations/airthings_ble/
  - resource: https://www.home-assistant.io/integrations/androidtv_remote/
  - resource: https://www.home-assistant.io/integrations/cast/
  - resource: https://info.hdhomerun.com/info/http_api
  - resource: https://info.hdhomerun.com/info/hdhomerun_config
  - resource: https://github.com/uvjim/hass_hdhomerun
  - resource: https://www.home-assistant.io/integrations/dlna_dms/
  - resource: https://github.com/natekspencer/ha-oasis-control
  - id: hosting
    resource: https://www.home-assistant.io/installation/how-home-assistant-runs/
  - id: connectivity
    resource: https://www.home-assistant.io/docs/configuration/iot-class/
  - id: rooms
    resource: https://www.home-assistant.io/docs/organizing/
  - id: states
    resource: https://www.home-assistant.io/docs/configuration/state_object/
  - id: permissions
    resource: https://contributors.home-assistant.io/core/internals/permissions/
  - id: rest
    resource: https://contributors.home-assistant.io/core/internals/rest-api/
  - id: websocket
    resource: https://contributors.home-assistant.io/core/internals/websocket-api/
  - resource: https://wiki.seeedstudio.com/mmwave_human_detection_kit/
  - resource: https://wiki.seeedstudio.com/mmwave_radar_Intro/
  - id: backups
    resource: https://www.home-assistant.io/common-tasks/general/backups/
generated: { by: openai/gpt-6.3-astra-fast, at: "2026-12-26" }
---

# Home Assistant

The **Green** runs Home Assistant at the house. It can run local
automations while the Mac sleeps. Inner Sanctum keeps its existing device
connections and can check whether the Green responds. Cabin equipment and
shared family displays need their own access decisions.

## Check the Green from Home Hub

Unlock [Home Hub on the Mac](http://localhost:8765/#house) or open `/#house`
on the private Tailscale dashboard. Select **Home**, or search the Orb for
**Home Assistant**. **Reached** shows when the Mac received the Home
Assistant Core version. **Refresh** checks again. A successful check says
nothing about individual sensors, automations, updates or sign-in.

If the Green is restarting for an update, let it finish and choose
**Refresh**. A failed check clears the old result and links. If the
problem persists, check the Mac's network connection and confirm the
Green's address before changing any binding.

**Overview**, **Automations** and **ESPHome** open the corresponding
Home Assistant pages in new tabs. Home Assistant handles its own sign-in
and permissions. Lock those tabs separately.

- **Mac:** The links appear after a successful check.
- **Private Tailscale HTTPS:** Status and refresh work away from home.
  **This Mac** or **Likely on home network** shows the same links
  automatically. With **Home network unconfirmed**, only choose
  **I’m on home Wi-Fi · Show links** when the browsing device is on the
  Green's trusted network. This rechecks the controller. Links expire
  after two minutes on HTTPS. Refreshing, detecting a network change,
  switching to Cabin, hiding the tab or locking clears the choice.

The links use plain HTTP directly from the browser. Tailscale access to
Inner Sanctum does not route these links through the Mac or verify which
Wi-Fi network the browser is using. On another network the same local
name could lead to someone else's controller.

For each eligible private check, [Serve](https://github.com/tailscale/tailscale/blob/v1.106.7/ipn/ipnlocal/serve.go)
supplies the requesting device's Tailscale address to the loopback backend.
The Mac matches that single address against its own running Tailscale
status. A remote peer must be active and online, have a direct IPv4
endpoint on the same physical Mac subnet as the bound Green, and have
received traffic from the Mac within ten seconds. A relayed, stale,
ambiguous or missing path gives no automatic links. The check cannot
distinguish Ethernet from Wi-Fi, detect every network change or prove
that the browser can resolve a local name. The result only helps display
links. It never affects authentication or the approved audience. No peer
list, address or network name is returned to the browser or saved.

The [reader](home-assistant.mjs) checks once when the house view becomes
visible, on refresh and on home Wi-Fi confirmation. The signed-in
`/home-assistant` POST takes the tab grant and `action: status`. Only
private HTTPS accepts the optional `homeWifi: true`, which requests
the fixed browser address for that response. The Mac connects to `/api/websocket` on
port 8123, reads the initial `auth_required` message and closes before
login.[^websocket] It uses a five-second deadline, a 1 KiB message limit
and no redirects. The optional Tailscale status check gets up to another
five seconds for a cold start. The Mac runs the bundled
[Tailscale CLI](https://tailscale.com/kb/1080/cli#macos) directly with
`TAILSCALE_BE_CLI=1`, so cancellation reaches the status process. If
the app or its status is unavailable, use manual confirmation only on
the trusted network. The reader never reads the Keychain password, uses a Home
Assistant token, subscribes to events or sends a device command. Switching
to Cabin, hiding the tab or locking clears the result and cancels the check.

### Configure or disconnect

1. Confirm the Green's Ethernet address on the gateway and compare its
   IPv4 address with the default Home Assistant `.local` name on the Mac.
   Use a trusted LAN. The name and address check can catch a changed
   lease, but provides no cryptographic proof of identity.
2. With approval, save `home-assistant.json` in the owner-only directory
   `~/Library/Application Support/Inner Sanctum/` (directory `0700`, file
   `0600`). Replace this example with the confirmed private IPv4 address:

   ```json
   { "host": "192.168.0.47", "access": "local" }
   ```

   `local` limits the check to the Mac dashboard. Use `both` only with
   approval for the private HTTPS dashboard, including remembered browsers.
   Keep the file outside Git and omit passwords, tokens and device names.
3. Follow the [Mac release guide](README.md#persistent-access-on-the-host-mac)
   for an approved release and restart. Compare the reported version with
   Home Assistant and verify the three links. On private HTTPS, check
   automatic display, uncertain paths and manual confirmation. Switching properties
   or locking must clear the result. An unauthenticated POST must return
   403. No Home Assistant settings need to change.
4. The reader stops accepting checks if the file changes or disappears.
   A missing, unsafe or invalid file at startup disables the card. To
   disconnect, remove the binding, lock open tabs and restart the workspace.
   Confirm the card is absent after unlock. Restore the previous release
   and binding for rollback. Keep the Green and existing remotes running.

## Room presence

Unlock either private dashboard and choose **Home Hub → Home → Room
presence**, or search the Orb for **mmWave**. Opening the panel starts
the live view. **Stop** clears the readings and leaves the panel open.
**View live** starts again. Closing it, hiding the page, changing views
or properties, locking or losing access clears the display. Returning
to the page requires a new request. Remembered browsers have the same
access as a passkey unlock at that address.

**Show floor plan** loads the reviewed [main-floor guide](../docs/3d-home.md)
and its plan only when requested. The numbers match the room list in
**Explore in 3D**. Green shading indicates detection, pale shading marks a
clear or connecting sensor, and amber flags an uncertain reading. The cards
give the exact status in words. The outlines show whole rooms; they cannot
locate a person or show the radar's field of view. Both labels must each
match one room, ignoring case. If the plan is missing or ambiguous, the
cards remain usable. **Hide floor plan** releases the image and leaves the
live view open.

The Mac talks to two [Seeed mmWave kits](https://wiki.seeedstudio.com/mmwave_human_detection_kit/)
directly. This works independently of adding them to the Green. Losing
power to the controller can also take down equipment powered by its USB
port. A silent sensor cannot confirm an empty room.

| Display | Meaning |
| --- | --- |
| Presence detected / No presence detected | The kit's explicit presence report. It cannot tell who or how many people are there. Each sensor covers only part of a room. |
| Motion | Moving or still, when reported. A person sitting still can remain detected. |
| Direction | Toward or away from the sensor when movement and direction are both reported. This is relative to the radar. |
| Movement | Relative strength from 0 to 100. The module describes 0 as no movement with no person detected, 1 as still and 2–100 as increasing movement. The score alone never sets presence. |
| Sensor signal | Seconds since the Mac received the radar's normal health report. This describes the equipment, not a person's pulse or the time of the last movement. |
| Unknown / unavailable / dash | No recognized presence value, no reliable connection or health report, or an individual metric without a reading. |

See the [module manual, pages 11 and 15](https://files.seeedstudio.com/wiki/mmWave-radar/MR24HPC1_User_Manual-V1.5.pdf)
and [standard versus advanced mode](https://esphome.io/components/seeed_mr24hpc1/).
In standard mode the advanced distance, speed and energy fields can
contain placeholders. The reader ignores them. It never changes modes,
thresholds, firmware or other settings.

### How the live view works

The [dashboard](server.mjs) accepts only a same-origin `/room-presence`
POST with the tab grant and `action: watch`. The [Mac reader](room-presence.mjs)
shares a single [ESPHome worker](presence/reader.py) across both listeners.
Each kit gets a separate connection to port 6053, a seven-second setup
deadline and its own retry cycle. The worker checks the hardware MAC on
that connection before listing entities or subscribing. It discards
unrelated states and sends only the two normalized readings to the Mac.
Only room labels and the displayed fields cross to the browser.

The first health value can be cached. Wait for the next normal report;
the reviewed modules report about every eight seconds. Three missed
intervals make the reading unavailable. The page shows one update per
second and clears a stalled view after eight seconds without updates.
The stream cannot extend a tab grant. The last viewer leaving ends both
subscriptions. Inner Sanctum stores no presence samples, activity log,
room timeline or link between a network device and a person. Home Assistant
has its own [Recorder](https://www.home-assistant.io/integrations/recorder/)
settings. Check those separately before adding any new entities.

### Configure or disconnect room presence

1. Verify both kits, rooms, private IPv4 addresses and hardware MACs
   individually. Identical factory names and changing Bonjour suffixes
   are ambiguous. Use a trusted LAN. These legacy native API connections
   are unencrypted, and a MAC comparison detects a changed address
   assignment without authenticating a sender.
2. In the intended release, install the pinned client with
   `uv sync --project workspace/presence --locked --python 3.12 --no-dev`.
   The locked client supports Apple silicon on macOS. It runs only while
   a viewer has requested the panel. No Home Assistant token is involved.
3. With approval, put `room-presence.json` under the same owner-only Mac
   directory as `home-assistant.json` (directory `0700`, file `0600`).
   Replace these fictional examples. Use twelve lowercase hexadecimal
   digits per MAC. `local` allows only localhost. Use `both` only for
   explicit approval of both private addresses, including remembered browsers.

   ```json
   {
     "access": "local",
     "rooms": [
       { "label": "Elm", "host": "192.168.0.51", "mac": "020000000001" },
       { "label": "Birch", "host": "192.168.0.52", "mac": "020000000002" }
     ]
   }
   ```

4. After an approved release, check both hardware matches, independent
   signal ages, signed-out 403 responses and cleanup on both addresses.
   Changed, missing or unsafe bindings stop the stream. If the panel
   fails, restore the previous release and binding. To disconnect, remove
   only this binding, lock open tabs and arrange an approved restart.
   Do not change the Green, Tailscale routes or equipment settings.

### Adding a second kit to the Green

Two older kits can have the same internal ESPHome node name. Home Assistant
[checks that name](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/esphome/config_flow.py#L687-L697)
even when adding by IP. Changing the area or display name cannot resolve
the conflict. Cancel **Migrate** and **Overwrite** to preserve the first kit.
The [newer factory configuration](https://github.com/limengdu/MR24HPC1_ESPHome_external_components/blob/V3.0/example/mr24hpc1.yaml)
adds a MAC suffix and uses binary presence. Its
[installer manifest](https://limengdu.github.io/MR24HPC1_ESPHome_external_components/firmware/manifest.json)
lists an ESP32-C3 factory image and a separate OTA image. The manifest
alone cannot establish the contents or provenance of a factory binary.

1. Before a separately approved change, identify the second kit by its
   hardware address and verify its board revision. Confirm a reliable USB
   data connection, stable power and a working recovery mode on that board.
   Keep the first kit powered and out of the programming session.
2. Confirm a restorable copy of the original ESP32 flash, including its
   settings, and an independently verified replacement image for this board.
   Keep the backup private; it can contain Wi-Fi credentials. Check the
   provisioning and recovery steps before erasing anything. Stop if firmware
   protection, uncertain board identity or missing recovery material prevents
   verification. Keep the separate radar module firmware unchanged.
3. After an approved second-board update, reprovision the trusted 2.4 GHz
   network. Verify its original MAC, distinct internal name, lease, mode,
   entity IDs, presence transitions and repeated health signals. A changed
   lease or entity mapping needs review before updating a dashboard binding.
   Confirm that both direct cards still work. If the new firmware fails,
   restore only this board from its verified backup and recheck the cards.
4. Review Recorder scope before adding the second kit. Add it under its own
   area only when Green offers a separate entry. Verify both identities,
   room assignments and actual state changes. Remove only the new entry
   if setup fails. Leave existing automations and sensor settings intact.

For the [Seeed MR24HPC1 kit](https://wiki.seeedstudio.com/mmwave_human_detection_kit/),
use a steady 5 V/1 A USB supply and a USB-C plug at the sensor. A USB-A
port on another device can supply power if it meets that rating and stays
on in standby. The kit uses 2.4 GHz Wi-Fi on the Green's LAN. A USB data
connection to the controller is unnecessary.

Aim across the seating area at seated chest height. Keep the two radars
apart and avoid moving curtains, fans and reflective surfaces.
See [placement guidance](https://wiki.seeedstudio.com/mmwave_radar_Intro/).
To compare the readings, walk in, sit still, leave, then walk past the
doorway. Check that the room clears and that passing traffic does not
trigger it.

## Plex and DVR

Open **Home Hub → Home → Plex & DVR** or search the Orb for `Plex`,
`Movie Night` or `recordings`. Both private dashboards use the Mac.
The panel appears with an Android TV pairing or an approved schedule
reader. Each works independently of the Green.

- Choose **Living room screen**. **Open Plex** asks before launching
  the installed app. **Movie Night** can also wake that screen from
  standby. Select the movie and profile in Plex. **Remote** opens the
  selected [paired remote](projector/README.md#plex-and-hdhomerun).
  Movie Night leaves the lighting helper, volume and input alone.
  HDMI-CEC can affect connected equipment.
- **Open Plex Web** opens [Plex](https://app.plex.tv/desktop/) in a
  separate tab. Use its guide to schedule an airing or a series, allow
  time for overruns and [resolve conflicts](https://support.plex.tv/articles/225976308-manage-your-recordings/).
  Locking Inner Sanctum leaves the Plex session open.
- When enabled, **Check schedule** shows recording and upcoming counts,
  the next five starts in Central time and any paused, failed or unclear
  entries. Check Plex for full details. No titles, posters, paths, viewers
  or tokens reach the browser from this reader. A failed refresh clears
  the prior result. Close the panel, hide the tab, change property or
  lock to cancel the read and clear its contents.

### First Plex Pass check

With separate approval, verify the [Plex Pass](https://support.plex.tv/articles/226463767-frequently-asked-questions-dvr-live-tv/)
belongs to the account that owns the intended Plex Media Server. It
covers the DVR and US guide. Plex lists the two-tuner
[FLEX DUO](https://support.plex.tv/articles/225877427-supported-dvr-tuners-and-antennas/)
as supported. In Plex Web, check **Settings → Live TV & DVR**, the exact
tuner, guide region, mapped stations, recording library and available
space. [DVR setup](https://support.plex.tv/articles/225877347-live-tv-dvr/)
or a scan can interrupt viewers. Stop if the device or owner is uncertain.

For a separately approved recording trial, pick one short airing with a
free tuner and no conflicts. Check playback on Homatics and watch the
server's conversion load. If testing [commercial detection](https://support.plex.tv/articles/115003944134-removing-commercials/),
choose **Detect commercials and mark for skip** to retain the whole
recording. Restore any changed settings and remove only the approved test
schedule and recording. Leave existing subscriptions and libraries intact.

### Optional schedule reader on the Mac

The [reader](plex.mjs) is off by default. The dashboard exposes only
`POST /plex` with `action: schedule` and the current grant. The Plex
credential itself can have broader rights. Approve the server, account,
audience and credential handling separately. Keep the restricted family
Movies gateway, its credentials and its routes separate.

1. Verify the server's private IPv4 address, claimed machine identifier
   and local secure Plex address against the owner's records. For
   `192-168-1-21.<certificate>.plex.direct`, `certificate` is the
   32-character lowercase hexadecimal DNS label. `machine` is the
   server's separate 32- or 40-character lowercase hexadecimal identifier.
   Keep actual values out of the repository, chat and screenshots.
2. After approval, create an owner-only `plex.json` (mode `0600`) in
   `~/Library/Application Support/Inner Sanctum/` (mode `0700`).
   These values are fictional:

   ```json
   {
     "host": "192.168.1.21",
     "certificate": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
     "machine": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
     "access": "local"
   }
   ```

   `local` restricts the schedule to localhost. `both` also includes
   the private Tailscale address and remembered browsers there. This
   setting has no effect on the separate TV pairings or tuner binding.
3. With approval, create a generic password in the Mac user's **login**
   Keychain using Keychain Access. Item name (service):
   `local.innersanctum.workspace.plex`; account: the exact `machine`
   value; password: the separately authorized Plex token. Stop if the
   item already exists. Never put the token in JSON, a browser URL, a
   command argument or a dashboard form.
4. After an approved [release and restart](README.md#persistent-access-on-the-host-mac),
   compare counts and times with Plex Web. Check the local-only case
   from HTTPS and verify a locked request fails. With `both` approved,
   compare both views and test closing during refresh. A changed, missing
   or unsafe file suspends access. Never weaken TLS to fix a failed read.
5. To withdraw, lock both dashboards, restore the previous binding state,
   remove only the newly provisioned Keychain item and revoke the trial
   token through Plex. Check the impact of revocation on any other client
   first. After the approved restart, verify that the schedule action is
   gone. The paired screen controls can remain available.

Each check connects directly to the approved address on TCP 32400 with
normal TLS hostname and certificate verification. The Mac checks
`GET /identity` **without a token** before retrieving the credential
and sending it in a header to the fixed
[scheduled recordings endpoint](https://developer.plex.tv/pms/#tag/Subscriptions/operation/mediaSubscriptionsGetScheduled).
There is no redirect, relay, DNS lookup or plain HTTP fallback. The
ten-second budget covers both reads and Keychain access. Partial pages,
invalid replies and schedules over 4 MiB or 4,096 entries fail closed.
Ambiguous start times count as unclear. Inner Sanctum saves no schedule
and makes no recording changes.

## Movie Night lighting

The [automation blueprint](home-assistant-movie-night.yaml) runs on the
Green. It needs one Plex media player, one already-lit dimmable light and
one **Toggle** helper. It follows the chosen player's movie playback,
including movies started outside Inner Sanctum. The dashboard button
only wakes the selected Android device if needed and opens Plex.

| Event | What the automation does |
| --- | --- |
| Movie starts with helper on | Remember the lamp's current brightness in memory. Dim to 12% by default. |
| Pause / resume | Raise to 35% on pause and dim again on resume. Both levels are capped at the original brightness. |
| Stop, player lost, title changes or six hours without a relevant event | Restore the original brightness if the lamp and helper still match. |
| Matching final credits | Optionally restore early and finish. This requires the separate PlexEx trial below. |
| Lamp adjusted, switched off, or helper turned off | Release control. Leave the lamp as it is, including on resume or stop. |

Some Plex players show **Unavailable** between movies. For these players,
turn the helper on while the player is unavailable, before each movie.
If the helper is already on, switch it off first. This keeps a reconnect
from dimming the lamp again after a manual change. An idle player that
still reports a media ID also needs a clean stop before the next start.

### Trial on the Green

1. Get approval for the exact Green, server account, player, lamp and
   rollback. Take a recoverable backup. The official
   [Plex integration](https://www.home-assistant.io/integrations/plex/)
   needs administrator access. Check who can see entities and exclude
   viewing activity, titles, posters and marker events from Recorder,
   activity feeds and diagnostics before connecting. The blueprint
   stores zero traces. That setting covers only this automation.
2. In **Developer tools → States**, confirm the intended player reports
   `playing`, `paused`, a movie type and a stable positive numeric
   `media_content_id` (the Plex rating key).
   Check the actual TV profile separately from Cast. Pick an individual
   `light` that reports an active dimmable `color_mode` and an integer
   `brightness` from 1 to 255 promptly. For an Oasis strip, first
   verify [the exact zone and integration](oasis/README.md#movie-night).
   A Mac remote by itself creates no Home Assistant light entity.
3. Create a **Toggle** helper under **Settings → Devices & services →
   Helpers**. Leave it off. Copy the blueprint into the approved Green
   configuration at `blueprints/automation/inner_sanctum/movie-night.yaml`.
   Reload automations at a safe time. Create an automation from the
   blueprint and select the three entities. Leave final credits disabled.
4. Verify that an unarmed start, music, a different player and an unlit
   lamp cause no change. Turn on the light and helper **before** starting
   a fresh movie. Check play, pause, resume and stop. Repeat with a manual
   brightness change and with the helper disabled. If Plex disconnects,
   check that reconnecting during playback leaves a manual change intact.
   Verify no changes to other lights, the drawing queue or speed.
   Turn the helper off after use;
   it can otherwise apply to the next movie.
5. If state updates are late or ambiguous, stop the trial. The automation
   waits up to five seconds for a light update. It accepts a rounding
   difference of one brightness unit. It releases control if the light
   changes mode, color or effect, cycles off and on, reports a direct
   user adjustment or stops reporting valid brightness.
   It never retries a failed write. Changes made at the same moment as a
   command can race it.
   A restart, reload or disabled automation loses the in-memory snapshot.
   Turn the helper off, disable the automation and set the lamp back
   manually if needed. Remove only trial instances, their blueprint and
   helper, and any separately approved trial connections. Verify ordinary
   playback and existing lighting controls still work.

**Optional final credits:** [PlexEx 0.14.10](https://github.com/Scogun/plexex/tree/0.14.10)
requires Home Assistant 2026.11 or later. Review it separately. It can
register a [Plex webhook](https://support.plex.tv/articles/115002267687-webhooks/)
automatically, potentially using an external address. Check the destination
and exposure of titles, viewers and artwork before installation. No new
public route is required by the blueprint. Enable the option only after
verifying a `plexex_final_credits_started` event with the selected
`player_id` and the movie's `rating_key`. Missing markers leave normal
stop handling in place. To reverse the trial, turn off the option, remove
the trial integration entry and verify the webhook is gone in Plex.
Disabling the entry alone can leave the webhook registered.

**Offline check:** `uv run --no-project workspace/check-movie-night.py`
validates the blueprint in a temporary Home Assistant Core 2026.12.3
instance with simulated player, credits and light events. The first run
may download the pinned dependency. It needs no account or Green.

## HDHomeRun FLEX DUO

Open **Home Hub → Home → HDHomeRun** or search the Orb for **HomeRun**
or **TV tuner**. The Mac checks the two tuners when the panel opens and
when you choose **Refresh**. Both dashboard addresses have the same view,
including when the Green is offline. A Tailscale browser can use the panel
away from home because the Mac makes the local requests.

- **Idle** means the unit reported no activity for that tuner at the
  displayed time. **In use** can include a recording. Signal strength,
  signal quality and symbol quality appear when reported. A dash means
  missing data. **Unknown** leaves availability uncertain.
- **Show channels** reads the saved lineup. Filter by number, station
  name or **Favorites** in the tab. Stars come from the tuner. A saved
  channel may be off the air. **Hide channels**
  or **Refresh** clears the list and filter. Close the panel, hide the tab,
  switch to Cabin or lock to cancel pending requests and clear the panel.
- The [Mac reader](hdhomerun.mjs) never scans, tunes, opens stream URLs
  or changes recordings, favorites or firmware. It discards device tokens,
  current channel details and viewer addresses. The panel keeps no history.
- With a paired screen, use **Open HDHomeRun**, check that Live TV is
  in front and choose a station. After confirmation, the Mac checks that
  the number still belongs to that station alone and rechecks both tuners.
  The [remote](projector/README.md#plex-and-hdhomerun)
  sends digits, any decimal point and Enter only to the powered, selected
  Android device with HDHomeRun in front. Verify the result on screen.
  Some apps ignore decimals. A remote key can interrupt viewing.
- **Both tuners busy** or uncertain availability suppresses station
  buttons. Duplicate channel numbers remain read-only, even when a
  filter shows only one of the stations. A check cannot reserve capacity
  or identify a recording.
  Even opening the app can use a tuner. Check Plex before interrupting
  viewing, and use **Refresh** after any change.

Each request starts with [discovery](https://info.hdhomerun.com/info/http_api#discover)
on the approved device. The Mac checks the device-specific Bonjour name
against the saved IPv4 address on each connection, then checks the full
device ID, model `HDFX-2US` and tuner count before requesting data. Only
fixed HTTP GETs on port 80 are used. The reader ignores advertised URLs
and redirects. Each check has five seconds for both requests, with a
16 KiB limit for discovery and status and 512 KiB for the lineup. Use a
trusted LAN: these checks detect common address changes but HTTP cannot
authenticate the device.

### Configure or disconnect the tuner

1. Confirm the intended FLEX DUO, its eight-digit hexadecimal ID and its
   local address. Check the gateway and `hdhr-<device-id>.local` against
   that address. A possible match in **Devices & plans** is insufficient.
2. With approval, create `hdhomerun.json` in
   `~/Library/Application Support/Inner Sanctum/` (directory `0700`, file
   `0600`). Replace the fictional values below. Use an uppercase device ID.

   ```json
   { "host": "192.168.0.48", "deviceId": "10AB00CD", "access": "local" }
   ```

   `local` limits tuner readings and station shortcuts to localhost.
   `both` also allows the private
   Tailscale dashboard, including remembered browsers. Keep the binding
   outside Git. No tuner password or Home Assistant account is required.
3. After an approved [dashboard release](README.md#persistent-access-on-the-host-mac),
   verify the intended dashboards show two tuners. Open the lineup, check
   favorites and close it. Verify locked requests return 403. To check
   reception, use **Refresh** while another app is already using a tuner.
4. If verification fails, check power, Ethernet, Bonjour and the saved
   address before changing anything. Changed, missing or unsafe bindings
   stop reads. To disconnect, remove only `hdhomerun.json`, lock open tabs
   and restart the dashboard with approval. For rollback, restore the
   prior dashboard release and binding state. Verify the Green separately.

## Aura Ink

Open **Home Hub → Home → Aura Ink**, or search the Orb for `e-ink frame`.
The panel uses [Network Devices](README.md#network-devices) on the Mac.
Both private dashboards can show a possible match when that reader is
enabled. **Refresh** checks the shared list again. It sends no command to
the frame and starts no traffic sampling.

- **Possible match** means one Wi-Fi entry has an Aura-like name. The
  [reader](aura.mjs) includes historical entries. Missing or multiple
  matches leave the connection unknown.
- **Reported on** and **Reported off** describe the gateway entry at the
  check time. **Last activity** comes from the gateway's clock when
  available. An e-ink display can retain a photo without Wi-Fi. The panel
  cannot verify the current photo, sync, power or charge level.
- A failed check clears the reading in the panel. Closing it, hiding the
  tab, switching to Cabin or locking cancels a pending panel refresh in
  the browser. The shared read can finish on the Mac.

On a computer, **Open Aura uploader** takes you to
[Aura](https://app.auraframes.com/). Sign in there and choose the intended
frame before [uploading photos](https://help.auraframes.com/hc/en-us/articles/360050878954-Uploading-photos-using-the-Web-Uploader).
Use the [Aura Frames app](https://help.auraframes.com/hc/en-us/articles/218282928-Finding-the-Aura-app)
for timing, Wi-Fi and sharing. Inner Sanctum has no Aura credentials or
album access. Locking Inner Sanctum leaves any separate Aura tab signed in.

### Share one reviewed photo

1. Open **Review album picks** in Aura Ink. This opens Photo review with
   **Integrated** and **Unflagged** selected. Reopen the source as needed:
   a saved ID or a disconnected Gather inventory cannot supply a photo.
   An eligible image needs a working preview in this visit. Practice
   images and files marked Keep, Archive or Deletion candidate are excluded.
2. Choose **Prepare for Aura**. The browser creates a new JPEG from the
   larger available preview, up to 2,560 pixels on the longest side. Check
   orientation, detail and anything visible in the image. The new file
   omits the original filename, embedded camera metadata and review notes.
   Text and location clues in the pixels remain visible.
3. **Share JPEG…** opens the native share sheet on browsers that allow
   file sharing. Check the recipient and frame in the receiving app.
   Alternatively, **Download JPEG** saves `Aura-photo.jpg` to this device.
   Upload it through Aura or use [Aura's email instructions](https://help.auraframes.com/hc/en-us/articles/4410731762839-How-to-Send-Photos-via-Email-to-Your-Aura-Frame)
   from a registered contributor address. Keep the frame address private.
   Check delivery in Aura. Sharing adds a copy outside Inner Sanctum.
4. Close or hide the tab to discard the prepared preview. The dashboard
   checks its grant, the Aura audience and applicable Mac index or DSM
   session before preparation and transfer. It uploads nothing to Aura
   itself. Locking cannot revoke a handoff, sent email or download.
   Remove any downloaded copy separately. For an approved trial, use one
   non-sensitive image and remove it from Aura after verification.

The gateway match never selects a recipient. Confirm the **Ink** model in
the app before sharing. Ink allows up to 12 scheduled changes a day;
[Show Now](https://help.auraframes.com/hc/en-us/articles/360004046533-Instantly-Displaying-Photos-Via-Show-Now-Video)
requires nearby Bluetooth. [Automatic album sharing](https://help.auraframes.com/hc/en-us/articles/360050180513-How-do-I-add-remove-albums-on-my-frame)
would expose future additions and needs its own decision. No community
frame login, automatic album sync or schedule change is involved here.

### Optional hardware address match

1. Confirm the frame in the app. Compare the
   [Wi-Fi MAC address](https://help.auraframes.com/hc/en-us/articles/360060198714-Where-to-find-my-Aura-frame-s-MAC-address)
   with the gateway privately. Aura's instructions for an existing frame
   can require Bluetooth and reconnecting to Wi-Fi. A name alone cannot
   confirm the model.
2. With separate approval, store `aura.json` on the Mac under
   `~/Library/Application Support/Inner Sanctum/` (directory `0700`,
   file `0600`). Use the confirmed address in lowercase with colons.
   This example is fictional:

   ```json
   { "mac": "02:00:00:00:00:aa", "access": "local" }
   ```

   `local` limits the panel to localhost. `both` includes private Tailscale
   HTTPS. Remembered browsers have the same access on their own origin.
   The ordinary device list retains its existing audience. The Mac compares
   the MAC field in memory and omits it from the response.
3. After an approved restart, verify **Matched by saved hardware address**
   on each permitted dashboard. Check that a missing address does not
   select another device by name. An unsafe or changed file suspends the
   match. To revert, restore the previous file state, lock open tabs and
   restart with approval. Starting without the file restores tentative
   name matching on both dashboards with Network Devices enabled.

## What already works in Inner Sanctum

The table maps each source to a possible Home Assistant integration.
Dashboard paths are authenticated, same-origin POSTs. Localhost and private
Tailscale HTTPS share the same Mac readers and paired remotes. Passkeys and
tab sessions are separate for each address. **Devices & plans** separates
configured sources from tentative matches in the last gateway check.
Those matches never supply command destinations.

| Source | Inner Sanctum endpoint and evidence | Home Assistant path |
| --- | --- | --- |
| [Airthings Wave Plus](airthings/README.md) | `/indoor-air` reads the last saved sample or seven days of local history. The Mac reads the confirmed monitor over Bluetooth every five minutes while awake. | [Airthings BLE](https://www.home-assistant.io/integrations/airthings_ble/) supports the model. Keep one collector in charge. Check active Bluetooth range and preserve the existing connectivity mode. SmartLink and continuous Bluetooth are mutually exclusive. |
| [Room presence](#room-presence) | `/room-presence` is an on-demand stream from two approved kits. | [ESPHome](https://www.home-assistant.io/integrations/esphome/) requires distinct internal names. Pair and verify each kit separately. |
| [Living room projector](projector/README.md) | `/projector` uses its own Android TV Remote pairing and Cast receiver. Keep input, picture, Ethernet wake and SimLake here. | [Android TV Remote](https://www.home-assistant.io/integrations/androidtv_remote/) for power, app and keys; [Google Cast](https://www.home-assistant.io/integrations/cast/) for available media state. Validate each feature individually. |
| [Homatics Dongle Q](projector/README.md#homatics-dongle-q) | `/homatics` uses a second pairing and receiver. Status can identify a foreground app. Open **Homatics Wi-Fi** for separate upload and download intervals. | Use separate Remote and Cast entities for the dongle. Netflix can appear as the active app even when playback commands and titles are unavailable. Keep the physical remote. |
| [Plex and DVR](#plex-and-dvr) | `/plex` reads a schedule summary on request. The paired remotes launch the app. | The optional [Movie Night blueprint](#movie-night-lighting) uses a Plex player and a dimmable light on the Green. |
| [HDHomeRun FLEX DUO](#hdhomerun-flex-duo) | `/hdhomerun` reads the confirmed unit directly. A confirmed station request uses `/homatics` or `/projector`. | [DLNA Digital Media Server](https://www.home-assistant.io/integrations/dlna_dms/) provides media browsing. Review the [community integration](https://github.com/uvjim/hass_hdhomerun) and its permissions separately. |
| [Aura Ink](#aura-ink) | `/network-devices` supplies the Wi-Fi report. `/check` confirms audience and source access for a browser-prepared JPEG. | No supported local frame controls have been verified. Keep settings in the Aura app. |
| [Oasis Side Table](oasis/README.md) | `/oasis` uses the owner-confirmed table’s LAN address for playback, queue, drawing, and lighting. The remote is available once the Mac binding is configured. | [Oasis Control](https://github.com/natekspencer/ha-oasis-control) supports HTTP, Bluetooth, and optional cloud access. Inner Sanctum’s direct connection does not require Home Assistant. |
| [Nest thermostat](nest/README.md#nest-thermostat) | `/nest` uses Google Device Access for the confirmed thermostat. It shows current climate and, if enabled, the device’s supported temperature, mode, Eco and fan controls. | [Google Nest](https://www.home-assistant.io/integrations/nest/) can use the approved Device Access project instead. |
| [Google Home speakers and displays](nest/README.md#google-home-speakers-and-displays) | `/google-home` reads or sets volume and mute over Cast for separately confirmed devices. | [Google Cast](https://www.home-assistant.io/integrations/cast/) supports speakers and displays. Review groups separately. |
| [Gateway](network-devices.mjs) | `/network-devices` reads the device list and optional WAN/LAN counters. Homatics traffic uses one connected Wi-Fi client. A shared Ethernet port cannot identify one device. | Preserve the gateway reader until equivalent per-client measurements are verified. [UPnP/IGD](https://www.home-assistant.io/integrations/upnp/) provides gateway statistics; these do not establish per-client support. |
| [Outdoor conditions](README.md#conditions-traffic-and-services) | `/weather` supplies regional station observations and forecasts. A station and an indoor monitor measure different environments. | Reuse Conditions unless a property-specific sensor adds coverage. Keep indoor data local. |

For Remote and Cast, match the `_androidtvremote2._tcp` and
`_googlecast._tcp` advertisements to the same physical unit. Remote uses
TCP 6466, pairing uses 6467 and these Cast receivers use 8009. The Mac
checks the paired Remote certificate and resolves the configured Cast
identity again. Record actual addresses, identifiers, keys and room labels
privately. Keep viewing activity out of the integration plan.

### Which endpoint supplies each reading?

These are the read operations behind the [house view](public/house.js).
The signed-in browser supplies a temporary grant to the [dashboard](server.mjs).
Keep that grant in the browser. A future Home Assistant collector should
use the equipment's own interface.

| Dashboard request | Equipment interface | How to interpret the result |
| --- | --- | --- |
| `/home-assistant` with `action: status` | Home Assistant's initial WebSocket greeting and optional Tailscale path check | Check time and Core version. Includes a fixed link address on localhost, a likely home connection or explicit confirmation. No entity data. |
| `/room-presence` with `action: watch` | ESPHome native API, hardware-checked on the Mac | Current state and sensor signal age for each kit. No saved history. |
| `/plex` with `action: schedule` | HTTPS `/identity` then `/media/subscriptions/scheduled` | Counts and up to five scheduled start times. No title or viewer fields. |
| `/hdhomerun` with `action: status` or `action: lineup` | `/discover.json` followed by [`/status.json`](https://github.com/uvjim/hass_hdhomerun/blob/main/custom_components/hdhomerun/pyhdhr/device.py) or [`/lineup.json`](https://info.hdhomerun.com/info/http_api#channel_list) | Check time and either tuner states with reception percentages or saved channel numbers, names and favorite flags. |
| `/indoor-air` with `view: latest`, or omit `view` for history | The [Mac reader](airthings/Reader.swift) reads Wave Plus Bluetooth service `b42e1c08-ade7-11e4-89d3-123b93f75cba`, characteristic `b42e2a68-ade7-11e4-89d3-123b93f75cba`. | The dashboard reads saved samples. `time` is the Mac read time; `checked` is the history query time. A missing measurement stays unknown. |
| `/homatics` or `/projector` with `action: status` | The selected unit's paired Android TV Remote service and its Cast receiver | Keep foreground app, Cast session and playback state separate. A powered receiver can be idle. |
| `/homatics` with `action: traffic` | One unique connected Wi-Fi client in the gateway's `/cgi-bin/lanstatistics.ha` | The gateway transmits downloads to the client and receives uploads from it. Subtract two valid samples. A first sample, changed identity, reset or long gap has no rate. |
| `/network-devices` with no action, `action: lan` or `action: internet` | Respectively `/cgi-bin/devices.ha`, `/cgi-bin/lanstatistics.ha` and `/cgi-bin/broadbandstatistics.ha` on the configured gateway | The inventory, local transfers and household internet usage answer different questions. Adding the counters together can double-count traffic. |

## What to check next

**Google Home:** the earlier Cast review saw two speakers, a Nest Hub
display and two groups. The [local volume panel](nest/README.md)
requires a confirmed binding for each speaker or display. Compare the
receiver in Google Home before changing volume.

Other leads need an owner or access decision. Gateway names can be old,
reused or chosen by anyone on the network. In **Other devices to check**
only names reported online contribute to the counts. The list omits
unrecognized devices and can change on refresh.

| Lead | Evidence to confirm | Boundary for a first review |
| --- | --- | --- |
| Google Home Mini or other Nest device | Match the Google Home app to a receiver and room. An unfamiliar Nest or Fuchsia name alone cannot identify the model. | Avoid counting an advertised speaker twice. |
| Nest Hello | Check doorbell model and owner account. [Google Nest](https://www.home-assistant.io/integrations/nest/) uses Google cloud services and a Device Access project. | Review doorbell events separately from images, video, audio and occupancy. |
| Nest Connect | Identify the bridge and what, if anything, it serves. | A network entry establishes neither a lock nor its state. Leave security controls in their own app. |
| Synology and NETGEAR | Confirm hardware and administrative role. [DSM](https://www.home-assistant.io/integrations/synology_dsm/) requires administrator rights; [NETGEAR](https://www.home-assistant.io/integrations/netgear/) support depends on the router. | Prefer existing health checks. Avoid granting admin access or reusing photo credentials. |
| Typhur air fryer | Check exact model and vendor-supported status access. | Leave operation, timers and heat on the appliance. |
| WeMo | Only historical offline records were found. Confirm the device is still in use and identify the load. | Revisit the [local integration](https://www.home-assistant.io/integrations/wemo/) only after confirmation. |

## Home network and TV control

For any new action, record which controller owns it, whether it works
offline, what access it needs and how to undo it. Keep administration
in the vendor's console until access and recovery have been verified.

| Goal | First view | Future controls to evaluate |
| --- | --- | --- |
| Home network | Internet and Wi-Fi health, router, switches, access points, connected devices and recent outages | Guest Wi-Fi, device access, address reservations, DNS, network isolation, firewall rules, firmware and recovery from a saved configuration. |
| TV and sound | Selected room, TV power, input, receiver and playback state | Power, input switching, volume, mute, play/pause, navigation and a preferred app or channel where supported. |

Power and volume can propagate through HDMI-CEC. Test waking from standby
separately, at a time when interrupting playback is acceptable.

Keep the first dashboard connection read-only. A later control service
would need separate, property-specific permissions. Confirm the target
and effect before a disruptive change. Preserve a way back in locally,
especially for settings that could cut off remote access or the archive.
Verify the result on the device, report uncertain state and never replay
an old command after reconnection. Switching properties or locking cancels
unsubmitted commands. Keep administrator credentials out of Inner Sanctum.

## Oasis side table

**Oasis side table:** one network name fits the `ST` plus nine digits
pattern in a [community example](https://github.com/wowthatisrandom/Oasis-Mini-HB#automatic-discovery).
This is tentative. The [Inner Sanctum remote](oasis/README.md) takes its
destination from a separate, owner-confirmed Mac binding. Start with a
read-only comparison in the official [Oasis Control app](https://app.grounded.so/).

## A small dashboard for the Green

Use the two private Home Hubs for the combined overview. The Mac already
has [short air history](airthings/README.md#compare-hours), room signals,
the reviewed floor plan and equipment controls. Use the Green's own
dashboard to check the entities actually paired there. It can show a
room's last reported state even when the Mac is asleep. Its data source
and freshness guarantees differ from the live Mac subscription.

The [two-room example](home-assistant-rooms.yaml) is a proposed dashboard
using native [Sections](https://www.home-assistant.io/dashboards/sections/)
and [Markdown](https://www.home-assistant.io/dashboards/markdown/). It
has no commands, helpers, installation steps or history queries. It uses
fictional names and entity IDs. For a separately approved trial:

1. Work in a new, private dashboard and retain the existing Overview. Use
   manual sections to keep unrelated devices and settings out. Remove the
   second section until a second kit has its own verified integration.
2. Check the MAC and area in ESPHome, then confirm the exact IDs, states
   and units in **Developer tools → States**. Replace each example list
   in the documented order. The template reads those IDs from the card's
   `config` variable. An older text entity reports `Someone` or `Nobody`;
   a binary entity reports `on` or `off`. A missing value stays unknown.
3. Test seated, moving, clear and unavailable examples. Suppress direction
   without active motion and verify the standard-mode switch. Do not infer
   an empty room from the movement score. A controller connection, a saved
   `Normal` message and a current radar health signal are distinct. Core's
   [ESPHome state handling](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/esphome/entry_data.py#L486-L506)
   can suppress identical messages. A state timestamp cannot reliably time
   the radar's heartbeat. The example labels the values as last reports.
4. Verify the intended audience, dashboard permissions, and existing
   Recorder and Activity behavior independently. A card cannot limit API
   access or change retention. Remove the trial dashboard to undo the UI
   change; leave the integrations and Overview in place.

### Community options worth testing

Start with native cards. Check the Green's
[Marketplace](https://www.home-assistant.io/integrations/marketplace/) and
the project's installation instructions for the exact version and support
status. Availability in a catalog does not establish compatibility. Custom
cards execute code in a signed-in frontend. Review the source, dependencies,
permissions, network access and removal procedure before any installation.
Test one change at a time in a separate dashboard, keep a working native
view, and remove unused resources after a trial.

| Need | Candidate | Decision |
| --- | --- | --- |
| Compact room status on a phone | [Mushroom](https://github.com/piitaya/lovelace-mushroom) | First optional trial. Test a Template card with visible unknown and unavailable states against the native Markdown cards. Keep all actions disabled. |
| Detailed indoor trends | [ApexCharts Card](https://github.com/RomRider/apexcharts-card) | Useful only with an approved air history in Green. Set `fill_raw: 'null'`, `group_by.fill: 'null'` and `extend_to: false` where applicable. Test deliberate gaps with the actual source. Grouping cannot recover skipped measurements or turn event history into a regular sample series. |
| Small trend lines | [Mini Graph Card](https://github.com/kalkih/mini-graph-card) | Consider for one compact air trend if missing samples and the time window remain apparent. Keep the full chart available for evidence. |
| Room graphics | [Picture elements](https://www.home-assistant.io/dashboards/picture-elements/) or [ha-floorplan](https://github.com/ExperienceLovelace/ha-floorplan) | The private plan already works on both Home Hubs. A Green copy would require separately approved image storage and access. Avoid publishing a floor plan under `/local/`. |
| Room pop-ups | [Bubble Card](https://github.com/Clooos/Bubble-Card) | Defer until multiple rooms need extra controls. Keep room status and failures visible without a gesture. |

For a first equipment pilot, check **Google Cast** against one verified
speaker in its assigned area, with only availability and volume displayed.
Keep playback details and control actions out. A Green air pilot would
first require an active Bluetooth path in range, an explicit collector
choice and a retention decision. Avoid parallel polling and changes to
SmartLink. Keep room presence out of trend cards and occupancy histories.

## Future sensor summaries

Start with one low-risk measurement and an availability check at one
approved property. Home and Cabin would have separate access decisions,
room lists and reporting intervals. These examples are hypothetical:

| Summary | Room detail |
| --- | --- |
| Temperature below the chosen range | Show the value, unit, source and age. Check for gaps in Home Assistant's history view. |
| One check overdue | Show the expected interval and last reliable report. Distinguish a missing reading from an unreachable hub. |
| Battery low | Identify the affected device and when the level was reported. |

The room list could work on its own and later share a selection with a
[3D view](../docs/3d-home.md). Keep leak, freeze and other safety alerts
on independent, tested paths that work with the dashboard closed.

## Local operation

Home Assistant OS supports a dedicated computer or a virtual machine
and includes managed apps. Home Assistant Container requires the operator
to manage updates and companion services separately.[^hosting] The Green
already provides a dedicated host for the house. Before a system upgrade,
make a full backup and verify that the recovery material is available.

Before choosing equipment, check what an existing controller can report
locally, how often it updates and what happens during an internet outage.
The integration's IoT class describes local or cloud communication and
push or polling. Even a local integration may use the cloud for setup or
fallback.[^connectivity] Review history retention and keep an encrypted
backup off the host with its recovery kit stored separately.[^backups]

## Before adding sensor readings

1. **Start with a private link.** Open Home Assistant under its own
   sign-in. The built-in Users group can control entities; the Read only
   group can read all entities. Group permissions combine.[^permissions]
   Hiding a dashboard card cannot restrict API access.
2. **Add inline readings only if access can be limited.** A small service
   at the property could read a fixed set of entities using the REST API's
   `GET /api/states/{entity_id}`.[^rest] Give Inner Sanctum access only
   to the approved summary over a private, authenticated connection.
   Stay with the link unless tests confirm that Inner Sanctum cannot
   read other entities or make any writes.
3. **Keep room assignments explicit.** Home Assistant groups devices and
   entities into areas and areas into floors.[^rooms] Map approved areas
   separately for each property. Never match rooms across sites by name.
   Return only the property, room, metric, value, unit, source, times
   and status. Exclude cameras, microphones, presence and security systems
   from any general entity reader. The separately approved [two-kit view](#room-presence)
   reads only those kits directly.
4. **Refresh on demand.** Fetch when the signed-in view opens or someone
   requests an update. Clear readings and discard late responses on lock,
   revocation or property change. Keep household data out of public pages,
   Git, browser URLs, logs, Chat, search, OKF and analytics.

## How fresh is a reading?

Show when the viewer checked the hub separately from when the sensor
measured the value. Home Assistant's `last_changed` tracks state changes;
`last_updated` includes attribute changes. `last_reported` records when
the integration wrote the state, even if unchanged. Some integrations
skip repeated values.[^states] If the measurement time is uncertain, say
“Hub checked just now · last measurement unknown.”

Only flag a reading as overdue when the source has a known reporting
interval. Keep `unknown`, `unavailable`, missing and denied readings
distinct. Never substitute zero or show an all-clear on partial data.

**Sensor rehearsal:** use fictional data to test a stale reading, a lost
connection to one property and a lock during refresh. Check that the
other property still works and that no private data remains after lock.
Any live trial needs separate approval of the target, action, verification
and rollback. To end a trial, disconnect, revoke access and verify the
summary disappears. Device controls and automations are outside this trial.

[^hosting]: Home Assistant, [How Home Assistant runs](https://www.home-assistant.io/installation/how-home-assistant-runs/).
[^connectivity]: Home Assistant, [IoT class](https://www.home-assistant.io/docs/configuration/iot-class/).
[^backups]: Home Assistant, [Backups](https://www.home-assistant.io/common-tasks/general/backups/).
[^permissions]: Home Assistant, [Permissions](https://contributors.home-assistant.io/core/internals/permissions/).
[^rest]: Home Assistant, [REST API](https://contributors.home-assistant.io/core/internals/rest-api/).
[^websocket]: Home Assistant, [WebSocket API authentication](https://contributors.home-assistant.io/core/internals/websocket-api/#authentication).
[^rooms]: Home Assistant, [Grouping your assets](https://www.home-assistant.io/docs/organizing/).
[^states]: Home Assistant, [State and state object](https://www.home-assistant.io/docs/configuration/state_object/).
