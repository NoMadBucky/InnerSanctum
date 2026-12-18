# Post-quantum protection from the founding event

**Requirement · 2026-12-17.** Start the [organizational ledger](Ledger.md)
with post-quantum protection at entry 000. No one may acquire authority,
finalize an act or recover a record key using only quantum-vulnerable cryptography.
This applies to founders, officeholders, delegates, witnesses and recovery
participants, including any outside authority whose evidence triggers succession.

For example, Alice signs a valid handoff to Bob. If an account provider
can subsequently replace Bob's signing key, that provider can effectively
choose the next ruler. Protecting Alice's signature would solve only half
the problem.

## NIST baseline

[NIST's current guidance](https://csrc.nist.gov/projects/post-quantum-cryptography)
calls for using its post-quantum standards now. Its [December 3 statement](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security)
reaffirms confidence in them and urges faster adoption. [NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final)
explains the transition and the risk to confidential data collected today.

The following is a **candidate profile** for the first design exercise.
NIST recommends ML-KEM-768 as the default in FIPS 203 §8. ML-DSA-65 is
our proposed choice in the same NIST security category (3).

| Purpose | Candidate | Standard |
| --- | --- | --- |
| Founding, instructions, key bindings, amendments and finality proofs | ML-DSA-65 signatures, using the default hedged signing procedure | [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) |
| Commitments to the founding record, rules, entries and revisions | SHA-384 | [FIPS 180-4](https://csrc.nist.gov/pubs/fips/180-4/upd1/final) |
| Establish a separate shared secret with each authorized reader or recovery recipient | ML-KEM-768 with authenticated recipient keys | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final), [SP 800-227](https://csrc.nist.gov/pubs/sp/800/227/final) |
| Derive a wrapping key from each shared secret and protect the record key | Approved key derivation and AES-256 Key Wrap | [SP 800-56C](https://csrc.nist.gov/pubs/sp/800/56/c/r2/final), [SP 800-38F](https://csrc.nist.gov/pubs/sp/800/38/f/final) |
| Encrypt each private record version before upload | AES-256-GCM, unique nonce per key and full 128-bit tag | [FIPS 197](https://csrc.nist.gov/pubs/fips/197/final), [SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final) |

## What a verifier must check

* **Where does trust start?** For entry 000, independently confirm the
  founding record and check its profile against the NIST baseline. For
  later entries, the preceding finalized state sets the required profile.
* **Whose key?** At founding or enrollment, verify the person-to-key
  binding and proof of key control. Record distinct signing and encryption
  keys. At [handoff](Ledger.md#passing-the-torch), bind Bob's
  appointment to his verified key record. His proof of control cannot
  authorize his appointment. Any later replacement needs authorization
  under the preceding state, including when a device is lost.
* **Which capacity?** A [sole steward's confirmation](Finality.md#size-based-confirmation)
  is a self-witness signature on a distinct recording message.
  Bind a separate witness key for each member of this organization.
  Verify individual ML-DSA-65 signatures and SHA-384 commitments under
  the candidate profile.
  Alice counts once as ruler in the size table. Her signature cannot double
  as another person's attestation. Preserve retired public keys for checking
  earlier entries.
* **What was signed?** Define one unambiguous byte encoding. Bind protocol
  version, purpose, organization, position, predecessor and profile to the
  action and evidence. Distinguish a proposal from a finality vote over it.
  Reject unknown profiles, missing proofs and attempts to fall back to a
  weaker algorithm.
* **What changes hands?** Distinguish naming a successor for a term
  from transferring the office immediately. Bind the designation to
  the candidate's membership term. Give [findings, exits, self-witness
  confirmations, elections and revival](Finality.md#confirmation-without-a-ruler)
  distinct signing purposes. Bind each exit to the membership and seat
  being surrendered, each choice to the vacancy, electorate and candidate.
  Bind an incoming member's acceptance to this organization, admission,
  predecessor and exact terms digest. Old consent cannot revive a group.
  Verify the same post-quantum profile throughout. An AT account signature,
  [Space authentication code](Spaces.md#what-a-verified-read-proves) or
  login cannot substitute for any of these proofs.
* **Who can read?** Encrypt each revision once with a fresh record key.
  Verify each recipient's key and entitlement before wrapping the record
  key for them. Authenticate the organization, item, revision and recipient
  binding in the envelope. Apply the same protection to backups and recovery
  copies. Someone who saves a vulnerable copy of the wrapped key today could
  decrypt the record later, even if we replace that copy tomorrow.
  [Test the successor's access](Succession.md) separately from election.

### Collecting proofs without changing the act

[badge.blue](https://badge.blue/#multiple-attestations) describes how AT
Protocol users can attest to the same content in separate records. Adapt
that idea to a private evidence package. Compute the entry digest from
the canonical act, including commitments to its required factual evidence,
before collecting signatures. Adding a witness must not change what
another witness signed. Bind each signature to that digest, its purpose,
the signer's capacity and the applicable key binding.

Carry the actual proofs with the export. A link to a former member's
repository can break. Anyone presenting a different qualifying set of
witnesses must still prove the same act against the same predecessor.
Use our post-quantum signatures for that proof. Neither the ECDSA examples
at badge.blue nor a record CID alone satisfies the founding requirement.

## Preserving the same organization over time

Preserve the evidence for the life of the organization. At [dissolution](Ledger.md#the-last-exit),
apply the existing disposition rule to evidence, decryption keys and all
recovery copies. Destroying one wrapping key cannot erase plaintext or
other recipients' copies of a record key.

Follow [NIST's crypto agility guidance](https://csrc.nist.gov/pubs/cswp/39/upd1/considerations-for-achieving-crypto-agility/final).
Keep an inventory of algorithms, key uses, implementations and affected
records. Review NIST updates and errata before adoption and whenever
guidance changes. Keep each historical profile available for verification.

1. **Change the rules while the old proofs are trustworthy.** The existing
   [constitutional procedure](Governance.md#execute-the-rules-or-amend-them)
   must approve the replacement keys, profile and activation entry. New
   keys can demonstrate control but cannot authorize their own installation.
2. **Renew the evidence.** Preserve the original bytes, signatures, key
   history, rules and finality proofs. Before protection weakens, verify
   that history and bind it to a checkpoint under the new profile. If the
   hash changes, digest the original records again, including entry 000.
   Retain independent copies linking the new commitment to the same identity.
   [RFC 4998 §5.2](https://www.rfc-editor.org/rfc/rfc4998.html#section-5.2)
   describes a precedent for renewing archival evidence.
3. **Plan for sudden failure.** Evaluate a separate hash-based signature
   family, [SLH-DSA (FIPS 205)](https://csrc.nist.gov/pubs/fips/205/final),
   for independently protected checkpoints starting at founding. Decide who
   attests them and how a new reader recognizes one. A checkpoint protects
   only the history it covers. It cannot appoint a successor. If the only proof of
   authority has already failed, signing a disputed history again cannot
   establish which version was genuine. Without trustworthy evidence and
   an existing recovery rule, stop.

## Before a real founding

[AT Protocol](https://atproto.com/specs/cryptography) uses classical curve
signatures. Atmosphere sign-in can locate a profile; it cannot establish
or reset a governance key. The [December 4 migration plan](https://atproto.com/blog/post-quantum-atproto)
anticipates ML-DSA and ML-KEM. Proposals for [opt-in ML-DSA keys](https://github.com/bluesky-social/atproto/pull/6150)
and [PLC rotation keys](https://github.com/did-method-plc/did-method-plc/pull/185)
were open on December 17. Even a post-quantum network key would prove
control of an account, not an appointment.

[KERI's quantum recovery procedure](https://trustoverip.github.io/kswg-keri-specification/#surprise-quantum-attack-recovery-sqar)
addresses rotation after a surprise attack. The [KERIpy 1.3.6 signer](https://github.com/WebOfTrust/keripy/blob/1.3.6/src/keri/core/signing.py#L78-L128)
uses Ed25519 or ECDSA. A [development revision](https://github.com/WebOfTrust/keripy/blob/0b5c5b95c548007487a373ccf484b729fb8b8fa3/src/keri/core/signing.py#L220-L240)
adds ML-DSA. Require an end-to-end demonstration covering inception, key
changes, witness receipts, recovery and independent replay before relying
on a KERI implementation.

First, have two independent readers run the [ledger cases](Ledger.md#first-design-exercise)
through a profile change. Then verify key custody, secure randomness, client
update authentication, encrypted recovery and interoperability on the target
devices. Review the complete protocol and implementations. Selecting NIST
algorithms alone establishes neither system security nor [FIPS 140-3 module
validation](https://csrc.nist.gov/projects/cryptographic-module-validation-program).
