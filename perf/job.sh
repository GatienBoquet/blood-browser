#!/bin/bash
# What Playwright, its protocol and its injected script cost in a test, and what the same steps cost without them.
set -u
cd "$(dirname "$0")"
export NODE_ENV=production
sed -i 's/static debugProtocolLogger(protocolLogger) {/&\n        const wire = globalThis.__wire; if (wire) { const own = protocolLogger; protocolLogger = (d, m) => { wire(d, m); own?.(d, m); }; }/' node_modules/playwright-core/lib/coreBundle.js
grep -c 'globalThis.__wire' node_modules/playwright-core/lib/coreBundle.js
timeout 400 node split.mjs stock chromium
echo '== the same with frames taken out of the "stable" check: a bound, not a way to run tests'
sed -i 's/this.utils.builtins.requestAnimationFrame(raf)/this.utils.builtins.setTimeout(raf,0)/g; s/this._stableRafCount > 1/false/' node_modules/playwright-core/lib/coreBundle.js
grep -c 'builtins.setTimeout(raf,0)' node_modules/playwright-core/lib/coreBundle.js
ONLY=playwright timeout 200 node split.mjs stock chromium
PORT=18099 node serve.mjs > /dev/null & sleep 1
sed 's|BASE|http://127.0.0.1:18099|' script.js > out/script.js
echo '== blood-browser run'; B=$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1)
timeout 100 "$B" run out/script.js --allow-private-networks; echo "exit $?"
kill %1; exit 0
