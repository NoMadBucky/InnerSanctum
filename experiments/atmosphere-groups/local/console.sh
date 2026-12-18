set -eu

# One development certificate per installation. Only nginx can read the key.
if [ ! -s /tls/console.key ] || ! openssl x509 -in /tls/console.pem -noout -checkend 86400 2>/dev/null; then
  if [ ! -s /tls/console.key ]; then
    openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out /tls/console.key
  fi
  openssl req -new -x509 -key /tls/console.key -days 365 \
    -subj /CN=atgrp.localtest.me \
    -addext subjectAltName=DNS:atgrp.localtest.me \
    -addext basicConstraints=critical,CA:FALSE \
    -out /tls/console.pem
fi
exec nginx -g 'daemon off;'
