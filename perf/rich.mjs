// node perf/rich.mjs chromium stock main new: the table page with the few rules of the benchmark, and with Bootstrap and common table rules.
// Milliseconds a test waits for each step: median of the rounds, each the mean of its loops. Layouts and styles as the browser counts them.
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const plain = readFileSync(join(here, 'bench.mjs'), 'utf8').match(/const css = '([^']*)'/)[1];
const rich = plain + readFileSync(join(here, 'rich/node_modules/bootstrap/dist/css/bootstrap.min.css'), 'utf8')
  + 'tbody>tr:nth-of-type(odd)>*{background:#f8f8f8}tbody tr:last-child td{border-bottom:0}td:first-child .tag,tr:first-child td{font-weight:600}tr:hover td{color:#111}';
const html = (sheet) => [1, 2, 3, 4].map((n) => `<!doctype html><title>${n}</title><link rel=stylesheet href=/${sheet}.css><body data-page=${n}><div id=root>${renderToString(createElement(App, { page: String(n) }))}</div><script src=/app.js></script>`);
const pages = { plain: html('plain'), rich: html('rich') };
const server = createServer((q, r) => {
  const [, sheet, n] = q.url.split('/');
  const [type, body] = q.url === '/app.js' ? ['text/javascript', js] : q.url === '/plain.css' ? ['text/css', plain] : q.url === '/rich.css' ? ['text/css', rich] : ['text/html', pages[sheet]?.[n - 1] ?? ''];
  r.writeHead(200, { 'content-type': type, 'cache-control': /\.(js|css)$/.test(q.url) ? 'public, max-age=31536000, immutable' : 'no-store' }); r.end(body);
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const released = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', released, 'bin/blood-browser'), main: join(here, 'main/blood-browser'), new: join(here, 'new/blood-browser') };
async function open(kind) {
  if (kind === 'chromium') return { browser: await chromium.launch(), close: () => {} };
  const port = 20000 + Math.floor(Math.random() * 12000);
  const p = spawn(program[kind], ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch (e) { if (i > 2000) throw e; await new Promise((r) => setTimeout(r, 5)); } }
  return { browser: await chromium.connectOverCDP(`http://127.0.0.1:${port}`), close: () => p.kill() };
}
const steps = (page, sheet) => ({
  goto: (i) => page.goto(`${base}/${sheet}/${1 + i % 4}`),
  'wait hydrated': () => page.waitForSelector('[data-ready=true]'),
  'filter to fewer rows': async (i) => { await page.fill('#filter', String(i % 10)); await page.waitForSelector('#count:not(:text("300 rows"))'); },
  'back to 300 rows': async () => { await page.fill('#filter', ''); await page.waitForSelector('#count:text("300 rows")'); },
  'click #open': () => page.click('#open'),
  'fill #mail': (i) => page.fill('#mail', `a${i}@b.c`),
  'click #save': () => page.click('#save'),
  'wait sent': (i) => page.waitForSelector(`#sent:text("a${i}@b.c")`),
});
const kinds = process.argv.slice(2), rounds = Number(process.env.ROUNDS ?? 7), loops = 25;
const got = {};
for (let r = 0; r < rounds; r++) for (const kind of r % 2 ? [...kinds].reverse() : kinds) for (const sheet of ['plain', 'rich']) {
  const o = await open(kind); const context = await o.browser.newContext(); const page = await context.newPage(); page.setDefaultTimeout(8000);
  const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable');
  const read = async () => { const m = (await cdp.send('Performance.getMetrics')).metrics; return ['LayoutCount', 'RecalcStyleCount'].map((k) => m.find((x) => x.name === k)?.value ?? 0); };
  const all = steps(page, sheet), sum = Object.fromEntries(Object.keys(all).map((k) => [k, 0])); let work = [0, 0];
  for (let i = -5; i < loops; i++) {
    let before;
    for (const [name, run] of Object.entries(all)) {
      if (name === 'click #open') before = await read();
      const t = performance.now(); await run(i + 5); if (i >= 0) sum[name] += performance.now() - t;
    }
    const after = await read(); if (i >= 0) work = work.map((w, k) => w + after[k] - before[k]);
  }
  const put = (name, v) => (((got[sheet] ??= {})[name] ??= {})[kind] ??= []).push(v);
  for (const [name, v] of Object.entries(sum)) put(name, v / loops);
  put('all steps', Object.values(sum).reduce((a, b) => a + b) / loops);
  put('layouts, open to sent (count)', work[0] / loops); put('style passes, open to sent (count)', work[1] / loops);
  await o.browser.close().catch(() => {}); o.close();
}
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const lines = [];
for (const [sheet, rows] of Object.entries(got)) {
  lines.push('', `${sheet === 'rich' ? 'With Bootstrap and table rules' : 'With the few rules of the benchmark'}: ms, median of ${rounds} (lowest-highest)`, `| | ${kinds.join(' | ')} |`, `|---|${kinds.map(() => '--:|').join('')}`);
  for (const [name, by] of Object.entries(rows)) lines.push(`| ${name} | ${kinds.map((k) => `${mid(by[k]).toFixed(1)} (${Math.min(...by[k]).toFixed(1)}-${Math.max(...by[k]).toFixed(1)})`).join(' | ')} |`);
}
console.log(lines.join('\n')); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
server.close(); process.exit(0);
