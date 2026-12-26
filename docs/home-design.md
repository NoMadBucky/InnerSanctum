---
type: Reference
title: Designing Home
description: A place to start the day, move between projects and return to the house or cabin.
tags: [workspace, design, home-hub, planning, accessibility]
sources:
  - resource: /workspace/public/index.html
  - resource: /workspace/public/app.js
  - resource: /workspace/public/home.js
  - resource: /workspace/public/daybook.js
  - resource: /workspace/public/planning.js
  - resource: /workspace/public/quick-notes.js
  - resource: /workspace/public/photo-review.js
  - resource: /workspace/public/finance.js
  - resource: /workspace/public/house.js
  - resource: /workspace/public/aura.js
  - resource: /workspace/public/house-model.js
  - resource: /workspace/public/airthings.js
  - resource: /workspace/public/projector.js
  - resource: /workspace/public/lake.js
  - resource: /workspace/public/explore.js
  - resource: /workspace/public/universe.js
  - resource: /workspace/public/home.css
  - resource: /workspace/public/photo-sample.js
  - resource: /workspace/public/photo-sample.css
  - resource: /workspace/public/feeds.js
  - resource: /workspace/public/reading.js
  - resource: /workspace/bluesky.mjs
  - resource: /workspace/reading.mjs
  - resource: /workspace/trending.mjs
  - resource: /workspace/server.mjs
  - resource: /workspace/mailbox.mjs
  - resource: /workspace/mailbox.py
  - resource: /workspace/workspace.test.mjs
  - resource: /workspace/mailbox.test.mjs
  - id: dialog
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
  - id: motion
    resource: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
  - id: carousel
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/carousel/
generated: { by: openai/gpt-6.3-astra, at: "2026-12-26" }
---

# Designing Home

**Layouts approved December 23, 2026.** Home opens in **Daily** so you
can see your priorities, next appointment and current projects together.
Choose **Gallery** to browse by sight or **Agenda** to put commitments
first. A busy calendar never changes the layout automatically.

The banner, Project map, section navigation, feeds and optional Inbox
preview are available after sign-in. Tests use fictional personal data.
Public Bluesky, GitHub and Hacker News checks used no account credentials. The mailbox
and Keychain tests use simulated services.

## The Orb of the Secret Fire

In the signed-in banner, a low sun sits behind the Orb. Its amber glow
shows around the glass and on the lake. Look inside the sunset marble
and the same shore, backlit Orb and reflection repeat at smaller scales.
The sun stays hidden in each view.

Wind sends small waves from the far bank toward the viewer. The Orb
rises and falls with the longer waves, moving less than one percent of
its diameter from rest. A thin meniscus follows the glass. Shorter waves
break up the reflections of the Orb and trees. The moving marbles and
fire change the reflected light. They cause too little motion of the
shell relative to the water to send out a steady train of rings.

The clock and the light use the device's local time, without a location
request. The lake takes on warmer light from 05:00 to 08:00 and 17:00
to 21:00, daylight in between and night lighting from 21:00 to 05:00.

Click or tap the Orb to open a still map. Hover or give the Orb keyboard
focus to see the **Explore** tooltip and shortcut. **Ctrl+K** or
**Command+K** toggles the map from any page when no other dialog is open.
The central sunset returns home. Eleven projects and Home Hub form the
ring. Project marbles open their maps. Names in the list open project
details. **Project map** shows all projects together.

Type to find a place, section, guide, brief or active interest. Interests
appear by name, even beyond Home's first four highlights. Selecting one
focuses it in **Areas**. Enter opens the first match. Down and Up move
through results; Escape closes the dialog and restores focus.[^dialog]
On a phone the search box sits above the marbles. As you type, the
matches appear directly below it. A matching project keeps its marble
available below the list. The whole dialog scrolls together.

Choose **Actions** or type `>` for a shorter list, including Today,
Continue, Quick capture, Find quick notes, Overview and Photo review.
For example, type `> capture` and press Enter to save a thought from a
project page. The form starts with that project selected. Use the
dedicated [Quick notes](../workspace/README.md#quick-notes) search to
find private text or links. Home search and the Orb use destination names.

The [project map](../workspace/library-design.md#each-marble-is-a-world)
carries the selected artwork into the project, its groups and files.
Choose **Progress** to compare plans and next actions or **Sources**
to review reader coverage. **Between projects** explains the evidence
at both ends of a connection. From **File X-Ray**, an eligible local
image can become a private cover across the shelf, Orb and map.

At sign-in, the Orb controls playback. After sign-in, use **Pause emblem
animation** or **Play emblem animation** in the footer. The silent public
30-second loop contains the sunset and twelve smaller marbles. The
[lake](../workspace/public/lake.js) and two groups of birds use the same
playback clock. The stationary navigation image uses the opening frame
of that scene, even when playback is paused.
Pause holds the scene still. The lake stops drawing when the banner
scrolls out of view or the tab is hidden. Reduce Motion starts with a
still image and disables the water, flight and floating effects.[^motion]

## Three ways to arrange the same material

| Layout | Desktop | Phone | Where it earns its space |
| --- | --- | --- | --- |
| Daily | At 1340 CSS pixels and above: Home Hub, highlighted tasks and calendar across the top. Services and optional Finance follow, then photos beside project posters. | Home Hub and priorities first. Services, optional Finance and planning come before photos, calendar and posters. | Start the day with the next commitment and a choice of projects. The initial layout in each tab. |
| Gallery | Home Hub and recent photos lead. A full-width poster shelf follows. | Photos and project posters come first, then Home Hub. | Choose by sight. Upcoming commitments are farther down. |
| Agenda | Highlighted tasks beside the calendar, then planning and optional Finance. Home Hub and photos follow. | Priorities first, then events and planning. | Check deadlines and appointments quickly, even on a small screen. |

On narrower desktops Daily pairs Home Hub with tasks, then photos
with the calendar below the planning links. At 760 CSS pixels and below
the panels stack. The sections move in the document so keyboard order
follows the layout. Resizing keeps focus on the same control. Empty
sections give back their space. Changing layout reuses the signed-in
views and leaves saved plans and highlights alone.

All layouts include [four shortcuts](../workspace/README.md#find-your-way-around-home).
In Agenda the priorities and calendar come first. **Today** uses the
already loaded tasks, plans, interests and calendar. It flags unavailable
sources. **Continue** keeps six recent destinations in the signed-in tab.
**Overview** puts due work and highlighted next tasks first, with filters
for status and a choice of order. It separates the owner's plans from
dated registry evidence. Use Services for current health. **Quick capture**
saves a note, a link or both. Project pages connect the plan to related
tasks, active interests, notes and images.

Choose a layout in the Home banner on desktop or phone. From any page,
open the Orb and choose a layout, or type its name and press Enter.
On phones, **Projects**, **Areas**, **Files** and **Media assets** share
the first row. The next row groups the available tools with the photo
shortcuts. At 540 CSS pixels and below the cube beside **Connections**
opens **Containers**, when available.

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

**Review** beside **Photos** opens [Photo review](../workspace/README.md#photo-review).
The Orb can find it by name. Its progress chart counts listed images.
Choose **Review project images** on a project to inspect its assets and
suggested matches. Follow a project link from an image and return to
the same listed Mac or Gather image with **Back**. **Continue** can
also restore that position and filters. Clearing recent destinations,
reloading or locking discards the position. NAS listings, searches and
pending selections stay out of this history. The Synology card keeps its
own counts and recent previews.

## Finding a section

Use **Search dashboard** on Home or open the Orb from anywhere. Both
look for enabled tools, layouts, projects and active interests by name
before using descriptions. A book marks a guide in the Orb.

On Home, type `Agenda` or `Project shelf` and press Enter to go there.
A broader search such as `project` leaves the results open. **Go to**
shows up to eight destinations, followed by matching files and up to
five guides. Expand either list for more. Down selects the first result;
use the arrows to move and Enter to open it. Escape returns to the
field, where Escape clears the search. On a phone the banner contracts
to make room for matches.

Searching for `retirement` opens the
[planner](../workspace/finance.md#compare-retirement-dates) on Enter
without reading any accounts. No household figures appear on Home or
in search results.

**Sections** lists the available panels in layout order within two groups.
**Jump to** moves focus to a main section such as the calendar or project
shelf. Under **Optional sections**, use a checkbox to show or hide a
panel, or select its name to reveal it and move focus there. **Hide
optional** clears all the checkboxes. **Show all** restores them. The
count shows how many optional panels are visible in this tab. As data
arrives, the list updates in place and honors the visibility choice.
Hiding Inbox clears the preview. Hiding the Household finance card leaves
the Finance link in the tools row. These choices leave connections unchanged.

Once the banner scrolls out of view, **Top**, **Explore** and **Sections**
stay at the top of Home. The Orb can take you directly to Inbox, Bluesky
or Headlines from another page. A project or search results page shows
a **Home** link beside the current page name.

Layout and visibility choices stay in this tab as you browse or resize
the window. New tabs, reloads and fresh unlocks start in Daily with all
available sections shown, even with remembered sign-in.

## Home Hub

Open [the house on the Mac](http://localhost:8765/#house) or `/#house` on
the private Tailscale dashboard. Follow the [dashboard parity rule](../workspace/README.md#dashboard-parity):
use the same Mac readers, interactions, error states and cleanup on both,
within each source's approved audience. The house comes first when the house study, Wave Plus or Homatics is
available. The header uses the private property label. Home Hub answers
these everyday questions:

1. **How is the air?** Four readings fit across a wide card or into two
   columns on a phone. Select a reading to see its history. Show the last
   read time, flag previous readings, leave gaps in the chart and use a
   dash for a missing value. Keep VOCs, pressure and long-term radon in
   the [full view](../workspace/airthings/README.md).
2. **What changed?** Compare the two latest complete hours of five-minute
   samples. Lead with the change in median CO₂ and coverage. Let the reader
   check another metric, both medians, gaps, peaks and individual values.
   Withhold a comparison on stale or sparse evidence. Keep 24-hour and
   long-term radon separate from short-term change.
3. **What do the room sensors detect now?** Open [Room presence](../workspace/home-assistant.md#room-presence)
   for two live readings. Keep movement and direction secondary to presence.
   Show which room has lost its signal. Offer the numbered plan on demand;
   its highlights represent rooms, never individual positions. Stop and
   clear on exit. Browsing the study alone starts no subscriptions.
4. **What's happening outside and on the network?** Show an observation
   and a count, each with its own source and timestamp. Compare indoor and
   station temperatures only within 30 minutes of each other. Reuse the
   existing Conditions and Network Devices checks.
5. **Which remote?** The [projector](../workspace/projector/README.md)
   handles the picture and inputs. Homatics handles streaming and apps.
   Open either to check status. **Homatics Wi-Fi** opens the dongle's
   traffic directly. The overview never polls playback or starts sampling
   traffic on its own.
6. **When did the Green last respond?** Show the check time, Core version
   and refresh action on both dashboards. Open Overview, Automations or
   ESPHome on the home network. On Tailscale, show when the browser is
   likely on the Green's LAN. Offer manual confirmation when uncertain.
   Keep Home Assistant's sign-in and entity data separate.
7. **Is a TV tuner free?** Open [HDHomeRun](../workspace/home-assistant.md#hdhomerun-flex-duo)
   to check each tuner and see reception while in use. Read the saved
   lineup only on request. Filter by number, station or favorite. Confirm
   the selected screen before sending keys. Recheck the lineup and
   capacity, and keep viewer addresses and video out of the panel.
8. **How do the rooms connect?** With the reviewed study installed,
   **Explore in 3D** opens the exterior. Use **Main floor** to see the
   cutaway, then **Plan → Dimensions** for approximate lengths. The
   room list also works with stills. Selecting a room sends no commands.
9. **When did the gateway see the frame?** Open [Aura Ink](../workspace/home-assistant.md#aura-ink)
   for the Wi-Fi report. Label tentative matches, distinguish the check
   time from last activity and keep photo uploads in Aura. Let the owner
   review one fresh JPEG before choosing a share target or download.
10. **What records next?** [Plex & DVR](../workspace/home-assistant.md#plex-and-dvr)
    shows counts and upcoming starts on request when approved. Keep
    the guide and recording changes in Plex. Separate the confirmed
    Movie Night app launch from playback-driven lighting on the Green.
11. **How should the table look?** Stage a [pattern set or lighting preset](../workspace/oasis/README.md#presets-and-pattern-sets)
    before applying it. Restore a strip only while its state still matches
    the last verified change. Keep queue changes explicit.

**Devices & plans** keeps the same controls above the source list and
[integration guide](../workspace/home-assistant.md). Show tentative
network matches separately with a count and a way to confirm each model.
Keep identifiers and raw names out of the summary. The gateway list
cannot authorize a control or assign a room.

**Cabin → Explore** opens the [separate cabin study](3d-home.md#explore-the-cabin).
Switching properties clears house readings, removes the 3D view and closes
the remotes. Cabin smart devices are deferred. The [house study](3d-home.md)
and device controls each work without the other.

## Reading the day

The banner links to **Looking ahead**. A complete calendar gives the
current timed event (**Now**) or today's next timed event (**Next**),
even if all-day entries fill the five rows on Home. With no such event,
a partial calendar, a failed check or cleared events, the link reads
**View schedule**. The tab updates the banner as events start and end
and at midnight without polling Google.

The start time has its own column. The date and end time follow the event
name. **Overlapping times** flags intersecting timed events. It says nothing
about who needs to attend. All-day entries, reminders with no duration
and appointments that touch at their endpoints are excluded. Home checks
the full list of loaded events for overlaps, even when only the first five
are visible. It updates the labels locally as events end.

### Inbox and public feeds

The banner envelope jumps to the optional [mailbox.org preview](../workspace/mailbox.md).
The first visible Home visit in a signed-in tab, including a remembered
sign-in, can load a protected, read-only **INBOX** summary. It shows the
total, unread count when available and up to eight recent arrivals with
sender, subject, date and unread status. The badge counts unread mail
across INBOX. The Mac keeps the credential in Keychain and preserves
unread flags. No bodies or attachments are requested. Headers stay out
of search, Chat and the knowledge stores. **Clear inbox view**, hiding
Inbox, going offline or locking clears the rows and badge. Use **Refresh**
to read again in the same unlocked tab.

**Bluesky** starts with **Following**. The Mac checks up to 200 public
follows, requests eight entries per eligible author and shows up to 12
original posts with text, newest first. It flags incomplete checks.
**Discover** has its own public order and cache. Neither feed uses
Bluesky credentials or the private Spaces connection.

**Headlines** starts with eight public feeds, newest first, 12 headlines
per page. Choose a publisher or **Hacker News**. **Top** requests the
first 30 front-page stories; **New** requests the 30 newest submissions.
**My interests** filters the selected list in the browser.
Pausing an interest removes its matches. Original ranks and discussion
links survive filtering and gaps. No private phrase goes to a publisher.

**Open in Reading** carries the selected source and Hacker News order.
Home and Reading share the order in this tab. A new tab, reload or fresh
unlock restores Following, Feeds and the default Hacker News order, Top.
See [Home feeds](../workspace/README.md#home-feeds) for limits and refresh
behavior.

**GitHub Trending** waits for **Load rankings**. The Mac checks the
public Python ranking for this month, keeps GitHub's order and labels
monthly and total stars separately. A shared 15-minute interval limits
requests, including retries. A failed check leaves old results marked stale.

## What to review

Use synthetic fixtures and simulated providers only.

1. At an ordinary desk and on a phone, find the first priority, the next
   event, a recent photo and a project. Repeat with long titles, no stars
   and a missing provider. Note any place where content jumps or gets lost.
2. Try the Orb with touch, keyboard and Reduce Motion. Check the tooltip
   and focus after Escape. Search for Agenda from a project, return to
   Gallery from Updates and hide a section. Verify that a second tab
   opens in Daily with all available sections shown.
3. Compare the angled and top-down views with the source silhouette.
   Can you identify the deck and walkout with the exterior faded?
4. Simulate an incomplete calendar and a late Discover reply. Switch
   between Top and New, then choose **Open in Reading**. Check the ranks
   and discussion links. Returning to Home should preserve the order.
5. Hide Inbox during a read and reveal it again. Verify that a late reply
   cannot restore the rows or badge. Choose **Lock all browsers** in
   another tab and check that the title, snapshots and private entries
   disappear. No invitation, household location, sensor state or model
   belongs in the public page or an external preview service.
6. Choose a project image as a cover, follow a recorded file relationship
   and return to the same page. Replace the image with an identical copy
   in the disposable folder. Refresh the index and check that the reviewed
   artwork returns. Test **Trace between projects** and **Close** by touch
   with marbles behind the evidence panel.

[^carousel]: W3C, [Carousel pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/).
[^dialog]: W3C, [Modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
[^motion]: MDN, [Reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
