"""Self time by function of a stripped program: samples of perf, grouped by the ranges in its unwind table."""
import bisect, collections, re, subprocess, sys
binary, data = sys.argv[1:3]
table = subprocess.run(['readelf', '--debug-dump=frames', binary], capture_output=True, text=True).stdout
starts, ends = [], {}
for m in re.finditer(r'FDE .*pc=([0-9a-f]+)\.\.([0-9a-f]+)', table):
    a, b = int(m[1], 16), int(m[2], 16)
    starts.append(a); ends[a] = b
starts.sort()
text = subprocess.run(['perf', 'script', '-i', data, '-F', 'ip,sym,symoff,dso', '--show-mmap-events'], capture_output=True, text=True).stdout
base, count, total = None, collections.Counter(), 0
maps = []
for line in text.splitlines():
    if 'PERF_RECORD_MMAP' in line:
        m = re.search(r'\[0x([0-9a-f]+)\(0x([0-9a-f]+)\) @ (0x[0-9a-f]+|0) .*\]: ....? (.*)', line)
        if m and 'blood-browser' in m[4]: maps.append((int(m[1], 16), int(m[2], 16), int(m[3], 16)))
        continue
    if 'blood-browser' not in line: continue
    ip = int(line.split()[0], 16)
    for at, size, off in maps:
        if at <= ip < at + size:
            count[ip - at + off] += 1; total += 1; break
heads = subprocess.run(['readelf', '-lW', binary], capture_output=True, text=True).stdout
load = [(int(f[1], 16), int(f[2], 16), int(f[4], 16)) for f in (l.split() for l in heads.splitlines()) if f and f[0] == 'LOAD']
funcs = collections.Counter()
for off, n in count.items():
    va = next((off - o + v for o, v, size in load if o <= off < o + size), 0)
    i = bisect.bisect(starts, va) - 1
    funcs[starts[i] if i >= 0 and va < ends[starts[i]] else 0] += n
print(f'{total} samples in {binary}')
for a, n in funcs.most_common(45): print(f'{100*n/total:6.2f}%  {a:#x}  {ends.get(a, a)-a} bytes')
