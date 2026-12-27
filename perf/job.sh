#!/bin/bash
# Profiles of the released browser for perf/cdp-network.
set -u
cd "$(dirname "$0")"
nproc; which strace || sudo apt-get install -y -qq strace > /dev/null
export NODE_ENV=production
echo '== kinds of requests'; echo; PHASES=network PATHS=/slowpage,/tagpage,/plainpage,/gzippage,/brpage timeout 400 node cdp.mjs stock chromium stock
exit 0
