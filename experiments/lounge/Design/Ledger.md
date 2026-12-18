# Organizational ledger: passing the baton

**Planning exercise · 2026-12-17.** Apply the [governance principles](Governance.md#three-principles)
to a constitution with one sovereign office. A ruler can designate a
successor for later or transfer the office now. The [finality rule](Finality.md#the-constitutional-rule)
makes the confirmed ledger decisive when instructions conflict. Each group
chooses [what counts as confirmation](Witnesses.md#founding-and-quorum).

## One ruler, one organization

In the **dictator model**, the current ruler has full authority to act for
the group, delegate powers, revoke them and name a successor, subject to
the constitution. Alice can submit her decisions directly. Ledger
confirmation makes them official without requiring anyone else's approval.
Delegation grants a defined power while the ruler remains in office.

## One organization from Alice to Bob

Alice has a personal account. The group begins at S0 when she and Carol
both adopt its terms. The founding proof establishes both memberships.
Neither is witnessing their own admission to an existing group. Everyone
in this example volunteers to witness. Use the [size-based defaults](Witnesses.md#founding-and-quorum).

| Entry | Act | Who authorizes | Witnesses or founding proof | People left | Successor after |
| --- | --- | --- | --- | --- | --- |
| S0 | Found the group. Alice rules. | Alice and Carol | Both sign the founding record | 2 | Carol |
| S1 | Admit Bob. | Alice | Carol | 3 | Carol |
| S2 | Name Bob in place of Carol. Alice still rules. | Alice | Carol | 3 | Bob |
| S3 | Admit David. | Alice | Carol | 4 | Bob |
| S4 | Transfer sovereignty to Bob. | Alice | Carol, David | 4 | Needed |
| S5 | Bob names David. | Bob | Alice, Carol | 4 | David |
| S6 | David leaves. | David | David | 3 | Needed |
| S7 | Carol leaves. | Carol | Carol | 2 | Needed |
| S8 | Alice leaves. Group status ceases. Bob is sole steward. | Alice | Alice | 1 | Needed |

Admission includes acceptance of the terms and verified keys. S6–S8 use
the [personal exit rule](Witnesses.md#voluntary-withdrawal). No appointment
or replacement is required to leave. At S6 the ledger raises the
[high alert](Governance.md#high-alert-successor-needed). Bob still rules.
At S7 he needs Alice for his next ordinary act. Her silence cannot
substitute for her exit at S8.

**Acceptance test:** Give a reader the founding record and exported proofs
through S8 after Alice's account and the original host are gone. They
must be able to identify the same organization, verify the handoff at S4
and distinguish Bob's rule at S7 from his stewardship at S8. Both
founders have left. The same identifier, records and past acts survive.

## Reviving group status

Branch from S8. In this exercise the [stewardship rule](Governance.md#group-status-and-stewardship)
is already in the founding constitution. An invitation to David leaves
Bob the sole steward. Reject David's old acceptance at S3, even if the
wording has not changed.

| Entry | Required evidence | Result |
| --- | --- | --- |
| J1 | Bob authorizes and self-witnesses admission as steward. David signs a fresh acceptance of the current terms for this admission. | Group status resumes with two members. Bob's existing term resumes. David rejoins without his former designation. **Successor needed** persists. |
| J2 | Bob names David for his new membership. David, separately registered as a volunteer at J1, witnesses the act. | The alert clears. Bob still rules. |

At J1 verify both people, the same organization, the predecessor and
the exact terms in force. David cannot witness his admission. His
volunteer registration requires fresh consent and applies only after
J1. If the office had been vacant, revival alone would not fill it.

**Race J1 against S9.** Both reference S8. If J1 finalizes first,
Bob's old exit cannot dissolve the revived group. A fresh exit would
leave David as steward. If S9 finalizes first, even a signed acceptance
cannot reopen the dissolved organization.

## When the designation matters

Branch from S3 instead of taking S4. The constitution names two
independent people to certify a death. Both must sign the finding,
which ends the deceased person's membership and term. Compare:

| Entry | What finalizes | Result |
| --- | --- | --- |
| N1 after S3 | The prescribed finding establishes Alice's death. | Bob succeeds in this entry because S2 still applies. No ballot. The new term needs a successor. |
| L1 instead of N1 | Bob signs and witnesses his own departure. | Alice rules. Bob's designation ends. **Successor needed**. Carol's earlier designation does not revive. |
| L2 after L1 | Alice readmits Bob on fresh terms of membership. Carol witnesses. Bob accepts the current terms and volunteers again. | Four members and four volunteers. Still no designated successor. |

Only one of N1 and L1 can occupy the next position. If N1 wins, Bob's
old exit cannot be replayed as the departure of a serving ruler. If L1
wins, a later finding cannot install the departed Bob. Apply the rules
at its actual predecessor.

## An impasse without a ruler

Continue from L2. Alice dies **before naming a replacement**. Only
this gap calls for the unanimous fallback in this constitution.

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
* **One elector, two members.** Instead of V3, Carol retires from
  witnessing but remains a member. Bob is the sole elector and can
  record his choice of himself under this constitution.
* **One member.** If Carol leaves altogether, Bob becomes sole steward
  with a vacant office. He can [revive group status](#reviving-group-status)
  by admitting a second person who accepts the terms, or self-witness
  his own exit. Only the latter ends the institution.

After V3, ask a custodian to [release the approved minutes](Succession.md)
to Bob. Repeat with the old votes, a stale role list and a different
device key. None of those can substitute for the finalized election
and Bob's verified key binding.

## The last exit

Continue from S8 instead of J1. Bob is sole steward. At S9 he signs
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
Test the [proposed live check](Finality.md#checking-a-live-claim) with
the old signing state restored too. Silence cannot distinguish a closed
organization from an unreachable one.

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
| 000 | Founders name Alice ruler and Bob her successor. | Only Alice can exercise the sovereign's powers. |
| 001 | Alice delegates admission of members to Dana. | Dana can admit members, not appoint a successor. |
| 002 | Dana admits Eli. | Eli is eligible to witness. The registered roster still has four members. |
| 003 | Alice revokes Dana's grant. | Dana loses that power. Eli remains a member. |
| 004 | Alice transfers sovereign authority to Bob. | Bob rules. Alice loses the power to revoke the transfer. |
| 005 | Bob transfers sovereign authority to Carol. | Carol rules the same organization. Entries 000–004 remain verifiable. |

At 004, Alice's signature authorizes the transfer. Bob, Carol and David
can supply the three witness signatures even if Alice goes offline after
submission. Bob's new term has no successor named. That alert does not
prevent the voluntary transfer at 005. All four remain witnesses through
005. The [roster example](Witnesses.md#eli-joins-and-david-retires)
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

Start with S0–S9. Compare revival at J1 with the last exit at S9.
Branch from S3 for N1 or L1–L2 and V1–V4. Then repeat with 000–005
under the separate quorum rule.
For each history, give two independent readers the same founding record,
instructions and proposed proofs in different arrival orders. Ask each to
reconstruct the ledger, name the current ruler and explain every refusal.
Use fictional participants. The following are acceptance cases:

| Case | Required result |
| --- | --- |
| Alice controls two accounts and signs alone. | No group founding. Two distinct people must adopt the terms. |
| Bob presents S2 as a transfer of sovereignty. | Refuse. Alice still rules until a transfer or a valid succession trigger finalizes. |
| David only retires from witnessing at S6. | His membership and designation remain. No successor alert. |
| Only Bob signs Alice's departure at S8. | Refuse. Only Alice can exercise her right of exit. |
| A proposed second member signs a different version of the terms at J1. | No revival. Bob remains steward. |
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
  the organizational ledger is not itself a KERI key rotation. The
  [publication exercise](Receipts.md) follows 004 after Alice goes offline.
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
