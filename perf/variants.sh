#!/bin/bash
# The React render of warm.jsx and the kernels of bench/js, with origin/main, this change, and four others on main.
set -u
cd "$(dirname "$0")/.."; root=$PWD
(cd perf && npx esbuild warm.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:TURNS=101 --outfile=out/warm.js --log-level=error && echo ';result' >> out/warm.js)
mkdir -p out
build() { # NAME COMMIT PATCH...
  local dir=/tmp/v/$1 name=$1 commit=$2; shift 2
  git worktree add -q "$dir" "$commit" && (cd "$dir" && for p in "$@"; do git apply "$root/perf/variants/$p.patch" || exit 1; done && blood build jsbench.main -o "$root/out/$name" | tail -1)
}
build main "$MAIN"; build switch "$CHANGE"
for v in calls slots absent constants; do build $v "$MAIN" $v; done
S="perf/out/warm.js bench/js/dom.js"
for i in 1 2 3 4 5 6 7; do for k in main switch calls slots absent constants; do
  echo "$k $(out/$k 1 $S | awk -F'\t' '{printf "%.2f", $2/101e6}')"
done; echo "jitless $(node --jitless bench/js/node.cjs $S 2> /dev/null | awk -F'\t' '{printf "%.2f", $2/101e6}')"; echo "node $(node bench/js/node.cjs $S | awk -F'\t' '{printf "%.2f", $2/101e6}')"; done | sort > perf/out/warm.txt
echo "| React render, stub DOM | ms, 7 runs |"; echo "|---|---|"
for k in main switch calls slots absent constants jitless node; do echo "| $k | $(awk -v k=$k '$1==k{print $2}' perf/out/warm.txt | sort -n | tr '\n' ' ') |"; done
cp out/switch out/jsbench; python3 bench/js/run.py --local --no-build -n 9 --baseline out/main
