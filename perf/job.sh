#!/bin/bash
# Where the time goes while React hydrates and renders: perf on the released browser (or $BIN).
set -u
cd "$(dirname "$0")"
sudo apt-get update -qq; sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
if [ -z "${BIN:-}" ]; then # 0.1.4's code with the names of its functions
  gh run download 52061848897 -n blood-browser -D symbols -R "$GITHUB_REPOSITORY" && chmod +x symbols/blood-browser && BIN=$PWD/symbols/blood-browser
fi
BIN=${BIN:-$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1)}
file "$BIN"; nm "$BIN" 2>/dev/null | wc -l
export NODE_ENV=production BIN
PROFILE=out/rerender.data node rerender.mjs
node prof.mjs
timeout 200 perf report --no-inline -i out/rerender.data --children -g none --dso blood-browser --sort symbol --stdio 2>/dev/null | grep -v "^#" | grep -v "^$" | head -90
for f in out/*.data; do
  echo "=== $f"
  timeout 200 perf report --no-inline -g none -i "$f" --no-children --sort comm,dso --stdio 2>/dev/null | grep -v '^#' | head -12
  timeout 200 perf report --no-inline -g none -i "$f" --no-children --dso blood-browser --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -90
done
# The hottest instructions of the interpreter's loop, and who calls the slow paths.
timeout 200 perf annotate -i out/rerender.data --stdio -s "$(nm "$BIN" | awk '/engine_js.dispatch\$/{print $3; exit}')" 2>/dev/null | grep -E '^ +[0-9]+\.[0-9]+' | sort -rn | head -60
rm -f out/*.data.old
