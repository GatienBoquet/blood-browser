// What the engine did in each step of the table cases: passes over styles and layout, their time, and time in scripts.
// PERF=1 also records the processor with perf, one file per case.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const { App } = await import('./out/ssr.mjs');
const js = readFileSync('out/app.js');
// RICH=1: Bootstrap and what table styles usually say, beside the few rules of the benchmark.
const css = readFileSync('bench.mjs', 'utf8').match(/const css = '([^']*)'/)[1] + (process.env.RICH ? readFileSync('rich/node_modules/bootstrap/dist/css/bootstrap.min.css', 'utf8')
  + 'tbody>tr:nth-of-type(odd)>*{background:#f8f8f8}tbody tr:last-child td{border-bottom:0}td:first-child .tag,tr:first-child td{font-weight:600}tr:hover td{color:#111}' : '');
const html = [1, 2, 3, 4].map((n) => `<!doctype html><title>${n}</title><link rel=stylesheet href=/app.css><body data-page=${n}><div id=root>${renderToString(createElement(App, { page: String(n) }))}</div><script src=/app.js></script>`);
const server = createServer((q, r) => {
  const [type, body] = q.url === '/app.js' ? ['text/javascript', js] : q.url === '/app.css' ? ['text/css', css] : ['text/html', html[q.url.slice(5) - 1] ?? ''];
  r.writeHead(200, { 'content-type': type, 'cache-control': q.url.startsWith('/app.') ? 'public, max-age=31536000, immutable' : 'no-store' }); r.end(body);
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const port = 21234;
const p = spawn(process.env.BIN, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const context = await b.newContext(); const page = await context.newPage(); const cdp = await context.newCDPSession(page);
const KEYS = ['RecalcStyleCount', 'RecalcStyleDuration', 'LayoutCount', 'LayoutDuration', 'ScriptDuration', 'TaskDuration'];
const read = async () => { const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return KEYS.map((k) => m[k]); };
const sums = {};
async function step(name, run) {
  const before = await read(), t = performance.now(); await run(); const ms = performance.now() - t, after = await read();
  const s = sums[name] ??= { n: 0, ms: 0, of: KEYS.map(() => 0) };
  s.n++; s.ms += ms; for (let i = 0; i < KEYS.length; i++) s.of[i] += after[i] >= before[i] ? after[i] - before[i] : after[i];
}
const cases = {
  hydrate: async (i, s) => {
    await s('goto', () => page.goto(`${base}/app/${1 + i % 4}`)); await s('wait hydrated', () => page.waitForSelector('[data-ready=true]'));
  },
  filter: async (i, s) => {
    await s('fill digit', () => page.fill('#filter', String(i % 10))); await s('wait fewer', () => page.waitForSelector('#count:not(:text("300 rows"))'));
    await s('fill empty', () => page.fill('#filter', '')); await s('wait all', () => page.waitForSelector('#count:text("300 rows")'));
  },
  dialog: async (i, s) => {
    await s('click open', () => page.click('#open')); await s('fill mail', () => page.fill('#mail', `a${i}@b.c`));
    await s('click save', () => page.click('#save')); await s('wait sent', () => page.waitForSelector(`#sent:text("a${i}@b.c")`));
  },
  'filter by script': async (i, s) => {
    const set = (v) => page.evaluate((v) => new Promise((done) => {
      const e = document.querySelector('#filter'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
      const c = document.querySelector('#count'), was = c.textContent; new MutationObserver((_, o) => { if (c.textContent !== was) { o.disconnect(); done(); } }).observe(c, { subtree: true, characterData: true, childList: true });
      e.dispatchEvent(new Event('input', { bubbles: true }));
    }), v);
    await s('script digit', () => set(String(i % 10))); await s('script empty', () => set(''));
  },
};
const loops = Number(process.env.LOOPS ?? 60);
for (const [name, run] of Object.entries(cases)) {
  for (let i = 0; i < 4; i++) await run(i, (_, f) => f());
  let perf;
  if (process.env.PERF) { perf = spawn('perf', ['record', '-a', '-F', '5000', '-g', '-o', `out/${name.replaceAll(' ', '-')}${process.env.RICH ? '-rich' : ''}.data`], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1000)); }
  const t = performance.now();
  for (let i = 0; i < loops; i++) await run(i, perf ? (_, f) => f() : step);
  console.log(`${name}: ${((performance.now() - t) / loops).toFixed(1)} ms`);
  if (perf) { perf.kill('SIGINT'); await new Promise((r) => perf.once('exit', r)); }
}
for (const [name, s] of Object.entries(sums)) console.log(name.padEnd(14), `${(s.ms / s.n).toFixed(1)} ms;`, KEYS.map((k, i) => `${k.replace('Duration', ' ms')} ${(s.of[i] / s.n * (k.endsWith('Count') ? 1 : 1000)).toFixed(2)}`).join('; '));
await b.close().catch(() => {}); p.kill(); process.exit(0);
