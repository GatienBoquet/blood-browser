/* Preloaded into an instrumented browser. It writes its profile when it exits, but page processes are killed as soon
   as their page is closed. Without the kill they notice the closed socket and exit by themselves. */
#include <signal.h>
#include <stdarg.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <unistd.h>

int kill(pid_t pid, int sig) { return sig == SIGKILL ? 0 : (int)syscall(SYS_kill, pid, sig); }

int prctl(int op, ...) {
    va_list a;
    va_start(a, op);
    unsigned long v[4];
    for (int i = 0; i < 4; i++) v[i] = va_arg(a, unsigned long);
    va_end(a);
    return op == PR_SET_PDEATHSIG ? 0 : (int)syscall(SYS_prctl, op, v[0], v[1], v[2], v[3]);
}
