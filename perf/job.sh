#!/bin/bash
# Measure the program that an earlier run built: perf/run.txt names the run.
set -eu
cd "$(dirname "$0")/.."
export NODE_ENV=production
sudo apt-get install -y -qq fonts-liberation > /dev/null
gh run download "$(cat perf/run.txt)" -n blood-browser -D perf/new/bin
chmod +x perf/new/bin/blood-browser
echo "== default"; ROUNDS=7 node perf/bench.mjs chromium stock new
echo "== options"; ROUNDS=5 OPTION_ARGS=--disable-frame-rate-limit node perf/bench.mjs chromium-free new option
echo "== 240"; ROUNDS=5 OPTION_ARGS=--frame-rate=240 node perf/bench.mjs chromium new option
