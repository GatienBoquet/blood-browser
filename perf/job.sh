#!/bin/bash
# Profiles of the released browser for perf/cdp-network.
set -u
cd "$(dirname "$0")"
nproc; which strace || sudo apt-get install -y -qq strace > /dev/null
export NODE_ENV=production
echo '== messages and network'; node cdp.mjs stock chromium stock
echo '== calls'; node calls.mjs stock chromium
echo '== strace'
cat > out/wrap.sh <<W
#!/bin/bash
exec strace -f -ttt -T -s 100 -o $PWD/out/strace.\$\$ $(ls $PWD/node_modules/@context-dot-dev/*linux*/bin/blood-browser) "\$@"
W
chmod +x out/wrap.sh
NEW=$PWD/out/wrap.sh PHASES=messages timeout 120 node cdp.mjs new > out/traced.txt 2>&1
F=$(ls -S out/strace.* | head -1)
echo '-- options set on sockets'; grep -hE 'setsockopt|accept4?\(' $F | head -20
echo '-- one evaluate round trip'; L=$(grep -n 'Runtime.evaluate' $F | sed -n '3000p' | cut -d: -f1); sed -n "$((L-5)),$((L+45))p" $F | cut -c1-260
mv $F out/strace.messages; rm -f out/strace.[0-9]*
NEW=$PWD/out/wrap.sh PHASES=network timeout 120 node cdp.mjs new >> out/traced.txt 2>&1
F=$(ls -S out/strace.* | grep -v messages | head -1)
echo '-- one load of /scripts, network'; L=$(grep -n 'GET /scripts' $F | sed -n '10p' | cut -d: -f1); sed -n "$((L-60)),$((L+200))p" $F | cut -c1-230
mv $F out/strace.network; rm -f out/strace.[0-9]*
gzip -f out/strace.*; cat out/traced.txt
exit 0
