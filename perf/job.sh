#!/bin/bash
# How often the navigation timing case fails without the idle frame (open-prs) and with it (integrated build 1).
set -u
cd "$(dirname "$0")/.."
sudo apt-get install -y -qq fonts-liberation > /dev/null
git fetch -q --depth 1 origin perf/integration && git checkout -q FETCH_HEAD -- tests/cdp
(cd tests/cdp && npm ci --silent)
for run in 52064854626 52066674593; do gh run download $run -n blood-browser -D perf/run-$run; chmod +x perf/run-$run/blood-browser; done
for b in $PWD/perf/run-*/blood-browser; do
  echo "== $b"
  for i in $(seq 60); do node tests/cdp/run.mjs --browser "$b" --lib protocol --filter "navigation timing is present" --timeout 20000 2>&1 | grep -E '^FAIL|^protocol: ' | sed -E 's/[0-9]+\.[0-9]+(e-[0-9]+)?/N/g' | cut -c1-200; done | sort | uniq -c
done
