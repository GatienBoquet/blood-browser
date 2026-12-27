#!/bin/bash
# A warm React render without a browser: named self times of the engine, then the instructions it runs.
set -u
cd "$(dirname "$0")/.."
sudo apt-get update -qq; sudo apt-get install -y -qq clang lld linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
./install.sh toolchain > /dev/null 2>&1; export PATH="$HOME/.blood/bin:$PATH" BLOOD_QUERY_V2_COLD=1
(cd perf && npx esbuild warm.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:TURNS=101 --outfile=out/warm.js --log-level=error && echo ';result' >> out/warm.js)
mkdir -p out
time blood build jsbench.main --symbols -o out/jsbench || exit 1
S="perf/out/warm.js bench/js/dom.js"
for i in 1 2 3; do out/jsbench 1 $S; node bench/js/node.cjs $S; node --jitless bench/js/node.cjs $S 2> /dev/null; done
perf record -q -F 8000 -g -o perf/out/warm.data out/jsbench 1 $S
perf report --no-inline -g none -i perf/out/warm.data --no-children --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -60
git apply perf/tally.patch
time blood build jsbench.main -o out/jstally && out/jstally 1 $S | python3 perf/tally.py
