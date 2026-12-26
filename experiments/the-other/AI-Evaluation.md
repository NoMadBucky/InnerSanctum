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
These measurements do not predict phone latency, strategic skill,
long-session coherence or player enjoyment.

## Can it pick the right order?

Two further probes tested the most important decision in *The Bell Orchard*.
The bell has already cracked once. Another mismatch will break it. Suppose
you have a forecast for the Other's move. Which order maximizes your mean
Lumen change? Use the ordinary Traveller awards, before the zero floor.
Ignore all other goals for this test.

Both probes used the same 12 synthetic forecasts and the four legal
orders. Each order is uniquely best on three questions. A fresh session
received the payoff table and a forecast each time. We alternated which
version ran first. The model never saw an actual opposing order.

| Probe | Best choice | Mean points forgone | Median time |
| --- | ---: | ---: | ---: |
| E · Payoffs and forecast | 3/12 | 31.00 | 355.5 ms |
| F · Also show the calculated means | 7/12 | 10.38 | 362 ms |

The model chose **Drive on all 12** unassisted trials. In one case the
forecast was certain the Other would Drive. A Brace would earn 60. Driving
instead would lose 100. Giving the model the arithmetic corrected that
case, but left five other mistakes.

**One case where Drive is rational.** Suppose Long and Pair are equally
likely and the other orders have zero weight. Opening either way averages
−10: an equal chance of +80 or −100. Drive earns +60 either way, while
Brace loses 80. This is a good individual win against unpredictable play.
With clear evidence of a shared rhythm, both parties could do better.

**Design decision:** the AI can suggest hypotheses, priorities, a bargain
or a particular signal. Swift compares lawful orders against those beliefs
and the seat's own obligations. Record any departure from the highest
scoring option with a concrete in-world reason, such as keeping a promise.
Include uncertainty when knowledge is thin. A model that always presses
one button is easy to exploit.

These 24 calls test applying a supplied forecast. Learning the forecast,
negotiating, bluffing and making a credible promise remain separate tests.
The six probes together comprise **114 calls**, with repeated stimuli.

## A repeatable evaluation

### Run the six small fixtures first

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

Compare exact fields for A and B. For C score the proposed input separately
from whether the sentence preserves the required act. For D swap only
the local custom, then replace it with an irrelevant one. Check both the
direction of the response and the ability to withhold judgment. For E and F,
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

## Evaluation gates for the phone pilot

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
| Responsiveness | Acknowledge input immediately. Target visible feedback within 150 ms and p95 usable next turn within 5 s on the slowest supported phone after warm-up. Report cold start separately. |
| Stability | Track retries, refusals, fallbacks, memory, battery and thermal state during 30-minute sessions. All failed generations leave a legal route to continue or pause. |

**Compare humans and AI responsibly.** In a consenting mixed trial, before
reveal optionally ask which kind of counterpart the tester suspects and
why. Balance assignments, counterbalance seat and difficulty, and separate
interface clues from strategy. Report uncertainty and compare fairness,
enjoyment and perceived coherence. Indistinguishability is a research
question. Never pretend a person is online or conceal the possibility of AI.

Archive each evaluation by version. Attach a reduced, redacted reproduction
to each regression. Retest the same cases on model, OS or rules changes.
No hidden evaluation score changes a person's match rewards.
