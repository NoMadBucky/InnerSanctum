---
type: Reference
title: Logic Pro projects and recordings
description: Find music sessions, listen to exported mixes and verify that an archived project is still editable.
tags: [integration, music, audio, logic-pro, archive, recovery]
sources:
  - resource: /workspace/archive-catalog.md
  - id: projects
    resource: https://support.apple.com/guide/logicpro/save-projects-lgcpce128e82/mac
  - id: media
    resource: https://support.apple.com/guide/logicpro/manage-project-assets-lgcpce0d70e7/mac
  - id: versions
    resource: https://support.apple.com/guide/logicpro/use-project-alternatives-and-backups-lgcpa158ef77/mac
  - id: bounce
    resource: https://support.apple.com/guide/logicpro/bounce-a-project-to-an-audio-file-lgcp785a41c3/mac
  - id: tracks
    resource: https://support.apple.com/guide/logicpro/export-tracks-as-audio-files-lgcpb27f70f9/mac
  - id: midi
    resource: https://support.apple.com/guide/logicpro/export-midi-regions-lgcp77376cad/mac
  - id: backup
    resource: https://support.apple.com/en-us/102029
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Logic Pro projects and recordings

**Future development.** Find a song, play the mix you remember and see
which drive holds the editable session. Keep recording, mixing and editing
in Logic Pro. The dashboard would start with a read-only list of approved
projects and existing audio previews.

## What belongs together

* **Session.** Record the project package or folder, versions, project
  alternatives, backups and [source IDs](archive-catalog.md). Alternatives
  can share the same media assets. A missing recording could affect several
  mixes.[^projects][^versions]
* **Media assets.** Account for takes, linked recordings, sampler content,
  loops, impulse responses and video. A package can still refer to a file
  on another drive.[^media] Mark dependencies as present, offline, missing
  or unchecked. Preserve the original folder structure.
* **Playback.** Associate each approved bounce (rendered mix) with the right
  session and version. Offer play, seek and comparison on desktop or phone.
  Keep a lossless reference mix and, where useful, aligned track exports,
  stems and MIDI files.[^bounce][^tracks][^midi] Record the export range
  and whether each track includes effects, tails and volume or pan automation.
  Compare the recombined tracks with the mix, especially shared effects.
* **Editing.** Record the Logic Pro and macOS versions, third-party plug-ins,
  sound libraries, presets, sample rate and external equipment needed.
  Keep license keys and account details outside the catalog. Offer an
  explicit handoff to the native editor on the Mac only after confirming
  the project and any version conversion.

## First test

Use a disposable session with two mixes and one external sample. Disconnect
the sample in the fixture. Verify the exported mix still plays and the
session shows the missing dependency. Restore the project and media from
an independent backup in isolation, open a copy in Logic Pro, make a small
edit and compare a new bounce with the reference.[^backup] Report playback,
recovery and editability separately.

The project locations, installed software and feasibility of reading session
details are unknown. Start with owner-supplied references where metadata is
unavailable. No background launches, plug-in loading, consolidation, cleanup,
exports, sharing or automatic access to Chat.

[^projects]: Apple, [Save Logic Pro for Mac projects](https://support.apple.com/guide/logicpro/save-projects-lgcpce128e82/mac).
[^media]: Apple, [Manage project assets in Logic Pro for Mac](https://support.apple.com/guide/logicpro/manage-project-assets-lgcpce0d70e7/mac).
[^versions]: Apple, [Use project alternatives and backups in Logic Pro for Mac](https://support.apple.com/guide/logicpro/use-project-alternatives-and-backups-lgcpa158ef77/mac).
[^bounce]: Apple, [Bounce a project to an audio file in Logic Pro for Mac](https://support.apple.com/guide/logicpro/bounce-a-project-to-an-audio-file-lgcp785a41c3/mac).
[^tracks]: Apple, [Export tracks as audio files in Logic Pro for Mac](https://support.apple.com/guide/logicpro/export-tracks-as-audio-files-lgcpb27f70f9/mac).
[^midi]: Apple, [Export MIDI regions as MIDI files in Logic Pro for Mac](https://support.apple.com/guide/logicpro/export-midi-regions-lgcp77376cad/mac).
[^backup]: Apple, [Back up Logic Pro for Mac](https://support.apple.com/en-us/102029).
