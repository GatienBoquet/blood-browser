// node perf/hit.mjs: hit tests on tables of 300 and 3000 rows, each browser in $BINS, medians in ms.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const mid = (l) => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(3);
const page1 = (n) => `<!doctype html><style>td{border:1px solid #ddd;padding:4px}form{position:fixed;inset:20% 30%;background:#fff}</style><button id=b>go</button><table>${`<tr><td>Part</td><td>1</td><td><span>FR</span></td><td><button>Open</button></td></tr>`.repeat(n)}</table><form><button>Save</button></form>`;
let port = 19400;
for (let round = 0; round < 3; round++) for (const bin of ['chromium', ...process.env.BINS.split(' ')]) {
  let p, b; port++;
  if (bin === 'chromium') b = await chromium.launch();
  else { p = spawn(bin, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' }); for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } } b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); }
  const page = await (await b.newContext()).newPage(), cdp = await page.context().newCDPSession(page), out = {};
  for (const n of [300, 3000]) {
    await page.setContent(page1(n));
    out[`script ${n}`] = await page.evaluate(() => { const l = []; for (let i = 0; i < 40; i++) { const t = performance.now(); for (let k = 0; k < 20; k++) document.elementsFromPoint(20 + k, 15 + k * 9); l.push((performance.now() - t) / 20); } return +l.sort((a, b) => a - b)[20].toFixed(3); });
    const box = await page.locator('#b').boundingBox(), l = [], x = box.x + 5, y = box.y + 5;
    for (let i = 0; i < 60; i++) { const t = performance.now(); for (const [type, buttons] of [['mouseMoved', 0], ['mousePressed', 1], ['mouseReleased', 0]]) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 }); l.push(performance.now() - t); }
    out[`mouse click ${n}`] = mid(l);
  }
  console.log(bin.includes('node_modules') ? 'stock' : bin === 'chromium' ? bin : 'new', JSON.stringify(out));
  await b.close().catch(() => {}); p?.kill();
}
process.exit(0);
