// MAINBIN=... NEW=... node perf/again.mjs chromium main new: one page that loads the same bundle again and again, then a new context for each load.
// Milliseconds waited and processor time of the page processes, and whether a process gets the next page.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const { App } = await import('./out/ssr.mjs');
const body = renderToString(createElement(App, { page: '1' }));
const files = Object.fromEntries(['app', 'big'].map((n) => [`/${n}.js`, readFileSync(new URL(`out/${n}.js`, import.meta.url))]));
const server = createServer((q, r) => {
  if (files[q.url]) { r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=9999' }); return r.end(files[q.url]); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(q.url === '/small' ? '<!doctype html><title>s</title><h1>Hello</h1><button>go</button>' : `<!doctype html><title>1</title><body data-page=1><div id=root>${body}</div><script src=${q.url}.js></script>`);
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const stat = (p) => { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); return s.slice(s.lastIndexOf(')') + 2).split(' '); };
const under = (root) => readdirSync('/proc').filter((p) => /^\d+$/.test(p) && (() => { try { return +stat(p)[1] === root; } catch { return false; } })()).map(Number);
const cpu = (root) => { const f = stat(root); return (+f[11] + +f[12] + +f[13] + +f[14] + under(root).reduce((s, p) => { const g = stat(p); return s + +g[11] + +g[12]; }, 0)) * 10; };
const size = (p, k) => { try { return Math.round(+new RegExp(`${k}:\\s+(\\d+)`).exec(readFileSync(`/proc/${p}/status`, 'utf8'))[1] / 1024); } catch { return 0; } };
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const kinds = process.argv.slice(2);
const whats = (process.env.WHAT ?? 'small app big').split(' '), modes = ['same page', 'new page, same context', 'new context'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), programs = { main: process.env.MAINBIN, new: process.env.NEW };
const rss = (root) => under(root).map((w) => size(w, 'VmRSS')).join('+') || 'none';
for (const what of whats) for (const kind of [...kinds, ...kinds, ...kinds]) {
  const program = programs[kind]; let p, b;
  if (program) {
  const port = 20000 + Math.floor(Math.random() * 12000);
  p = spawn(program, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch (e) { if (i > 1000) throw new Error(`${kind} doesn't start on ${port}`, { cause: e }); await wait(5); } }
  b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  } else b = await chromium.launch();
  const visit = async (page) => { await page.goto(`${base}/${what}`); if (what === 'small') await page.click('button'); else await page.waitForSelector('[data-ready=true]'); };
  const line = [];
  for (const mode of modes) {
    const fresh = mode === 'new context', own = fresh ? null : await b.newContext(), kept = mode === 'same page' ? await own.newPage() : null;
    const ms = [], pids = new Set(); let c = 0, peak = 0, idle = 0;
    for (let i = 0; i < 43; i++) {
      if (i === 3 && p) c = cpu(p.pid);
      const t = performance.now();
      const context = fresh ? await b.newContext() : null;
      const page = kept ?? await (own ?? context).newPage();
      await visit(page);
      if (i >= 3) ms.push(performance.now() - t);
      if (p) for (const w of under(p.pid)) { pids.add(w); peak = Math.max(peak, size(w, 'VmHWM')); }
      if (own && !kept) await page.close();
      await context?.close();
    }
    const used = p ? `, cpu ${((cpu(p.pid) - c) / 40).toFixed(1)}, ${pids.size} processes, peak ${peak} MB` : '';
    if (p && kept) idle = rss(p.pid);
    await own?.close();
    // The page has gone; what stays waits for the next one.
    await wait(400);
    line.push(`${mode}: ${median(ms).toFixed(1)} ms${used}${p ? `${kept ? `, while open ${idle} MB` : ''}, idle after it ${rss(p.pid)} MB` : ''}`);
  }
  console.log(`${what.padEnd(6)}${kind.padEnd(8)}  ${line.join('  |  ')}`);
  await b.close().catch(() => {}); p?.kill();
}
process.exit(0);
