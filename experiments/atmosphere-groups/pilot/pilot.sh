#!/bin/sh
set -eu
cd "$(dirname "$0")"
PILOT_DIR="$HOME/Library/Application Support/InnerSanctum/Atmosphere Pilot"
PILOT_UID=$(id -u)
PILOT_ID=$(python3 -c 'import json, sys, uuid
with open(sys.argv[1]) as file:
    print(uuid.UUID(json.load(file)["TunnelID"]))' "$PILOT_DIR/tunnel.json")
export PILOT_DIR PILOT_UID PILOT_ID
exec docker compose -p lounge-atgrp -f compose.yaml "$@"
