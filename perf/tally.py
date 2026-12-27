"""Share of the executed instructions that native code could run by itself. Input: 'tally <op> <kind> <count>' lines."""
import re, sys, collections
from pathlib import Path
js = Path(__file__).resolve().parent.parent / 'pkg/engine/js'
names = {}
for f in ('bytecode', 'lexical', 'async', 'generator', 'module', 'using'):
    for m in re.finditer(r'^priv const ([A-Z_]+): u32 = (\d+)$', (js / (f + '.blood')).read_text(), re.M):
        if int(m[2]) < 130 and m[1] not in ('ENV_INLINE', 'ENV_FIRST', 'TOP_OPTIONAL', 'OF_STRING', 'BIN'): names.setdefault(int(m[2]), m[1])
kinds = ['', 'native', 'alloc', 'call', 'inlined call', 'tail call', 'host call', 'other']
rows, left, pairs = collections.Counter(), 0, collections.Counter()
for line in sys.stdin:
    p = line.split()
    if p[:1] == ['pair']: pairs[int(p[1]), int(p[2])] = int(p[3])
    if p[:1] != ['tally']: continue
    op, kind, n = map(int, p[1:])
    if op == 255: left += n; continue
    rows[('BIN' if 2 <= op < 24 else names.get(op, op)), kinds[kind]] += n
total = sum(rows.values())
print(f'{total} instructions; runs of native ones that end at one that is not: {left}, or {100*left/total:.1f} per 100 instructions')
for k in kinds[1:]: print(f'{100*sum(n for (_, q), n in rows.items() if q == k)/total:6.2f}%  {k}')
for (op, k), n in rows.most_common(48): print(f'{100*n/total:6.2f}%  {op:12} {k}')
print('pairs')
name = lambda op: 'BIN' if 2 <= op < 24 else names.get(op, op)
for (a, b), n in pairs.most_common(45): print(f'{100*n/total:6.2f}%  {name(a)} {name(b)}')
