---
type: Reference
title: Home Assistant
description: Current house readings and remotes, possible local integrations and access decisions for a future Home Assistant trial.
tags: [integration, home-assistant, home-hub, airthings, networking, tv, planning, privacy]
sources:
  - resource: /docs/home-design.md
  - resource: /workspace/public/house.js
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
  - id: backups
    resource: https://www.home-assistant.io/common-tasks/general/backups/
generated: { by: openai/gpt-6.3-astra-fast, at: "2026-12-25" }
---

# Home Assistant

**House review · December 25, 2026.** Inner Sanctum connects directly to
the house equipment below. Home Assistant remains a future project.
Cabin equipment will have its own review. For the current device list,
unlock [Home Hub on the Mac](http://localhost:8765/#house) or open `/#house`
on the private Tailscale dashboard. Choose **Devices & plans**.
That view separates configured sources from possible
matches in the last gateway check. It never sends commands to a match.

## What already works in Inner Sanctum

The table maps each source to a possible Home Assistant integration.
Dashboard paths are authenticated, same-origin POSTs. Localhost and private
Tailscale HTTPS share the same Mac readers and paired remotes. Passkeys and
tab sessions are separate for each address. A Home Assistant installation
would need its own approved identities and connections.

| Source | Inner Sanctum endpoint and evidence | Home Assistant path |
| --- | --- | --- |
| [Airthings Wave Plus](airthings/README.md) | `/indoor-air` reads the last saved sample or seven days of local history. The Mac reads the confirmed monitor over Bluetooth every five minutes while awake. | [Airthings BLE](https://www.home-assistant.io/integrations/airthings_ble/) supports the model. Keep one collector in charge. Check active Bluetooth range and preserve the existing connectivity mode. SmartLink and continuous Bluetooth are mutually exclusive. |
| [Living room projector](projector/README.md) | `/projector` uses its own Android TV Remote pairing and Cast receiver. Keep input, picture, Ethernet wake and SimLake here. | [Android TV Remote](https://www.home-assistant.io/integrations/androidtv_remote/) for power, app and keys; [Google Cast](https://www.home-assistant.io/integrations/cast/) for available media state. Validate each feature individually. |
| [Homatics Dongle Q](projector/README.md#homatics-dongle-q) | `/homatics` uses a second pairing and receiver. Status can identify a foreground app. Open **Homatics Wi-Fi** for separate upload and download intervals. | Use separate Remote and Cast entities for the dongle. Netflix can appear as the active app even when playback commands and titles are unavailable. Keep the physical remote. |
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
| `/indoor-air` with `view: latest`, or omit `view` for history | The [Mac reader](airthings/Reader.swift) reads Wave Plus Bluetooth service `b42e1c08-ade7-11e4-89d3-123b93f75cba`, characteristic `b42e2a68-ade7-11e4-89d3-123b93f75cba`. | The dashboard reads saved samples. `time` is the Mac read time; `checked` is the history query time. A missing measurement stays unknown. |
| `/homatics` or `/projector` with `action: status` | The selected unit's paired Android TV Remote service and its Cast receiver | Keep foreground app, Cast session and playback state separate. A powered receiver can be idle. |
| `/homatics` with `action: traffic` | One unique connected Wi-Fi client in the gateway's `/cgi-bin/lanstatistics.ha` | The gateway transmits downloads to the client and receives uploads from it. Subtract two valid samples. A first sample, changed identity, reset or long gap has no rate. |
| `/network-devices` with no action, `action: lan` or `action: internet` | Respectively `/cgi-bin/devices.ha`, `/cgi-bin/lanstatistics.ha` and `/cgi-bin/broadbandstatistics.ha` on the configured gateway | The inventory, local transfers and household internet usage answer different questions. Adding the counters together can double-count traffic. |

## What to check next

**Google Home:** the earlier Cast review saw two speakers, a Nest Hub
display and two groups. The [local volume panel](nest/README.md)
requires a confirmed binding for each speaker or display. Compare the
receiver in Google Home before changing volume.

**Second choice: HDHomeRun.** A gateway name suggests a network tuner.
The following paths come from documentation. They have yet to be verified
on the house unit. First match the physical label to the intended device.

- The [vendor's `GET /discover.json`](https://info.hdhomerun.com/info/http_api#discover)
  reports the model and tuner count. Discard the raw response, which can
  contain `DeviceAuth`. Keep identifiers and returned URLs private.
- The [community integration](https://github.com/uvjim/hass_hdhomerun)
  uses [the unit's `/status.json`](https://github.com/uvjim/hass_hdhomerun/blob/main/custom_components/hdhomerun/pyhdhr/device.py)
  on supported models. The vendor also documents
  [`get /tuner<n>/status`](https://info.hdhomerun.com/info/hdhomerun_config#checking_the_signal_strength)
  through its configuration utility. Check signal quality only when a
  tuner is already in use. The utility's `bps` is the raw channel rate.
- For a first view, show availability, tuner count and signal quality.
  Omit channel names and viewer addresses. Avoid scans, tuning and
  streaming: opening a channel URL can take a tuner away from someone.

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
to manage updates and companion services separately.[^hosting] A Mac
virtual machine could suit a trial. Prefer a dedicated, always-on host
at each participating property if monitoring needs to survive Mac sleep,
restarts or loss of the link between properties.

Before choosing equipment, check what an existing controller can report
locally, how often it updates and what happens during an internet outage.
The integration's IoT class describes local or cloud communication and
push or polling. Even a local integration may use the cloud for setup or
fallback.[^connectivity] Review history retention and keep an encrypted
backup off the host with its recovery kit stored separately.[^backups]

## Proposed read-only access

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

**First rehearsal:** use fictional data to test a stale reading, a lost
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
[^rooms]: Home Assistant, [Grouping your assets](https://www.home-assistant.io/docs/organizing/).
[^states]: Home Assistant, [State and state object](https://www.home-assistant.io/docs/configuration/state_object/).
