"""The interpreter, native code, and Node with and without machine code on the same scripts, in turn. Medians of N."""
import json, statistics, subprocess, sys, tempfile
from pathlib import Path
repo = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(repo / 'bench/js'))
import run
n, names = int(sys.argv[1]), sys.argv[2:]
cmds = {'before': [repo/'out/base', '1'], 'interpreter': [repo/'out/jsbench', '1'], 'native': [repo/'out/jsnative', '1'],
        'jitless': ['node', '--jitless', repo/'bench/js/node.cjs'], 'node': ['node', repo/'bench/js/node.cjs']}
cases = list(run.cases(True)) + [('react-warm', (repo/'perf/out/warm.js').read_text(), (repo/'bench/js/dom.js').read_text())]
print('ms\t' + '\t'.join(cmds) + '\tinterpreter/native\tnative/jitless\tnative/node\tcompiler')
with tempfile.TemporaryDirectory() as tmp:
    for name, src, setup in cases:
        if names and name not in names: continue
        paths = [Path(tmp)/'script.js', Path(tmp)/'setup.js'][:2 if setup else 1]
        paths[0].write_text(src)
        if setup: paths[1].write_text(setup)
        rows, results, note, bad = {k: [] for k in cmds}, {}, '', ''
        for i in range(n):
            for k in (list(cmds) if i % 2 else list(cmds)[::-1]):
                if not Path(cmds[k][0]).exists() and k != 'jitless' and k != 'node': continue
                p = subprocess.run([*cmds[k], *paths], capture_output=True, text=True, timeout=60)
                f = p.stdout.strip().split('\t')
                if p.returncode or len(f) != 4 or f[1] == '0': bad = f'{k}: exit {p.returncode} {(p.stdout + p.stderr)[-300:]!r}'; break
                rows[k].append(int(f[1]) / 1e6); results[k] = f[3]
                if k == 'native':
                    head, _, tail = p.stderr.strip().partition(' left by opcode:')
                    note = head + ' left: ' + ' '.join(sorted(tail.split(), key=lambda x: -int(x.split(':')[1]))[:30])
            if bad: break
        if bad or len(set(results.values())) != 1: print(f'{name}\tFAIL\t{bad or results}'[:600], flush=True); continue
        m = {k: statistics.median(v) if v else float('nan') for k, v in rows.items()}
        print(name + ''.join(f'\t{m[k]:.2f}' for k in cmds) + f'\t{m["interpreter"]/m["native"]:.2f}\t{m["native"]/m["jitless"]:.2f}\t{m["native"]/m["node"]:.2f}\t{note}', flush=True)
