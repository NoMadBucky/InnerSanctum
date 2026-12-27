# The Others · local playtest

One universal SwiftUI app for iPhone and iPad. English, iOS or iPadOS
26.4 or later. This is a three-meeting, AI-only voyage. A new test on
the other device starts independently.

## Playing for the first time

The [one-page quick start](../The-Others-Quickstart.pdf) shows the controls
and leaves both charters’ secrets intact.

Before starting, open **Settings → Check this device** from the title.
It tries four fixed examples and transcribes a synthetic English phrase
silently. The microphone stays off. **Return to title** starts no voyage.
During a voyage, **Settings → Test dictation** runs only the speech check.
Local rules cover unavailable AI, and you can always type.

1. Open **The Others → Begin voyage**. Pick Lantern Fleet on one device
   and Listening Shoal on the other if you want to see both perspectives.
   For a blind first contact, finish one voyage before opening the other
   charter. Try **Guided** or **Standard**. Expert disables both Guides.
   You can change difficulty before surveying the second site. The last
   meeting is always unaided.
2. Read **Bring home** and inspect the **Artifacts** and **Cargo** buttons.
   Scroll down to **Review complete · Survey**. The Lens lets you take
   both readings. Otherwise choose one. Lock your answer if you take a
   personal survey. Tap **Make contact**.
3. Start small. Tap the gesture beneath **Signs** to change it, then
   **Review signal → Send signal**. You can also fill in a private name,
   draw, dictate or type. Only the reviewed gesture and an optional
   description of the drawn strokes reach the Other. A draft stays private.
   Tap the luminous sign beneath an observation to replay it. The manual
   describes all twelve **First Signs**.
4. Open **Journal**. Compare your civilization's accounts with what you
   observed. Pin two entries, save a theory or ask the optional Guide.
   On a wide iPad the Journal sits beside the meeting. Tap Journal again
   to close the side panel. On iPhone use **Done**. The Guide can make
   honest mistakes. Neither Guide has the other seat’s secrets.
5. Try **Exchange**. Show one lot behind glass, barter, compare a custom,
   send a gift or decline one unopened. A price can give offence. Check
   both quantities before confirming. No sentence commits a transfer.
   There is no time limit.
6. **Call the sounding → Proceed to orders**. Choose an order, review
   and seal it. A slip gives both parties a chance to repair. Check
   your balance and choose a reward if you won together. Open **Through
   Their Eyes**, switch perspectives and replay the evidence. Before
   offering a farewell gift, compare your rank at inspection with and
   without the transfer.
7. Return to port, hear the council and choose a ruling. You may take
   one refuge expedition if the council left it available. **The Last
   Crossing** lasts up to three windows. **The Second Thaw** is the
   unaided final.
   The last port records your personal outcome. You can review the whole
   voyage before deciding whether to start over.

At any point use the back chevron to pause at the title. Relaunching
also restores the active voyage. **New voyage** replaces the local
voyage after confirmation. Private playtest notes are separate.

### Speak a draft

In **Talk**, tap **Dictate a draft**, allow microphone access and speak.
Tap **Stop recording**. Correct any misheard words in the text field,
then tap **Interpret draft**. Check the gesture before **Send signal**.
Try “What do you protect?” or “I won’t share my reading.” You can choose
**Keep editing** without sending anything.

To ask for their count, try “Can I see your reading?” To reveal yours,
choose **Show my reading** from the sign menu or say “Show my reading.”
This sign sends the instrument’s actual count when you confirm it. A
number in your draft cannot change that count.

**Stop transcription** keeps the recording available for another attempt.
The game saves draft text. Unsent audio is temporary. To keep a recording
as feedback, use **Save a Note → Record a note** instead. Tap **Transcribe**
if you also want text. The notebook can save audio alone.

### Two paths worth trying

- **A question of trust.** In **Exchange → Customs**, ask what happens at
  the public loom. Compare the answer with your inherited account. You may
  send a sealed report to your civilization and later withdraw it. At port,
  **Reserve the next survey** spends the expedition on independent evidence.
  Check **My Civilization** for the finding. The council can establish what
  happened while remaining uncertain about the speaker’s intent.
- **A friendship.** Choose a promise in the sign menu. The Other may
  refuse after a warning. A repair can help. Either of you can break
  your word when choosing orders. Two visits with promises kept on both
  sides can earn an invitation at the last thaw. Decide whether to take
  on one last obligation.

## What to check on each device

| Check | Expected result |
| --- | --- |
| Launch in airplane mode | The game, manual and local rules player work. The settings gear identifies the available engine. |
| Draw, open Journal and rotate | The mark returns. Try a finger, the shape buttons and, if available, Pencil. On iPad try a narrow window. |
| Dictate a draft | Microphone access is requested on use. Check the text and gesture separately. A missing local transcriber or denied permission leaves typing available. |
| Make a trade, then quit | The same cargo, observations and current return. No second payment. |
| Disable the Guide | No suggestion appears for your seat. Your opponent chooses privately. On the final neither side can consult. |
| Check the reveal | Compare the original mission, cargo tests, current, promises, award, opposing ambition and final balances. |
| Record feedback | Tap the pencil-in-square icon. Write or record a note, stop and listen, tag it, save, then check **Saved** and **Review**. |

Use the notebook to record the first hard-to-find control, any bad
interpretation and the decision that changed your plan. Compare how long
the first AI response takes on each device and whether the device becomes
warm. An AI run on the Mac cannot answer either question.

**Reading the timings.** The gear shows the most recent response in this
meeting. **Save a Note → Review** groups the last 200 completed requests
in this app session by scene, opponent, interpreter and your Guide. The
opponent’s time includes any private consultation. Compare the number
generated with the number requested, manual switches to rules and timeouts.
The local dictionary handles some clear sentences immediately. A note
keeps the most recent response’s role, source and wait range when you
open the notebook. Session totals disappear on relaunch. The four example
requests from **Check this device** stay out of these totals.

## Scope and privacy

- **Local only.** No network service, accounts, cloud model fallback,
  analytics, remote players, TestFlight or cross-device sync. The gear
  can turn on-device generation off. Apple Intelligence requires compatible
  hardware, settings and a ready English model. A labelled local policy
  handles missing assets, refusal or a slow response. **Use rules** can
  finish a pending request early. Requests switch to rules after 16 seconds.
  Speech uses an installed English transcriber with a compatible audio
  format. The app requests no downloads.
- **Confidential feedback.** The app stores protected files outside system
  backup. The notebook never enters a game prompt. Review selected notes
  before exporting metadata to CSV or JSON Lines. Written text is opt-in.
  Check any text for personal details. Recordings stay in the notebook.
  Deleting the app erases its local test data.
- **A short scenario.** Two recurring delegates start at 485 and 490
  Lumens. The other 5,025 remain with the wider world. A shared win moves
  zero; a sole win takes the funded stake. Gifts move separately. This
  test covers two charters, three meetings, a public-loom dispute, one
  evolving friendship and a changed local custom. The full campaign, adoption,
  a travelling reputation network, generated artifact variants and the
  mixed-opponent identity quiz are outside the pilot. Role secrecy
  is a play convention on an offline device.
- **Implementation choices.** The pilot keeps one versioned atomic property
  list and a separate notebook. It uses a constrained on-device director,
  translator, strategy adviser and private Guides. You can write as many
  messages as you like. Each draft becomes a proposed gesture from a
  limited vocabulary. Change it before sending if the interpretation is
  wrong. Swift resolves effects, ranks, trade, rewards and control flow.
  The [build plan](../Build-Plan.md) describes the longer-term storage
  and online architecture.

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
OTHERS_MODEL_TEST=1 OTHERS_VOYAGE_TEST=1 swift test --no-parallel
OTHERS_STRESS_TEST=1 swift test -c release --filter MixedVoyages
OTHERS_SPEECH_TEST=1 swift test --filter syntheticEnglishDraft
OTHERS_SPEECH_MATRIX=1 swift test -c release --filter spokenSignals
xcodebuild -project 'The Others.xcodeproj' -scheme 'The Others' \
  -destination 'generic/platform=iOS Simulator' build
```

The first command tests the rules without inference, including 540 scripted
voyages: both seats, three difficulties, six starting currents, five opponent
temperaments and three player strategies. Another 180 paired comparisons
measure the consequences of farewell gifts. The second command runs fresh
Foundation Models sessions on a compatible Mac, including a complete
three-meeting voyage from each seat. The third mixes actions over 5,000
more voyages and checks balances, cargo, private orders and save recovery.
The fourth uses a built-in English voice on a Mac with local speech models.
It checks transcription, the proposed gesture and cancellation without
recording or playing sound. The fifth repeats eight short drafts with
six installed voices (Samantha, Daniel, Karen, Moira, Rishi and Tessa)
through each compatible local recogniser. It checks the proposed signs
and deletes the temporary audio. See the [speech results](../AI-Evaluation.md#spoken-drafts).

Use **Product → Test** on a simulator for six checks: device readiness,
the Fleet voyage, Shoal drafts and notes, the large-text Journal, a trade
with a council enquiry, and a dictation check with a saved private draft.
Debug simulator tests use their own isolated save and turn generation off.
The suite skips physical devices.

For a local installation, build the app target for a paired device with
a development profile covering that device. Reinstall
over the same identifier to preserve local data. Removing the app deletes
that device’s voyage and notebook.

On a fresh installation, launching with the environment variable
`OTHERS_CHECK_DEVICE=1` opens the same device check and prints the role,
response source, time range and speech readiness to the connected
developer console. An existing voyage skips this full check. Use
`OTHERS_CHECK_SPEECH=1` for the synthetic phrase alone, including after
an update with a saved voyage. Both checks stop after 30 seconds. No
model content, transcript, user text or identifiers appear in the summary.
Normal launches have no diagnostic output from the app.
