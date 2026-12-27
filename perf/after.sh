#!/bin/bash
# With a build at hand: the same bundle again and again, process reuse, and where the time goes.
cd "$(dirname "$0")"
npm install --silent --no-save echarts@5.6.0 three@0.180.0 react@19.2.0 react-dom@19.2.0 esbuild@0.25.10 playwright@1.66.1 @context-dot-dev/blood-browser@0.1.4
npx esbuild big.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=out/big.js --log-level=error
stock=$(ls -d "$PWD"/node_modules/@context-dot-dev/*linux*/bin/blood-browser)
export NODE_ENV=production
node again.mjs "$stock" "$PWD/new/bin/blood-browser" 2>&1 | tee out/again.txt
(cd .. && npm install --silent --no-save ws > /dev/null 2>&1; timeout 300 node tests/cdp/reuse.mjs perf/new/bin/blood-browser 128 17 2>&1 | tail -5)
sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
nm new/bin/blood-browser 2>&1 | wc -l
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
perf record -q -F 2000 -g -e cpu-clock -a -o out/perf.data -- node again.mjs "$PWD/new/bin/blood-browser" > /dev/null 2>&1
perf report --no-inline -i out/perf.data --no-children --comm blood-browser -g none --percent-limit 0.4 --stdio 2>/dev/null | head -90 | tee out/self.txt
perf report --no-inline -i out/perf.data --children --comm blood-browser -g none --percent-limit 1.5 --stdio 2>/dev/null | head -120 | tee out/children.txt
rm -f out/perf.data
