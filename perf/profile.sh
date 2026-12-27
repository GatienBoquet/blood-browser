#!/bin/bash
# profile.sh BROWSER: where the page process spends its time when one page loads the same scripts again and again.
cd "$(dirname "$0")"
export NODE_ENV=production SAME=1
sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
for w in small app big; do
  WHAT=$w timeout 200 perf record -q -F 2000 -g -e cpu-clock -a -o out/perf.data -- node again.mjs "$1" "$1" 2>/dev/null
  for how in "--no-children" "--children"; do
    echo "=== $w $how"
    timeout 60 perf report -i out/perf.data $how -g none --no-inline --comm exe --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-120 | head -$([ "$how" = --children ] && echo 130 || echo 45)
  done
  [ $w = app ] && timeout 60 perf report -i out/perf.data --children -g caller,0.5,callee --no-inline --comm exe --sort symbol --stdio -S asm_exc_page_fault 2>/dev/null | grep -v '^#' | head -70
done
rm -f out/perf.data
