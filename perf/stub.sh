#!/bin/bash
# The render of warm.jsx and the kernels of bench/js for each part alone, plain builds like the release.
set -u
cd "$(dirname "$0")/.."; root=$PWD; mkdir -p out
(cd perf && npx esbuild warm.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:TURNS=101 --outfile=out/warm.js --log-level=error && echo ';result' >> out/warm.js)
parts="base params consts bits captured copies moves all"
for p in $parts; do
  git worktree add -q /tmp/v/$p "$BASE" && (cd /tmp/v/$p && { [ $p = base ] || git apply "$root/perf/parts/$p.patch"; } && blood build jsbench.main -o "$root/out/$p" 2>&1 | tail -1)
done
S="perf/out/warm.js bench/js/dom.js"
for i in 1 2 3 4 5 6 7 8 9; do for k in $parts; do echo "$k $(out/$k 1 $S | awk -F'\t' '{printf "%.2f", $2/101e6}')"; done; done | sort > perf/out/warm.txt
echo "| React render, stub DOM | median of 9 | all |"; echo "|---|---|---|"
for k in $parts; do v=$(awk -v k=$k '$1==k{print $2}' perf/out/warm.txt | sort -n); echo "| $k | $(echo "$v" | sed -n 5p) | $(echo $v) |"; done
for k in $parts; do [ $k = base ] && continue; echo "== $k"; cp out/$k out/jsbench; python3 bench/js/run.py --local --no-build -n 9 --baseline out/base; done
