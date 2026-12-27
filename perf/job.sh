#!/bin/bash
# Where navigation waits, on the released browser.
set -u
cd "$(dirname "$0")"
sudo apt-get install -y -qq strace > /dev/null 2>&1
export NODE_ENV=production
npm install --silent --no-save @fontsource/inter@5.2.6 && cp node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2 out/f.woff2
node nav.mjs chromium stock
for c in "popup"; do
  TRACE=1 N=40 ONLY="$c" DEBUG=pw:protocol node nav.mjs stock 2> out/popup.protocol
  echo "== $c"; tail -40 out/popup.protocol | sed 's/pw:protocol//' | cut -c12-400
done
true
