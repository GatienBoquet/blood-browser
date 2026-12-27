#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
node perf/frames.mjs chromium | tee perf/out/frames.txt
node perf/frames.mjs chromium --disable-frame-rate-limit | tee -a perf/out/frames.txt
node perf/frames.mjs stock | tee -a perf/out/frames.txt
cat > perf/out/click.mjs <<'J'
import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9444');
const p = await (await b.newContext()).newPage();
await p.setContent('<button>go</button>');
for (let i = 0; i < 4; i++) { console.error('CLICK', i); await p.click('button'); }
process.exit(0);
J
cp perf/out/click.mjs perf/click.mjs
bin=$(ls -d perf/node_modules/@context-dot-dev/*linux*/bin/blood-browser)
sudo apt-get install -y -qq strace > /dev/null
strace -f -ttt -T -s 160 -o perf/out/strace.txt "$bin" serve --cdp --port 9444 & sleep 2
DEBUG=pw:protocol DEBUG_HIDE_DATE= node perf/click.mjs 2> perf/out/click.log || true
awk '/CLICK 2/{on=1} /CLICK 3/{on=0} on' perf/out/click.log | cut -c1-260 | head -60
sudo pkill -f 'port 9444' || true
