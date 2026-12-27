#!/bin/bash
# The released code with symbols: how much of a page load is scanning, parsing and compiling scripts.
cd "$(dirname "$0")"
npm install --silent --no-save echarts@5.6.0 three@0.180.0 react@19.2.0 react-dom@19.2.0 esbuild@0.25.10 playwright@1.66.1 @context-dot-dev/blood-browser@0.1.4
npx esbuild big.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=out/big.js --log-level=error
gh run download 52061848897 -n blood-browser -D symbols -R "$GITHUB_REPOSITORY"; chmod +x symbols/blood-browser
bash profile.sh "$PWD/symbols/blood-browser"
