#!/bin/bash
# After the comparison: which pages let their process be used again, the steps, and the process tests, released browser and build.
cd "$(dirname "$0")"; export NODE_ENV=production PATH="$HOME/.blood/bin:$PATH"
OLD=$PWD/$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1); NEW=$PWD/new/bin/blood-browser
for r in 1 2; do for b in OLD NEW; do echo "== $b"; EXE=${!b} node reuse.mjs; NAME=$b EXE=${!b} node steps.mjs | grep -v '^\['; done; done
(cd ../tests/cdp && npm install --silent --no-save)
for b in OLD NEW; do
  for t in "timeout 300 node ../tests/cdp/reuse.mjs ${!b} 256 17" "timeout 120 python3 ../tests/cdp/page-wire.py ${!b}" "timeout 300 node ../tests/cdp/run.mjs ${!b}"; do
    echo "== $b $t"; $t 2>&1 | tail -12; echo "exit ${PIPESTATUS[0]}"; done; done
cd ..; BLOOD_TEST_COHORT=1 BLOOD_TEST_VM=1 timeout 1500 blood test --all-reaching 2>&1 | tail -40; echo "unit tests exit ${PIPESTATUS[0]}"
