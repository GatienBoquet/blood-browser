#!/bin/bash
# Native code against the interpreter: equal results, then time.
set -u
cd "$(dirname "$0")/.."
sudo apt-get update -qq; sudo apt-get install -y -qq clang lld linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
./install.sh toolchain > /dev/null 2>&1; export PATH="$HOME/.blood/bin:$PATH" BLOOD_QUERY_V2_COLD=1
(cd perf && npx esbuild warm.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:TURNS=101 --outfile=out/warm.js --log-level=error && echo ';result' >> out/warm.js)
mkdir -p out
python3 -c 'import sys; sys.path.insert(0, "bench/js"); import run; run.fetch(True)'
blood build jsnative.main --symbols -o out/jsnative && blood build jsbench.main -o out/jsbench || exit 1
blood build jsprobe.main -o out/jsprobe && blood build jsprobenative.main -o out/jsprobenative
# The faster interpreter of perf/js-engine, for the column 'before'.
git fetch -q --depth 1 origin perf/js-engine && git worktree add -q /tmp/je FETCH_HEAD && (cd /tmp/je && git log -1 --format='before: perf/js-engine %h %s' && blood build jsbench.main -o $OLDPWD/out/base)
time blood test pkg/native 2>&1 | tail -60 | cut -c1-500
python3 perf/jitcompare.py 5 react-warm richards deltablue fib prototype loops closure for-in for-of catch react-render jquery-render
S="perf/out/warm.js bench/js/dom.js"
perf record -q -F 8000 -g -o perf/out/warm.data out/jsnative 1 $S
perf report --no-inline -g none -i perf/out/warm.data --no-children --sort dso --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -8
perf report --no-inline -g none -i perf/out/warm.data --no-children --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | grep -v 0x0000 | head -30

pip install -q pyyaml 2> /dev/null; python3 -c 'import sys; sys.path.insert(0, "tests/test262"); import run; run.prepare(False)'
time timeout 900 python3 perf/jit262.py ${SHARD:-1/6} 2>&1 | tail -70 | cut -c1-420
