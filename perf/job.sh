#!/bin/bash
# Where the page process spends its time: the ThinLTO build with symbols of an earlier run.
set -eu
cd "$(dirname "$0")/.."
gh run download 52061848897 -n blood-browser -D perf/new/bin
chmod +x perf/new/bin/blood-browser
bash perf/symbols.sh
