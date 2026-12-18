# Reading Room operator notes

The [console](https://reading.lounge.fyi/g/reading.lounge.fyi) runs on
this Mac in the `lounge-atgrp` [Compose project](compose.yaml). The Mac,
Docker Desktop and the dedicated tunnel must be running for remote access.
The [local lab](../README.md#keep-a-local-group) has separate keys, volumes,
network, directory and accounts.

## What the three names serve

| Host | Destination |
| --- | --- |
| `pds.lounge.fyi` | Reference personal PDS, including its OAuth authorization server |
| `reader.lounge.fyi` | Only the HTTPS handle proof at `/.well-known/atproto-did` |
| `reading.lounge.fyi` | Groups API, group handle proof, OAuth client and stock console |

The [tunnel](tunnel.yaml) routes exactly those names to the
[gateway](gateway.conf). No container publishes a host port. The PDS
keeps its own `same-origin` referrer policy: sign-in verifies the
authorizing page and request URI. The gateway suppresses caching and
blocks public PDS administration and the stock new-group form.

Enter a full handle at **Sign in** or **Invite someone**. Typeahead
suggestions are disabled so partial handles stay off external search
services. The Groups API resolves other providers' handles for signed-in
callers. Anonymous lookup there is limited to the host's own accounts.
Use an AT Protocol client for checks: Cloudflare can reject a generic
HTTP client with error 1010 before the request reaches the tunnel.

## Check the installation

From `experiments/atmosphere-groups/pilot/`:

```sh
sh pilot.sh ps
sh pilot.sh exec -T gateway nginx -t
sh pilot.sh exec -T pds node reader.mjs check did:plc:7z33phy7nfpbky7stzwmh3sh
```

The [Reader check](reader.mjs) opens a temporary personal session, checks
its DID against the handle proof and verifies the group by its pinned DID.
It expects Reader to hold only `member`, with no pending invitation, and
the group to require invitations. It verifies the private profile and
roster commits through the Spaces SDK. Anonymous readers must be denied
both Spaces and the inbox. A deliberate role change can fail this check.

On 2026-12-17 both providers completed browser sign-in. Reader verified
the invitation in its own private inbox but could not obtain group
credentials until it joined. After replacing both server containers,
the keys, roles and access checks still matched. Replaying the two public
`subscribeRepos` streams from cursor zero through their stored high-water
marks (PDS 4, Groups 3) showed account setup with no public record
operations or blob references. This covered the invitation and admission;
the message exchange is a [separate lab test](../README.md#follow-the-conversation).

For a browser check, use a separate private window. At the console, sign
in as `reader.lounge.fyi` and enter its password only at `pds.lounge.fyi`.
The password is in `/data/reader.password` in the `pds` container. The
PDS has no outgoing mail service for password resets. Its account email
must be unique on this server; plan for that before a primary migration.

## Provisioning and recovery

Provisioning is complete. The one-time `CREATE_READER=1` mode was used
with the PDS isolated from public ingress. It allowed the exact reserved
label `reader` under the shared parent domain. The normal PDS advertises
only `.pds.lounge.fyi`. The group host reserves personal and service
labels. Temporary host permission to start the group is separate from
the founder's ongoing group role. The group was created with the
[private settings](../README.md#private-from-the-first-write) in the
initial API request. A new account or group would create new public
identity history; never repeat provisioning to recover a missing account.

The [wrapper](pilot.sh) reads `tunnel.json` from
`~/Library/Application Support/InnerSanctum/Atmosphere Pilot/`. Keep
the credential outside the checkout. The [cold backup](recovery.py)
captures it with all three external Docker volumes:

* `lounge-atgrp_personal`: PDS secrets and rotation key, account database,
  repositories, signing and KEM keys, Space data, blobs and Reader login.
* `lounge-atgrp_groups`: host secrets, group keys, repositories, roles,
  Spaces and blobs.
* `lounge-atgrp_identity`: Reader's public DID proof, mounted read-only
  at the gateway.

### Rehearse and verify an encrypted backup

**2026-12-18:** The live pilot's encrypted snapshot restored offline.
A second process retrieved the key from Keychain and repeated the restore.
All seven SQLite databases passed integrity checks. Both original servers
resumed with the same DIDs, one administrator and Reader as a member.
Reader verified the two private group Spaces; anonymous access to those
Spaces and the inbox was denied. The attachment test used disposable data.

From this directory, use `uv`, Python 3.12 and local Docker Desktop.
Verification needs the pilot PDS image `lounge-atgrp-pds:0.7.2`. The
disposable rehearsal also needs the [trial image](../README.md#disposable-two-pds-trial).
The tool uses local images only. If the PDS image is missing on a
recovery machine, build it with `docker build -t lounge-atgrp-pds:0.7.2 .`.

```sh
uv run --python 3.12 recovery.py rehearse
```

The [fixture](fixture.mjs) creates fictional accounts, a private group
and a note with a 2 MiB attachment in a disconnected container. It checks
the restored record and blob by content ID and requires rejection of a
wrong key, a truncated archive and modified ciphertext. It never needs
the live volumes or Keychain.

For a **separately approved pilot outage**, start with all five pilot
services running. Run `uv run --python 3.12 recovery.py backup` once.
It checks the public identities and mounts, saves a fresh key in macOS
Keychain, stops only this project and mounts the volumes read-only. It
streams the tar directly into Tink AES-256-GCM-HKDF encryption and restarts
the original containers before testing the restore. The pilot limit is
256 MiB of tar data. On interruption, confirm all five original services
are running; use `sh pilot.sh start --wait` if needed. Repeat the
[installation checks](#check-the-installation) and confirm the expected
administrator, HTTPS proofs and PLC endpoints.

Successful backups are owner-only `.tink` files in `Backups/` beside
`tunnel.json`. Each Keychain item has service `lounge-atgrp recovery`
and account equal to the **original filename**, including `.tink`. The
password field holds the complete base64 Tink binary keyset. The format
is `AES256_GCM_HKDF_1MB` with associated data
`lounge-atgrp/volumes/v1/<original filename>`. Keep that exact name.
To recheck an existing file, set `archive` to its full path:

```sh
uv run --python 3.12 recovery.py verify "$archive"
```

The [verifier](verify.mjs) authenticates the entire archive before
extracting into a temporary memory filesystem with networking disabled
and no live data mounted. It recreates the tar and compares SHA-384
digests, including file contents, paths, modes and owners. It checks
SQLite integrity, Reader's password hash, both public commit signatures,
the signing, rotation and KEM keys against the saved public documents,
the Groups service key, private Spaces, invitation policy and roles.
It checks the tunnel credential's format without connecting the copy.

### Recover after loss

Keep an independently accessible copy of the encrypted archive and
protect a separate copy of its matching keyset. A local Keychain and
archive on the same Mac cannot cover loss of that Mac. Preserve the
deployment files and compatible images as well. On a replacement Mac,
restore the matching generic password under the same service and account
in the local Keychain before running `verify`. This backup covers only the
pilot; accounts and author records hosted elsewhere need their own recovery
plans.

`verify` discards its temporary restore. A live recovery needs separate
approval. Isolate the previous writers, verify the archive and compare
its identity documents and repository revisions with current evidence
before selecting it for recovery. Restore the three volumes together,
preserving numeric owners and permissions, and put the tunnel credential
back at its original path. Check HTTPS, live PLC documents, roles and
private access with only one set of writers active.

## Stop, resume or withdraw the pilot

For an approved stop, use `sh pilot.sh stop`. Resume with
`sh pilot.sh up -d --wait` and repeat the checks. The restart policy
is `unless-stopped`.

For a full rollback, stop this project. In the `lounge.fyi` DNS zone,
verify that each of the three CNAMEs above still points to the tunnel
ID in the local credential. Remove only those matching records, then
delete only the matching `lounge-atgrp` tunnel. Retain the volumes and
keys. Verify the three names are withdrawn on both authoritative
nameservers and the existing personal handle still resolves to its
original DID. Public PLC history persists after withdrawal.
