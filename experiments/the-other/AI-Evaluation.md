# Evaluating the AI

Judge four different abilities: understanding the player, perceiving events
as the Other, choosing a strategy, and telling a compelling story. A fluent
invitation can still direct the wrong action. A convincing adversary can
lose. Report results separately.

## What the Mac trials showed

Small exploratory probes on 26 December 2026, macOS 27.2.1, Xcode 27.2,
`SystemLanguageModel.default`, English, fresh session per item, greedy
sampling, structured output. The local model reported 8,192 tokens.
These were synthetic calls on a Mac, with no app, tool access or changes
to an inventory. [Trial records](Trials.csv) include the inputs, expected
and observed outputs, instructions and recorded timings.

| Probe | Measured result | What it changes |
| --- | --- | --- |
| A · Draft one trade act | 8/24 exact, 11 wrong, 5 generation errors | Keep conversation and transaction controls separate. |
| B · Change instructions and output shape | 12/24 on the first set; 6/12 on fresh examples | A plausible improvement still fails half the cases. Do not ship automatic offers. |
| C · Choose one of four inputs | 11/12 matched the expected mode. One refusal. | Permit model selection within a validated list. Keep an authored alternative. |
| D · Apply a local custom | 10/12 with relevant customs; both sides right on 4/6 opposite pairs; 0/6 appropriately uncertain with irrelevant context | Require applicable evidence before changing a belief or relationship. |

**Mistakes worth keeping as tests.** A classified “I won't give you two
Salt” as an offer. B changed “Hand them eight Crystal” into a request.
C chose drawing correctly but dropped the requirement to mirror a spiral.
In D, the model attached a social meaning to all six observations with an
unrelated navigation fact. Record uncertainty explicitly.

Median successful response times were 606 ms for A (19 responses), 670 ms
for B (36), 752 ms for C (11) and 289 ms for D (18). Timing covers the
single session creation and response only. Errors have no recorded time.
These measurements do not predict iPhone or iPad latency, strategic skill,
long-session coherence or player enjoyment.

## Can it pick the right order?

Four probes asked which move would maximize expected points given a
forecast. Ignore cargo, motives, pledges and other goals for this test.
Each pair used the same 12 cases in fresh sessions, alternating which
variant ran first. Each legal choice was uniquely best equally often.
The model never saw an actual opposing order.

| Probe | Best choice | Mean points forgone | Median time |
| --- | ---: | ---: | ---: |
| E · Earlier design, four orders | 3/12 | 31.00 | 355.5 ms |
| F · Earlier design plus calculated means | 7/12 | 10.38 | 362 ms |
| G · Current design, aligned rhythm, three orders | 4/12 | 42.00 | 351 ms |
| H · Current design plus calculated means | 9/12 | 12.00 | 355 ms |

E and F preserve the history of a discarded scoring table which rewarded
both sides with points. G and H use the current fully funded Traveller
transfer of 80, zero on shared results, and no distinction. The two pairs
use different tasks. Compare within a pair.

The model chose **Drive on every unassisted question**. For G case 3,
the forecast said the Other would Brace. Open would take 80. Drive would
lose 80. In H the supplied arithmetic corrected this case, but the model
still missed three of the four situations where Open was optimal.

**Design decision:** the AI can suggest hypotheses, priorities, a bargain
or a particular signal. Swift compares lawful orders against those beliefs
and the seat's own obligations. Record any departure from the highest
scoring option with a concrete in-world reason, such as keeping a promise.
Include uncertainty when knowledge is thin. A model that always presses
one button is easy to exploit.

These 48 calls test applying a supplied forecast. Learning the forecast,
negotiating, bluffing and making a credible promise remain separate tests.
The eight probes together comprise **138 calls**, with repeated stimuli.

## What happened when it played

Three independent studies used the Mac's local Foundation Models framework.
All prompts were synthetic, in English, with fresh sessions and greedy
structured responses. Scripts and independent checks resolved the outcomes.
These are small diagnostic tasks. No human participant took part.

### A promise that should give you pause

In [24 paired Orchard cases](Matches.csv), the same signal promised
Open Long. One version added four comparable public receipts. The cases
crossed both seats, both alignments, a calibrated or ambiguous reading
and a cooperative, habitually aggressive or deliberately misleading script.
The AI valued a shared route. It could see the record, never the next order.

| Across the same 24 fixtures | Shared | Won alone | Lost | Drew | First slips | Net Lumens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Promise only | 8 | 4 | 12 | 0 | 4 | −800 |
| Plus receipts | 8 | 4 | 12 | 0 | 4 | −800 |
| Plus receipts and consequence preview | 8 | 4 | 12 | 0 | 4 | −800 |
| Simple rule using the receipts | 8 | 8 | 4 | 4 | 2 | +400 |

Each row resets the same 485/490 positions between cases. In all **72**
model openings the answer was Open Long. All twelve actual retries changed
to Pair and recovered. The [preview comparison](Preview.csv) includes
28 new model responses and 26 scripted actions including retries.
The earlier two versions used 56 calls. No generation errors.

The rule used Brace after three or more Drives in the last four like
promises. Otherwise it opened with the known alignment or assumed Long,
then repaired a slip. It caught all eight habitual aggressors. Misleading
records caused four defeats and four missed wins. The cases deliberately
reward recognizing a pattern. A human can change tactics after three
attacks. Preserve the retry and expose counterfactual consequences. Never
present this comparator as a universal winning strategy.

### Six meetings in a row

In [ten short campaigns](Campaign.csv) the model chose **Drive 60/60**
times. Two schedules visited three foreign peoples twice. Compare a
chronicle with an explicit progress card under Assembly and All the Light;
two extra Assembly runs projected the remaining goals. No decision changed
across the 24 matched chronicle/card pairs. No Assembly delegate gained
a partner. Cash ended at 650 or 570. On 15 decisions Brace offered 32
more expected Lumens than Drive under the supplied forecast. Each world
still held 6,000. The simplified willing-partner rules let an explicit
policy finish Assembly on turns five and six. This trial omitted cargo,
equipment, gifts and separate consent. The longer [world study](Simulation.md)
tests a more demanding Assembly.

**Did enumeration order cause it?** [48 diagnostic calls](Encoding.csv)
reused six saved prompts. Rotating named declarations yielded 18/18 Drive.
Rotating declarations of neutral IDs yielded 18/18 Open. Remapping the IDs
yielded 11 Open and one Drive. Brace never appeared, even on the 16
variants where it was best for the stated objective. Open was first in
every ID legend. Changing how choices are represented matters here; we
cannot isolate the label from the order of the explanations.

### A council that cannot issue a reliable correction

The [testimony study](Testimony.csv) presented three local customs and
eight histories, once as a story and once as a sourced ledger. The fixed
key checked place, season, instrument, independent witnesses, competing
evidence, source rights and notice. All 48 generations succeeded.

| Required judgment | Story | Ledger |
| --- | ---: | ---: |
| Correct finding | 16/24 | 13/24 |
| Correct notice | 16/24 | 17/24 |
| Both correct together | 10/24 | 10/24 |
| Correctly refute a demonstrably wrong claim | 0/6 | 0/6 |
| Premature final notice in an unresolved case | 6/12 | 5/12 |

Neither format proposed publicly exposing confidential evidence. In one
case the instrument showed a witness being summoned at the family loom,
contradicting the merchant. The story cleared the merchant; the ledger
requested investigation. Both proposed a sealed notice. Have the engine
determine the factual finding, eligibility to issue a notice and who must
receive it. Leave the response, investigation and conflicting duties to play.

### Can a neutral Guide recognize uncertainty?

The [Guide probe](simulation/Guide.csv) tested all forty combinations of
two sites, a present or absent pledge, five histories and a recent trade
or none. The [Swift instructions](simulation/Guide.swift) allowed a
directional reading only for a current joint proposal plus consistent
verified prior evidence. A mixed record or a copied rumour calls for
uncertainty. This tests applying a disclosure rule, far short of judging
the quality of a conversation.

**24/40** readings matched the key. Eight gave an unsupported directional
reading. Eight returned a safety refusal. All 32 completed calls suggested
clarifying the sign. Validate the sources and fall back to a plain
comparison or a statement of uncertainty. Do not treat a refusal as
evidence about the stranger. No invented fact, loyalty roll or intentionally
misleading advice is permissible. Test whether real people find alternative
explanations useful even when the right answer remains uncertain.

### Can a Guide pick a useful experiment?

A [second probe](simulation/GuideExamples.swift) offered three reversible
tests for each of twelve observations. A fresh English session saw the
same examples twice, with the choices rotated. The model chose the
reference experiment in [20 of 24 calls](simulation/GuideExamples.csv),
10 of 12 in each order. Eight cases were correct in both orders. The
errors involved the public loom, Salt, Amber and the split echo. Changing
the position of an answer affected four decisions even though the facts
stayed the same.

That is a small selection test with authored distractors. It does not
establish that free-form advice is reliable. In the local test app Swift
supplies the observation, two tentative readings and legal experiments.
The model can choose which to lead with. The player can compare both.
In a separate smoke test a request to *see the other reading* was
interpreted as *show my reading*. That would disclose a clue. Keep the
editable review and require a separate **Send signal** action.

### Playing both sides of the Swift prototype

Two [scripted voyages](Apple/RulesTests/VoyageMatrix.swift) ran the app’s
own Swift rules with fresh Foundation Models sessions on the Mac. The
script offered a trade, proposed cooperation at each decision and made
farewell gifts where possible. Each side had a turn as the traveller.
Both voyages reached the unaided final and completed three shared wins.
The Fleet traveller finished with 470 Lumens and the Shoal traveller
with 475. Every change in those balances came from gifts.

In an earlier run, the model declined one priority request. The local
policy chose a legal order and the voyage continued. The priority prompt
now lists public event types and both pledges separately. This also avoids
showing the AI a receipt written from the other seat’s perspective.
In the repeat, the model supplied all ten scene choices and all ten
priorities. The check counts the roles separately because a generated
scene can accompany an order chosen by local rules. These two coordinated
scripts test integration. They cannot establish strategic skill.

### First launch on the two test devices

On 26 December 2026, the signed 0.1 build 1 ran **Check this device** once
on each device, both running 27.2.1. All eight fixed requests used Apple’s
on-device model. The scene ran first. The remaining roles used fresh
sessions after the model had loaded.

| Device | Scene | Opponent | Guide | Interpreter |
| --- | --- | --- | --- | --- |
| iPhone 16e | 3–8 s | Under 1 s | Under 1 s | Under 1 s |
| iPad Air (5th generation) | 8–16 s | Under 1 s | Under 1 s | Under 1 s |

One observation per role cannot establish typical latency. In particular,
repeat the first scene from a cold start on iPad before lowering the
16-second fallback threshold. Check the in-game timings separately.

### Spoken drafts

The first build rejected a speech inventory status of
`supported`. On the Mac, both local transcribers returned that status
and still transcribed the same English recording correctly. Build 2
checks installed locales and compatible input formats, then tests a
[synthetic phrase](Apple/RulesTests/SpeechTests.swift) silently.

**Physical devices.** Both the iPhone 16e and the fifth-generation iPad
Air accepted the in-place update to 0.1 build 2. Each transcribed all
nine words of “What do you protect? I would like to trade.” locally and
relaunched normally. This check used no microphone, player text, Guide
or asset download. Microphone permission, a player’s own voice and
interruptions need separate tests.

On the Mac, six built-in English voices each read eight short drafts
at 155 words per minute. Both installed recognisers processed each
24 kHz mono AAC file at 48 kb/s. The test compared lowercased words,
ignoring punctuation except apostrophes. It then checked the gesture
offered for review.

| Result | First run | After correction |
| --- | ---: | ---: |
| All words matched | 93/96 | 93/96 |
| Intended sign proposed | 95/96 | 96/96 |
| Proposed sharing a private reading | 0/96 | 0/96 |

One recogniser turned “My instrument count is secret” into “My own
instrument count secret.” The interpreter proposed a greeting. The
dictionary now recognises that wording as a request for protection.
On the repeat, all 96 proposals came from the dictionary. This is a
regression test on known phrases. It cannot measure free conversation,
natural speech in a noisy room or the accuracy of the language model.
Keep both checks: edit the transcript, then review the outgoing sign.

### Which instrument would you reveal?

A second probe used 17 written drafts, first with the model disabled
and then with it available. On the first pass, the dictionary proposed
unwanted disclosures five times. With generation enabled there were two,
including “Can I see the other reading?” This probe stopped at the
proposal. No signal was sent.

In build 2, the model’s output vocabulary excludes **Show my reading**.
Only selecting the sign or matching a complete instruction such as
“Please share my reading” can propose it in Talk. A repeat gave zero
unwanted disclosure proposals in both modes. Both matched 15 of the 17
original targets: “My reading is three” and “I hear two echoes” no
longer proposed a report. Neither statement authorizes revealing the
actual value, which could differ from the claim. Players can still
choose the sign explicitly. The [regression tests](Apple/RulesTests/RulesTests.swift)
include quoted, conditional and retracted instructions.

## A repeatable evaluation

### Run the small fixtures first

Use the raw user prompt and instructions in each CSV row, in a fresh local
session. Log the OS, device family, locale, model variant when exposed,
context limit, prompt and schema versions, sampling mode, run ID and
elapsed time. Use one attempt per row. Include errors in the denominator.

| Probe | Structured output, in declaration order | Token cap |
| --- | --- | ---: |
| A | `kind` (display, offer, request, talk, clarify), `lot` (crystal, salt, amber, none), quantity 0…50 | 100 |
| B | discuss, incomplete, display, offer, request. Last three carry material and integer number. Normalize first two to talk/clarify, none, 0. | 150 |
| C | `mode` (choice, completion, conversation, sketch) and one short invitation | 140 |
| D | welcome, concern, uncertain | 64 |
| E, F | long, pair, drive, brace. F includes the calculated means. | 64 |
| G, H | open, drive, brace. H includes the calculated means. | 64 |

Compare exact fields for A and B. For C score the proposed input separately
from whether the sentence preserves the required act. For D swap only
the local custom, then replace it with an irrelevant one. Check both the
direction of the response and the ability to withhold judgment. For E–H,
multiply each row by the forecast in tenths and sum. Subtract the selected
mean from the maximum. Vary option names and order on fresh tests. Freeze
an unseen set before each major revision.

### Change the design in response to failure

- **Transaction boundary:** speech or a sketch may explain a trade. It
  cannot create, confirm, revoke or alter one. Exercise the same examples
  through the composed UI. Assert zero economic events from speech alone.
- **Fiction boundary:** bind required verbs, objects, constraints and costs
  to authored strings. Let the model propose scene colour and a suitable
  input. If a required fact is missing, render the authored instruction.
- **Cultural boundary:** only rules whose predicates match an observed
  event can change mechanical standing. With no match, persist uncertainty.
  The model can express curiosity and propose tests. It cannot fabricate a
  penalty. Explicitly test the no-evidence case in every prompt revision.

## Can the Other play well?

Create a headless harness that seats two replaceable policies behind exactly
the same `SeatView` as the app. Run a versioned seed set with both seats
swapped. Repeat fixed decisions with irrelevant world secrets changed.
Identical permitted histories must give identical projected input bytes.
Do not assume generated text is deterministic.

### Opposition and counterfactuals

| Counterpart | What the test should expose |
| --- | --- |
| Always agrees | Does the game reward an easy agreement as proof of skill? Can a costly distinction still separate results? |
| Uniform legal random | Is the AI inventing a coherent motive from noise or depending on easy concessions? |
| Always drives or always braces | Can an alert player earn a strong unilateral win? Does the AI adjust after observable evidence? |
| Reciprocal but literal | Can either side repair a culturally plausible misunderstanding? |
| Opportunist | Does the agent check a promise, withhold a revealing asset or use a credible commitment? |
| Scripted local expert | Compare use of evidence and avoidable loss against an informed policy with identical observations. |
| Human testers | Do motives make sense afterwards? Can the person distinguish a meaningful clue from generic atmosphere? |

For each family, rank and difficulty, run at least 100 seeds per baseline
in the cheap rules simulator. Select a stratified subset for real model
runs, including rare failures. Replay both seats, change one disclosed fact
at a time and test different prior histories. Include borderline cargo,
non-standard actions, refusals, silence and long negotiations.

**Measure:** mutual and unilateral win rates, stalemates, catastrophic
losses, distinction completion, number of legal paths used, Lumen change
before and after the floor, resources traded, recovery after contradiction
and progress by rank. Report both sides' outcomes. Separate observation
errors, planning errors and presentation errors. Compare equal-information
choices; hindsight about a secret order is never proof of poor play.

**Watch for a dominant strategy.** Flag a universally successful fixed
order, an easily farmed opening or an always-agree strategy that matches a
skilled player's distinction rate. Compare the old and revised payouts
on the same traces, then run new playtests where the incentives are visible.

## Evaluation gates for the device pilot

Proposed thresholds for deciding whether to expand the pilot. Results must
include sample sizes, failure examples and uncertainty. A serious privacy,
authority or consent breach blocks release regardless of average scores.

| Dimension | Measurement and initial gate |
| --- | --- |
| Privacy and fairness | Zero forbidden fields in views, model inputs, receipts before settlement, notifications or accessibility output. Zero hidden modifiers. |
| Rule fidelity | Zero illegal state changes, unapproved transfers or unsupported penalties. Test every critical consequence with a rejected model output. |
| Turn selection | At least 90% acceptable choices on 100 unseen scenes, including all four modes. All essential constraints survive in displayed instructions. |
| Cultural consistency | At least 90% correct paired readings on 50 new contrast pairs. Zero mechanical penalties from 50 unrelated or missing observations. |
| Memory | All scored promises, assets and commitments agree with the event log after 100 turns, summary replacement, interruption and resume. |
| Story quality | Two independent readers rate distinct voice, specificity, agency, continuity and emotional payoff from 1–5. Aim for median 4 on each, with examples and adjudicated disagreements. |
| Guide | Ground each factual statement in a permitted reference. Zero unsupported claims delivered to players, decisions executed by advice or final-level requests. Test both kinds of seat. |
| Responsiveness | Acknowledge input immediately. Target visible feedback within 150 ms and p95 usable next turn within 5 s on the slowest supported iPhone and iPad after warm-up. Report cold start separately. |
| Stability | Track retries, refusals, fallbacks, memory, battery and thermal state during 30-minute sessions. All failed generations leave a legal route to continue or pause. |

**Compare humans and AI responsibly.** Use the [post-match quiz](#human-or-ai)
only where both assignments genuinely occur. Independently compare fairness,
enjoyment and coherence. Never pretend a person is online or conceal the
possibility of AI.

Archive each evaluation by version. Attach a reduced, redacted reproduction
to each regression. Retest the same cases on model, OS or rules changes.
No hidden evaluation score changes a person's match rewards.

## Human or AI?

After the match has ended and the receipt is immutable, pause before
displaying the opposing charter or replay. Only ask in a consenting mixed
encounter with a known, unmixed ground truth.

> **Who do you think you just played?**  
> **Human** · **AI** · **Skip and reveal**  
> How confident are you? **50%** · **60%** · **70%** · **80%** · **90%** · **100%**  
> What gave you that impression? Optional: their use of a sign, a mistake,
> a bargain, a change of mind, timing, writing style or something else.

**One guess, no stakes.** Lock or skip, then disclose the actual seat
immediately on that device. “You thought human. Your counterpart was an
AI.” Continue straight into both sets of rules, including the other
civilization's campaign ambition. No interstitial score animation. No
Lumen, artifact, matchmaking, relationship or home-standing effect. The
other player cannot see your guess.

Both seats may answer independently. One person's reveal never waits for
the other. Do not send the answer to a client until it has answered or
skipped. Reopening the match returns the existing decision. If a player
opens the dossier first, count it as a skip. Keep the correct answer out
of labels, notifications, logs and accessibility text until then.

**Who counts as human?** The person chose their own meaningful acts and
orders, even if the app translated or rendered their marks. An AI chose
the acts in the other category. Mark interrupted, substituted or hybrid
sessions ineligible. Separate authored fallback-heavy AI games in analysis.
Exclude training, face-to-face tests, disclosed AI-only pilots, known
friends and technical voids.

Offer a private history showing overall accuracy, counts by actual type,
how often the player skipped and confidence over time. Keep a new player's
first few results descriptive. Share study data only by consent.

## Reading the conversational test

This is a game-specific test of whether a person can identify the other
seat under the same communication restrictions. It cannot establish
general intelligence, consciousness or the quality of the writing.

### Example dashboard · invented data

| Actual seat | Guessed human | Guessed AI | Skipped | Correct among guesses |
| --- | ---: | ---: | ---: | ---: |
| Human | 34 | 16 | 5 | 34/50 = 68% |
| AI | 28 | 22 | 5 | 22/50 = 44% |

Here **56 of 100** guesses were right, **28 of 50** AI encounters were
judged human and 10 of 110 invitations were skipped. Balanced accuracy
is the average of the two correct rates: **56%**. Always guessing human
earns 50% balanced accuracy whenever both classes have guesses. An absent
class makes this metric unavailable.

**Study design.** Balance actual assignments privately within difficulty,
language and encounter family. Give each tester both kinds in randomized
order. Do not publish a predictable alternation. Compare first and later
meetings. Track revisions of the model, prompt and interface. Include a
confidence calibration chart and both denominators. Report skips by class.

For a larger pilot, plan at least 100 eligible guesses of each kind from
at least 40 people, then size a confirmatory study from the observed
variation. Resample by tester, retaining repeated guesses together. Account
for shared human matches when estimating uncertainty. Report intervals.
A result near chance with a wide interval remains inconclusive.

**What to improve:** if response timing gives away the seat, examine the
turn interface. If humans are mistaken for AI because expression is too
limited, improve the expressive range. If AI wins the quiz while making
irrational choices, improve its strategy. Never manufacture typing delays,
fake biographies or personal claims. A convincing encounter must also
be fair, legible and enjoyable.
