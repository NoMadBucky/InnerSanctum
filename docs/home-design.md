---
type: Reference
title: Designing Home
description: A place to start the day, move between projects and return to the house or cabin.
tags: [workspace, design, home-hub, planning, accessibility]
sources:
  - resource: /workspace/public/home.js
  - resource: /workspace/public/home.css
  - resource: /workspace/public/photo-sample.js
  - resource: /workspace/public/photo-sample.css
  - resource: /workspace/public/feeds.js
  - resource: /workspace/public/reading.js
  - resource: /workspace/workspace.test.mjs
  - id: dialog
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
  - id: motion
    resource: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
  - id: carousel
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/carousel/
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Designing Home

**Approved design · December 23, 2026.** Home opens in **Daily** so you
can see your priorities, next appointment and current projects together.
Choose **Gallery** to browse by sight or **Agenda** to put commitments
first. A busy calendar never changes the layout automatically.

## Three ways to arrange the same material

| Layout | Desktop | Phone | Where it earns its space |
| --- | --- | --- | --- |
| Daily | At 1340 CSS pixels and above: the building, highlighted tasks and calendar across the top. Recent photos and project posters share the second row. | Building, priorities, planning shortcuts, photos, calendar, posters. | Start the day with the next commitment and a choice of projects. The initial layout in each tab. |
| Gallery | The building and recent photos lead. A full-width poster shelf follows. | Building, photos and posters come before the lists. | Choose by sight. Upcoming commitments are farther down. |
| Agenda | Highlighted tasks beside the calendar, followed by planning, the building, photos and posters. | Priorities first, then events and planning. | Check deadlines and appointments quickly, even on a small screen. |

On narrower desktops Daily pairs the building with tasks, then photos
with the calendar. The sections move in the document so keyboard order
follows the layout. Empty sections give back their space. Changing layout
reuses the signed-in views and leaves the saved plans and highlights alone.

The desktop header offers a layout switcher. From any page, open the
Palantir and choose a layout, or type its name and press Enter. Your
choice stays in this tab as you browse or resize the window. New tabs,
reloads and fresh unlocks start in Daily, even with a remembered sign-in.
On small phones the cube beside Connections opens Containers, leaving
the six main destinations together in one row.

Use the shelf arrows or swipe to browse projects.[^carousel] A poster
opens the project; its count opens **Media assets** or **Project files**.
**Updates** shows dated registry observations, newest first. Selecting
Gallery returns the shelf to posters. **Projects** keeps the complete
grid and searchable briefs together. A brief can
describe a proposal without adding a site, a deadline or access for Chat.

**Photos · Sample** opens a [working example](../workspace/README.md#try-the-photos-sample)
of the [global library](../workspace/global-photos.md#everyday-use).
With DSM configured, the card still shows only Synology counts and recent
captures; its sample link opens the separate trial. With no DSM root, a
sample landscape occupies that space. The Gallery layout and project
Media assets browser retain their own navigation.

## A purpose for the Palantir

Choose the centered emerald globe after sign-in, or press **⌘ K** or
**Ctrl K**, to open a still map. The sunset returns home. Eleven project
posters and Home Hub form the ring. The list offers the same destinations
by name. Type to find a place, section, guide, brief or active interest.
Interests appear by name, even beyond Home's first four highlights.
Selecting one focuses it in **Areas**. Enter opens the first match.
Down and Up move through results; Escape closes the dialog
and restores focus.[^dialog] Choose a layout here for the current tab.

The public 30-second loop uses the sunset and twelve smaller marbles.
Playback controls stay independent of navigation. Reduce Motion starts
with the still emblem and removes the extra transitions.[^motion]

## A place, even before the sensors

Home shows a single isolated view of the cabin. **Explore** opens
the [architectural study](3d-home.md): choose a viewing angle and
level, then fade the shell to locate the footprint. The house has
its own label and **Model pending** state. Room models, sensor readings,
network administration and TV controls remain [future work](../workspace/home-assistant.md).

## Reading the day

The start time has its own column. The date and end time follow the event
name. **Overlapping times** flags intersecting timed events. It says nothing
about who needs to attend. All-day entries, reminders with no duration
and appointments that touch at their endpoints are excluded. Home checks
the full list of loaded events for overlaps, even when only the first five
are visible. It updates the labels locally as events end.

**My interests** filters the current publisher selection or Hacker News
in the browser. A headline can match several active interests. Pausing
one removes its matches from Home. Original Hacker News ranks survive
filtering and missing stories. No private phrase goes to a publisher.

## What to review

1. At an ordinary desk and on a phone, find the first priority, the next
   event, a recent photo and a project. Repeat with long titles, no stars
   and a missing provider. Note any place where content jumps or gets lost.
2. Try the map with touch, keyboard and Reduce Motion. Search for Agenda
   from a project, return to Gallery from Updates and check that a second
   tab opens in Daily. Does Escape return you to your work?
3. Compare the angled and top-down views with the source silhouette.
   Can you identify the deck and walkout with the exterior faded?
4. Lock from another tab. Check that the title, snapshots and private
   entries disappear. No invitation, household location, sensor state or
   model belongs in the public page or an external preview service.

[^carousel]: W3C, [Carousel pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/).
[^dialog]: W3C, [Modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
[^motion]: MDN, [Reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
