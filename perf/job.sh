#!/bin/bash
# Where navigation waits, on the released browser.
set -u
cd "$(dirname "$0")"
sudo apt-get install -y -qq strace > /dev/null 2>&1
export NODE_ENV=production
(cd "$(mktemp -d)" && npm pack --silent @fontsource/inter@5.2.6 && tar xzf ./*.tgz && cp package/files/inter-latin-400-normal.woff2 "$OLDPWD/out/f.woff2")
node nav.mjs chromium stock
true
