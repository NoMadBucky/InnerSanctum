# The Others · local playtest

One universal SwiftUI app for iPhone and iPad. English, iOS or iPadOS
26.4 or later. This is a three-meeting, AI-only voyage. A new test on
the other device starts independently.

## Playing for the first time

1. Open **The Others → Begin voyage**. Pick Lantern Fleet on one device
   and Listening Shoal on the other if you want to see both perspectives.
   For a blind first contact, finish one voyage before opening the other
   charter. Try **Guided** or **Standard**. Expert is unaided throughout.
2. Read **Bring home** and inspect the **Artifacts** and **Cargo** buttons.
   Scroll down to **Review complete · Survey**. The Lens lets you take
   both readings. Otherwise choose one. Lock your answer if you take a
   personal survey. Tap **Make contact**.
3. Start small. Tap the gesture beneath **Signs** to change it, then
   **Review signal → Send signal**. You can also fill in a private name,
   draw, dictate or type. Only the reviewed gesture and an optional
   description of the drawn strokes reach the Other. A draft stays private.
4. Open **Journal**. Compare your civilization's accounts with what you
   observed. Pin two entries, save a theory or ask the optional Guide.
   On a wide iPad the Journal sits beside the meeting. Tap Journal again
   to close the side panel. On iPhone use **Done**. The Guide can make
   honest mistakes. Neither Guide has the other seat’s secrets.
5. Try **Exchange**. Barter, compare a custom, send a gift or decline
   one unopened. Check both quantities before confirming. No conversation
   commits a transfer. There is no time limit.
6. **Call the sounding → Proceed to orders**. Choose an order, review
   and seal it. A slip gives both parties a chance to repair. Check
   your balance and choose a reward if you won together. Open **Through
   Their Eyes**, switch perspectives and replay the evidence.
7. Return to port, hear the council and choose a ruling. You may take
   one refuge expedition if you have time left. **The Last Crossing**
   lasts up to three windows. **The Second Thaw** is the unaided final.
   The last port records your personal outcome. You can review the whole
   voyage before deciding whether to start over.

At any point use the back chevron to pause at the title. Relaunching
also restores the active voyage. **New voyage** replaces the local
voyage after confirmation. Private playtest notes are separate.

## What to check on each device

| Check | Expected result |
| --- | --- |
| Launch in airplane mode | The game, manual and local rules player work. The settings gear identifies the available engine. |
| Draw, open Journal and rotate | The mark returns. Try a finger, the shape buttons and, if available, Pencil. On iPad try a narrow window. |
| Dictate a draft | The microphone requests access on use. Review the text and the resulting gesture separately. Denying access leaves typing available. |
| Make a trade, then quit | The same cargo, observations and current return. No second payment. |
| Disable the Guide | No suggestion appears for your seat. Your opponent chooses privately. On the final neither side can consult. |
| Check the reveal | Compare the original mission, cargo tests, current, promises, award, opposing ambition and final balances. |
| Record feedback | Tap the pencil-in-square icon. Write or record a note, stop and listen, tag it, save, then check **Saved** and **Review**. |

Use the notebook to record the first hard-to-find control, any bad
interpretation and the decision that changed your plan. Compare how long
the first AI response takes on each device and whether the device becomes
warm. An AI run on the Mac cannot answer either question.

## Scope and privacy

- **Local only.** No network service, accounts, cloud model fallback,
  analytics, remote players, TestFlight or cross-device sync. The gear
  can turn on-device generation off. Apple Intelligence requires compatible
  hardware, settings and a ready English model. A labelled local policy
  handles missing assets, refusal or a slow response. **Use rules** can
  finish a pending request early. Local speech transcription needs the
  English speech assets already installed. The app requests no downloads.
- **Confidential feedback.** The app stores protected files outside system
  backup. The notebook never enters a game prompt. Review selected notes
  before exporting metadata to CSV or JSON Lines. Written text is opt-in.
  Check any text for personal details. Recordings stay in the notebook.
  Deleting the app erases its local test data.
- **A short scenario.** Two recurring delegates start at 485 and 490
  Lumens. The other 5,025 remain with the wider world. A shared win moves
  zero; a sole win takes the funded stake. Gifts move separately. This
  test covers two charters, three meetings, a public-loom dispute and a
  changed local custom. It does not implement the full campaign, adoption,
  a travelling reputation network, generated artifact variants or the
  mixed-opponent identity quiz. Orders are simulated locally. Role secrecy
  is a play convention on an offline device.
- **Implementation choices.** The pilot keeps one versioned atomic property
  list and a separate notebook. It uses a constrained on-device director,
  translator, strategy adviser and private Guides. Swift resolves effects,
  ranks, trade, rewards and control flow. The [build plan](../Build-Plan.md)
  describes the longer-term storage and online architecture.

## Xcode and verification

Open [The Others.xcodeproj](The%20Others.xcodeproj), select **The Others**
and a compatible destination. This build uses Xcode 27.2 and Swift 6.
There are no external packages. For a different signing team, use Xcode
or create the ignored `Signing.local.xcconfig` alongside `Playtest.xcconfig`
with `DEVELOPMENT_TEAM = YOUR_TEAM_ID`. Use a distinct `OTHERS_APP_ID`
for a separate test installation. Changing the identifier creates a
different sandbox.

From this directory:

```sh
swift test
OTHERS_MODEL_TEST=1 swift test
xcodebuild -project 'The Others.xcodeproj' -scheme 'The Others' \
  -destination 'generic/platform=iOS Simulator' build
```

The second command runs fresh Foundation Models sessions on a compatible
Mac. The first uses deterministic tests without inference. Use **Product →
Test** on a simulator for the two user journeys. Debug simulator tests
use their own isolated save. The tests never need the contents of a
personal voyage. Do not run the simulator fixture suite on physical devices.
