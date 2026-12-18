# When does Alice's decision become official?

**Decision · 2026-12-17.** In the [dictator model](Ledger.md), Alice has
the final word while she holds office. The ledger makes her decision official.

## The constitutional rule

**The current ruler may decide and submit an act directly. The act takes
effect only on ledger confirmation.** No other person, operator or witness
has discretion to approve or veto the decision on its merits.

This rule covers the ruler's instructions. The constitution separately
authorizes [personal exits and elections during a vacancy](#confirmation-without-a-ruler).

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

Start at 003 in the [separate quorum example](Ledger.md#passing-the-torch).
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

An independent reader first asks whether the entry meets the organization's
own rules. How well those rules prevent conflicting histories is a separate
question. Report the rule and evidence actually used at each position.

Every confirmation binds the organization, sequence number, predecessor
if any, exact transaction, constitution and [cryptographic profile](Cryptography.md).
The founding rule governs the first entry. For later entries, use the proof
required by the preceding state. A retry of a confirmed transaction returns
its proof without executing it again.

### Size-based confirmation

For the [first exercise](Ledger.md#one-organization-from-alice-to-bob),
use a single ordered register for this organization. The ruler's client
checks the last confirmed entry and submits one instruction at a time.

1. **Solo.** The sovereign witnesses their own act. Their client durably
   stores the signed instruction and a separate signed confirmation of
   its recording. No volunteer enrollment or second person is needed.
   The founder's personal history and the organization's ledger remain
   separate.
2. **Multiple members.** Check the ruler's signed instruction and collect
   the [required additional attestations](Witnesses.md#founding-and-quorum)
   on the same entry from distinct eligible witnesses. Record the entry
   with the complete proof. A submission missing a required witness stays
   pending. A different key belonging to the ruler cannot fill the gap.
3. **Replay.** Verify the right to act, the applicable count and each
   signer's role before applying the entry. Membership or policy changes
   take effect for subsequent entries. Keep the evidence with the record.

**Limit of the default.** In a three-person space, Alice could sign two
incompatible orders for the same position. Bob could witness one and Carol
the other without either witness signing twice. Both sets of signatures
meet the count. The simple rule relies on the ruler maintaining one history,
including across devices and backups. It cannot by itself prove that no
other history exists. Keep independently held copies and compare confirmed
positions when reconnecting. A group that needs stronger protection can
choose a different confirmation procedure at founding.

### Confirmation without a ruler

The [vacancy exercise](Ledger.md#an-impasse-without-a-ruler) uses three
special proofs. Each is authorized by the **preceding** rules. None
requires the outgoing ruler, an ordinary ruler's quorum or a Space admin.

| Entry | Required proof in this exercise | Result |
| --- | --- | --- |
| Vacancy | The prescribed signed finding for this incumbent, term and cause. | End the term and exclude that person from the election. Apply any prescribed effect on membership. |
| Voluntary withdrawal | The member's signed choice and their own distinct witness confirmation for that precise exit. | End only their seat or both membership and seat, as chosen. This proof also works while a ruler serves. |
| Election | Every active witness explicitly signs the same election entry naming one eligible successor and their established key binding. | Fill the vacant office. No additional ratification. |

For an election, bind the vacancy entry, current predecessor, exact active
roster and candidate. Reconstruct the roster independently. Require at
least one elector and one matching choice from **each**. A candidate's
acceptance, if required, is separate. The election proof cannot be
assembled from attendance, ordinary witness receipts or informal preferences.

Borrow the `basis` field from [Build Guild's Claimstead prototype](https://github.com/jedelman/Build-guild/blob/649442b44c34f932ec78304ff0bb35e391062233/src/collective.js#L126-L177).
It tests votes against a particular membership list and amendments against
the prior charter. For our election, make the basis mandatory and include
the [volunteer registrations](Witnesses.md#voluntary-withdrawal). David
can retire from service without changing membership. A ballot that names
only the members would miss that change.

### If an exit and an election race

Suppose all three electors at V1 sign for Bob. David also signs his own
exit against V1. **Two valid submissions do not establish their order.**
For the exercise assume the register accepts exactly one next entry for
each predecessor. The order is separate from permission to leave.

| What the register confirms first | What happens to the other submission |
| --- | --- |
| David's exit | All votes against V1 are stale. Bob and Carol must choose again, even if they still want Bob. |
| The unanimous election | Bob rules. David can sign and witness his exit against the new entry. Bob cannot prevent it. |
| David's exit while Carol also submits an exit | Carol resubmits against the new state. Neither person may sign for the other. If only Bob remains, he must still record his choice to fill the vacancy. |

If any entry leaves zero members, [dissolve](Ledger.md#the-last-exit)
in that entry. Never reapply an old submission against a new state.

**Open engineering question:** how can readers verify a single order
without giving the host discretion over exits? Comparing last verified
positions can expose a fork, as in [Catbird's key-history witness](https://github.com/joshlacal/labyrinth/blob/b44f17cac360cb111af8bc037ebb4bd8d805b3c5/labyrinth-witness/README.md).
That service checks key changes, not elections. A deterministic sort
of all known submissions can still change the apparent winner when a
missing submission arrives. Test a partition with two competing
confirmations. Neither a hash tie-break nor a host timestamp is authority
to install an officer or destroy records.

### Optional separate witness certificate

In the [second exercise](Ledger.md#passing-the-torch), three of four
registered witnesses certify the initial entries in addition to the
actor's authorization. Even a unanimous certificate cannot give Dana
the power to name a successor.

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

An automated verifier should explain its result. Adapt [NBD's distinction
between invalid and incomplete evidence](https://github.com/pfrazee/nbd/blob/c0d40869ad16bca741d94847673da9aea8905fed/core.md#L21-L30):

* **Incomplete:** a referenced proof is unavailable or confirmation is
  still pending. Fetch the missing evidence. Never infer an empty roster.
* **Rejected:** the evidence proves a bad signature, stale predecessor
  or lack of authority. More signatures cannot repair that instruction.
* **Verified through an entry:** report the office and applicable rules
  at that position. Replaying it must not trigger [key delivery](Succession.md)
  or other live actions.
* **Conflicting confirmations:** if two different entries at the same
  position each appear to meet the rule, retain both proofs, identify
  the last common entry and suspend reliance on the disputed history.
  Only a resolution procedure established before the conflict can settle
  it. Local arrival order and administrator preference have no authority.

Two limits on progress:

* **Partition under the separate quorum rule.** With a fresh 2–2 network
  split, neither side can make a certificate alone. Progress needs three
  cooperating witnesses, an eligible instruction and eventually timely
  communication. The fault budget is one in total for the four-member
  roster. Two unavailable witnesses can halt confirmations even though
  they have no constitutional veto. A timeout grants no power to lower
  the threshold or install replacements.
* **Stale copy.** A reader holding only 003 can say “Alice held office at
  003.” Bob might already hold a valid 004. For a new organizational act,
  require finalization against its exact predecessor. For a standalone
  inquiry about current authority, report the last verified position until
  a freshness procedure is agreed.
