---
type: Reference
title: mailbox.org access
description: Set up, check and revoke the optional read-only INBOX preview on Home.
tags: [integration, mailbox, imap, home, privacy]
sources:
  - resource: /docs/knowledge.md
  - resource: /workspace/MailboxSetup.swift
  - resource: /workspace/connect-mailbox.sh
  - resource: /workspace/mailbox-check.mjs
  - resource: /workspace/keychain.mjs
  - resource: /workspace/mailbox.mjs
  - resource: /workspace/mailbox.py
  - resource: /workspace/server.mjs
  - resource: /workspace/public/feeds.js
  - resource: Owner-approved Studio Inbox and Keychain checks, 2026-12-23
  - id: server
    resource: https://kb.mailbox.org/en/private/e-mail/e-mail-configuration/
  - id: auth
    resource: https://kb.mailbox.org/en/private/security-and-privacy/application-passwords-for-external-programs/
  - id: mail
    resource: https://kb.mailbox.org/en/private/security-and-privacy/e-mail-password/
  - id: webmail
    resource: https://kb.mailbox.org/en/private/faq/compatible-web-browsers
  - id: imap
    resource: https://www.rfc-editor.org/rfc/rfc9051.html
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# mailbox.org access

**Optional.** The dashboard includes the reader. On December 23, 2026,
the Studio passed a read-only Inbox check before saving and a second
check through the login Keychain. The helper reported success without
printing credentials or message headers. An earlier failed verification
confirmed removal of its own new item. The check did not inspect a
signed-in dashboard or compare mail with webmail.

## Who can see Inbox

**Each signed-in tab checks automatically when Home first becomes visible.**
Anyone using a [remembered browser](README.md#stay-signed-in-on-a-personal-browser)
on localhost or private Tailscale HTTPS can see the preview without another
passkey prompt. Without the Keychain item, Home offers **Setup guide** and
makes no IMAP connection.

Choose the envelope for **Inbox**: total, unread count when available,
and up to eight messages, newest arrival first. Rows show sender, subject,
date and a dot for unread mail. The badge counts unread mail across INBOX,
capped at **99+**. It disappears for zero or unknown counts.
**Open webmail** opens [mailbox.org](https://app.mailbox.org/) in a
separate tab with its own sign-in.[^webmail]

Use **Refresh** to check again. There is no polling. **Clear inbox view**
cancels a pending request, discards late replies and clears this tab’s
rows and badge. Hiding Inbox in **Sections**, going offline or locking
does the same. Returning to Home or showing Inbox again leaves it clear
until **Refresh**. A new tab, reload or fresh unlock can trigger another check.

## Set up on the host Mac

For a new connection, obtain approval for the account, read-only checks,
Keychain write and rollback. Run this from the repository root as the Mac
user who runs the workspace. The [launcher](connect-mailbox.sh) builds the
[native helper](MailboxSetup.swift) and copies its reader into a private
temporary directory. It removes this directory on exit.

```sh
/bin/sh workspace/connect-mailbox.sh
```

The helper requires the existing **login** Keychain on the search list.
It stops if the check fails or a matching item already exists. The launcher
uses `/usr/local/bin/node`, `/usr/bin/python3` and `/usr/bin/swiftc`.

1. Once prompted, go to **All settings → Security → Email app-passwords**
   in mailbox.org. Name a dedicated password for Inner Sanctum, select
   **IMAP only**, leave **SMTP off** and choose **Generate password**.[^mail]
   Use an app password even without two-factor authentication (2FA).
   Classic clients require one with 2FA.[^auth] An IMAP password may allow
   changes and access to other folders. The reader enforces read-only INBOX access.
2. In the helper’s masked fields, enter your full primary email address
   (custom domains supported)[^server] and the generated password. Limits:
   254 ASCII characters for the address and 1–256 printable ASCII characters
   for the password. Never give Inner Sanctum a main password or 2FA code.
   Keep credentials out of the dashboard, commands, `.env`, Git, logs and Chat.
3. Choose **Check Inbox** for a read-only request. The [companion](mailbox-check.mjs)
   uses the same summary reader as Home, passing the credential only through
   a pipe. A failed check reports the stage and leaves Keychain unchanged.
   For some temporary errors the helper offers one manual retry.
4. After a successful read, review the disclosure and choose **Confirm &
   Save**. Canceling before confirmation leaves Keychain unchanged. The
   helper adds one non-syncing login Keychain item with default access
   controls. It never replaces an existing item.
5. If macOS asks for `security` to read this item, choose **Allow** once.
   Setup allows up to 60 seconds for this prompt. The helper compares the
   retrieved value with the submitted one and repeats the Inbox read.
   After **Inbox verified**, refresh Inbox in any open Home tab. No
   dashboard restart is needed. Home keeps its usual 15-second Keychain
   timeout and may prompt again.

**If verification fails after saving**, the helper uses the persistent
reference returned by that add. It compares the value before removing
the new item and then checks for its absence. It never deletes by label.
If removal cannot be confirmed or setup was interrupted after saving,
check the item in Keychain Access. Revoke failed and unused app passwords
at mailbox.org. Keep the password for the successful connection active.

The older `setup` mode of the Swift helper checks saved bytes locally
only. The launcher above uses `connect` for both server checks and the
scoped rollback.

## What the Mac reads

The [server](server.mjs) accepts only a same-origin `POST /inbox` with
the tab’s valid grant and `load` action. On each check, the
[workspace](mailbox.mjs) passes the Keychain item to a fresh, isolated
[Python reader](mailbox.py) on standard input. macOS may prompt for access.
The browser receives no saved credentials or IMAP diagnostics.

The reader verifies the certificate and hostname over implicit TLS 1.2+
at `imap.mailbox.org:993`.[^server] It requests counts with `STATUS`,
opens INBOX read-only with `EXAMINE` and fetches flags and just the From,
Subject and Date headers with `BODY.PEEK` to preserve unread status.[^imap]
It fetches no bodies, attachments or remote images and never sends, moves
or deletes mail or changes flags.

[Home](public/feeds.js) shows plain text. The reader limits senders to
120 characters and subjects to 240, skips malformed rows and omits
inconsistent unread counts. The preview stays in memory with
`Cache-Control: no-store`, out of logs, search, Chat and the
[knowledge stores](../docs/knowledge.md).

## Verify or revoke access

**Owner check:** Compare counts and newest rows with webmail. Confirm
an unread message stays unread after **Refresh**. Clear during a refresh
and check that the rows and badge stay hidden. If sign-in fails, check
the address and app password. For **Inbox unavailable**, check the Mac’s
connection and Keychain access.

**Remove or rotate:** Clearing a tab leaves the credential active.

1. Use **Lock all browsers** to revoke dashboard sessions and remembered
   sign-ins. Close disconnected tabs directly.
2. Revoke the dedicated password at mailbox.org. In Keychain Access, delete
   only **Inner Sanctum — mailbox.org Inbox** from **login** (service
   `local.innersanctum.workspace.mailbox`, account `personal-imap`).
3. Verify the next approved Home check shows **Setup guide** and no mail.
   For rotation, repeat setup with a new dedicated password.

## Offline tests

From the repository root, run the [reader tests](mailbox.test.mjs) with
a simulated Keychain and [mock IMAP replies](mailbox_tests.py). The
[Swift tests](MailboxSetupTests.swift) check credential validation and
encoding with the prompt and Keychain code excluded.

```sh
node --test workspace/mailbox.test.mjs
(
  set -eu
  umask 077
  build=$(mktemp -d "${TMPDIR:?}/MailboxTests.XXXXXXXX")
  trap 'rm -rf "$build"' EXIT
  /usr/bin/swiftc -parse-as-library -O -D MAILBOX_SETUP_TEST \
    workspace/MailboxSetup.swift workspace/MailboxSetupTests.swift -o "$build/tests"
  "$build/tests"
)
```

[^server]: mailbox.org, [Email settings](https://kb.mailbox.org/en/private/e-mail/e-mail-configuration/).
[^auth]: mailbox.org, [Application passwords and 2FA](https://kb.mailbox.org/en/private/security-and-privacy/application-passwords-for-external-programs/).
[^mail]: mailbox.org, [Email app passwords](https://kb.mailbox.org/en/private/security-and-privacy/e-mail-password/).
[^webmail]: mailbox.org, [Browser compatibility and webmail](https://kb.mailbox.org/en/private/faq/compatible-web-browsers).
[^imap]: [RFC 9051](https://www.rfc-editor.org/rfc/rfc9051.html), sections 6.3.3, 6.3.11 and 6.4.5.
