// node perf/frames.mjs stock|new|chromium [browser flags]: how long a page waits for its event loop, in ms.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright';

const here = import.meta.dirname, [kind, ...flags] = process.argv.slice(2);
const scope = join(here, 'node_modules/@context-dot-dev');
const program = kind === 'new' ? process.env.NEW ?? join(here, 'new/bin/blood-browser') : join(scope, readdirSync(scope).find((n) => /linux/.test(n)), 'bin/blood-browser');
let browser, end;
if (kind === 'chromium') { browser = await chromium.launch({ args: flags }); end = () => browser.close(); } else {
  const p = spawn(program, ['serve', '--cdp', '--port', '9333', ...flags], { stdio: 'inherit' });
  for (let i = 0; ; i++) { try { await fetch('http://127.0.0.1:9333/json/version'); break; } catch (e) { if (i > 2000) throw e; await new Promise((r) => setTimeout(r, 2)); } }
  browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); end = () => p.kill();
}
const server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>s</title><h1>Hello</h1><button>go</button><input><div id=m style="position:absolute;top:200px">m</div>'); }).listen(0);
await new Promise((r) => server.once('listening', r));
const page = await (await browser.newContext()).newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const show = (name, list) => { list.sort((a, b) => a - b); console.log(`${kind} ${flags.join(' ')} | ${name} | median ${list[list.length >> 1].toFixed(2)} | p10 ${list[Math.floor(list.length * 0.1)].toFixed(2)} | p90 ${list[Math.floor(list.length * 0.9)].toFixed(2)}`); };
const inPage = (name, make) => page.evaluate(`(async () => { const out = []; for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 20 + i * 7 % 17)); const t = performance.now(); await (${make})(); out.push(performance.now() - t) } return out })()`).then((l) => show(name, l));
const outside = async (name, n, f) => { const out = []; for (let i = 0; i < n; i++) { const t = performance.now(); await f(i); out.push(performance.now() - t); } show(name, out); };
await inPage('one frame after idling', '() => new Promise((r) => requestAnimationFrame(r))');
await inPage('two frames after idling', '() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
await inPage('MessageChannel', '() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(1) })');
await inPage('setTimeout 0', '() => new Promise((r) => setTimeout(r, 0))');
await inPage('requestIdleCallback', '() => new Promise((r) => requestIdleCallback(r))');
await inPage('IntersectionObserver', '() => new Promise((r) => { const o = new IntersectionObserver(() => { o.disconnect(); r() }); o.observe(document.body) })');
console.log(kind, 'frames in 1 s, stamps grow:', await page.evaluate(`new Promise((r) => { const s = []; const t0 = performance.now(); requestAnimationFrame(function f(t) { s.push(t); if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r([s.length, s.every((x, i) => !i || x > s[i - 1])].join()) }) })`));
await outside('evaluate 1', 300, () => page.evaluate('1'));
await outside('click', 60, () => page.click('button'));
await outside('hover', 60, () => page.hover('h1'));
await outside('fill', 60, (i) => page.fill('input', String(i)));
await outside('waitForFunction already true', 60, () => page.waitForFunction('1'));
await outside('goto', 40, () => page.goto(page.url()));
await page.evaluate("document.querySelector('#m').animate([{ left: 0 }, { left: '300px' }], 400)");
const t = performance.now(); await page.hover('#m');
console.log(kind, 'hover of a box that moves for 400 ms took', (performance.now() - t).toFixed(0));
await end(); server.close(); process.exit(0);
