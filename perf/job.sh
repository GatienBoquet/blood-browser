#!/bin/bash
# How much of a page load is scanning, parsing and compiling scripts.
cd "$(dirname "$0")"
npm install --silent --no-save echarts@5.6.0 three@0.180.0 react@19.2.0 react-dom@19.2.0 esbuild@0.25.10 playwright@1.66.1 @context-dot-dev/blood-browser@0.1.4
npx esbuild big.jsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=out/big.js --log-level=error
stock=$(ls -d node_modules/@context-dot-dev/*linux*/bin/blood-browser)
NODE_ENV=production node syntax.mjs "$stock" 2>&1 | tee out/syntax.txt
NODE_ENV=production node again.mjs "$PWD/$stock" 2>&1 | tee out/again.txt
