#!/bin/bash
# Style and layout passes of the table cases; with BIN set to a build with symbols also a processor profile.
set -u
cd "$(dirname "$0")"
export NODE_ENV=production
if [ -n "${BIN:-}" ]; then
  BIN=$(realpath "$BIN"); export BIN
  sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
  sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
  node dom.mjs; PERF=1 LOOPS=150 node dom.mjs
  for f in out/*.data; do
    echo "=== $f"
    perf report -i "$f" --no-children -g none --sort comm,dso --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -8
    perf report -i "$f" --no-children -g none --comm blood-browser --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -70
    echo "--- with callees"
    perf report -i "$f" --children -g none --comm blood-browser --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -150
  done
  rm -f out/*.data
else
  BIN=$(realpath node_modules/@context-dot-dev/*linux*/bin/blood-browser) node dom.mjs
fi
