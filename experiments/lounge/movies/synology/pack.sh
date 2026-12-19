#!/bin/sh
# Stream a new archive to stdout. Never use the checkout as a build context.
set -eu
export LC_ALL=C
case "${1:-}" in
  ''|*[!a-z0-9.-]*|.*|*..*|*.|subkey.party) echo 'Provide the dedicated hostname only.' >&2; exit 1 ;;
esac
cd "$(dirname "$0")/../.."
stage=$(mktemp -d "${TMPDIR:-/tmp}/subkey-movies.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/gateway/movies/public"
sed "s/movies\\.example\\.org/$1/" movies/synology/docker-compose.yml > "$stage/docker-compose.yml"
cp movies/synology/Dockerfile package.json package-lock.json store.mjs spaces.mjs starter.mjs "$stage/gateway/"
cp movies/server.mjs movies/catalog.mjs movies/passes.mjs movies/streams.mjs "$stage/gateway/movies/"
cp movies/public/index.html movies/public/movies.css movies/public/movies.js "$stage/gateway/movies/public/"
cd "$stage"
zip -q -r - docker-compose.yml gateway
