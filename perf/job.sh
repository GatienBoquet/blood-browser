#!/bin/bash
# The ThinLTO build of an earlier run against 0.1.4 on a second machine, many rounds.
set -eu
cd "$(dirname "$0")/.."
gh run download 52061848897 -n blood-browser -D perf/new/bin
chmod +x perf/new/bin/blood-browser
NODE_ENV=production ROUNDS=15 node perf/bench.mjs chromium stock new
