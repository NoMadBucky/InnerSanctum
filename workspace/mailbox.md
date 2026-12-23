---
type: Reference
title: mailbox.org access
description: A future owner-only mail reader with a separate Mac Keychain credential and read-only folder access.
tags: [integration, mailbox, imap, planning, privacy]
sources:
  - resource: /docs/knowledge.md
  - id: server
    resource: https://kb.mailbox.org/en/private/e-mail/e-mail-configuration/
  - id: auth
    resource: https://kb.mailbox.org/en/private/security-and-privacy/application-passwords-for-external-programs/
  - id: mail
    resource: https://kb.mailbox.org/en/private/security-and-privacy/e-mail-password/
  - id: imap
    resource: https://www.rfc-editor.org/rfc/rfc9051.html
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# mailbox.org access

**Future plan · off by default.** The signed-in owner could check recent
mail in chosen folders without marking messages read. Only public
documentation was reviewed. Any live trial needs separate approval of
the account, folders, action, verification and rollback.

## Credential and limits

mailbox.org uses the full primary email address and `imap.mailbox.org:993`
over implicit TLS.[^server] Classic IMAP clients require an app password
with two-factor authentication (2FA); it is optional otherwise.[^auth]
Use a dedicated **Email app password** with IMAP alone. Leave SMTP off.
The documented controls select protocols.[^mail] Assume the credential
could read other folders and change mail. Inner Sanctum would have to
enforce both folder limits and read-only access.

A native secure prompt on the Mac would save the address and app password
in a separate, non-syncing Keychain item. Saving would grant no automatic
access. Never collect the main password or 2FA codes. Keep credentials
out of the browser, repository, `.env`, logs, OKF and Chat.

## On request only

* Verify the TLS certificate and hostname. Open only approved folders
  with `EXAMINE`. Fetch recent dates, senders and subjects with `BODY.PEEK`
  to preserve unread flags.[^imap] Skip bodies, attachments and remote
  content. Never send, move, delete, change flags or act on messages.
* Keep headers in memory only. Clear them on lock, sign-out or disconnect
  and discard late replies. Exclude mail from logs, search, Chat and
  [knowledge stores](../docs/knowledge.md).
* To withdraw access, close sessions, revoke the dedicated app password
  at mailbox.org and remove its Keychain item. Verify the view clears.

**Test first with synthetic mail and a mock Keychain:** reject unapproved
folders, invalid certificates and revoked credentials. Check that unread
flags survive and locking during a fetch leaves no visible or saved mail.

[^server]: mailbox.org, [Email settings](https://kb.mailbox.org/en/private/e-mail/e-mail-configuration/).
[^auth]: mailbox.org, [Application passwords and 2FA](https://kb.mailbox.org/en/private/security-and-privacy/application-passwords-for-external-programs/).
[^mail]: mailbox.org, [Email app passwords](https://kb.mailbox.org/en/private/security-and-privacy/e-mail-password/).
[^imap]: [RFC 9051](https://www.rfc-editor.org/rfc/rfc9051.html), sections 6.3.3 and 6.4.5.
