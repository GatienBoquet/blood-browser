// Records each case with perf while it repeats; the cases are those of bench.mjs.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const { App } = await import('./out/ssr.mjs');
const js = readFileSync('out/app.js');
const html = [1, 2, 3, 4].map((n) => `<!doctype html><title>${n}</title><body data-page=${n}><div id=root>${renderToString(createElement(App, { page: String(n) }))}</div><script src=/app.js></script>`);
const server = createServer((q, r) => {
  const own = q.url === '/app.js';
  r.writeHead(200, { 'content-type': own ? 'text/javascript' : 'text/html', 'cache-control': own ? 'public, max-age=31536000, immutable' : 'no-store' });
  r.end(own ? js : html[(q.url.slice(5) || 1) - 1] ?? '');
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const port = 21234;
const p = spawn(process.env.BIN, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const page = await (await b.newContext()).newPage();
const cases = {
  hydrate: [200, async (i) => { await page.goto(`${base}/app/${1 + i % 4}`); await page.waitForSelector('[data-ready=true]'); }],
  filter: [200, async (i) => { await page.fill('#filter', String(i % 10)); await page.waitForSelector('#count:not(:text("300 rows"))'); await page.fill('#filter', ''); await page.waitForSelector('#count:text("300 rows")'); }],
};
for (const [name, [n, run]] of Object.entries(cases)) {
  for (let i = 0; i < 5; i++) await run(i);
  const perf = spawn('perf', ['record', '-a', '-F', '4000', '-g', '--call-graph', 'fp', '-o', `out/${name}.data`], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1000));
  const t = performance.now();
  for (let i = 0; i < n; i++) await run(i);
  console.log(name, ((performance.now() - t) / n).toFixed(1), 'ms each');
  perf.kill('SIGINT'); await new Promise((r) => perf.once('exit', r));
}
await b.close().catch(() => {}); p.kill(); process.exit(0);
