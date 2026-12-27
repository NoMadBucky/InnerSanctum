# The Others

**An adventure in first contact, trade and trust for iPhone and iPad.**  
Game design, playtest and build proposal · 26 December 2026 · Draft 2

**Playable now:** [One-page quick start](The-Others-Quickstart.pdf) ·
[Local iPhone and iPad test](Apple/README.md) ·
[Xcode project](Apple/The%20Others.xcodeproj). The three-contact pilot
starts partway through a voyage. Play as the Fleet or the Shoal against
an AI counterpart. Each device keeps its own save and feedback notebook.

> Across a dark sea, someone returns the mark you drew. They get the
> crooked line exactly right. This time, though, they leave a gap.
> How much of your ship would you stake on knowing what that means?

You are a travelling merchant and an accidental diplomat. Each encounter
puts you opposite an intelligence with a coherent view of the world, good
reasons to be wary of you and a plan that could cost you everything. You
know that together you can achieve something neither can do alone. You have
to discover what it is, then decide whether to risk it.

**Playtest recommendation:** try the opening encounter blind. Record your
first theory before the reveal. On your return, check whether the old
custom still applies. A useful test is whether you can explain how an
earlier encounter changed a later decision. For two human players use
the private paper briefings.

**The strongest result from the first simulation:** one diplomat lost
every Lumen, won a second signature while at zero and completed Assembly
at 175. A rival held 1,074 and still couldn't advance without supplies.
That difference is worth protecting. The [campaign study](Simulation.md)
also found that habitual cooperation leaves travellers vulnerable and
that a single introduction makes a poor substitute for lasting consent.

## Reading the proposal

| For | Read | What it gives you |
| --- | --- | --- |
| A new player | [Field Manual](Field-Manual.md) | How to play, Common Knowledge, First Signs and difficulty |
| A curious reader | [Field Journal](Field-Journal.md) · [AI Guide](Guide.md) | Browse home knowledge, personal discoveries, instructions and optional private advice |
| Strategists | [A meeting and a lifetime](Strategy.md) | Rival plans, simultaneous choices, the Last Crossing and four campaign endings |
| Voyagers | [The voyage](Voyage.md) · [Lumens](Lumens.md) | The finite economy, cargo, promotion, adoption and exploration |
| Diplomats | [Civilizations](Civilizations.md) · [Exchange](Exchange.md) | Reputation, bluffing, unknown peoples, friendship, lessons and sealed gifts |
| Collectors and citizens | [Artifacts](Artifacts.md) · [Home council](Home-Council.md) | Powers, spoils, moral dilemmas and evidence |
| Two playtesters | [The Bell Orchard](Bell-Orchard.md) | Public rules, private cards, chance, surveys, referee key and a worked reveal |
| The development team | [Build plan](Build-Plan.md) | Universal SwiftUI app, on-device AI, storage, online play, milestones and release checks |
| Developers | [Code specification](Code-Specification.md) | Swift contracts, state, events, permissions, validation and recovery |
| AI reviewers | [AI evaluation](AI-Evaluation.md) | On-device trial results, future benchmarks and decision criteria |
| Balance reviewers | [The simulated voyage](Simulation.md) | 24 travellers, paired comparisons, a traceable season and rules worth revising |
| The test lead | [Playtesting](Playtesting.md) | Save a Note, aggregate review, balance checks and acceptance tests |

**Design commitments.** The Other sees only what it can perceive. Both sides
have agency and can lose. There is a real shared purpose, private goals and
no common spoken language at first. Negotiation is untimed. Materials and
artifacts persist and can change hands. The world begins with every Lumen
it will ever have. Promotion also requires the right cargo. Artifact effects
are public. The opponent's type and full match rules appear after settlement.

**Proposed defaults to test.** The fiction, two example charters, goods,
card powers, difficulty settings, exact numbers, device requirements and
schedule are adjustable. This package covers design and feasibility.

**Editions:** [Full proposal](The-Others.pdf) · [Host kit with answer key](Bell-Orchard-Kit.pdf)
· [Fleet handout](Bell-Orchard-Fleet.pdf) · [Shoal handout](Bell-Orchard-Shoal.pdf).
For blind play give each player only their own handout. The host prepares
the current and survey strips. The full proposal includes designer spoilers.

## Rules for the pilot and the wider campaign

**A competitive win and a diplomatic win have different rewards.**
In a new campaign each seal starts with 250 of the world's 6,000 Lumens.
The app opens later, with the Fleet at 485 and the Shoal at 490.
At the first rank a sole winner takes up to **80** from the defeated
traveller, or **100** with distinction, and one exposed artifact if
available. A shared win moves
**zero**. Both sides earn a route and independently choose an artifact
or materials. Distinction improves that choice. A draw or mutual loss
transfers nothing. Only a victory over a rival or a voluntary gift can
add Lumens to a balance.

**Distinction** comes from a checkable private challenge with a real
cost, available on either winning path. Even if the Other refuses every
bargain, you can attempt it. The language model never grades your worth.

**The player negotiates from incomplete knowledge.** You can see the rules
of play, all equipment effects and your own vulnerabilities. An ambiguous
gesture, an offensive offer or a costly public concession changes the
story. Irreversible orders require explicit controls. Both parties learn the
full opposing conditions after settlement. Your civilization's campaign
ambition is separate from today's mission. A stranger can learn it early
from dated intelligence or a truthful disclosure. They can also be misled.

**Let the model direct and interpret.** It can develop a culture, propose
how a character responds to observable evidence, and choose whether the
next turn calls for words, a choice, a missing detail or a drawing.
The rules engine owns physical truth and settlement. The first Mac probes
found reversals of trade direction and unwarranted judgments. Those results
shape the division of responsibility in this plan. Use separate on-device
sessions for the director, each acting opponent and each private Guide.

**Both Guides are neutral and act in good faith.** They can be mistaken
about a gesture. Both players know the same promise. Ask, ignore or disable
the Guide privately. It is unavailable to everyone on the final level.
How to Play and the player's own records remain available throughout.

**Give the journey a purpose.** Rescue lost travellers, build a dictionary,
keep promises, restore routes and found a place where former strangers
can meet. The journey's lasting record is what became possible because
you passed through.

**Development scope:** the local prototype covers the linked encounters
and their immediate consequences. The [build plan](Build-Plan.md) gives
planning estimates for a production implementation, including the wider
campaign. Test negotiation and fairness before investing in online play.

**How to review:** start with the Field Manual and the public brief. Play
before opening the referee's key. The technical sections explain what
the app must remember, protect and enforce.

## A voyage starts with a mark

One possible opening is **The Sea Writes Back**. You wake below the ice of
Elyra. The survey lamp needs a calibration mark. Draw anything with a finger
or compose a sign from shapes. Your light falls on an orchard of hollow
glass bells. For a few seconds the bells sing against the hull. One by one,
they go quiet.

Later a hundred points of light draw your mark back at you. One stroke is
missing. When you supply it, something small and bright backs out of its
hiding place and waits beside the glass.

This is the first useful uncertainty. Perhaps it wants you to finish the
mark. Perhaps closing the gap frightened it. You can draw a second time,
change one thing and watch. The expedition records the differences. An
intelligence on the other side is doing the same.

### The rhythm of the game

1. **Prepare.** Choose a contact on your chart, read your private mission,
   inspect the two collections and equip up to three artifacts.
2. **Meet.** Discover the Other's habits. Establish signs, test theories,
   barter, make promises, take risks and respond to its initiatives.
3. **Commit.** When interests collide, each side can act. Sometimes keeping a
   promise means declining a certain personal victory.
4. **Look back.** See the settlement. In a mixed match, privately guess
   **Human or AI?** or skip. Learn who occupied the other seat and revisit
   the decisions through the Other's rules and campaign ambition.
5. **Travel.** Manage cargo, investigate a lead, restore a signal or make a
   route decision. The next encounter inherits the consequences.

Each star remembers a meeting, even after a loss. At the end of the voyage,
the marks you've collected begin answering one another. In a quiet final
scene, two civilizations communicate without you for the first time. Their
exchange uses signs that actually survived your journey.

Elyra is one possible world. Future encounters can turn on hospitality,
ownership, memory, ecology, kinship or a very different understanding of time.
The setting, complications, solution and fate of a relationship are open to
play. The campaign has a destination; each match earns its own ending.

## In your hands

On iPhone, design first for one hand in portrait. A field of shifting stars opens
onto an encounter that fills the screen. Keep the last observable change in
view while the player composes a reply. Short passages, quiet pauses and
occasional wide views give the story room. Aim for 12–25 minutes for a
typical meeting, with unrestricted negotiation and resumable play.

On iPad, let the player keep an earlier observation in view beside a
current gesture. Use extra space for the chart, comparisons, drawing and
replay. Support finger, Pencil and keyboard. A narrow window uses the
compact controls. The two layouts expose the same evidence and actions.

| Surface | What is always within reach |
| --- | --- |
| Constellation | Resume, active rank, Lumens, next cargo check, past stars and side objectives |
| Departure | Civilization Knowledge, stakes for every result, available cargo, difficulty and both artifact collections |
| Encounter | Scene, latest sign, changing world conditions, one suggested input, other legal responses, artifact strip and journal |
| Offer or order | Exact quantities, conditions, disclosure, cost, known risk, preview and a separate confirmation |
| Field Journal | My Civilization, My Discoveries, How to Play and AI Guide; return with the original draft intact |
| Result | Locked outcome and balance, optional guess, opponent type, charter comparison, causal replay and next destination |
| Testing build | **Save a Note** on every surface, including the result and replay |

### What the player sees at a decision

> **Two vessels remain outside.** The small lights have stopped moving.
> A second strand of light is following the beacon.
>
> **Observed:** the strand turned each time the beacon turned.  
> **Your theory:** they may be following us.  
> **Proposed action:** swing the beam away for one sweep.  
> **Known cost:** the outer vessel will lose one navigation fix.  
> **Controls:** Preview signal · Change plan · Commit sweep

This example comes from *The Last Crossing*. Keep facts, player theories
and consequences visually distinct. A message can have social consequences;
an irreversible physical order always has a review step.

### Art, sound and access

Use original layered environments, luminous traces, silhouettes and a small
vocabulary of timed light, motion, vibration and spatial sound. A mark made
by hand becomes a constellation, a card illustration or a remembered reply.
Keep captions, shape cues and a textual equivalent for every signal. Support
Dynamic Type, VoiceOver, reduced motion, high contrast, silent play, optional
haptics and tap-built drawings. No essential clue depends on pitch, colour,
manual precision, microphone access or speed.
