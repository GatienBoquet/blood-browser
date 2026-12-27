#!/bin/bash
# Style and layout passes of the table cases, and where the page process spends its time then.
set -u
cd "$(dirname "$0")"
export NODE_ENV=production
# Apart: npm removes what it doesn't know of from node_modules.
npm install --silent --prefix rich bootstrap@5.3.3
# The released browser against this branch's build of an earlier run.
gh run download 52067277366 -n blood-browser -D built -R "$GITHUB_REPOSITORY"; chmod +x built/blood-browser
for round in 1 2 3; do
  for b in "$(realpath node_modules/@context-dot-dev/*linux*/bin/blood-browser)" "$PWD/built/blood-browser"; do
    echo "== $b"; BIN=$b node dom.mjs; echo "== rich"; BIN=$b RICH=1 node dom.mjs
  done
done
# PROFILE=1 for the rest.
[ -n "${PROFILE:-}" ] || exit 0
# A build with symbols of an earlier run: perf/build-b.
gh run download 52061848897 -n blood-browser -D symbols -R "$GITHUB_REPOSITORY"; chmod +x symbols/blood-browser
nm symbols/blood-browser | wc -l
sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
export BIN=$PWD/symbols/blood-browser
PERF=1 LOOPS=100 node dom.mjs; RICH=1 PERF=1 LOOPS=100 node dom.mjs
for c in dialog filter; do
  echo "=== why $c"
  # Who asks for a solve, and how it is answered: whole or continued.
  perf script -i out/$c.data --no-inline --comm exe -F ip,sym 2>/dev/null | node stacks.mjs
done
for f in out/*.data; do
  echo "=== $f"
  perf report -i "$f" --no-children -g none --no-inline --sort comm,dso --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -8
  echo "--- self"
  perf report -i "$f" --no-children -g none --no-inline --comm exe --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-120 | head -80
  echo "--- with callees"
  perf report -i "$f" --children -g none --no-inline --comm exe --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-120 | head -170
done
rm -f out/*.data
