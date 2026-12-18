# Organizational ledger: passing the baton

**Planning exercise · 2026-12-17.** Apply the [governance principles](Governance.md#three-principles)
to the simplest constitution: one person rules until they designate a
successor. Finalization is constitutive in this model. How to reach finality
when instructions conflict is an open protocol decision.

## One ruler, one organization

In the **dictator model**, the current ruler has full authority to act for
the group, delegate powers, revoke them and name a successor, subject to
the constitution. Delegation grants a defined power while the ruler remains
in office. Succession replaces the ruler. Neither transfers a private key.

Consider one organization's finalized history:

| Entry | Instruction or founding act | Effect of finalization |
| --- | --- | --- |
| 000 | Founders adopt the constitution naming Alice. | Alice can act for the organization. |
| 001 | Alice delegates admission of members to Dana. | Dana can admit members, not appoint a successor. |
| 002 | Dana admits Eli. | Eli is a member. |
| 003 | Alice revokes Dana's grant. | Dana loses that power. Eli remains a member. |
| 004 | Alice designates Bob as successor. | Alice's authority as ruler ends and Bob's begins in the same entry. |
| 005 | Bob designates Carol as successor. | Carol rules the same organization. Entries 000–004 remain verifiable. |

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

1. **Propose.** The signer binds the organization, previous entry's hash,
   next sequence number, action, affected identifiers, claimed capacity,
   [cryptographic profile](Cryptography.md) and supporting evidence to one
   signed instruction. Delivering it on someone's behalf confers no authority.
2. **Authorize.** A verifier reconstructs the preceding finalized state,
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
Bob and one naming Carol. Each might be valid in isolation. A hash chain
exposes the fork. Signatures and timestamps alone cannot choose a winner.

**Illustrative witness rule, not a decision:** require three of four
independent witnesses to attest the same entry. Witnesses attest order;
they do not choose the ruler. With a fixed set, at most one dishonest
witness and honest witnesses durably refusing to sign twice for the same
position, two sets of three would overlap in at least one honest witness.
Both successors cannot finalize.

A two-two split can nevertheless stall indefinitely. Neither candidate
takes effect. The design still needs a way to make progress without allowing
two winners. If Bob's appointment finalizes, the rival instruction cannot
be retried as 005 under Alice's former authority.

## First design exercise

Give two independent readers the same founding record, instructions and
proposed proofs in different arrival orders. Ask each to reconstruct the
ledger, name the current ruler and explain every refusal. Use fictional
participants. The following are acceptance cases for the design:

| Case | Required result |
| --- | --- |
| Dana tries to name a successor at 002. | Refuse: the grant covers admissions only. |
| Alice signs a handoff without finalization. | Alice remains ruler; Bob has no new powers. |
| The handoff finalizes, then David submits the older grant. | Bob rules; the late grant fails. Prior valid acts stand. |
| A directory substitutes a different key for Bob after 004. | Use the binding established by the finalized history. The directory cannot replace it. |
| Alice signs with a post-quantum key but the required witnesses use only classical signatures. | No finality. The witness proof also has to meet the active profile. |
| A new signing profile takes effect after 004. | Verify 004 under the prior rules. Refuse 005 under the retired profile, even with an authentic signature. |
| A proposed amendment lowers the threshold and meets only the lower threshold. | Refuse under the existing amendment rule. |
| A prior entry is altered, omitted or imported from another group. | Reject the broken history. |
| Rival appointments arrive in opposite orders. | Accept at most one proven outcome. If proofs conflict, flag the conflict and stop. |
| The ruler loses their key and no recovery or succession can be completed. | Authority cannot move by administrative reset. The organization may be stuck. |

**Decisions needed next:** Who can submit and finalize an entry? How does
a split resolve, how does a reader learn the latest finalized entry, and
how can the witness set change safely? Does succession require acceptance
by the successor? Which grants survive it? What recovery evidence can the
constitution recognize if the ruler disappears?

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
