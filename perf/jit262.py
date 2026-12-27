"""A shard of test262 with the interpreter and with every function of the outermost run compiled: which results differ."""
import json, sys
from pathlib import Path
repo = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(repo / 'tests/test262'))
import run
shard, reports = sys.argv[1], {}
for name in ('jsprobe', 'jsprobenative'):
    run.ENGINE = repo / 'out' / name
    out = repo / f'perf/out/{name}.json'
    sys.argv = ['run.py', '--full', '--no-build', '--jobs', '4', '--shard', shard, '--report', str(out)]
    try: run.main()
    except SystemExit: pass
    reports[name] = json.loads(out.read_text())
a, b = ({(f, m): s for f, m, s, _ in reports[k]['failures']} for k in reports)
print({k: v['directories']['.'] for k, v in reports.items()})
changed = sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))
print(f'{len(b.keys()-a.keys())} fail only with native code, {len(a.keys()-b.keys())} only without, {len(changed)} differ in any way')
reasons = __import__('collections').Counter((a.get(k, 'pass')[:60], b.get(k, 'pass')[:90]) for k in changed)
for r, n in reasons.most_common(15): print(n, *r, sep=' | ')
for k in changed[:30]: print(*k, '| interpreter:', a.get(k, 'pass')[:120], '| native:', b.get(k, 'pass')[:120])
