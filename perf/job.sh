#!/bin/bash
# The tests of partial restyles: they pass, and fail once text changes stand in for children that come and go.
set -u
cd "$(dirname "$0")/.."
packaging/ci/provision-compiler-memory.sh
sudo apt-get install -y -qq clang lld > /dev/null
./install.sh toolchain
export PATH="$HOME/.blood/bin:$PATH" BLOOD_TEST_COHORT=1 BLOOD_TEST_VM=1
run() {
  blood test pkg/css -k "a text change before it" 2>&1 | tail -25 | cut -c1-300
  echo "--- fuzz, 100 seeds"; blood test pkg/css -k "a partial restyle gives" --seeds 100 2>&1 | tail -12 | cut -c1-600
  echo "--- fuzz, 3000 seeds"; blood test pkg/css -k "a partial restyle gives" --seeds 3000 2>&1 | tail -12 | cut -c1-600
}
echo "=== with the fix"; run
sed -i 's/{ worded.insert(kids.ix) } else { told.insert(kids.ix) }/{ told.insert(kids.ix) } else { told.insert(kids.ix) }/' pkg/css/invalidate.blood
git diff --stat pkg/css/invalidate.blood
echo "=== without it"; run
echo "=== without it, with the fuzz test as it was"
cp perf/old_fuzz.txt pkg/css/restyle_fuzz_tests.blood; run
