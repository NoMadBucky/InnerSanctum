# Organizational ledger: passing the baton

**Planning exercise · 2026-12-17.** Apply the [governance principles](Governance.md#three-principles)
to the simplest constitution: one person rules until a transfer of sovereign
authority is confirmed. The [finality rule](Finality.md#the-constitutional-rule)
makes the confirmed ledger decisive when instructions conflict. Each group
chooses [what counts as confirmation](Witnesses.md#founding-and-quorum).

## One ruler, one organization

In the **dictator model**, the current ruler has full authority to act for
the group, delegate powers, revoke them and name a successor, subject to
the constitution. Alice can submit her decisions directly. Ledger
confirmation makes them official without requiring anyone else's approval.
Delegation grants a defined power while the ruler remains in office.

## One organization from Alice to Bob

Start with a one-person space. Alice is its founder and first ruler. The
organization has its own DID and uses the size-based defaults. In this
example each member volunteers to witness. S0 is the founding entry. The
last column gives the requirement for the **next** act by the ruler.

| Entry | Act | Ruler authorizing | Other witnesses used | Next requirement |
| --- | --- | --- | --- | --- |
| S0 | Found the organization. | Alice | None | Alice alone |
| S1 | Admit Bob. | Alice | None | Alice and Bob |
| S2 | Admit Carol. | Alice | Bob | Alice and either other member |
| S3 | Admit David. | Alice | Carol | Alice and any two others |
| S4 | Transfer sovereignty to Bob. | Alice | Carol, David | Bob and any two others |
| S5 | Record David's departure. | Bob | Alice, Carol | Bob and either other member |
| S6 | Record Carol's departure. | Bob | Alice | Bob and Alice |
| S7 | Record Alice's departure. | Bob | Alice | Bob alone |
| S8 | Adopt a new record. | Bob | None | Bob alone |

Admission includes the incoming member's consent and verified keys.
Departures here are voluntary and include any required notice. Those
documents are evidence for the act, separate from its witness count.
Alice witnesses S7 because the two-person rule still applies. If Alice
has disappeared, Bob cannot use the solo rule to confirm her departure.

**Acceptance test:** Give a reader the founding record and exported proofs
through S8 after Alice's account and the original host are gone. They
must be able to identify the same organization, verify the handoff at S4
and establish Bob's authority at S8. The group's identifier, records and
past acts survive the complete replacement of its founding membership.

## Passing the torch

The dictator can transfer the sovereign office itself. **One confirmed
transaction ends Alice's reign and begins Bob's.** Until confirmation,
Alice rules. From that entry onward, Bob alone holds the office and can
in turn pass it on. There is no vacancy, shared reign or private key handoff.

For a second, independent history, the founders choose the [separate
witness quorum](Witnesses.md#optional-handoff-for-a-separate-witness-quorum)
for all entries. Alice, Bob, Carol, David and Dana are founding members.
The first four volunteer as witnesses. Dana can exercise a delegated power
without serving as a witness.

| Entry | Instruction or founding act | Effect of finalization |
| --- | --- | --- |
| 000 | Founders adopt the constitution naming Alice. | Alice can act for the organization. |
| 001 | Alice delegates admission of members to Dana. | Dana can admit members, not appoint a successor. |
| 002 | Dana admits Eli. | Eli is eligible to witness. The registered roster still has four members. |
| 003 | Alice revokes Dana's grant. | Dana loses that power. Eli remains a member. |
| 004 | Alice transfers sovereign authority to Bob. | Bob rules. Alice loses the power to revoke the transfer. |
| 005 | Bob transfers sovereign authority to Carol. | Carol rules the same organization. Entries 000–004 remain verifiable. |

At 004, Alice's signature authorizes the transfer. Bob, Carol and David
can supply the three witness signatures even if Alice goes offline after
submission. All four remain witnesses through 005. The [roster example](Witnesses.md#eli-joins-and-david-retires)
continues this history at 006.

**The late delegation.** On Monday, after 003, Alice signs a delegation to
David. On Tuesday, 004 becomes final. On Wednesday, David submits Monday's
instruction. Reject it: Alice lacks authority to grant it at 005. Her
signature is authentic, but David never acquired the power. Bob can issue
a fresh grant while he holds office.

That differs from a grant already finalized before succession. Whether
such grants attach to the office, the individual ruler or the organization
is a choice for the founding constitution.

## How an instruction could become an entry

This is a proposed verification procedure, not a chosen wire format.
Each organization needs one agreed order for its own acts. No global
ordering of unrelated organizations is required.

1. **Submit.** The signer binds the organization, previous entry's hash,
   next sequence number, action, affected identifiers, claimed capacity,
   [cryptographic profile](Cryptography.md) and supporting evidence to one
   signed instruction. Delivering it on someone's behalf confers no authority.
2. **Verify authority.** A verifier reconstructs the preceding finalized state,
   checks the signer's key at that point, then checks the exact power,
   scope and evidence the constitution requires. Reject stale, replayed
   or out-of-scope instructions. Never silently move a signed proposal
   onto a different history.
3. **Finalize.** Apply the existing finality rule to that exact entry and
   retain the proof with it. An acknowledgement from a server is insufficient.
   Only a finalized entry changes the state used for the next decision.

An independent reader starting with the recognized [founding event](Governance.md#founding-event)
must be able to check each link, authorization and finality proof. An old
copy can establish who acted at 002. By itself it cannot establish who
rules today. If the reader cannot establish a current history, report
that uncertainty rather than accept an old mandate.

## If Alice names two successors

Suppose that after 003 Alice signs **two** candidates for 004, one naming
Bob and one naming Carol. Each might be valid in isolation. Neither the
signature date nor the order in which a reader receives the instructions
settles the contest. If Bob's appointment finalizes, the rival instruction
cannot be retried as 005 under Alice's former authority.

The [worked example](Finality.md#two-instructions-for-004) shows how the
ledger can settle which appointment takes effect. Had Alice instead
[delegated a power to Bob](Finality.md#alice-replaces-bob-with-carol),
she could revoke it and appoint Carol through a later confirmed transaction.
Her authority to do so depends on the office she still holds.

## First design exercise

Start with S0–S8, then repeat with 000–005 under the separate quorum rule.
For each history, give two independent readers the same founding record,
instructions and proposed proofs in different arrival orders. Ask each to
reconstruct the ledger, name the current ruler and explain every refusal.
Use fictional participants. The following are acceptance cases:

| Case | Required result |
| --- | --- |
| Alice signs a solo instruction but never records it. | No effect. A signed draft cannot substitute for a finalized ledger entry. |
| Only Bob signs the departure at S7. | No change. The preceding two-member state still requires Alice. |
| Bob signs as ruler after S4 and Alice also submits an instruction as ruler. | Only Bob holds the office. Alice can still witness until her departure. |
| Dana tries to name a successor at 002. | Refuse: the grant covers admissions only. |
| Bob's subordinate appointment finalizes. Carol's never does. | Bob retains the appointment until a valid change finalizes. |
| Alice, still ruler, replaces Bob with Carol by a confirmed act. | Carol takes over. Bob's earlier authorized acts stand. |
| Alice tries the same replacement after transferring the sovereign office to Bob. | Refuse: Alice no longer rules. |
| A confirmation reply is lost. | Look up the transaction and verify its proof before inferring the outcome. |
| Alice signs a handoff without finalization. | Alice remains ruler; Bob has no new powers. |
| The handoff finalizes, then David submits the older grant. | Bob rules; the late grant fails. Prior valid acts stand. |
| A directory substitutes a different key for Bob after 004. | Use the binding established by the finalized history. The directory cannot replace it. |
| Alice signs with a post-quantum key but the required witnesses use only classical signatures. | No finality. The witness proof also has to meet the active profile. |
| A new signing profile takes effect after 004. | Verify 004 under the prior rules. Refuse 005 under the retired profile, even with an authentic signature. |
| A proposed amendment lowers the threshold and meets only the lower threshold. | Refuse under the existing amendment rule. |
| A prior entry is altered, omitted or imported from another group. | Reject the broken history. |
| Rival appointments arrive in opposite orders. | Accept at most one proven outcome. If proofs conflict, flag the conflict and stop. |
| The ruler loses their key and no recovery or succession can be completed. | Authority cannot move by administrative reset. The organization may be stuck. |

Continue with the [member witness exercises](Witnesses.md#design-exercises)
to test roster changes and outages. Use the [small-group decisions](Governance.md#small-group-decisions-at-founding)
to identify where progress depends on a rule the founders must supply.

## Existing work to evaluate

* [KERI](https://trustoverip.github.io/kswg-keri-specification/#general-pre-rotation)
  records key control in a Key Event Log. It distinguishes signing from
  rotation authority and commits to future rotation keys. Naming Bob in
  the organizational ledger is not itself a KERI key rotation.
* [Transaction Event Logs](https://trustoverip.github.io/kswg-acdc-specification/#transaction-event-logs-tels-as-acdc-state-registries)
  can anchor application events to a KERI key history. Evaluate whether
  [KERI witness agreement](https://trustoverip.github.io/kswg-keri-specification/#keris-algorithm-for-witness-agreement-kawa)
  and its recovery rules fit constitutive finality. A receipt for a key
  event alone cannot establish compliance with the constitution.
* [GLEIF's vLEI framework](https://www.gleif.org/en/organizational-identity/become-a-vlei-issuer-qvi/vlei-ecosystem-governance-framework)
  distinguishes the entity from its representatives and their roles.
  [DARC](https://github.com/dedis/cothority/blob/main/darc/README.md) and
  [CCF constitutions](https://microsoft.github.io/CCF/main/governance/constitution.html)
  offer examples of rule changes authorized under existing rules.
* [FROST](https://www.rfc-editor.org/rfc/rfc9591.html) distributes control
  of a signing key. Its specified ciphersuites are classical. For a witness
  quorum, evaluate separate post-quantum signatures from distinct witnesses.
