# Milestones collection guide

Source review: 14 December 2026; Electronic Music & Synth History reviewed
16 December 2026. The starter CSVs in
[Collections](../Milestones/Collections/) are the files played and exported.
Each row has a source for its date. These are small editorial samples, not
complete histories. Classic Mix retains its separate Wikipedia credits.

## Collection targets

Aim for **52 source-linked cards in each of the thirteen themed packs**,
the size of a playing-card deck. Keep strong additions beyond 52. Surplus
cards in one pack do not fill gaps in another.
Count a card when its clue names one event, the link supports the stated
date at the displayed precision, and its reveal adds useful context.
Do not count Classic Mix, combinations, imports or duplicate phrasings toward the
target. The engine checks report the current counts from the actual CSVs.

| Pack | Cards | Coverage |
| --- | ---: | --- |
| World History | 52 | Six ancient wonders, Greece, Rome, medieval history and modern milestones |
| U.S. History | 53 | Colonial America, Revolution, Civil War, Reconstruction, early 1900s, both world wars, Black Tuesday, Vietnam and Gulf War |
| Green Bay Packers | 52 | Teams, championships, standout draft picks and quarterback transitions |
| U.S. Supreme Court | 52 | Landmark cases, reversals and judicial oaths |
| [AP U.S. Government and Politics](../Milestones/Collections/apgov.csv) | 60 | All five units of the 2026–27 course, including required texts and decisions |
| Movie History | 52 | Film openings, premieres and Best Picture winners |
| [Electronic Music & Synth History](../Milestones/Collections/synth.csv) | 52 | Musical telegraphs, tape experiments, synths, dance records and home studios |
| Wisconsin History | 52 | Tribal histories, labor, politics, weather and culture |
| UW–Madison History | 52 | Research, student life, campus landmarks and traditions |
| Badgers Sports History | 52 | Team and individual achievements in men’s and women’s athletics |
| Milwaukee Brewers | 52 | The move to Milwaukee, club records, ballparks and postseason runs |
| Milwaukee Bucks | 52 | Franchise origins, trades, draft picks, individual awards and championships |
| Star Lake | 52 | Star Lake and Vilas County |
| **Total** | **685** | **Thirteen complete packs** |

Keep the most prominent event for a given year within the pack. A second
story can enrich the reveal: the first Super Bowl is the Packers’ 1967 clue,
with the Ice Bowl in the note. Standard needs 11 distinct years.
Rodgers’s first start on September 8, 2008 is the Packers’ clue; Favre’s
last Green Bay game on January 20 appears in the reveal. Count playoffs.

## AP U.S. Government and Politics

The [College Board exam page](https://apcentral.collegeboard.org/courses/ap-united-states-government-and-politics/exam)
lists **Tuesday, May 4, 2027, Session 1** for the regular administration.
Use the [Course and Exam Description effective Fall 2026](https://apcentral.collegeboard.org/media/pdf/ap-us-government-and-politics-course-and-exam-description.pdf),
especially the unit outline (pp. 18–19), required documents (p. 25)
and required cases (p. 30). The [2026–27 update](https://apcentral.collegeboard.org/media/pdf/ap-us-government-and-politics-course-and-exam-description-clarifications.pdf)
adds Federalist No. 39, the Emancipation Proclamation, the Gettysburg
Address and core principles from Adam Smith’s *The Wealth of Nations*.
The pack’s **Subject materials** also links to [released questions and scoring](https://apcentral.collegeboard.org/courses/ap-united-states-government-and-politics/exam/past-exam-questions)
and [Bluebook practice](https://bluebook.collegeboard.org/students/practice).

| Unit | Cards | Example connections |
| --- | ---: | --- |
| 1. Foundations of American Democracy | 10 | Factions, federalism, the commerce power and federal grants |
| 2. Interactions Among Branches of Government | 20 | Congressional procedure, presidential power, judicial review and agency discretion |
| 3. Civil Liberties and Civil Rights | 12 | Incorporation, student speech, religious liberty and equal protection |
| 4. American Political Ideologies and Beliefs | 6 | Polling bias, free enterprise, fiscal and monetary policy |
| 5. Political Participation | 12 | Suffrage, the Electoral College, third parties, media and campaign finance |

Start each Details field with the topic and a separator, e.g. `AP 1.1 ·`.
The study view
groups the playable CSV by that prefix. All 13 foundational readings and
14 required cases appear in clues or explanations. The links in Source
support the dated event. Use **Companion texts and decisions** for the
related material: e.g., Baker and Engel share 1962; Citizens United and
McDonald share 2010. For Baker use the [March 26, 1962 decision](https://www.courtlistener.com/opinion/106366/baker-v-carr/),
not the argument year. The 1788 clue names the particular newspaper
printing of [Federalist No. 51](https://avalon.law.yale.edu/18th_century/fed51.asp).
Keep the exam date in the study guide, outside the playable timeline.

## Electronic Music & Synth History

The 52 years run from Elisha Gray’s musical telegraph patent in 1876 to
Berlin techno culture’s entry in Germany’s heritage inventory in 2024.
The four original illustrations show a keyboard at sunset, headphones,
interlocking waves and a patch panel. None identifies a particular model.

Wisconsin musician Derrick Woods’s
[“Loff”](https://derrickwoods.bandcamp.com/track/loff) card dates the
Bandcamp release to 23 December 2019. Woods describes a live jam but gives
no recording date. In combinations the usual
year priorities apply: the MIDI demonstration wins 1983, and Movie History’s
*Parasite* premiere wins 2019 when both packs are selected.

## Combinations and artwork

**All Things Wisconsin** draws from Wisconsin History, Green Bay Packers,
UW–Madison History, Badgers Sports History, Milwaukee Brewers and
Milwaukee Bucks (137 distinct years).
Star Lake is a separate local topic. Players
can add it explicitly in **Combine**, which also accepts personal packs and
Classic Mix. Selecting all 14 built-in singles yields 383 distinct years.
The game stores source IDs rather than duplicating cards.

Before dealing, keep one story per year. Review cross-pack conflicts in
[CollectionDeck](../Milestones/CollectionDeck.swift) when adding events.
For example, statehood wins over the founding of UW in 1848. Personal
entries take precedence over presets. Standard reserves a place for each
contributing pack when space permits, then fills and shuffles the hand.
If more than 11 packs contribute, sample 11 packs with equal chances.
Long Play draws from all distinct years. In the Wisconsin mix, the Brewers’
1982 pennant and the Bucks’ 2021 championship take their respective years.

The opening deal offers three titles without dates. The chosen card starts
the timeline for free. Sample the choices independently of the draw order
so the other two titles give no clue about the next guess.

Each style rotates through four shuffled designs without consecutive
repeats. Only the chosen opening card counts. Keep the art fixed through placement,
burn and reveal. Review illustrations against the entire pack: avoid
depicting any specific milestone, even on a different card. For example,
Classic Mix uses abstract ornament instead of lunar phases because several
clues concern the Moon. All Things Wisconsin uses landscapes and wildlife;
custom combinations use four tie-dye patterns. Never choose art or spoken
labels from the source pack, event or era of a hidden card.

The lead design animates on the selected home pack and on large cards in
play. Small tickets and gallery previews use still artwork. The lighting
follows the art on the larger card and stops with Reduce Motion.

### Wisconsin, UW–Madison, Star Lake and Twilight artwork

- **Wisconsin History.** The lead shows a dairy barn among the contour fields of
  the [Driftless Area](https://sah-archipedia.org/essays/regional/WI-01-0004).
  The other views show
  [manoomin harvest](https://glifwc.org/stewardship/ganawenindiwag-manoomin-anishinaabeg),
  [Apostle Islands sandstone caves](https://home.nps.gov/articles/nps-geodiversity-atlas-apostle-islands-national-lakeshore-wisconsin.htm),
  and a [Fox River paper mill](https://sah-archipedia.org/buildings/WI-01-OU3).
- **UW–Madison History.** The
  [Memorial Union Terrace](https://union.wisc.edu/visit/terrace-at-the-memorial-union/history/terrace-chair-history)
  sunburst chairs lead. The sailboats and library remain, followed by the
  [Memorial Carillon Tower](https://news.wisc.edu/music-returns-to-the-carillon-with-sunday-concerts/)
  in winter.
- **Star Lake.** A steam logging train joins the lake scenes, inspired by
  [Star Lake's railroad history](https://www.starlake.org/topic/railroads).
  It depicts a typical run without identifying the engine or the shipment.
- **Twilight.** The default import style uses a lamp and card catalogue, an
  open journal, a photo album, and a packet of letters. Imports can also
  choose any built-in style.

### Badgers Sports History artwork

The four designs use the same shuffle as the other packs. The dates on
the originals stay off the cards.

- **Dancing badger.** The dancer at the front right of the supplied
  `Badgers_Badgers.gif` comes from [Badgers](https://weebls-stuff.com/toons/badgers/)
  by Jonti Picking (Mr Weebl). The transparent
  `badger-dance` strip holds four poses. [PackArt](../Milestones/PackArt.swift)
  plays the original 450 ms loop on the selected cover and large cards.
  Thumbnails and Reduce Motion use the arms-up pose.
- **Field House.** The supplied photograph shows the terra-cotta W on
  the Wisconsin Field House. The two letters flanking the dancer were
  traced from that photograph. UW’s
  [history of the crest](https://onwisconsin.uwalumni.com/creating-the-badger-brand/)
  describes the architectural detail and the later academic logo.
- **On, Wisconsin!** The lettering, runner and credits come from the
  supplied march song cover (words by Carl Beck, music by W. T. Purdy).
  The title and runner sit side by side to fit the landscape cards.
- **Wisconsin vs. Pittsburgh.** The players come from Norman Todhunter’s
  [October 15, 1938 program cover](https://commons.wikimedia.org/wiki/File:Football_program_for_the_October_15,_1938_Wisconsin_versus_Pittsburgh_game.jpg).
  Wikimedia Commons identifies the illustration as public domain in the
  United States because the program was published without a copyright notice.

## Where to find and check dates

| Pack | Recommended sources | Editorial rule |
| --- | --- | --- |
| World History | [Wikidata](https://www.wikidata.org/wiki/Help:Dates) for candidates; [UN](https://www.un.org/en/about-us/history-of-the-un), [NASA](https://www.nasa.gov/mission/apollo-11/) and regional sources such as [South African History Online](https://sahistory.org.za/article/south-african-general-elections-1994) for confirmation. | Check the calendar, precision and event itself. Apollo 11’s launch and landing are different events. Expand early periods and regional coverage before adding more spaceflight. |
| U.S. History | [National Archives Milestone Documents](https://www.archives.gov/milestone-documents/list). Use the underlying record and transcript. | Separate adoption, signing, ratification and effective dates. The list is weighted toward federal records through 1965; supplement with local and later records. |
| Green Bay Packers | [Official timeline](https://www.packers.com/history/timeline) and [championship results](https://www.packers.com/history/championship-seasons). | Use game day, not season year. The team organized over two meetings; name the first meeting explicitly. |
| Milwaukee Brewers | [Brewers timeline by decade](https://www.mlb.com/brewers/history/timeline-1970s) and [Baseball Reference](https://www.baseball-reference.com/teams/MIL/). | Separate the purchase of the Seattle Pilots from Milwaukee’s first game. Check dates against box scores where the timeline repeats entries under adjacent years. |
| Milwaukee Bucks | [Bucks history](https://www.nba.com/bucks/history), [Basketball Reference](https://www.basketball-reference.com/teams/MIL/) schedules, transactions and box scores. | Use the day of the game or deal. Season URLs use the closing year, including for games played the previous autumn. |
| U.S. Supreme Court | [Supreme Court Database](https://scdb.la.psu.edu/data/) case-centered CSV by citation, modern and legacy, for discovery. Check [decision dates](https://scdb.la.psu.edu/online-codebook/date-of-decision/) against [U.S. Reports](https://www.supremecourt.gov/opinions/USReports.aspx) or scanned records. Use the [Court roster](https://www.supremecourt.gov/about/members_text.aspx) for justices. | Limit to this Court. Distinguish argument from announcement, confirmation from judicial oath, and an initial decision from a later remedy. Keep a reporter citation in the reveal. |
| Movie History | Wikidata publication date (P577) with place (P291), e.g. [Inception](https://www.wikidata.org/wiki/Q25188); [Library of Congress film registry](https://www.loc.gov/programs/national-film-preservation-board/film-registry/complete-national-film-registry-listing/) for years and [Academy](https://www.oscars.org/oscars/ceremonies/1929) for ceremonies. | Name the market. Festival premiere, theatrical opening, award ceremony and registry induction can all differ. Check competing release claims before publication. |
| Electronic Music & Synth History | [Bob Moog Foundation](https://moogfoundation.org/bob-moog-timeline/), [MIDI Association](https://midi.org/midi-history-chapter-6-midi-begins-1981-1983), artist discographies and label archives. | Distinguish patent grants, demonstrations and product launches. Date the original release in the named market, not a recording session or reissue. |
| Wisconsin | [Wisconsin Historical Society](https://www.wisconsinhistory.org/about/our-story/), [Census Bureau](https://www.census.gov/geographies/reference-files/2010/geo/state-local-geo-guides-2010/wisconsin.html), [Senate](https://www.senate.gov/states/WI/timeline.htm) and [Menominee Indian Tribe of Wisconsin](https://www.menominee-nsn.gov/culturepages/briefhistory). | Use the record closest to the event, including tribal histories. Distinguish an article’s publication date from the event described. |
| UW–Madison History | [UW–Madison timeline](https://www.wisc.edu/about/historical-timeline/). | Focus on campus and research. Include only exceptional athletics milestones with a wider university story. |
| Badgers Sports History | [National championships](https://uwbadgers.com/sports/2017/11/21/GEN_20140101400), [women’s athletics](https://uwbadgers.com/sports/2015/08/21/GEN_20140101396), [bowl history](https://uwbadgers.com/sports/2018/7/16/football-bowl-central-history) and NCAA records. | Cover multiple sports. Use the competition date rather than a recap date or a season label. |
| Star Lake, Wisconsin | Charles P. Forbes’s [history and bibliography](https://www.starlake.org/topic/history), [Vilas County](https://www.vilascountywi.gov/visitors/vilas_county_history.php) and [Wisconsin DNR](https://dnr.wisconsin.gov/sites/default/files/topic/ForestManagement/everyRootAnAnchor_094-StarLakeForest.pdf). | Check place and confidence. The overview says 1894 but the [railroad page](https://www.starlake.org/topic/railroads) says 1894 or 1895. Hold that card pending confirmation. Identify recollections as such. |

For ancient dates, retain the `BCE` suffix and mark estimates with `c.`.
The [Seven Wonders](https://www.worldhistory.org/The_Seven_Wonders/) include
the Hanging Gardens, whose existence and construction date are uncertain.
Leave them out of scoring. Use the approximate start of construction for the
[Lighthouse of Alexandria](https://www.worldhistory.org/Lighthouse_of_Alexandria/)
and completion for the [Colossus](https://www.worldhistory.org/Colossus_of_Rhodes/);
both were finished around 280 BCE.

The [Juneteenth card](https://www.archives.gov/news/topics/juneteenth)
dates General Order No. 3 in Galveston to June 19, 1865. Its reveal also
records the [Thirteenth Amendment’s ratification](https://www.archives.gov/milestone-documents/13th-amendment)
that December. The 1918 U.S. card dates the [armistice](https://www.theworldwar.org/learn/about-wwi/armistice).
Its reveal draws on the [CDC pandemic timeline](https://archive.cdc.gov/www_cdc_gov/flu/pandemic-resources/1918-commemoration/pandemic-timeline-1918.htm)
for the resurgence of influenza during Armistice Day celebrations and demobilization.
The [1929 crash](https://www.federalreservehistory.org/essays/stock-market-crash-of-1929)
spanned several days, so the clue specifies Black Tuesday.

For cases, compare [U.S. Courts](https://www.uscourts.gov/about-federal-courts/educational-resources/supreme-court-landmarks)
and [Street Law](https://landmarkcases.org/cases/). Link decisions to the
opinion rather than to a list. For Best Picture, use the ceremony date in
the linked awards record, even when the film premiered the previous year.

The [UW history department](https://history.wisc.edu/department-information/the-history-of-the-history-department/timeline-1905-the-wisconsin-idea/)
and [UW](https://www.wisc.edu/wisconsin-idea/) date Van Hise’s statement to
1905; [UW Press](https://uwpress.wisc.edu/Blog/2016/06/UW-Press-the-Wisconsin-Idea)
gives 1904. Follow UW for the clue. The [Morgridge Center](https://morgridge.wisc.edu/wisconsin-idea/)
credits McCarthy’s 1912 book with naming the idea.

For Star Lake, [Friends of Star Lake, The Resort Years](http://www.friendsofstarlake.org/resort-years/star-lake-wisconsin-history)
dates the Starr brothers’ choice of the sunset-facing lodge site to 1894.
The Olivers’ purchase is on hold: the [resort overview](https://www.starlake.org/topic/northstar)
says 1908, while [the lodge account](https://www.starlake.org/topic/oliver)
and Friends say 1909. The 1914 renaming is a separate event.

Carl Eliason’s [Sayner motor toboggan](https://sayner-starlake-cloverland.org/who-invented-the-snowmobile/)
dates to 1924. The Star Lake card asks for the **patent grant** on
22 November 1927. Learn More displays all four drawing sheets from
[U.S. patent 1,650,334](https://patents.google.com/patent/US1650334A/en)
and opens the [original public-domain scan](https://patentimages.storage.googleapis.com/a7/af/9a/da01e1a1b1be14/US1650334.pdf)
offline. Identify exhibits by their source URL: multiple packs can have a
1927 card. Never show dated source material before grading.

For Wisconsin, distinguish the [Gresham occupation’s start](https://www.menominee-nsn.gov/CulturePages/HistoricalInfo/TimeLine)
from [Brando’s subsequent visit](https://wisconsinhistory.org/record/image/W0133QC).
The [Gibson Les Paul debut](https://emke.uwm.edu/entry/les-paul/) dates to
1952; the [Waukesha experiments](https://hearinghealthfoundation.org/blogs/les-paul-wizard-of-waukesha)
were earlier. The [Capitol timeline](https://doa.wi.gov/Pages/CapitolTours/Capitol-History.aspx)
distinguishes the 1904 fire from the building’s completion in 1917.

Use Wikidata’s [CC0 structured data](https://www.wikidata.org/wiki/Wikidata:Licensing)
for discovery, keeping the item, qualifiers and cited record. Do not assume
linked images, other databases or prose share that license. Write original
clues, link to evidence and review reuse terms before bulk distribution.
Each starter row has one linked reference; a link is not a second-source check.
Adapted On This Day material stays in Classic Mix with its original source,
article, attribution and CC BY-SA link.

## Future design work

- **Returning players:** explore whether they should land on their last
  pack immediately after watching the [opening film](../README.md#opening-film-and-how-to-play)
  once. Keep Skip, Replay, VoiceOver and Reduce Motion paths.
- **Creation:** generate a draft from a topic with citations and a review
  step. Explore native Excel import, same-year precision and
  historical calendars. Avoid inventing exact days from approximate dates.
- **Multiplayer:** start with pass-and-play. Deal the same card to each
  player, hide their choices until everyone confirms, then reveal the year
  and award points together. Try a cooperative timeline next. For remote
  games, compare invitation links and optional Bluesky sign-in. Keep offline
  play available without an account.
- **Academic trivia games:** try a subject pack that pairs timeline cards
  with a set of quiz questions. Pilot it with AP U.S. Government: after
  placing a court decision, ask which constitutional principle it illustrates.
  Include the answer, a short explanation and a source. Let players choose
  timeline, quiz or mixed rounds and keep their scores separate.
- **Community packs:** explore opt-in publishing, private links, credit,
  corrections and versioning. Preview content, sources and style before
  importing. Keep local packs private unless the creator chooses to share.
