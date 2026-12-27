#!/bin/bash
# The whole CDP suite once, then the case that failed now and then, 40 times before the clock fix and after.
cd "$(dirname "$0")/.."
(cd tests/cdp && npm ci --silent)
node tests/cdp/run.mjs --browser "$PWD/perf/new/bin/blood-browser" --jobs 3 --quiet --timeout 20000 2>&1 | tail -20
gh run download 52073372723 -n blood-browser -D perf/before && chmod +x perf/before/blood-browser
for b in $PWD/perf/before/blood-browser $PWD/perf/new/bin/blood-browser; do
  echo "== $b"
  for i in $(seq 40); do node tests/cdp/run.mjs --browser "$b" --lib protocol --filter "navigation timing is present" --timeout 20000 2>&1 | grep -E '^FAIL|^protocol: ' | sed -E 's/[0-9]+\.[0-9]+(e-[0-9]+)?/N/g' | cut -c1-200; done | sort | uniq -c
done
