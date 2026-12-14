# Milestones: A Snap History Game

**Find your place in history.**

Open `Chronology.xcodeproj`, select the Chronology scheme and run on a portrait
iPhone (iOS 18 or later). Choose New Game to inspect the dated opening card,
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
to read about it, even on the final table. A perfect round has eleven cards.
High Scores keeps the best five finished rounds per mode on this iPhone.
Ties favor the newest score. If you make the board, See Results invites you
to sign with three initials. Skipping keeps the score unsigned.
The welcome screen plays a silent, bundled montage. Reduce Motion
shows a still; the player stops when the welcome screen is covered or inactive.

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

## Intro montage

Before the welcome screen, a separate newsreel plays once per app
launch. Replay Intro on the welcome screen plays it again from the beginning.
Skip Intro opens the menu immediately. Rules beside New Game opens the field
guide. With VoiceOver or Reduce Motion enabled, startup goes straight to the
menu; Replay Intro is still available. The Blonien Productions
newsreel pairs its narrated question with these public-domain sources:

- [San Francisco earthquake aftermath](https://commons.wikimedia.org/wiki/File:San_Francisco_Earthquake_aftermath,_1906.ogv),
  Market Street after the 1906 earthquake, Prelinger Archives (`quake.ogv`).
- [The first Wright Flyer flight](https://commons.wikimedia.org/wiki/File:Wrightflyer.jpg),
  John T. Daniels’s photograph of Orville Wright piloting the Flyer (`Wrightflyer.jpg`).

The announcer uses Kokoro's British male voice Lewis (`bm_lewis`) with British
phonemes for “Blah-nee-in,” second-syllable stress on *presents*, and a
midrange lift for the vintage newsreel sound.
Shots follow the recorded phrases without stretching or accelerating the voice.
The borderless hourglass opens in silence for 1.75 seconds. The fanfare then
plays for three seconds before the announcer enters. The gold frame fades in
with “A Snap History Game,” and the music ducks beneath the narration.
The stereo score uses recorded French horn, bowed and plucked cellos, and
timpani from [Versilian Studios Community Edition](https://github.com/sgossner/VSCO-2-CE)
(CC0). The first rebuild downloads the selected WAVs into `vsco/` beside the
source footage; subsequent builds use the cached samples.
The opening and closing titles fade in on their spoken cues. A question mark
holds for three seconds before the answer compares the Wright flight (1903)
with the earthquake (1906). The closing card stays up for the horn's decay.
Speech is rendered when building the film; the app only plays the audio track.
To rebuild on macOS, place the two source files named above together with
`kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from the
[Kokoro ONNX model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0).
Install FFmpeg and Python packages `kokoro-onnx==0.4.9`, `soundfile`,
`opencv-python-headless`, and `Pillow`, then run
`python3 Tools/build_newsreel.py /path/to/originals`.

The 14.5-second, 60 fps loop dissolves between five images:

- [Diamond Sutra frontispiece](https://commons.wikimedia.org/wiki/File:Diamond_sutra.jpg),
  868; International Dunhuang Project, public domain.
- [Under the Wave off Kanagawa](https://commons.wikimedia.org/wiki/File:The_Great_Wave_off_Kanagawa.jpg),
  Katsushika Hokusai, early 1830s.
- [First flight of the Wright Flyer](https://commons.wikimedia.org/wiki/File:Wrightflyer.jpg),
  John T. Daniels, 1903.
- [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg),
  William Anders / NASA, Apollo 8, 1968.
- [Mandela voting in 1994](https://commons.wikimedia.org/wiki/File:Mandela_voting_in_1994.jpg),
  Paul Weinberg. The photograph is cropped, panned and dissolved in the film.
  The montage is released under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

To rebuild the H.264 video and matching still, download the originals under
their linked filenames and run `python3 Tools/build_intro.py /path/to/originals`
from this directory with Pillow and FFmpeg installed.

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

Use Product > Test in Xcode with an iPhone simulator. `TimelineTests` starts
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
for the opening sequence, social play and sharing.
