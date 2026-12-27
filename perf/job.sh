#!/bin/bash
# Can Blood make and call machine code, and what does an entry cost; which functions a warm render spends its time in.
set -u
cd "$(dirname "$0")/.."
sudo apt-get update -qq; sudo apt-get install -y -qq clang lld linux-tools-common "linux-tools-$(uname -r)" binutils > /dev/null 2>&1
sudo sysctl -w kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0 > /dev/null
./install.sh toolchain > /dev/null 2>&1; export PATH="$HOME/.blood/bin:$PATH"
time blood test perf/jitprobe
time blood test --release perf/jitprobe
cd perf
BIN=$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1)
export NODE_ENV=production BIN
PROFILE=out/rerender.data node rerender.mjs
python3 fde.py "$BIN" out/rerender.data
