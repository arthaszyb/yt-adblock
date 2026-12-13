#!/usr/bin/env bash
# E2E: loads the extension in Chromium, maps www.youtube.com to a local fake page.
set -e; cd "$(dirname "$0")"
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 1 -subj /CN=www.youtube.com 2>/dev/null
node server.mjs & SRV=$!; trap 'kill $SRV; rm -f key.pem cert.pem' EXIT; sleep 1
node e2e.mjs
