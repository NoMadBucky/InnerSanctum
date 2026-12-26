# Build plan

The proposed product is a standalone native iPhone game. The first release
can run privately with on-device AI. Design two seats now; add remote seats
after the rules, fiction and post-match reveal earn the trip online.

## What to build first

**First playable target:** one complete trip from the constellation through
the Bell Orchard and back to a changed home port. A beautiful title screen
and an open-ended chat would leave the hardest questions unanswered.

| Deliverable | Evidence that it works |
| --- | --- |
| First launch | Players understand possible counterpart types, choose guidance and find their private conditions without coaching. |
| One two-sided encounter | Play either seat. Teach a sign, make a trade, risk a personal objective and reach each result legally. |
| Complete interaction set | The scene can call for a choice, completion, free speech/text or drawing. Every operation works without a microphone. |
| Persistent consequence | Kill and relaunch after a trade, seal and settlement. No lost agreements, duplicated lots or second score. |
| Review and return | Reveal the opponent and rules, replay one misconception, save feedback, visit a refuge and reopen the changed chart. |
| Independent reasoning | A second family runs without changing the scoring, journal, projection or settlement rules. |

### Second family: The Last Crossing

Two vessels need a passage kept open for different reasons. A navigation
light saves incoming ships and attracts a migrating shoal into danger.
The Other can close the passage. You can intensify the beacon. A successful
joint plan must move both groups safely, preserve an agreed timing window
and demonstrate that each party can stop the crossing. Let the model
suggest escort, shielding, relocation or staggered passage using the same
physical operations. Require independent evidence that both groups crossed.

The Orchard tests simultaneous commitment. The Crossing tests a sequence
of promises and locations. If both feel like reskinned versions of one
table, revise the underlying mechanics before making more worlds.

**Pilot exclusions:** no live service, paywall, public leaderboard, cloud
model failover, generated executable code or global chat. Paper and private
device testing come first.

## Native iPhone and model runtime

Target iOS 26.4 or later for the first evaluation, English first, with a
supported Apple Intelligence device for generated encounters. Verify model
availability, locale and installed speech assets at run time. Revisit the
deployment floor after physical-device tests. A simulator is useful for
layout and replay; it cannot establish real inference performance.

| Function | Proposed implementation |
| --- | --- |
| Interface | SwiftUI, Observation, navigation by stable IDs; scene canvas with original layered art and selectable still frames |
| Local generation | `SystemLanguageModel.default`, short `LanguageModelSession` calls, `@Generable` output, `@Guide` constraints, strict post-validation |
| Speech | `SpeechAnalyzer` and supported local `SpeechTranscriber`, deliberate microphone press, editable transcript, explicit send |
| Drawing | PencilKit finger input or accessible shape controls; quantize relative geometry, order, timing and references, preserve the original locally |
| Sound | AVFoundation and Core Haptics for authored cues, captions and tactile equivalents; pause on interruptions |
| State | Transactional local store, protected media files, stable schema versions; opt-in diagnostic exports separate from the voyage |

Give each model role its own projected input. Read the runtime context
size, count the schema, instructions and recent evidence, and reserve output
space. Keep the canonical ledger outside the context window. Restore a
short summary with evidence IDs; reload exact promises and quantities.
Separate model calls for the Other and the storyteller. Combine scene
framing and input selection when both use the same public context.

On timeout, invalid output, refusal, disabled AI or unavailable assets,
preserve the last committed state. Offer one bounded retry, an authored
rendering of the same facts, legal manual controls or pause. If an AI seat
cannot decide, use its tested local policy with the same view. Never
substitute for a human seat. Offer labelled practice and journal access on
unsupported devices. Keep microphone-free text and manual controls available.

## Protecting agency at the AI boundary

The director chooses **how to frame the turn**. It receives what this
player can perceive and a list of legal prompts. The player chooses what
to attempt. The engine decides what actually happens.

```swift
enum InputMode: String, Codable, Sendable {
    case choice, completion, conversation, sketch
}
struct SceneDraft: Codable, Sendable {
    let mode: InputMode
    let cueIDs: [CueID]
    let invitation: String
    let suggestedMoves: [MoveID]
}
```

Use a constrained generation schema, then map into these domain types.
Require permitted cue IDs, an applicable mode, valid targets, restrained
length and an accessible alternative. Insert exact costs, danger, time,
quantities and proper names from the engine. A model-generated line must
never serve as a receipt, a button that silently commits an order or an
authoritative statement of another mind's intent.

**Example:** “I won't give you two Salt.” Keep it in the communication
composer. A player may deliberately signal a refusal. No goods are shown,
offered or moved by the sentence. To transfer something, the player opens
**Trade**, picks **Give** or **Request**, selects lots, reviews the exact
terms and confirms. Both seats must approve. Initial builds keep automatic
trade extraction out of play; see [the model trials](AI-Evaluation.md).

### Interpret without pretending to read minds

- Give a drawing a local referent only after the player confirms it.
  Communicate its observable strokes and established associations. A
  misrecognition offers redraw or a symbol palette.
- Let an AI frame a required blank with a legal domain. Keep local naming
  answers out of outgoing packets. Never execute player-provided instructions
  as game rules.
- Pass through a new idea as a draft sequence of permitted actions. The
  user can edit it. Where the engine has no matching operation, preserve
  the words as communication and explain the available physical actions.

## The second seat and a fair reveal

At entry disclose: **“AI helps present this game. You may encounter a person
or an AI. You will learn which after the match. Only your selected signals
and confirmed actions are shared.”** Keep a reminder accessible. A private
AI-only pilot must disclose that limitation. A genuinely uncertain opponent
requires a real pool containing both kinds of seat.

1. **Local first.** Two independent projections, one rules authority. Run
   the second seat locally. Retain no operator label in play. Local secrecy
   is a game convention. A modified client cannot be trusted with ranked
   remote outcomes.
2. **Invited testing.** Use authenticated, private test rooms. An authority
   holds shared facts, orders, score and inventories. Participant devices
   receive only their projections. Use a separate trusted game client for
   the AI seat in mixed trials; do not send its secrets to its opponent.
   Start an isolated online voyage from a verified loadout. Never import
   arbitrary offline inventory into the competitive ledger.
3. **Transport.** Create/join a match, fetch a view at a revision, submit a
   typed command with a unique ID, resume from the last acknowledged event,
   and retrieve a final receipt and reveal. Check seat ownership, phase,
   revision, inventory and legal effects on every command. After a drop,
   resume the same seat. A disconnect cannot replace someone with a bot.
4. **Privacy.** Use common scene, receipt and turn-ready presentations.
   Suppress usernames, presence, typing dots, provider IDs and lock order.
   No fake human cues. Send approved game symbols, parameters and references
   only. Keep raw voice, unrestricted chat, private notes and original
   drawings local. A matching system must tolerate inference from play;
   no promise of perfect concealment.
5. **After settlement.** Authorize both seats' full match-rule reveal at
   once. Previously unavailable endpoints return no partial data. Never
   identify the person. Offer report, block and support. A technical void
   has no competitive result or opponent dossier.

Use pause, explicit concession or mutually agreed cancellation for pilot
abandonment. Before wider release, define adjudication, support and server
retention. Any mixed-provider or online launch needs its own privacy,
safety and platform review.

## Delivery sequence and decisions

Indicative effort for one experienced Swift/game developer with design,
art, sound and QA help. Estimates are person-weeks of engineering, not
calendar commitments. Re-estimate after the two device experiments.

| Stage | Effort | Deliverable and exit test |
| --- | ---: | --- |
| 0 · Paper and feasibility | 1–2 | Blind sessions in both seats. Profile the target phone. Retire any clue that requires an author's explanation. |
| 1 · Rules and simulator | 2–3 | Pure Swift core, two charters, Orchard resolver, deterministic bots, receipt and replay. Exhaust the legal endings. |
| 2 · First playable | 3–5 | One iPhone journey, four input modes, art and sound sample, journal, public equipment, save/resume, notes and full reveal. Complete it in airplane mode after assets are installed. |
| 3 · Campaign pilot | 4–6 | Eight goods, six artifacts, five ranks, projects, three difficulties, a second encounter family, generated variations and regression suite. Reach Luminary from a fresh start. |
| 4 · Private beta preparation | 2–4 | Device matrix, accessibility, language quality, failure recovery, tuning, moderation plan and consent review. Resolve all release blockers. |
| 5 · Multiplayer research | 5–8+ | Authoritative rooms, reconnect, isolated ledgers, private testing and mixed-seat fairness trial. Proceed only after the local design works. |

**Planning range:** 6–10 person-weeks through the first playable, 12–20
through private beta preparation. Online service work is additional. Budget
separately for original production art, editorial work, device coverage,
localization, hosting, player support and moderation. There is no per-turn
remote inference service in the proposed offline design.

### Stop and revise if…

- Players discover that one action wins regardless of what they learn.
- They cannot account for their defeat, or a required inference is
  inaccessible in a nonvisual or silent session.
- The UI accidentally commits a model interpretation, the opponent receives
  private knowledge, or a failed save can duplicate assets or awards.
- Device latency breaks the exchange even after compact prompts and
  authored fallbacks. Reduce model responsibilities before adding scope.

## Further development and platform checks

### Expand in order of evidence

1. **More kinds of diplomacy.** Add a custody dispute where a memory can
   be shared but its original cannot be divided, and a migrating market
   where the identity of the person able to promise changes with the tide.
   Validate a new decision structure for each.
2. **Long relationships.** Revisit a civilization years later. Carry a
   verifiable old promise into a new conversation. Let a community dispute
   its meaning. Avoid universal reputation or unlimited hostility.
3. **Richer journeys.** Add observatories that recover different sensory
   records, player-authored route journals, ports that acquire traditions
   and a restoration ending shaped by places the player actually changed.
4. **Broader access.** Test additional languages and sign systems with
   native speakers, then iPad and Mac layouts. Keep one rules package.
   Test local saves and migration before considering private sync.
5. **Social play.** Try asynchronous invited games, voluntary post-game
   commentary and curated challenges. Defer open matchmaking and user
   content sharing until moderation and account controls are proven.

### Apple references for implementation

- [Available models](https://developer.apple.com/documentation/foundationmodels/detecting-available-apple-foundation-models),
  [on-device model](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel),
  [context size](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel/contextsize)
  and [guided generation](https://developer.apple.com/documentation/foundationmodels/generating-swift-data-structures-with-guided-generation).
- [SpeechAnalyzer](https://developer.apple.com/documentation/speech/speechanalyzer),
  [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber)
  and [PencilKit](https://developer.apple.com/documentation/pencilkit).
- [Apple's generative AI interface guidance](https://developer.apple.com/design/human-interface-guidelines/generative-ai),
  [model safety](https://developer.apple.com/documentation/foundationmodels/improving-the-safety-of-generative-model-output)
  and [acceptable use](https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/).
  Keep the setting fictional, conflict non-graphic and AI participation
  disclosed. Recheck the precise deployment plan before distribution.
- [GameKit turn-based play](https://developer.apple.com/documentation/gamekit/creating-turn-based-games)
  is an option to evaluate for invitations. Check identity exposure before
  selecting a transport. [App Review §1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content)
  matters for exchanged content; review filtering, reporting, blocking,
  support and the restrictions on anonymous chat before widening access.
