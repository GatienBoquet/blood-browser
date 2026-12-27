#!/bin/bash
# Where the time of click, fill and the dialog goes: protocol calls with their times, then a processor profile.
set -u
cd "$(dirname "$0")"
sudo apt-get update -qq; sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
B=$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser); file -L "$B"; "$B" --version
nm "$B" 2>/dev/null | wc -l
export NODE_ENV=production
node input.mjs chromium; node input.mjs stock
