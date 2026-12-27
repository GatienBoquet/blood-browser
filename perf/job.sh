#!/bin/bash
# A warm React render without a browser, before and after this branch, and where its time goes now.
set -u
cd "$(dirname "$0")/.."
sudo apt-get update -qq; sudo apt-get install -y -qq clang lld linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
./install.sh toolchain > /dev/null 2>&1; export PATH="$HOME/.blood/bin:$PATH" BLOOD_QUERY_V2_COLD=1
root=$PWD
(cd perf && npx esbuild warm.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:TURNS=101 --outfile=out/warm.js --log-level=error && echo ';result' >> out/warm.js)
# Both as the release is built, with ThinLTO and a profile: of the kernels and the render.
sudo apt-get install -y -qq llvm > /dev/null 2>&1; merge=$(ls /usr/bin/llvm-profdata-"$(clang -dumpversion | cut -d. -f1)" /usr/bin/llvm-profdata 2>/dev/null | head -1)
S="perf/out/warm.js bench/js/dom.js"
pgo() { # DIR OUT
  local raw; raw=$(mktemp -d)
  (cd "$1" && BLOOD_LTO=thin BLOOD_PGO_GENERATE=$raw blood build jsbench.main --release -o "$2.train" | tail -1) || return
  for k in bench/js/kernels/*.js; do LLVM_PROFILE_FILE=$raw/%8m.profraw timeout 100 "$2.train" 1 "$k" > /dev/null; done
  LLVM_PROFILE_FILE=$raw/%8m.profraw timeout 100 "$2.train" 1 $S > /dev/null
  "$merge" merge -o "$2.profdata" "$raw"
  (cd "$1" && BLOOD_LTO=thin BLOOD_PGO_USE=$2.profdata blood build jsbench.main --release --symbols -o "$2" 2>&1 | tail -1)
}
git fetch -q --depth 1 origin 9ac1716ecf4b9bbe27c553fafe6442b70f8535e8 # v0.1.4
git worktree add -q /tmp/before "$(git rev-parse FETCH_HEAD)"
mkdir -p out
time pgo "$root" "$root/out/jsbench"
time pgo /tmp/before "$root/out/before"
for i in 1 2 3 4 5; do for k in "before out/before 1" "after out/jsbench 1" "node node bench/js/node.cjs" "jitless node --jitless bench/js/node.cjs"; do
  set -- $k; name=$1; shift; echo "$name $("$@" $S 2> /dev/null | awk -F'\t' '{printf "%.2f ms a render, gc %.2f, %s", $2/101e6, $3/101e6, $4}')"
done; done | sort
python3 bench/js/run.py --local --no-build -n 5 --baseline out/before 2>&1 | tail -30
perf record -q -F 8000 -g -o perf/out/warm.data out/jsbench 1 $S
perf report --no-inline -g none -i perf/out/warm.data --no-children --sort symbol --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -25
echo "== loop head"; objdump -d --no-show-raw-insn out/jsbench 2>/dev/null | awk "/<.*engine_js.dispatch.*>:/{p=1} p{print; if(++n>140) exit}"
echo "== conditional moves"; objdump -d --no-show-raw-insn out/jsbench | awk "/<.*engine_js.dispatch.*>:/{p=1} /^$/{p=0} p" > perf/out/asm.txt; grep -c cmov perf/out/asm.txt; grep -B9 -A3 cmov perf/out/asm.txt | cut -c1-90 | head -150
echo "== the hottest lines"
perf report --no-inline -g none -i perf/out/warm.data --no-children --sort srcline --stdio 2>/dev/null | grep -v '^#' | grep -v '^$' | head -5
sym=$(nm out/jsbench | awk '/engine_js.dispatch\$/{print $3; exit}')
perf annotate -i perf/out/warm.data --stdio -l -s "$sym" 2>/dev/null > perf/out/dispatch.txt
grep -E '^ +[0-9]+\.[0-9]+ ' perf/out/dispatch.txt | sort -rn | head -90
echo "== instructions"
git apply -C1 perf/tally.patch && blood build jsbench.main -o out/jstally | tail -3 && out/jstally 1 $S | python3 perf/tally.py
