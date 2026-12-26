# Code specification

Design contracts for an independent Swift project. Signatures illustrate
module boundaries. No implementation or server is required to read this plan.

## Authority and module boundaries

Use one SwiftUI target for iPhone and iPad and a local Swift package. The same
rules library can run in a command-line simulator, on the device and behind
an authoritative multiplayer service. Keep the rules independent of SwiftUI,
Foundation Models, network I/O and wall-clock time.

| Target | Owns | Can change the world? |
| --- | --- | --- |
| `EncounterCore` | Legal moves, projections, commitments, trade, resolution, score and advancement | Only through a validated transition |
| `EncounterContent` | Versioned scenario families, checking generated instances, clue and art catalogs | Supplies frozen starting definitions |
| `OtherMind` | Character hypotheses, priority suggestions, signal and scene proposals | An AI seat's policy submits legal candidates |
| `PrivateGuide` | Evidence-bound interpretations and voluntary reversible tests | Read only, separate session per seat; inaccessible on the final level |
| `WorldLedger` | Seal ownership, reservations, affiliations, accepted transfers, civic cases, reports, ambition versions and endings | One authority for each persistent universe |
| `VoyageStore` | Event journal, snapshots, assets, settlement receipts, migration | Persists accepted transitions |
| `EncounterSession` | One writer, serial command processing, local or remote transport | Commits through the core |
| `OthersUI` | Adaptive scene, journal, gesture editor, microphone, equipment, quiz, reveal, VoiceOver | Presents projections and collects consent |
| `TestNotebook` | Notes, redaction, export, test instrumentation | Read-only view of permitted context |

```swift
protocol Counterpart: Sendable {
    func propose(in view: SeatView) async throws -> Candidate
}
protocol Director: Sendable {
    func frame(_ view: SeatView, legal: [MoveID]) async throws -> SceneDraft
}
protocol Rules: Sendable {
    func view(_ state: MatchState, for seat: Seat) -> SeatView
    func apply(_ command: Command, to state: MatchState) throws -> Transition
}
```

`Transition` holds the new state, ordered events and optional terminal
receipt. No view gets to cast a generated sentence into a command. Use
typed identifiers, checked integer arithmetic, versioned `Codable` values
and `Sendable` messages. Publish a separate `RevealView` only for a
settled match. Compile the real rules in isolation before building the UI.

## Records that have to survive

| Versioned record | Required fields and constraints |
| --- | --- |
| `World` | World ID, total immutable supply, monotonic revision, seals, affiliations, chart permissions, first-contact reservations, ambition history and dated endings |
| `Seal` | Unique owner within world, current civilization, nonnegative integer Lumens, held exposure, gift reservations, pending match, adoption used |
| `Journey` | ID, seal reference, charter version, earned and active ranks, visited ranks, lots, artifact IDs, sites, obligations, survey credit, active match ID |
| `Charter` | Sensory transformations, meanings and exceptions, public signs, private valuation by quantity, storage and offence rules, starting hold, promotion predicates |
| `Scenario` | ID, family and rules version, seed, immutable facts, relevant public laws, two private briefs, triggers, ordered risks, evidence, goal tests, distinction tests, allowed effects |
| `MatchState` | Revision, phase, difficulty, public final-level flag, locked stakes and ambition versions per seat, objective facts, private states, manifests, charges, offers, sealed orders, pressure, pending receipt |
| `SeatView` | Own brief and observations, legal actions, shared marks and offers, both artifact manifests, own commitments, known risks and local journal references |
| `Belief` | Subject, proposition, for/against evidence IDs, confidence band, last revision, alternative interpretation |
| `Receipt` | Unique match ID, rule version, immutable result, evidence, both sides of a transfer, ownership changes, reward entitlements, provisional eligibility, applied revision, reveal reference |
| `KnowledgeEntry` | Reader, origin chain, claim, source, scope, dates observed/received, rights, evidence and contradictions, superseded version, jurisdiction, visibility |
| `GuideReading` | Observer, event and evidence revisions, question, cited references, tentative meanings, optional lawful test, local disposition, expiry |
| `DockReceipt` | Match ID, accepted reward, farewell transfers, actual arrival inspection, eligible cargo, charter and rank change, home assessment and expedition credit |

Each material lot has one owner, an integer quantity, provenance, seal
status, location and optional reservation. Each artifact has a unique
instance ID, owner, effect/version, public trigger, charges, cooldown,
equipment state and source encounter. Keep personal drawings in the
owner's local gallery. A traded card carries its approved public emblem
and provenance, never a link into another person's journal.

Use separate types for `WorldTruth`, `SeatView`, `PublicEvent`,
`PrivateEvent` and `RevealView`. Construct each projection from allowed
fields. Never serialize an entire state and ask the receiving model or
client to ignore forbidden fields. The counterpart provider, account
identity and transport diagnostics are absent from in-play views.

## Commands, time and recovery

```swift
struct Command: Codable, Sendable {
    let id: UUID
    let matchID: UUID
    let seat: Seat
    let expectedRevision: UInt64
    let body: Action
}
enum Action: Codable, Sendable {
    case signal(Signal), survey(SurveyID), use(ArtifactID, Target)
    case propose(Offer), accept(OfferID, UInt), cancel(OfferID)
    case sealGift(ParcelID), acceptUnseen(ParcelID), decline(ParcelID)
    case callDecision, lock(Order), flee, surrender
    case chooseReward(RewardID), finishFarewell
}
```

1. **Prepare → contact.** Validate both holds, public effects and difficulty.
   Freeze rules and rewards. Require the initial evidence and private
   survey opportunity before a decision can be forced.
2. **Contact → negotiation.** Alternate sent acts. Either seat can call
   after a response. New observations can trigger a warning or a scheduled
   event. A missed wall-clock notification cannot trigger either. Reading,
   composing, inspecting, accessibility controls and feedback are local.
3. **Call → orders.** Close outstanding revisions, honour the final reply
   and any public extension, then seal each side's action. Give both the
   same pre-order view of shared facts. After one locks, accept the other
   against that same decision revision. Resolve both together.
4. **Resolve → negotiate or settle.** Apply the published interaction table
   once, advance any pressure and issue warnings. A nonterminal slip returns
   to negotiation. A final result settles reservations, goods, effects,
   funded transfer, card movement, reward rights and history in one durable
   transaction. Never leave the loser waiting on a winner's reward choice.
5. **Settle → quiz or skip → reveal → farewell → dock.** Each seat claims
   its own reserved reward by ID once, with its own linked receipt. The
   departure preview shows potential qualification. Defer the official
   cargo and promotion check until the dock. Reload each committed step
   after a crash. Never replay generation to recover a decision.

Use a serialized Swift actor around a transactional SQLite store. Store
events, revision and receipt in one write; enforce unique command IDs and
one receipt per match. Duplicates return the recorded answer; stale actions
return the latest permitted view. Commit visible effects before animation.
Snapshot at decisions and after settlement. Store generated output,
selected action, seed and versions for replay. Test migrations with old
fixtures; preserve a recoverable copy until validation succeeds.

## Barter, settlement and promotion

An offer contains a version, proposer, two bundles of integer lots or
artifact instances, delivery event, optional approved condition and both
confirmations. Terms cannot mention Lumens, identity, external payments or
hidden variables. Reject negatives, overflows, duplicates, incompatible
seals, unavailable goods, unowned artifacts and overlapping reservations.

**Trade transaction.** Validate both final holds after the simultaneous
swap, including capacity penalties and outstanding reservations. Reserve
the outgoing goods and room for contingent deliveries. An amendment cancels
assent and releases the old reservation. Concurrent acceptance and
withdrawal resolve in authority order. A confirmed immediate swap moves
both bundles or neither. If a condition fails, unlock both bundles. At
settlement, apply the approved condition to the immutable outcome before
checking rank. Keep equipped powers frozen to the end of that match.

**At departure** lock both opening balances and active ranks. Use the
lower rank, capped at IV for continuing play. For each seat and each
ordinary or distinguished stake `S`, freeze
`limit = min(B, S, max(25, B / 2))` with nonnegative integer division.
Reserve the greater loss per seat. These amounts remain owned and cannot
be gifted. Show gain and loss limits, loadout, draw probabilities and
exposed IDs. Two empty balances mean labelled practice.

```text
in one world transaction keyed by matchID:
    if receipt exists: return it
    result = resolve(frozenFacts, lockedOrders, publicEffects)
    if continuing(result): append events; preserve holds; return
    settleConditionalSwapsOnce(result)
    cancelPendingOffersAndUnopenedParcels()
    if result has one winner:
        extra = playedToDecision && winner.objective.met(events)
        amount = frozenLimit[loser, extra]
        debitAndCredit(loser, winner, amount)
        if not earlyFlight or committedFlightDraw == 0:
            moveOneExposedCardIfAny(loser, winner, frozenPrizeDraw)
    if result is shared:
        for each winner: reserveIndependentChoice(winner, objective.met(events))
        openBothReturnRoutes()
    releaseMatchHolds()
    checkUniqueOwnersAndNonnegativeBalances()
    require(sumOfAllBalances == foundingSupply)
    appendWorldEventsAndImmutableReceipt()
```

Practice uses separate copies. A confirmed flight after both can act and
before the first call uses one uniform draw in `0...2`. Zero drops a
card. Surrender after the call and before either lock always drops one
if available. Neither earns distinction. Use uniform selection among
the frozen eligible IDs on a separate random stream. A slip preserves
the call history, alignment, targets and reservations.
Before contact, cancellation is unscored. A technical abort restores the
last safe state or suspends adjudication; it never awards a stalemate.

**Sealed gift:** reserve one owned free lot or a positive integer of free
Lumens exactly once per giving seat. The other side receives only an
opaque reference, common warning and uniform one-space eligibility. No
content-dependent size, error, preview, log or accessible label. Commit
acceptance and ownership atomically, then expose contents to the recipient.
Decline or expiry releases the lock without publishing it, even in replay.
Carry gifted cargo sealed through arrival. At farewell a previously unused
attempt may include released Lumens. Write a separate receipt. Reject a
price or condition. Process each monetary change and its consequences once.

**At port:** check the next unearned rank, its Lumen floor, every inclusive
minimum and maximum, and a completed encounter at the preceding rank.
Run the same check after clearing cargo on an expedition. Enforce separate
ownership for vault records, pledged goods and eligible cargo. Recompute
active rank from earned history and current balance. Count a gift against
maxima through inspection. Count only cleared lots toward minima.

## The campaign authority

1. **Ownership.** One ledger per world. Create the founding entries once.
   Fold member balances by affiliation; never add sums back to individual
   assets. A vault copy, restored device or held stake cannot create a
   second owner. No concurrent competitive encounters for one seal.
2. **Ambitions.** Store objective ID, effective revision and version per
   civilization. Lock at contact. A member sees its own; a foreign seat
   sees only explicitly delivered claims and previously revealed versions.
   Require no pending encounters for a change. Publish a new dated version
   only after the council's legal vote. Never invalidate a historical reveal.
3. **Victory.** Recheck personal concentration on every committed monetary
   transfer, personal rank at qualification, and Assembly on the third
   distinct current signature on one agreement with two functioning links
   and an open port. Count Commonwealth on qualifying foreign settlements
   in authority order. Reset on any intervening drop below the published
   share or route requirement, including gifts and changed affiliations.
   Treat thresholds as integer cross-products. Record all same-transaction
   qualifiers together. Continue play only in the same conserved world.
4. **Adoption.** Require an invitation, Trusted evidence, an unused adoption,
   Envoy or higher, at least 500, no unresolved deliveries or matches and
   the target charter's test for the current rank. In one transaction move
   the affiliation, recompute both sums, install current senses and rights
   and freeze the old archive at exit. Keep the owner and property intact.
5. **Evidence.** Store a witnessed incident once. Queue permitted copies
   with original ID, scope, rights, recipient, route and due step. Advance
   existing deliveries before new incidents. Apply a correction by replacing
   its contribution and forwarding it through the original distribution
   graph. Duplicate arrivals never count as witnesses. Derive a finding,
   allowed notices and service adjustment deterministically.
6. **Knowledge.** Project charter, home reports, personal records and
   manual separately for the [journal](Field-Journal.md). Key indexes by
   world, seal, time and authorization revision. Invalidate suggestions,
   search counts, cached previews and voice labels on any rights change.
   A training solution has no route into an unresolved encounter.

## AI Guide and private quiz

```swift
struct GuideView: Sendable {
    let seat: Seat
    let revision: UInt64
    let observation: EventID
    let evidence: [VisibleEvidence]
    let tests: [MoveID]
}
protocol Guide: Sendable {
    func interpret(_ view: GuideView) async throws -> ReadingDraft
}
```

Evaluate `!finalLevel && difficulty != .expert && preference != .off`
before building the view, consulting a cache, invoking a model, accepting
its result or displaying a reading. Discard a stale response. Use the
same projected interface for humans and bots. Each knows the Guide is
neutral, sincere and limited to visible evidence. Exclude opponent type,
unseen powers, private motives, pending gifts, orders, drafts, feedback
and internal solutions. The Guide has no command handle. Check references
and tests; frame interpretations as hypotheses. Optional use remains local.

**AI seat policy.** Forecast candidate opposing acts from observations,
uncertainty and that seat's local priors. Score each legal order against
possible replies using the published transition rules, its own valuation
of routes, gifts, risk, obligations and cargo, and its private ambition.
Keep unknown facts as alternatives. The model may propose priorities,
arguments, offers and tests. The policy can seek or reject advice. Never
add a secret optimal counter from the true opposing order. An authored
fallback uses the same evidence. Log only synthetic debug data by default.

**Quiz.** Store the true controller in a separate sealed assignment.
Use one record per match and answering seat: eligibility, reason for
exclusion, guess or skip, optional confidence, optional cue, lock revision,
revealed kind and study consent. In eligible sessions authorize the dossier
only after atomically locking the guess or skip. A dossier deep link locks
a skip. A duplicated answer returns the first record. An ineligible
session goes directly to reveal. The answer, provider and notes stay out
of every in-play projection, including the Guide. This feature cannot
change economic or social events.

## Generating a fair encounter

Build a small language of effects the engine understands: move or protect
a lot, reveal a fact to a specified observer, spend a charge, record a
promise, change access, alter a physical state, advance pressure, lock an
order, or satisfy a goal. A creative proposal can combine them. The
narrator cannot invent an executable power mid-encounter.

### Before either party sees the scene

1. Select a family, geography, resource problem, independent plans, two
   cultural interpretations and a shared opportunity. Each side needs
   something the other can supply. Give each a credible default action
   that threatens the other, plus a reason to hesitate.
2. Generate private rules and stakes from bounded definitions. Ensure
   each side's personal distinction is observable, optional, achievable
   without the other's consent and compatible with both routes to victory.
   Freeze the actual truth, counterparty limits and versioned rules.
3. Search the finite, consequential state transitions from the real two
   holds and loadouts. Collapse equivalent talk histories by facts,
   obligations, warnings and available actions. Retain a witness path to
   all five results. Verify that no one can secure joint victory alone.
4. Check each essential clue is observable before the risk; provide a
   second channel or safe demonstration. Test for contradictory cultural
   rules, unreachable cargo requirements, compulsory artifacts, actions
   that always win and endless forced loops.
5. Reject an invalid or over-budget instance. Use a prevalidated alternative
   that fits these holds. If none fits, offer a refuge without charging a
   result. Never loosen a condition in secret during play.

Search demonstrates reachability within a bounded abstraction. It cannot
prove that a person will understand a clue. That requires blind playtests.
Keep the witness paths out of all in-play model inputs.

### During play

The AI can propose new characters, customs, conversations, side bargains
and solutions composed from available actions. Validate each proposal
against recorded facts and player knowledge. Ask for clarification when a
creative plan has several physical readings. Explain an unsupported action
and offer the closest legal experiment. Keep the ending open until the
rules resolve it.

## Modelling a genuinely different mind

Give each civilization senses, social obligations, taboos, physical needs
and a theory of how commitments work. Derive behaviour from these features.
For example, a distributed mind might count a reply only after several
voices vary it. An exact copy suggests that only one voice has heard.

### One signal, two interpretations

1. Private composition: “I will give you five Crystal if you open the
   channel.” The composer may suggest a conditional offer.
2. Public action: the sender selects a chain of five marks, a sample and
   an opening gesture. Only a confirmed offer creates explicit trade terms.
3. Sensory projection: the recipient detects the visible marks, occlusion,
   spacing and learned references. It cannot read the private sentence.
4. Interpretation: the recipient might infer a fee, a request or a threat.
   Record evidence for each. A subsequent gift can revise the hypothesis.

### Character and memory

Track trust, goodwill, respect, fear, dependence, curiosity, understanding,
predictability and attachment **per observer**, with an explanation tied to
events. Separate confidence in an interpretation from the strength of an
attitude. A credible threat may increase fear and reduce goodwill. Repeated
identical compliments add no fresh evidence. A costly promise kept after
an opportunity to defect carries more weight than one more claim.

At each decision present the AI with only its own brief, observations,
beliefs, applicable obligations, lawful options and evidence. It proposes a
hypothesis update, an action and a rendering cue. Check evidence references,
bounds and action legality. The counterpart can initiate, misunderstand,
refuse or change course. It never reads a protected human intention.

For a human seat, leave conclusions and orders to that person. The local AI
can render sensations and organise evidence. It cannot decide whom the
human trusts. No judgments about the real player's personality travel
outside the fiction. An earned reputation travels only along a witnessed
in-world route.
