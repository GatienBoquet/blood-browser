#!/bin/bash
# What one step of input costs in the page process, by kind of work: a build of 0.1.4 with symbols under perf.
set -u
cd "$(dirname "$0")"
sudo apt-get update -qq; sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
export NODE_ENV=production
gh run download 52061848897 -n blood-browser -D symbols -R "$GITHUB_REPOSITORY"; chmod +x symbols/blood-browser
mkdir -p new/bin; cp symbols/blood-browser new/bin/
node input.mjs new > out/steps.txt 2>&1; grep -A22 'step ' out/steps.txt
(cd out; perf script -i perf.data --no-inline --comm exe -F ip,sym 2>/dev/null) | ROUNDS=120 node split.mjs
rm -f out/perf.data*
