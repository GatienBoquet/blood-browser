import json, sys
from pathlib import Path
sys.path.insert(0, 'tests/test262')
import run
sides = ('before', 'after')
full = {s: json.load(open(f'sides/{s}/262/combined.json')) for s in sides}
bad = {s: {(f[0], f[1]): f[2] for f in full[s]['failures']} for s in sides}
for s in sides: print(s, full[s]['directories']['.'])
differ = sorted(k for k in bad['before'].keys() | bad['after'].keys() if bad['before'].get(k) != bad['after'].get(k))
print('DIFFERENT', len(differ))
for k in differ: print('  ', *k, '|', *(f"{s}: {bad[s].get(k, 'pass')[:120]!r}" for s in sides))
run.ENGINE = Path('sides/after/jsprobe').resolve()
run.prepare(False)
for name, mode in differ[:80]:
    case, = [c for c in run.variants(run.SUITE / 'test' / name) if c[1] == mode]
    got = {s: [] for s in sides}
    for _ in range(5):
        for s in sides:
            run.ENGINE = Path(f'sides/{s}/jsprobe').resolve()
            r = run.batch([case])[0]
            got[s].append(f"{r[3] / 1e6:.0f}" + ('' if r[2] == 'pass' else f'({r[2][:60]})'))
    print('REPLAY', name, mode, '|', *(f"{s}: {' '.join(got[s])} |" for s in sides))
