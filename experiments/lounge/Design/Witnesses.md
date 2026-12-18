# Member witnesses

**Planning baseline · 2026-12-17.** The organization chooses its own
confirmation rules. Its identity survives changes in membership, witness
requirements and the person who rules. A four-person committee is optional.

## Founding and quorum

For the ruler's own acts, count **distinct people, including the ruler**.
An active group needs at least two people. The proposed minimum is
the ruler plus one other registered member witness.
The group can keep that minimum as it grows or adopt stricter rules, for
example requiring more witnesses to transfer sovereignty or amend the
constitution than to make an ordinary appointment.

The suggested defaults use the number of members in the last confirmed
state. The ruler signs the instruction. Each additional person attests
the ledger entry with a [separate witness key](Cryptography.md#what-a-verifier-must-check).

| Members | People required | Other witnesses required |
| --- | --- | --- |
| 1 (stewardship only) | 1 | 0 |
| 2 | 2 | 1 |
| 3 | 2 | 1 |
| 4 | 3 | 2 |
| 5 | 4 | 3 |
| 6 | 5 | 4 |
| 7 | 5 | 4 |

The one-person row applies only to the steward's authorized part of
[preservation, revival or exit](Governance.md#group-status-and-stewardship).
One person supplies distinct authorization and recording proofs and
counts once. A joining member must separately accept the terms.
For four or more members this continues the earlier recommendation of
`floor(2 × N / 3) + 1` people. Two of three is an explicit small-group
rule. These are defaults, not a universal fault-tolerance guarantee.

At founding, authenticate the exact [founding record](Governance.md#founding-event)
and use its initial policy and key bindings. From then on, derive the
required evidence from the preceding finalized state. The table covers
orders by a serving ruler. Delegated acts, [personal withdrawals](#voluntary-withdrawal)
and [succession during a vacancy](#who-selects-a-successor) have their
own rules.

The [small-group example](Ledger.md#one-organization-from-alice-to-bob)
uses these defaults. The [roster example](#eli-joins-and-david-retires)
uses a different constitutional choice: a separate quorum of volunteers.

## Who counts

| Status | How it begins | What it permits |
| --- | --- | --- |
| Member | Founding or confirmed admission | Witness one's own exit and volunteer to witness for others. A sole steward can self-witness permitted stewardship acts. |
| Applicant | Member submits a signed request and proves control of a witness key. | Catch up on the ledger and demonstrate readiness. |
| Registered witness | The finalized roster includes the member and their key. | Supply one member's attestation under the applicable policy. |
| Retired volunteer | A confirmed roster change ends service to others. | Retain membership and the right to self-witness. Earlier signatures remain verifiable. |

Every member has a self-witness key bound at founding or admission.
Membership sets the default count. Registration establishes who can
supply the extra attestations. A second key, device or DID controlled by Alice
cannot supply the other person. A DID alone cannot establish independent
control. In a two-person handoff Bob can witness the entry naming him;
the constitution must say if an interested party is ineligible and how
to meet the rule in that case. Witnessing and accepting office are distinct.

An absent member still counts. If the required people cannot be reached,
the act waits. In particular, a two-person group cannot enter stewardship
because the other member is offline. An unavailable witness
can block progress without having a constitutional right to veto anything.

## Who selects a successor

The ruler names a successor while in office. With a valid designation,
witnesses verify the prescribed trigger and the resulting transfer.
They do not vote again. A missing designation while the ruler serves
produces a [high alert](Governance.md#high-alert-successor-needed), not
an election.

For a [fallback election](Governance.md#when-the-ruler-dies-or-becomes-incapacitated)
in an active group, start with the registered witnesses in the last
finalized state. The confirmed finding disqualifies the former ruler from
participating, even if they held a witness seat. The finding's effect on
their membership is a separate constitutional question.

During this election, keep the roster closed to new seats, reinstatements
and discretionary removals. Subtract only [confirmed withdrawals](#voluntary-withdrawal).
An offline witness still counts. A Space host cannot change the electorate
by blocking someone, dropping a writer or hiding their posts.

* **Two or more active witnesses:** every one must select the same eligible
  successor. Abstaining, disagreeing or remaining silent leaves the office
  vacant. Choosing a ruler is a personal decision, never an automated vote.
* **One elector among two or more members:** that witness can decide
  alone. In the exercise, any eligible existing member can be selected,
  including the witness. Taking office
  confers no membership; the candidate's membership must already be proven.

Every member can still self-witness. A sole remaining member is a
steward, not a one-person electorate. If all volunteers retire while
the group is active, a reserve electorate would need
prior constitutional authority. An empty ballot can never elect anyone.
With no members, [dissolution](Governance.md#when-the-last-member-leaves) applies.

## Voluntary withdrawal

For membership changes, each member may self-witness **only their own
exit**. This is a standing right, including during an impasse.
It needs no ruler, countersignature, replacement or agreement on a candidate.
The default distinguishes two explicit choices:

| Personal act | Effect once recorded |
| --- | --- |
| Resign from service to others | End the voluntary registration. Retain membership, self-witnessing and a place in the ordinary size count. |
| Leave the organization | End membership, any witness registration and any designation as successor together. Recompute group status and the successor alert. |

Verify both the member's instruction and their separate self-witness
confirmation against the **existing** membership and any seat. Bind them to
the exact enrollment being ended. Reject any added appointment, removal
of a third party, admission, renewal, return or key substitution. A ruler
cannot transfer the office by retiring a witness key. A returning member
needs a fresh admission and registration under the rules then in force.

**Proposed way to identify a term of membership.** [ATSMS](https://github.com/3numlabs/atsms/blob/00f5110a4dc2e3fd78ec291ff45c67f1bda992e0/spec/dgm.md#L37-L46)
identifies a device's tenure by the act that admitted it. Apply that
idea to a **person** here. Name their DID, organization and founding or
admission entry. Name a volunteer seat by that membership and the entry
that registered it. Rejoining with the same DID creates a new term.
An old exit, ballot or device cannot silently resume or end the new term.

The right is unilateral; its exercise must still be [recorded in order](Finality.md#confirmation-without-a-ruler).
An exit endorses no candidate. It takes effect even if the remaining
members can no longer meet their ordinary threshold. If it ends the last
membership, apply the [last-exit rule](Ledger.md#the-last-exit) immediately.
Disconnecting from Lounge is not this act.

## What a witness does

1. **Catch up.** Verify the ledger from the recognized founding record or
   a trusted checkpoint. Derive the current offices, grants, witness keys
   and roster version. [Reconcile the history and resulting state](Receipts.md#reconciliation-at-a-common-position)
   before signing against the predecessor. A disconnected device can
   report what was true at its last verified entry.
2. **Check the act.** Independently verify its predecessor, signatures,
   constitutional authority and evidence. Disclose only the evidence
   needed to check the act. Witnessing grants no record decryption rights.
   If a hidden fact matters, require evidence the constitution recognizes;
   a document digest alone cannot establish that fact.
3. **Automate routine checks.** Follow the [chosen confirmation rule](Finality.md#how-to-prove-confirmation).
   Never infer an exit or a choice of successor from a routine attestation.
   Persist the entry and signing state before releasing an attestation.
   A round-based procedure also needs durable votes and locks. Share the
   entry and proof with peers. After restoring a stale backup, recover
   the signing state or stop signing. Never run two independent signers
   for the same seat.
4. **Retain the proof while the group exists.** Keep finalized entries,
   rule versions, public keys and certificates independently of the
   current ruler and host.
   Preserve the last verified position across reconnects. If two histories
   carry conflicting certificates, [retain both and stop](Finality.md#when-evidence-is-missing).
   Witness copies follow the same disposition rule at dissolution.

## Changing the roster

Use the **old rule to confirm the change, the new rule for the next act**.
This applies to admissions, departures, witness key changes and amendments.
The size table can change the count automatically because the constitution
already prescribes it. Replacing the table requires an [amendment](Governance.md#execute-the-rules-or-amend-them).

Before a planned change, check that enough volunteers can continue,
including after a transfer of office. A shortfall cannot prevent a
voluntary withdrawal. A member may supply consent and proof of key control
but cannot witness their own admission, retention or reinstatement as a
member or witness. Forced removal and lost-key replacement require their
own constitutional evidence. Stopping a device never changes the roster.

### Optional handoff for a separate witness quorum

For a group choosing a separate quorum for coordinated roster changes,
test this more demanding handoff.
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

If the old quorum is lost, this procedure stalls. No operator can reset
it. A group adopting this profile must specify [how to order unilateral
exits](Finality.md#one-order-for-different-signers) alongside quorum-certified
acts. A self-witnessed exit alone does not offer the fault tolerance of
a three-of-four certificate.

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
Alice, Bob and Carol from that group can certify 006. At 007 David asks
for a coordinated retirement. The other four certify the change. At 008
Carol still rules, and any three members of roster 3 can certify her next
authorized act. David no longer has a vote.

## Design exercises

First replay the [size-based history](Ledger.md#one-organization-from-alice-to-bob).
Try to use a new member's attestation one entry too soon, remove an
unavailable witness under the smaller future threshold, or count two
keys of the ruler as two people. Refuse all three. Then verify that a
group of four which chose the minimum can act with two people while
one using the default needs three.

Replay the [vacancy](Ledger.md#an-impasse-without-a-ruler) with the
dissenter offline, resigning just their seat, then leaving altogether.
The first case still needs their choice. The latter two reduce the
electorate; only the last reduces membership. Try presenting a previous
exit after readmission. It cannot end the new membership.

For the separate quorum exercise:

1. **Replay on paper.** Give two readers the same founding record and
   evidence through 007 in different delivery orders. Each must derive the
   same ruler, membership, active roster and next quorum at every entry.
   Drop the last notification for one reader. It must discover 007
   without waiting for 008. Then give it a faulty membership list that
   omits David. It must detect the mismatch and restore his membership
   in its local view without readmitting him or restoring his witness seat.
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
