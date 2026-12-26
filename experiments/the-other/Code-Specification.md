# Code specification

Design contracts for an independent Swift project. Signatures illustrate
module boundaries. No implementation or server is required to read this plan.

## Authority and module boundaries

Use a native SwiftUI iPhone target and a local Swift package. The same
rules library can run in a command-line simulator, on the phone and behind
an authoritative multiplayer service. Keep the rules independent of SwiftUI,
Foundation Models, network I/O and wall-clock time.

| Target | Owns | Can change the world? |
| --- | --- | --- |
| `EncounterCore` | Legal moves, projections, commitments, trade, resolution, score and advancement | Only through a validated transition |
| `EncounterContent` | Versioned scenario families, checking generated instances, clue and art catalogs | Supplies frozen starting definitions |
| `OtherMind` | Intent suggestions, character hypotheses, orders, scene and input proposals | Submits legal candidates through a seat |
| `VoyageStore` | Event journal, snapshots, assets, settlement receipts, migration | Persists accepted transitions |
| `EncounterSession` | One writer, serial command processing, local or remote transport | Commits through the core |
| `OtherPhone` | Scene, manual, gesture editor, microphone, equipment, reveal, VoiceOver | Presents projections and collects consent |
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
| `Journey` | ID, charter version, Lumens ≥0, earned and active ranks, visited ranks, lots, artifact IDs, sites, obligations, survey credit, active match ID |
| `Charter` | Sensory transformations, meanings and exceptions, public signs, private valuation by quantity, storage and offence rules, starting hold, promotion predicates |
| `Scenario` | ID, family and rules version, seed, immutable facts, relevant public laws, two private briefs, triggers, ordered risks, evidence, goal tests, distinction tests, allowed effects |
| `MatchState` | Revision, phase, difficulty, locked stakes per seat, objective facts, both private states, public inventory of cards, charges, current offers, sealed orders, pressure, pending receipt |
| `SeatView` | Own brief and observations, legal actions, shared marks and offers, both artifact manifests, own commitments, known risks and local journal references |
| `Belief` | Subject, proposition, for/against evidence IDs, confidence band, last revision, alternative interpretation |
| `Receipt` | Unique match ID, rule version, immutable result, evidence, score before/delta/after, cargo changes, earned rank, applied revision, reveal reference |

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
    case callDecision, lock(Order), concede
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
   awards, rank eligibility and history in one durable transaction.
5. **Settle → reveal → dock.** The same receipt must be readable after a
   crash. Never replay generation to recover a committed decision.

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

```text
result = rules.resolve(facts, lockedOrders, publicEffects)
if continuing(result): save events; return
for each seat:
    rank = lockedRank[seat]
    won = result.winners.contains(seat)
    distinction = won && objective[seat].met(events)
    column = distinction ? distinguished : personalColumn(result, seat)
    newBalance = max(0, checkedAdd(oldBalance, stakes[rank, column]))
    closeTransfersAndRecordReceiptOnce()
    activeRank = highestEarnedRankAtOrBelow(newBalance)
```

The loop describes one transaction covering both seats. Transfer each
bundle once. `personalColumn` distinguishes shared win, sole win, stalemate,
defeat and mutual loss. Practice takes a separate nonpersistent path. A
deliberate confirmed concession after contact is a unilateral loss and an
ordinary solo victory for the other seat; no distinction for a concession.
Before contact, cancellation is unscored. A technical abort restores the
last safe state or suspends adjudication; it never awards a stalemate.

**At port:** check the next unearned rank, its Lumen floor, every inclusive
minimum and maximum, and a completed encounter at the preceding rank.
Run the same check after clearing cargo on an expedition. Enforce separate
ownership for vault records, pledged goods and eligible cargo.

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
