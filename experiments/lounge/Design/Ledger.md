# Organizational ledger: passing the baton

**Planning exercise · 2026-12-17.** Apply the [governance principles](Governance.md#three-principles)
to a constitution with one sovereign office. It can pass directly to
a successor or fall vacant. The [finality rule](Finality.md#the-constitutional-rule)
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
example each member volunteers to witness. S0 records adoption of the
founding rules. It is not an application to join an existing group. The
last column gives the requirement for the **next** act by the ruler.

| Entry | Act | Who authorizes | Who witnesses | Next ordinary act requires |
| --- | --- | --- | --- | --- |
| S0 | Found the organization. | Alice | Alice | Alice alone |
| S1 | Admit Bob. | Alice | Alice | Alice and Bob |
| S2 | Admit Carol. | Alice | Bob | Alice and either other member |
| S3 | Admit David. | Alice | Carol | Alice and any two others |
| S4 | Transfer sovereignty to Bob. | Alice | Carol, David | Bob and any two others |
| S5 | David leaves. | David | David | Bob and either other member |
| S6 | Carol leaves. | Carol | Carol | Bob and Alice |
| S7 | Alice leaves. | Alice | Alice | Bob alone |
| S8 | Adopt a new record. | Bob | Bob | Bob alone |

Admission includes the incoming member's consent and verified keys.
S5–S7 each use the [personal exit rule](Witnesses.md#voluntary-withdrawal).
The departing person signs and self-witnesses, even while Bob rules.
Bob cannot do the reverse: silence from Alice does not entitle him to
remove her under the future solo rule.

**Acceptance test:** Give a reader the founding record and exported proofs
through S8 after Alice's account and the original host are gone. They
must be able to identify the same organization, verify the handoff at S4
and establish Bob's authority at S8. The group's identifier, records and
past acts survive the complete replacement of its founding membership.

## An impasse without a ruler

Branch from S3, **before** Alice voluntarily hands over the office.
For this exercise the founding constitution names two independent people
to certify a death. Both must sign the finding. It ends the deceased
person's membership as well as their term. This is an example of a
trigger, not a mandatory choice of evidence for every group.

| Entry | What is recorded | Members after | Active witnesses after | Ruler after |
| --- | --- | --- | --- | --- |
| V1 | A valid finding establishes Alice's death. | Bob, Carol, David | Bob, Carol, David | Vacant |
| V2 | David signs and witnesses his own exit from the space. | Bob, Carol | Bob, Carol | Vacant |
| V3 | Bob and Carol both select Bob against V2. | Bob, Carol | Bob, Carol | Bob |
| V4 | Bob adopts a record. Carol witnesses it. | Bob, Carol | Bob, Carol | Bob |

At V1 Bob and Carol prefer Bob. David disagrees. **Two of three does
not elect Bob.** David is free to stay and disagree. He can also leave
without endorsing Bob or asking permission. At V2 the old preferences
have no force. Only fresh, unanimous choices from Bob and Carol can
[confirm V3](Finality.md#confirmation-without-a-ruler). The transition
requires no new signature from Alice.

Try these variations:

* **Incapacity.** Use the prescribed incapacity finding instead. In this
  variant Alice remains a member but cannot witness the succession. She
  still counts for ordinary member-based thresholds after the election.
* **Retire but stay.** At V2 David resigns only his volunteer seat.
  Bob and Carol still need to choose again. David remains a member and
  can still witness his own exit. His membership-based access continues.
* **One elector.** Instead of V3, Carol also witnesses her own exit.
  Bob can select himself as an already admitted, eligible member. He
  acquires no office until he records that choice.
* **Last member.** After Carol leaves, Bob may instead witness his own
  exit. The organization ends. If he selects himself first, he can then
  self-witness ordinary acts as sole sovereign.

After V3, ask a custodian to [release the approved minutes](Succession.md)
to Bob. Repeat with the old votes, a stale role list and a different
device key. None of those can substitute for the finalized election
and Bob's verified key binding.

## The last exit

Continue from S8. Bob is the only member and sovereign. At S9 he signs
and self-witnesses his departure. **There is no S10.** The rules at S8
determine the [disposition](Governance.md#when-the-last-member-leaves).
The same rule applies if the last member leaves during a vacancy.

1. Verify the final act and the resulting empty membership. Apply the
   terminal state in that act. End all mandates, stop issuing credentials
   and close access to the organization. A pending exit does nothing.
2. Carry out any existing disposition instructions. Otherwise delete the
   group, ledger and proofs, records and attachments, indexes, replicas,
   backups and recovery keys under organizational control. Include witness
   copies. Give custodians the authenticated closure instruction before
   erasing the evidence they need to check it.
3. Track outstanding work separately from the end of authority. Retry
   unavailable custodians and [network cleanup](Spaces.md#leaving-and-deletion)
   without reopening the group. Purge temporary work records on completion.
   Retaining an archive or permanent receipt requires a provision for it.

**Restore test.** Adapt [Catbird's recovery journal](https://github.com/joshlacal/labyrinth/blob/b44f17cac360cb111af8bc037ebb4bd8d805b3c5/labyrinth-recovery/README.md#L7-L11).
During cleanup, store the authenticated deletion order outside the
backup being erased. Interrupt cleanup, restore S8 and require the
custodian to apply the outstanding order before serving anything.

Default deletion sacrifices later independent replay. It cannot recall
copies already made by individuals. Once the temporary order is erased,
an isolated S8 backup cannot tell whether S9 happened. It must not
resume service without independent evidence of current authority.
How to establish that freshness for a returning replica remains open.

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

### Proving a delegation

Borrow [Claimstead's distinction between delegation and trust](https://github.com/jedelman/Build-guild/blob/649442b44c34f932ec78304ff0bb35e391062233/notes/designation-primitive.md).
At 002 Dana cites the exact grant at 001. A reader checks Alice's power
to issue it, Dana's key, the permitted act and whether that grant still
applied at 002. In this exercise any further delegation would need
explicit permission and could not exceed the original grant. Trusting
Dana to certify a fact about an applicant would give her no power to
admit one.

Repeat the check after 003. Eli's admission stands, but a queued second
admission from Dana fails. Revocation ends the power to act again.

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

Start with S0–S9, branch at S3 for V1–V4, then repeat with 000–005 under
the separate quorum rule.
For each history, give two independent readers the same founding record,
instructions and proposed proofs in different arrival orders. Ask each to
reconstruct the ledger, name the current ruler and explain every refusal.
Use fictional participants. The following are acceptance cases:

| Case | Required result |
| --- | --- |
| Alice signs a solo instruction but never records it. | No effect. A signed draft cannot substitute for a finalized ledger entry. |
| Only Bob signs Alice's departure at S7. | Refuse. Only Alice can exercise her right of exit. |
| David goes offline or loses Space access at V1. | His seat still counts. Bob and Carol cannot elect without him. |
| David adds an appointment to his exit. | Refuse the combined act. His personal authority covers only his exit. |
| Bob and Carol reuse choices made before V2. | Refuse. The electorate and predecessor changed. |
| An old backup or a fresh admission arrives after S9. | No revival. A new group must found a new identity. |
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
