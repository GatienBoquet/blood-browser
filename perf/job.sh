#!/bin/bash
# What the released browser costs outside its own code: page faults, system calls, the C allocator's settings.
set -u
cd "$(dirname "$0")/.."
export NODE_ENV=production
cat /sys/kernel/mm/transparent_hugepage/{enabled,defrag,shmem_enabled}; lscpu | head -20; free -m
which perf || sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" strace > /dev/null
which strace || sudo apt-get install -y -qq strace > /dev/null
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
P=$(ls /usr/lib/linux-tools/*/perf /usr/bin/perf 2>/dev/null | head -1)
echo "::group::stat"
ROUNDS=1 $P stat -a -e cycles,instructions,page-faults,minor-faults,context-switches,cpu-migrations,cpu-clock -- node perf/bench.mjs stock 2>&1 | tail -40
echo "::endgroup::"
ROUNDS=2 $P record -q -F 1999 -a -g -e cpu-clock -o /tmp/p.data -- node perf/bench.mjs stock > /dev/null 2>&1
echo "::group::by library"; $P report -i /tmp/p.data --no-children -g none --sort comm,dso 2>/dev/null | grep -v '^#' | head -25; echo "::endgroup::"
echo "::group::kernel, browser processes"; $P report -i /tmp/p.data --no-children -g none --comm blood-browser --sort sym 2>/dev/null | grep '\[k\]' | head -40; echo "::endgroup::"
echo "::group::kernel entries (children)"; $P report -i /tmp/p.data --children -g none --comm blood-browser --sort sym 2>/dev/null | grep '\[k\]' | head -60; echo "::endgroup::"
echo "::group::libc"; $P report -i /tmp/p.data --no-children -g none --comm blood-browser --dso libc.so.6 --sort sym 2>/dev/null | grep -v '^#' | head -20; echo "::endgroup::"
echo "::group::faults by address"; ROUNDS=1 $P record -q -a -d -e page-faults -c 1 -o /tmp/f.data -- node perf/bench.mjs stock > /dev/null 2>&1
$P script -i /tmp/f.data --comm blood-browser -F addr 2>/dev/null | wc -l
$P report -i /tmp/f.data --comm blood-browser --no-children --sort dso,sym 2>/dev/null | grep -v '^#' | head -25
$P report -i /tmp/f.data --comm blood-browser --no-children --mem-mode --sort symbol_daddr,dso_daddr 2>/dev/null | grep -v '^#' | head -15; echo "::endgroup::"
echo "::group::system calls"; cat > /tmp/traced <<S
#!/bin/sh
exec strace -f -qq -c -S time -o /tmp/calls "$(ls "$PWD"/perf/node_modules/@context-dot-dev/*linux*/bin/blood-browser)" "\$@"
S
chmod +x /tmp/traced; NEW=/tmp/traced ROUNDS=1 LOOPS=10 node perf/bench.mjs new > /dev/null; sleep 1; head -30 /tmp/calls; echo "::endgroup::"
for t in none glibc.malloc.hugetlb=1 glibc.malloc.trim_threshold=268435456:glibc.malloc.mmap_threshold=1073741824:glibc.malloc.top_pad=1048576 glibc.malloc.hugetlb=1:glibc.malloc.trim_threshold=268435456:glibc.malloc.mmap_threshold=1073741824:glibc.malloc.top_pad=4194304 none; do
  echo "== $t"; if [ "$t" = none ]; then ROUNDS=3 node perf/bench.mjs stock; else cat > /tmp/tuned <<S
#!/bin/sh
export GLIBC_TUNABLES=$t
exec "$(ls "$PWD"/perf/node_modules/@context-dot-dev/*linux*/bin/blood-browser)" "\$@"
S
  chmod +x /tmp/tuned; NEW=/tmp/tuned ROUNDS=3 node perf/bench.mjs new; fi
done
