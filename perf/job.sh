#!/bin/bash
# Profiles of the released browser for perf/cdp-network.
set -u
cd "$(dirname "$0")"
nproc; which strace || sudo apt-get install -y -qq strace > /dev/null
export NODE_ENV=production
echo '== large messages'; PHASES=large timeout 200 node cdp.mjs stock chromium stock
B=$(ls -d $PWD/node_modules/@context-dot-dev/*linux*/bin/blood-browser)
printf '#!/bin/bash\nexec strace -f -ttt -T -s 60 -o %s/out/strace.$$ %s "$@"\n' "$PWD" "$B" > out/wrap.sh; chmod +x out/wrap.sh
NEW=$PWD/out/wrap.sh PHASES=large timeout 120 node cdp.mjs new
F=$(ls -S out/strace.* | head -1); L=$(grep -n 'discardConsoleEntries' $F | sed -n '20p' | cut -d: -f1); sed -n "$((L-2)),$((L+75))p" $F | cut -c1-170
rm -f out/strace.*
exit 0
