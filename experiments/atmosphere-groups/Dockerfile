# The published host, atgrp CLI and Node 24, all from the same release.
FROM ghcr.io/bluesky-social/group-host:0.15.0@sha256:1478298fcb0614a7a98805a3eb3b9a4e3aa1c42bf127dcef65b2d0c11c24cd11

USER node
WORKDIR /home/node
RUN npm install --no-save --no-fund --no-audit --ignore-scripts \
    @atproto/dev-env@0.10.2 @atproto/pds@0.7.2 @did-plc/server@0.0.1 \
    @atproto/lex-schema@0.4.2 @atproto/lex-space@0.1.3 @atproto/lex-cbor@0.1.13 \
    better-sqlite3@12.11.1
RUN npm rebuild better-sqlite3

COPY trial.mjs trial-network.mjs reading-room.mjs local/*.mjs ./
CMD ["node", "trial.mjs"]
