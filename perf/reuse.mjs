// Which kinds of page let the next context have the same process, and the processor time of a page process by step (ns resolution).
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const body = renderToString(createElement(App, { page: '1' }));
const doc = (s, b) => `<!doctype html><title>1</title>${s}<body data-page=1><div id=root>${b}</div>`;
const pages = {
  '/text': doc('', '<h1>x</h1><button onclick="this.id=1">go</button><input id=mail>'),
  '/table': doc('', body), '/parse': doc('', '') + '<script>window.f=function(){' + js + '}</script>', '/bigparse': doc('', body) + '<script type=x src=/app.js></script>', '/react': doc('', body) + '<script src=/app.js></script>',
};
const server = createServer((q, r) => { const j = q.url === '/app.js'; r.writeHead(200, { 'content-type': j ? 'text/javascript' : 'text/html', 'cache-control': 'no-store' }); r.end(j ? js : pages[q.url] ?? ''); }).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const exe = process.env.EXE ?? join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser');
const port = 21000 + Math.floor(Math.random() * 9000);
const p = spawn(exe, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 2)); } }
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
// Per process: ns on a processor of all threads, and memory.
const kids = () => { const out = new Map(); for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); if (+f[1] !== p.pid) continue; const m = readFileSync(`/proc/${d}/status`, 'utf8'); let ns = 0; for (const t of readdirSync(`/proc/${d}/task`)) ns += +readFileSync(`/proc/${d}/task/${t}/schedstat`, 'utf8').split(' ')[0]; out.set(+d, { ms: ns / 1e6, flt: +f[7], rss: +/VmRSS:\s+(\d+)/.exec(m)?.[1] / 1024, peak: +/VmHWM:\s+(\d+)/.exec(m)?.[1] / 1024, fds: readdirSync(`/proc/${d}/fd`).length }); } catch {} return out; };
const sleep = (n) => new Promise((r) => setTimeout(r, n));
const cases = {
  blank: async () => {},
  text: async (g) => { await g.goto(base + '/text'); },
  'text click': async (g) => { await g.goto(base + '/text'); await g.click('button'); },
  'text fill': async (g) => { await g.goto(base + '/text'); await g.fill('#mail', 'x@y.z'); },
  'text waitFor': async (g) => { await g.goto(base + '/text'); await g.waitForSelector('h1:text("x")'); },
  table: async (g) => { await g.goto(base + '/table'); },
  'table layout': async (g) => { await g.goto(base + '/table'); await g.evaluate(() => document.body.offsetHeight); },
  'script parsed': async (g) => { await g.goto(base + '/parse'); },
  'react goto': async (g) => { await g.goto(base + '/react'); },
  'react hydrated': async (g) => { await g.goto(base + '/react'); await g.waitForSelector('[data-ready=true]'); },
  'react click': async (g) => { await g.goto(base + '/react'); await g.click('#open'); await g.fill('#mail', 'x@y.z'); await g.click('#save'); await g.waitForSelector('#sent:text("x@y.z")'); },
};
const N = 12;
const med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
for (const [name, run] of Object.entries(cases)) for (const pause of [0, 60]) {
  const pids = new Set(), open = [], used = [], rss = [], idle = [], fresh = []; let died = 0;
  for (let i = 0; i < N; i++) {
    const before = kids(); const t = performance.now();
    const c = await b.newContext(); const g = await c.newPage(); open.push(performance.now() - t);
    const a = kids(); const mine = [...a].find(([k, v]) => !before.has(k) || v.ms > before.get(k).ms + 0.05);
    if (mine && !before.has(mine[0])) fresh.push(mine[1].ms);
    await run(g); const z = kids(); const m = mine && z.get(mine[0]);
    if (m) { pids.add(mine[0]); used.push(m.ms - (before.get(mine[0])?.ms ?? 0)); rss.push(m.rss); }
    await c.close(); await sleep(pause);
    const e = kids().get(mine?.[0]); if (e) idle.push(e.rss); else died++;
  }
  console.log(`${name.padEnd(15)} pause ${String(pause).padStart(2)}: ${pids.size} processes, ${died} gone at once, open ${med(open).toFixed(1)} ms, cpu ${med(used)?.toFixed(1)}, fresh cpu at open ${med(fresh)?.toFixed(1) ?? '-'}, rss ${med(rss)?.toFixed(0)} -> ${med(idle)?.toFixed(0) ?? '-'}`);
}
await b.close().catch(() => {}); p.kill(); server.close(); process.exit(0);
