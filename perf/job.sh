#!/bin/bash
# The DevTools scripts of tests/cdp on 0.1.4 and on the ThinLTO build of an earlier run.
set -u
cd "$(dirname "$0")/.."
gh run download 52064905982 -n blood-browser -D perf/new/bin
chmod +x perf/new/bin/blood-browser
sudo apt-get install -y -qq fonts-liberation > /dev/null
(cd tests/cdp && npm ci --silent)
for b in "$(ls "$PWD"/perf/node_modules/@context-dot-dev/*linux*/bin/blood-browser)" perf/new/bin/blood-browser; do
  echo "== $b"; node tests/cdp/run.mjs --browser "$b" --jobs 3 --quiet --timeout 20000 2>&1 | tail -40
done
