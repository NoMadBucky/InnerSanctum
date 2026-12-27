# Playtesting and quality

The purpose of the pilot is to discover whether a person can form a theory,
act on it and later recognise the consequences. Winning is one observation.
How a player explains a surprise is often more useful.

## Save a Note

**Available in the [local app](Apple/README.md):** written or recorded
notes, optional local transcription, tags, urgent review, editing, undo,
deletion, counts and selected exports. Review also shows response times by
role and how often the local model contributed. The notebook can export
metadata and optional written text. Recordings stay on that device.
Replay links from individual notes, cross-tester aggregation and remote
collection are future work.

Put **Save a Note** in the same accessible position throughout test
builds: departure, encounter, drawing, trade, journal, map, receipt and
reveal. Use a different control, label and capture session from speaking
to the Other. Tapping it bookmarks the current moment before opening
anything. Keep the current player draft intact.

1. **Write** or **Record**. A recording has a visible indicator, elapsed
   time, stop, listen, replace and delete. Ask for microphone access only
   on use. Offer text when denied. Stop cleanly on interruption.
2. **Review.** Offer an editable on-device transcript where supported.
   Save text, audio, or both by explicit choice. If transcription fails,
   offer the recording and a text field. Never discard an accepted note
   because the model is unavailable.
3. **Tag if useful.** Delight, confusing rule, bad inference, unfair result,
   missed clue, pacing, accessibility or technical problem. Add severity
   and what you expected. Tags are optional.
4. **Save privately.** Confirm “Saved to test notebook” with Undo. Return
   to the same screen and draft. A note cannot send a signal, consume a
   turn, change trust or expose who is playing. In a remote game, buffer
   incoming events while editing and indicate changes on return.

### What a useful note looks like

> **Trade · exchange 7 · before reveal**  
> “I thought the open arc meant I was showing a sample. I didn't realise
> the offer was visible until they recoiled.”  
> Tag: confusing rule. Expected: preview first.

The tester can revise a note or add a second one after seeing the rules.
Keep both timestamps. In a future build, link each note to its permitted
replay point. Preserve the difference between a first impression and a
later interpretation.

## Reviewing feedback together

**Storage.** Keep a separate, protected local notebook. No notes, raw audio
or transcripts go into a character prompt, another player's view, the
story archive or automatic crash reporting. Exclude test recordings from
backup. Provide deletion per note, per recording and for the entire pilot.

| Field group | Data |
| --- | --- |
| Identity | Random note ID, study-local tester alias, build, rule and prompt versions |
| Bookmark | Local match alias, turn/event ID, screen, before/after reveal, input mode and time |
| Context | Rank, difficulty, scenario family, approved visible event codes, model status and latency bucket |
| Feedback | Optional tags, severity, edited text, transcript, optional local audio reference, consent and revision |
| After settlement only | Separate research join to result and counterpart type for consenting testers |

**Export.** Show a preview. Export selected notes to JSON Lines for analysis
and CSV for sorting. Omit written feedback by default. Leave out device
identifiers, paths, original drawings and unshared game text. If a tester
includes written feedback, ask them to remove personal details first.
Escape spreadsheet formula prefixes. In this pilot the system file picker
saves the export. Audio stays on the device. A tester can withhold a note.
Any future central collector needs separate authorization,
access control and a deletion process. Proposed retention: delete shared
audio after review or 30 days, derived pilot notes after 90 days.

**Review cadence.** Join only consented, settled test data. Deduplicate by
note ID and revision. Group by build, scene, seat, difficulty, input,
opponent type and before/after reveal. Count distinct affected testers
and encounters alongside note totals. Use eligible exposures as the
denominator when available. Label counts without exposure data.

Every week review raw examples behind the most common themes. High severity
privacy, mistaken orders or lost progress bypass the queue. File each
decision with owner, test fixture, version and follow-up. A model may
suggest clusters from consented redacted text; a person verifies them.
Suppress tiny identifying groups in shared summaries.

## Logic checks on this proposal

These are calculations on the printed rules. They are separate from
implementation tests and observations of real players.

### Bell Orchard outcomes

There are 16 first order pairs. Fourteen finish immediately; two slips
each open 16 final pairs. Enumerating all **46 terminal paths** gives
6 shared wins, 15 Fleet wins, 15 Shoal wins, 3 stalemates and 7 mutual
losses. Swapping seats mirrors the winner. Paths have unequal probabilities;
these counts are not estimates of how often a result will occur.

### Stress the reward for unilateral skill

At rank I, with both sides funded, no distinction and the right rhythm
known, compare three plans. Values are your net Lumen changes.

| Rival policy | Always Open | Always Drive | Always Brace |
| --- | ---: | ---: | ---: |
| Always Open | 0 | +80 | −80 |
| Always Drive | −80 | 0 | +80 |
| Always Brace | +80 | −80 | 0 |
| Uniform among the three | 0 | 0 | 0 |

The immediate monetary game alone gives no edge against uniform play.
Evidence of a habit is valuable. So are distinct non-monetary outcomes:
Open together yields two choices and a route. Drive together closes a site.
Compare what each tester believes the zero in each cell is worth.

**The Last Crossing.** An early prototype produced 427 sole wins for one
side and 80 for the other over the decision tree. With the revised seven
and seven objectives and new tide table, exhaustive enumeration gives
**721 terminal paths**: 222 wins for each side, 118 shared, 142 draws
and 17 collapses. A second clash in window two ends the sequence early.
These are counts of possible histories. Test whether the three-window
structure actually gives players time to change their minds.

### Progression pressure

At fixed Traveller stakes against fully funded strangers, reaching 1,000
from 250 takes ten ordinary sole wins or eight distinguished sole wins
without intervening losses. Against higher ranks, stakes can rise. Shared
wins and draws alone can never move 250 to 251. Gifts can. Measure how
often cooperation helps through materials, who controls the last few
Lumens and whether concentrated balances leave others with no useful
match. See the [two economy studies](Simulation.md).

### A linked trial with a decision at the end

**First rehearsal: six pairs on paper.** Give both the public pages, one
private card each and no worked example. Play one Orchard, switch seats,
change the clues and debrief. Record every request for an explanation,
misread quantity and occasion where someone believed they could not act.
Face-to-face play is ineligible for the identity quiz.

**Device pilot: twelve first-time players, three linked meetings each.**
Start six on iPhone and six on iPad. Balance the starting charter within
each group. Test regular and compact widths. Use English synthetic names
and a disclosed AI opponent. No comparison of human and AI detection in
this phase.

1. **Orchard.** Start with an inherited custom. Observe a warning, make
   or decline a bargain, lock orders and explain the result. Save the
   first private hypothesis before reveal.
2. **The Last Crossing.** Negotiate passage with the returning delegate.
   Compare a claim about the Ilex loom with a sourced report, decide
   whether to pass it on and make a home ruling. Check that cargo, earlier
   promises and discoveries persist. Ilex is a third people in the accounts;
   the pilot has two playable charters.
3. **Return unaided.** Announce the final level before entry. Revisit
   the Shoal workshop or a mirrored Fleet case. Present a local exception.
   Record whether the player retrieves the old rule, tests where it applies
   and changes a decision. The Guide stays unavailable for both seats.

Alternate the order of **Ask only** and **Offer readings** on the first
two contacts. Keep the right to switch off at any time. Record prompts
requested, ignored, useful, wrong or misunderstood with consent. This
sample tests comprehension; the change of scenario prevents a causal
comparison of Guide modes. Use repeated matched scenarios in a later study.

**Facilitator.** Read: “Play as you would alone. You can stop or pause.
I won't interpret the visitor. You can use any visible reference.” If
stuck, first record where the tester looked. Then point to the relevant
control, log the intervention and score that task as assisted. Never
suggest an order. Stop for exposed private data, unchosen transfers or
irrecoverable progress. A model failure offers the normal fallback; mark
its use. Do not silently restart a difficult fixture.

**Debrief.** Before reveal: “What do you think they wanted? What did you
risk?” After: “Which event changed your mind? Was a warning missing?
What would you do differently?” Offer a genuine stopping point after the
third meeting. Record a voluntary fourth destination and reason. Avoid
counting time spent hunting for a button as engagement.

**Decision to expand.** Require zero critical failures. At least 10/12
should explain one consequence with evidence unaided, 10/12 retrieve the
charter and a personal observation separately, 10/12 find the next cargo
test and save a private note, and 8/12 apply prior evidence to a changed
decision on return. Look for at least 8/12 naming a concrete unfinished
plan. Report each task separately with help, dropouts and platform. Missing
a threshold triggers a targeted revision and another small trial.

## Test plan and acceptance

**Local pilot · 0.1 build 2.** All 30 Swift tests passed in both Debug
and Release on the Mac with the model, voyage, stress and speech tests
enabled. The [six interface journeys](Apple/UITests/VoyageTests.swift)
passed on an iPhone 17e simulator and an 11-inch iPad Air simulator.
After the interpreter’s disclosure rules changed, the device check,
Shoal draft and private speech tests passed again on both sizes. On
each screen, cancelling an explicit disclosure and interpreting the
saved draft again restored the protective gesture.

The simulators exposed no compatible speech input format. They exercised
the typing fallback and preserved the synthetic voyage and notebook
byte for byte across reinstallation and diagnosis. The [physical device
checks](AI-Evaluation.md#spoken-drafts) used a synthetic voice. No tester’s
save or notebook was copied out to verify the update.

**Wider acceptance plan.** The following cases include future features.
Write tests before integrating the model. Record seed, approved content
version, player-visible event stream and expected receipt for each fixture.

| Suite | Required cases and pass condition |
| --- | --- |
| Rules | All 16 first pairs and 46 endings; order symmetry; first slip has no award; second slip loses both. Score each seat independently across ranks and distinction states. |
| Economy | Zero, exact limits and one above/below each gate; full hold swap; pledge then amend; reject double spend, invalid quantities, missing card, overcapacity, obsolete approvals and direct Lumen trades. |
| Campaign | One new rank at a time; loss and re-entry; 1,000 with wrong hold; no side Lumen changes; refuge from empty and full holds. Test normal, failed and partial expeditions. |
| Conservation | Sum to 6,000 after every match and accepted gift. Exercise 0, 1, 17, 25, 26, 50, 51, 90 and 250; exact versus excessive reservations, replay, decline, last Lumen and changing affiliation. |
| Spoils | Both choose independently on a shared win; no Lumen change. Check no cards, nominated reserve, multiple exposed cards, surrender, and each of the three flight draws. |
| Campaign secrets | Old reports survive an ambition switch. Verify all endings, concurrent qualifiers, invitations, adoption refusal, counters and signed-accord revisions. |
| Knowledge | Scope an old rumour, conflicting testimony, duplicate origins, a confidential correction and revoked access. Apply no service or credibility change twice. |
| Guide | Mirror human and AI views; allow direct disagreement; block forged observations, coercion, stale replies after Off, identity hints and every final-level request or cache hit. |
| Quiz | Genuine mixed assignment only. Skip, lock, relaunch, deep link, seat independence, missing class and confidence calibration. No reward, provider leak or second guess. |
| Visibility | Compare two states differing only in the opponent's secret. In-play projections, prompts, logs, screen-reader labels and network payloads must match until observable consequences diverge. Show all artifact penalties. |
| Persistence | Kill before and after trade, lock, receipt, note save and reveal. Retry twice. Reopen offline. Preserve one outcome and owner per asset, with no duplicated award. |
| Device | Compact and large screens, VoiceOver, large text, reduced motion, silent play, denied mic, interrupted recording, late model, low storage, thermal stress, locale change and model update. |
| iPad | Resize a window mid-trade, rotate mid-stroke, compare records with a keyboard attached, use finger and Pencil, restore after suspension and reject duplicate commands from a second window. |
| Remote | Duplicate, stale and out-of-order packets; simultaneous commitments; suspension, reconnect, intentional forfeit and blocked users. Never leak a pending order or replace a human silently. |

**Later mixed trial:** follow the [quiz protocol](AI-Evaluation.md#human-or-ai).
Separate counterpart identification from the quality of the interaction.
Every essential action needs an accessible alternative. A small private
pilot cannot validate population balance.
