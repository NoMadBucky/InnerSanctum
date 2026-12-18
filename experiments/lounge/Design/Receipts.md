# What can a subscriber prove?

**Proposal · 2026-12-17.** Alice has signed the handoff to Bob. She goes
offline before anyone sends her a confirmation. Can the others finish
recording it? Can a reader verify it after the original host disappears?

KERI suggests a useful test: **the proof should survive the loss of its
publisher.** Keep one history per organization and let several parties
deliver the same evidence.

## What to borrow from KERI

In [KERI's indirect exchange](https://trustoverip.github.io/kswg-keri-specification/#indirect-exchange-via-witnesses-and-watchers),
the controller of an identifier issues key events. Designated witnesses
check them, sign receipts and keep copies. The key event log (KEL) with
its receipts forms a key event receipt log (KERL). A relying party can
choose its **own watchers** to compare copies independently of the issuer.

| Role in our exercise | What it contributes | What that alone proves |
| --- | --- | --- |
| Publisher | Delivers a notice, entry or proof. Anyone with permission can relay the same bytes. | The recipient has something to check. |
| Member witness | Signs for one exact entry in the capacity and stage the constitution specifies. | One eligible attestation, even if a dozen relays deliver it. |
| Watcher | Retains a verified position and compares evidence from different sources for a reader. | Agreement through a position, a gap or evidence of conflict. No additional vote. |
| Independent reader | Replays the constitution, key bindings, acts and confirmation proofs. | Who held which power at the verified position. |

A custodian can run a watcher without joining the electorate. A member
can subscribe without volunteering. Each volunteer needs their own copy
of a proposal to check; a queue that gives it to just one worker would
defeat the purpose. A delivery acknowledgement never counts as a
witness signature. A subscription ending never retires a witness.

## Finish the handoff without Alice

Use the [separate quorum history](Ledger.md#passing-the-torch). In this
variation Alice disconnects after distributing her signed 004.

1. Bob, Carol and David verify 003, Alice's authority and the exact
   handoff. They follow the [agreement procedure](Finality.md#optional-separate-witness-certificate).
   If each produces a matching final precommit, any peer can assemble
   the three into the proof. Alice need not collect or publish it.
2. Exchange the entry and receipts among authorized peers. KERI's
   [witnessing policy](https://trustoverip.github.io/kswg-keri-specification/#witnessing-policy)
   describes circulating receipts in two passes or exchanging them by
   gossip. [KERIpy's witness agent](https://github.com/WebOfTrust/keripy/blob/1.3.6/src/keri/app/agenting.py#L460-L507)
   also catches up new witnesses. Its loop here waits for **all** receipts.
   In our example, waiting for Alice's fourth receipt would defeat the
   handoff. Keep circulating the proof after the required three arrive.
3. Publish a private notice referring to `(organization DID, 004, digest)`,
   borrowing the shape of a [KERI event seal](https://trustoverip.github.io/kswg-keri-specification/#key-event-seal).
   A reader can fetch the entry and proofs from any authorized copy.
   Verify every link back to a known position. The reference alone
   cannot establish the appointment.

Keep the organization's ledger independent of Alice's personal key log.
[ACDC transaction logs](https://trustoverip.github.io/kswg-acdc-specification/#transaction-event-logs-tels-as-acdc-state-registries)
show how a signed event can commit to a separate record. Requiring Alice
to anchor every future act in her log would give her a permanent veto.

## A subscriber returns at 003

Borrow [KERIpy's comparison of key states](https://github.com/WebOfTrust/keripy/blob/1.3.6/src/keri/app/watching.py#L185-L223),
its [request for missing history](https://github.com/WebOfTrust/keripy/blob/1.3.6/src/keri/app/querying.py#L24-L87)
and its practice of [holding incomplete messages for later verification](https://github.com/WebOfTrust/keripy/blob/1.3.6/src/keri/core/eventing.py#L5315-L5332).

| What arrives | What the subscriber does |
| --- | --- |
| A notice of 005 twice, before 004 | Hold it pending. Ask another source for 004 and 005 with their proofs. A larger number cannot establish continuity. |
| 004 names Bob, then 005 names Carol | Verify both in order. Report Bob's term in history. Reconcile live permissions only after checking current state; never briefly enable Bob on replay. |
| Another copy of 004 with different matching receipts | Verify and merge additional evidence for the same entry. Do not execute the handoff again. |
| An older position | Compare the digest at that position. A matching prefix is behind, not a fork. |
| A different 004 | Fetch the evidence. Two proposals can compete. Two incompatible **confirmations** require preserving both proofs and [stopping at 003](Finality.md#when-evidence-is-missing). An unverified alert cannot veto an act. |
| Every source supplies the same verified history through 005 | They agree through 005. A disconnected or censored subscriber can still miss 006. |

## Reconciliation at a common position

**Proposed rule: a copy may lag. At the same finalized position, honest
verifiers must agree on both the history and its constitutional effect.**

At [007](Witnesses.md#eli-joins-and-david-retires), David retires as a
witness. Suppose one reader also removes him from membership. Both
readers can show the same signed entries, the same ruler and the same
three-of-four witness rule. They still disagree about David's rights.

Have each full verifier compute two digests after every entry:

* **History:** the [canonical entry digest](Cryptography.md#collecting-proofs-without-changing-the-act),
  which commits to the predecessor and thus the ordered history.
* **State:** a digest of the resulting rules and interpreter version,
  membership terms, group or stewardship status, witness seats, offices,
  successor designation or alert, grants, key bindings, record commitments
  and disposition status. Specify one encoding and ordering
  for these fields. Use only verified inputs. Exclude local clocks,
  delivery cursors, optional extra receipts and private document contents.

Save the verified position, both digests and derived state together.
Recompute the state digest from the actual records before relying on
a restored copy. Exchange signed, private summaries naming the organization,
position, profile and both digests. A summary reports what its signer
computed. It cannot finalize an entry or replace independent replay.
Reconciliation adds no requirement for all subscribers to acknowledge.

1. **Compare regularly.** Check on receipt, reconnect, restart and
   periodically even when pub/sub is silent. Ask independent sources
   for the digests at the last position both copies claim to have.
2. **Matching prefix, one copy behind:** fetch missing entries and proofs.
   Verify each under its predecessor's rules. Advance only through a
   contiguous verified history. Never discard a newer verified position
   because a peer supplied an older one.
3. **Same history, different state:** replay from the last trusted matching
   checkpoint or founding. Compare results entry by entry to locate the
   first difference. Rebuild a faulty local view from verified inputs.
   Never reset [witness votes or locks](Witnesses.md#what-a-witness-does)
   during a rebuild. A verifier that cannot reproduce the result must
   suspend signing and live actions that depend on it. A peer's
   unsupported claim cannot halt the organization.
4. **Different history:** locate the first differing entry and verify
   both proofs. Repair a missing or corrupt copy. If both alternatives
   satisfy finality, [preserve the conflict and stop](Finality.md#when-evidence-is-missing).
   Neither chain length nor a poll of subscribers can settle it.
5. **Matching state, wrong enforcement:** if the host still lets Bob
   exercise Carol's powers, [repair the host's permissions](Spaces.md#from-a-confirmed-act-to-a-group-change)
   against current verified authority. Replaying the ledger must never
   reissue credentials or release keys.

Agreement through 007 cannot establish that 008 does not exist. A
[live check](Finality.md#checking-a-live-claim) still needs a reachable
source of current order. A sole verifier can check its own replay, but
an isolated backup cannot detect its own rollback.

**Missed alert test.** Disconnect at [S5](Ledger.md#one-organization-from-alice-to-bob).
Miss David's exit at S6 and both later departures. At S8, catch up to
Bob as sole steward with **Successor needed** since S6. On the J1 branch
the group is active again, but David's new membership does not restore
his designation. Only J2 clears the alert. A delayed S6 notification
must not reopen it.

## What pub/sub adds

* **Notify, then fetch.** Key2Web3 used Redis Pub/Sub for upload progress.
  [Redis](https://redis.io/docs/latest/develop/pubsub/#delivery-semantics)
  can lose an update during disconnection. Follow [Space sync](https://atproto.com/guides/space-sync):
  use notices to prompt a verified fetch. Check periodically even in
  silence. Authorized peers need a way to exchange proofs outside the
  original host.
* **Resume independently.** Follow [Bluesky's jetstream-spaces guide](https://github.com/bluesky-social/jetstream-spaces/blob/7916fc1dad4476a09818550f9e52c7899ec26946/docs/JETSTREAM_SPACES_APP_GUIDE.md#L349-L355).
  Save each reader's stream position with the source archive identity
  and local updates, atomically. Track the last contiguous verified ledger
  entry separately. On a change of archive, keep that trusted entry and
  rebuild the delivery position. [Duplicate content can have a new stream number](https://github.com/bluesky-social/jetstream-spaces/blob/7916fc1dad4476a09818550f9e52c7899ec26946/docs/JETSTREAM_SPACES_APP_GUIDE.md#L415).
* **Keep the evidence private.** Use opaque channels and protect notices
  and proofs under the [founding profile](Cryptography.md). A watcher
  needs no minutes, recovery shares or officeholder's private keys.
  Include retained notices, watcher copies and replay archives in
  [disposition](Ledger.md#the-last-exit).

## Where witness agreement stops

[KERI's Algorithm for Witness Agreement](https://trustoverip.github.io/kswg-keri-specification/#keris-algorithm-for-witness-agreement-kawa)
starts with **one controller ordering its own key events**. That controller
can be a group. KERI's witnesses need not decide which of two independent
people gets to act next. A witness normally receipts the first verified
version it accepts at a position. This is a rule for that witness, not
a universal arrival time.

Consider four witnesses, three receipts required, a fixed roster and no
supersession. Any two triples overlap in two witnesses. If at most one
can sign twice, two conflicting triples are impossible. But if two see
each version first and none signs twice, **neither version wins**.
Broadcasting both again cannot resolve that split.

At [V1](Finality.md#if-an-exit-and-an-election-race), David and Carol can
each validly witness their own exit. Their proofs have **no signer in
common**. Neither has misbehaved. Even perfect distribution cannot tell
us which exit changes the electorate first. That needs a [common order](Finality.md#one-order-for-different-signers).

KERI also permits [specific recovery rotations to supersede earlier events](https://trustoverip.github.io/kswg-keri-specification/#superseding-recovery-and-reconciliation).
For our ledger, recovering a key cannot erase Bob's finalized term or
undo his lawful acts. A correction needs a new authorized entry. Use
KERI's evidence patterns with our post-quantum requirements; an ordinary
KERI receipt cannot substitute for a constitutional proof.
