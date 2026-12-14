# Milestones: A Snap History Game

**Find your place in history.**

Open `Chronology.xcodeproj`, select the Chronology scheme and run on an iPhone
in portrait or an iPad in either orientation (iOS or iPadOS 18 or later).
Choose New Game to inspect the dated opening card,
then Draw First Card to begin. Standard gives you ten scored guesses.
Choose Long Play before New Game to play without repeats until your third
miss or the last card in the deck. Each correct placement earns one point;
the opening anchor is free. Both modes let you inspect the final reveal.
Slide the continuous row of dated cards under the fixed center marker.
A flick coasts across multiple cards; when it settles, the marker and year
caption identify the proposed insertion gap. First, Earlier, Later and Last
also move the timeline.
Only Place Here commits. A correct guess grows the table; a miss shows the
correct gap. You can keep browsing after either result. Tap any dated card
to read about it, even on the final table. A gold pulse highlights Draw Next
Card or See Results when the reveal settles and you return from reading.
Reduce Motion uses a steady outline. A perfect round has eleven cards.
High Scores keeps the best five finished rounds per mode on this device.
Ties favor the newest score. If you make the board, See Results invites you
to sign with three initials. Skipping keeps the score unsigned.
The illustrated home screen puts the selected collection beside the title
in wide windows and underneath it in narrow windows.

## Collections

Tap the illustrated pack on the welcome screen. **Classic Mix** is the
original 322-card game. Eleven themed collections each have at least 52 source-linked
cards. Each built-in pack shuffles four illustrations
independently of the clues and keeps separate scores for each mode.

**All Things Wisconsin** mixes Wisconsin History, Green Bay Packers,
UW–Madison History, Badgers Sports History, Milwaukee Brewers and
Milwaukee Bucks. **Star Lake** includes
Vilas County. Open Learn More on the snowmobile patent card to inspect
Carl Eliason’s four original drawing sheets, even offline.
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

To make a pack, open the `…` menu on a themed collection and choose
**Download CSV**, or get the blank CSV at the bottom of Collections. Open it
in Numbers or Excel with Date set to **text**. Use `YYYY`, `YYYY-MM` or
`YYYY-MM-DD`, one event per year, for at least 11 years. Keep four digits
for early years: `0079`, `0044-03-15 BCE`. Prefix approximate years with
`c.` as in `c. 0550 BCE`. The game uses that estimate for placement and
goes straight from 1 BCE to 1 CE. Only Date and
Milestone are required. Details and an optional Source URL appear after
placement. Save as UTF-8 CSV, choose **Import CSV**, review and add it.
Select your pack to play. Its menu lets you change style, export or delete
the local copy. The style and scores stay on your device.

## Opening film

The 25-second newsreel plays once per launch. Skip Intro opens the home
screen immediately; Replay Intro starts over. With VoiceOver or Reduce
Motion enabled, startup goes straight to the menu. Replay remains available.

The app layers titles and a scripted Classic Mix turn over the film and
its soundtrack. Watch the gold marker line up between the first flight
and the opening of the Berlin Wall, then see Apollo 11 placed in 1969.
The demonstration uses the same rail, grading and reveal as a real round.
It ignores touches on the board and never records a score. To preview the
complete sequence, run the app; the MP4 alone lacks the SwiftUI layers.

The opening uses the app icon and NASA’s [lunar module Eagle in orbit](https://commons.wikimedia.org/wiki/File:Apollo_11_Lunar_Module_Eagle_in_landing_configuration_in_lunar_orbit_from_the_Command_and_Service_Module_Columbia.jpg).
The announcer uses Kokoro’s British voice Lewis (`bm_lewis`).
The stereo score uses recorded French horn, bowed and plucked cellos, and
timpani from [Versilian Studios Community Edition](https://github.com/sgossner/VSCO-2-CE)
(CC0). The first rebuild downloads the selected WAVs into `vsco/` beside the
source footage; subsequent builds use the cached samples.
To rebuild on macOS, save the NASA photograph as `Eagle.jpg` alongside
`kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from the
[Kokoro ONNX model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0).
Install FFmpeg and Python packages `kokoro-onnx==0.4.9`, `soundfile`,
`opencv-python-headless`, and `Pillow`, then run
`python3 Tools/build_newsreel.py /path/to/originals`. Keep the timings in
`StartupNewsreel.swift` in sync when changing the narration.

## Classic Mix sources

`Chronology/events.json` holds Classic Mix. Each clue names one event;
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
`testTabletRotationKeepsSelectedGap` to check both landscape orientations
and a rotation during a round. `TimelineTests` starts
at guess ten with ten dated cards, swipes toward the far end, jumps to Last,
submits a miss and checks the ghost at the beginning and the final score.
On a small phone, also try a slow swipe and a fast flick, revisit the reveal
after Learn More, and repeat with VoiceOver and Reduce Motion.

To run the engine checks from this directory without an iPhone runtime:

```sh
swiftc Chronology/{Round,ScoreHistory,CollectionDeck}.swift Tests/main.swift -o "$TMPDIR/chronology-tests"
"$TMPDIR/chronology-tests" Chronology/events.json
```

## After the prototype

Playtest the expanded pool for clue clarity, difficulty and coverage across
regions, eras and disciplines.
See the [collection roadmap](Design/Collections.md#future-design-work)
for social play and sharing.
