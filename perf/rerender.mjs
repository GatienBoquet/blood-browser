// Script time of a click that makes React render 300 unchanged rows, measured in the page: with and without
// machine code in Chromium, in the released browser and in $BIN. With PROFILE=file, perf records $BIN alone.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const { App } = await import('./out/ssr.mjs');
const js = readFileSync('out/app.js');
const html = `<!doctype html><title>1</title><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`;
const server = createServer((q, r) => { const own = q.url === '/app.js'; r.writeHead(200, { 'content-type': own ? 'text/javascript' : 'text/html' }); r.end(own ? js : html); }).listen(0);
await new Promise((r) => server.once('listening', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const measure = async (n) => {
  const times = [];
  for (let i = 0; i < n; i++) {
    const open = !document.querySelector('[role=dialog]');
    const t = performance.now();
    if (open) document.querySelector('#open').click();
    else { const f = document.querySelector('form'); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
    await null; await null; await null;
    times.push(performance.now() - t);
    if (open !== !!document.querySelector('[role=dialog]')) throw new Error('not rendered yet');
    await new Promise((r) => setTimeout(r, 0));
  }
  return times;
};
const dir = 'node_modules/@context-dot-dev/';
const stock = dir + readdirSync(dir).find((n) => /linux/.test(n)) + '/bin/blood-browser';
const kinds = { chromium: null, 'chromium --jitless': null, stock, ...(process.env.BIN && process.env.BIN !== stock ? { new: process.env.BIN } : {}) };
for (const [kind, bin] of Object.entries(kinds)) {
  if (process.env.ONLY && kind !== 'new') continue;
  let browser, p;
  if (!bin) browser = await chromium.launch({ args: kind.includes('jitless') ? ['--js-flags=--jitless'] : [] });
  else {
    const port = 22000 + Math.floor(Math.random() * 9000);
    p = spawn(bin, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
    for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  }
  const page = await (await browser.newContext()).newPage();
  await page.goto(url); await page.waitForSelector('[data-ready=true]');
  try {
    const cold = (await page.evaluate(measure, 1))[0];
    await page.evaluate(measure, 9);
    let perf;
    if (process.env.PROFILE && bin === (process.env.BIN ?? stock)) { perf = spawn('perf', ['record', '-a', '-F', '10000', '-g', '-o', process.env.PROFILE], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1000)); }
    const l = (await page.evaluate(measure, perf ? 400 : 100)).sort((a, b) => a - b);
    if (perf) { perf.kill('SIGINT'); await new Promise((r) => perf.once('exit', r)); }
    console.log(`rerender ${kind}: first ${cold.toFixed(2)} ms, then median ${l[l.length >> 1].toFixed(2)}, 10% ${l[l.length / 10 | 0].toFixed(2)} ms`);
  } catch (e) { console.log(`rerender ${kind}: ${String(e).split('\n')[0]}`); }
  await browser.close().catch(() => {}); p?.kill();
}
process.exit(0);
