#!/bin/bash
# What Playwright, its protocol and its injected script cost in a test, and what the same steps cost without them.
set -u
cd "$(dirname "$0")"
export NODE_ENV=production
sed -i 's/static debugProtocolLogger(protocolLogger) {/&\n        const wire = globalThis.__wire; if (wire) { const own = protocolLogger; protocolLogger = (d, m) => { wire(d, m); own?.(d, m); }; }/' node_modules/playwright-core/lib/coreBundle.js
grep -c 'globalThis.__wire' node_modules/playwright-core/lib/coreBundle.js
timeout 400 node runner.mjs
timeout 400 node split.mjs stock chromium
echo '== the same with frames taken out of the "stable" check: a bound, not a way to run tests'
sed -i 's/this.utils.builtins.requestAnimationFrame(raf)/this.utils.builtins.setTimeout(raf,0)/g; s/this._stableRafCount > 1/false/' node_modules/playwright-core/lib/coreBundle.js
grep -c 'builtins.setTimeout(raf,0)' node_modules/playwright-core/lib/coreBundle.js
ONLY=playwright timeout 200 node split.mjs stock chromium
exit 0
