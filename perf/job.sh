#!/bin/bash
# Build 6 of perf/integration and this branch's build, in turn on one machine.
set -eu
cd "$(dirname "$0")"
gh run download 52092722785 -n blood-browser -D six -R "$GITHUB_REPOSITORY"
gh run download 52097394772 -n blood-browser -D mine -R "$GITHUB_REPOSITORY"
chmod +x six/blood-browser mine/blood-browser
sed "s#new: process.env.NEW ??#six: join(here, 'six/blood-browser'), new: process.env.NEW ??#" bench.mjs > bench-two.mjs
export NODE_ENV=production NEW=$PWD/mine/blood-browser
ROUNDS=15 node bench-two.mjs chromium stock six new
for i in 1 2 3; do BIN=$PWD/six/blood-browser node rerender.mjs | sed 's/new:/six:/'; BIN=$NEW node rerender.mjs | grep new:; done
