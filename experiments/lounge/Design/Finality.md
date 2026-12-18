# When does Alice's decision become official?

**Decision · 2026-12-17.** In the [dictator model](Ledger.md), Alice has
the final word while she holds office. The ledger makes her decision official.

## The constitutional rule

**The current ruler may decide and submit an act directly. The act takes
effect only on ledger confirmation.** No other person, operator or witness
has discretion to approve or veto the decision on its merits.

1. **Alice decides.** She signs and submits her instruction against the
   latest confirmed entry.
2. **The ledger checks.** Does Alice still hold office? Is the signature
   valid? Does the instruction follow the constitution and refer to the
   current entry? The ledger has no say in whether Bob is a good choice.
3. **The ledger confirms.** It records the valid act as the next final entry
   and provides verifiable proof. At that point the act is law within the
   organization. A delivery acknowledgement only means the order arrived.

If Alice loses the reply, she checks the ledger. The act takes effect when
the ledger confirms it, even if Alice never receives her copy of the proof.

## Alice replaces Bob with Carol

Start at 003 in the [ledger example](Ledger.md#one-ruler-one-organization).
In this branch Alice appoints a membership officer and remains ruler.

| Transaction | Confirmed state |
| --- | --- |
| 004: Alice appoints Bob. The ledger confirms it. | Bob is membership officer. |
| Alice signs an appointment for Carol and never submits it. | Bob still holds office. |
| Alice submits a change, but it has not finalized. | Bob still holds office. Carol has acquired no authority. |
| 005: Alice revokes Bob's appointment and appoints Carol. The ledger confirms the replacement. | Carol now holds office. Bob's authorized acts during his tenure stand. |

For a single-occupant office, we propose one **replace** transaction where
the constitution permits it. Name the exact appointment being revoked and
the new appointee. Both changes take effect together or neither does. If
revocation and appointment are separate transactions, a vacancy can exist
between their confirmations.

**[Passing the torch](Ledger.md#passing-the-torch)** transfers the sovereign
office itself. If that is the act confirmed at 004, Alice's authority ends
and Bob's begins at 004. Only Bob can now pass the torch to Carol.

## Two instructions for 004

In the ordinary case Alice checks the confirmation of 004 before issuing
005. If two instructions reference 003, only one can become 004. A later
signature or an earlier delivery cannot displace the confirmed entry.

If Alice still rules, she can issue a fresh instruction against 004.
The ledger preserves both the original decision and the subsequent change.
Nobody can silently move an instruction signed against 003 to 005.

## How to prove confirmation

The engineering question is how an independent reader can verify that the
ledger confirmed exactly one entry at a given position. Two readers may
have copies of different ages. The shorter verified history must match
the beginning of the longer one.

For the first exercise, treat the ledger as one logical register. A
confirmation identifies the organization, sequence number, predecessor,
exact transaction and [cryptographic profile](Cryptography.md), with the
proof required by the preceding state. A retry of an already confirmed
transaction should return its proof without executing it again.

### Proposed member witness certificate

Start with four [registered member witnesses](Witnesses.md). Any three can
certify an entry. Whether an instruction is authorized and whether it has
enough witness signatures are separate checks. Even a unanimous certificate
cannot give Dana the power to name a successor.

1. **Reconstruct the rules.** Start at the recognized founding record.
   For each later entry, take the constitution, signing keys, witness
   roster and quorum from its finalized predecessor. Verify the signed
   instruction under those rules.
2. **Check the proof.** Each witness signs a distinct message type called a
   *precommit*, the second voting stage in the proposed consensus procedure.
   It binds the organization, sequence number, predecessor, entry digest,
   roster version and digest, cryptographic profile, round and stage.
   Count one valid signature per registered member on the same precommit.
   Never combine preliminary votes, rounds or rosters.
3. **Apply once.** The entry and a sufficient set of matching precommits
   form the finalized record. Anyone with the evidence can verify it.
   Link the next entry to the digest of the canonical entry body, excluding
   the certificate. Two different qualifying triples for 004 must yield
   the same predecessor for 005.

Any two triples out of four overlap in at least two witnesses. With at
most one faulty witness, at least one in the overlap is honest and will
not precommit conflicting entries in the same round. Across rounds, use
the full [Tendermint rules for locks and retries](https://arxiv.org/html/1807.04938v3#S3)
as a design reference. A timeout can start another round but cannot on its
own release a lock. Collecting three unrelated receipts would lose that
protection. The consensus implementation is still open.

## When evidence is missing

* **Partition.** With a fresh 2–2 network split, neither side can make a
  certificate alone. Progress needs three cooperating witnesses, an eligible
  instruction and eventually timely communication. The fault budget is one
  in total for the four-member roster. Two unavailable witnesses can halt
  confirmations even though they have no constitutional veto. A timeout
  grants no power to lower the threshold or install replacements.
* **Stale copy.** A reader holding only 003 can say “Alice held office at
  003.” Bob might already hold a valid 004. For a new organizational act,
  require finalization against its exact predecessor. For a standalone
  inquiry about current authority, report the last verified position until
  a freshness procedure is agreed.
* **Conflicting certificates.** If two different valid entries appear
  certified at 004, the trust assumptions have failed. Preserve both proofs
  and suspend reliance on the disputed history. No longest-chain rule,
  administrator or local arrival order can repair it.
