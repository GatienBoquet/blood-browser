// The steps of bench.mjs three ways: Playwright on Chromium, Playwright on 0.1.4, and 0.1.4's own `blood-browser run`.
// The third column changes the test runner as well as the browser: it isn't "Playwright on Blood Browser".
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
const here = import.meta.dirname, ROUNDS = 5, LOOPS = 20;
const site = spawn(process.execPath, [join(here, 'serve.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
const base = `http://127.0.0.1:${String(await new Promise((r) => site.stdout.once('data', r))).trim()}`;
const dir = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const stock = join(here, 'node_modules/@context-dot-dev', dir, 'bin/blood-browser');
for (const f of ['steps.js', 'whole.js']) writeFileSync(join(here, 'out', f), readFileSync(join(here, f), 'utf8').replaceAll('BASE', base));
const cases = {
  'small page: goto, click, read': async (page) => { await page.goto(base + '/'); await page.click('button'); if (await page.textContent('button') !== 'done') throw new Error('click'); },
  'React page: goto until hydrated': async (page, i) => { await page.goto(`${base}/app/${1 + i % 4}`); await page.waitForSelector('[data-ready=true]'); },
  'React page: link to the next page': async (page, i) => { await page.click(`#to${1 + (i + 1) % 4}`); await page.waitForSelector(`h1:text("Lots ${1 + (i + 1) % 4}")`); await page.waitForSelector('[data-ready=true]'); },
  'React page: filter 300 rows': async (page, i) => { await page.fill('#filter', String(i % 10)); await page.waitForSelector('#count:not(:text("300 rows"))'); await page.fill('#filter', ''); await page.waitForSelector('#count:text("300 rows")'); },
  'React page: dialog and form': async (page, i) => { await page.click('#open'); await page.fill('#mail', `a${i}@b.c`); await page.click('#save'); await page.waitForSelector(`#sent:text("a${i}@b.c")`); },
};
const whole = async (b) => { const c = await b.newContext(); const page = await c.newPage(); await page.goto(`${base}/app/1`); await page.click('#open'); await page.fill('#mail', 'x@y.z'); await page.click('#save'); await page.waitForSelector('#sent:text("x@y.z")'); await c.close(); };
const WHOLE = 'whole test: new context (Playwright), new process (run)', got = {};
const put = (name, kind, ms) => ((got[name] ??= {})[kind] ??= []).push(ms);
async function playwright(kind) {
  let p, b;
  if (kind === 'chromium') b = await chromium.launch();
  else { const port = 20000 + Math.floor(Math.random() * 20000); p = spawn(stock, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' }); for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 2)); } } b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); }
  const page = await (await b.newContext()).newPage();
  for (const [name, run] of Object.entries(cases)) { for (let i = 0; i < 3; i++) await run(page, i); const t = performance.now(); for (let i = 0; i < LOOPS; i++) await run(page, i); put(name, kind, (performance.now() - t) / LOOPS); }
  for (let i = 0; i < 3; i++) await whole(b); const t = performance.now(); for (let i = 0; i < LOOPS; i++) await whole(b); put(WHOLE, kind, (performance.now() - t) / LOOPS);
  await b.close().catch(() => {}); p?.kill();
}
/** `blood-browser run`: one process for the steps, then one for each whole test. */
function own() {
  const run = (f) => { const r = spawnSync(stock, ['run', join(here, 'out', f), '--allow-private-networks'], { encoding: 'utf8' }); if (r.status) throw new Error(`${f}: ${r.stderr}`); return r.stdout; };
  for (const [name, ms] of Object.entries(JSON.parse(run('steps.js')))) put(name, 'run', ms);
  run('whole.js'); const t = performance.now(); for (let i = 0; i < LOOPS; i++) run('whole.js'); put(WHOLE, 'run', (performance.now() - t) / LOOPS);
}
for (let r = 0; r < ROUNDS; r++) for (const kind of r % 2 ? ['run', 'stock', 'chromium'] : ['chromium', 'stock', 'run']) if (kind === 'run') own(); else await playwright(kind);
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const lines = ['The last column changes the test runner as well as the browser: it is not "Playwright on Blood Browser".', '', `| ms, median of ${ROUNDS} | Playwright on Chromium | Playwright on 0.1.4 | \`blood-browser run\` 0.1.4, no Playwright | against Playwright on Chromium |`, '|---|--:|--:|--:|--:|'];
for (const [n, by] of Object.entries(got)) lines.push(`| ${n} | ${['chromium', 'stock', 'run'].map((k) => med(by[k]).toFixed(1)).join(' | ')} | ${(med(by.chromium) / med(by.run)).toFixed(1)}x |`);
console.log(lines.join('\n')); if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
site.kill(); process.exit(0);
