// node perf/bench.mjs chromium stock new: the same Playwright work on each browser, in turn, five rounds.
// "ms" is what a test waits for; "cpu" is processor time of the browser's processes, in ticks of 10 ms:
// ratios count at least one tick.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';

const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const css = 'body{font:14px sans-serif}nav{display:flex;gap:8px}table{border-collapse:collapse;width:100%}td{border:1px solid #ddd;padding:4px}.tag{border-radius:4px;background:#eef;padding:2px 6px}[role=dialog]{position:fixed;inset:20% 30%;background:#fff;padding:20px}';
const html = [1, 2, 3, 4].map((n) => `<!doctype html><title>${n}</title><link rel=stylesheet href=/app.css><body data-page=${n}><div id=root>${renderToString(createElement(App, { page: String(n) }))}</div><script src=/app.js></script>`);
const server = createServer((q, r) => {
  const send = (type, body) => { r.writeHead(200, { 'content-type': type, 'cache-control': q.url.startsWith('/app.') ? 'public, max-age=31536000, immutable' : 'no-store' }); r.end(body); };
  if (q.url === '/app.js') send('text/javascript', js);
  else if (q.url === '/app.css') send('text/css', css);
  else if (q.url.startsWith('/app/')) send('text/html', html[q.url.slice(5) - 1]);
  else send('text/html', '<!doctype html><title>s</title><h1>Hello</h1><button onclick="this.textContent=\'done\'">go</button>');
}).listen(0);
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser'), main: process.env.MAINBIN, new: process.env.NEW ?? join(here, 'new/bin/blood-browser') };
// "option" is the program "new" with more arguments: OPTION_ARGS='--some-switch' node perf/bench.mjs chromium stock new option
// "chromium-free" is Chromium with its own --disable-frame-rate-limit, for options that change the frame rate.
program.option = program.new;
const more = { 'chromium-free': ['--disable-frame-rate-limit'], option: (process.env.OPTION_ARGS ?? '').split(' ').filter(Boolean) };
const kinds = process.argv.slice(2);
const rounds = Number(process.env.ROUNDS ?? 5), loops = Number(process.env.LOOPS ?? 20);

/** Processor ms of a process and all below it, those that ended included. */
function cpu(root) {
  const all = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return [{ pid: +p, up: +f[1], t: +f[11] + +f[12] + +f[13] + +f[14] }]; } catch { return []; } });
  const mine = new Set([root]); let n;
  do { n = mine.size; for (const p of all) if (mine.has(p.up)) mine.add(p.pid); } while (mine.size !== n);
  return all.filter((p) => mine.has(p.pid)).reduce((s, p) => s + p.t, 0) * 10;
}
const children = () => readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); return +s.slice(s.lastIndexOf(')') + 2).split(' ')[1] === process.pid; } catch { return false; } }).map(Number);
async function open(kind) {
  if (kind.startsWith('chromium')) { // launch(), as tests do: launchServer() would add a hop that the others don't have
    const before = children(); const browser = await chromium.launch({ args: more[kind] ?? [] }); const pid = children().find((p) => !before.includes(p));
    return { browser, pid, close: () => {} };
  }
  // Below the ports that the system gives to outgoing connections (32768 and up): one of those may be in use.
  const port = 20000 + Math.floor(Math.random() * 12000);
  const p = spawn(program[kind], ['serve', '--cdp', '--port', String(port), ...more[kind] ?? []], { stdio: ['ignore', 'ignore', 'pipe'] });
  let said = ''; p.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
  for (let i = 0; ; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); break; }
    catch (e) { if (i > 2000 || p.exitCode !== null || p.signalCode) throw new Error(`${kind} doesn't start on port ${port}: exit ${p.exitCode ?? p.signalCode}, ${said}`, { cause: e }); await new Promise((r) => setTimeout(r, 2)); }
  }
  return { browser: await chromium.connectOverCDP(`http://127.0.0.1:${port}`), pid: p.pid, close: () => p.kill() };
}
const cases = {
  'context, page, close': async (b) => { const c = await b.newContext(); await c.newPage(); await c.close(); },
  'small page: goto, click, read': async (b, { page }) => { await page.goto(base + '/'); await page.click('button'); if (await page.textContent('button') !== 'done') throw new Error('click'); },
  'React page: goto until hydrated': async (b, { page }, i) => { await page.goto(`${base}/app/${1 + i % 4}`); await page.waitForSelector('[data-ready=true]'); },
  'React page: link to the next page': async (b, { page }, i) => { await page.click(`#to${1 + (i + 1) % 4}`); await page.waitForSelector(`h1:text("Lots ${1 + (i + 1) % 4}")`); await page.waitForSelector('[data-ready=true]'); },
  'React page: filter 300 rows': async (b, { page }, i) => { await page.fill('#filter', String(i % 10)); await page.waitForSelector('#count:not(:text("300 rows"))'); await page.fill('#filter', ''); await page.waitForSelector('#count:text("300 rows")'); },
  'React page: dialog and form': async (b, { page }, i) => { await page.click('#open'); await page.fill('#mail', `a${i}@b.c`); await page.click('#save'); await page.waitForSelector(`#sent:text("a${i}@b.c")`); },
  'whole test in a new context': async (b, _, i) => { const c = await b.newContext(); const page = await c.newPage(); await page.goto(`${base}/app/1`); await page.click('#open'); await page.fill('#mail', 'x@y.z'); await page.click('#save'); await page.waitForSelector('#sent:text("x@y.z")'); await c.close(); },
};
const got = {}; const failed = {};
for (let r = 0; r < rounds; r++) for (const kind of r % 2 ? [...kinds].reverse() : kinds) {
  const t0 = performance.now(); const o = await open(kind); const page0 = await (await o.browser.newContext()).newPage(); await page0.goto(base + '/');
  const put = (name, ms, c) => ((got[name] ??= {})[kind] ??= []).push({ ms, cpu: c });
  put('start until the first page', performance.now() - t0, cpu(o.pid));
  const context = await o.browser.newContext(); const page = await context.newPage(); page.setDefaultTimeout(5000);
  for (const [name, run] of Object.entries(cases)) {
    try {
      for (let i = 0; i < 3; i++) await run(o.browser, { page }, i);
      const c = cpu(o.pid), t = performance.now();
      for (let i = 0; i < loops; i++) await run(o.browser, { page }, i);
      put(name, (performance.now() - t) / loops, (cpu(o.pid) - c) / loops);
    } catch (e) { (failed[`${kind}: ${name}`] ??= []).push(String(e).split('\n')[0]); }
  }
  await o.browser.close().catch(() => {}); await o.close();
}
const median = (l, k) => { const s = l.map((x) => x[k]).sort((a, b) => a - b); return s[s.length >> 1]; };
const lines = [`| ms (cpu ms), median of ${rounds} | ${kinds.join(' | ')} | ${kinds.slice(1).map((k) => `${k} vs ${kinds[0]}: ms, cpu`).join(' | ')} |`, `|---|${kinds.map(() => '--:|').join('')}${kinds.slice(1).map(() => '--:|').join('')}`];
for (const [name, by] of Object.entries(got)) lines.push(`| ${name} | ${kinds.map((k) => by[k] ? `${median(by[k], 'ms').toFixed(1)} (${median(by[k], 'cpu').toFixed(1)})` : 'failed').join(' | ')} | ${kinds.slice(1).map((k) => by[k] && by[kinds[0]] ? `${(median(by[kinds[0]], 'ms') / median(by[k], 'ms')).toFixed(1)}x, ${(median(by[kinds[0]], 'cpu') / Math.max(median(by[k], 'cpu'), name.startsWith('start') ? 10 : 10 / loops)).toFixed(1)}x` : '-').join(' | ')} |`);
for (const [k, v] of Object.entries(failed)) lines.push(`\nFAILED ${k}: ${v.length} times, ${v[0]}`);
console.log(lines.join('\n')); writeFileSync(join(here, 'out/bench.json'), JSON.stringify({ got, failed }, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
server.close(); process.exit(0);
