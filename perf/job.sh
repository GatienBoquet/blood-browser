#!/bin/bash
# Integrated build 5 ("new") and build 6, which adds the syntax cache ("option"), on one machine.
set -eu
cd "$(dirname "$0")/.."
export NODE_ENV=production
sudo apt-get install -y -qq fonts-liberation > /dev/null
for r in 52082227088 52092722785; do gh run download $r -n blood-browser -D perf/run-$r; chmod +x perf/run-$r/blood-browser; done
sed -i 's|^program.option = program.new;|program.option = process.env.OPTION;|' perf/bench.mjs; grep -n '^program.option = process' perf/bench.mjs
NEW=$PWD/perf/run-52082227088/blood-browser OPTION=$PWD/perf/run-52092722785/blood-browser ROUNDS=15 node perf/bench.mjs stock new option
