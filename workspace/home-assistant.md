---
type: Reference
title: Home Assistant
description: How to connect Home Hub to a Home Assistant Green, check its Core version and keep existing house readings and remotes separate.
tags: [integration, home-assistant, home-hub, airthings, networking, tv, planning, privacy]
sources:
  - resource: /docs/home-design.md
  - resource: /workspace/public/house.js
  - resource: /workspace/home-assistant.mjs
  - resource: /workspace/hdhomerun.mjs
  - resource: /workspace/public/hdhomerun.js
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
generated: { by: openai/gpt-6.3-astra-fast, at: "2026-12-25" }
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
  Only choose **I’m on home Wi-Fi · Show links** when the browsing device
  is on the Green's trusted home network. The Mac rechecks the controller
  and reveals the same links for two minutes. Refreshing, switching to
  Cabin, hiding the tab or locking clears that choice. It is never saved.

The links use plain HTTP directly from the browser. Tailscale access to
Inner Sanctum does not route these links through the Mac or verify which
Wi-Fi network the browser is using. On another network the same local
name could lead to someone else's controller.

The [reader](home-assistant.mjs) checks once when the house view becomes
visible, on refresh and on home Wi-Fi confirmation. The signed-in
`/home-assistant` POST takes the tab grant and `action: status`. Only
private HTTPS accepts the optional `homeWifi: true`, which requests
the fixed browser address for that response. The Mac connects to `/api/websocket` on
port 8123, reads the initial `auth_required` message and closes before
login.[^websocket] It uses a five-second deadline, a 1 KiB message limit
and no redirects. It never reads the Keychain password, uses a Home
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
   Home Assistant and verify the three links. On private HTTPS, confirm
   they appear only after home Wi-Fi confirmation. Switching properties
   or locking must clear the result. An unauthenticated POST must return
   403. No Home Assistant settings need to change.
4. The reader stops accepting checks if the file changes or disappears.
   A missing, unsafe or invalid file at startup disables the card. To
   disconnect, remove the binding, lock open tabs and restart the workspace.
   Confirm the card is absent after unlock. Restore the previous release
   and binding for rollback. Keep the Green and existing remotes running.

### Try a second mmWave sensor

For the [Seeed MR24HPC1 kit](https://wiki.seeedstudio.com/mmwave_human_detection_kit/),
use a steady 5 V/1 A USB supply and a USB-C plug at the sensor. A USB-A
port on another device can supply power if it meets that rating and stays
on in standby. The kit uses 2.4 GHz Wi-Fi on the Green's LAN. A USB data
connection to the controller is unnecessary.

Try a desk chair or sofa in a different room from the first sensor.
Aim across the seating area at seated chest height. Keep the two radars
apart and avoid moving curtains, fans and reflective surfaces.
See [placement guidance](https://wiki.seeedstudio.com/mmwave_radar_Intro/).
After a separately approved pairing, compare both sensors in **ESPHome**:
walk in, sit still, leave, then walk past the doorway. Check that the room
clears and that passing traffic does not trigger it. Keep presence data
in Home Assistant. A sensor losing power cannot confirm an empty room.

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
- **Show channels** reads the saved lineup. Filter by number or station
  name in the tab. A saved channel may be off the air. **Hide channels**
  or **Refresh** clears the list and filter. Close the panel, hide the tab,
  switch to Cabin or lock to cancel pending requests and clear the panel.
- The [Mac reader](hdhomerun.mjs) never scans, tunes, opens stream URLs
  or changes recordings, favorites or firmware. It discards device tokens,
  current channel details and viewer addresses. The panel keeps no history.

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

   `local` limits access to localhost. `both` also allows the private
   Tailscale dashboard, including remembered browsers. Keep the binding
   outside Git. No tuner password or Home Assistant account is required.
3. After an approved [dashboard release](README.md#persistent-access-on-the-host-mac),
   verify the intended dashboards show two tuners. Open the lineup, check
   the filter and close it. Verify locked requests return 403. To check
   reception, use **Refresh** while another app is already using a tuner.
4. If verification fails, check power, Ethernet, Bonjour and the saved
   address before changing anything. Changed, missing or unsafe bindings
   stop reads. To disconnect, remove only `hdhomerun.json`, lock open tabs
   and restart the dashboard with approval. For rollback, restore the
   prior dashboard release and binding state. Verify the Green separately.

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
| [Living room projector](projector/README.md) | `/projector` uses its own Android TV Remote pairing and Cast receiver. Keep input, picture, Ethernet wake and SimLake here. | [Android TV Remote](https://www.home-assistant.io/integrations/androidtv_remote/) for power, app and keys; [Google Cast](https://www.home-assistant.io/integrations/cast/) for available media state. Validate each feature individually. |
| [Homatics Dongle Q](projector/README.md#homatics-dongle-q) | `/homatics` uses a second pairing and receiver. Status can identify a foreground app. Open **Homatics Wi-Fi** for separate upload and download intervals. | Use separate Remote and Cast entities for the dongle. Netflix can appear as the active app even when playback commands and titles are unavailable. Keep the physical remote. |
| [HDHomeRun FLEX DUO](#hdhomerun-flex-duo) | `/hdhomerun` reads the confirmed unit directly. The lineup loads only on request. | [DLNA Digital Media Server](https://www.home-assistant.io/integrations/dlna_dms/) provides media browsing. For future tuner automations, review the [community integration](https://github.com/uvjim/hass_hdhomerun) and its permissions separately. |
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
| `/home-assistant` with `action: status` | Home Assistant's initial WebSocket greeting | Check time and Core version. Includes a fixed address for links on localhost or after home Wi-Fi confirmation. No entity data. |
| `/hdhomerun` with `action: status` or `action: lineup` | `/discover.json` followed by [`/status.json`](https://github.com/uvjim/hass_hdhomerun/blob/main/custom_components/hdhomerun/pyhdhr/device.py) or [`/lineup.json`](https://info.hdhomerun.com/info/http_api#channel_list) | Check time and either tuner states with reception percentages or saved channel numbers and station names. |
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

## Aura frame and Oasis side table

**Aura frame:** a possible name match supports a network check only.
Confirm the model in Aura. No supported local status interface has been
verified. Keep photos, thumbnails, albums, schedules and sharing permissions
in the vendor app.

**Oasis side table:** one network name fits the `ST` plus nine digits
pattern in a [community example](https://github.com/wowthatisrandom/Oasis-Mini-HB#automatic-discovery).
This is tentative. The [Inner Sanctum remote](oasis/README.md) takes its
destination from a separate, owner-confirmed Mac binding. Start with a
read-only comparison in the official [Oasis Control app](https://app.grounded.so/).

## What someone could see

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
   and status. Exclude cameras, microphones, presence and security systems.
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
