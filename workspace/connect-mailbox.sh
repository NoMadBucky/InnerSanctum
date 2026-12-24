#!/bin/sh
# Run as the dashboard owner on the Studio. Credentials enter only via AppKit.
set -eu
umask 077
cd "$(dirname "$0")"
build=$(mktemp -d "${TMPDIR:?}/MailboxConnect.XXXXXXXX")
trap 'rm -rf "$build"' EXIT
/bin/cp mailbox-check.mjs mailbox.mjs mailbox.py keychain.mjs "$build/"
/usr/bin/swiftc -parse-as-library -O MailboxSetup.swift -o "$build/MailboxSetup"
"$build/MailboxSetup" connect
