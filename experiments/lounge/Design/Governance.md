# Constitutional authority for a trusted space

**Design decisions · 2026-12-17.** This protocol grew out of the
[lounge.fyi](../README.md) and Key2Web3 discussions. The first case is a
single ruler passing authority to a successor. The [ledger plan](Ledger.md)
works through that handoff. Implementation and hosting decisions are on hold.

> The individual is self-sovereign. The organization is constitutionally sovereign.

An organization should be able to replace every founder, officer and service
provider and still prove who can act for it and what it has done. A person
keeps their identity when they leave office. The organization keeps its
identity, records and rules until [the last member leaves](#when-the-last-member-leaves).

## Three principles

1. **Constitutive finality.** In the single-ruler model, an organizational
   act takes effect only when a valid entry is recorded and finalized in
   the organization's ledger. Until then, it has not happened within the
   protocol. A signed instruction can still be pending or rejected.
   [The ledger settles conflicts](Finality.md#the-constitutional-rule).
   A later confirmed act can change who holds office without undoing the
   appointment or the authorized acts of the previous holder.
2. **Authority from ledger state.** The constitution defines the powers.
   Replaying the finalized history from the founding event identifies who
   holds them. Judge each new act under the rules and appointments in force
   immediately **before** that entry. Ledger order governs, even when
   signatures bear earlier dates.
3. **Separation of identity and authority.** A valid signature establishes
   use of a key. A verified key binding connects that key to an identifier.
   Neither establishes the right to act. The constitution must give that
   person or group the particular power at that point in history.

The organization needs no all-powerful administrative key. People sign with
their own keys and state the capacity in which they act. An organizational
key could sign receipts for other systems, but a verifier that accepts its
signature alone would bypass the constitution.

## Independent identity from the first member

Alice can found an organization by herself. Give the organization its own
DID, distinct from Alice's personal DID, and bind it to the founding record.
Alice holds an office in the organization even when she is its only member.
If Bob eventually becomes its sole member and ruler, he should be able to
prove continuity without using Alice's key or retaining her account or host.

The first exercise is to prove [continuity from Alice to Bob](Ledger.md#one-organization-from-alice-to-bob)
using an export of the founding record, applicable rules, key bindings,
confirmed entries and their proofs. A reader can reconstruct who held
office at each entry and what they could do. A claim about who rules
**now** also needs evidence that the history is current.

## Member witnesses

> The constitution establishes authority. The sovereign exercises authority.
> The membership collectively preserves the integrity of its exercise.

**The group decides what constitutes sufficient confirmation.** Its
constitution fixes the [witness policy](Witnesses.md#founding-and-quorum)
at founding. It may adopt the size-based defaults, choose the minimum or
require stronger evidence for particular acts. A change to the policy
must satisfy the amendment and confirmation rules already in force.

**As long as there is a member, there is a witness.** A sole sovereign
can self-witness. Each member can witness their own voluntary exit.
Witnessing for others is voluntary, including for the ruler, delegates
and successors. These witnesses check the ruler's instructions against
the constitution and attest their order. They have no vote on the merits
of the ruler's appointments.

The finalized ledger determines membership, governing powers and the
witness roster separately. Taking office gives Bob no extra witness seat.
Passing the baton voluntarily costs Alice neither membership nor her seat.
Only the constitutionally prescribed process can change the roster.

## When the ruler dies or becomes incapacitated

**Unless the constitution provides otherwise, all active witnesses must
unanimously select the new ruler.** Write this default into the founding
rules. A valid provision for a named successor or another procedure takes
precedence. A voluntary [handoff](Ledger.md#passing-the-torch) by a serving
ruler still needs no election.

1. **Establish the vacancy.** The existing constitution must specify
   whose evidence establishes death or incapacity and how it finalizes
   without the ruler. An unreachable device, lost key or suspended account
   proves neither. The finding must concern the current officeholder and
   term. Once recorded, that authority ends.
2. **Choose a successor.** During the vacancy, [active witnesses](Witnesses.md#who-selects-a-successor)
   have one additional power: choosing the next ruler. They cannot act as
   a collective ruler, rewrite the rules or remove a dissenter. Each person
   must make the choice explicitly. Software can verify it automatically.
3. **Resume ordinary government.** The [confirmed election](Finality.md#confirmation-without-a-ruler)
   fills the same office in the same organization. No key or account passes
   from the former ruler. Recovery from incapacity does not by itself
   reverse a finalized succession.

**A witness can end their own membership, never create it.** Even while
the office is vacant, a witness can [witness their own voluntary exit](Witnesses.md#voluntary-withdrawal)
without anyone's permission. The [impasse exercise](Ledger.md#an-impasse-without-a-ruler)
shows how the remaining witnesses can then reach unanimity.

## When the last member leaves

**The organization dies with its last member. By default, delete the
group and its records.** If the constitution already provides for a
different disposition, carry it out instead. For example, it could name
an archive to receive the minutes. The archive does not inherit the office
or become the organization.

Count the members left by the finalized act. The last member, including
a sole sovereign, can witness that last exit. Neither an empty online
roster nor the loss of the last administrator establishes dissolution.
In a group with several rooms, leaving one room need not end membership.

The last departure and dissolution take effect together. Execute the
previously authorized [disposition](Ledger.md#the-last-exit) without a
second vote, a successor or a surviving administrator. No one can bring
the group back by restoring a backup, acquiring its handle or presenting
an old appointment. A later association needs a new founding and DID.

## Small-group decisions at founding

The witness count answers only one question: what evidence makes an act
official? The following choices determine whether the institution can
continue when its people or circumstances change.

| Situation | What the constitution needs to settle |
| --- | --- |
| The sole ruler loses a device. | How can the same person establish a replacement key? Recovery of a key and transfer of an office are separate acts. |
| The ruler dies or becomes incapacitated. | Which findings count, when does incapacity create a vacancy, and what happens to membership? Does the group adopt the unanimous default or specify another path? |
| The ruler leaves while others remain. | Does the office require membership? If departure vacates it, which existing succession procedure applies? A personal exit cannot name a successor. |
| The only other member is unavailable. | Does the organization wait, or is there a previously adopted recovery procedure with independent evidence? Silence alone cannot establish a vacancy. |
| A delegate acts or the ruler changes. | Who may witness the delegate's act, and which existing grants survive succession? Requiring the ruler to sign every delegated act would defeat autonomous delegation. |
| A successor takes custody. | Which official records must be recoverable, who keeps copies and how does the successor obtain authorized decryption keys? Personal records stay outside the transfer. |
| The last member leaves. | Does the default deletion apply, or does the constitution direct another disposition? How will custodians carry it out without a remaining officer? |

While members remain, the organization retains its identity even when
nobody can presently exercise its powers. Without an existing route to
recovery, further acts may be impossible.

## What survives a change of steward

Carry forward Key2Web3's idea of a distinct decentralized identifier (DID)
for each enduring subject. The identifier method is still open.

| Subject | What stays identifiable | What can change |
| --- | --- | --- |
| Person | The individual | Keys, memberships and appointments |
| Organization | The entity created at founding | Stewards and service providers |
| Trusted space | The group's shared space | Host, participants and access |
| Constitution | The governing instrument | Versions adopted by valid amendments |
| Office | The presidency, for example | Occupant, term or vacancy |
| Document | The item across revisions | Content identifier (CID) for each version, custody and readers |

Authorship remains a historical fact. Writing the minutes gives the author
no permanent editing power. A successor can certify a later revision without
acquiring the predecessor's identity or taking credit for earlier work.

## Founding event

The founding event binds the original authority to the original rules.
It is the one entry with no predecessor. A proposed founding record includes:

* The written constitution, its machine-checkable rules and the version of
  the procedure that interprets them, each fixed by content or digest.
* The initial people, public key bindings, offices and powers, including
  the first ruler and the limits of delegation.
* The confirmation policy, self-witness keys, the initial volunteers
  for service to others and the [procedure for changing the roster](Witnesses.md#changing-the-roster).
* The initial [cryptographic rules](Cryptography.md), including how to
  replace algorithms while preserving proof of earlier acts.
* The rules for finalizing entries, changing those rules, succession,
  amendments, key changes, recovery and dissolution.
* Evidence that the founders adopted this exact record.

One option is to derive the organization's identifier from a cryptographic
hash of a precisely encoded founding record. Substituting a different
constitution or initial authority would produce a different identifier.
Later amendments and key changes extend the original history.

**Post-quantum protection starts at entry 000.** Every path that can
establish or change authority, finalize an act or release a confidential
record must meet the applicable NIST standards and current recommendations.
The founding record pins the exact rules so independent readers can replay
them. A change in guidance prompts review; only a constitutionally authorized
act can change the rules.

Participants still need a trusted way to recognize the founding record.
Cryptography cannot establish who legitimately founded a real-world group,
whether the executable rules express the written text faithfully, or whether
an external event occurred. The constitution must say whose evidence counts
when a decision depends on an outside fact.

## Execute the rules or amend them

These are the only two paths. **An amendment cannot authorize its own
adoption.** The existing amendment procedure governs even a proposal to
change that procedure. The same constraint applies to emergency powers,
recovery, changes to the verifier and replacement of witnesses. Founders,
operators and key custodians have no implicit override.

For example, a later board model might require a two-thirds vote to remove
the president and make the vice-president acting president. Finalizing a
valid removal would trigger both changes without the outgoing president's
cooperation. The evidence must establish the required vote. Unanimous
signatures from key custodians would not substitute for it. Loss of office
need not mean loss of membership.

## Implications for Lounge and private records

The [current pilot](../README.md#at-protocol-spaces-pilot) uses Atmosphere
sign-in and a host-managed AT Protocol Space. The [Spaces design map](Spaces.md)
shows how other apps could use the group's identity, moderation and shared
data. A login, a Space grant and a constitutional mandate answer different
questions. The group needs independently recoverable official records and
a way to complete succession even if its Space is unavailable.

Authority to act and ability to decrypt also differ. The useful Key2Web3
idea is to encrypt an item once and wrap its content key separately for
each authorized reader. Its prototype upload path still exposed the original
file to the server. For confidential records, encrypt before upload, provide
an organization-controlled recovery path for permitted history, and use fresh
keys for future versions when read access ends. No revocation can recall a
copy already decrypted. The [minutes exercise](Succession.md) tests what
a successor can recover without the founder's devices or the original host.

The [single-ruler exercise](Ledger.md#first-design-exercise) comes first.
Board votes, other governance models, encrypted custody and integration with
an application or hosting provider follow only after the handoff is understood.
