#!/bin/bash
# Where navigation waits, on the released browser.
set -u
cd "$(dirname "$0")"
sudo apt-get install -y -qq strace > /dev/null 2>&1
echo "== plain"; node nav.mjs
echo "== protocol, two rounds"; TRACE=1 N=3 DEBUG=pw:protocol node nav.mjs 2> out/protocol.txt; grep -n '=== round 2' out/protocol.txt
sed -n '/=== round 2/,$p' out/protocol.txt | cut -c1-230 | head -230
echo "== strace"; STRACE=out/strace.txt N=4 node nav.mjs; wc -l out/strace.txt
grep -E 'TCP_NODELAY' out/strace.txt | head
