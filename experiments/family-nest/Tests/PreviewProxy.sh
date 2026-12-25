#!/bin/sh
# Run inside the isolated web image with --network none, --read-only and
# --tmpfs /tmp. A second loopback listener replaces the Mac identity server.
set -eu

sed -e 's/host\.docker\.internal:4782/127.0.0.1:4782/g' \
    -e '$d' /etc/nginx/nginx.conf > /tmp/fixture.conf
cat >> /tmp/fixture.conf <<'CONF'
    server {
        listen 127.0.0.1:4782;
        location / {
            if ($http_authorization != "Bearer sample") { return 401; }
            if ($content_type != "application/json") { return 415; }
            if ($http_cookie != "") { return 400; }
            if ($http_origin != "") { return 400; }
            if ($http_x_sample != "") { return 400; }
            return 200 "$request_method $request_uri $content_length";
        }
    }
}
CONF
nginx -t -c /tmp/fixture.conf
nginx -c /tmp/fixture.conf
trap 'nginx -s quit -c /tmp/fixture.conf' EXIT

request() {
    expected=$1
    uri=$2
    shift 2
    result=$(curl --silent --show-error --max-time 4 --write-out '%{http_code}' \
        --dump-header /tmp/headers --output /tmp/result \
        -H 'X-Forwarded-Proto: https' -H 'X-Sample: test' \
        -H 'Host: familynest.lounge.fyi' -H 'Content-Type: application/json' \
        "$@" "http://127.0.0.1:8080$uri")
    if [ "$result" != "$expected" ]; then
        echo "$uri returned $result, expected $expected" >&2
        exit 1
    fi
    if [ "$#" -gt 0 ]; then
        # Every POST, including errors, stays out of shared caches.
        grep -iq '^Cache-Control: private, no-store' /tmp/headers
    fi
    if [ "$result" = 200 ]; then
        bytes=2
        if [ "$1" = --data-binary ]; then bytes=$(wc -c < "${2#@}" | tr -d ' '); fi
        grep -Fqx "POST $uri $bytes" /tmp/result
    fi
}

{
    printf '{"action":"part","offset":0,"size":524288,"data":"'
    head -c 524288 /dev/zero | base64 | tr -d '\n'
    printf '"}'
} > /tmp/part
head -c 737281 /dev/zero > /tmp/oversize
for endpoint in trip locations album plans chat; do
    path=/v1/$endpoint
    request 200 "$path" -d '{}' -H 'Authorization: Bearer sample'
    request 401 "$path" -d '{}'
    request 403 "$path" -d '{}' -H 'Authorization: Bearer sample' -H 'Cookie: test=value'
    request 403 "$path" -d '{}' -H 'Origin: https://familynest.lounge.fyi'
    request 400 "$path?x=1" -d '{}'
    request 404 "$path"
    request 404 "$path/" -d '{}'
    if [ "$endpoint" = album ]; then
        request 200 "$path" --data-binary @/tmp/part -H 'Authorization: Bearer sample'
        request 413 "$path" --data-binary @/tmp/oversize -H 'Authorization: Bearer sample'
    else
        request 413 "$path" --data-binary @/tmp/part -H 'Authorization: Bearer sample'
    fi
done
echo 'Five native trip routes passed loopback forwarding, body limits, no-store and credential checks.'
