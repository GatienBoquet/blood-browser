#!/bin/bash
# Style and layout passes of the table cases, and where the page process spends its time then.
set -u
cd "$(dirname "$0")"
export NODE_ENV=production
npm install --silent --no-save bootstrap@5.3.3
BIN=$(realpath node_modules/@context-dot-dev/*linux*/bin/blood-browser) RICH=1 node dom.mjs
# A build with symbols of an earlier run: perf/build-b.
gh run download 52061848897 -n blood-browser -D symbols -R "$GITHUB_REPOSITORY"; chmod +x symbols/blood-browser
nm symbols/blood-browser | wc -l
sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
export BIN=$PWD/symbols/blood-browser
RICH=1 PERF=1 LOOPS=100 node dom.mjs
for f in out/*.data; do
  echo "=== $f"
  perf report -i "$f" --no-children -g none --no-inline --sort comm,dso --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -8
  echo "--- self"
  perf report -i "$f" --no-children -g none --no-inline --comm exe --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-120 | head -80
  echo "--- with callees"
  perf report -i "$f" --children -g none --no-inline --comm exe --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-120 | head -170
done
rm -f out/*.data
