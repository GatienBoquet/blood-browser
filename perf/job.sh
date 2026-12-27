#!/bin/bash
# How often the protocol cases of tests/cdp fail on 0.1.4 and on the integrated builds 1 and 3.
set -u
cd "$(dirname "$0")/.."
sudo apt-get install -y -qq fonts-liberation > /dev/null
git fetch -q --depth 1 origin perf/integration && git checkout -q FETCH_HEAD -- tests/cdp
(cd tests/cdp && npm ci --silent)
for run in 52066674593 52072990742; do gh run download $run -n blood-browser -D perf/run-$run; chmod +x perf/run-$run/blood-browser; done
for b in "$(ls -d "$PWD"/perf/node_modules/@context-dot-dev/*linux*/bin/blood-browser)" $PWD/perf/run-*/blood-browser; do
  echo "== $b"
  for i in $(seq 15); do node tests/cdp/run.mjs --browser "$b" --jobs 3 --timeout 20000 2>&1 | grep -vE '^ *(ok|✓|pass)' | grep -E 'FAIL|fail|✗|not ok|protocol: |expected|puppeteer: |playwright: ' | cut -c1-300; done | sort | uniq -c | sort -rn | head -20
done
