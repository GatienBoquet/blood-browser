#!/bin/bash
# Steps of a whole test, the processes that serve it, and what they do.
cd "$(dirname "$0")"; export NODE_ENV=production
EXE=$(ls node_modules/@context-dot-dev/*linux*/bin/blood-browser | head -1); file "$EXE"; nproc
node steps.mjs; node steps.mjs
NAME=process-per-page ARGS=--process-per-page node steps.mjs
NAME=fork BLOOD_BROWSER_PAGE_FORK=1 node steps.mjs
sudo apt-get install -y -qq strace linux-tools-common "linux-tools-$(uname -r)" > /dev/null 2>&1
sudo sysctl -q kernel.perf_event_paranoid=-1 kernel.kptr_restrict=0
cat > out/wrap.sh <<W
#!/bin/bash
exec strace -f -ttt -T -e trace=execve,clone,clone3,vfork,exit_group,kill,mmap,munmap,madvise,openat -o $PWD/out/strace.txt $PWD/$EXE "\$@"
W
chmod +x out/wrap.sh; N=8 NAME=strace EXE=$PWD/out/wrap.sh node steps.mjs
echo "exec, kill:"; grep -E 'execve|kill\(' out/strace.txt | cut -c1-140 | head -40
echo "calls:"; sed -E 's/^[0-9]+ +[0-9.]+ ([a-z_0-9]+)\(.*/\1/' out/strace.txt | sort | uniq -c | sort -rn | head -12
cat > out/wrap2.sh <<W
#!/bin/bash
exec perf record -F 2000 -g -o $PWD/out/perf.data $PWD/$EXE "\$@"
W
chmod +x out/wrap2.sh; NAME=perf EXE=$PWD/out/wrap2.sh node steps.mjs; sleep 3
perf report -i out/perf.data --no-children -g none --percent-limit 0.4 --stdio 2>/dev/null | head -90
perf report -i out/perf.data --no-children -g none --sort dso --stdio 2>/dev/null | head -20
rm -f out/perf.data; gzip -f out/strace.txt; true
