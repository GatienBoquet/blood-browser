#!/bin/bash
# The released browser, Chromium and the test app, all below perf/.
set -eu
cd "$(dirname "$0")"
mkdir -p out
[ -f package.json ] || echo '{"private":true,"type":"module"}' > package.json
npm install --silent --no-save playwright@1.66.1 react@19.2.0 react-dom@19.2.0 esbuild@0.25.10 @context-dot-dev/blood-browser@0.1.4
npx playwright install --with-deps --only-shell chromium > /dev/null
npx esbuild app.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=out/app.js --log-level=error
npx esbuild app.jsx --bundle --platform=node --format=esm --jsx=automatic --packages=external --outfile=out/ssr.mjs --log-level=error
ls -l out
# Profile a fresh build too, with its symbols.
[ ! -x new/bin/blood-browser ] || bash job.sh new || true
