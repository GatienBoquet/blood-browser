#!/bin/bash
# Where navigation waits, on the released browser.
set -u
cd "$(dirname "$0")"
sudo apt-get install -y -qq strace > /dev/null 2>&1
export NODE_ENV=production
node nav.mjs chromium stock
for c in "goto /react until ready" "popup" "goto /images" "goto /fetch until done"; do
  f=out/$(echo "$c" | tr -c 'a-z\n' _)
  TRACE=1 N=3 ONLY="$c" DEBUG=pw:protocol node nav.mjs stock 2> $f.protocol
  N=3 ONLY="$c" STRACE=$f.strace node nav.mjs stock > /dev/null
  echo "== $c"; sed -n '/=== round 2/,$p' $f.protocol | sed 's/pw:protocol//' | cut -c12-150 | head -90
done
true
