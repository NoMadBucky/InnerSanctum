# The Other

**An iPhone game of first contact, trade and consequential trust.**  
Game design and build proposal · 26 December 2026 · Draft 1

> Across a dark sea, someone returns the mark you drew. They get the
> crooked line exactly right. This time, though, they leave a gap.
> How much of your ship would you stake on knowing what that means?

You are a travelling merchant and an accidental diplomat. Each encounter
puts you opposite an intelligence with a coherent view of the world, good
reasons to be wary of you and a plan that could cost you everything. You
know that together you can achieve something neither can do alone. You have
to discover what it is, then decide whether to risk it.

**Build recommendation:** prove the negotiation with two private paper
briefings. Then build one beautiful, replayable encounter on iPhone, including
the loss, the reveal and the consequences in the next port. Expand to a
campaign once people can explain why they won or lost.

## Reading the proposal

| For | Read | What it gives you |
| --- | --- | --- |
| A new player | [Field Manual](Field-Manual.md) | How to play, Common Knowledge, First Signs, trade and difficulty |
| A returning player | [The voyage](Voyage.md) | Materials, artifacts, Lumen stakes, promotion and life between matches |
| Two playtesters | [The Bell Orchard](Bell-Orchard.md) | A paper encounter with separate Civilization Knowledge cards and a sealed result key |
| The iPhone team | [Build plan](Build-Plan.md) | Rules, on-device AI, storage, online play, milestones and release checks |
| Developers | [Code specification](Code-Specification.md) | Swift contracts, state, events, permissions, validation and recovery |
| AI reviewers | [AI evaluation](AI-Evaluation.md) | On-device trial results, future benchmarks and decision criteria |
| The test lead | [Playtesting](Playtesting.md) | Save a Note, aggregate review, balance checks and acceptance tests |

**Design commitments.** The Other sees only what it can perceive. Both sides
have agency and can lose. There is a real shared purpose, private goals and
no common spoken language at first. Negotiation is untimed. Materials and
artifacts persist and can change hands. Only matches change Lumens. Promotion
also requires the right cargo. Artifact effects are public. The opponent's
type and full game rules are revealed after the result is final.

**Proposed defaults to test.** The fiction, two example charters, goods,
card powers, difficulty settings, exact numbers, device requirements and
schedule are adjustable. This package covers design and feasibility.

**Editions:** [Full proposal](The-Other.pdf) · [Printable playtest](Bell-Orchard-Kit.pdf)
· [Synthetic model trials](Trials.csv). The printable edition contains
spoilers. Distribute the public pages and private cards separately.

## Decisions to take into the first build

**A shared victory is best for both civilizations. The highest personal
honour is a win with distinction, achievable alone or together.** Your
distinction comes from a verifiable challenge you know in advance. Even
if the Other refuses every bargain, you can try for the highest award.
The language model never grades your worth.

At the first rank, an ordinary shared win earns **80 Lumens** and an
ordinary unilateral win **60**. Accomplish your extra mission and either
victory pays **100**. If someone simply hands you a win, you still need
the evidence of your own achievement. A single result cannot separate
luck from skill perfectly. The pilot tests that distinction directly.

**The player negotiates from incomplete knowledge.** You can see the rules
of play, all equipment effects and your own vulnerabilities. An ambiguous
gesture, an offensive offer or a costly public concession changes the
story. Irreversible orders require explicit controls. Both parties learn the
full opposing conditions after settlement.

**Let the model direct and interpret.** It can develop a culture, decide
how a character responds to observable evidence, and choose whether the
next turn calls for words, a choice, a missing detail or a drawing.
The rules engine owns physical truth and settlement. The first Mac probes
found reversals of trade direction and unwarranted judgments. Those results
shape the division of responsibility in this plan.

**Give the journey a purpose.** Rescue lost travellers, build a dictionary,
keep promises, restore routes and found a place where former strangers
can meet. The journey's lasting record is what became possible because
you passed through.

**First investment:** approximately 6–10 engineering person-weeks to a
tested iPhone encounter, subject to paper and device tests. Design two
independent seats from day one. Delay online infrastructure until the
negotiation is fun and fair.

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
4. **Look back.** See the settlement, learn who occupied the other seat and
   revisit your decisions through the Other's rules.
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

## The iPhone in your hand

Design for one hand in portrait. A deep field of slowly shifting stars opens
onto an encounter that fills the screen. Keep the last observable change in
view while the player composes a reply. Short passages, quiet pauses and
occasional wide views give the story room. Aim for 15–30 minutes for a
typical meeting, with unrestricted negotiation and resumable play.

| Surface | What is always within reach |
| --- | --- |
| Constellation | Resume, active rank, Lumens, next cargo check, past stars and side objectives |
| Departure | Civilization Knowledge, stakes for every result, available cargo, difficulty and both artifact collections |
| Encounter | Scene, latest sign, changing world conditions, one suggested input, other legal responses, artifact strip and journal |
| Offer or order | Exact quantities, conditions, disclosure, cost, known risk, preview and a separate confirmation |
| Result | Final outcome and balance first; then opponent type, charter comparison, causal replay and next destination |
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
