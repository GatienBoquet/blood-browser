#!/bin/bash
# With a build at hand: the same bundle again and again, process reuse, and where the time goes.
cd "$(dirname "$0")"
(while sleep 30; do echo "memory: $(free -m | awk 'NR==2{print $3 " of " $2}') MB, largest: $(ps -eo rss,comm --sort=-rss | sed -n 2,3p | xargs)"; done) & watch=$!
trap "kill $watch" EXIT
npm install --silent --no-save echarts@5.6.0 three@0.180.0 react@19.2.0 react-dom@19.2.0 esbuild@0.25.10 playwright@1.66.1 @context-dot-dev/blood-browser@0.1.4
npx esbuild big.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=out/big.js --log-level=error
stock=$(ls -d "$PWD"/node_modules/@context-dot-dev/*linux*/bin/blood-browser)
export NODE_ENV=production
timeout 240 node again.mjs "$stock" "$PWD/new/bin/blood-browser" 2>&1 | tee out/again.txt
(cd .. && npm install --silent --no-save ws > /dev/null 2>&1; timeout 300 node tests/cdp/reuse.mjs perf/new/bin/blood-browser 128 17 2>&1 | tail -5)
bash profile.sh "$PWD/new/bin/blood-browser"
