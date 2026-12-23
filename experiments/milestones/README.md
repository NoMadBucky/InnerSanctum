# Milestones: A Snap History Game

**Find your place in history.**

Open `Milestones.xcodeproj`, select the Milestones scheme and run on an iPhone
in portrait or an iPad in either orientation (iOS or iPadOS 18 or later).
Tap **New Game** or double-tap a pack. The deck shuffles and deals three
events with their dates hidden. **Tap one** to reveal its date and start
your timeline for free. The other two can still turn up as guesses.
Read the story with **Learn More**, or tap **Draw First Card** when ready
to guess. VoiceOver and Reduce Motion skip the shuffle animation.

Standard gives you ten scored guesses.
Choose Long Play before starting to play without repeats until your third
miss or the last card in the deck. Each correct placement earns one point.
Both modes let you inspect the final reveal.

For your first guess, choose the **?** before or after the opening card.
Only the year counts. **Tap once** to move the clue card to a gap.
**Double-tap** to confirm, even if the gap is empty.
You can also drag the large clue card down into a gap.
It shrinks to fit as you approach the timeline. Hold it near the left or
right edge to scroll, then release over the timeline to select the highlighted
gap. Release outside the timeline to cancel. The question mark keeps the
date hidden while you check the neighboring years. Tap another **?**, drag
again, slide the timeline or use First, Earlier, Later and Last to adjust
your choice. Double-tap the dropped card or tap **Place Here** to confirm.

A correct guess grows the table; a miss shows the
correct gap. You can keep browsing after either result. Tap any dated card
to read about it, even on the final table. A gold pulse highlights Draw Next
Card or See Results when the reveal settles and you return from reading.
Reduce Motion uses a steady outline. A perfect round has eleven cards.
High Scores keeps the best five finished rounds per mode on this device.
Ties favor the newest score. If you make the board, See Results invites you
to sign with three initials. Tap the letters on the iPad score sheet or
type in the initials field. You can skip and reopen Add Initials on the
results screen. The score stays unsigned if you leave without saving.

The wide iPad home screen pairs the selected collection with two mode
cards. During a round, the illustration and clue share a wide card above
the timeline. Earlier and Later flank the placement button. Rotating
preserves the selected gap.

## Play Online

**Competitive** supports two to four guests with their own timelines.
Everyone needs the same running [game server](#run-the-game-server).
Solo play works offline. Online play uses a server even in the same room.

1. Tap **Play Online → Create Game**. Pick **Standard** or **Long Play**.
   Tap the collection to select a built-in pack or **Combine Packs**.
   Personal collections stay on your device. Enter a nickname, tap
   **Get Game Code** and share the three words with your guests.
2. Guests choose **Play Online → Join Game**, enter a different nickname and
   the code, then tap **Join with Code**. Spaces or hyphens work, in either
   case (for example, `maple sky fox`). On iPad, tap the keyboard icon next
   to either field for touch keys if the system keyboard is hidden.
   The host checks the guest list and taps **Start Game** to close the
   lobby and lock in the turn order.
3. The host goes first. On your first turn, choose one of three free cards.
   Your first guess appears automatically. Everyone sees the same clue,
   your timeline and the gap you’re considering as you drag, tap or scroll.
   Only you can place the card. Hit or miss, a five-second countdown shows
   who goes next and the turn passes automatically.
4. While watching, tap a gap, drag the clue, slide the timeline or use the
   arrows just as on your turn. A gold eye tracks the active player while
   the mint pointer marks your own choice. Tap **Guess Along** or double-tap
   a gap to share one optional, unscored guess before the player places.
   Everyone sees your guess immediately. A mint icon counts observers who
   agree. Your screen follows the player again until the reveal.
5. Tap the trophy for **Live standings**, including everyone’s timeline.
   Standard ends after ten guesses apiece. In Long Play, misses never end
   the game. Choose **End After This Round** in Live standings. If everyone
   agrees during the same rotation, finish that rotation. You can withdraw
   your vote before unanimity. Incomplete votes expire each rotation. The
   last full rotation ends the game automatically if the deck runs out.
6. At the last reveal, tap **See Results**. The most cards wins,
   counting each free opener. Ties stand in this prototype. Online scores
   stay separate from local High Scores.

Tap a reaction or open **Table Talk** at the bottom of the board. Type a
message, or tap the microphone, speak, stop, review the text and tap Send.
The in-app microphone requires on-device speech recognition; typing works
without speech or microphone permissions. In **Conversation settings**,
turn on spoken playback, choose a voice and speed, or mute the other players.
Only text and reactions go through the server for chat. It keeps no chat
history. The app clears the conversation when the game ends.

### Run the game server

From `experiments/milestones`, run `swift run MilestonesServer` with a
current Swift toolchain on macOS. This builds the SwiftNIO server and bundles
Classic Mix and the thirteen themed packs. Debug simulators on the same Mac
default to `ws://127.0.0.1:8787/play`. Use a different `PORT` if a playtest
server already occupies that port. Devices and release builds require secure
WebSockets and default to `wss://milestones.lounge.fyi/play`. That public
[playtest was retired](Design/Hosting.md#playtest-retirement) on 2026-12-22.
**Game server → Use default server** still selects the retired address on
devices. For a new playtest, enter the approved server address instead.

Use matching app and server builds. The three-word lobby and timed handoff
require a newer server and app than the original Phase 2 playtest (Build 11).
A lobby expires ten minutes after creation.
Guests can leave before the start and free their seat. The host leaving
closes the room. Once the game starts, a deliberate departure ends the game.

Rooms live in one server process. If a connection drops, the app tries to
resume the same seat using a private key held in memory. Keep the app open
and tap **Reconnect** if needed. Each missing player has two minutes to
return. If play pauses during a reveal, the countdown restarts when everyone
is back. A code can’t reclaim a seat. The final reveal, 30 minutes without
a move or restarting the server ends the room.

## Collections

Tap **View All Packs** to open **Collections**.
The gallery includes built-in packs, imports and your most recent combination.
Tap a pack to select it and return home. You can also swipe the home card
or use its arrows. The pack in view is used for **New Game** and **High Scores**.

Double-tap a pack at home or in the gallery to start it immediately in the
selected mode, **Standard** or **Long Play**.

**Classic Mix** is the original 322-card game. Thirteen themed collections
contain 685 source-linked cards, at least 52 per pack. Each pack shuffles four
illustrations independently of the clues and keeps separate scores for each
mode. The lead illustration animates on the selected home pack and when it
appears on a full-size game card. Reduce Motion shows the still artwork.

**[Electronic Music & Synth History](Milestones/Collections/synth.csv)** spans
52 milestones, from a telegraph that played tunes to the dance floors of
Berlin. If you pick or place Wisconsin musician Derrick Woods’s “Loff,” tap
**Learn More → Historical source** to hear the live recording on Bandcamp.

In **Badgers Sports History**, a single badger dances between two Field
House W’s on the cover and on one of the four card designs. Reduce Motion
shows a still pose. Tap **Credits** on the home screen for the
[artwork sources](Design/Collections.md#badgers-sports-history-artwork).

**All Things Wisconsin** mixes Wisconsin History, Green Bay Packers,
UW–Madison History, Badgers Sports History, Milwaukee Brewers and
Milwaukee Bucks. **Star Lake** includes
Vilas County, with a logging-era steam train in its artwork. Open Learn More on
the snowmobile patent card to inspect Carl Eliason’s four original drawing
sheets, even offline.
For your own mix, choose **Collections → Combine**. Start with **Select all**
or **Deselect all**, adjust individual packs and tap **Use … packs** with
at least two selected. Star Lake and personal imports can join any mix.
Tie-dye illustrations hide which pack supplied a card. Each year gets one
event; a personal card takes priority over a preset. The game remembers the
last selection and scores each combination separately. Standard has room
for 11 cards including the opening card. If more than 11 packs contribute
distinct years, the game randomly chooses 11 of them for that round.
Long Play uses all distinct years.
See the [source guide and roadmap](Design/Collections.md).

### AP U.S. Government and Politics

Choose the [60-card collection](Milestones/Collections/apgov.csv) or tap
**Subject materials** on its cover in Collections or on the home screen.
The [regular exam](https://apcentral.collegeboard.org/courses/ap-united-states-government-and-politics/exam)
is **Tuesday, May 4, 2027, Session 1**. The guide links to the College
Board’s 2026–27 framework, changes, released questions with scoring
guidelines and Bluebook practice. Expand a unit to review its milestones
and explanations offline. In a game, only the year counts. Topic numbers,
related readings and decisions appear with the dated material.

### Make your own collection

In **Collections**, tap **Create Pack** (the plus button), name the pack and
tap **Add Milestone**. You can include details and a source link on each
card. If you have a CSV draft, use **Paste CSV Draft** and open the rows to
review or correct them before saving. **Share Research Prompt** uses the
pack name as a topic for a research tool of your choice. Check that each
source supports the event and the precision of its date.

To work in a spreadsheet, use **Download CSV** in a themed collection’s
`…` menu, or get the blank CSV at the bottom of Collections. Open it in
Numbers or Excel with Date set to **text**. Use `YYYY`, `YYYY-MM` or
`YYYY-MM-DD`, one event per year, for at least 11 years. Keep four digits
for early years: `0079`, `0044-03-15 BCE`. Prefix approximate years with
`c.` as in `c. 0550 BCE`. The game uses that estimate for placement and
goes straight from 1 BCE to 1 CE. Only Date and
Milestone are required. Details and an optional Source URL appear after
placement. Save as UTF-8 CSV, choose **Import CSV**, review and add it.
Saved personal packs use **Twilight**, four illustrated views of a personal
archive. Their menu lets you change style, export or delete the local copy.
The packs, styles and scores stay on your device.

### Local saves and app identity

Keep the bundle ID in [Milestones.xcconfig](Support/Milestones.xcconfig)
stable when updating the app. iOS uses it to identify the installed game.
The app stores imported CSVs in `Application Support/Collections`. User
Defaults holds the selected pack, last mix, imported pack styles, intro
settings and leaderboards (scores, dates and optional initials). The mode
selection and an unfinished round last only for the current session.

## Opening film and How to Play

The 30-second opening pulls back from falling grains of sand as a meditation
bell rings. Light catches the facets of each tumbling grain. The announcer
reads “Milestones — a snap history game.” The camera holds on the full
hourglass before “A world of history…” A train arrives at La Ciotat, a street
scene passes in San Francisco, and the lunar module becomes a card that
slips between 1903 and 1989. Once you watch the opening or tap **Skip Intro**,
future launches go straight to the home screen with your last pack selected.
Turn on **Settings → Play Intro on Every Launch** to see it each time, or
tap **Replay Intro** on the home screen to watch it anytime. With VoiceOver
or Reduce Motion enabled, startup always goes straight to the home screen.

On the home screen, a glowing orb follows two brass rings. The outer dial
counts the 12 seconds of the loop. The inner dial and its lights track the
lower bulb. Once it fills, the base opens and the sand sweeps around the
instrument and pours through the lid. The renderer tracks the same 32,000
grains through the entire cycle, including their time in flight.

The silent loop pauses when the menu is covered or the app is inactive.
Reduce Motion uses its first frame. To regenerate `Hourglass.mp4` and
`hourglass-still.jpg` on macOS, install FFmpeg and run
`uv run --no-project --with opencv-python-headless --with pillow python Tools/build_title.py`.
The builder uses the glass and nebula images in `Tools/TitleArt`, the sand
texture from the app icon and the system Georgia font.

**How to Play** opens a separate one-minute lesson from home or Rules.
It covers Collections, Combine, both modes, picking a free card, drawing,
placing, scoring, misses, Learn More and initials. The example places
Apollo 11 between the first flight and the opening of the Berlin Wall, then deliberately
misplaces Sputnik to show how a missed card returns to its proper gap.
The demonstration uses the real rail, grading and reveal without saving a
score. Pause or close the lesson at any time. Preview both films in the app:
SwiftUI adds the titles, cards and timeline during playback.

Both films use the hourglass from the app icon. Save these sources in the
same directory to rebuild the films:

- [Arrival of a Train at La Ciotat](https://commons.wikimedia.org/wiki/File:Arrival_of_a_Train_at_La_Ciotat_(The_Lumi%C3%A8re_Brothers,_1895).webm),
  Lumière brothers (`train.webm`).
- [San Francisco earthquake aftermath](https://commons.wikimedia.org/wiki/File:San_Francisco_Earthquake_aftermath,_1906.ogv),
  Prelinger Archives (`quake.ogv`).
- [Lunar module Eagle in orbit](https://commons.wikimedia.org/wiki/File:Apollo_11_Lunar_Module_Eagle_in_landing_configuration_in_lunar_orbit_from_the_Command_and_Service_Module_Columbia.jpg),
  NASA (`Eagle.jpg`).
- [Bell Meditation](https://freesound.org/people/fauxpress/sounds/42095/),
  fauxpress, CC0 ([44.1 kHz MP3](https://cdn.freesound.org/previews/42/42095_317797-hq.mp3)
  saved as `MeditationBell.mp3`). The opening tunes the strike to D and
  lets it resonate under the narration through the final reveal.

The announcer uses Kokoro’s British voice Lewis (`bm_lewis`).
The stereo score uses recorded French horn, bowed and plucked cellos, and
timpani from [Versilian Studios Community Edition](https://github.com/sgossner/VSCO-2-CE)
(CC0). The first rebuild downloads the selected WAVs into `vsco/` beside the
source footage; subsequent builds use the cached samples.
Add `kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from the
[Kokoro ONNX model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0).
Install FFmpeg and Python packages `kokoro-onnx==0.4.9`, `soundfile`,
`opencv-python-headless`, and `Pillow`, then run
`python3 Tools/build_newsreel.py /path/to/originals`. This produces
`Opening.mp4` and `HowToPlay.mp4`. Append `--opening-only` for just the
opening. Keep the timings in `OpeningSequence.swift`, `StartupNewsreel.swift`
and `LessonSlide.swift` in sync when changing the narration.

## Classic Mix sources

`Milestones/events.json` holds Classic Mix. Each clue names one event;
`date` preserves the source's date precision and `year` controls grading.
Each `id` is the corresponding Wikipedia article key. When no separate source
is specified, that article is the source. Learn More optionally requests an
article description; the result never affects a guess.

The prototype deck contains 322 distinct years: the original 22 cards plus
300 clues selected from the English Wikipedia On This Day event feed.
Added cards link to the source day and a related article, with attribution
in Learn More. Their adapted Wikipedia text is under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The entire text deck is bundled; no live feed, image download or API call is
needed to start a round. Only the drawn hand enters the timeline.

## Playtest

Use Product > Test in Xcode with an iPhone simulator. On iPad, also run
`testTabletRotationKeepsSelectedGap` and `testTabletSignsScoreWithoutKeyboard`
to check rotation and signing a score by touch. On either device,
`testReturningPlayerLaunchPreference` checks that the intro setting takes
effect on relaunch. `testReplayingIntroReturnsToSelectedMode` lets a
replay finish with Long Play selected.
`testBrowseCollectionsFromHome` checks swiping, arrows, scores and starting
a game after relaunch. `testDoubleTapStartsPackInSelectedMode` checks starting
from home and the gallery. `testCombinePacks` checks returning to the latest mix.
`testCreatePackFromDraft` checks pasting a draft, adding a milestone and
playing the saved pack after relaunch.
`testSynthPackInBothModes` checks the opening card’s source and starts
the same pack in Long Play.
`testGovernmentStudyMaterialsAndRound` checks the exam date, review by
unit and dealing a round. `testPickFreeCardStartsTimeline` picks the middle
of three undated cards, checks its reveal and plays a passed-over title.
On iPad it also checks that rotating keeps the same choices.
`testFreeCardInLongPlay` checks all three misses remain after the free pick.
On iPad, `testDoubleTapPlacesInOffCenterGap` checks moving a card
and confirming a different visible gap. `testDragSelectsGapUntilConfirmed`
checks that a single tap leaves a drop editable and a double-tap confirms it.
`testHoldingCardAtEdgeScrollsToHiddenGaps`
checks both directions, and `testPartialSlideSettlesOnAPocket` checks alignment
after a slow release. `testMissAcrossFullTable` starts
at guess ten with ten dated cards, swipes toward the far end, jumps to Last,
submits a miss and checks the ghost at the beginning and the final score.
On a small phone, also try a slow swipe and a fast flick, revisit the reveal
after Learn More, and repeat with VoiceOver and Reduce Motion.

To run the engine checks from this directory without an iPhone runtime:

```sh
swiftc Milestones/{Round,Match,ScoreHistory,CollectionDeck}.swift Tests/main.swift -o "$TMPDIR/milestones-tests"
"$TMPDIR/milestones-tests" Milestones/events.json
```

For a local WebSocket check, start the [server](#run-the-game-server) and
run `python3 Tools/check_room.py --players 4` with `websockets` 15 installed.
This plays a full Long Play rotation with two, three or four guests.

For a paired Standard playtest, use
two simulator IDs from `xcrun simctl list devices available`. The test runner
passes the code between simulators on loopback. Both apps use the ordinary
room, timeline, Guess Along and chat controls. The paired test skips in a
solo test run. To use a separate local server, start it with
`PORT=8788 swift run MilestonesServer` and append `--port 8788` to the
Python command.

```sh
xcodebuild -project Milestones.xcodeproj -scheme Milestones \
  -destination "platform=iOS Simulator,id=$PHONE" \
  -derivedDataPath "$TMPDIR/MilestonesQA" build-for-testing
python3 Tools/playtest_guests.py "$TMPDIR"/MilestonesQA/Build/Products/Milestones_*.xctestrun "$PHONE" "$IPAD"
```

Append `--group "$THIRD" "$FOURTH"` for a four-simulator game. The host
combines two packs and starts Long Play. Three guests guess, two agree on
one gap, and all four vote to finish the rotation and check standings.

## After the prototype

Playtest the expanded pool for clue clarity, difficulty and coverage across
regions, eras and disciplines.
The [multiplayer plan](Design/Multiplayer.md) covers Competitive play,
additional game formats, accounts, private groups and scheduled challenges.
See the [collection roadmap](Design/Collections.md#future-design-work) for
academic trivia packs and sharing.
