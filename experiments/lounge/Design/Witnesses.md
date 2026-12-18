# Member witnesses

**Planning baseline · 2026-12-17.** Every member of a private group can
serve as a witness. Members opt in, their software checks the rules, and
a quorum of registered witnesses certifies the ledger. The [ruler decides](Finality.md#the-constitutional-rule)
who succeeds them. The witnesses establish whether and where the transfer
became official.

The first exercise uses four independent volunteers and three signatures.
The numbers, enrollment checks and handoff procedure below are proposals
to test before adopting a constitution.

## Who counts

| Status | How it begins | What it permits |
| --- | --- | --- |
| Member | Founding or confirmed admission | Inspect the evidence available to members and volunteer to witness. |
| Applicant | Member submits a signed request and proves control of a witness key. | Catch up on the ledger and demonstrate readiness. |
| Registered witness | The finalized roster includes the member and their key. | Attest entries under that roster, one signature per member per voting stage and round. |
| Retired witness | A confirmed roster change ends the registration. | Earlier signatures remain verifiable. Retirement alone does not end membership. |

Holding office and witnessing are independent. Alice can sign an instruction
as ruler and separately attest it as one registered witness. In the four-seat
example the witness signatures may omit Alice or Bob, but not both. A member
may also verify a certificate offline without operating a witness.

## Founding and quorum

The founders authenticate the exact [founding record](Governance.md#founding-event),
including the initial members, each volunteer's consent and verified
[witness key](Cryptography.md#what-a-verifier-must-check), and the rules
below. The named founding roster certifies 000. This is the only position
with no previous roster.

Give each registered witness one equal seat. For the proposed profile, use
the smallest integer **strictly greater than two thirds of the registered
roster**: `floor(2 × N / 3) + 1`. A roster version lasts from its activation
until another confirmed change takes effect. The safety assumption is that
fewer than a third of the seats can act dishonestly in each roster.

| Registered witnesses | Signatures needed | Witnesses who can be unavailable if all others cooperate |
| --- | --- | --- |
| 4 | 3 | 1 |
| 5 | 4 | 1 |
| 6 | 5 | 1 |
| 7 | 5 | 2 |

Count the roster recorded in the ledger, including offline witnesses.
Recalculating from currently connected devices could let both halves of a
partition confirm different successors. For this profile, require at least
four independent volunteers at founding and after any change. Smaller groups
need an explicit decision about whom to trust before they can use finality.

One person with two devices still has one seat. Check control of each key
and establish that each applicant represents a distinct member. A DID
alone cannot establish this. If one operator can sign for two members,
compromising that operator already exceeds the four-seat fault budget.
Even properly confirmed admissions could gradually concentrate control.
Decide what evidence of independence the group will require before founding.

## What a witness does

1. **Catch up.** Verify the ledger from the recognized founding record or
   a trusted checkpoint. Derive the current offices, grants, witness keys
   and roster version. A disconnected device can report what was true at
   its last verified entry.
2. **Check the act.** Independently verify its predecessor, signatures,
   constitutional authority and evidence. Disclose only the evidence
   needed to check the act. Witnessing grants no record decryption rights.
   If a hidden fact matters, require evidence the constitution recognizes;
   a document digest alone cannot establish that fact.
3. **Participate automatically.** Follow the [confirmation procedure](Finality.md#proposed-member-witness-certificate).
   Persist the entry, voting round, locks and signed votes before sending
   them. Share the entry, votes and resulting proof with peers so the
   submitter can go offline. A witness recovering from a stale backup must
   recover its voting state or stop signing. Never run two independent
   signers for the same seat.
4. **Retain the proof.** Keep the finalized entries, rule versions, public
   keys and certificates independently of the current ruler and host.
   Preserve the last verified position across reconnects. If two histories
   carry conflicting certificates, [retain both and stop](Finality.md#when-evidence-is-missing).

## Changing the roster

The proposed constitution lets a member submit their own enrollment or
retirement without seeking an appointment from the ruler. A forced removal
or lost-key replacement needs the evidence specified in the constitution.
The [existing rules](Governance.md#execute-the-rules-or-amend-them) govern
each change, including any amendment to the quorum formula.

1. **Describe the change.** Bind the request to the organization, current
   roster version, last confirmed entry, proposed list of member DIDs and
   witness keys, next version, calculated quorum and activation position.
   Include consent and proof of control for each new key. Reject duplicate
   seats and ineligible members.
2. **Check readiness.** Have a quorum of the proposed roster verify the
   history through the parent and sign a separate `READY` statement over
   that parent and exact change. This checks that enough members are
   prepared to continue. It cannot finalize anything.
3. **Confirm under the old roster.** The current witnesses verify the
   request and readiness evidence and certify the change at entry `h`
   under the current quorum. If another entry wins that position, rebuild
   the request and readiness evidence against its new parent.
4. **Switch at the next entry.** Only after verifying the certificate at
   `h` can the new roster certify `h + 1`. The old roster's last position
   is `h`. Never combine votes from the two versions or let either one
   certify the other's positions.

A member can stop running a witness at any time. Their seat still counts
until a change finalizes. If an active witness leaves the group, combine
membership removal and roster exit in one entry, including a replacement
if needed. An outgoing witness's individual signature is unnecessary for a
constitutionally authorized removal if the remaining witnesses meet the old
quorum. If that quorum is lost, this profile stalls. No operator can reset it.

## Eli joins and David retires

Continue the [single-ruler history](Ledger.md#passing-the-torch). Alice,
Bob, Carol and David are roster 1. Dana admits Eli at 002. Eli is now
eligible to volunteer. Neither admission nor the transfers of sovereignty
at 004 and 005 change the roster.

| Entry | Instruction | Example confirming witnesses | Roster for the next entry |
| --- | --- | --- | --- |
| 004 | Alice passes the torch to Bob. | Bob, Carol, David | 1: Alice, Bob, Carol, David (3 of 4) |
| 005 | Bob passes it to Carol. | Alice, Carol, David | 1: unchanged (3 of 4) |
| 006 | Eli enrolls as a witness. | Alice, Bob, Carol | 2: Alice, Bob, Carol, David, Eli (4 of 5) |
| 007 | David retires as a witness and remains a member. | Alice, Bob, Carol, Eli | 3: Alice, Bob, Carol, Eli (3 of 4) |

At 006, Alice, Bob, Carol and Eli can sign `READY` for roster 2. Only
Alice, Bob and Carol from that group can certify 006. David can certify
007 but cannot certify 008. At 008 Carol still rules, and any three
members of roster 3 can certify her next authorized act.

## Design exercises

1. **Replay on paper.** Give two readers the same founding record and
   evidence through 007 in different delivery orders. Each must derive the
   same ruler, membership, active roster and next quorum at every entry.
2. **Challenge the proofs.** Substitute Alice's instruction for her witness
   vote, count two devices for one seat, include Eli at 006, use David at
   008 and mix rounds or roster versions. None may supply a missing vote.
3. **Exercise loss of service.** Take Alice offline after she submits 004.
   The other three can complete it. Split the four 2–2 before voting: no
   transfer. Reconnect and check that retries lead to one history. Repeat
   with a restart after voting and a lost confirmation reply.
4. **Challenge the handoff.** Race two roster changes for 006. Withhold
   the old certificate while presenting the new roster's readiness proof.
   Readers must refuse activation until the old certificate is verified.
   Check that a delayed message cannot reactivate a retired key.

Before implementation, specify how to verify distinct member control,
establish a fresh ledger position for a returning member, and protect
[historical evidence](Cryptography.md#preserving-the-same-organization-over-time)
if retired keys are later compromised. Review safety across roster changes
and the conditions for progress when members are intermittently online.
