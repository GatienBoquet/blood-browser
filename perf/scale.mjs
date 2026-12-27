// node perf/scale.mjs chromium stock main new: rows of a table with `tr:nth-of-type(odd) > *` go and come back one by one, then styles are read.
import { spawn } from 'node:child_process';
import { readdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const released = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', released, 'bin/blood-browser'), main: join(here, 'main/blood-browser'), new: join(here, 'new/blood-browser') };
async function open(kind) {
  if (kind === 'chromium') return { browser: await chromium.launch(), close: () => {} };
  const port = 20000 + Math.floor(Math.random() * 12000);
  const p = spawn(program[kind], ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch (e) { if (i > 2000) throw e; await new Promise((r) => setTimeout(r, 5)); } }
  return { browser: await chromium.connectOverCDP(`http://127.0.0.1:${port}`), close: () => p.kill() };
}
const kinds = process.argv.slice(2), sizes = [300, 1000, 3000], got = {};
for (let r = 0; r < 7; r++) for (const kind of r % 2 ? [...kinds].reverse() : kinds) {
  const o = await open(kind); const page = await (await o.browser.newContext()).newPage();
  for (const n of sizes) {
    await page.setContent(`<!doctype html><style>tbody>tr:nth-of-type(odd)>*{background:#eee}tbody tr:last-child td{border:0}</style><table><tbody>${'<tr><td>a</td><td>b</td><td>c</td></tr>'.repeat(n)}</tbody></table>`);
    // Styles only: read before and after, so that nothing else is in the time.
    const ms = await page.evaluate(() => {
      const body = document.querySelector('tbody'), rows = [...body.rows], read = () => getComputedStyle(body.rows[0].cells[0]).backgroundColor;
      read(); const each = [];
      for (let k = 0; k < 6; k++) {
        const half = rows.filter((_, i) => i % 2); for (const x of half) x.remove(); const t = performance.now(); read(); const u = performance.now();
        for (const x of half) body.append(x); const v = performance.now(); read(); each.push([u - t, performance.now() - v]);
      }
      const mid = (i) => each.map((x) => x[i]).sort((a, b) => a - b)[3]; return [mid(0), mid(1)];
    });
    for (const [i, what] of ['go', 'come back'].entries()) ((got[`${n / 2} of ${n} rows ${what}`] ??= {})[kind] ??= []).push(ms[i]);
  }
  await o.browser.close().catch(() => {}); o.close();
}
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const lines = ['', 'Reading a style afterwards: ms, median of 7 (lowest-highest)', `| | ${kinds.join(' | ')} |`, `|---|${kinds.map(() => '--:|').join('')}`];
for (const [name, by] of Object.entries(got)) lines.push(`| ${name} | ${kinds.map((k) => `${mid(by[k]).toFixed(1)} (${Math.min(...by[k]).toFixed(1)}-${Math.max(...by[k]).toFixed(1)})`).join(' | ')} |`);
console.log(lines.join('\n')); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
process.exit(0);
