#!/bin/bash
# Profiles of the released browser for perf/cdp-network.
set -u
cd "$(dirname "$0")"
nproc; which strace || sudo apt-get install -y -qq strace > /dev/null
export NODE_ENV=production
echo '== messages and network'; node cdp.mjs stock chromium stock
echo '== messages with every core busy'; for i in 1 2 3 4; do (while :; do :; done) & done; PHASES=messages node cdp.mjs stock chromium; kill $(jobs -p)
echo '== bench'; ROUNDS=3 node bench.mjs chromium stock
echo '== calls'; node calls.mjs stock chromium
exit 0
