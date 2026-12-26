---
type: Reference
title: 3D home model
description: Exploring the private house exterior and main floor, reading the plan and switching to the separate cabin study.
tags: [home-hub, 3d, home, cabin, accessibility]
sources:
  - resource: Owner's design brief and SimLake reference guidance, 2026-12-23
  - resource: SimLake v19 common visitor exterior, verified against the distribution manifest on 2026-12-23
  - resource: /workspace/server.mjs
  - resource: /workspace/house-study.mjs
  - resource: /workspace/public/home.js
  - resource: /workspace/public/house-model.js
  - resource: /workspace/public/house-scene.js
  - resource: /workspace/workspace.test.mjs
  - resource: /workspace/home-assistant.md
  - id: dragging
    resource: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
generated: { by: openai/gpt-6.3-astra, at: "2026-12-26" }
---

# 3D home model

Choose **Home Hub → Home → Explore in 3D** or look for **Home · Explore
in 3D** in the Orb. This feature requires a dashboard release that includes
the viewer and a complete, reviewed study on the Mac. Updating the source
or installing artwork alone leaves the running release unchanged.

## Explore the house

- **Exterior** opens at the street. Turn the house to see the sides and
  back. The dashboard presents the house on a small base. The editable
  study also includes the broader site.
- **Main floor** cuts the walls low so you can see how the rooms connect.
  Choose a number, a floor area or a name in **Rooms**. In 3D the camera
  centers on the room and highlights its floor. Choose **Full walls** to
  check an opening or **All rooms** to see the whole floor again.
- **Plan** looks down with the street at the bottom. It keeps the selected
  room. **Dimensions** replaces the numbers with measurement lines. Gold
  marks a calculated opening. Expand **Measurements** for the same values
  with a description of each span, including the calculated one.

Only the main floor has owner measurements. They are approximate. The
study reconciles them with photographs and an earlier exterior estimate.
Wall thicknesses, heights, secondary openings and fittings still need
checking. A hatch marks an unresolved area. The plan is for orientation;
verify dimensions on site before ordering materials or doing work.

Drag to turn, switch to **Pan mode** to move across a view, and pinch or
scroll to zoom. Plan always pans. The arrow buttons, zoom buttons and
**Reset** work without dragging.[^dragging] With the canvas focused, use
the arrow keys, `+`, `−` and `Home`. The room list works by keyboard.
When WebGL 2 is unavailable or the graphics context is lost, stills
retain the room numbers, descriptions and plan dimensions.

Selecting a room only changes the study. **Devices & plans** returns to
the [house overview](home-design.md#home-hub); with no configured devices,
choose **View plans**. The study has no sensor assignments or commands.

## Explore the cabin

**Cabin → Explore** offers **Angled** and **Top down** views of the
exterior, upper level and lower level. Adjust **Exterior opacity** to
overlay the shell, initially at 18%. The two sections illustrate the
footprint. Cabin room boundaries are unverified.

The cabin was isolated offline from the SimLake v19 common visitor model,
retaining the roof, windows, walkout, deck and steps. The administrator
edition, private collections, terrain and seasonal scenery are excluded.
**Open SimLake** takes members to its own sign-in.

## Storage and access

Keep the [private files](../workspace/README.md#home-hub) outside Git.
At startup the [house loader](../workspace/house-study.mjs) checks owner
access, file type, size and SHA-256 for the cover, three stills, guide and
two compressed models. The [server](../workspace/server.mjs) checks the six
cabin images separately. A missing or changed file disables its study
without affecting the other property or the house controls.

After sign-in the house card uses a cover. Opening the viewer requests
the guide, then the current model or still. The browser loads Three.js
locally on demand. Interior views share a single model. Each preview
requires an active tab grant and uses `no-store`. The route accepts fixed
asset IDs. It does not serve the original worksheet, photographs, editable
files or research archive.

Closing the viewer, changing properties or locking cancels pending reads,
clears room information and releases the scene. Lock also revokes the
tab’s preview URLs. Test the viewer with the synthetic study in the
[workspace tests](../workspace/workspace.test.mjs), including the
graphics-disabled path. Review revisions of all seven house files together
before changing their digests. A live deployment needs separate approval.

[^dragging]: W3C, [Understanding WCAG 2.2: Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
