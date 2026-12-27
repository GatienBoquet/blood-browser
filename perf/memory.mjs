// Memory of a page's process with each browser of $MAINBIN and $NEW: the React page, and 100000 objects whose constructor sets most names in a branch that is never taken.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const { App } = await import('./out/ssr.mjs');
const js = readFileSync('out/app.js');
const names = Array.from({ length: 40 }, (_, i) => `this.n${i} = 0;`).join(' ');
const pages = {
  react: `<!doctype html><title>1</title><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`,
  branch: `<!doctype html><body><script>class A { constructor(b) { this.a = 1; if (b) { ${names} } } } window.all = []; for (let i = 0; i < 100000; i++) all.push(new A(false)); document.body.dataset.ready = true</script>`,
  full: `<!doctype html><body><script>class A { constructor() { ${names} } } window.all = []; for (let i = 0; i < 100000; i++) all.push(new A()); document.body.dataset.ready = true</script>`,
};
const server = createServer((q, r) => { const own = q.url === '/app.js'; r.writeHead(200, { 'content-type': own ? 'text/javascript' : 'text/html' }); r.end(own ? js : pages[q.url.slice(1)] ?? ''); }).listen(0);
await new Promise((r) => server.once('listening', r));
function tree(root) {
  const all = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { const s = readFileSync(`/proc/${p}/status`, 'utf8'); const n = (k) => +(s.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm'))?.[1] ?? 0); return [{ pid: +p, up: n('PPid'), rss: n('VmRSS') / 1024, peak: n('VmHWM') / 1024 }]; } catch { return []; } });
  const mine = new Set([root]); let n; do { n = mine.size; for (const p of all) if (mine.has(p.up)) mine.add(p.pid); } while (mine.size !== n);
  return all.filter((p) => mine.has(p.pid));
}
const got = {};
for (let round = 0; round < 5; round++) for (const [kind, bin] of [['main', process.env.MAINBIN], ['new', process.env.NEW]]) for (const name in pages) {
  const port = 22000 + Math.floor(Math.random() * 9000), p = spawn(bin, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
  for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`), page = await (await browser.newContext()).newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/${name}`); await page.waitForSelector('[data-ready=true]', { state: 'attached' });
  if (name === 'react') for (let i = 0; i < 20; i++) { await page.click('#open'); await page.fill('#mail', 'a@b.c'); await page.click('#save'); await page.waitForSelector('#sent:text("a@b.c")'); }
  await new Promise((r) => setTimeout(r, 1000));
  const big = tree(p.pid).sort((a, b) => b.peak - a.peak)[0];
  ((got[name] ??= {})[kind] ??= []).push(big);
  await browser.close().catch(() => {}); p.kill();
}
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1].toFixed(1);
for (const [name, k] of Object.entries(got)) for (const [kind, l] of Object.entries(k)) console.log(`MEM ${name} ${kind}: peak ${mid(l.map((x) => x.peak))} MB, after ${mid(l.map((x) => x.rss))} MB`);
process.exit(0);
