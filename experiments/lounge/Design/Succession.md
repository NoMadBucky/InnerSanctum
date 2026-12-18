# Can Bob recover the minutes?

**Proposed exercise · 2026-12-17.** Alice has died. Her devices and the
original host are unavailable. Bob needs the last approved minutes. Can
an independent custodian establish **who succeeded Alice, which version
is official and who may read it**? Each question needs different evidence.

Insert entry M after S3 in the [designation exercise](Ledger.md#when-the-designation-matters).
First try N1 with Bob still named. Then try L1–L2 and the
[fallback election](Ledger.md#an-impasse-without-a-ruler). Rebuild all
subsequent proofs for each branch. The access and custody rules below
are examples.

## Before the vacancy

**Who should receive access when an office changes hands?** Adapt
[Quilt's choice of audience](https://github.com/fcjr/quilt/blob/66bd52d99fc349801ef4997a8ebe8a71bfbb5abe/docs/community-spaces.md#L1-L25).
Suppose the constitution sets the first two rules. Alice controls her
personal notes.

| Record | Who may read | Effect of succession |
| --- | --- | --- |
| Approved minutes, including those from prior terms | Current holder of the sovereign office | Bob becomes entitled to the minutes. |
| A confidential attachment shared with named people | Only the named recipients | Bob needs a separate grant unless already named. |
| Alice's personal working notes | Alice | Outside the organization and its recovery process. |

* **Identify the official copy.** At M, Alice adopts an encrypted revision
  of the minutes by document DID and digest. Carol and David witness the
  act under the four-member rule. A later draft can name it as a parent
  without replacing it. Follow [atproto-vault's revision model](https://vault.scrolls.org/rfcs/005-revisions-and-sync/)
  for competing edits. Only the [ledger](Finality.md) settles adoption.
  Keep the restricted attachment under a separate key.
* **Prepare for loss.** Retain the encrypted revision and a protected
  means of recovering its record key independently of Alice and the host.
  Test this when accepting a record into custody. If Alice holds the only
  usable key, electing Bob cannot make the minutes recoverable.
* **Separate the keys.** Use the [founding profile](Cryptography.md#nist-baseline)
  for signing, witnessing and protecting record keys. Follow
  [atproto-vault](https://vault.scrolls.org/rfcs/001-architecture/) in
  keeping unlock material independent of AT sign-in. Its [experimental
  suite](https://vault.scrolls.org/rfcs/002-cryptographic-identity-and-keys/)
  uses ML-KEM-1024 for key delivery and ML-DSA-87 for revision signatures.
  Its [shared-vault draft](https://vault.scrolls.org/rfcs/006-shared-vaults/)
  leaves administrator succession open.

## What a custodian checks

Borrow the separation in [Croft's admission tests](https://github.com/CroftCommunity/croft/blob/e620cc0d8da1a3d85a4f513e17df14aeb05bd8ec/core/social-tree-core/tests/keylayer_seam.rs#L102-L215):
prepare a change, verify the governance decision, then apply only the
change it authorizes. Croft uses this for encrypted group admission.
Here the requested change is **one key delivery**. It executes an
existing right. A custodian cannot widen that right or change the rule.

| Evidence available | What the custodian can conclude |
| --- | --- |
| S2: Bob is named to succeed Alice | Alice still holds office. The designation gives Bob no key. |
| N1: the prescribed finding and Bob's still-valid designation | Bob succeeded Alice at N1 without a vote. His duty to name a successor does not suspend his authority. |
| L1–L2 instead: Bob left and rejoined | Alice still rules. The high alert persists. Rejoining did not restore Bob's designation. |
| V1: the prescribed finding, plus a host role naming Bob `admin` | The office is vacant. No release to Bob. |
| V2: David's self-witnessed exit, plus two choices signed before he left | The electorate changed. Those choices cannot fill the vacancy. |
| V3: fresh unanimous choices and proof of finalization | Bob took office at V3. The election proves neither that he still rules today nor that every document belongs to the office. |
| Current verified history, the access rule, entry M and proof of Bob's bound keys | Bob may request the approved revision. The office confers no access to the draft or restricted attachment. |
| A conflicting confirmation, missing history or an unverified replacement key | Stop delivery. Report the specific conflict or missing evidence. |

An offline verifier must be able to reproduce the historical conclusions
from the founding record, signed entries and proofs, without consulting
the host's current role list. For a live release, verify current authority
and require Bob to sign a fresh challenge naming the request and recipient
key. A fresh signature proves key control; even Alice could have produced
one after a voluntary handoff. It cannot establish a fresh ledger position.

## When release and succession race

Suppose two custodians check that Bob rules. He transfers the office to
Carol. Both then send their part of the key. **Both checks were accurate,
and both sends came too late.** A subscription to office changes cannot
close the gap. The notice of Carol's appointment may still be in transit.

**Proposed cutoff: treat issuing a specific grant as a ledger act.**
In the fallback branch, start from V3 instead of recording V4. Bob requests one release, R,
of the key for M to his verified device. He also submits a transfer, T,
to Carol. In this example both are ordinary acts by Bob with Carol as
witness. Signing a request does not yet issue a grant.

| Which act takes the next position? | Consequence |
| --- | --- |
| T | Carol rules. Discard the pending release to Bob. A fresh request from Carol must stand on her own entitlement. |
| R | Treat that precise grant as issued to Bob. He can submit a fresh transfer against R. A packet already sent may arrive after Carol takes office. |
| Neither can be proved | Withhold the key. Check the [common order](Finality.md#one-order-for-different-signers) by request identifier before trying again. |

This proposal dates **authorization to disclose** at R. A custodian
could still send after the transfer if it learned of T too late. A
stricter rule forbidding even that send would need to coordinate the
actual dispatch with the transfer. Neither rule can recall a packet in
flight. Reading a copy already in Bob's possession requires no new act.

## If delivery is interrupted

Use [NBD's signed grant and retry procedure](https://github.com/pfrazee/nbd/blob/c0d40869ad16bca741d94847673da9aea8905fed/audit.md#publication)
as a model. NBD is a Spaces encryption proposal for casual use. Its
[single lifetime Space key](https://github.com/pfrazee/nbd/blob/c0d40869ad16bca741d94847673da9aea8905fed/core.md)
would expose too much history here.

1. **Prepare.** Bind R to a unique request, the organization, term V3,
   record and approved revision M, recipient, encryption key, custody
   arrangement and commitments to the exact protected packets. Keep the
   packets private with their senders. Even an encrypted packet addressed
   to Bob in a pending proposal could let him read before R wins.
2. **Issue.** Each sender independently verifies the proof of R for its
   live request. Never send from a [pub/sub notice](Receipts.md), replayed
   history or stale host role. Before handing off a packet, recheck the
   term and key binding and durably mark the delivery **outcome unknown**.
   A timeout can mean Bob has it.
3. **Reconcile.** Check delivery against the exact packet. A transport
   acknowledgement cannot prove decryption. Stop unsent work and retries
   on learning of a transfer, key revocation or closure. After interruption,
   require a fresh ordered authorization for any new attempt. Count R as
   a possible disclosure even if delivery was never acknowledged.

## A recovery arrangement to test

Why try **two of three independent custodians**? One must learn nothing
about the recovery secret, yet losing one must still leave enough to
recover it. Three is the smallest pool that meets both conditions.
These custodians have no power to appoint a ruler. They need not be
members or witnesses, and the arrangement must survive the loss of both
Alice and the original host.

For M, protect the record key with a fresh symmetric wrapping key used
only for this revision. Split **that wrapping key**. Each custodian
protects one share. After R, deliver separately protected shares to
Bob's bound recipient device under the [founding profile](Cryptography.md#nist-baseline).
Reconstruct only inside its protected cryptographic module. Neither
Alice's signing keys nor her personal decryption keys enter this process.

Check the design against [NIST SP 800-57 Part 1 Rev. 5](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final)
§§8.1.5.2.1–8.1.5.2.2 on split knowledge, validated modules and protected
distribution. [NIST IR 8214C](https://csrc.nist.gov/pubs/ir/8214/c/final)
is a call for threshold schemes, not approval of a particular construction.
The share scheme and suitable modules remain to be selected and reviewed.

## What remains to prove

Repeat with M followed by the [voluntary handoff at S4](Ledger.md#one-organization-from-alice-to-bob).
The proof of appointment changes; the custody rule does not. Take the
group host offline, present the wrong revision, restore an old backup
and interrupt delivery just before a change of office.

Require a successful recovery with each pair of custodians. Try one
missing, a substituted share and a share from an earlier custody set.
Verify the recovered revision against M. If two shares are lost, this
route fails. If two custodians collude, they can bypass confidentiality
for M even though they cannot forge a succession. Decide whether that
trust is acceptable. Test replacing a custodian under prior rules and
disposing of all shares and pending packets at [dissolution](Ledger.md#the-last-exit).
