#!/bin/bash
# Where the time of click, fill and the dialog goes: protocol calls with their times, then a processor profile.
set -u
cd "$(dirname "$0")"
sudo apt-get update -qq; sudo apt-get install -y -qq linux-tools-common "linux-tools-$(uname -r)" > /dev/null
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
export NODE_ENV=production
for kind in ${1:-chromium stock}; do node input.mjs $kind; done
