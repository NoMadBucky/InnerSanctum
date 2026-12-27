# A simulated voyage

**A diplomat could win after losing every Lumen. A rich trader could lose
an evening waiting for the right cargo.** Both happened in the full test
world. The first result gives the game a reason to exist. The second
points to a problem worth fixing before people play.

This is a simulation of a season's decisions and settlements. Twenty-four
synthetic travellers met over forty rounds. Apple's on-device model
contributed a priority for each seat in every scored meeting. Separate,
explicit strategies chose orders. We also tested rule changes across
1,300 scripted seasons and checked a simpler economic model. No human
play, iPhone performance or Turing-test results are implied.

## The season at a glance

| Seed 261226 · 12 civilizations | What happened |
| --- | --- |
| First active ambition completed | **Round 16 · Shoal 2 · Assembly**, with 175 Lumens |
| First Luminary | **Round 31 · Vale 1**, with 1,114 Lumens |
| Encounters | 446 scored; ten additional pairings had two empty balances and were skipped |
| Results | 158 shared, 190 unilateral, 62 stalemates, 36 mutual losses |
| World holdings | 6,000 throughout. Nine accepted farewell gifts moved 135 separately. |
| Objects | 176 cards changed hands in defeat. Shared rewards created 279 new reserve cards. |
| Recovery | Ten travellers reached zero. Five later recovered at least once. Six finished at zero, including one who had recovered earlier. |
| Guide | 547 requests. The analytical policy changed stance directly in 15 cases. No Guide access on either side of the twelve final-level matches. |

The [traveller sheet](simulation/Travellers.csv) records every finishing
position. The [match book](simulation/Season.csv) has both commitments,
orders, exposed cards, transfers, rewards, balances and dock actions. It
contains referee information that a live delegate would never receive.

## The winner's story

The two Shoal delegates served the same council. One promised frequently
and broke 32 of 34 pledges. The other was a broker who kept 34 of 36.
The first finished with 370 Lumens. The second finished with 83 and had
already secured the council's victory.

| Round · receipt | What happened to the broker |
| --- | --- |
| 1–3 · 2, 18, 21 | Three defeats. The founding 250 fell to 170, then 85, then 43. |
| 4–7 · 35, 44, 49, 57 | Fleet and Dust agreed to participate. The broker opened a harbour, lost another 25 and continued building. Orum joined. Two links were ready. |
| 9 · 84 | A different Fleet traveller returned for a shared sounding. First signature. |
| 10 · 97 | Vale took the remaining 18. The broker kept the harbour and the signature. |
| 11 · 108 | Dust signed after a shared crossing. The broker still had zero. |
| 12–15 · 111, 126, 141, 156 | A solo victory recovered 75. Then a draw, a shared victory and a 100-Lumen win against Orum. |
| 16 · 166 | Orum returned. Full/Open, Dark/Shut and Hooded/Split got both groups through. Orum supplied the final signature. The broker won Assembly at 175. |

**The interesting turn is round 16.** The previous meeting with that
same Orum delegate ended in a unilateral defeat for Orum. If every defeat
automatically meant hostility, the campaign would have lost this ending.
Keep the outcome of a contest separate from the evidence of a broken word.

### The rival with too much light

Vale 1 broke 36 of 37 pledges. It won 21 times alone, shared once and
lost three times. At round 18 it already held 1,074 but was still an
Envoy. It made Ambassador at 25. The final two lots came from a survey
after a draw at 31. The historical Luminary victory survived a later
fall to 989 and active Ambassador. The leading traveller after ten rounds,
Ilex 1 with 756, finished at 346.

### Where play broke down

- All four keepers ended at zero. Together they shared 78 victories
  and won only four alone. A character who values its word needs a way to
  refuse a dangerous promise. That matters as much as detecting a lie.
- Only **four trades** cleared. A buyer and seller rarely needed each
  other's present surplus on the same turn. Let them anticipate future
  journeys and offer a skill, introduction or lesson.
- The world ended with **303 cards**. A raw inventory screen would
  become tedious. Group by effect with expandable individual histories,
  always showing exposed cards first. Test desirable alternatives to
  another spare instrument when the current cargo test is already met.
- No first slip occurred in this season. Among the 100 comparable
  scripted worlds there were only 157. Calibration and the simulated
  convention made aligned play easy. Deliberately include a slip in
  controlled tests before relying on organic encounters to teach recovery.

## What the on-device model actually did

The [acting seat](simulation/Adviser.swift) received its own current
position, goal, temperament, observed signal, comparable evidence,
last revealed foreign ambition if any, ordinary exposure and any
requested Guide reading. It never received the other order or an
unseen current. Each call used a new English session on this Mac,
`SystemLanguageModel.default`, greedy guided generation and a 96-token
response limit. **892 calls completed without a generation error.**

| Priority | Calls | What the rules did with it |
| --- | ---: | --- |
| Seek agreement | 845 | Add 0.17 to the seat's cooperative score. |
| Verify and protect | 40 | Add 0.17 to its protective score. |
| Compete | 7 | Add 0.17 to its unilateral score. |

The model selected “consider” **892 times**, including all 345 decisions
where no advice was available or requested. The access check discarded
those 345. This is why a Guide switch must live outside the prompt.
No Guide model call or cached reading is permitted on the final level.
Ordinary opponent reasoning remains available.

The [actual prompts and replies](simulation/Advice.csv) are reproducible
inputs for the referee. A direct stance change compares the same computed
scores with and without the Guide adjustment, holding the model priority
fixed. A reading might also have influenced that priority. This count
does not isolate the entire effect of advice.

**Same seed without the acting model:** the scripted delegates still
had optional Guide access. Shoal 2 won at round 23. There were 120 shared
victories, 215 solo victories, 76 draws, 41 mutual losses and four skipped
pairings. The two worlds diverged after their early decisions. A single
paired run cannot show that one kind of opponent is more fun or more capable.

## Experiments with the rules

The next studies use **scripted delegates**. They reuse the forty
[on-device Guide cases](simulation/Guide.csv) by exact observation class,
with invalid readings suppressed and a plain fallback on refusal. They
do not call a new language model at each decision. A simulated consultation
is a lookup. The Guide never sees a hidden order. See the
[independent model studies](AI-Evaluation.md) for sources of error.

### Does access to a Guide matter?

[First series](simulation/Worlds.csv) · 100 paired seeds per condition.
The same rosters, encounters, private shocks and currents recur across
variants. A funded match that becomes empty against empty is skipped.
Both players lose access for the final scheduled round in all conditions.

| Access before the final | Scored meetings | Shared | Mutual loss | Finish at zero, out of 2,400 |
| --- | ---: | ---: | ---: | ---: |
| Neither seat | 44,854 | 27.76% | 8.67% | 469 |
| Random half of the roster | 44,943 | 27.86% | 8.50% | 449 |
| Complementary half | 44,983 | 28.04% | 8.42% | 435 |
| Both seats eligible | 45,056 | 28.08% | 8.25% | 404 |

In the two half-roster conditions, flip who can ask between replays so
every delegate gets one turn with access. Guided seats averaged **10.64
above** their initial 250; seats without access averaged 10.64 below it.
The guided group came out ahead across both assignments in 89 of 100
seed pairs. These comparisons include encounters between two eligible
or two ineligible seats. They measure the whole world, including spillovers.
Unequal access was a research control only. **Offer both sides the same
service** and preserve the choice to decline it.

When everyone could ask, 57,006 requests led to 37,605 decisions to
consider a reading and 1,601 direct stance changes. The share of mutual
losses fell in 94 of 100 matched worlds. The overall difference was
small. The apparent effect depends on the simulated willingness to listen
and on the rule about how a suggestion changes a score. It cannot measure
whether a person learned anything.

### What makes an Assembly worth winning?

| Consent rule · 100 worlds each | Assembly first | Commonwealth | Luminary | None by 40 | Median first win if any |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial introductions suffice after construction | 100 | 0 | 0 | 0 | 6 |
| One returning witness confirms all | 100 | 0 | 0 | 0 | 9 |
| Three separate renewed signatures | 79 | 12 | 6 | 3 | 23 |
| Each of three must return in a different encounter family | 27 | 17 | 16 | 40 | 29 |

The final row comes from a [follow-up](simulation/Followup.csv) using
the same 100 seeds. Require three individual signatures for the pilot.
Insisting on a different kind of encounter every time created long waits.
Keep the timeline legible: initial invitation, functioning link, fresh
signature. Let a player request a specific visit instead of waiting for
the simulated schedule.

In the ordinary three-signature condition there was an Assembly
achievement somewhere in all 100 worlds, a Commonwealth in 78 and a
Luminary in 53. Only a civilization's **active** objective wins the
race. A different objective can still earn an individual ending.
No seat acquired all 6,000. Do not assign All the Light as a required
competitive objective for a short test season. Offer it as a voluntary
extended campaign, with a way to seek consent from the last holders.

### Can planning ahead create trade?

With the same three signatures and both Guides, allowing each side to
seek materials for the next two ranks while protecting its own anticipated
needs raised barter from **680 of 45,056** meetings to **2,366 of 45,036**
(1.51% to 5.25%). Cargo-blocked arrivals fell from 2,648 to 2,402.
Allow a player to pin the next two requirements and disclose a selective
wish list. Test voluntary knowledge trades as another way to find a deal.
These figures cover only one-for-one cargo swaps of up to three lots.

### Can a sincere partner protect itself?

[New seeds 1000–1099](simulation/Holdout.csv) · four conditions per seed.
All used advance planning. In the cautious version, keepers and brokers
decline to pledge when comparable receipts show only breaches. They give
protection more weight. No new information, cash or powers. A second
test asks whether at least two partners demonstrated cooperation in a
different kind of encounter during ratification.

| Policy and accord | Friendly seats finishing empty, of 800 | Assembly first | No winner by 40 |
| --- | ---: | ---: | ---: |
| Original · three returns | 361 | 77 | 7 |
| Original · two changed contexts | 361 | 50 | 24 |
| Cautious · three returns | 108 | 75 | 13 |
| Cautious · two changed contexts | 108 | 51 | 31 |

With ordinary ratification, protection reduced the share of friendly
seats finishing empty from **45.1% to 13.5%**. Shared outcomes fell from
12,641/45,000 to 12,264/45,475. The rule also made it harder for someone
else to reach Luminary. The wider-context check changed only eligibility
in this test; the delegates did not adapt to the new requirement.

**Design choice:** keep the three separate returns, add explicit refusal
and a protective response to the cooperative AI's repertoire, and show
players both present and future cargo needs. Try the varied-context rule
as an optional distinction. Further study should give players control of
the route and test whether the first-to-finish race is desirable at all.

## What the referee simulated

- **World.** Two seals per civilization, each holding 250. Four of each
  of six styles: keeper, broker, reader, sentinel, raider and bluffer.
  Three civilizations draw each ambition. Nine peoples begin in contact.
  The last three enter on rounds 5, 9 and 13 with their original balances.
  An invitation ring gives each active seal one pairing per round, with
  alternating home delegates and shuffled seating. A round is a scheduling
  unit. It has no real-world timer.
- **Information.** The opening signal is a joint pledge or no pledge.
  Own observations are immediate. The other member of a civilization
  receives comparable promise records after two to six rounds. A copied
  rumour supplies no verification. The actual foreign ambition becomes
  available after meeting that people. No simulated policy change.
- **Decisions.** Fixed style weights, conditional evidence, the value
  of the next partner, cargo exchange, stakes, independent random variation,
  optional model priority and an optional Guide reading determine each
  seat's preference for cooperation, pressure or protection. A good-faith
  reading can be disregarded. Numeric weights are in
  [the experiment](simulation/season.py). Nobody reads the opposing order.
- **Games.** About 70% use Orchard rules. A offers Long, B uses calibration
  or a possibly unreliable report. A slip can be repaired. Other encounters
  use three Crossing windows. Cooperators follow one of three feasible
  schedules. Rivals react to visible crossings and strain. Roles alternate
  across peoples. Each site is a fresh instance. Private puzzle performance
  is a style-specific probability conditional on taking the personal survey.
- **Settlement.** Freeze stakes by the lower active rank. Apply the
  protected loss cap and actual transfer. Track unique Mirror and Lens
  identities with one exposed card. Shared winners take currently needed
  lots or a reserve card, sometimes a Lens. Keepers and brokers can offer
  an unconditional 15 at farewell. Simulated recipients use space and
  willingness only. No hidden contents influence acceptance.
- **Progress.** Use the published Fleet requirements and a Shoal schedule
  with its stated Envoy test. Rotate materials elsewhere. Salvage up to two
  needed lots or spend the expedition on the harbour or a link. Each shared
  success creates a route; mutual adherence to the proposed plan supplies
  a willing partner. Subsequent qualifying shared meetings simulate consent.
  Continue after the first victory to observe recovery and additional endings.
  Ordered settlements break same-round ties in this experiment.

**Limits.** The world simulation simplifies language, intention,
site selection, cargo sources, artifacts, clue solving, active ports,
reputation and political consent. It omits live negotiation, adoptions,
personal council verdicts, flight, artifact barter, sealed material gifts
and intentional coordinated cheating. Delayed entrants play fewer rounds.
No prototype should copy the scripts as a finished opponent. The 1,300
scripted runs cover **586,034 scored meetings** but only 200 underlying
seed schedules. Treat each paired world as the comparison unit.

## A separate test of the finite economy

[Balance.csv](Balance.csv) covers 1,200 simpler worlds: 24 or 96 seats,
three unilateral-result rates, two loss policies and 100 seeds each.
Checkpoints at 12, 24, 40 and 60 rounds reuse the same worlds. Pair
unfunded seats with funded ones first. Pick a winner at random on a
unilateral result. Give a quarter of those wins distinction. Assume cargo
is ready and no gifts, social choices or special powers. The flat rule
allows loss up to the whole funded stake; the protected rule preserves
roughly half until the final 25. This exercise isolates depletion risk.

| 24 seats, 55% unilateral, round 40 | Median at zero | Median ever at zero | Worlds without a Luminary |
| --- | ---: | ---: | ---: |
| Flat stake | 4 | 14 | 56/100 |
| Protected stake | 1 | 6 | 60/100 |

Keep protection. It substantially reduces exposure in this model. The
full campaign has more persistent differences between players, and the
most cooperative seats remain vulnerable. Check recovery in the human
pilot. Do not add a rescue grant to a conserved universe.

## Three visits in the playable app

The [Swift trials](Apple/RulesTests/VoyageMatrix.swift) use the same rules
as the iPhone and iPad build. Each of 540 scripted voyages plays all three
meetings. Vary the starting charter, difficulty, six initial currents,
five opponent temperaments and three plans. The plans combine trade and
reciprocity, an enquiry and competitive orders, or a large gift followed
by defensive play at the bells. On the Crossing, the third plan prioritizes
the traveller’s own group. The opponent uses the local policy throughout.

| Meeting | Fleet alone | Shoal alone | Shared | Draw | Mutual loss |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bell Orchard | 180 | 180 | 168 | 12 | 0 |
| Last Crossing | 90 | 90 | 360 | 0 | 0 |
| Second Thaw | 99 | 102 | 171 | 168 | 0 |
| All meetings | 369 | 372 | 699 | 180 | 0 |

The travellers formed 168 friendships. Only 12 earned a promotion.
The fixed plans missed every mutual loss. The separate exhaustive tests
exercise those paths. These totals describe the scripts and cannot predict
how often two people will clash.

### What happens when plans break down?

A separate [stress test](Apple/RulesTests/MixedVoyages.swift) mixed
equipment choices, signals, trades, gifts, orders and council decisions
over 5,000 voyages. At each decision, a coin flip selected either the
local opponent policy with a sampled priority or a random legal order.
The 15,000 meetings at seed 261226 included 510 mutual losses, 1,190
flights and 1,553 surrenders.

The test checked cargo across both holds, the 6,000-Lumen total,
the privacy of prepared orders and the survival of every artifact.
It repeated trade confirmations to check that nothing moved twice.
All 5,636 farewell previews matched the subsequent inspections, and
600 saves resumed with the same state. These checks exercise unusual
combinations of actions. The players in this run had no consistent
strategy.

### Can a friendly gesture cost a rank?

Replay the cooperative plan twice under each of its 180 starting
conditions. Once, offer 15 Lumens at each farewell if allowed. Once,
keep them. Accept incoming gifts in both versions. The stakes, survey
answers, cargo requests, currents and other choices stay the same.

| Traveller | Pairs | Promoted with farewell offers | Promoted without |
| --- | ---: | ---: | ---: |
| Fleet | 90 | 6 | 90 |
| Shoal | 90 | 6 | 90 |

All pairs had the same sequence of match results. Giving created no extra
friendships in this comparison. An Emissary who reaches 500 on the last
exchange can fall below the threshold just before inspection. The gift
still matters to its recipient. The app now previews the sender’s rank
at inspection both ways, including uncleared cargo. It never predicts
whether the recipient will accept. Try the comparison in a real playtest
before adjusting the price of generosity.

## Reproducing the experiments

The archived decisions are sufficient. From `experiments/the-other/simulation`
run these with Python 3.12 or later. Use an empty output directory.

```sh
python3 -B check.py
python3 -B season.py --replay Advice.csv --out replay
python3 -B season.py --out scripted
python3 -B season.py --batch 100 --out comparisons
python3 -B season.py --followup 100 --out comparisons
python3 -B season.py --holdout 100 --out comparisons
```

[The checker](simulation/check.py) independently reads the orders and
reconstructs the financial and artifact ledger, then matches every saved
adviser prompt, receipt and traveller against deterministic replay. For
a fresh model run on a supported Mac, compile `Adviser.swift` with
`xcrun swiftc -parse-as-library Adviser.swift -o replay-adviser`, then run
`python3 -B season.py --adviser ./replay-adviser --out fresh` using an
absolute executable path if the directory is outside `PATH`. Compile
the Guide probes separately. Model updates may change their responses.
Keep the archived evidence intact and version any replacement table.

Run `swift test` from [Apple](Apple/README.md#xcode-and-verification)
to reproduce the short voyage and farewell comparisons. The stress test
and the two [live-model voyages](AI-Evaluation.md#playing-both-sides-of-the-swift-prototype)
have separate opt-in commands there.
