#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
node perf/frames.mjs chromium | tee perf/out/frames.txt
node perf/frames.mjs chromium --disable-frame-rate-limit | tee -a perf/out/frames.txt
node perf/frames.mjs stock | tee -a perf/out/frames.txt
