# Can Bob recover the minutes?

**Proposed exercise · 2026-12-17.** Alice has died. Her devices and the
original host are unavailable. Bob needs the last approved minutes. Can
an independent custodian establish **who succeeded Alice, which version
is official and who may read it**? Each question needs different evidence.

This variant of the [vacancy exercise](Ledger.md#an-impasse-without-a-ruler)
adds one entry, M, between S3 and V1. Use the resulting history for all
subsequent proofs. The access and custody rules below are examples.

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
| V1: the prescribed finding, plus a host role naming Bob `admin` | The office is vacant. No release to Bob. |
| V2: David's self-witnessed exit, plus two choices signed before he left | The electorate changed. Those choices cannot fill the vacancy. |
| V3: fresh unanimous choices and proof of finalization | Bob took office at V3. The election proves neither that he still rules today nor that every document belongs to the office. |
| Current verified history, the access rule, entry M and proof of Bob's bound keys | Deliver the key for the approved revision. The office confers no access to the draft or restricted attachment. |
| A conflicting confirmation, missing history or an unverified replacement key | Stop delivery. Report the specific conflict or missing evidence. |

An offline verifier must be able to reproduce the historical conclusions
from the founding record, signed entries and proofs, without consulting
the host's current role list. For a live release, verify current authority
and require Bob to sign a fresh challenge naming the request and recipient
key. A fresh signature proves key control; even Alice could have produced
one after a voluntary handoff. It cannot establish a fresh ledger position.

## If delivery is interrupted

Use [NBD's signed grant and retry procedure](https://github.com/pfrazee/nbd/blob/c0d40869ad16bca741d94847673da9aea8905fed/audit.md#publication)
as a model. NBD is a Spaces encryption proposal for casual use. Its
[single lifetime Space key](https://github.com/pfrazee/nbd/blob/c0d40869ad16bca741d94847673da9aea8905fed/core.md)
would expose too much history here.

1. Prepare a signed grant binding the organization, authority entry,
   office term, item, revision, recipient and encryption key to the
   wrapped record key. Keep the evidence private. A witness can check
   the appointment without receiving a decryption key.
2. Before sending, recheck the authority and key binding and durably
   mark the delivery **outcome unknown**. A timeout may mean Bob already
   has the key. Confirm publication by verifying the exact bytes sent.
   That still does not prove Bob decrypted the minutes.
3. Retry the identical grant only while it is still authorized. Suppose
   Bob passes the office to Carol while delivery is uncertain. Stop
   sending to Bob, record that he may have received the key and check
   Carol's entitlement separately. Use fresh keys for future revisions.

## What remains to prove

Repeat with M followed by the [voluntary handoff at S4](Ledger.md#one-organization-from-alice-to-bob).
The proof of appointment changes; the custody rule does not. Take the
group host offline, present the wrong revision, restore an old backup
and interrupt delivery just before a change of office.

Before relying on this design, demonstrate a way to establish
[current authority](Finality.md#when-evidence-is-missing) and to recover
record keys without giving the storage provider a decryption path or a
custodian power to appoint a successor. Test a transfer racing the
release itself: a check made before queuing the grant can already be
stale when it is sent. Decide who must cooperate and what happens if
they disappear or collude.
