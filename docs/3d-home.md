---
type: Reference
title: 3D home model
description: An isolated architectural study of the cabin, a separate house and options for future room navigation.
tags: [home-hub, 3d, home, cabin, planning, accessibility]
sources:
  - resource: Owner's design brief and SimLake reference guidance, 2026-12-23
  - resource: SimLake v19 common visitor exterior, verified against the distribution manifest on 2026-12-23
  - resource: /workspace/server.mjs
  - resource: /workspace/public/home.js
  - resource: /workspace/home-assistant.md
  - id: picture-elements
    resource: https://www.home-assistant.io/dashboards/picture-elements/
  - id: dragging
    resource: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# 3D home model

**Room modeling is on hold.** The [Home redesign](home-design.md) includes
a private study of the existing cabin. The house is a separate property
with no model yet. The [house overview](home-design.md#home-hub) works
independently of the architectural viewer.

## Initial redesign · source only

1. **Cabin** shows one angled exterior. The building was isolated offline
   from the SimLake v19 common visitor model, retaining its silhouette,
   roof, windows, walkout, deck and steps. The administrator edition,
   private collections, surrounding terrain and seasonal scenery are
   excluded. **Open SimLake** takes members to its own sign-in.
2. **Explore** offers **Angled** and **Top down** projections of the
   exterior, upper level and lower level. The two levels are illustrative
   sections. The source has solid wall volumes and no verified room
   boundaries. Use **Exterior opacity** to overlay the aligned shell,
   initially at 18%. The views cannot supply construction measurements.
3. **Home** shows the separate private label. Changing properties resets
   the view and clears the previous building and member shortcut. Use
   **Devices & plans** on the paired Mac or **View plans** elsewhere.

The [server](../workspace/server.mjs) checks all six 1920 × 1440
transparent WebPs against reviewed digests. If any is missing or changed,
the complete study stays unavailable. Keep the metadata-free renders,
source model and house label outside Git. Only signed-in requests can
retrieve the renders. [Storage and access](../workspace/README.md#home-hub)
describe what is on the Mac. Locking the workspace revokes preview URLs.

## Future room views to compare

Before adding interiors, obtain a verified plan and separate approval for
each property. Compare these options using the same room names and data.

1. **Room list.** Choose a property, then a room, with an optional floor
   filter. On a phone, open details in a sheet and preserve the list
   position when it closes.
2. **Illustrated cutaway.** Show rooms together so someone can see which
   rooms adjoin one another. A labeled 2D view could use the same idea as
   Home Assistant's picture elements card, which places text and icons on
   an image.[^picture-elements]
3. **Interactive 3D.** If it helps people orient themselves across floors,
   let them open a scene on demand, isolate a floor and reset the view.
   Offer buttons for changing viewpoints without dragging.[^dragging]

A list row and its marker should open the same read-only detail. Show
the room even without sensors. If [Home Assistant](../workspace/home-assistant.md)
is approved later, include the reading, unit, source and age or explain
what is missing. Selecting a room must never operate a device.

Keep private room mappings separate for each property. Load only the
authorized view after sign-in. On lock or a property switch, clear the
selection, scene and readings and discard late responses.

**First design test:** use fictional rooms with the same name at both
properties. Find a stale reading, switch properties and return to the
overview. Compare task time, wrong selections and load times across views.
Keep the list fully usable by keyboard and screen reader, with reduced
motion and with graphics disabled.

[^picture-elements]: Home Assistant, [Picture elements card](https://www.home-assistant.io/dashboards/picture-elements/).
[^dragging]: W3C, [Understanding WCAG 2.2: Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
