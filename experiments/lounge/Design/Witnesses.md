# Member witnesses

**Planning baseline · 2026-12-17.** The organization chooses its own
confirmation rules. Its identity survives changes in membership, witness
requirements and the person who rules. A four-person committee is optional.

## Founding and quorum

For the ruler's own acts, count **distinct people, including the ruler**.
In a solo space the ruler alone can finalize an entry. In a larger space
the proposed minimum is the ruler plus one other registered member witness.
The group can keep that minimum as it grows or adopt stricter rules, for
example requiring more witnesses to transfer sovereignty or amend the
constitution than to make an ordinary appointment.

The suggested defaults use the number of members in the last confirmed
state. The ruler signs the instruction. Each additional person attests
the ledger entry with a [separate witness key](Cryptography.md#what-a-verifier-must-check).

| Members | People required | Other witnesses required |
| --- | --- | --- |
| 1 | 1 | 0 |
| 2 | 2 | 1 |
| 3 | 2 | 1 |
| 4 | 3 | 2 |
| 5 | 4 | 3 |
| 6 | 5 | 4 |
| 7 | 5 | 4 |

For four or more members this continues the earlier recommendation of
`floor(2 × N / 3) + 1` people. Two of three is an explicit small-group
rule. These are defaults, not a universal fault-tolerance guarantee.

At founding, authenticate the exact [founding record](Governance.md#founding-event)
and use its initial policy and key bindings. From then on, derive the
required evidence from the preceding finalized state. Write down which
acts follow the size table, who may attest, and what rule applies to
delegates and automatic succession. A rule for a ruler's personal order
must not accidentally require a missing ruler to sign their own replacement.

The [small-group example](Ledger.md#one-organization-from-alice-to-bob)
uses these defaults. The [roster example](#eli-joins-and-david-retires)
uses a different constitutional choice: a separate quorum of volunteers.

## Who counts

| Status | How it begins | What it permits |
| --- | --- | --- |
| Member | Founding or confirmed admission | Inspect the evidence available to members and volunteer to witness. |
| Applicant | Member submits a signed request and proves control of a witness key. | Catch up on the ledger and demonstrate readiness. |
| Registered witness | The finalized roster includes the member and their key. | Supply one member's attestation under the applicable policy. |
| Retired witness | A confirmed roster change ends the registration. | Earlier signatures remain verifiable. Retirement alone does not end membership. |

Membership sets the default count. Registration establishes who can supply
the extra attestations. A second key, device or DID controlled by Alice
cannot supply the other person. A DID alone cannot establish independent
control. In a two-person handoff Bob can witness the entry naming him;
the constitution must say if an interested party is ineligible and how
to meet the rule in that case. Witnessing and accepting office are distinct.

An absent member still counts. If the required people cannot be reached,
the act waits. In particular, the ruler of a two-person space cannot treat
it as solo because the other member is offline. An unavailable witness
can block progress without having a constitutional right to veto anything.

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
3. **Participate automatically.** Follow the [chosen confirmation rule](Finality.md#how-to-prove-confirmation).
   Persist the entry and signing state before releasing an attestation.
   A round-based procedure also needs durable votes and locks. Share the
   entry and proof with peers. After restoring a stale backup, recover
   the signing state or stop signing. Never run two independent signers
   for the same seat.
4. **Retain the proof.** Keep the finalized entries, rule versions, public
   keys and certificates independently of the current ruler and host.
   Preserve the last verified position across reconnects. If two histories
   carry conflicting certificates, [retain both and stop](Finality.md#when-evidence-is-missing).

## Changing the roster

Use the **old rule to confirm the change, the new rule for the next act**.
This applies to admissions, departures, witness key changes and amendments.
The size table can change the count automatically because the constitution
already prescribes it. Replacing the table requires an [amendment](Governance.md#execute-the-rules-or-amend-them).

Before confirming a change, check that the resulting group will have
enough eligible volunteers, including after a transfer of office. An
admission can include the new member's consent and witness key. Those
facts do not count toward confirming their own admission. Combine an
exit with any required replacement. Stopping a device never changes the
confirmed roster. Forced removal or lost-key replacement requires the
evidence specified in the constitution.

### Optional handoff for a separate witness quorum

For a group choosing a separate quorum, test this more demanding handoff.
Here `N` counts registered witnesses, including those offline, rather than
all members. More than two thirds of that roster must certify each entry
in addition to the actor's authorization. Use four volunteers to test
tolerance of one dishonest or unavailable witness. A ruler who volunteers
can cast one separate witness vote. The authorization never doubles as
that vote.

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

An outgoing witness's individual signature is unnecessary for a valid
removal if the remaining witnesses can meet the old quorum. If that
quorum is lost, this procedure stalls. No operator can reset it.

## Eli joins and David retires

Continue the [separate quorum example](Ledger.md#passing-the-torch). Alice,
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

First replay the [size-based history](Ledger.md#one-organization-from-alice-to-bob).
Try to use a new member's attestation one entry too soon, remove an
unavailable witness under the smaller future threshold, or count two
keys of the ruler as two people. Refuse all three. Then verify that a
group of four which chose the minimum can act with two people while
one using the default needs three.

For the separate quorum exercise:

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
