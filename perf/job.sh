#!/bin/bash
# Where the time goes while React hydrates and renders: perf on the released browser (or $BIN).
set -u
cd "$(dirname "$0")"
sudo apt-get update -qq; sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
BIN=${BIN:-$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1)}
file "$BIN"; nm "$BIN" 2>/dev/null | wc -l
export NODE_ENV=production BIN
PROFILE=out/rerender.data node rerender.mjs
node prof.mjs
for f in out/*.data; do
  echo "=== $f"
  timeout 200 perf report --no-inline -g none -i "$f" --no-children --sort comm,dso --stdio 2>/dev/null | grep -v '^#' | head -12
  timeout 200 perf report --no-inline -g none -i "$f" --no-children --dso blood-browser --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -90
done
rm -f out/*.data.old
