#!/bin/bash
# Where a build with symbols (BLOOD_KEEP_SYMS=1) spends its time in the benchmark.
set -u
cd "$(dirname "$0")/.."
export NODE_ENV=production
sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
P=$(ls /usr/lib/linux-tools/*/perf | head -1)
ROUNDS=2 $P record -q -F 1999 -a -e cpu-clock -o /tmp/p.data -- node perf/bench.mjs ${1:-new} > /dev/null 2>&1
$P report -i /tmp/p.data --comm exe --sort dso 2>/dev/null | grep -v '^#' | head
$P report -i /tmp/p.data --comm exe --sort sym 2>/dev/null | grep -v '^#' | head -220 | cut -c1-150
