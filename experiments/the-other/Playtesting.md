# Playtesting and quality

The purpose of the pilot is to discover whether a person can form a theory,
act on it and later recognise the consequences. Winning is one observation.
How a player explains a surprise is often more useful.

## Save a Note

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

In the notebook a tester can jump to the permitted replay point, revise
their note or add a second one after seeing the rules. Keep both timestamps.
Never rewrite the player's original impression using information learned
later.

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

**Export.** Show a preview. Export selected notes to JSON Lines for replay
analysis and CSV for sorting. Default to redacted text and tags. Strip
names, device identifiers, paths, original drawings and unshared game text.
Escape spreadsheet formula prefixes. Attach audio only by a second explicit
choice. A tester can withhold a note. Use the system share sheet in the
private pilot. Any future central collector needs separate authorization,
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

Rank I, plain victory, gross change before the balance floor. Condition on
an agreed rhythm and compare three legal plans. A random three-plan policy
chooses Open, Drive and Brace equally. These are deliberately simple rivals.

| Rival policy | Always Open | Always Drive | Always Brace |
| --- | ---: | ---: | ---: |
| Always Open | +80 | +60 | −80 |
| Always Drive | −80 | −100 | +60 |
| Always Brace | +60 | −80 | +5 |
| Uniform among the three | +20 | −40 | −5 |

Against forced Drive, the earlier award gave the correct counter only +20.
Here it gets +60, or +100 with a verified distinction. Against a random
rival that can use **both** rhythms, the mean changes to +12.50 for a
fixed Open band, −15 for Drive and −23.75 for Brace, repeating your order
on any slip. This is a warning to test for players who always Open.

### Progression pressure

If every cargo check is already satisfied when needed, pure paths to
1,000 take 8 distinguished wins, 10 ordinary shared wins, 13 ordinary
solo wins or 200 stalemates. Cargo and losses can lengthen all four.
Measure early risk taking at zero, intentional stalemate farming, frequent
demotion, trade bottlenecks and whether distinction becomes automatic.
Preserve the small positive draw; restrict scored repeat fixtures and
match manipulation if they become profitable.

## Test plan and acceptance

Write tests before integrating the model. Record seed, approved content
version, player-visible event stream and expected receipt for each fixture.

| Suite | Required cases and pass condition |
| --- | --- |
| Rules | All 16 first pairs and 46 endings; order symmetry; first slip has no award; second slip loses both. Score each seat independently across ranks and distinction states. |
| Economy | Zero, exact limits and one above/below each gate; full hold swap; pledge then amend; reject double spend, invalid quantities, missing card, overcapacity, obsolete approvals and direct Lumen trades. |
| Campaign | One new rank at a time; loss and re-entry; 1,000 with wrong hold; no side Lumen changes; refuge from empty and full holds. Test normal, failed and partial expeditions. |
| Visibility | Compare two states differing only in the opponent's secret. In-play projections, prompts, logs, screen-reader labels and network payloads must match until observable consequences diverge. Show all artifact penalties. |
| Persistence | Kill before and after trade, lock, receipt, note save and reveal. Retry twice. Reopen offline. Preserve one outcome and owner per asset, with no duplicated award. |
| Device | Compact and large screens, VoiceOver, large text, reduced motion, silent play, denied mic, interrupted recording, late model, low storage, thermal stress, locale change and model update. |
| Remote | Duplicate, stale and out-of-order packets; simultaneous commitments; suspension, reconnect, intentional forfeit and blocked users. Never leak a pending order or replace a human silently. |

**Human pilot:** start with 6 pairs on paper, swap roles with a new clue
set, then invite 12–20 testers across the three difficulties on phones.
Observe without explaining. Before reveal, ask what they think the other
side needed. Afterwards, ask which clue changed their mind.

**Proposed readiness criteria:** no critical failures; at least 80% of
first-time testers explain a consequence and its supporting clue unaided;
at least 80% can find the next cargo requirement and save a private note;
each intended input works in an accessible alternative. Report counts
with denominators. A small private pilot cannot validate population balance.
