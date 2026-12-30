import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import http from 'node:http';
const svg = n => `<svg width=200 height=200 viewBox="0 0 200 200">${Array.from({ length: n }, (_, i) => `<path class=p d="M${i % 190} ${i % 170}h9v9z" fill="red"/>`).join('')}</svg>`;
const list = `<style>*,::before,::after{box-sizing:border-box;margin:0;padding:0;border:0 solid}li{padding:2px;color:#333}b{font-weight:600}</style><ul id=l>${Array.from({ length: 500 }, (_, i) => `<li class="r c${i % 5}"><b>Row</b> <span>${i}</span></li>`).join('')}</ul>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); const [k, n] = q.url.slice(1).split('/'); r.end('<!doctype html><button>Menu</button>' + (k === 'svg' ? svg(+n) : list)) }); await new Promise(r => srv.listen(8145, r));
const med = a => a.sort((x, y) => x - y)[a.length >> 1].toFixed(1);
async function go(name, b) { const p = await (await b.newContext()).newPage();
  for (const n of [100, 400]) { await p.goto('http://localhost:8145/svg/' + n); const t = []; for (let i = 0; i < 7; i++) t.push(await p.evaluate(() => { const s = performance.now(); let x = 0; for (const e of document.querySelectorAll('.p')) x += e.getBoundingClientRect().x; if (!x) throw 1; return performance.now() - s })); console.log('RESULT', name, 'rects of', n, 'shapes', med(t)) }
  await p.goto('http://localhost:8145/list/0'); const t = []; for (let i = 0; i < 7; i++) t.push(await p.evaluate(i => { l.style.marginLeft = i + 'px'; const s = performance.now(); let x = 0; for (const e of l.querySelectorAll('*')) x += getComputedStyle(e, '::before').content.length + getComputedStyle(e, '::after').content.length; if (!x) throw 1; return performance.now() - s }, i));
  console.log('RESULT', name, 'before+after of 1500 elements, first', t[0].toFixed(1), 'then median', med(t.slice(1))) }
for (let round = 0; round < 2; round++) { const b = await chromium.launch(); await go('chromium ' + b.version(), b); await b.close();
  for (const [name, bin] of [['before', process.argv[2]], ['after', process.argv[3]]]) { const s = spawn(bin, ['serve', '--cdp', '--port', '9444'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500)); const k = await chromium.connectOverCDP('http://127.0.0.1:9444'); await go(name, k); await k.close(); s.kill(); await new Promise(r => setTimeout(r, 500)) } }
srv.close();
