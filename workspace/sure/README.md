# Operating Inner Sanctum Finance on the Mac

Use the [dashboard](../README.md#household-finance) for review and Sure
for editing. The [operator](manage.mjs) manages a separate, persistent
Sure installation. Run commands from the Inner Sanctum checkout in a
private Terminal as the dashboard owner.

**Status, December 25, 2026:** an empty household was installed and its
encrypted backup restored in isolation. Bank sync is off. The approved
dashboard audience is localhost and private Tailscale HTTPS, including
remembered browsers. The empty link needs no account read key. Use
`status` to check the service before signing in. Do not repeat installation.
Approve the target, action, verification and rollback for each live change.
Keep real records out until [security support for the pinned release](../finance.md#what-sure-offers),
backup custody, recovery and the dashboard audience have been confirmed.
For a demonstration, use the [fictional preview](../README.md#try-finance-offline).

## What lives where

| Location | Contents and access |
| --- | --- |
| Docker Desktop project `innersanctum-finance` | Sure web and worker, PostgreSQL, Redis and nginx. External volumes ending in `_database`, `_uploads` and `_queue` hold the ledger, attachments and queued work. |
| `~/Library/Application Support/Inner Sanctum Finance/` | Private installation ID, phase, time zone and secrets in `instance.json`, gateway configuration and TLS identity in `gateway/`, encrypted `backups/` and `last-verified.json`. |
| `Manual Imports.noindex/` inside the Finance directory | Offline instructions and blank [account and transaction templates](../finance.md#prepare-a-manual-import). Working files stay outside the ledger backup. |
| `~/Library/Application Support/Inner Sanctum/sure.json` | Dashboard connection, certificate, audience, selected account IDs and labels, optional reads and, after selection, the read key. Managed by the operator. |
| Login Keychain, service `local.innersanctum.finance` | `owner` is the Sure password. `recovery` is the 64-character key for this installation's backups. Both entries are add-only during setup. |
| `http://127.0.0.1:3077/` | Sure editor on the host Mac. It has its own login and session. Verify `status` before signing in. |
| `127.0.0.1:3078` | TLS 1.3 reader. The Mac pins the installation certificate. Only GET requests for health, individual accounts, balances, transactions and split details pass the [gateway](gateway.conf). |
| `127.0.0.1:18767` | Optional [editor gateway](editor.conf) for private HTTPS on port `8767`. The protected `gateway/editor.conf` pins the Mac's hostname and the authorized Tailscale login. |

Use private directories (`0700`) and files (`0600`) on local storage
without symlinks. Keep the Mac, Docker Desktop, Keychain and backups
under the owner's control. Use disk encryption. Sure encrypts designated
fields; the live database, Docker environment, upload volume and settings
can still expose sensitive information to anyone with local access.
Keep them out of Git, OKF, sync folders, Chat, logs and support bundles.
Never share a Docker inspection dump or rendered Compose configuration.

The four data services use an internal Docker network. Only nginx also
joins a network that permits loopback publishing. Keep ports `3077` and
`3078` on loopback. Never forward them to the LAN, Tailscale or the internet.
The dashboard and the [optional editor](#private-editor-over-tailscale)
have independent sign-ins.
For Mac-only use, choose `connect --local` and keep manual entries,
CSV files and backups on local storage. [Bank linking](../finance.md#pilot-a-bank-connection)
would let an outside provider retain bank data.

## Create an empty household

Use Node.js 22.13 or later, the workspace dependencies, macOS OpenSSL
and Docker Desktop with Compose at `/usr/local/bin/docker` and the
user's `~/.docker/run/docker.sock`. Check the Mac's time zone first.
The four images pinned in [persistent.yaml](persistent.yaml) must
already be present. Keep a recoverable copy of this checkout and the
matching images. The operator never pulls a newer release.

```sh
node workspace/sure/manage.mjs preflight
node workspace/sure/manage.mjs install --empty-household
node workspace/sure/manage.mjs status
```

1. `preflight` checks for conflicting state, volumes, containers, networks,
   ports, dashboard settings and Keychain entries. Stop on a conflict.
2. `install` provisions one US/USD household, using the Mac's time zone,
   with one owner, closed registration and private accounts. Sync and
   feedback are disabled. It prepares field encryption before opening the
   editor, verifies an empty ledger and tests a first backup in separate
   storage. The dashboard remains disconnected.
3. Expect `ready`, five running services, private bindings, anonymous
   access denied, a verified backup ID and a disconnected dashboard.
   Open the editor on the Mac. Sign in as `owner@household.invalid` using
   the `owner` item in Keychain Access. Verify there are no accounts or
   invitations. Sign out separately from Sure. The address has no mailbox;
   keep access to the password and any MFA recovery codes.
4. Secure an independent copy of the `recovery` item and verify a separate
   copy of the backup as described below. Losing both copies of the key
   makes the archives unusable.

The [service](service.mjs) checks installation labels, volume ownership,
network attachments, ports, time zone, gateway files and household
defaults. Use `node workspace/sure/manage.mjs stop` to stop all five
services and retain state. `node workspace/sure/manage.mjs start` verifies
the household before opening the gateway. Running containers use Docker's
`unless-stopped` restart policy. Recheck `status` after Docker restarts.

## Private editor over Tailscale

Use **Finance → Open Sure** on either dashboard. On the Mac this opens
the local editor. Over Tailscale it opens the same household on the Mac's
MagicDNS name at HTTPS port `8767`. The gateway checks the Tailscale login
on each request. The editor also works as a direct bookmark, independent
of dashboard unlock. It requires a separate Sure sign-in with full editing
rights. The dashboard's account selection only limits the read-only view.
Sign out of Sure on each device. Locking the dashboard or withdrawing its
reader leaves the editor session active.

The Studio owner approved this route. Other installations start with it
off. Use only on a trusted Mac. Serve supplies the identity over loopback;
a local process could supply the same header. Secure cookies are scoped
to the hostname, so other HTTPS services on the same host can receive
them across ports. Review every service on that hostname before enabling.
Keep Funnel off. Never bind the services to `0.0.0.0`.

After separate approval of the target, verification and rollback:

1. Confirm `status` reports a running installation and a verified backup.
   Check `tailscale serve status --json`, preserve all existing routes
   and confirm ports `8767` and `18767` are free. Sign out of Sure and
   disconnect the dashboard reader before switching modes.
2. Run `node workspace/sure/manage.mjs editor --private HOST`, replacing
   `HOST` with this Mac's full MagicDNS name. The operator uses the
   Mac owner's Tailscale identity, updates the [web and gateway services](editor.yaml)
   and verifies both login paths. It leaves the database, queue, worker
   and storage running. This step does not change Serve.
3. Run `tailscale serve --bg --https=8767 http://127.0.0.1:18767`.
   Verify only that route was added. Check the trusted certificate at
   `https://HOST:8767/`, the redirect to `/sessions/new` and closed
   registration. Confirm `status` and the local sign-in page still work.
4. Use `connect --both` below. Verify **Open Sure** opens a new tab with
   the right address from both dashboards. A tagged device or a different
   Tailscale login cannot use this editor. Keep account selection, backups
   and recovery on the host Mac.

**Rollback:** sign out of Sure. Confirm the route still targets this
gateway, then run `tailscale serve --https=8767 off`. Check the prior
routes and Funnel setting. Disconnect the dashboard, run
`node workspace/sure/manage.mjs editor --local` and verify `status`,
the two original loopback ports and the local login. Reconnect the
previously approved dashboard audience. A restored installation always
starts without the private editor route.

For a disposable test, `node workspace/sure/editor-rehearsal.mjs` uses
temporary credentials and ports, a simulated Serve proxy, Chromium and
a fresh household. It checks both sign-ins, denial for a different
Tailscale identity and return to the local editor.

## Connect and choose accounts

The dashboard needs its existing private directory and a build with the
[managed reader](../finance.mjs). `connect`, `select` and `renew` require
a verified backup still present on this Mac. The receipt checks the
installation and the local files tested. It does not guarantee that the
backup includes recent edits. Take a fresh backup after important changes.

1. Choose **one** audience. `node workspace/sure/manage.mjs connect --local`
   enables localhost only. `connect --both` also enables the private HTTPS
   dashboard. Every [remembered browser](../README.md#stay-signed-in-on-a-personal-browser)
   at an enabled address can read the selected data without a second
   passkey prompt. Review those browsers before enabling access.
2. Unlock again. Home should show **Finance** without balances. Opening
   **Retirement** alone makes no ledger request. Opening **Finance** with
   an empty selection checks health and shows setup instructions. There
   is no API key yet. **Open Sure** appears on localhost and, with the
   matching private editor configured, on the private HTTPS dashboard.
   With local dashboard access only, private HTTPS must have no Finance
   shortcut or data access.
3. Once approved for real records, follow the [first statement checklist](../finance.md#before-the-first-household-statement).
   Create manual accounts in Sure. Start small and verify a complete cycle
   before importing more. Keep invitations, sharing and provider sync off.
   See the [SimpleFIN pilot](../finance.md#pilot-a-bank-connection) for a
   separately approved bank connection.
4. Run `node workspace/sure/manage.mjs select`. Choose 1–32 **list
   positions** in display order. Only active, owned USD accounts included
   in reports qualify. Use short owner and source labels. Leave **Verified
   through** blank until checked. Return keeps a displayed value; a dash
   clears it. Choose whether to include historical net worth and recorded
   future entries. Review the audience and type `SELECT` to replace the
   list. Blank input at the account prompt cancels. Account names and
   labels can remain in Terminal scrollback.
5. Refresh Finance. Confirm the selected names, balances, dates and
   current activity against Sure. Check one statement and confirm excluded
   accounts stay out. Verify the permitted addresses, then lock the
   dashboard and sign out of Sure. Use `select` again to revise the list
   or advance verification dates.

**Scope matters.** Sure issues an owner-wide, read-only key for 90 days.
The [reader](../finance.mjs) limits the data sent to the browser. An
account selection does not narrow the key's permission inside Sure.
The operator tests candidate settings against the reader before replacing
the current configuration. Keep keys, account IDs and personal details
out of command arguments.

### Renew or withdraw access

`status` shows expiry in UTC. Before expiry, run
`node workspace/sure/manage.mjs renew`, then check `status` and refresh
Finance. Renewal preserves the audience and account choices. It verifies
the new key before retiring the old one. The two reserved names in
[ledger.rb](ledger.rb) are **Inner Sanctum household reader** and **Inner
Sanctum household reader 2**. Leave those names to the operator. If
interrupted, check `status` and repeat `renew` to finish replacement or
`disconnect` to revoke both. An expired key can be replaced with `renew`.

**Rollback:** close or lock open Finance tabs, sign out of Sure, then run
`node workspace/sure/manage.mjs disconnect`. The local configuration is
removed first, even if Docker is unavailable. Already displayed data can
remain in an open tab. If revocation is unconfirmed, repeat `disconnect`
with Sure running. Verify `status` reports disconnected with no extra
reader, unlock again and check that shortcuts and account access are gone.
To withdraw the service too, run `stop` and confirm stopped status. This
preserves the ledger, uploads, credentials and backups. To change audience,
disconnect and repeat connection and selection with the new approval.

## Back up and test recovery

Agree who holds the recovery key, where the independent copy is stored,
how often to back up and how long to retain copies. There is no automatic
schedule or pruning. Have room for a second copy of all three volumes.
Finish edits and schedule a brief interruption to Sure.

```sh
node workspace/sure/manage.mjs backup
node workspace/sure/manage.mjs status
```

The [backup](backup.mjs) stops new requests and pauses writers, checks
uploads and streams PostgreSQL, the entire upload store, Redis and a
manifest containing application keys and reader settings into separate
AES-256-GCM files. It attempts to reopen the original service even on
failure. A successful backup requires a restore to a fresh, isolated
project with no HTTP listeners, matching counts and readable uploads.
Only then is the verification receipt updated. Confirm the reported ID
and that the original service is running.

Copy the complete directory under `backups/` to independent, protected
storage. Keep its original name and all four files: `manifest.enc`,
`database.enc`, `uploads.enc` and `queue.enc`. Keep the key separately.
Use the exact directory path in place of `PATH`:

```sh
node workspace/sure/manage.mjs check-backup PATH
```

Enter the independently held key in the hidden macOS prompt. The
operator authenticates the archive before restoring it, checks the
temporary household and removes the test project. A copy check leaves
the local receipt unchanged. A [portable Sure export](../finance.md#recovery-and-export)
can lose ownership, posting state and attachment bytes.

## Recover on a new Mac

1. Use a clean target with the same household time zone, reviewed checkout
   and pinned images. Ensure the previous service cannot accept new edits.
   Preserve the original installation and archive. Stage the backup with
   its original directory name, owned by the destination user. Run
   `preflight` and `check-backup PATH`.
2. With separate recovery approval, run
   `node workspace/sure/manage.mjs recover --new PATH`. Enter the original
   key in the system prompt. An existing installation, conflicting
   credentials or wrong key must stop recovery.
3. Expect a **stopped, disconnected** installation. Database and field
   encryption secrets are restored. The installation ID, TLS identity,
   owner password and future backup key are new. Restored sessions and
   API access are revoked. Keep the original recovery key for older
   archives. Check access to the owner's existing MFA method before starting.
4. Run `start` and `status`, then sign in with the new owner password.
   Verify account balances, a known statement and attachments. Run
   `backup`, secure the new recovery key and independently verify a copy.
   Approve the audience and reconnect only after these checks. A recovered
   `previous-selection.json` supplies suggestions for `select`; it grants
   no access.
5. If verification fails, disconnect if linked, stop the new target and
   preserve both copies for investigation. Decide which household is
   authoritative before allowing any edits.

## If an operation stops unexpectedly

- If `.operation` exists in the installation directory, check for a
  running operator, Compose command, backup or restore. Never remove a
  live lock. After confirming an interruption and reviewing the specific
  target, remove only the empty stale lock directory with `rmdir`.
- Run `status`. An `initializing` or `restoring` installation must stay
  unpublished. Preserve its private files, Keychain items and volumes.
  Do not change the phase by hand, reinstall over it or run Docker prune.
- For a failed backup, confirm the original is running. If stopped, review
  the failure before `start`. Treat `.incomplete-*` directories and any
  archive without a successful restore as unverified. Check the printed
  temporary project name and ownership before any separate cleanup.
- For mismatched ownership, credentials, gateway files, expired TLS
  certificate or time zone, stop and review the installation. Never bypass
  certificate checks or point the reader at the HTTP editor.

For a disposable end-to-end test, `node workspace/sure/rehearse.mjs --browser`
uses temporary storage, random loopback ports, in-memory credentials and
a virtual dashboard passkey. It requires Playwright Chromium (or `CHROMIUM`
set to its executable). It tests the [persistent configuration](persistent.yaml)
without accessing the operator's Keychain or connecting the running dashboard.
