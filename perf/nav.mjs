// node perf/nav.mjs: where a small page's goto, click and read spend their time. TRACE=1 prints every protocol message.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const server = createServer((q, r) => { if (process.env.TRACE) console.error(new Date().toISOString(), 'SERVER', q.url); r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); r.end('<!doctype html><title>s</title><h1>Hello</h1><a href="/b">b</a><button onclick="this.textContent=\'done\'">go</button>'); }).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = process.env.NEW ?? join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser');
const port = 20000 + Math.floor(Math.random() * 20000);
const args = ['serve', '--cdp', '--port', String(port)];
const p = process.env.STRACE ? spawn('strace', ['-f', '-ttt', '-T', '-s', '100', '-o', process.env.STRACE, program, ...args], { stdio: 'inherit' }) : spawn(program, args, { stdio: 'inherit' });
for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const page = await (await b.newContext()).newPage();
const n = Number(process.env.N ?? 30); const got = {};
const step = async (name, f) => { const t = performance.now(); await f(); (got[name] ??= []).push(performance.now() - t); };
for (let i = 0; i < n; i++) {
  if (process.env.TRACE) console.error(new Date().toISOString(), '=== round', i);
  await step('goto commit', () => page.goto(base + '/', { waitUntil: 'commit' }));
  await step('goto load', () => page.goto(base + '/'));
  await step('click', () => page.click('button'));
  await step('read', () => page.textContent('button'));
  await step('evaluate', () => page.evaluate('1'));
  await step('link', () => Promise.all([page.waitForURL('**/b'), page.evaluate('document.querySelector("a").click()')]));
}
for (const [k, v] of Object.entries(got)) { v.sort((a, c) => a - c); console.log(k.padEnd(14), 'median', v[v.length >> 1].toFixed(1), 'min', v[0].toFixed(1), 'max', v.at(-1).toFixed(1)); }
await b.close(); p.kill(); server.close(); setTimeout(() => process.exit(0), 500);
