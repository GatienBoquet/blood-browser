#!/bin/bash
# The Test262 cases that reached the time limit on one side only: how long each takes with both engines, on one machine.
set -u
cd "$(dirname "$0")/.."
sudo apt-get update -qq; sudo apt-get install -y -qq clang lld python3-yaml > /dev/null 2>&1
./install.sh toolchain > /dev/null 2>&1; export PATH="$HOME/.blood/bin:$PATH" BLOOD_QUERY_V2_COLD=1
mkdir -p out; root=$PWD
git fetch -q --depth 60 origin perf/integration
git worktree add -q /tmp/before 74f8afb
blood build jsprobe.main -o out/after | tail -1; (cd /tmp/before && blood build jsprobe.main -o "$root/out/before" | tail -1)
python3 - <<'P'
import sys; sys.path.insert(0, 'tests/test262')
import run
from pathlib import Path
run.prepare(False) if (run.ENGINE.parent.mkdir(exist_ok=True) or run.ENGINE.write_bytes(b'') is not None) else None
names = '''built-ins/TypedArray/prototype/copyWithin/coerced-values-start-detached.js
intl402/Temporal/ZonedDateTime/prototype/getTimeZoneTransition/transition-at-instant-boundaries.js
intl402/Intl/supportedValuesOf/currencies-accepted-by-DisplayNames.js
staging/sm/Array/toSpliced-dense.js
staging/sm/TypedArray/sort_large_countingsort.js
staging/sm/TypedArray/element-setting-converts-using-ToNumber.js'''.split()
for n in names:
    for case in run.variants(run.SUITE / 'test' / n):
        got = {}
        for i in range(5):
            for side in ('before', 'after'):
                run.ENGINE = Path('out') .resolve() / side
                r = run.batch([case])[0]; got.setdefault(side, []).append((r[3] / 1e6, r[2][:20]))
        print(n.split('/')[-1], case[1], *(f"{s}: " + ' '.join(f'{ms:.0f}{"" if m in ("", "pass") else "(" + m + ")"}' for ms, m in v) for s, v in got.items()), sep=' | ')
P
