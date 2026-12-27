// node perf/input.mjs chromium|stock|new: time of each step of the dialog case and of each protocol call under it.
import { spawn, execSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
const lines = []; const real = process.stderr.write.bind(process.stderr);
process.env.DEBUG = 'pw:protocol'; process.env.DEBUG_COLORS = '0';
process.stderr.write = (s, ...r) => { if (/pw:protocol/.test(s)) { lines.push([performance.now(), String(s)]); return true; } return real(s, ...r); };
const { chromium } = await import('playwright');
const here = import.meta.dirname, kind = process.argv[2];
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const css = /const css = '(.*)';/.exec(readFileSync(join(here, 'bench.mjs'), 'utf8'))[1];
const html = `<!doctype html><title>1</title><link rel=stylesheet href=/app.css><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`;
const server = createServer((q, r) => { const [t, b] = q.url === '/app.js' ? ['text/javascript', js] : q.url === '/app.css' ? ['text/css', css] : ['text/html', html]; r.writeHead(200, { 'content-type': t }); r.end(b); }).listen(0);
await new Promise((r) => server.once('listening', r));
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser'), new: join(here, 'new/bin/blood-browser') }[kind];
let browser, p;
if (kind === 'chromium') browser = await chromium.launch();
else {
  p = spawn(program, ['serve', '--cdp', '--port', '19333'], { stdio: 'ignore' });
  for (;;) { try { await fetch('http://127.0.0.1:19333/json/version'); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
  browser = await chromium.connectOverCDP('http://127.0.0.1:19333');
}
const page = await (await browser.newContext()).newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForSelector('[data-ready=true]');
const steps = { open: () => page.click('#open'), fill: (i) => page.fill('#mail', `a${i}@b.c`), save: () => page.click('#save'), wait: (i) => page.waitForSelector(`#sent:text("a${i}@b.c")`) };
const took = {}; let marks = [];
async function round(i) { for (const [n, f] of Object.entries(steps)) { const t = performance.now(); marks.push([t, n]); await f(i); (took[n] ??= []).push(performance.now() - t); } }
for (let i = 0; i < 5; i++) await round(i);
for (const k in took) took[k] = []; lines.length = 0; marks = [];
for (let i = 5; i < 35; i++) await round(i);
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
console.log(`\n== ${kind}: steps, median ms`, Object.fromEntries(Object.entries(took).map(([k, l]) => [k, +mid(l).toFixed(1)])));
const sent = new Map(), by = {};
for (const [t, s] of lines) { const o = /(SEND ►|◀ RECV) (\{.*)/s.exec(s); if (!o) continue; let m; try { m = JSON.parse(o[2]); } catch { continue; }
  if (o[1][0] === 'S') { let n = m.method; if (n === 'Input.dispatchMouseEvent') n += ' ' + m.params.type; if (n === 'Runtime.callFunctionOn') n += ' ' + (m.params.arguments?.[3]?.value ?? m.params.functionDeclaration ?? '').toString().replace(/\s+/g, ' ').slice(0, 90); sent.set(m.id, [t, n]); }
  else if (sent.has(m.id)) { const [t0, n] = sent.get(m.id); (by[n] ??= []).push(t - t0); } }
console.table(Object.entries(by).map(([n, l]) => ({ call: n, perRound: +(l.length / 30).toFixed(1), median: +mid(l).toFixed(2), msPerRound: +(l.reduce((a, b) => a + b, 0) / 30).toFixed(1) })).sort((a, b) => b.msPerRound - a.msPerRound).slice(0, 25));
const from = marks[marks.length - 4][0]; const all = [...lines.filter((l) => l[0] >= from).map(([t, s]) => [t, s.replace(/^.*?pw:protocol /, '').replace(/\s+/g, ' ').slice(0, 260)]), ...marks.slice(-4).map(([t, n]) => [t, '--- ' + n])].sort((a, b) => a[0] - b[0]);
writeFileSync(join(here, `out/trace-${kind}.txt`), all.map(([t, s]) => `${(t - from).toFixed(2).padStart(8)} ${s}`).join('\n'));
console.log(all.map(([t, s]) => `${(t - from).toFixed(2).padStart(8)} ${s}`).join('\n'));
if (p) {
  const pids = execSync('pgrep blood-browser').toString().trim().split(/\s+/).join(',');
  const rec = spawn('perf', ['record', '-F', '4000', '-g', '--call-graph', 'fp', '-o', join(here, 'out/perf.data'), '-p', pids], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 500)); lines.length = 0;
  for (let i = 40; i < 100; i++) await round(i);
  rec.kill('SIGINT'); await new Promise((r) => rec.once('exit', r));
  const run = (a) => { try { return execSync(`cd ${here}/out && perf report -i perf.data --stdio ${a} 2>/dev/null | grep -v '^#' | grep -v '^$' | cut -c1-170 | head -110`, { maxBuffer: 1e9 }).toString(); } catch (e) { return String(e); } };
  console.log('== self\n' + run('--no-children -g none')); console.log('== with children\n' + run('--children -g none'));
  p.kill();
}
await browser.close().catch(() => {}); server.close(); process.exit(0);
