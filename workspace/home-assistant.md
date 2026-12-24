---
type: Reference
title: Home Assistant
description: Home Hub plans for room readings, network management, TV control and possible support for the Aura frame and Oasis side table.
tags: [integration, home-assistant, home-hub, networking, tv, planning, privacy]
sources:
  - resource: /docs/home-design.md
  - id: network
    resource: https://www.home-assistant.io/integrations/unifi/
  - id: media
    resource: https://www.home-assistant.io/integrations/media_player/
  - id: remote
    resource: https://www.home-assistant.io/integrations/remote/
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
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Home Assistant

**Future project · December 23, 2026.** The [Home redesign](../docs/home-design.md)
shows a building study and plans. Home Assistant has no installation or
connection here. The owner wants room status, full control of the home
network and a TV remote in Home Hub. Equipment and support at each
property are unknown. No discovery, pairing or device access is planned
as part of the redesign.

## Home network and TV control

Keep **Home** and **Cabin** separate. Choose a property before a device.
First identify the equipment and its supported local controls with the
owner. For each action, record which controller owns it, whether it works
offline, what access it needs and how to undo it. A vendor's own console
can handle administration that Home Assistant cannot safely provide.

| Goal | First view | Future controls to evaluate |
| --- | --- | --- |
| Home network | Internet and Wi-Fi health, router, switches, access points, connected devices and recent outages | Guest Wi-Fi, device access, address reservations, DNS, network isolation, firewall rules, firmware and recovery from a saved configuration. |
| TV and sound | Selected room, TV power, input, receiver and playback state | Power, input switching, volume, mute, play/pause, navigation and a preferred app or channel where supported. |

For example, Home Assistant's UniFi integration documents selected network
controls.[^network] No vendor has been selected. For TV, check which
actions the actual integration exposes through media player and remote
entities.[^media][^remote] A streaming box, receiver and display may each
control a different function. Test waking from standby separately. Keep
the physical remote usable and viewing history private.

Keep the first dashboard connection read-only. A later control service
would need separate, property-specific permissions. Confirm the target
and effect before a disruptive change. Preserve a way back in locally,
especially for settings that could cut off remote access or the archive.
Verify the result on the device, report uncertain state and never replay
an old command after reconnection. Switching properties or locking cancels
unsubmitted commands. Keep administrator credentials out of Inner Sanctum.

## Aura frame and Oasis side table

The owner wants both devices in Home Hub. Confirm the exact model, setup
and location of each device with the owner. Check Home Assistant support:
which features work locally, which require cloud access and what data
would leave the property? Get explicit consent before linking an account
or using a cloud service.

Start with read-only status if available. Keep photos, thumbnails, album
details and sharing permissions out of Home Hub. Consider optional controls
such as putting the frame to sleep or dimming the table lights only if
supported and separately approved. Leave any motion controls to the
person at the table.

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

[^network]: Home Assistant, [UniFi Network](https://www.home-assistant.io/integrations/unifi/).
[^media]: Home Assistant, [Media player](https://www.home-assistant.io/integrations/media_player/).
[^remote]: Home Assistant, [Remote](https://www.home-assistant.io/integrations/remote/).
[^hosting]: Home Assistant, [How Home Assistant runs](https://www.home-assistant.io/installation/how-home-assistant-runs/).
[^connectivity]: Home Assistant, [IoT class](https://www.home-assistant.io/docs/configuration/iot-class/).
[^backups]: Home Assistant, [Backups](https://www.home-assistant.io/common-tasks/general/backups/).
[^permissions]: Home Assistant, [Permissions](https://contributors.home-assistant.io/core/internals/permissions/).
[^rest]: Home Assistant, [REST API](https://contributors.home-assistant.io/core/internals/rest-api/).
[^rooms]: Home Assistant, [Grouping your assets](https://www.home-assistant.io/docs/organizing/).
[^states]: Home Assistant, [State and state object](https://www.home-assistant.io/docs/configuration/state_object/).
