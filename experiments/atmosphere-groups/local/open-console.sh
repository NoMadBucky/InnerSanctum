#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

# On macOS, give this lab its own browser profile and trust only the
# gateway's generated public key. No system DNS or Keychain changes.
pin=$(docker compose exec -T gateway sh -ec '
  openssl x509 -in /tls/console.pem -pubkey -noout |
  openssl pkey -pubin -outform DER |
  openssl dgst -sha256 -binary |
  openssl base64 -A')
open -na "${1:-Brave Browser}" --args \
  --user-data-dir="$HOME/Library/Application Support/InnerSanctum/Atmosphere Groups" \
  --no-first-run --no-default-browser-check \
  "--host-resolver-rules=MAP atgrp.localtest.me 127.0.0.1" \
  "--ignore-certificate-errors-spki-list=$pin" \
  https://atgrp.localtest.me:2601/
