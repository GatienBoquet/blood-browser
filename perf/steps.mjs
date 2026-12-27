// Where a whole test in a new context spends its time: each step, new context against a kept one, and which processes serve it.
import { spawn, execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const css = 'body{font:14px sans-serif}nav{display:flex;gap:8px}table{border-collapse:collapse;width:100%}td{border:1px solid #ddd;padding:4px}.tag{border-radius:4px;background:#eef;padding:2px 6px}[role=dialog]{position:fixed;inset:20% 30%;background:#fff;padding:20px}';
const html = `<!doctype html><title>1</title><link rel=stylesheet href=/app.css><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`;
const server = createServer((q, r) => {
  const send = (t, b) => { r.writeHead(200, { 'content-type': t, 'cache-control': q.url.startsWith('/app.') ? 'public, max-age=31536000, immutable' : 'no-store' }); r.end(b); };
  if (q.url === '/app.js') send('text/javascript', js); else if (q.url === '/app.css') send('text/css', css); else send('text/html', html);
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const exe = process.env.EXE ?? join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser');
const port = 21000 + Math.floor(Math.random() * 9000);
const p = spawn(exe, ['serve', '--cdp', '--port', String(port), ...(process.env.ARGS ?? '').split(' ').filter(Boolean)], { stdio: 'ignore' });
for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 2)); } }
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const kids = () => { const out = []; for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); if (+f[1] === p.pid) { const m = readFileSync(`/proc/${d}/status`, 'utf8'); out.push({ pid: +d, cpu: (+f[11] + +f[12]) * 10, minflt: +f[7], rss: +/VmRSS:\s+(\d+)/.exec(m)?.[1] / 1024 | 0, peak: +/VmHWM:\s+(\d+)/.exec(m)?.[1] / 1024 | 0 }); } } catch {} return out; };
const sums = {}; const seen = new Set(); const T = async (k, n, f) => { const t = performance.now(); const v = await f(); ((sums[k] ??= {})[n] ??= []).push(performance.now() - t); return v; };
const steps = async (k, page) => {
  await T(k, 'goto', () => page.goto(base + '/app/1'));
  await T(k, 'click #open', () => page.click('#open'));
  await T(k, 'fill', () => page.fill('#mail', 'x@y.z'));
  await T(k, 'click #save', () => page.click('#save'));
  await T(k, 'wait #sent', () => page.waitForSelector('#sent:text("x@y.z")'));
};
const N = Number(process.env.N ?? 30);
const kept = await (await b.newContext()).newPage();
for (let i = 0; i < N; i++) await T('kept page', 'all', () => steps('kept page', kept));
const log = [];
for (let i = 0; i < N; i++) await T('new context', 'all', async () => {
  const c = await T('new context', 'newContext', () => b.newContext());
  const page = await T('new context', 'newPage', () => c.newPage());
  await steps('new context', page);
  const k = kids(); k.forEach((x) => seen.add(x.pid)); log.push(k);
  await T('new context', 'close', () => c.close());
});
const ctx = await b.newContext();
for (let i = 0; i < N; i++) await T('new page, same context', 'all', async () => { const page = await T('new page, same context', 'newPage', () => ctx.newPage()); await steps('new page, same context', page); await page.close(); });
const med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1].toFixed(1);
console.log(`== ${process.env.NAME ?? 'default'}: ${seen.size} page processes for ${N} contexts`);
for (const [k, v] of Object.entries(sums)) console.log(k.padEnd(24), Object.entries(v).map(([n, l]) => `${n} ${med(l)}`).join(' | '));
for (const i of [0, 1, 2, N - 2, N - 1]) console.log(JSON.stringify(log[i]));
await b.close().catch(() => {}); p.kill(); server.close(); process.exit(0);
